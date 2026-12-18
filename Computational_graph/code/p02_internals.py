"""Part 2 - where the graph lives: grad_fn, next_functions, AccumulateGrad, saved tensors,
version counters, hooks, accumulation across branches, non-differentiable ops."""
import torch
import torch.nn as nn

torch.manual_seed(0)

print("== 1. Leaves, grad_fn and the edge list ==")
W = torch.randn(3, 4, requires_grad=True)          # leaf, requires grad
x = torch.randn(2, 4)                              # leaf, constant
h = x @ W.T                                        # non-leaf: MmBackward0
z = h.relu().sum()
print("W.is_leaf", W.is_leaf, "| W.grad_fn", W.grad_fn)
print("x.requires_grad", x.requires_grad, "| x.grad_fn", x.grad_fn)
print("h.grad_fn       ", h.grad_fn.name(), "| isinstance Node:", isinstance(h.grad_fn, torch.autograd.graph.Node))
print("z.grad_fn.next_functions        ", z.grad_fn.next_functions)
print("h.grad_fn.next_functions        ", h.grad_fn.next_functions)
t_node = h.grad_fn.next_functions[1][0]   # PermuteBackward0 (W.T is a view of W)
acc = t_node.next_functions[0][0]
print("AccumulateGrad.variable is W ?   ", acc.variable is W)

print("\n== 2. Saved tensors ([private] _saved_* attributes, documented for debugging) ==")
mm = h.grad_fn
print("MmBackward0 saved self  :", tuple(mm._saved_self.shape), " -> x (needed for dL/dW = g^T x)")
print("MmBackward0 saved mat2  :", mm._saved_mat2, " -> W.T NOT stored: x.requires_grad=False, so dL/dx is never needed")
print("attrs:", sorted(a for a in dir(mm) if a.startswith("_saved")))
e = W.exp()
print("ExpBackward0 saves its RESULT:", e.equal(e.grad_fn._saved_result), " (d/dx e^x = e^x)")

print("\n== 3. Who holds the graph? The OUTPUT tensor (via grad_fn). ==")
import gc
from graph_utils import SavedTensorMeter
meter = SavedTensorMeter()
with meter.track():
    y = (torch.randn(1000, 1000, requires_grad=True).sigmoid() * 2).sum()   # saves a 4 MB result
print(f"live saved bytes while y is referenced : {meter.live_bytes/2**20:.2f} MiB")
del y; gc.collect()
print(f"live saved bytes after `del y`         : {meter.live_bytes/2**20:.2f} MiB  <- graph freed with its root")
print("\n== 4. Multiple paths to one leaf: gradients are SUMMED ==")
p = torch.tensor(3.0, requires_grad=True)
out = p * p + torch.sin(p)          # two uses of p -> two edges into AccumulateGrad(p)
out.backward()
print(f"dout/dp = {p.grad.item():.6f}   analytic 2p + cos p = {(2 * 3 + torch.cos(torch.tensor(3.0))).item():.6f}")
out2 = p * 10
out2.backward()                      # .grad accumulates ACROSS backward calls too
print("after a second backward without zero_grad:", p.grad.item(), "(= previous + 10)")

print("\n== 5. Version counter: in-place on a saved tensor is detected ==")
a = torch.randn(3, requires_grad=True)
b = a.sigmoid()                      # SigmoidBackward0 saves its result b
print("b._version before:", b._version)
b.mul_(2)                            # in-place: bumps version, invalidates the saved copy
print("b._version after :", b._version)
try:
    b.sum().backward()
except RuntimeError as err:
    print("RuntimeError:", str(err).split(";")[0][:150])
a2 = torch.randn(3, requires_grad=True)
c = a2.sigmoid()
c = c * 2                            # out-of-place: new tensor, saved copy intact
c.sum().backward(); print("out-of-place works, grad:", a2.grad.shape)

print("\n== 6. Hooks: tensor hook, Node pre-hook and post-hook ==")
q = torch.tensor([1.0, 2.0], requires_grad=True)
r = q * 3
r.register_hook(lambda g: print("  tensor hook on r     grad =", g.tolist()))
r.grad_fn.register_prehook(lambda gout: print("  Node prehook  MulBackward0 grad_outputs =", [g.tolist() for g in gout]))
r.grad_fn.register_hook(lambda gin, gout: print("  Node hook     MulBackward0 grad_inputs  =", [g.tolist() for g in gin if g is not None]))
(r ** 2).sum().backward()
print("  q.grad =", q.grad.tolist(), "(= 2r * 3 = 18q)")

print("\n== 7. Non-differentiable ops and requires_grad=False ==")
v = torch.tensor([0.4, 1.6, -2.3], requires_grad=True)
print("round  grad_fn:", v.round().grad_fn.name(), "-> gradient", torch.autograd.grad(v.round().sum(), v)[0].tolist())
print("argmax result requires_grad:", v.argmax().requires_grad, "(integer output; graph is cut)")
z0 = torch.tensor(0.0, requires_grad=True)
print("relu'(0) chosen by PyTorch:", torch.autograd.grad(z0.relu(), z0)[0].item(), "(a subgradient; the math is undefined there)")
lin = nn.Linear(4, 2)
lin.weight.requires_grad_(False)          # frozen weight: no AccumulateGrad edge for it
o = lin(torch.randn(1, 4)).sum()
print("frozen-weight graph:", o.grad_fn.next_functions[0][0].name(), "->",
      [type(n).__name__ if n else None for n, _ in o.grad_fn.next_functions[0][0].next_functions])
