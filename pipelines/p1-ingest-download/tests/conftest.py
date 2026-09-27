import pytest

from p1_download.models import Lesson


@pytest.fixture(autouse=True)
def _isolated_data_dir(tmp_path, monkeypatch):
    """Every test writes data under tmp, never the real data/ folder."""
    monkeypatch.setenv("LLMOPS_DATA_DIR", str(tmp_path / "data"))


def make_lesson(ch: int = 1, idx: int = 1, kind: str = "video", lid: str | None = None) -> Lesson:
    lid = lid or f"{ch:012d}{idx:012d}"
    return Lesson(ch, f"Chapter {ch}", idx, f"Lesson {ch}.{idx}", lid,
                  f"https://learn.example/courses/c1?chapter={lid}", kind)


@pytest.fixture
def lesson():
    """Factory: lesson(ch, idx, kind=..., lid=...) -> Lesson."""
    return make_lesson
