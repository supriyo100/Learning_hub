"""Join downloaded .ts segments and remux them (no re-encode) into .mp4."""

from __future__ import annotations

import re
import shutil
import subprocess
from pathlib import Path

import imageio_ffmpeg

from .models import MediaInfo

_DURATION = re.compile(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)")


class MergeError(RuntimeError):
    pass


def ffmpeg_exe() -> str:
    """System ffmpeg if installed, else the binary bundled by imageio-ffmpeg."""
    return shutil.which("ffmpeg") or imageio_ffmpeg.get_ffmpeg_exe()


def _run(args: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run([ffmpeg_exe(), "-hide_banner", *args], capture_output=True,
                          text=True, encoding="utf-8", errors="replace")


def concat_ts(parts: list[Path], dest: Path) -> Path:
    """MPEG-TS is a packet stream, so byte-concatenation of segments is a valid stream."""
    with dest.open("wb") as out:
        for part in parts:
            with part.open("rb") as src:
                shutil.copyfileobj(src, out, 1 << 20)
    return dest


def probe_duration(path: Path) -> float | None:
    match = _DURATION.search(_run(["-i", str(path)]).stderr)
    if not match:
        return None
    hours, minutes, seconds = match.groups()
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


def remux(src: Path, dest: Path) -> None:
    tmp = dest.with_name(dest.stem + ".tmp.mp4")
    result = _run(["-loglevel", "error", "-y", "-i", str(src), "-c", "copy",
                   "-movflags", "+faststart", str(tmp)])
    if result.returncode != 0 or not tmp.exists():
        tmp.unlink(missing_ok=True)
        raise MergeError(f"ffmpeg remux failed: {result.stderr.strip()[-500:]}")
    tmp.replace(dest)


def merge(parts: list[Path], dest: Path, keep_ts: bool = False) -> MediaInfo:
    """parts -> dest (.mp4). On success the parts folder (*.part) and the joined .ts are removed."""
    if not parts:
        raise MergeError("no segments to merge")
    dest.parent.mkdir(parents=True, exist_ok=True)
    joined = concat_ts(parts, dest.with_suffix(".ts"))
    try:
        remux(joined, dest)
    finally:
        if not keep_ts:
            joined.unlink(missing_ok=True)
    info = MediaInfo(dest, dest.stat().st_size, probe_duration(dest))
    parts_dir = parts[0].parent
    if parts_dir.suffix == ".part":
        shutil.rmtree(parts_dir, ignore_errors=True)
    return info
