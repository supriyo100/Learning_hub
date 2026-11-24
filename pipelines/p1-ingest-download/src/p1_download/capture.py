"""Open a lesson in the browser and catch the signed stream URL the player requests."""

from __future__ import annotations

import base64
import binascii
import json
import re
import time
from datetime import UTC, datetime
from urllib.parse import urlsplit

from llmops_common.log import get_logger
from playwright.sync_api import BrowserContext, Page, Request

from .browser_session import require_login
from .models import Lesson, StreamRef

log = get_logger("p1.capture")

SITE = "https://learn.krishnaikacademy.com"
DEFAULT_HEADERS = {
    "Origin": SITE,
    "Referer": f"{SITE}/",
    "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                   "(KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36"),
}
# The lesson opens on a thumbnail poster; the player (and its stream) loads only after
# the poster's play button is clicked. Bitmovin/<video> selectors cover an already-loaded player.
PLAY_SELECTORS = (".player-btn.toggle-play", ".bmpui-ui-hugeplaybacktogglebutton",
                  ".bmpui-ui-playbacktogglebutton", "video")
NUDGE_EVERY_S = 8

_JWT = re.compile(r"/t/([\w-]+\.([\w-]+)\.[\w-]+)/")
_VIDEO_ID = re.compile(r"/tm-encode/([0-9a-f]{24})/")


class NoStreamError(RuntimeError):
    pass


MANIFEST_KINDS = ("mpd", "m3u8")  # preferred: they list every segment of every track
SEGMENT_KINDS = ("m4s", "ts")  # a single segment; its siblings are probed
SEGMENT_GRACE_S = 5


def classify_stream_url(url: str) -> str | None:
    parts = urlsplit(url)
    path = parts.path
    if path.endswith(".mpd"):
        return "mpd"
    if path.endswith(".m3u8"):
        return "m3u8"
    if path.endswith(".ts") and "/tm-encode/" in path:
        return "ts"
    if (path.endswith(".m4s") and "/assets/" in path
            and (parts.hostname or "").endswith("tagmango.com")):
        return "m4s"
    return None


def preferred_stream_kind(kinds: set[str], segment_age_s: float,
                          grace_s: float = SEGMENT_GRACE_S) -> str | None:
    """A manifest wins at once; a bare segment only after grace_s with no manifest seen."""
    for kind in MANIFEST_KINDS:
        if kind in kinds:
            return kind
    if segment_age_s > grace_s:
        for kind in SEGMENT_KINDS:
            if kind in kinds:
                return kind
    return None


def jwt_expiry(url: str) -> datetime | None:
    """Read `exp` from the token in /t/<jwt>/ (no signature check; informational only)."""
    match = _JWT.search(url)
    if not match:
        return None
    payload = match.group(2)
    try:
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        return datetime.fromtimestamp(int(claims["exp"]), UTC)
    except (binascii.Error, ValueError, KeyError, TypeError):
        return None


def video_id_from_url(url: str) -> str | None:
    match = _VIDEO_ID.search(url)
    return match.group(1) if match else None


def stream_ref_from_url(url: str, headers: dict[str, str] | None = None) -> StreamRef:
    kind = classify_stream_url(url)
    if kind is None:
        raise ValueError("expected a .m3u8/.mpd URL or a TagMango .ts/.m4s segment URL")
    return StreamRef(url=url, kind=kind, headers={**DEFAULT_HEADERS, **(headers or {})},
                     expires_at=jwt_expiry(url), video_id=video_id_from_url(url))


def _ref_from_request(request: Request) -> StreamRef:
    sent = request.headers
    picked = {name: sent[name.lower()] for name in DEFAULT_HEADERS if name.lower() in sent}
    return stream_ref_from_url(request.url, picked)


def _try_play(page: Page) -> None:
    for selector in PLAY_SELECTORS:
        target = page.locator(selector).first
        try:
            if target.count() and target.is_visible():
                target.click(timeout=2_000)
                return
        except Exception:  # noqa: BLE001 - best-effort nudge; capture keeps waiting
            continue


def capture_stream(ctx: BrowserContext, lesson: Lesson, timeout_s: float = 45) -> StreamRef:
    """Prefer a manifest request; accept a segment URL if no manifest shows up within 5 s."""
    page = ctx.new_page()
    found: dict[str, Request] = {}

    def on_request(request: Request) -> None:
        kind = classify_stream_url(request.url)
        if kind and kind not in found:
            found[kind] = request

    page.on("request", on_request)
    try:
        page.goto(lesson.url, wait_until="domcontentloaded")
        require_login(page)
        started = time.monotonic()
        next_nudge = started
        segment_seen_at: float | None = None
        while time.monotonic() - started < timeout_s:
            if segment_seen_at is None and any(k in found for k in SEGMENT_KINDS):
                segment_seen_at = time.monotonic()
            age = time.monotonic() - segment_seen_at if segment_seen_at else 0.0
            kind = preferred_stream_kind(set(found), age)
            if kind:
                return _ref_from_request(found[kind])
            if not found and time.monotonic() >= next_nudge:
                _try_play(page)
                next_nudge = time.monotonic() + NUDGE_EVERY_S
            page.wait_for_timeout(500)
        raise NoStreamError(f"no video stream seen within {timeout_s:.0f}s")
    finally:
        page.close()
