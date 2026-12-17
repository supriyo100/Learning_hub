"""Part 4 - graph lifecycle and memory: creation, saved activations, backward, release, retention."""
import gc
import torch
import torch.nn as nn
from graph_utils import SavedTensorMeter, mb

torch.manual_seed(0)
model = nn.Sequential(*[nn.Sequential(nn.Linear(512, 512), nn.GELU()) for _ in range(8)], nn.Linear(512, 1))
x = torch.randn(256, 512)

print("== 1-4. Creation, expansion and saved-activation growth during forward ==")
meter = SavedTensorMeter(exclude_params=(model,))
with meter.track():
    h = x
    for i, block in enumerate(model[:-1]):
        h = block(h)
        if i in (0, 3, 7):
            print(f"after block {i}: live saved activations = {mb(meter.live_bytes)}")
    loss = model[-1](h).pow(2).mean()
print(f"after loss       : live saved activations = {mb(meter.live_bytes)}  ({meter.n_saved} saved slots)")
per_block = 256 * 512 * 4 * 2
print(f"theory per block : Linear saves input (B*D*4 B) + GELU saves its input -> {mb(per_block)} x 8 = {mb(8 * per_block)}")

print("\n== 5-7. backward(): gradients flow, saved tensors are FREED ==")
loss.backward()
print(f"after backward   : live saved activations = {mb(meter.live_bytes)}")
print("loss.grad_fn still exists? ", loss.grad_fn is not None, "-> the node objects survive while `loss` lives;")
try:
    loss.backward()
except RuntimeError as e:
    print("second backward  :", str(e).split(".")[0])
try:
    _ = loss.grad_fn.next_functions[0][0]._saved_self
except RuntimeError as e:
    print("accessing a saved tensor after backward:", str(e).split(".")[0])

print("\n== retain_graph=True keeps the saved tensors for another pass ==")
model.zero_grad()
meter2 = SavedTensorMeter(exclude_params=(model,))
with meter2.track():
    loss = model(x).pow(2).mean()
loss.backward(retain_graph=True)
print(f"after backward(retain_graph=True): live = {mb(meter2.live_bytes)}")
g1 = model[0][0].weight.grad.clone()
loss.backward()                      # allowed; grads ACCUMULATE
print("second backward allowed, grad doubled:", torch.allclose(model[0][0].weight.grad, 2 * g1))
print(f"after final backward             : live = {mb(meter2.live_bytes)}")

print("\n== 8. Graph reclamation is reference counting: the last reference to the root frees it ==")
meter3 = SavedTensorMeter(exclude_params=(model,))
with meter3.track():
    loss = model(x).pow(2).mean()
print(f"graph built, no backward : live = {mb(meter3.live_bytes)}")
del loss
print(f"after `del loss`         : live = {mb(meter3.live_bytes)}  (no backward needed to free it)")

print("\n== Leak: storing the loss TENSOR keeps every graph alive ==")
meter4 = SavedTensorMeter(exclude_params=(model,))
history_bad, history_good = [], []
with meter4.track():
    for step in range(5):
        loss = model(x).pow(2).mean()
        history_bad.append(loss)             # keeps grad_fn -> whole graph -> activations
print(f"5 un-backwarded losses kept in a list : live = {mb(meter4.live_bytes)}")
history_bad.clear(); del loss; gc.collect()
with meter4.track():
    for step in range(5):
        loss = model(x).pow(2).mean()
        history_good.append(loss.item())     # Python float: no graph reference
print(f"same loop storing loss.item()         : live = {mb(meter4.live_bytes)} (only the most recent `loss` is alive)")
del loss

print("\n== Leak via closure: a hook or lambda capturing a graph-connected tensor ==")
meter5 = SavedTensorMeter(exclude_params=(model,))
callbacks = []


def register_logger(inp):
    act = model[:4](inp)                      # graph-connected activation (local variable)
    callbacks.append(lambda: act.norm())      # the closure cell keeps act -> act.grad_fn -> subgraph
    return act.detach()                       # caller only sees a detached copy...


with meter5.track():
    _ = register_logger(x)
print(f"closure alive : live = {mb(meter5.live_bytes)}   <- ...yet the subgraph is still alive")
callbacks.clear()
print(f"closure freed : live = {mb(meter5.live_bytes)}")

print("\n== detach / no_grad / inference_mode ==")
y = model(x)
d = y.detach()
print("detach: shares storage:", d.untyped_storage().data_ptr() == y.untyped_storage().data_ptr(),
      "| requires_grad:", d.requires_grad, "| grad_fn:", d.grad_fn)
with torch.no_grad():
    z = model(x)
print("no_grad: z.requires_grad =", z.requires_grad, "| z.grad_fn =", z.grad_fn)
with torch.inference_mode():
    w = model(x)
print("inference_mode: w.is_inference() =", w.is_inference())
try:
    (w * model[0][0].weight.sum()).sum().backward()
except RuntimeError as e:
    print("using an inference tensor in autograd ->", str(e).split(".")[0])

print("\n== create_graph=True: the backward pass itself is recorded (needed for higher-order grads) ==")
p = torch.randn(1000, requires_grad=True)
meter6 = SavedTensorMeter()
with meter6.track():
    f = (p.sin() * p).sum()
    (g,) = torch.autograd.grad(f, p, create_graph=True)
print("grad has grad_fn:", type(g.grad_fn).__name__, f"| saved slots grew to {meter6.n_saved}")
gp = (g ** 2).sum()                           # e.g. a gradient-penalty term
gp.backward()
print("gradient penalty backward OK; p.grad norm =", round(p.grad.norm().item(), 3))
