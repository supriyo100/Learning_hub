"""Shared utilities for the computational-graph course.

Everything here uses PUBLIC PyTorch APIs except where marked [private]:
  * tensor.grad_fn / Node.next_functions / Node.name()      -> public (torch.autograd.graph.Node)
  * AccumulateGrad.variable                                    -> [private-ish] attribute, stable for years
  * grad_fn._saved_<name>                                      -> [private] debugging attributes (docs: "for
                                                                  educational or debugging purposes")
  * torch.autograd.graph.saved_tensors_hooks                   -> public
"""
from __future__ import annotations

import weakref
from collections import deque
from contextlib import contextmanager
from dataclasses import dataclass, field

import torch


# ---------------------------------------------------------------------------
# 1. Autograd graph walker  ->  text tree and Mermaid flowchart
# ---------------------------------------------------------------------------
def _param_names(module: torch.nn.Module | None) -> dict[int, str]:
    return {} if module is None else {id(p): n for n, p in module.named_parameters()}


def _saved_shapes(fn) -> list[str]:
    """[private] list `_saved_*` attributes of a backward node with their shapes."""
    out = []
    for attr in dir(fn):
        if not attr.startswith("_saved_"):
            continue
        try:
            v = getattr(fn, attr)
        except RuntimeError:  # saved tensors already freed by backward()
            out.append(f"{attr[7:]}=<freed>")
            continue
        if isinstance(v, torch.Tensor):
            out.append(f"{attr[7:]}={tuple(v.shape)}")
    return out


def walk(root: torch.Tensor, module: torch.nn.Module | None = None, show_saved: bool = False,
         max_nodes: int = 200):
    """Breadth-first walk over the backward graph that starts at root.grad_fn.

    Returns (nodes, edges): nodes = {id: label}, edges = [(src_id, dst_id)], where an edge
    src -> dst means "src passes a gradient to dst" (the direction backward() travels).
    """
    names = _param_names(module)
    nodes: dict[int, str] = {}
    edges: list[tuple[int, int]] = []
    if root.grad_fn is None:
        return nodes, edges
    q = deque([root.grad_fn])
    while q and len(nodes) < max_nodes:
        fn = q.popleft()
        if id(fn) in nodes:
            continue
        label = type(fn).__name__
        if label == "AccumulateGrad":
            var = fn.variable
            label = f"AccumulateGrad<br/>{names.get(id(var), 'leaf')} {tuple(var.shape)}"
        elif show_saved:
            saved = _saved_shapes(fn)
            if saved:
                label += "<br/><small>" + ", ".join(saved[:3]) + "</small>"
        nodes[id(fn)] = label
        for nxt, _input_nr in fn.next_functions:
            if nxt is None:  # input did not require grad -> no edge at all
                continue
            edges.append((id(fn), id(nxt)))
            q.append(nxt)
    return nodes, edges


def to_mermaid(root: torch.Tensor, module=None, show_saved=False, direction="TB", root_label="loss"):
    nodes, edges = walk(root, module, show_saved)
    ids = {k: f"n{i}" for i, k in enumerate(nodes)}
    shape = f" {tuple(root.shape)}" if root.dim() else ""
    lines = [f"flowchart {direction}", f'  R(["{root_label}{shape}"]):::root']
    if root.grad_fn is not None:
        lines.append(f"  R -.grad=1.-> {ids[id(root.grad_fn)]}")
    for k, lab in nodes.items():
        cls = "leaf" if lab.startswith("AccumulateGrad") else "op"
        lines.append(f'  {ids[k]}["{lab}"]:::{cls}')
    for a, b in dict.fromkeys(edges):  # de-duplicate, keep order
        lines.append(f"  {ids[a]} --> {ids[b]}")
    lines += ["  classDef root fill:#fff,stroke:#DE3412,stroke-width:2px;",
              "  classDef op fill:#fff5f2,stroke:#DE3412,color:#222832;",
              "  classDef leaf fill:#eef2f7,stroke:#48566B,color:#222832;"]
    return "\n".join(lines)


