"""fMP4 streams (DASH .mpd, fMP4 HLS, bare TagMango .m4s): per-track init + media segments.

Encrypted streams are refused, never decrypted: a ContentProtection element in the MPD,
a non-NONE HLS key, or a tenc/pssh/encv/enca box in an init segment raises
EncryptedStreamError before any media segment is fetched. Logs show the last path segment only.
"""

from __future__ import annotations

import math
import re
import xml.etree.ElementTree as ET
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal
from urllib.parse import urljoin, urlsplit, urlunsplit

import httpx

from .hls import (
    EncryptedStreamError,
    HlsError,
    _get,
    fetch_all,
    fetch_one,
    parse_playlist,
    short,
)
from .models import StreamRef

TrackName = Literal["video", "audio"]
TRACK_ORDER: tuple[TrackName, ...] = ("video", "audio")
# Box types that only appear in protected (CENC/CBCS) media.
_DRM_BOXES = (b"tenc", b"pssh", b"encv", b"enca", b"sinf")
_TEMPLATE_VAR = re.compile(r"\$(RepresentationID|Number|Time|Bandwidth)(%0(\d+)d)?\$")
_DURATION = re.compile(r"P(?:(\d+(?:\.\d+)?)D)?T?(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?"
                       r"(?:(\d+(?:\.\d+)?)S)?$")
_SEG_NAME = re.compile(r"^(?P<prefix>.*?)(?P<num>\d+)(?P<suffix>\.m4s)$")
VIDEO_DIR_GUESSES = ("video_1", "video_0", "video", "video_2", "video_3")
AUDIO_DIR_GUESSES = ("audio_0_0", "audio_0", "audio", "audio_1_0")


@dataclass
class Track:
    name: TrackName
    init_url: str | None
    segment_urls: list[str] = field(default_factory=list)


# --- MPD -------------------------------------------------------------------------------------

def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _child(el: ET.Element, name: str) -> ET.Element | None:
    return next((c for c in el if _local(c.tag) == name), None)


def _children(el: ET.Element, name: str) -> list[ET.Element]:
    return [c for c in el if _local(c.tag) == name]


def _iso_duration_s(text: str | None) -> float | None:
    match = _DURATION.match(text or "")
    if not text or not match:
        return None
    d, h, m, s = (float(x) if x else 0.0 for x in match.groups())
    return d * 86400 + h * 3600 + m * 60 + s


def _join_base(base: str, el: ET.Element) -> str:
    node = _child(el, "BaseURL")
    return urljoin(base, node.text.strip()) if node is not None and node.text else base


def _fill(template: str, rep_id: str, bandwidth: str, number: int | None = None,
          time: int | None = None) -> str:
    def sub(match: re.Match[str]) -> str:
        value = {"RepresentationID": rep_id, "Bandwidth": bandwidth,
                 "Number": number, "Time": time}[match.group(1)]
        if value is None:
            raise HlsError(f"template variable ${match.group(1)}$ has no value")
        width = match.group(3)
        return f"{int(value):0{int(width)}d}" if width else str(value)
    return _TEMPLATE_VAR.sub(sub, template).replace("$$", "$")


def _template_attr(templates: list[ET.Element], name: str) -> str | None:
    """Representation-level SegmentTemplate overrides the AdaptationSet one."""
    for template in templates:
        if template.get(name) is not None:
            return template.get(name)
    return None


def _segments(templates: list[ET.Element], rep_id: str, bandwidth: str, base: str,
              total_s: float | None) -> tuple[str | None, list[str]]:
    media = _template_attr(templates, "media")
    if media is None:
        raise HlsError(f"representation {rep_id} has no SegmentTemplate@media")
    init = _template_attr(templates, "initialization")
    init_url = urljoin(base, _fill(init, rep_id, bandwidth)) if init else None
    start = int(_template_attr(templates, "startNumber") or 1)
    timescale = int(_template_attr(templates, "timescale") or 1)
    timeline = next((t for tpl in templates if (t := _child(tpl, "SegmentTimeline")) is not None),
                    None)
    urls: list[str] = []
    if timeline is not None:
        number, time = start, 0
        entries = _children(timeline, "S")
        for i, s in enumerate(entries):
            time = int(s.get("t", time))
            duration = int(s.get("d", "0"))
            repeat = int(s.get("r", "0"))
            if repeat < 0:  # repeat until the next S@t or the end of the period
                next_t = entries[i + 1].get("t") if i + 1 < len(entries) else None
                end = int(next_t) if next_t else (total_s or 0) * timescale
                repeat = max(0, math.ceil((end - time) / duration) - 1) if duration else 0
            for _ in range(repeat + 1):
                urls.append(urljoin(base, _fill(media, rep_id, bandwidth, number, time)))
                number += 1
                time += duration
    else:
        duration = _template_attr(templates, "duration")
        if not duration or not total_s:
            raise HlsError(f"cannot count segments of representation {rep_id}")
        count = math.ceil(total_s * timescale / int(duration) - 1e-9)
        urls = [urljoin(base, _fill(media, rep_id, bandwidth, start + i)) for i in range(count)]
    return init_url, urls


