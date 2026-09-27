from pathlib import Path

import pytest
from p1_download import manifest, pipeline
from p1_download.browser_session import NotLoggedInError
from p1_download.hls import TokenExpiredError
from p1_download.models import MediaInfo, Status, StreamRef

URL = "https://learn.example/web/courses/c1"


def _records(lesson, statuses):
    data = manifest.new_manifest("Course", URL)
    lessons = [lesson(1, i + 1) for i in range(len(statuses))]
    manifest.merge_lessons(data, lessons)
    for rec, status in zip(data["lessons"], statuses, strict=True):
        rec["status"] = status
    return data


def test_select_skips_downloaded_and_non_video_unless_forced(lesson):
    data = _records(lesson, ["downloaded", "pending", "failed"])
    data["lessons"].append({**data["lessons"][1], "lesson_id": "art", "kind": "article",
                            "status": "skipped"})
    picked = pipeline.select_lessons(data["lessons"])
    assert [r["lesson_index"] for r in picked] == [2, 3]
    forced = pipeline.select_lessons(data["lessons"], force=True)
    assert [r["lesson_index"] for r in forced] == [1, 2, 3]
    assert [r["lesson_index"] for r in pipeline.select_lessons(data["lessons"], lesson=3)] == [3]
    assert pipeline.select_lessons(data["lessons"], chapter=2) == []


class _Fakes:
    def __init__(self, expire_times=0):
        self.captures = 0
        self.expire_times = expire_times

    def capture(self, ctx, lesson):
        self.captures += 1
        return StreamRef(f"https://x/{self.captures}.m3u8", "m3u8", video_id="v1")

    def download(self, ref, out_dir, workers):
        if self.expire_times:
            self.expire_times -= 1
            raise TokenExpiredError("HTTP 403")
        return [out_dir / "00000.ts"]

    def merge(self, parts, dest):
        return MediaInfo(dest, 10, 2.0)


def test_token_expiry_triggers_one_recapture(lesson, tmp_path):
    fakes = _Fakes(expire_times=1)
    info, ref = pipeline.fetch_lesson(None, lesson(), tmp_path / "a.mp4", 2, capture=fakes.capture,
                                      download=fakes.download, do_merge=fakes.merge)
    assert fakes.captures == 2 and ref.url.endswith("2.m3u8") and info.bytes == 10


def test_second_token_expiry_gives_up(lesson, tmp_path):
    fakes = _Fakes(expire_times=2)
    with pytest.raises(TokenExpiredError):
        pipeline.fetch_lesson(None, lesson(), tmp_path / "a.mp4", 2, capture=fakes.capture,
                              download=fakes.download, do_merge=fakes.merge)


def test_run_fetch_marks_failures_and_continues(lesson):
    data = _records(lesson, ["pending", "pending"])
    path = manifest.manifest_path("Course")
    manifest.save(path, data)

    def fetch(ctx, les, dest, workers):
        if les.lesson_index == 1:
            raise RuntimeError("boom")
        return MediaInfo(dest, 5, 1.5), StreamRef("u", "m3u8", video_id="vid")

    failures = pipeline.run_fetch(None, path, data, data["lessons"], 4, fetch=fetch)
    saved = manifest.load(path)["lessons"]
    assert failures == 1
    assert saved[0]["status"] == "failed" and "boom" in saved[0]["error"]
    assert saved[1]["status"] == "downloaded" and saved[1]["video_id"] == "vid"
    assert Path(path.parent, saved[1]["path"]).name == "02-lesson-1-2.mp4"


def test_run_fetch_aborts_when_logged_out(lesson):
    data = _records(lesson, ["pending"])
    path = manifest.manifest_path("Course")

    def fetch(*args):
        raise NotLoggedInError("log in")

    with pytest.raises(NotLoggedInError):
        pipeline.run_fetch(None, path, data, data["lessons"], 4, fetch=fetch)
    assert data["lessons"][0]["status"] == Status.PENDING.value
