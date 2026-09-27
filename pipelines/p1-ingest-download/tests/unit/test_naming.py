import re
from pathlib import Path

from p1_download.models import Lesson
from p1_download.naming import lesson_output_path, slugify

_SAFE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def test_slugify_strips_windows_illegal_characters():
    assert slugify('a: b? c/d|e*"<>f') == "a-b-c-d-e-f"


def test_slugify_emoji_only_title_gets_placeholder():
    assert slugify("😃 !!") == "untitled"


def test_slugify_long_title_is_capped_without_trailing_dash():
    title = "8 Nov Day - 30 Introduction of project + Serverless GenAI Architecture Setup"
    slug = slugify(title)
    assert len(slug) <= 60
    assert _SAFE.match(slug)


def test_lesson_output_path_orders_chapter_and_lesson():
    lesson = Lesson(4, "4th Project - Serverless LLM", 2, "9 Nov Day - 31 Fine-Tuning", "x" * 24,
                    "https://example/c?chapter=x", "video")
    path = lesson_output_path(Path("course"), lesson)
    assert path == Path("course/04-4th-project-serverless-llm/02-9-nov-day-31-fine-tuning.mp4")
