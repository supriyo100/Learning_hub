"""HLS segment download: playlist parsing, parallel resumable fetch, probing fallback.

Media URLs carry signed tokens, so errors and logs only ever show the last path segment.
"""

from __future__ import annotations

import re
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit

import httpx
from tqdm import tqdm

from .models import StreamRef


class HlsError(RuntimeError):
    pass


class EncryptedStreamError(HlsError):
    pass


class TokenExpiredError(HlsError):
    pass


class Fmp4StreamError(HlsError):
    """The playlist is fMP4 (#EXT-X-MAP) or has a separate audio rendition: use dash tracks."""


@dataclass
class Playlist:
    is_master: bool
    variants: list[tuple[int, str]] = field(default_factory=list)  # (bandwidth, url)
    segments: list[str] = field(default_factory=list)
    encrypted: bool = False
    init_url: str | None = None  # #EXT-X-MAP: fMP4 init segment
    audio: dict[str, str] = field(default_factory=dict)  # audio GROUP-ID -> rendition playlist
    variant_audio: dict[str, str] = field(default_factory=dict)  # variant url -> GROUP-ID


_BANDWIDTH = re.compile(r"BANDWIDTH=(\d+)")
_KEY_METHOD = re.compile(r"METHOD=([A-Z0-9-]+)")
_ATTR = re.compile(r'([A-Z0-9-]+)=("[^"]*"|[^,]*)')
_SEGMENT_NAME = re.compile(r"^(?P<prefix>.*?)(?P<num>\d+)(?P<suffix>\.ts)$")
_TM_ENCODE_DIR = re.compile(r"^(?P<dir>.*/tm-encode/[^/]+/)")


def short(url: str) -> str:
    """Token-free label for a media URL."""
    return urlsplit(url).path.rsplit("/", 1)[-1][:80]


def _attrs(line: str) -> dict[str, str]:
    return {k: v.strip('"') for k, v in _ATTR.findall(line.split(":", 1)[-1])}


def parse_playlist(text: str, base_url: str) -> Playlist:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    if not lines or not lines[0].startswith("#EXTM3U"):
        raise HlsError(f"not an m3u8 playlist: {short(base_url)}")
    playlist = Playlist(is_master=any(line.startswith("#EXT-X-STREAM-INF") for line in lines))
    bandwidth = 0
    audio_group = ""
    for line in lines:
        if line.startswith("#EXT-X-STREAM-INF"):
            match = _BANDWIDTH.search(line)
            bandwidth = int(match.group(1)) if match else 0
            audio_group = _attrs(line).get("AUDIO", "")
        elif line.startswith(("#EXT-X-KEY", "#EXT-X-SESSION-KEY")):
            match = _KEY_METHOD.search(line)
            if match and match.group(1) != "NONE":
                playlist.encrypted = True
        elif line.startswith("#EXT-X-MAP"):
            uri = _attrs(line).get("URI")
            if uri:
                playlist.init_url = urljoin(base_url, uri)
        elif line.startswith("#EXT-X-MEDIA"):
            attrs = _attrs(line)
            if attrs.get("TYPE") == "AUDIO" and attrs.get("URI"):
                group = attrs.get("GROUP-ID", "")
                if group not in playlist.audio or attrs.get("DEFAULT") == "YES":
                    playlist.audio[group] = urljoin(base_url, attrs["URI"])
        elif not line.startswith("#"):
            url = urljoin(base_url, line)
            if playlist.is_master:
                playlist.variants.append((bandwidth, url))
                if audio_group:
                    playlist.variant_audio[url] = audio_group
                bandwidth, audio_group = 0, ""
            else:
                playlist.segments.append(url)
    return playlist


def _get(client: httpx.Client, url: str, retries: int, backoff: float) -> httpx.Response:
    """GET with retry on network errors, 429 and 5xx. 401/403 mean the signed token is dead."""
    error: Exception | None = None
    for attempt in range(retries + 1):
        try:
            response = client.get(url)
        except httpx.TransportError as exc:
            error = exc
        else:
            code = response.status_code
            if code in (401, 403):
                raise TokenExpiredError(f"HTTP {code} for {short(url)}")
            if code == 200:
                return response
            if code != 429 and code < 500:
                raise HlsError(f"HTTP {code} for {short(url)}")
            error = HlsError(f"HTTP {code}")
        if attempt < retries:
            time.sleep(backoff * 2**attempt)
    raise HlsError(f"giving up on {short(url)} after {retries + 1} tries: {error}")


