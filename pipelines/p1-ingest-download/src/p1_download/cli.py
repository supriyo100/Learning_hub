"""`p1-download`: log in once, list the course, fetch its videos (or grab one copied URL)."""

from __future__ import annotations

import argparse
import sys
from collections.abc import Sequence
from pathlib import Path

from llmops_common.log import get_logger
from llmops_common.paths import raw_dir

from . import manifest
from .browser_session import NotLoggedInError, interactive_login, open_context
from .capture import stream_ref_from_url
from .catalog import list_lessons, player_url
from .hls import download_segments
from .merge import merge
from .naming import slugify
from .pipeline import parts_dir_for, run_fetch, select_lessons

DEFAULT_COURSE_URL = (
    "https://learn.krishnaikacademy.com/web/courses/details/683161a6c18881e4c512a80b")
log = get_logger("p1.cli")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="p1-download", description=__doc__)
    parser.add_argument("--course-url", default=DEFAULT_COURSE_URL,
                        help="course details page or any lesson link (default: LLMOps course)")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("login", help="open the browser and sign in once (session is saved)")

    list_cmd = sub.add_parser("list", help="read every chapter/lesson into the manifest")
    list_cmd.add_argument("--headless", action="store_true")

    fetch = sub.add_parser("fetch", help="download video lessons not yet downloaded")
    fetch.add_argument("--chapter", type=int, help="only this chapter number")
    fetch.add_argument("--lesson", type=int, help="only this lesson number (within chapter)")
    fetch.add_argument("--workers", type=int, default=8, help="parallel segment downloads")
    fetch.add_argument("--force", action="store_true", help="re-download finished lessons")
    fetch.add_argument("--headless", action="store_true")

    grab = sub.add_parser("grab", help="download one video from a copied .m3u8/.ts URL")
    grab.add_argument("url", help="a signed tm-encode .ts segment URL or .m3u8 URL")
    grab.add_argument("--title", required=True, help="used for the output file name")
    grab.add_argument("--out", type=Path, help="output folder (default: data/raw/manual)")
    grab.add_argument("--workers", type=int, default=8)
    return parser


def _cmd_login(course_url: str) -> int:
    with open_context(headless=False) as ctx:
        interactive_login(ctx, course_url)
    print("Logged in; the session is saved for later runs.")
    return 0


def _cmd_list(course_url: str, headless: bool) -> int:
    with open_context(headless=headless) as ctx:
        title, lessons = list_lessons(ctx, course_url)
    if not lessons:
        log.error("no lessons found on %s", course_url)
        return 1
    path = manifest.manifest_path(title)
    data = manifest.load(path) if path.exists() else manifest.new_manifest(title, course_url)
    manifest.merge_lessons(data, lessons)
    manifest.save(path, data)
    videos = sum(lesson.kind == "video" for lesson in lessons)
    chapters = len({lesson.chapter_index for lesson in lessons})
    print(f"{title}: {len(lessons)} lessons ({videos} videos) in {chapters} chapters")
    for r in data["lessons"]:
        print(f"  {r['chapter_index']:02d}.{r['lesson_index']:02d} [{r['status']:<10}] "
              f"{r['lesson_title']}")
    print(f"manifest: {path}")
    return 0


def _cmd_fetch(course_url: str, args: argparse.Namespace) -> int:
    path = manifest.find_manifest(course_url)
    if path is None:
        log.error("no manifest for this course yet; run `uv run p1-download list` first")
        return 1
    data = manifest.load(path)
    selected = select_lessons(data["lessons"], args.chapter, args.lesson, args.force)
    if not selected:
        print("Nothing to download.")
        return 0
    with open_context(headless=args.headless) as ctx:
        failures = run_fetch(ctx, path, data, selected, args.workers)
    print(f"done: {len(selected) - failures} downloaded, {failures} failed (see {path})")
    return 1 if failures else 0


def _cmd_grab(args: argparse.Namespace) -> int:
    ref = stream_ref_from_url(args.url)
    dest = (args.out or raw_dir() / "manual") / f"{slugify(args.title)}.mp4"
    parts = download_segments(ref, parts_dir_for(dest), workers=args.workers)
    info = merge(parts, dest)
    print(f"saved {info.path} ({info.bytes / 1e6:.1f} MB, {info.duration_s or 0:.0f} s)")
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        if args.command == "grab":
            return _cmd_grab(args)
        course_url = player_url(args.course_url)
        if args.command == "login":
            return _cmd_login(course_url)
        if args.command == "list":
            return _cmd_list(course_url, args.headless)
        return _cmd_fetch(course_url, args)
    except NotLoggedInError as exc:
        log.error("%s", exc)
        return 2
    except KeyboardInterrupt:
        log.warning("interrupted; rerun the same command to resume")
        return 130


if __name__ == "__main__":
    sys.exit(main())
