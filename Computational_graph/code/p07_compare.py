"""Part 7 - a controlled comparison of Arch A (CNN->ReLU->Linear) vs Arch B (CNN->Attn->Residual->Linear)."""
import statistics as st
import time
import torch
import torch.nn.functional as F
from graph_utils import SavedTensorMeter, count_nodes
from models import ArchA, ArchB, n_params, quadrant_task

torch.set_num_threads(4)                      # fix the hardware budget for timing
Xtr, Ytr = quadrant_task(2048, seed=0)
Xte, Yte = quadrant_task(1024, seed=1)        # held-out, different generator seed


def timing(model, x, reps=30):
    fwd, bwd = [], []
    for i in range(reps + 5):
        t0 = time.perf_counter(); loss = model(x).logsumexp(-1).mean(); t1 = time.perf_counter()
        loss.backward(); t2 = time.perf_counter(); model.zero_grad(set_to_none=True)
        if i >= 5:                            # discard warm-up iterations
            fwd.append((t1 - t0) * 1e3); bwd.append((t2 - t1) * 1e3)
    return st.median(fwd), st.median(bwd)


def static_profile(cls):
    torch.manual_seed(0); m = cls()
    xb = Xtr[:64].clone()      # a slice is a VIEW: saving it would pin all of Xtr's storage
    meter = SavedTensorMeter(exclude_params=(m,))
    with meter.track():
        loss = F.cross_entropy(m(xb), Ytr[:64])
    nodes = sum(count_nodes(loss).values())
    act = meter.live_bytes
    loss.backward()
    layer_g = {n: p.grad.norm().item() for n, p in m.named_parameters() if p.dim() > 1}
    f, b = timing(m, xb)
    return dict(params=n_params(m), nodes=nodes, act_kib=act / 1024, fwd_ms=f, bwd_ms=b, layer_g=layer_g)


def train(cls, seed, steps=400, lr=3e-3, bs=64):
    torch.manual_seed(seed)                   # seed controls init AND batch order
    m = cls(); opt = torch.optim.AdamW(m.parameters(), lr=lr)
    g = torch.Generator().manual_seed(seed); losses, gnorms, curve = [], [], {}
    for s in range(steps):
        if s % 20 == 0:
            with torch.no_grad():
                curve[s] = (m(Xte).argmax(-1) == Yte).float().mean().item()
        idx = torch.randint(0, len(Xtr), (bs,), generator=g)
        loss = F.cross_entropy(m(Xtr[idx]), Ytr[idx])
        opt.zero_grad(set_to_none=True); loss.backward()
        gnorms.append(torch.nn.utils.clip_grad_norm_(m.parameters(), float("inf")).item())  # measure only
        opt.step(); losses.append(loss.item())                                               # .item(): no graph kept
    with torch.no_grad():
        acc = (m(Xte).argmax(-1) == Yte).float().mean().item()
    tail = losses[-50:]
    to95 = next((k for k, v in curve.items() if v >= 0.80), steps)
    return acc, st.mean(tail), st.pstdev(tail), max(gnorms), curve, to95


for cls in (ArchA, ArchB):
    p = static_profile(cls)
    print(f"== {cls.__name__}: {cls.__doc__}")
    print(f"   params={p['params']:,}  autograd nodes={p['nodes']}  saved activations={p['act_kib']:.0f} KiB (batch 64)")
    print(f"   median forward={p['fwd_ms']:.2f} ms  backward={p['bwd_ms']:.2f} ms  (bwd/fwd={p['bwd_ms'] / p['fwd_ms']:.1f}x)")
    print("   init grad norms:", {k: round(v, 3) for k, v in p["layer_g"].items()})
    runs = [train(cls, s) for s in range(5)]
    accs = [r[0] for r in runs]
    print(f"   test acc over 5 seeds: {[round(a, 3) for a in accs]}  mean={st.mean(accs):.3f} ± {st.stdev(accs):.3f}")
    print(f"   last-50-step loss mean={st.mean(r[1] for r in runs):.3f}  within-run std={st.mean(r[2] for r in runs):.3f}"
          f"  max grad norm={max(r[3] for r in runs):.2f}")
    for k in (40, 100, 200, 380):
        v = [r[4][k] for r in runs]
        print(f"   test acc at step {k:3d}: mean={st.mean(v):.3f} ± {st.stdev(v):.3f}")
    s95 = [r[5] for r in runs]
    print(f"   steps to 80% test acc (400 = never): {s95}  mean={st.mean(s95):.0f}\n")
