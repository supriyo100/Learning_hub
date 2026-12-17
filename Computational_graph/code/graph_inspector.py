"""GraphInspector - a reusable observability layer for any nn.Module (Parts 5, 9, 12).

Captures, per tracked module and per step:
  forward : input/output shapes, latency, activation stats, NaN/Inf, requires_grad, grad_fn,
            bytes saved for backward (attributed to the innermost tracked module)
  backward: latency (full-backward pre-hook -> hook), grad_output / grad_input norms, NaN/Inf
  params  : parameter norm, gradient norm, update ratio helper
Design rules that keep it from distorting what it measures:
  * hooks store Python floats/strings only - never a tensor - so no graph is retained;
  * activation stats are computed under torch.no_grad() on .detach()ed views;
  * every handle is removed on exit (context manager);
  * GPU timings synchronize (measurement mode, not for production throughput runs).
"""
from __future__ import annotations

import json
import math
import time
from contextlib import contextmanager
from dataclasses import dataclass, field

import torch
import torch.nn as nn


def _first_tensor(obj):
    if isinstance(obj, torch.Tensor):
        return obj
    if isinstance(obj, (tuple, list)):
        for o in obj:
            t = _first_tensor(o)
            if t is not None:
                return t
    if isinstance(obj, dict):
        return _first_tensor(list(obj.values()))
    return None


def _shapes(obj):
    if isinstance(obj, torch.Tensor):
        return list(obj.shape)
    if isinstance(obj, (tuple, list)):
        return [_shapes(o) for o in obj if o is not None]
    return None


def _norm(ts) -> float | None:
    ts = [t for t in ts if isinstance(t, torch.Tensor)]
    if not ts:
        return None
    return math.sqrt(sum(float(t.detach().float().pow(2).sum()) for t in ts))


@torch.no_grad()
def _stats(t: torch.Tensor) -> dict:
    f = t.detach().float()
    finite = torch.isfinite(f)
    n_bad = int((~finite).sum())
    if n_bad:
        f = f[finite]
    if f.numel() == 0:
        return {"nonfinite": n_bad}
    return {"mean": float(f.mean()), "std": float(f.std()) if f.numel() > 1 else 0.0,
            "min": float(f.min()), "max": float(f.max()),
            "frac_zero": float((f == 0).float().mean()), "nonfinite": n_bad}


class _Box:
    __slots__ = ("t", "__weakref__")

    def __init__(self, t):
        self.t = t


