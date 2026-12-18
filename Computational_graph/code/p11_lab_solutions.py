"""Part 11 - reference solutions for the 12 lab exercises (run: python p11_lab_solutions.py [n])."""
import gc
import sys
import warnings
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.checkpoint import checkpoint
from graph_inspector import GraphInspector
from graph_utils import SavedTensorMeter, count_nodes, mb, print_tree
from models import ArchA, ArchB, SelfAttentionBlock, n_params

warnings.filterwarnings("ignore", message="Full backward hook is firing")


def ex01():
    """Scalar graph: f(x, y) = (x*y + sin x)^2 at (1, 2); gradients vs analytic."""
    x, y = torch.tensor(1.0, requires_grad=True), torch.tensor(2.0, requires_grad=True)
    u = x * y + torch.sin(x); f = u ** 2
    f.backward()
    u0 = 1 * 2 + torch.sin(torch.tensor(1.0))
    print(f"f={f.item():.4f}  df/dx={x.grad.item():.4f} (analytic {(2 * u0 * (2 + torch.cos(torch.tensor(1.0)))).item():.4f})"
          f"  df/dy={y.grad.item():.4f} (analytic {(2 * u0 * 1).item():.4f})")
    print_tree(f)


def ex02():
    """Linear regression with raw autograd (no nn, no optim)."""
    torch.manual_seed(0)
    X = torch.randn(200, 3); w_true = torch.tensor([2.0, -1.0, 0.5]); y = X @ w_true + 0.3 + 0.01 * torch.randn(200)
    w = torch.zeros(3, requires_grad=True); b = torch.zeros((), requires_grad=True)
    for step in range(300):
        loss = ((X @ w + b - y) ** 2).mean()
        loss.backward()
        with torch.no_grad():                       # parameter update must not be recorded
            w -= 0.1 * w.grad; b -= 0.1 * b.grad
        w.grad = None; b.grad = None                # or .zero_()
    print("w =", [round(v, 3) for v in w.tolist()], " b =", round(b.item(), 3), " loss =", f"{loss.item():.2e}")


def ex03():
    """MLP: graph size and saved bytes vs depth."""
    for depth in (2, 4, 8):
        net = nn.Sequential(*[m for _ in range(depth) for m in (nn.Linear(64, 64), nn.ReLU())])
        m = SavedTensorMeter(exclude_params=(net,))
        with m.track():
            loss = net(torch.randn(32, 64)).sum()
        print(f"depth={depth}: nodes={sum(count_nodes(loss).values()):3d}  saved={mb(m.unique_bytes)}")


def ex04():
    """CNN: which ops save what? Conv saves input+weight; ReLU saves its output; MaxPool saves indices."""
    net = nn.Sequential(nn.Conv2d(3, 8, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2), nn.Flatten(), nn.Linear(8 * 8 * 8, 10))
    loss = net(torch.randn(2, 3, 16, 16)).sum()
    print_tree(loss, net)


def ex05():
    """Attention: confirm the (L x L) probability tensor is saved, and its size."""
    for L in (64, 128, 256):
        q, k, v = (torch.randn(1, 2, L, 16, requires_grad=True) for _ in range(3))
        m = SavedTensorMeter()
        with m.track():
            p = (q @ k.transpose(-2, -1) / 4).softmax(-1)
            o = p @ v
        print(f"L={L:3d}: total saved {mb(m.unique_bytes)}  of which P (B,h,L,L) = {mb(p.numel() * 4)}"
              f"  SoftmaxBackward0 saved result is P: {torch.equal(p.grad_fn._saved_result, p)}")


def ex06():
    """Transformer block instrumentation with GraphInspector (depth=2)."""
    torch.manual_seed(0)
    blk = SelfAttentionBlock(64, 4)
    with GraphInspector(blk, depth=2) as gi:
        with gi.capture():
            blk(torch.randn(4, 16, 64)).pow(2).mean().backward()
        gi.end_step()
    print(gi.table(cols=("type", "out_shape", "saved_bytes", "grad_out_norm", "grad_norm")))


