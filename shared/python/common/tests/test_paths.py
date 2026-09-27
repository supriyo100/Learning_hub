from pathlib import Path

from llmops_common import paths


def _make_repo(root: Path) -> None:
    (root / "contracts").mkdir()
    (root / "pipelines").mkdir()


def test_repo_root_found_by_walking_up_from_cwd(tmp_path, monkeypatch):
    _make_repo(tmp_path)
    nested = tmp_path / "a" / "b"
    nested.mkdir(parents=True)
    monkeypatch.delenv("LLMOPS_ROOT", raising=False)
    monkeypatch.chdir(nested)
    assert paths.repo_root() == tmp_path.resolve()


def test_env_overrides_root_and_data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("LLMOPS_ROOT", str(tmp_path))
    monkeypatch.setenv("LLMOPS_DATA_DIR", str(tmp_path / "elsewhere"))
    assert paths.repo_root() == tmp_path.resolve()
    assert paths.contracts_dir() == tmp_path.resolve() / "contracts"
    assert paths.raw_dir() == (tmp_path / "elsewhere").resolve() / "raw"


def test_data_dir_defaults_under_repo_root(tmp_path, monkeypatch):
    monkeypatch.setenv("LLMOPS_ROOT", str(tmp_path))
    monkeypatch.delenv("LLMOPS_DATA_DIR", raising=False)
    assert paths.data_dir() == tmp_path.resolve() / "data"
