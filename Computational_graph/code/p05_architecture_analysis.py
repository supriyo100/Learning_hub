"""Part 5 - component-level and interaction analysis of a hybrid architecture."""
import warnings
import torch
import torch.nn as nn
import torch.nn.functional as F
from graph_inspector import GraphInspector
from graph_utils import count_nodes
from models import HybridNet, hybrid_batch

# embed receives integer tokens, so no module input requires grad; PyTorch warns that the full
# backward hook then fires on grad w.r.t. OUTPUTS only. Expected here, so silenced.
warnings.filterwarnings("ignore", message="Full backward hook is firing")
torch.manual_seed(0)
model = HybridNet()
tokens, ctx, y = hybrid_batch()

print("== A. Component-level: one instrumented step ==")
names = ["embed", "conv", "blocks.0", "blocks.0.attn", "blocks.0.ffn", "blocks.1", "ctx_encoder", "cross",
         "norm", "head", "aux_head"]
with GraphInspector(model, names=names) as gi:
    with gi.capture():
        logits, aux = model(tokens, ctx)
        loss = F.cross_entropy(logits, y) + 0.3 * F.cross_entropy(aux, y)
        loss.backward()
    gi.end_step(loss=loss.item())
print(gi.table(cols=("type", "in_shape", "out_shape", "n_params", "fwd_ms", "bwd_ms", "saved_bytes")))
print()
print(gi.table(cols=("grad_fn", "grad_out_norm", "grad_in_norm", "grad_norm", "grad_to_param")))
act = {r["module"]: r["act"] for r in gi.records if "act" in r}
print("\nactivation stats (mean / std / frac_zero):")
for n in ("embed", "conv", "blocks.0", "blocks.1", "cross", "norm"):
    a = act[n]
    print(f"  {n:10s} mean={a['mean']:+.3f} std={a['std']:.3f} min={a['min']:+.2f} max={a['max']:+.2f}")
gi.to_jsonl("_out_p05_records.jsonl")
print("\nautograd node census of the full step:", count_nodes(model(tokens, ctx)[0].sum()))

print("\n== B1. Dependency structure: which input positions influence output position 0? ==")
emb = model.embed(tokens[:1]).detach().requires_grad_(True)       # (1, L, D) treat as input
x = emb + model.pos[:, :32]
conv_out = model.conv(x)
(g_conv,) = torch.autograd.grad(conv_out[0, 0].sum(), emb, retain_graph=True)  # conv subgraph is reused below
attn_out = model.blocks[0](conv_out)
(g_attn,) = torch.autograd.grad(attn_out[0, 0].sum(), emb)
nz = lambda g: (g.abs().sum(-1)[0] > 0).nonzero().flatten().tolist()
print("after conv (k=5)  -> output[0] depends on positions", nz(g_conv))
print("after attention   -> output[0] depends on", len(nz(g_attn)), "of 32 positions (dense, all-to-all)")

print("\n== B2. Residual connections and gradient propagation through depth ==")
def deep(mode, depth=24, d=64):
    """mode: 'plain' = Linear+Tanh, 'ln' = LayerNorm+Linear+Tanh, 'res' = h + Linear(Tanh)"""
    mk = lambda: nn.Sequential(*([nn.LayerNorm(d)] if mode == "ln" else []), nn.Linear(d, d), nn.Tanh())
    layers = nn.ModuleList(mk() for _ in range(depth))
    h = torch.randn(16, d)
    for l in layers:
        h = h + l(h) if mode == "res" else l(h)
    h.pow(2).mean().backward()
    return [next(m for m in l if isinstance(m, nn.Linear)).weight.grad.norm().item() for l in layers]
rows = {}
for mode in ("plain", "ln", "res"):
    torch.manual_seed(1); rows[mode] = deep(mode)
print("layer        0        6       12       18       23   first/last")
for mode, g in rows.items():
    print(f"{mode:6s}", "  ".join(f"{g[i]:.1e}" for i in (0, 6, 12, 18, 23)), f"  {g[0] / g[-1]:.1e}")

print("\n== B3. Multiple losses on shared parameters: per-loss gradients and conflict ==")
model.zero_grad()
logits, aux = model(tokens, ctx)
l_main, l_aux = F.cross_entropy(logits, y), F.cross_entropy(aux, y)
shared = [p for n, p in model.named_parameters() if n.startswith(("embed", "conv"))]
g_main = torch.autograd.grad(l_main, shared, retain_graph=True)
g_aux = torch.autograd.grad(l_aux, shared, retain_graph=True)
flat = lambda gs: torch.cat([g.flatten() for g in gs])
gm, ga = flat(g_main), flat(g_aux)
print(f"|g_main|={gm.norm():.4f}  |g_aux|={ga.norm():.4f}  cosine={F.cosine_similarity(gm, ga, 0):+.3f}")
(l_main + 0.3 * l_aux).backward()
total = flat([p.grad for p in shared])
print("backward(total) == g_main + 0.3*g_aux :", torch.allclose(total, gm + 0.3 * ga, atol=1e-6),
      " <- AccumulateGrad sums contributions from both paths")
