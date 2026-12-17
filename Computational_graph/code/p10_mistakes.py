"""Part 10 - ten production mistakes, each made measurable (retained bytes, errors, wrong gradients)."""
import copy
import gc
import warnings
import torch
import torch.nn as nn
from graph_utils import SavedTensorMeter, mb

torch.manual_seed(0)
model = nn.Sequential(nn.Linear(512, 512), nn.GELU(), nn.Linear(512, 512), nn.GELU(), nn.Linear(512, 1))
x = torch.randn(512, 512)
meter = lambda: SavedTensorMeter(exclude_params=(model,))


def first_line(e):
    return str(e).strip().splitlines()[0][:110]


print("1. Retaining graphs unnecessarily")
m = meter()
with m.track():
    loss = model(x).pow(2).mean(); loss.backward(retain_graph=True)     # BAD: nothing reuses it
print(f"   retain_graph=True : held after backward {mb(m.live_bytes)}"); del loss
m = meter()
with m.track():
    loss = model(x).pow(2).mean(); loss.backward()
print(f"   default           : held after backward {mb(m.live_bytes)}"); del loss

print("2. Storing loss tensors instead of scalars")
m, hist = meter(), []
with m.track():
    for _ in range(4):
        hist.append(model(x).pow(2).mean())                             # BAD (no backward in eval loop)
print(f"   list of tensors   : {mb(m.live_bytes)}   -> use loss.item() / loss.detach()"); hist.clear()

print("3. Forgetting detach when logging activations from a hook (eval loop, no backward)")
for label, fn in [("store `out`         ", lambda mod, a, out: store.append(out)),               # BAD
                  ("store out.detach()  ", lambda mod, a, out: store.append(out.detach())),      # OK
                  ("store a float stat  ", lambda mod, a, out: store.append(out.detach().std().item()))]:  # BEST
    store = []
    h = model[3].register_forward_hook(fn)
    m = meter()
    with m.track():
        for _ in range(4):
            model(x)                                   # result discarded, as in a validation loop
    h.remove()
    kept = sum(t.numel() * 4 for t in store if isinstance(t, torch.Tensor))
    print(f"   {label}: graph-held {mb(m.live_bytes)}  + stored tensors {mb(kept)}")
store.clear()

print("4. Repeated backward without retain_graph")
loss = model(x).pow(2).mean(); loss.backward()
try:
    loss.backward()
except RuntimeError as e:
    print("   ", first_line(e))
del loss

print("5. Incorrect create_graph=True in a plain training step")
model.zero_grad(set_to_none=True)
m = meter()
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    with m.track():
        loss = model(x).pow(2).mean(); loss.backward(create_graph=True)  # BAD: no higher-order grad needed
    print("   warning:", first_line(w[0].message) if w else None)
del loss; gc.collect()
print(f"   p.grad.requires_grad={model[0].weight.grad.requires_grad}; held via .grad -> {mb(m.live_bytes)}")
model.zero_grad(set_to_none=True); gc.collect()
print(f"   after zero_grad(set_to_none=True) -> {mb(m.live_bytes)}")

print("6. In-place operations")
w_leaf = torch.randn(3, requires_grad=True)
try:
    w_leaf += 1
except RuntimeError as e:
    print("    leaf :", first_line(e))
a = torch.randn(3, requires_grad=True); b = a.exp(); b.add_(1)
try:
    b.sum().backward()
except RuntimeError as e:
    print("    saved:", first_line(e))
with torch.no_grad():
    w_leaf += 1                                                          # GOOD: optimizer-style update
print("    torch.no_grad() update on a leaf is fine; version now", w_leaf._version)

print("7. Accidentally disabling gradients")
torch.set_grad_enabled(False)                                            # e.g. left over from an eval helper
loss = model(x).pow(2).mean()
torch.set_grad_enabled(True)
try:
    loss.backward()
except RuntimeError as e:
    print("   ", first_line(e))
frozen = sum(not p.requires_grad for p in model.parameters())
print("    guard: assert loss.requires_grad and loss.grad_fn is not None; frozen params =", frozen)

print("8. Keeping references to the graph on a module attribute")
class Leaky(nn.Module):
    def __init__(self):
        super().__init__(); self.lin = nn.Linear(512, 512)
    def forward(self, z):
        self.last = torch.relu(self.lin(z))                              # BAD: attribute keeps graph
        return self.last
leaky = Leaky()
m = SavedTensorMeter(exclude_params=(leaky,))
with m.track():
    out = leaky(x)
del out; gc.collect()
print(f"   after `del out`, still held by leaky.last: {mb(m.live_bytes)}")
leaky.last = None; gc.collect()
print(f"   after clearing attribute               : {mb(m.live_bytes)}")

print("9. Incorrect gradient accumulation")
def grads(fn):
    model.zero_grad(set_to_none=True); fn(); return model[0].weight.grad.clone()
full = grads(lambda: model(x).pow(2).mean().backward())
wrong = grads(lambda: [model(c).pow(2).mean().backward() for c in x.chunk(4)])
right = grads(lambda: [(model(c).pow(2).mean() / 4).backward() for c in x.chunk(4)])
print(f"   no /k scaling : ratio to full-batch grad = {(wrong.norm() / full.norm()).item():.2f}")
print(f"   loss / k      : matches full batch -> {torch.allclose(right, full, atol=1e-6)}")

print("10. Unnecessary (deep) copies")
hid = model[0](x)
try:
    copy.deepcopy(hid)
except RuntimeError as e:
    print("   deepcopy non-leaf:", first_line(e))
c1 = hid.clone()
print("   hid.clone() stays in the graph:", type(c1.grad_fn).__name__, "+ allocates", mb(c1.numel() * 4))
c2 = hid.detach()
print("   hid.detach() shares storage   :", c2.untyped_storage().data_ptr() == hid.untyped_storage().data_ptr(),
      "-> use detach().clone() only if you will mutate it")