def print_tree(root: torch.Tensor, module=None, show_saved=True, max_depth=12):
    """Depth-first indented print of the backward graph (shared nodes print once)."""
    names, seen = _param_names(module), set()

    def rec(fn, depth):
        if fn is None or depth > max_depth:
            return
        tag = type(fn).__name__
        if tag == "AccumulateGrad":
            tag += f"  -> {names.get(id(fn.variable), 'leaf')} {tuple(fn.variable.shape)}"
        elif show_saved and (s := _saved_shapes(fn)):
            tag += "   saved: " + ", ".join(s)
        again = id(fn) in seen
        print("  " * depth + ("↳ " if depth else "") + tag + ("   (shared, see above)" if again else ""))
        if again:
            return
        seen.add(id(fn))
        for nxt, _ in fn.next_functions:
            rec(nxt, depth + 1)

    rec(root.grad_fn, 0)


def count_nodes(root: torch.Tensor) -> dict[str, int]:
    nodes, _ = walk(root, max_nodes=100_000)
    counts: dict[str, int] = {}
    for lab in nodes.values():
        k = lab.split("<br/>")[0]
        counts[k] = counts.get(k, 0) + 1
    return dict(sorted(counts.items(), key=lambda kv: -kv[1]))


# ---------------------------------------------------------------------------
# 2. Saved-tensor meter: what does the graph keep alive for backward?
# ---------------------------------------------------------------------------
class _Packed:
    """Wrapper returned by pack_hook. When autograd frees the saved slot (after backward,
    or when the graph is garbage collected) this object dies and the finalizer fires."""
    __slots__ = ("t", "__weakref__")

    def __init__(self, t):
        self.t = t


@dataclass
class SavedTensorMeter:
    """Measure activation memory held by the autograd graph, on CPU or GPU.

    total_bytes   : sum of nbytes over every saved slot (counts aliases twice)
    unique_bytes  : bytes of distinct storages, excluding parameter storages
    live_bytes    : unique non-parameter bytes still referenced by a live graph right now

    Not for double backward (create_graph=True): unpack returns a detached alias.
    """
    exclude_params: tuple = ()
    total_bytes: int = 0
    n_saved: int = 0
    _storages: dict = field(default_factory=dict)   # data_ptr -> nbytes
    _live: dict = field(default_factory=dict)       # data_ptr -> refcount
    _param_ptrs: set = field(default_factory=set)

    def __post_init__(self):
        for m in self.exclude_params:
            for p in m.parameters():
                self._param_ptrs.add(p.untyped_storage().data_ptr())

    @property
    def unique_bytes(self):
        return sum(self._storages.values())

    @property
    def live_bytes(self):
        return sum(self._storages[p] for p, c in self._live.items() if c > 0)

    def _pack(self, t: torch.Tensor):
        st = t.untyped_storage()
        ptr = st.data_ptr()
        self.total_bytes += t.numel() * t.element_size()
        self.n_saved += 1
        # store a DETACHED alias: same storage, but no grad_fn. Holding `t` itself would create
        # the cycle output -> grad_fn -> SavedVariable -> box -> output and leak the graph.
        box = _Packed(t.detach())
        if ptr not in self._param_ptrs:
            self._storages[ptr] = st.nbytes()
            self._live[ptr] = self._live.get(ptr, 0) + 1
            weakref.finalize(box, self._release, ptr)
        return box

    def _release(self, ptr):
        self._live[ptr] -= 1

    @staticmethod
    def _unpack(box: _Packed):
        return box.t

    @contextmanager
    def track(self):
        with torch.autograd.graph.saved_tensors_hooks(self._pack, self._unpack):
            yield self


def mb(nbytes: float) -> str:
    return f"{nbytes / 2**20:8.3f} MiB"
