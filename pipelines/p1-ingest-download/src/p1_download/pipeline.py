"""Lesson-by-lesson orchestration: capture -> download -> merge -> manifest."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any

from llmops_common.log import get_logger
from playwright.sync_api import BrowserContext

from . import manifest
from .browser_session import NotLoggedInError
from .capture import capture_stream
from .hls import TokenExpiredError, download_segments
from .merge import merge
from .models import Lesson, MediaInfo, Status, StreamRef
from .naming import lesson_output_path

log = get_logger("p1.pipeline")

FetchFn = Callable[[BrowserContext | None, Lesson, Path, int], tuple[MediaInfo, StreamRef]]


def select_lessons(records: list[dict[str, Any]], chapter: int | None = None,
                   lesson: int | None = None, force: bool = False) -> list[dict[str, Any]]:
    return [
        r for r in records
        if r["kind"] == "video"
        and (chapter is None or r["chapter_index"] == chapter)
        and (lesson is None or r["lesson_index"] == lesson)
        and (force or r["status"] != Status.DOWNLOADED.value)
    ]


def parts_dir_for(dest: Path) -> Path:
    return dest.with_name(dest.stem + ".part")


def fetch_lesson(ctx: BrowserContext | None, lesson: Lesson, dest: Path, workers: int = 8, *,
                 capture=capture_stream, download=download_segments,
                 do_merge=merge) -> tuple[MediaInfo, StreamRef]:
    """Signed URLs expire, so a 401/403 mid-download gets one fresh capture, then resumes."""
    parts_dir = parts_dir_for(dest)
    ref = capture(ctx, lesson)
    try:
        parts = download(ref, parts_dir, workers=workers)
    except TokenExpiredError:
        log.info("token expired; re-capturing stream for %s", dest.name)
        ref = capture(ctx, lesson)
        parts = download(ref, parts_dir, workers=workers)
    return do_merge(parts, dest), ref


def run_fetch(ctx: BrowserContext | None, manifest_file: Path, data: manifest.Manifest,
              selected: list[dict[str, Any]], workers: int,
              fetch: FetchFn = fetch_lesson) -> int:
    """Download each selected lesson; a failure is recorded and the run continues.

    Returns the number of failed lessons. A lost login aborts the whole run.
    """
    course_dir = manifest_file.parent
    failures = 0
    for n, record in enumerate(selected, start=1):
        lesson = Lesson.from_record(record)
        dest = lesson_output_path(course_dir, lesson)
        log.info("[%d/%d] %02d.%02d %s", n, len(selected), lesson.chapter_index,
                 lesson.lesson_index, lesson.lesson_title)
        try:
            info, ref = fetch(ctx, lesson, dest, workers)
        except NotLoggedInError:
            raise
        except Exception as exc:  # noqa: BLE001 - one bad lesson must not stop the course
            failures += 1
            log.error("failed: %s: %s", type(exc).__name__, exc)
            manifest.mark(data, lesson.lesson_id, Status.FAILED,
                          error=f"{type(exc).__name__}: {exc}")
        else:
            manifest.mark(data, lesson.lesson_id, Status.DOWNLOADED,
                          path=dest.relative_to(course_dir).as_posix(), bytes=info.bytes,
                          duration_s=info.duration_s, video_id=ref.video_id,
                          downloaded_at=manifest.now_iso(), error=None)
        manifest.save(manifest_file, data)
    return failures
