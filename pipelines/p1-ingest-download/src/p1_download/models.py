"""Plain data carried between the downloader's steps."""

from __future__ import annotations

from dataclasses import dataclass, field, fields
from datetime import datetime
from enum import StrEnum
from pathlib import Path
from typing import Any


class Status(StrEnum):
    PENDING = "pending"
    DOWNLOADED = "downloaded"
    FAILED = "failed"
    SKIPPED = "skipped"


@dataclass(frozen=True)
class Lesson:
    chapter_index: int
    chapter_title: str
    lesson_index: int
    lesson_title: str
    lesson_id: str
    url: str
    kind: str  # "video", or another content type such as "article"

    @classmethod
    def from_record(cls, record: dict[str, Any]) -> Lesson:
        return cls(**{f.name: record[f.name] for f in fields(cls)})


@dataclass(frozen=True)
class StreamRef:
    url: str
    kind: str  # manifest "m3u8" | "mpd", or one segment "ts" | "m4s" (siblings are probed)
    headers: dict[str, str] = field(default_factory=dict)
    expires_at: datetime | None = None
    video_id: str | None = None


@dataclass(frozen=True)
class MediaInfo:
    path: Path
    bytes: int
    duration_s: float | None
