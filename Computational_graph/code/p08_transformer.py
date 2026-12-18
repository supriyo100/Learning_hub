"""Part 8 - the attention graph: shapes, hand-derived backward vs autograd, memory, FlashAttention, KV cache."""
import math
import torch
import torch.nn.functional as F
from graph_utils import SavedTensorMeter, count_nodes, mb

torch.manual_seed(0)
B, L, D, H = 2, 6, 16, 4
dh = D // H
X = torch.randn(B, L, D, dtype=torch.float64, requires_grad=True)
Wq, Wk, Wv, Wo = ((torch.randn(D, D, dtype=torch.float64) / math.sqrt(D)).requires_grad_() for _ in range(4))
ln = torch.nn.LayerNorm(D, dtype=torch.float64)

print("== 1. Forward with shapes ==")
def heads(t):                                    # (B, L, D) -> (B, H, L, dh)
    return t.view(B, L, H, dh).transpose(1, 2)
Q, K, V = heads(X @ Wq), heads(X @ Wk), heads(X @ Wv)
S = Q @ K.transpose(-2, -1) / math.sqrt(dh)      # scores
P = S.softmax(-1)                                # attention probabilities
O = P @ V                                        # weighted values
Oc = O.transpose(1, 2).reshape(B, L, D)          # concat heads
A = Oc @ Wo                                      # output projection
Y = ln(X + A)                                    # residual + LayerNorm (post-LN for this derivation)
for n, t in [("X", X), ("Q=XWq (heads)", Q), ("S=QK^T/sqrt(dh)", S), ("P=softmax(S)", P), ("O=PV", O),
             ("concat(O)", Oc), ("A=concat(O)Wo", A), ("Y=LN(X+A)", Y)]:
    print(f"  {n:18s} {tuple(t.shape)!s:16s} grad_fn={type(t.grad_fn).__name__ if t.grad_fn else '-'}")
print("  autograd nodes for one attention layer:", sum(count_nodes(Y.sum()).values()))

print("\n== 2. Backward by hand vs autograd ==")
G = torch.randn_like(Y)                          # upstream gradient dL/dY
grads = torch.autograd.grad(Y, [Q, K, V, P, S], G, retain_graph=True)
gQ_ag, gK_ag, gV_ag, gP_ag, gS_ag = grads
dA = torch.autograd.grad(Y, A, G, retain_graph=True)[0]          # through LayerNorm
dOc = dA @ Wo.T
dO = dOc.view(B, L, H, dh).transpose(1, 2)
dV = P.transpose(-2, -1) @ dO                    # O = P V        -> dV = P^T dO
dP = dO @ V.transpose(-2, -1)                    #                -> dP = dO V^T
dS = P * (dP - (dP * P).sum(-1, keepdim=True))   # softmax Jacobian-vector product (row-wise)
dQ = dS @ K / math.sqrt(dh)                      # S = Q K^T/sqrt(dh) -> dQ = dS K / sqrt(dh)
dK = dS.transpose(-2, -1) @ Q / math.sqrt(dh)    #                    -> dK = dS^T Q / sqrt(dh)
for n, mine, ref in [("dV", dV, gV_ag), ("dP", dP, gP_ag), ("dS", dS, gS_ag), ("dQ", dQ, gQ_ag), ("dK", dK, gK_ag)]:
    print(f"  {n}: max |hand - autograd| = {(mine - ref).abs().max().item():.2e}")
print("  softmax rows: each dS row sums to", f"{dS.sum(-1).abs().max().item():.1e}", "(gradient is orthogonal to 1)")

print("\n== 3. Residual path: dL/dX = dL/dX(direct) + dL/dX(through attention) ==")
gX_total = torch.autograd.grad(Y, X, G, retain_graph=True)[0]
Xd = X.detach().requires_grad_(True)             # recompute with the residual's skip edge only
Y_skip = ln(Xd + A.detach())
g_skip = torch.autograd.grad(Y_skip, Xd, G)[0]
g_attn = gX_total - g_skip
print(f"  |dL/dX total| = {gX_total.norm():.3f} = skip term {g_skip.norm():.3f} (+) attention term {g_attn.norm():.3f}")
print("  skip term = J_LN^T G does not depend on Wq, Wk, Wv, Wo: even if attention's Jacobian -> 0,")
print("  this edge still delivers gradient to X. That floor is why residual stacks train at depth.")

print("\n== 4. Activation memory: explicit attention vs fused SDPA (CPU flash kernel) ==")
h, d = 4, 32
print("    L    explicit softmax(QK^T)V   F.scaled_dot_product_attention   ratio")
for L2 in (256, 512, 1024, 2048):
    q, k, v = (torch.randn(1, h, L2, d, requires_grad=True) for _ in range(3))
    m1, m2 = SavedTensorMeter(), SavedTensorMeter()
    with m1.track():
        o1 = ((q @ k.transpose(-2, -1)) / math.sqrt(d)).softmax(-1) @ v
    with m2.track():
        o2 = F.scaled_dot_product_attention(q, k, v)
    print(f"  {L2:5d}   {mb(m1.unique_bytes)}               {mb(m2.unique_bytes)}           {m1.unique_bytes / m2.unique_bytes:5.1f}x"
          f"   same output: {torch.allclose(o1, o2, atol=1e-5)}")
print("  fused node:", type(o2.grad_fn).__name__)

print("\n== 5. KV cache is NOT part of the autograd graph ==")
Wk2, Wv2, Wq2 = (torch.randn(D, D) for _ in range(3))
with torch.inference_mode():
    cache_k, cache_v, x_t = [], [], torch.randn(1, 1, D)
    for t in range(4):                            # autoregressive decoding, one token at a time
        cache_k.append(x_t @ Wk2); cache_v.append(x_t @ Wv2)
        Kc, Vc = torch.cat(cache_k, 1), torch.cat(cache_v, 1)        # (1, t+1, D)
        att = ((x_t @ Wq2) @ Kc.transpose(1, 2) / math.sqrt(D)).softmax(-1)
        x_t = att @ Vc
    print(f"  cache K shape {tuple(Kc.shape)}  requires_grad={Kc.requires_grad}  grad_fn={Kc.grad_fn}  inference={Kc.is_inference()}")
    print("  per step cost O(t*D) instead of recomputing O(t^2*D); memory O(layers*t*D), no saved activations")
