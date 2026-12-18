"""Part 3 - define-by-run: the graph is whatever Python actually executed."""
import torch
import torch.nn as nn
from graph_utils import count_nodes, print_tree, to_mermaid

torch.manual_seed(0)


class Network(nn.Module):
    def __init__(self):
        super().__init__()
        self.layer1 = nn.Linear(8, 8)
        self.layer2 = nn.Sequential(nn.Linear(8, 16), nn.Tanh(), nn.Linear(16, 8))
        self.activation = nn.GELU()
        self.output = nn.Linear(8, 1)

    def forward(self, x):
        if x.mean() > 0:            # Python bool -> data-dependent control flow
            x = self.layer1(x)
        else:
            x = self.layer2(x)
        x = self.activation(x)
        return self.output(x)


net = Network()
x_pos = torch.randn(4, 8).abs()      # mean > 0
x_neg = -torch.randn(4, 8).abs()     # mean < 0
for tag, xin in [("POSITIVE input", x_pos), ("NEGATIVE input", x_neg)]:
    out = net(xin).sum()
    print(f"== {tag}: node counts {count_nodes(out)}")
    print_tree(out, net, show_saved=False)
    net.zero_grad()
    out.backward()
    touched = [n for n, p in net.named_parameters() if p.grad is not None]
    print("   params that received .grad:", touched, "\n")

# Mermaid text for the page (both branches)
with open("_out_p03_pos.mmd", "w") as f:
    f.write(to_mermaid(net(x_pos).sum(), net, direction="TB", root_label="out.sum()"))
with open("_out_p03_neg.mmd", "w") as f:
    f.write(to_mermaid(net(x_neg).sum(), net, direction="TB", root_label="out.sum()"))

print("== Loops unroll into the graph: a tiny RNN over variable-length sequences ==")
cell = nn.RNNCell(4, 4)
for T in (1, 3, 6):
    h = torch.zeros(1, 4)
    for t in range(T):               # each iteration appends new nodes
        h = cell(torch.randn(1, 4), h)
    loss = h.sum()
    print(f"T={T}: {sum(count_nodes(loss).values()):3d} backward nodes  {count_nodes(loss)}")


print("\n== Custom autograd.Function participates like a built-in op ==")
class SquarePlus(torch.autograd.Function):
    """f(x) = (x + sqrt(x^2 + b)) / 2, a smooth ReLU. Backward written by hand."""

    @staticmethod
    def forward(ctx, x, b=4.0):
        r = torch.sqrt(x * x + b)
        ctx.save_for_backward(x, r)        # becomes the node's saved tensors
        return (x + r) / 2

    @staticmethod
    def backward(ctx, g):
        x, r = ctx.saved_tensors
        return g * 0.5 * (1 + x / r), None  # one grad per forward input (None for b)


xs = torch.randn(5, dtype=torch.float64, requires_grad=True)
ys = SquarePlus.apply(xs)
print("grad_fn:", type(ys.grad_fn).__name__, "| next:", [type(n).__name__ for n, _ in ys.grad_fn.next_functions if n])
print("gradcheck (finite differences vs our backward):", torch.autograd.gradcheck(SquarePlus.apply, (xs,)))
