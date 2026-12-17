"""Part 12 - the full inspection protocol applied to a new architecture:
Conv stem -> multi-scale frequency transform -> spectral channel attention -> ViT -> nested self-attention -> head.
"""
import statistics as st
import warnings
import torch
import torch.nn as nn
import torch.nn.functional as F
from graph_inspector import GraphInspector, ablate
from graph_utils import SavedTensorMeter, count_nodes, mb
from models import SelfAttentionBlock

warnings.filterwarnings("ignore", message="Full backward hook is firing")


class MultiScaleFFT(nn.Module):
    """Learnable per-channel complex filters applied in the 2-D Fourier domain at scales 1 and 1/2."""
    def __init__(self, c, h, w, scales=(1, 2)):
        super().__init__()
        self.scales = scales
        self.filters = nn.ParameterList(
            nn.Parameter(torch.randn(c, h // s, w // s // 2 + 1, 2) * 0.02 + torch.tensor([1.0, 0.0])) for s in scales)

    def forward(self, x):                                       # (B, C, H, W)
        out = x
        for s, wgt in zip(self.scales, self.filters):
            xs = F.avg_pool2d(x, s) if s > 1 else x
            X = torch.fft.rfft2(xs, norm="ortho")               # complex (B, C, H/s, W/s/2+1)
            Y = torch.fft.irfft2(X * torch.view_as_complex(wgt), s=xs.shape[-2:], norm="ortho")
            out = out + (F.interpolate(Y, scale_factor=s, mode="nearest") if s > 1 else Y)
        return out / len(self.scales)


class SpectralChannelAttention(nn.Module):
    """Squeeze-excite gate driven by each channel's spectral energy (low vs high frequency)."""
    def __init__(self, c, r=4):
        super().__init__()
        self.mlp = nn.Sequential(nn.Linear(2 * c, c // r), nn.GELU(), nn.Linear(c // r, c))

    def forward(self, x):
        P = torch.fft.rfft2(x, norm="ortho").abs().pow(2)       # power spectrum (B, C, H, W/2+1)
        h = P.shape[-2] // 4
        low, high = P[..., :h, :h].mean((-2, -1)), P.mean((-2, -1))
        gate = torch.sigmoid(self.mlp(torch.cat([low, high], -1).log1p()))
        return x * gate[..., None, None]


class NestedSelfAttention(nn.Module):
    """Inner attention within w x w windows, outer attention across window summaries, broadcast back."""
    def __init__(self, d, heads, grid, w=2):
        super().__init__()
        self.g, self.w = grid, w
        self.inner = nn.MultiheadAttention(d, heads, batch_first=True)
        self.outer = nn.MultiheadAttention(d, heads, batch_first=True)
        self.ln1, self.ln2 = nn.LayerNorm(d), nn.LayerNorm(d)

    def forward(self, t):                                       # (B, N=g*g, D)
        B, N, D = t.shape; g, w = self.g, self.w; n = g // w
        win = t.view(B, n, w, n, w, D).permute(0, 1, 3, 2, 4, 5).reshape(B * n * n, w * w, D)
        h = self.ln1(win)
        win = win + self.inner(h, h, h, need_weights=False)[0]
        summ = self.ln2(win.mean(1).view(B, n * n, D))
        summ = self.outer(summ, summ, summ, need_weights=False)[0]
        win = win + summ.reshape(B * n * n, 1, D)
        return win.view(B, n, n, w, w, D).permute(0, 1, 3, 2, 4, 5).reshape(B, N, D)


class SpectralViT(nn.Module):
    def __init__(self, c=16, d=32, img=32, patch=4, n_classes=4):
        super().__init__()
        self.stem = nn.Sequential(nn.Conv2d(1, c, 3, stride=2, padding=1), nn.GELU())      # 32 -> 16
        self.fft = MultiScaleFFT(c, img // 2, img // 2)
        self.spec_attn = SpectralChannelAttention(c)
        self.patch = nn.Conv2d(c, d, patch, stride=patch)                                  # 16 -> 4x4 tokens
        grid = img // 2 // patch
        self.pos = nn.Parameter(torch.zeros(1, grid * grid, d))
        self.vit = nn.Sequential(SelfAttentionBlock(d, 4), SelfAttentionBlock(d, 4))
        self.nested = NestedSelfAttention(d, 4, grid)
        self.head = nn.Sequential(nn.LayerNorm(d), nn.Linear(d, n_classes))

    def forward(self, x):
        h = self.spec_attn(self.fft(self.stem(x)))
        t = self.patch(h).flatten(2).transpose(1, 2) + self.pos
        return self.head(self.nested(self.vit(t)).mean(1))


def gratings(n, size=32, seed=0):
    """4 classes = spatial frequency band of an oriented sinusoidal grating, plus noise."""
    g = torch.Generator().manual_seed(seed)
    y = torch.randint(0, 4, (n,), generator=g)
    freqs = torch.tensor([2.0, 4.0, 6.0, 8.0])
    yy, xx = torch.meshgrid(torch.arange(size).float(), torch.arange(size).float(), indexing="ij")
    theta = torch.rand(n, generator=g) * torch.pi
    phase = torch.rand(n, generator=g) * 2 * torch.pi
    f = freqs[y] * 2 * torch.pi / size
    arg = f[:, None, None] * (xx * torch.cos(theta)[:, None, None] + yy * torch.sin(theta)[:, None, None]) + phase[:, None, None]
    return (torch.sin(arg) + 1.4 * torch.randn(n, size, size, generator=g))[:, None], y


COMPONENTS = ["stem", "fft", "spec_attn", "patch", "vit", "nested", "head"]
torch.manual_seed(0)
model = SpectralViT()
x, y = gratings(32)

print("== 1. Census ==")
for n in COMPONENTS:
    print(f"  {n:10s} {type(getattr(model, n)).__name__:26s} params={sum(p.numel() for p in getattr(model, n).parameters()):6,d}")

print("\n== 2. One instrumented step (component level) ==")
with GraphInspector(model, names=COMPONENTS) as gi:
    with gi.capture():
        F.cross_entropy(model(x), y).backward()
    gi.end_step()
print(gi.table(cols=("in_shape", "out_shape", "saved_bytes", "grad_out_norm", "grad_in_norm", "grad_norm")))
gain = {r["module"]: r["grad_in_norm"] / r["grad_out_norm"] for r in gi.records
        if r.get("grad_in_norm") and r.get("grad_out_norm")}
print("  backward gain |dx|/|dy|:", {k: round(v, 2) for k, v in gain.items()})

print("\n== 3. What the autograd graph contains for the new components ==")
census = count_nodes(model(x).sum())
print("  FFT / complex Nodes:", {k: v for k, v in census.items() if "Fft" in k or "Complex" in k or "Abs" in k})
print("  total Nodes:", sum(census.values()), "| attention Nodes:", {k: v for k, v in census.items() if "Attention" in k})

print("\n== 4. Verify the hand-written spectral path with gradcheck (float64) ==")
fft64 = MultiScaleFFT(2, 8, 8).double()
inp = torch.randn(1, 2, 8, 8, dtype=torch.float64, requires_grad=True)
print("  gradcheck MultiScaleFFT  :", torch.autograd.gradcheck(fft64, (inp,)))
sa64 = SpectralChannelAttention(4, r=2).double()
print("  gradcheck SpectralChanAtt:", torch.autograd.gradcheck(sa64, (torch.randn(1, 4, 8, 8, dtype=torch.float64, requires_grad=True),)))

print("\n== 5. Activation memory per component (batch 32) ==")
meter = SavedTensorMeter(exclude_params=(model,))
with meter.track():
    loss = F.cross_entropy(model(x), y)
print(f"  whole model: {mb(meter.unique_bytes)}; per component (from step 2):",
      {r['module']: f"{r['saved_bytes'] / 2**10:.0f} KiB" for r in gi.records})
del loss

print("\n== 6. Attribution: train full model vs ablations, 3 seeds each ==")
Xtr, Ytr = gratings(1024, seed=1)
Xte, Yte = gratings(512, seed=2)


def run(seed, ablated=None, steps=200):
    torch.manual_seed(seed); m = SpectralViT(); opt = torch.optim.AdamW(m.parameters(), lr=3e-3)
    w0 = [f.detach().clone() for f in m.fft.filters]
    g = torch.Generator().manual_seed(seed)              # same batches for every variant of a seed
    ctx = ablate(m, ablated) if ablated else torch.autograd.graph.saved_tensors_hooks(lambda t: t, lambda t: t)
    with ctx:
        for _ in range(steps):
            idx = torch.randint(0, len(Xtr), (64,), generator=g)
            loss = F.cross_entropy(m(Xtr[idx]), Ytr[idx])
            opt.zero_grad(set_to_none=True); loss.backward(); opt.step()
        with torch.no_grad():
            acc = (m(Xte).argmax(-1) == Yte).float().mean().item()
    drift = max(((f.detach() - f0).norm() / f0.norm()).item() for f, f0 in zip(m.fft.filters, w0))
    return acc, drift


res = {v: [run(s, v) for s in range(3)] for v in (None, "fft", "spec_attn", "nested")}
full = [a for a, _ in res[None]]
print(f"  full model           test acc {st.mean(full):.3f} ± {st.stdev(full):.3f}  {[round(a, 3) for a in full]}")
for v in ("fft", "spec_attn", "nested"):
    accs = [a for a, _ in res[v]]
    diffs = [a - f for a, f in zip(accs, full)]          # PAIRED by seed: same init stream, same batches
    print(f"  without {v:12s} test acc {st.mean(accs):.3f} ± {st.stdev(accs):.3f}   paired Δ vs full: "
          f"{st.mean(diffs):+.3f} ± {st.stdev(diffs):.3f}  {[round(d, 3) for d in diffs]}")
print("  FFT filter drift from init, ||W - W0|| / ||W0||, full model:", [round(d, 4) for _, d in res[None]])
