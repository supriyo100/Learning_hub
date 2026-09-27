"""Course sidebar -> ordered chapters and lessons."""

from __future__ import annotations

import re
from urllib.parse import urlsplit

from bs4 import BeautifulSoup, Tag
from llmops_common.log import get_logger
from playwright.sync_api import BrowserContext

from .browser_session import require_login
from .models import Lesson

log = get_logger("p1.catalog")

_COURSE_ID = re.compile(r"/courses/(?:details/)?([0-9a-f]{24})")
_TRAILING_ID = re.compile(r"([0-9a-f]{24})$")
SUBMENU = "li.ant-menu-submenu"


def player_url(course_url: str) -> str:
    """Details page or any lesson link -> the course player page that lists every lesson."""
    parts = urlsplit(course_url)
    match = _COURSE_ID.search(parts.path)
    if not match:
        raise ValueError(f"not a course URL: {course_url}")
    return f"{parts.scheme}://{parts.netloc}/web/courses/{match.group(1)}"


def lesson_url(course_url: str, lesson_id: str) -> str:
    return f"{player_url(course_url)}?chapter={lesson_id}"


def _text(node: Tag | None) -> str:
    return " ".join(node.get_text(" ").split()) if node else ""


def parse_catalog(html: str, course_url: str) -> tuple[str, list[Lesson]]:
    """Lessons of expanded chapters only; collapsed chapters render no items."""
    soup = BeautifulSoup(html, "html.parser")
    title = _text(soup.select_one(".page_title_header h3"))
    lessons: list[Lesson] = []
    chapters = [c for c in soup.select(SUBMENU) if c.select_one(".submenu_title")]
    for chapter_index, chapter in enumerate(chapters, start=1):
        chapter_title = _text(chapter.select_one(".submenu_title h4"))
        for position, item in enumerate(chapter.select("li.ant-menu-item"), start=1):
            match = _TRAILING_ID.search(str(item.get("data-menu-id", "")))
            if not match:
                continue
            number = _text(item.select_one(".number-index"))
            kind_text = _text(item.select_one(".content-title h6")) or "unknown"
            lessons.append(Lesson(
                chapter_index=chapter_index,
                chapter_title=chapter_title,
                lesson_index=int(number) if number.isdigit() else position,
                lesson_title=_text(item.select_one(".content-title h4")),
                lesson_id=match.group(1),
                url=lesson_url(course_url, match.group(1)),
                kind=kind_text.split()[0].lower(),
            ))
    return title, lessons


def list_lessons(ctx: BrowserContext, course_url: str) -> tuple[str, list[Lesson]]:
    """Open the player page, expand chapters one by one, and collect every lesson."""
    page = ctx.new_page()
    try:
        page.goto(player_url(course_url), wait_until="domcontentloaded")
        require_login(page)
        page.wait_for_selector(f"{SUBMENU} .submenu_title", timeout=30_000)
        chapters = page.locator(SUBMENU)
        found: dict[str, Lesson] = {}
        title = ""
        for i in range(chapters.count()):
            chapter = chapters.nth(i)
            if "ant-menu-submenu-open" not in (chapter.get_attribute("class") or ""):
                chapter.locator(".ant-menu-submenu-title").first.click()
                page.wait_for_timeout(800)
            title, lessons = parse_catalog(page.content(), course_url)
            for lesson in lessons:
                found.setdefault(lesson.lesson_id, lesson)
        log.info("found %d lessons in %d chapters", len(found), chapters.count())
        return title, sorted(found.values(), key=lambda les: (les.chapter_index, les.lesson_index))
    finally:
        page.close()