def ex07():
    """Two losses, shared encoder: gradient decomposition and cosine."""
    torch.manual_seed(0)
    enc, h1, h2 = nn.Linear(16, 32), nn.Linear(32, 1), nn.Linear(32, 1)
    x = torch.randn(64, 16); z = torch.tanh(enc(x))
    l1, l2 = h1(z).pow(2).mean(), (h2(z) - 1).pow(2).mean()
    g1 = torch.autograd.grad(l1, enc.weight, retain_graph=True)[0]
    g2 = torch.autograd.grad(l2, enc.weight, retain_graph=True)[0]
    (l1 + l2).backward()
    print(f"cos(g1, g2) = {F.cosine_similarity(g1.flatten(), g2.flatten(), 0):+.3f};  enc.weight.grad == g1+g2:",
          torch.allclose(enc.weight.grad, g1 + g2, atol=1e-7))


def ex08():
    """retain_graph vs create_graph: Hessian-vector product."""
    w = torch.randn(5, requires_grad=True); A = torch.randn(5, 5); A = A @ A.T
    f = 0.5 * w @ A @ w                               # Hessian = A
    (g,) = torch.autograd.grad(f, w, create_graph=True)
    v = torch.randn(5)
    (hv,) = torch.autograd.grad(g, w, v)
    print("HVP == A v:", torch.allclose(hv, A @ v, atol=1e-5), "| g.grad_fn:", type(g.grad_fn).__name__)


def ex09():
    """Activation checkpointing across a stack: memory vs recompute time."""
    import statistics, time
    torch.manual_seed(0)
    blocks = nn.ModuleList(SelfAttentionBlock(128, 4) for _ in range(6))
    x = torch.randn(8, 128, 128, requires_grad=True)

    def run(ck):
        h = x
        for b in blocks:
            h = checkpoint(b, h, use_reentrant=False) if ck else b(h)
        return h
    for ck in (False, True):
        m = SavedTensorMeter(exclude_params=(blocks,))
        with m.track():                               # memory: measured with the meter
            h = run(ck)
        held = m.live_bytes; del h
        times = []
        for i in range(6):                            # time: measured WITHOUT the meter's hooks
            t0 = time.perf_counter(); run(ck).mean().backward(); times.append(time.perf_counter() - t0)
        print(f"checkpoint={ck!s:5}: activations held {mb(held)}   median step {statistics.median(times[1:]) * 1e3:6.1f} ms")


def ex10():
    """Detect retention: assert the graph is gone after each step."""
    net = nn.Linear(256, 256); hist = []
    m = SavedTensorMeter(exclude_params=(net,))
    with m.track():
        for i in range(3):
            loss = net(torch.randn(128, 256)).relu().sum()
            hist.append(loss)                         # the bug under test
            print(f"step {i}: live saved = {mb(m.live_bytes)}")
    print("fix -> hist.append(loss.item()); a step-end assertion `assert meter.live_bytes == 0` catches it")


def ex11():
    """Architecture comparison skeleton (single seed, quick)."""
    for cls in (ArchA, ArchB):
        torch.manual_seed(0); mdl = cls()
        m = SavedTensorMeter(exclude_params=(mdl,))
        with m.track():
            loss = mdl(torch.randn(64, 1, 16, 16)).logsumexp(-1).mean()
        print(f"{cls.__name__}: params={n_params(mdl):,} nodes={sum(count_nodes(loss).values())} activations={mb(m.live_bytes)}")


def ex12():
    """Graph inspection utility: see graph_inspector.py; smoke test on a 2-layer MLP."""
    net = nn.Sequential(nn.Linear(8, 16), nn.ReLU(), nn.Linear(16, 1))
    with GraphInspector(net) as gi:
        with gi.capture():
            net(torch.randn(4, 8)).sum().backward()
        gi.end_step()
    print(gi.table(cols=("type", "in_shape", "out_shape", "grad_fn", "grad_norm")))


if __name__ == "__main__":
    which = [int(a) for a in sys.argv[1:]] or range(1, 13)
    for i in which:
        fn = globals()[f"ex{i:02d}"]
        print(f"\n######## Exercise {i}: {fn.__doc__.splitlines()[0]}")
        fn(); gc.collect()
