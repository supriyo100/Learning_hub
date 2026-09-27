import pytest
from p1_download import cli


def test_fetch_without_manifest_asks_for_list(capsys):
    assert cli.main(["fetch"]) == 1


def test_bad_course_url_is_rejected():
    with pytest.raises(ValueError):
        cli.main(["--course-url", "https://example.com/nope", "fetch"])


def test_grab_rejects_non_stream_url():
    with pytest.raises(ValueError):
        cli.main(["grab", "https://example.com/page.html", "--title", "x"])


def test_grab_downloads_and_merges_a_copied_url(http_dir, tmp_path, monkeypatch):
    root, base, _ = http_dir
    video = root / "assets" / "tm-encode" / "abc"
    (video / "original_res_video").mkdir(parents=True)
    (video / "master.m3u8").write_text("#EXTM3U\n#EXTINF:1,\noriginal_res_video/og_000.ts\n")
    (video / "original_res_video" / "og_000.ts").write_bytes(b"seg")
    merged = []
    monkeypatch.setattr(cli, "merge", lambda parts, dest: merged.append(parts) or
                        type("I", (), {"path": dest, "bytes": 3, "duration_s": 1})())
    url = f"{base}/assets/tm-encode/abc/original_res_video/og_000.ts"
    assert cli.main(["grab", url, "--title", "Day 30: Intro", "--out", str(tmp_path)]) == 0
    assert merged[0][0].read_bytes() == b"seg"
    assert merged[0][0].parent.name == "day-30-intro.part"
