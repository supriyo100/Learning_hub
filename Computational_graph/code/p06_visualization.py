"""Part 6 - the same model seen as: module tree, FX dataflow graph, autograd graph, profiler trace."""
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.fx import symbolic_trace
from torch.profiler import ProfilerActivity, profile, record_function
from torch.utils.checkpoint import checkpoint
from graph_utils import SavedTensorMeter, count_nodes, mb, to_mermaid
from models import SelfAttentionBlock

torch.manual_seed(0)


class TinyNet(nn.Module):
    def __init__(self, d=32):
        super().__init__()
        self.proj = nn.Linear(16, d)
        self.block = SelfAttentionBlock(d, heads=4)
        self.out = nn.Linear(d, 3)

    def forward(self, x):
        h = F.relu(self.proj(x))
        h = self.block(h)
        return self.out(h.mean(1))


net = TinyNet()
x = torch.randn(4, 10, 16)

print("== 1. MODULE ARCHITECTURE GRAPH: ownership of parameters (static, no data) ==")
for name, m in net.named_modules():
    if name.count(".") <= 2:
        own = sum(p.numel() for p in m.parameters(recurse=False))
        print(f"  {name or '<root>':22s} {type(m).__name__:20s} own params={own}")

print("\n== 2. DATAFLOW GRAPH via torch.fx: what forward() calls (symbolic, no gradients) ==")
gm = symbolic_trace(net)
for node in gm.graph.nodes:
    print(f"  {node.op:14s} {node.name:22s} target={str(node.target)[:40]:40s} args={[str(a) for a in node.args][:2]}")

print("\n== 3. COMPUTATIONAL (autograd) GRAPH: what backward will execute ==")
loss = net(x).logsumexp(-1).mean()
print("  node census:", count_nodes(loss))
with open("_out_p06_autograd.mmd", "w") as f:
    f.write(to_mermaid(loss, net, direction="TB", root_label="loss"))

print("\n== 4. PROFILING TRACE: what actually ran, how long, how much memory ==")
with profile(activities=[ProfilerActivity.CPU], record_shapes=True, profile_memory=True) as prof:
    with record_function("forward"):
        loss = net(x).logsumexp(-1).mean()
    with record_function("backward"):
        loss.backward()
print(prof.key_averages().table(sort_by="self_cpu_time_total", row_limit=8, max_name_column_width=38))
# prof.export_chrome_trace("trace.json")  -> open in https://ui.perfetto.dev

print("== 5. Activation checkpointing: trade compute for saved activations ==")
big = SelfAttentionBlock(256, heads=8)
xb = torch.randn(8, 256, 256, requires_grad=True)
for use_ckpt in (False, True):
    meter = SavedTensorMeter(exclude_params=(big,))
    with meter.track():
        out = checkpoint(big, xb, use_reentrant=False) if use_ckpt else big(xb)
    live = meter.live_bytes
    out.pow(2).mean().backward()
    g = xb.grad.clone(); xb.grad = None; big.zero_grad()
    print(f"  checkpoint={use_ckpt!s:5}  activations held between forward and backward: {mb(live)}")
    if not use_ckpt:
        g_ref = g
print("  identical input gradients:", torch.allclose(g, g_ref, atol=1e-6))
