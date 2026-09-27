"""One log format for all pipelines."""

from __future__ import annotations

import logging


def get_logger(name: str) -> logging.Logger:
    root = logging.getLogger("llmops")
    if not root.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(
            logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s", "%H:%M:%S")
        )
        root.addHandler(handler)
        root.setLevel(logging.INFO)
    return root.getChild(name)
