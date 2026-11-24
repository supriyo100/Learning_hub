"""The course registry (config/courses.yaml): which courses `sync` keeps up to date."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Literal, cast

import yaml
from llmops_common.paths import repo_root

Platform = Literal["tagmango-v1", "tagmango-v2"]
ResourceKind = Literal["notion", "craft"]
PLATFORMS: tuple[str, ...] = ("tagmango-v1", "tagmango-v2")
RESOURCE_KINDS: tuple[str, ...] = ("notion", "craft")


@dataclass(frozen=True)
class Resource:
    kind: ResourceKind
    url: str


@dataclass(frozen=True)
class Course:
    slug: str
    title: str
    url: str
    platform: Platform
    resources: tuple[Resource, ...] = ()


def default_path() -> Path:
    return repo_root() / "config" / "courses.yaml"


def _resource(raw: dict, slug: str) -> Resource:
    kind = raw.get("kind")
    if kind not in RESOURCE_KINDS:
        raise ValueError(f"course {slug}: unknown resource kind {kind!r}")
    if not raw.get("url"):
        raise ValueError(f"course {slug}: resource without url")
    return Resource(cast(ResourceKind, kind), str(raw["url"]))


def _course(raw: dict) -> Course:
    slug = str(raw.get("slug") or "").strip()
    url = str(raw.get("url") or "").strip()
    if not slug or not url:
        raise ValueError(f"course entry needs slug and url: {raw!r}")
    platform = raw.get("platform")
    if platform not in PLATFORMS:
        raise ValueError(f"course {slug}: unknown platform {platform!r}")
    resources = tuple(_resource(r, slug) for r in raw.get("resources") or [])
    return Course(slug, str(raw.get("title") or "").strip(), url,
                  cast(Platform, platform), resources)


def load_courses(path: Path | None = None) -> list[Course]:
    data = yaml.safe_load((path or default_path()).read_text(encoding="utf-8")) or {}
    courses = [_course(raw) for raw in data.get("courses") or []]
    slugs = [c.slug for c in courses]
    if len(set(slugs)) != len(slugs):
        raise ValueError("duplicate course slugs in registry")
    return courses
