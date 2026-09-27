import pytest

from p1_download import hls
from p1_download.models import StreamRef

FAST = {"backoff": 0, "progress": False}


def _write_segments(root, names):
    for name in names:
        (root / name).write_bytes(name.encode())


def _media(names, key=""):
    body = "#EXTM3U\n#EXT-X-TARGETDURATION:2\n" + key
    return body + "".join(f"#EXTINF:2.0,\n{n}\n" for n in names) + "#EXT-X-ENDLIST\n"


def test_parse_master_resolves_relative_variants():
    text = ("#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=500\nlow/index.m3u8\n"
            "#EXT-X-STREAM-INF:BANDWIDTH=900\nhigh/index.m3u8\n")
    pl = hls.parse_playlist(text, "https://h/t/TOKEN/v/master.m3u8")
    assert pl.is_master
    assert max(pl.variants) == (900, "https://h/t/TOKEN/v/high/index.m3u8")


def test_parse_rejects_non_playlist():
    with pytest.raises(hls.HlsError):
        hls.parse_playlist("<html>", "https://h/x.m3u8")


def test_master_to_best_variant_downloads_in_order(http_dir, tmp_path):
    root, base, _ = http_dir
    (root / "high").mkdir()
    _write_segments(root / "high", ["a.ts", "b.ts", "c.ts"])
    (root / "high" / "index.m3u8").write_text(_media(["a.ts", "b.ts", "c.ts"]))
    (root / "master.m3u8").write_text(
        "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nlow.m3u8\n"
        "#EXT-X-STREAM-INF:BANDWIDTH=9\nhigh/index.m3u8\n")
    parts = hls.download_segments(StreamRef(f"{base}/master.m3u8", "m3u8"),
                                  tmp_path / "out.part", workers=3, **FAST)
    assert [p.read_bytes() for p in parts] == [b"a.ts", b"b.ts", b"c.ts"]


def test_encrypted_playlist_is_refused(http_dir, tmp_path):
    root, base, _ = http_dir
    key = '#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\n'
    (root / "index.m3u8").write_text(_media(["a.ts"], key=key))
    with pytest.raises(hls.EncryptedStreamError):
        hls.download_segments(StreamRef(f"{base}/index.m3u8", "m3u8"), tmp_path / "o", **FAST)


def test_resume_skips_segments_already_on_disk(http_dir, tmp_path):
    root, base, server = http_dir
    _write_segments(root, ["a.ts", "b.ts"])
    (root / "index.m3u8").write_text(_media(["a.ts", "b.ts"]))
    out = tmp_path / "o.part"
    out.mkdir()
    (out / "00000.ts").write_bytes(b"kept")
    parts = hls.download_segments(StreamRef(f"{base}/index.m3u8", "m3u8"), out, **FAST)
    assert parts[0].read_bytes() == b"kept"
    assert "/a.ts" not in server.hits


def test_server_error_is_retried(http_dir, tmp_path):
    root, base, server = http_dir
    _write_segments(root, ["a.ts"])
    (root / "index.m3u8").write_text(_media(["a.ts"]))
    server.fail_once.add("/a.ts")
    parts = hls.download_segments(StreamRef(f"{base}/index.m3u8", "m3u8"), tmp_path / "o", **FAST)
    assert parts[0].read_bytes() == b"a.ts"
    assert server.hits["/a.ts"] == 2


def test_forbidden_segment_means_token_expired(http_dir, tmp_path):
    root, base, server = http_dir
    _write_segments(root, ["a.ts"])
    (root / "index.m3u8").write_text(_media(["a.ts"]))
    server.forbidden.add("/a.ts")
    with pytest.raises(hls.TokenExpiredError):
        hls.download_segments(StreamRef(f"{base}/index.m3u8", "m3u8"), tmp_path / "o", **FAST)


def test_single_ts_url_probes_the_whole_sequence(http_dir, tmp_path):
    root, base, _ = http_dir
    (root / "v").mkdir()
    _write_segments(root / "v", ["og_000.ts", "og_001.ts", "og_002.ts"])
    parts = hls.download_segments(StreamRef(f"{base}/v/og_001.ts", "ts"), tmp_path / "o", **FAST)
    assert [p.read_bytes() for p in parts] == [b"og_000.ts", b"og_001.ts", b"og_002.ts"]


def test_probe_starts_at_one_when_zero_is_missing(http_dir, tmp_path):
    root, base, _ = http_dir
    _write_segments(root, ["og_001.ts", "og_002.ts"])
    parts = hls.download_segments(StreamRef(f"{base}/og_002.ts", "ts"), tmp_path / "o", **FAST)
    assert len(parts) == 2


def test_ts_url_prefers_sibling_master_playlist(http_dir, tmp_path):
    root, base, server = http_dir
    video = root / "t" / "TOK" / "assets" / "tm-encode" / "abc123"
    (video / "original_res_video").mkdir(parents=True)
    _write_segments(video / "original_res_video", ["og_000.ts", "og_001.ts"])
    (video / "master.m3u8").write_text(
        _media(["original_res_video/og_000.ts", "original_res_video/og_001.ts"]))
    url = f"{base}/t/TOK/assets/tm-encode/abc123/original_res_video/og_001.ts"
    parts = hls.download_segments(StreamRef(url, "ts"), tmp_path / "o", **FAST)
    assert [p.read_bytes() for p in parts] == [b"og_000.ts", b"og_001.ts"]
    assert not any(path.endswith("og_002.ts") for path in server.hits)  # no probing
