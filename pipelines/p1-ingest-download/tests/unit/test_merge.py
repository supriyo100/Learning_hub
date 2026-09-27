import shutil
import subprocess

import pytest

from p1_download import merge


@pytest.fixture(scope="module")
def hls_fixture(tmp_path_factory):
    """A real 2-second MPEG-TS HLS stream split into ~1 s segments by ffmpeg."""
    out = tmp_path_factory.mktemp("hls")
    subprocess.run(
        [merge.ffmpeg_exe(), "-hide_banner", "-loglevel", "error", "-f", "lavfi",
         "-i", "testsrc=duration=2:size=64x48:rate=10", "-c:v", "mpeg2video", "-g", "10",
         "-f", "hls", "-hls_time", "1", "-hls_list_size", "0",
         "-hls_segment_filename", str(out / "og_%03d.ts"), str(out / "index.m3u8")],
        check=True)
    return sorted(out.glob("og_*.ts"))


def test_merge_produces_mp4_and_cleans_parts(hls_fixture, tmp_path):
    parts_dir = tmp_path / "01-lesson.part"
    parts_dir.mkdir()
    parts = []
    for i, seg in enumerate(hls_fixture):
        parts.append(parts_dir / f"{i:05d}.ts")
        shutil.copy(seg, parts[-1])
    dest = tmp_path / "01-lesson.mp4"
    info = merge.merge(parts, dest)
    assert dest.exists() and info.bytes == dest.stat().st_size > 0
    assert info.duration_s == pytest.approx(2.0, abs=0.5)
    assert not parts_dir.exists()
    assert not dest.with_suffix(".ts").exists()


def test_merge_without_parts_fails(tmp_path):
    with pytest.raises(merge.MergeError):
        merge.merge([], tmp_path / "x.mp4")


def test_remux_failure_leaves_no_mp4(tmp_path):
    bogus = tmp_path / "a.part"
    bogus.mkdir()
    (bogus / "00000.ts").write_bytes(b"not video")
    with pytest.raises(merge.MergeError):
        merge.merge([bogus / "00000.ts"], tmp_path / "a.mp4")
    assert not (tmp_path / "a.mp4").exists()
    assert (bogus / "00000.ts").exists()  # parts kept so a retry can resume