def _kind_of(adaptation: ET.Element, rep: ET.Element) -> str:
    content = adaptation.get("contentType") or ""
    mime = rep.get("mimeType") or adaptation.get("mimeType") or ""
    return content or mime.split("/", 1)[0]


def parse_mpd(text: str, base_url: str) -> list[Track]:
    """Highest-bandwidth video + best audio of the first Period, as init + segment URLs."""
    try:
        root = ET.fromstring(text.encode("utf-8") if isinstance(text, str) else text)
    except ET.ParseError as exc:
        raise HlsError(f"not an MPD: {short(base_url)}: {exc}") from exc
    if _local(root.tag) != "MPD":
        raise HlsError(f"not an MPD: {short(base_url)}")
    if any(_local(el.tag) == "ContentProtection" for el in root.iter()):
        raise EncryptedStreamError("encrypted/DRM stream (ContentProtection): not supported")
    period = _child(root, "Period")
    if period is None:
        raise HlsError("MPD has no Period")
    total_s = _iso_duration_s(period.get("duration")) or _iso_duration_s(
        root.get("mediaPresentationDuration"))
    base = _join_base(_join_base(base_url, root), period)
    best: dict[str, tuple[int, Track]] = {}
    for adaptation in _children(period, "AdaptationSet"):
        a_base = _join_base(base, adaptation)
        a_templates = _children(adaptation, "SegmentTemplate")
        for rep in _children(adaptation, "Representation"):
            kind = _kind_of(adaptation, rep)
            if kind not in TRACK_ORDER:
                continue
            bandwidth = int(rep.get("bandwidth") or 0)
            if kind in best and best[kind][0] >= bandwidth:
                continue
            r_base = _join_base(a_base, rep)
            templates = _children(rep, "SegmentTemplate") + a_templates
            rep_id = rep.get("id") or ""
            if templates:
                init_url, urls = _segments(templates, rep_id, str(bandwidth), r_base, total_s)
            elif r_base != a_base:  # SegmentBase: one self-contained file
                init_url, urls = None, [r_base]
            else:
                raise HlsError(f"representation {rep_id} has no segment information")
            best[kind] = (bandwidth, Track(kind, init_url, urls))  # type: ignore[arg-type]
    if not best:
        raise HlsError("MPD has no audio or video representation")
    return [best[name][1] for name in TRACK_ORDER if name in best]


# --- init check ------------------------------------------------------------------------------

def init_is_encrypted(data: bytes) -> bool:
    """True if an fMP4 init segment carries CENC/DRM boxes (tenc, pssh, encv, enca, sinf)."""
    return any(box in data for box in _DRM_BOXES)


# --- resolving a captured StreamRef into tracks ------------------------------------------------

def _hls_tracks(client: httpx.Client, url: str, retries: int, backoff: float) -> list[Track]:
    audio_url: str | None = None
    for _ in range(3):
        playlist = parse_playlist(_get(client, url, retries, backoff).text, url)
        if playlist.encrypted:
            raise EncryptedStreamError("encrypted/DRM stream (EXT-X-KEY): not supported")
        if not playlist.is_master:
            if not playlist.segments:
                raise HlsError("playlist has no segments")
            tracks = [Track("video", playlist.init_url, playlist.segments)]
            if audio_url:
                audio = parse_playlist(_get(client, audio_url, retries, backoff).text, audio_url)
                if audio.encrypted:
                    raise EncryptedStreamError("encrypted/DRM audio rendition: not supported")
                tracks.append(Track("audio", audio.init_url, audio.segments))
            return tracks
        if not playlist.variants:
            raise HlsError("master playlist has no variants")
        url = max(playlist.variants)[1]
        audio_url = playlist.audio.get(playlist.variant_audio.get(url, "")) or audio_url
    raise HlsError("playlist nesting too deep")


def _sibling(url: str, path: str) -> str:
    return urlunsplit(urlsplit(url)._replace(path=path))


def _ok(client: httpx.Client, url: str) -> bool:
    code = client.head(url).status_code
    if code == 200:
        return True
    if code in (403, 404):
        return False
    raise HlsError(f"HTTP {code} probing {short(url)}")


