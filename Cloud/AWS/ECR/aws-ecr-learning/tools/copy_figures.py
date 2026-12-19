"""Copy the pictures in ../assets into src/figures under short names.

Run after editing tools/figures.json: python tools/copy_figures.py
"""

import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def copy_figures() -> None:
    for figure in json.loads((ROOT / "tools" / "figures.json").read_text("utf-8")):
        source = str((ROOT.parent / "assets" / figure["source"]).resolve())
        # Some screenshot names exceed Windows' 260-character path limit.
        if sys.platform == "win32":
            source = "\\\\?\\" + source
        shutil.copyfile(source, ROOT / "src" / "figures" / f"{figure['slug']}.jpg")


if __name__ == "__main__":
    copy_figures()
