"""Part 9 - GraphInspector in a training loop: structured logs, NaN localisation, anomaly mode, ablation."""
import json
import warnings
import torch
import torch.nn.functional as F
from graph_inspector import GraphInspector, ablate
from models import HybridNet, hybrid_batch

warnings.filterwarnings("ignore", message="Full backward hook is firing")
torch.manual_seed(0)
model = HybridNet()
opt = torch.optim.AdamW(model.parameters(), lr=1e-3)
tokens, ctx, y = hybrid_batch()

print("== 1. Three instrumented training steps -> JSONL ==")
with GraphInspector(model, depth=1) as gi:
    for step in range(3):
        with gi.capture():
            logits, aux = model(tokens, ctx)
            loss = F.cross_entropy(logits, y) + 0.3 * F.cross_entropy(aux, y)
            opt.zero_grad(set_to_none=True)
            loss.backward()
        gi.end_step(loss=loss.item(), lr=opt.param_groups[0]["lr"])
        opt.step()
gi.to_jsonl("_out_p09_steps.jsonl")
print(f"{len(gi.records)} records written; one record:")
print(json.dumps(next(r for r in gi.records if r["module"] == "cross"), indent=1)[:900])
print("\nloss by step:", [round(r["loss"], 4) for r in gi.records if r["module"] == "head"])
print("\n" + gi.table(cols=("fwd_ms", "bwd_ms", "saved_bytes", "grad_norm", "grad_to_param")))

print("\n== 2. Localising a non-finite value: inject a fault inside blocks.1 ==")
fault = model.blocks[1].ffn.register_forward_hook(lambda m, a, out: out.index_fill(1, torch.tensor([3]), float("inf")))
for depth in (1, 3):                              # coarse first, then drill down
    with GraphInspector(model, depth=depth) as gi2:
        with gi2.capture():
            logits, aux = model(tokens, ctx)
            loss = F.cross_entropy(logits, y)
            loss.backward()
        gi2.end_step()
    done = sorted(gi2.records, key=lambda r: r["fwd_seq"])          # forward COMPLETION order
    bad = [r["module"] for r in done if r.get("act", {}).get("nonfinite")]
    print(f"depth={depth}: first module to emit a non-finite output -> {bad[0]!r}   (then: {bad[1:5]})")
print("gradient side: modules whose grad_input became non-finite:",
      [r["module"] for r in gi2.records if r.get("grad_nonfinite")][:5], "...")
fault.remove()

print("\n== 3. torch.autograd.detect_anomaly: names the FORWARD op whose backward produced NaN ==")
x = torch.tensor([0.0, 1.0], requires_grad=True)
try:
    with torch.autograd.detect_anomaly(check_nan=True):
        (x.sqrt() * 0).sum().backward()        # d sqrt/dx at 0 = inf; inf * 0 = nan
except RuntimeError as e:
    print("RuntimeError:", str(e).splitlines()[0])

print("\n== 4. Ablation: contribution of each component to the loss (same weights, same batch) ==")
model.eval()
with torch.no_grad():
    base = F.cross_entropy(model(tokens, ctx)[0], y).item()
    for name in ("conv", "blocks.0", "blocks.1", "cross"):
        with ablate(model, name):
            print(f"  without {name:9s}: loss {F.cross_entropy(model(tokens, ctx)[0], y).item():.4f}  (base {base:.4f})")
print("  (on an untrained model these deltas are meaningless; run after training, over a held-out set, several seeds)")
