import json

import jsonschema
import pytest
from p1_download import manifest
from p1_download.models import Status

URL = "https://learn.example/courses/c1"


def test_new_lessons_start_pending_and_non_video_is_skipped(lesson):
    data = manifest.merge_lessons(manifest.new_manifest("Course", URL),
                                  [lesson(1, 1), lesson(1, 2, kind="article")])
    assert [r["status"] for r in data["lessons"]] == ["pending", "skipped"]


def test_relisting_keeps_status_and_keeps_vanished_lessons(lesson):
    data = manifest.new_manifest("Course", URL)
    a, b = lesson(1, 1), lesson(1, 2)
    manifest.merge_lessons(data, [a, b])
    manifest.mark(data, a.lesson_id, Status.DOWNLOADED, path="x.mp4", bytes=3)
    manifest.merge_lessons(data, [a])  # b no longer listed
    by_id = {r["lesson_id"]: r for r in data["lessons"]}
    assert by_id[a.lesson_id]["status"] == "downloaded"
    assert by_id[a.lesson_id]["path"] == "x.mp4"
    assert b.lesson_id in by_id


def test_save_validates_and_roundtrips(lesson):
    path = manifest.manifest_path("My Course: 1")
    assert path.parent.name == "my-course-1"
    data = manifest.merge_lessons(manifest.new_manifest("My Course: 1", URL), [lesson()])
    manifest.save(path, data)
    assert manifest.load(path)["lessons"][0]["lesson_title"] == "Lesson 1.1"
    assert manifest.find_manifest(URL) == path
    assert manifest.find_manifest("https://other") is None
    assert not list(path.parent.glob("*.tmp"))


def test_save_rejects_invalid_record():
    data = manifest.new_manifest("Course", URL)
    data["lessons"].append({"lesson_id": "x"})
    with pytest.raises(jsonschema.ValidationError):
        manifest.save(manifest.manifest_path("Course"), data)
    assert not manifest.manifest_path("Course").exists()


def test_mark_rejects_unknown_fields_and_ids(lesson):
    data = manifest.merge_lessons(manifest.new_manifest("Course", URL), [lesson()])
    with pytest.raises(KeyError):
        manifest.mark(data, "nope", Status.FAILED)
    with pytest.raises(KeyError):
        manifest.mark(data, data["lessons"][0]["lesson_id"], Status.FAILED, colour="red")


def test_schema_file_is_valid_json_schema():
    schema = json.loads(
        (manifest.contracts_dir() / manifest.SCHEMA_FILE).read_text(encoding="utf-8"))
    jsonschema.Draft202012Validator.check_schema(schema)
