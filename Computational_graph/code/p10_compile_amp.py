"""Part 10 - how autocast and torch.compile change the recorded graph (CPU-verifiable)."""
import torch
import torch.nn as nn
from graph_utils import SavedTensorMeter, count_nodes, mb

torch.manual_seed(0)
m = nn.Sequential(nn.Linear(1024, 1024), nn.GELU(), nn.Linear(1024, 1024), nn.GELU(), nn.Linear(1024, 1))
x = torch.randn(512, 1024)


def profile(label, fn):
    meter = SavedTensorMeter(exclude_params=(m,))
    with meter.track():
        out = fn()
    print(f"{label:28s} saved={mb(meter.unique_bytes)}  nodes={count_nodes(out.float().sum())}")
    return out


print("== eager fp32 vs autocast bf16 ==")
profile("eager fp32", lambda: m(x))
def amp():
    with torch.autocast("cpu", dtype=torch.bfloat16):
        return m(x)
y = profile("autocast bf16", amp)
print("output dtype under autocast:", y.dtype, "| params stay", m[0].weight.dtype)

print("\n== torch.compile (aot_eager backend: AOTAutograd without codegen) ==")
cm = torch.compile(m, backend="aot_eager")
cm(x)                                                        # first call compiles
out = profile("compiled", lambda: cm(x))
out.sum().backward()
print("one opaque backward Node replaces the per-op graph; grads still land in .grad:",
      m[0].weight.grad is not None)