def resolve_segments(client: httpx.Client, ref: StreamRef, retries: int = 5,
                     backoff: float = 0.5) -> list[str]:
    url = ref.url
    if ref.kind == "ts":
        master = master_url_for_segment(url)
        if master is None or client.head(master).status_code != 200:
            return probe_segments(client, url)
        url = master
    for _ in range(3):
        playlist = parse_playlist(_get(client, url, retries, backoff).text, url)
        if playlist.encrypted:
            raise EncryptedStreamError("encrypted/DRM stream: not supported")
        if not playlist.is_master:
            if not playlist.segments:
                raise HlsError("playlist has no segments")
            if playlist.init_url:
                raise Fmp4StreamError("fMP4 playlist: download as tracks")
            return playlist.segments
        if not playlist.variants:
            raise HlsError("master playlist has no variants")
        url = max(playlist.variants)[1]
        if playlist.variant_audio.get(url) in playlist.audio:
            raise Fmp4StreamError("separate audio rendition: download as tracks")
    raise HlsError("playlist nesting too deep")


def master_url_for_segment(ts_url: str) -> str | None:
    """TagMango keeps a playlist at …/tm-encode/<videoId>/master.m3u8 next to the segments."""
    parts = urlsplit(ts_url)
    match = _TM_ENCODE_DIR.match(parts.path)
    if not match:
        return None
    return urlunsplit(parts._replace(path=match["dir"] + "master.m3u8", query=""))


def probe_segments(client: httpx.Client, ts_url: str) -> list[str]:
    """From one known segment URL (…/og_059.ts), find the full contiguous run og_000…og_N.

    Missing objects answer 403 or 404 (S3 without list permission), so either ends the run.
    """
    parts = urlsplit(ts_url)
    head, name = parts.path.rsplit("/", 1)
    match = _SEGMENT_NAME.match(name)
    if not match:
        raise HlsError(f"cannot derive a segment pattern from {name}")
    width = len(match["num"])

    def url_for(i: int) -> str:
        path = f"{head}/{match['prefix']}{i:0{width}d}{match['suffix']}"
        return urlunsplit(parts._replace(path=path))

    def exists(i: int) -> bool:
        code = client.head(url_for(i)).status_code
        if code == 200:
            return True
        if code in (403, 404):
            return False
        raise HlsError(f"HTTP {code} probing {short(url_for(i))}")

    start = 0 if exists(0) else 1
    if not exists(start):
        raise HlsError(f"no segments found next to {name} (token expired?)")
    end = start
    while exists(end + 1):
        end += 1
    return [url_for(i) for i in range(start, end + 1)]


def download_segments(ref: StreamRef, out_dir: Path, workers: int = 8, *,
                      client: httpx.Client | None = None, retries: int = 5,
                      backoff: float = 0.5, progress: bool = True,
                      on_progress: Callable[[int, int], None] | None = None) -> list[Path]:
    """Download every segment to out_dir/NNNNN.ts; files already present are kept (resume)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    own_client = client is None
    if client is None:
        client = httpx.Client(headers=ref.headers, follow_redirects=True,
                              timeout=httpx.Timeout(60.0, connect=15.0))
    try:
        urls = resolve_segments(client, ref, retries, backoff)
        paths = [out_dir / f"{i:05d}.ts" for i in range(len(urls))]
        fetch_all(client, list(zip(urls, paths, strict=True)), workers, retries=retries,
                  backoff=backoff, progress=progress, on_progress=on_progress)
        return paths
    finally:
        if own_client:
            client.close()


def fetch_one(client: httpx.Client, url: str, path: Path, retries: int = 5,
              backoff: float = 0.5) -> Path:
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(_get(client, url, retries, backoff).content)
    tmp.replace(path)
    return path


def fetch_all(client: httpx.Client, pairs: list[tuple[str, Path]], workers: int = 8, *,
              retries: int = 5, backoff: float = 0.5, progress: bool = True,
              on_progress: Callable[[int, int], None] | None = None) -> None:
    """Fetch (url, path) pairs in parallel; paths already present with data are kept (resume)."""
    todo = [(u, p) for u, p in pairs if not (p.exists() and p.stat().st_size > 0)]
    done = len(pairs) - len(todo)
    with tqdm(total=len(pairs), initial=done, unit="seg", disable=not progress,
              leave=False) as bar, ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(fetch_one, client, u, p, retries, backoff) for u, p in todo]
        try:
            for future in as_completed(futures):
                future.result()
                done += 1
                bar.update(1)
                if on_progress:
                    on_progress(done, len(pairs))
        except BaseException:
            for future in futures:
                future.cancel()
            raise