def _probe_run(exists: Callable[[int], bool]) -> tuple[int, int] | None:
    """First and last index of the contiguous run starting at 0 or 1 (exponential + bisect)."""
    start = 0 if exists(0) else 1
    if not exists(start):
        return None
    low, step = start, 1
    while exists(low + step):
        low += step
        step *= 2
    high = low + step  # missing
    while high - low > 1:
        mid = (low + high) // 2
        if exists(mid):
            low = mid
        else:
            high = mid
    return start, low


def _probe_m4s(client: httpx.Client, seg_url: str) -> list[Track]:
    """…/<asset>/<track_dir>/seg-NNNN.m4s -> every track dir next to it, each with its run."""
    parts = urlsplit(seg_url)
    asset, track_dir, name = parts.path.rsplit("/", 2)
    match = _SEG_NAME.match(name)
    if not match:
        raise HlsError(f"cannot derive a segment pattern from {name}")
    width = len(match["num"])
    is_audio = track_dir.startswith("audio")
    guesses = {"video": [d for d in VIDEO_DIR_GUESSES if d != track_dir],
               "audio": [d for d in AUDIO_DIR_GUESSES if d != track_dir]}
    guesses["audio" if is_audio else "video"].insert(0, track_dir)
    tracks: list[Track] = []
    for kind in TRACK_ORDER:
        for folder in guesses[kind]:
            init_url = _sibling(seg_url, f"{asset}/{folder}/init.mp4")
            if not _ok(client, init_url):
                continue

            def url_for(i: int, folder: str = folder) -> str:
                return _sibling(seg_url, f"{asset}/{folder}/{match['prefix']}"
                                         f"{i:0{width}d}{match['suffix']}")

            run = _probe_run(lambda i, url_for=url_for: _ok(client, url_for(i)))
            if run:
                tracks.append(Track(kind, init_url, [url_for(i) for i in range(run[0],
                                                                                run[1] + 1)]))
                break
    if not any(t.name == "video" for t in tracks):
        raise HlsError(f"no video track found next to {name} (token expired?)")
    return tracks


def resolve_tracks(client: httpx.Client, ref: StreamRef, retries: int = 5,
                   backoff: float = 0.5) -> list[Track]:
    if ref.kind == "mpd":
        return parse_mpd(_get(client, ref.url, retries, backoff).text, ref.url)
    if ref.kind == "m3u8":
        return _hls_tracks(client, ref.url, retries, backoff)
    if ref.kind == "m4s":
        asset = urlsplit(ref.url).path.rsplit("/", 2)[0]
        mpd_url = _sibling(ref.url, f"{asset}/master.mpd")
        if _ok(client, mpd_url):
            return parse_mpd(_get(client, mpd_url, retries, backoff).text, mpd_url)
        return _probe_m4s(client, ref.url)
    raise HlsError(f"not an fMP4 stream kind: {ref.kind}")


# --- download -----------------------------------------------------------------------------------

def download_tracks(ref: StreamRef, parts_dir: Path, workers: int = 8, *,
                    client: httpx.Client | None = None, retries: int = 5, backoff: float = 0.5,
                    progress: bool = True,
                    on_progress: Callable[[int, int], None] | None = None
                    ) -> dict[str, list[Path]]:
    """Write parts_dir/<track>/init.mp4 + NNNNN.m4s; files already present are kept (resume).

    Returns {track: [init.mp4, 00000.m4s, …]} in play order (init first when there is one).
    """
    own_client = client is None
    if client is None:
        client = httpx.Client(headers=ref.headers, follow_redirects=True,
                              timeout=httpx.Timeout(60.0, connect=15.0))
    try:
        tracks = resolve_tracks(client, ref, retries, backoff)
        result: dict[str, list[Path]] = {}
        pairs: list[tuple[str, Path]] = []
        for track in tracks:  # every init first: refuse DRM before any media segment
            folder = parts_dir / track.name
            folder.mkdir(parents=True, exist_ok=True)
            paths: list[Path] = []
            if track.init_url:
                init = folder / "init.mp4"
                if not (init.exists() and init.stat().st_size > 0):
                    fetch_one(client, track.init_url, init, retries, backoff)
                if init_is_encrypted(init.read_bytes()):
                    raise EncryptedStreamError(
                        f"encrypted/DRM stream (init {short(track.init_url)}): not supported")
                paths.append(init)
            segs = [folder / f"{i:05d}.m4s" for i in range(len(track.segment_urls))]
            pairs.extend(zip(track.segment_urls, segs, strict=True))
            result[track.name] = paths + segs
        fetch_all(client, pairs, workers, retries=retries, backoff=backoff, progress=progress,
                  on_progress=on_progress)
        return result
    finally:
        if own_client:
            client.close()
