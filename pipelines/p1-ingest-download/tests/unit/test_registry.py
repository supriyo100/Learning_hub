import pytest
from llmops_common.paths import repo_root
from p1_download.registry import load_courses


def test_load_courses_reads_all_four():
    courses = load_courses(repo_root() / "config" / "courses.yaml")
    assert [c.slug for c in courses] == [
        "llmops-industry-ready-projects", "ai-forward-deployed-engineer-bootcamp",
        "production-ai-engineering", "agentic-3"]
    by_slug = {c.slug: c for c in courses}
    assert by_slug["llmops-industry-ready-projects"].platform == "tagmango-v1"
    assert by_slug["agentic-3"].platform == "tagmango-v2"
    assert [(r.kind, r.url) for r in by_slug["agentic-3"].resources] == [
        ("craft", "https://bugs-sleep-6uj.craft.me/agentic3")]
    assert by_slug["production-ai-engineering"].resources[0].kind == "notion"
    assert by_slug["ai-forward-deployed-engineer-bootcamp"].resources == ()


def test_default_path_is_repo_config():
    assert len(load_courses()) == 4


def test_unknown_platform_rejected(tmp_path):
    path = tmp_path / "c.yaml"
    path.write_text("courses:\n  - slug: x\n    url: https://a/b\n    platform: udemy\n",
                    encoding="utf-8")
    with pytest.raises(ValueError, match="platform"):
        load_courses(path)


def test_unknown_resource_kind_rejected(tmp_path):
    path = tmp_path / "c.yaml"
    path.write_text("courses:\n  - slug: x\n    url: https://a/b\n    platform: tagmango-v2\n"
                    "    resources:\n      - {kind: drive, url: https://d}\n", encoding="utf-8")
    with pytest.raises(ValueError, match="resource"):
        load_courses(path)


def test_blank_title_allowed(tmp_path):
    path = tmp_path / "c.yaml"
    path.write_text("courses:\n  - slug: x\n    url: https://a/b\n    platform: tagmango-v2\n",
                    encoding="utf-8")
    (course,) = load_courses(path)
    assert course.title == "" and course.resources == ()
