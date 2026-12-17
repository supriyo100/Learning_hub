"""Part 1 - y = 3x^2 + 2x + 5 : forward, graph, backward, and three ways to differentiate."""
import torch
from graph_utils import print_tree

# ---- 1. Forward execution: every primitive op becomes a node ---------------------------
x = torch.tensor(2.0, requires_grad=True)       # leaf: created by the user
a = x ** 2          # a = 4      PowBackward0   saves x (needs it for 2x)
b = 3 * a           # b = 12     MulBackward0   saves the scalar 3 (not a tensor)
c = 2 * x           # c = 4      MulBackward0
d = b + c           # d = 16     AddBackward0   saves nothing (gradient of + is 1)
y = d + 5           # y = 21     AddBackward0

for name, t in [("x", x), ("a", a), ("b", b), ("c", c), ("d", d), ("y", y)]:
    print(f"{name} = {t.item():5.1f}   is_leaf={t.is_leaf!s:5}  grad_fn={type(t.grad_fn).__name__ if t.grad_fn else None}")

print("\n---- 2. The backward graph hanging off y.grad_fn ----")
print_tree(y)

# ---- 3. Backward traversal ---------------------------------------------------------------
y.backward()        # seeds dy/dy = 1 and runs the engine
print(f"\nautograd dy/dx at x=2 : {x.grad.item()}   (analytic 6x+2 = {6 * 2 + 2})")

# ---- 4. The same reverse sweep by hand (what the engine just did) ------------------------
g_y = 1.0
g_d = g_y * 1.0                  # AddBackward0 : d(d+5)/dd = 1
g_b = g_d * 1.0                  # AddBackward0 : d(b+c)/db = 1
g_c = g_d * 1.0                  #                d(b+c)/dc = 1
g_a = g_b * 3.0                  # MulBackward0 : d(3a)/da = 3
g_x_from_a = g_a * 2 * 2.0       # PowBackward0 : d(x^2)/dx = 2x, x=2  -> uses SAVED x
g_x_from_c = g_c * 2.0           # MulBackward0 : d(2x)/dx = 2
print(f"manual reverse sweep : {g_x_from_a} + {g_x_from_c} = {g_x_from_a + g_x_from_c}"
      "   <- two paths reach x, AccumulateGrad sums them")

# ---- 5. Numerical vs automatic ----------------------------------------------------------
f = lambda v: 3 * v**2 + 2 * v + 5
for h in (1e-1, 1e-4, 1e-8, 1e-12):
    fd32 = (f(torch.tensor(2.0 + h)) - f(torch.tensor(2.0 - h))) / (2 * h)
    fd64 = (f(torch.tensor(2.0 + h, dtype=torch.float64)) - f(torch.tensor(2.0 - h, dtype=torch.float64))) / (2 * h)
    print(f"central difference h={h:7.0e}  float32 -> {fd32.item():14.6f}   float64 -> {fd64.item():.10f}")

# ---- 6. Second derivative: differentiate the backward graph itself -------------------------
x2 = torch.tensor(2.0, requires_grad=True)
y2 = 3 * x2**2 + 2 * x2 + 5
(dy,) = torch.autograd.grad(y2, x2, create_graph=True)   # dy is itself a graph node
(d2y,) = torch.autograd.grad(dy, x2)
print(f"\ndy/dx = {dy.item()} (grad_fn={type(dy.grad_fn).__name__}),  d2y/dx2 = {d2y.item()}  (analytic 6)")
