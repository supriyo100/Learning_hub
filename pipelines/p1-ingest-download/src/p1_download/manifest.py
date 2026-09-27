"""The per-course manifest: P1's output contract (contracts/schemas/lesson-manifest.schema.json)."""

from __future__ import annotations

import json
import os
import tempfile
from dataclasses import asdict
from datetime import UTC, datetime
from functools import cache
from pathlib import Path
from typing import Any

import jsonschema
from llmops_common.paths import contracts_dir, raw_dir

from .models import Lesson, Status
from .naming import slugify

SCHEMA_FILE = "schemas/lesson-manifest.schema.json"
_OPTIONAL = ("path", "bytes", "duration_s", "video_id", "downloaded_at", "error")

Manifest = dict[str, Any]


def now_iso() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


@cache
def _schema(schema_path: Path) -> dict[str, Any]:
    return json.loads(schema_path.read_text(encoding="utf-8"))


def _validate(data: Manifest) -> None:
    jsonschema.validate(data, _schema(contracts_dir() / SCHEMA_FILE))


def course_dir(course_title: str) -> Path:
    return raw_dir() / slugify(course_title)


def manifest_path(course_title: str) -> Path:
    return course_dir(course_title) / "manifest.json"


def new_manifest(course_title: str, course_url: str) -> Manifest:
    return {"course": course_title, "course_url": course_url, "updated_at": now_iso(),
            "lessons": []}


def load(path: Path) -> Manifest:
    data = json.loads(path.read_text(encoding="utf-8"))
    _validate(data)
    return data


def save(path: Path, data: Manifest) -> None:
    """Validate, then write atomically so a crash never leaves a half-written manifest."""
    data["updated_at"] = now_iso()
    _validate(data)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".manifest-", suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    os.replace(tmp, path)


def merge_lessons(data: Manifest, lessons: list[Lesson]) -> Manifest:
    """Refresh lesson metadata in listing order, keeping download status.

    Lessons missing from the new listing are kept (appended) rather than deleted.
    """
    existing = {r["lesson_id"]: r for r in data["lessons"]}
    merged = []
    for lesson in lessons:
        record = existing.pop(lesson.lesson_id, None)
        if record is None:
            record = {"status": Status.PENDING.value, **dict.fromkeys(_OPTIONAL)}
        record.update(asdict(lesson))
        is_video = lesson.kind == "video"
        if record["status"] == Status.PENDING.value and not is_video:
            record["status"] = Status.SKIPPED.value
        elif record["status"] == Status.SKIPPED.value and is_video:
            record["status"] = Status.PENDING.value
        merged.append(record)
    merged.extend(existing.values())
    data["lessons"] = merged
    return data


def mark(data: Manifest, lesson_id: str, status: Status, **fields: Any) -> dict[str, Any]:
    unknown = set(fields) - set(_OPTIONAL)
    if unknown:
        raise KeyError(f"unknown manifest fields: {sorted(unknown)}")
    for record in data["lessons"]:
        if record["lesson_id"] == lesson_id:
            record["status"] = status.value
            record.update(fields)
            return record
    raise KeyError(lesson_id)


def find_manifest(course_url: str) -> Path | None:
    for path in sorted(raw_dir().glob("*/manifest.json")):
        try:
            if json.loads(path.read_text(encoding="utf-8")).get("course_url") == course_url:
                return path
        except (OSError, json.JSONDecodeError):
            continue
    return None
