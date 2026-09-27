from pathlib import Path

import pytest
from p1_download import catalog

FIXTURE = Path(__file__).parent.parent / "fixtures" / "course_page.html"
COURSE = "https://learn.krishnaikacademy.com/web/courses/683161a6c18881e4c512a80b"


@pytest.mark.parametrize("url", [
    "https://learn.krishnaikacademy.com/web/courses/details/683161a6c18881e4c512a80b",
    "https://learn.krishnaikacademy.com/web/courses/683161a6c18881e4c512a80b?chapter=690f681bca4b3e53db73badd",
    COURSE + "/",
])
def test_any_course_url_normalises_to_the_player_page(url):
    assert catalog.player_url(url) == COURSE


def test_non_course_url_is_rejected():
    with pytest.raises(ValueError):
        catalog.player_url("https://learn.krishnaikacademy.com/web/home")


def test_parse_catalog_reads_title_chapters_and_lessons():
    title, lessons = catalog.parse_catalog(FIXTURE.read_text(encoding="utf-8"), COURSE)
    assert title == "LLMOPS-Industry Ready Projects"
    assert [(lesson.chapter_index, lesson.lesson_index, lesson.kind) for lesson in lessons] == [
        (2, 1, "video"), (2, 2, "video"), (2, 3, "article")]
    first = lessons[0]
    assert first.chapter_title == "4th Project - Serverless LLM Application with Fine-Tuning"
    assert first.lesson_title.startswith("8 Nov Day - 30 Introduction")
    assert first.lesson_id == "690f681bca4b3e53db73badd"
    assert first.url == COURSE + "?chapter=690f681bca4b3e53db73badd"


def test_parse_catalog_without_sidebar_returns_no_lessons():
    assert catalog.parse_catalog("<html></html>", COURSE) == ("", [])
