"""Filesystem-safe names for downloaded lessons."""

from __future__ import annotations

import re
import unicodedata
from pathlib import Path

from .models import Lesson

_NON_ALNUM = re.compile(r"[^a-z0-9]+")


def slugify(text: str, max_len: int = 60) -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    slug = _NON_ALNUM.sub("-", ascii_text.lower()).strip("-")
    return slug[:max_len].rstrip("-") or "untitled"


def lesson_output_path(course_dir: Path, lesson: Lesson) -> Path:
    chapter = f"{lesson.chapter_index:02d}-{slugify(lesson.chapter_title)}"
    name = f"{lesson.lesson_index:02d}-{slugify(lesson.lesson_title)}.mp4"
    return course_dir / chapter / name