@dataclass
class GraphInspector:
    model: nn.Module
    names: list[str] | None = None          # explicit module names; default = direct children
    depth: int = 1                           # used when names is None
    raise_on_nonfinite: bool = False
    records: list[dict] = field(default_factory=list)
    step: int = 0

    def __post_init__(self):
        mods = dict(self.model.named_modules())
        if self.names is None:
            self.names = [n for n in mods if n and n.count(".") < self.depth]
        self.modules = {n: mods[n] for n in self.names}
        self._handles = []
        self._stack: list[str] = []
        self._t_fwd: dict[str, float] = {}
        self._t_bwd: dict[str, float] = {}
        self._rec: dict[str, dict] = {}
        self._seq = 0
        self._param_ptrs = {p.untyped_storage().data_ptr() for p in self.model.parameters()}
        self._cuda = next(self.model.parameters()).is_cuda

    # ---------------- timing helpers ----------------
    def _now(self):
        if self._cuda:
            torch.cuda.synchronize()
        return time.perf_counter()

    # ---------------- forward ----------------
    def _pre_fwd(self, name):
        def hook(mod, args):
            self._stack.append(name)
            r = self._rec.setdefault(name, {"step": self.step, "module": name, "type": type(mod).__name__,
                                            "saved_bytes": 0})
            r["in_shape"] = _shapes(args[0] if len(args) == 1 else args)
            if self._cuda:
                r["cuda_alloc_before"] = torch.cuda.memory_allocated()
            self._t_fwd[name] = self._now()
        return hook

    def _post_fwd(self, name):
        def hook(mod, args, out):
            r = self._rec[name]
            r["fwd_ms"] = (self._now() - self._t_fwd.pop(name)) * 1e3
            r["fwd_seq"] = self._seq          # completion order: inner modules finish first
            self._seq += 1
            t = _first_tensor(out)
            r["out_shape"] = _shapes(out)
            if t is not None:
                r["requires_grad"] = t.requires_grad
                r["grad_fn"] = type(t.grad_fn).__name__ if t.grad_fn is not None else None
                if t.is_floating_point():
                    r["act"] = _stats(t)
                    if r["act"].get("nonfinite") and self.raise_on_nonfinite:
                        raise FloatingPointError(f"non-finite activation in {name}")
            r["n_params"] = sum(p.numel() for p in mod.parameters())
            if self._cuda:
                r["cuda_alloc_delta"] = torch.cuda.memory_allocated() - r.pop("cuda_alloc_before")
            self._stack.pop()
        return hook

    # ---------------- saved tensors (activation memory) ----------------
    def _pack(self, t):
        if self._stack and t.untyped_storage().data_ptr() not in self._param_ptrs:
            self._rec[self._stack[-1]]["saved_bytes"] += t.numel() * t.element_size()
        return _Box(t.detach())          # detached alias: avoids the output->grad_fn->box cycle

    @staticmethod
    def _unpack(box):
        return box.t

    # ---------------- backward ----------------
    def _pre_bwd(self, name):
        def hook(mod, grad_output):
            self._t_bwd[name] = self._now()
            r = self._rec.get(name)
            if r is not None:
                r["grad_out_norm"] = _norm(grad_output)
        return hook

    def _post_bwd(self, name):
        def hook(mod, grad_input, grad_output):
            r = self._rec.get(name)
            if r is None:
                return
            if name in self._t_bwd:
                r["bwd_ms"] = (self._now() - self._t_bwd.pop(name)) * 1e3
            r["grad_in_norm"] = _norm(grad_input)
            bad = any(isinstance(g, torch.Tensor) and not torch.isfinite(g).all() for g in grad_input)
            r["grad_nonfinite"] = bad
            if bad and self.raise_on_nonfinite:
                raise FloatingPointError(f"non-finite gradient leaving {name}")
        return hook

    # ---------------- lifecycle ----------------
    def attach(self):
        for n, m in self.modules.items():
            self._handles += [m.register_forward_pre_hook(self._pre_fwd(n)),
                              m.register_forward_hook(self._post_fwd(n)),
                              m.register_full_backward_pre_hook(self._pre_bwd(n)),
                              m.register_full_backward_hook(self._post_bwd(n))]
        return self

    def detach(self):
        for h in self._handles:
            h.remove()
        self._handles.clear()

    @contextmanager
    def capture(self):
        """Wrap ONE forward+backward step."""
        self._rec, self._seq = {}, 0
        with torch.autograd.graph.saved_tensors_hooks(self._pack, self._unpack):
            yield self

    def end_step(self, **extra):
        """Call after backward(): adds parameter/gradient norms and stores the step's records."""
        for n, m in self.modules.items():
            r = self._rec.get(n)
            if r is None:          # module not executed this step (e.g. untaken branch)
                continue
            ps = [p for p in m.parameters() if p.requires_grad]
            r["param_norm"] = _norm(ps)
            r["grad_norm"] = _norm([p.grad for p in ps if p.grad is not None])
            if r["param_norm"] and r["grad_norm"]:
                r["grad_to_param"] = r["grad_norm"] / r["param_norm"]
            r.update(extra)
            self.records.append(r)
        self.step += 1

    def __enter__(self):
        return self.attach()

    def __exit__(self, *exc):
        self.detach()

    # ---------------- reporting ----------------
    def to_jsonl(self, path):
        with open(path, "w") as f:
            for r in self.records:
                f.write(json.dumps(r) + "\n")

    def table(self, step=None, cols=("type", "out_shape", "n_params", "fwd_ms", "bwd_ms",
                                     "saved_bytes", "grad_out_norm", "grad_norm", "grad_fn")):
        step = self.step - 1 if step is None else step
        rows = [r for r in self.records if r["step"] == step]
        w = max(len(r["module"]) for r in rows) + 1

        def fmt(v):
            if isinstance(v, float):
                return f"{v:.3g}"
            if isinstance(v, int) and v > 9999:
                return f"{v / 2**10:.0f}K"
            return str(v)
        head = "module".ljust(w) + " | " + " | ".join(cols)
        lines = [head, "-" * len(head)]
        for r in rows:
            lines.append(r["module"].ljust(w) + " | " + " | ".join(fmt(r.get(c)) for c in cols))
        return "\n".join(lines)


class PassThrough(nn.Module):
    """Ablation stand-in: returns its first input unchanged (works for multi-input blocks)."""
    def forward(self, x, *args, **kwargs):
        return x


@contextmanager
def ablate(model: nn.Module, name: str, replacement: nn.Module | None = None):
    """Temporarily replace submodule `name` (dotted path), by default with PassThrough(), for ablations."""
    parent_name, _, child = name.rpartition(".")
    parent = model.get_submodule(parent_name) if parent_name else model
    original = getattr(parent, child)
    setattr(parent, child, replacement if replacement is not None else PassThrough())
    try:
        yield model
    finally:
        setattr(parent, child, original)
