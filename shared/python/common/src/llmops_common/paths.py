"""Repo-relative locations shared by every pipeline phase.

Overrides: ``LLMOPS_ROOT`` (repo root) and ``LLMOPS_DATA_DIR`` (data root).
"""

from __future__ import annotations

import os
from pathlib import Path

_MARKERS = ("contracts", "pipelines")


def repo_root() -> Path:
    env = os.environ.get("LLMOPS_ROOT")
    if env:
        return Path(env).resolve()
    for start in (Path.cwd().resolve(), Path(__file__).resolve()):
        for candidate in (start, *start.parents):
            if all((candidate / m).is_dir() for m in _MARKERS):
                return candidate
    raise RuntimeError("Cannot locate the repo root; set LLMOPS_ROOT")


def data_dir() -> Path:
    env = os.environ.get("LLMOPS_DATA_DIR")
    return Path(env).resolve() if env else repo_root() / "data"


def raw_dir() -> Path:
    return data_dir() / "raw"


def contracts_dir() -> Path:
    return repo_root() / "contracts"
