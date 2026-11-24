from pathlib import Path

import httpx
import pytest
from p1_download import dash, hls
from p1_download.hls import EncryptedStreamError, TokenExpiredError
from p1_download.models import StreamRef

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures" / "v2"
BASE = "https://cdn.example.test/t/tok/assets/0d6b9a3e/master.mpd"
ROOT = "https://cdn.example.test/t/tok/assets/0d6b9a3e/"


def _mpd() -> str:
    return (FIXTURES / "master.mpd").read_text(encoding="utf-8")


def _box(kind: bytes, payload: bytes = b"") -> bytes:
    return (8 + len(payload)).to_bytes(4, "big") + kind + payload


CLEAR_INIT = _box(b"ftyp", b"iso6") + _box(b"moov", _box(b"trak", _box(b"avc1")))
DRM_INIT = _box(b"ftyp", b"iso6") + _box(b"moov", _box(b"pssh", b"\0" * 8) + _box(b"encv"))


def test_parse_mpd_segment_timeline():
    video, audio = dash.parse_mpd(_mpd(), BASE)
    assert video.name == "video" and audio.name == "audio"
    assert video.init_url == ROOT + "video_1/init.mp4"  # highest bandwidth wins
    assert video.segment_urls == [ROOT + f"video_1/seg-{n}.m4s" for n in range(1, 5)]
    assert audio.init_url == ROOT + "audio_0_0/init.mp4"
    assert len(audio.segment_urls) == 4


def test_parse_mpd_number_template():
    text = """<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" mediaPresentationDuration="PT0H0M10.0S">
      <BaseURL>media/</BaseURL>
      <Period><AdaptationSet mimeType="video/mp4">
        <SegmentTemplate initialization="$RepresentationID$-init.mp4"
           media="$RepresentationID$-$Number%05d$.m4s" startNumber="0" duration="4" timescale="1"/>
        <Representation id="v" bandwidth="100"/>
      </AdaptationSet></Period></MPD>"""
    (video,) = dash.parse_mpd(text, "https://h.example.test/x/m.mpd")
    assert video.init_url == "https://h.example.test/x/media/v-init.mp4"
    assert video.segment_urls == [f"https://h.example.test/x/media/v-{n:05d}.m4s"
                                  for n in range(3)]  # ceil(10 / 4)


def test_parse_mpd_time_template():
    text = """<MPD xmlns="urn:mpeg:dash:schema:mpd:2011"><Period>
      <AdaptationSet contentType="audio"><Representation id="a" bandwidth="1">
        <SegmentTemplate media="a/$Time$.m4s" initialization="a/i.mp4" timescale="10">
          <SegmentTimeline><S t="0" d="20" r="1"/><S d="5"/></SegmentTimeline>
        </SegmentTemplate></Representation></AdaptationSet></Period></MPD>"""
    (audio,) = dash.parse_mpd(text, "https://h.example.test/m.mpd")
    assert [u.rsplit("/", 1)[1] for u in audio.segment_urls] == ["0.m4s", "20.m4s", "40.m4s"]


def test_parse_mpd_content_protection_raises():
    text = _mpd().replace(
        '<AdaptationSet contentType="audio"',
        '<AdaptationSet contentType="audio"><ContentProtection '
        'schemeIdUri="urn:mpeg:dash:mp4protection:2011" value="cenc"/></AdaptationSet>'
        '<AdaptationSet contentType="text"')
    with pytest.raises(EncryptedStreamError):
        dash.parse_mpd(text, BASE)


def test_init_with_pssh_is_encrypted():
    assert dash.init_is_encrypted(DRM_INIT)
    assert dash.init_is_encrypted(_box(b"moov", _box(b"tenc")))
    assert not dash.init_is_encrypted(CLEAR_INIT)


def test_hls_ext_x_map_and_audio_media():
    master = ('#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="en",URI="a/index.m3u8"\n'
              '#EXT-X-STREAM-INF:BANDWIDTH=100,AUDIO="aud"\nlow/index.m3u8\n'
              '#EXT-X-STREAM-INF:BANDWIDTH=900,AUDIO="aud"\nhigh/index.m3u8\n')
    playlist = hls.parse_playlist(master, "https://h.example.test/v/master.m3u8")
    assert playlist.audio == {"aud": "https://h.example.test/v/a/index.m3u8"}
    assert playlist.variant_audio["https://h.example.test/v/high/index.m3u8"] == "aud"
    media = ('#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:6,\nseg-1.m4s\n'
             '#EXTINF:6,\nseg-2.m4s\n')
    playlist = hls.parse_playlist(media, "https://h.example.test/v/high/index.m3u8")
    assert playlist.init_url == "https://h.example.test/v/high/init.mp4"
    assert playlist.segments[-1] == "https://h.example.test/v/high/seg-2.m4s"


def _hls_routes() -> dict[str, bytes]:
    return {
        "/v/master.m3u8": (b'#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",URI="aud.m3u8"\n'
                           b'#EXT-X-STREAM-INF:BANDWIDTH=9,AUDIO="a"\nvid.m3u8\n'),
        "/v/vid.m3u8": b'#EXTM3U\n#EXT-X-MAP:URI="vi.mp4"\n#EXTINF:1,\nv1.m4s\n',
        "/v/aud.m3u8": b'#EXTM3U\n#EXT-X-MAP:URI="ai.mp4"\n#EXTINF:1,\na1.m4s\n',
        "/v/vi.mp4": CLEAR_INIT, "/v/ai.mp4": CLEAR_INIT, "/v/v1.m4s": b"V", "/v/a1.m4s": b"A",
    }


def _client(routes: dict[str, bytes], hits: list[str] | None = None,
            forbidden: set[str] = frozenset()) -> httpx.Client:
    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if hits is not None and request.method == "GET":
            hits.append(path)
        if path in forbidden:
            return httpx.Response(403)
        if path in routes:
            return httpx.Response(200, content=routes[path])
        return httpx.Response(404)
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_fmp4_hls_resolves_video_and_audio_tracks():
    with _client(_hls_routes()) as client:
        ref = StreamRef("https://h.example.test/v/master.m3u8", "m3u8")
        tracks = dash.resolve_tracks(client, ref)
    assert [(t.name, t.init_url.rsplit("/", 1)[1], len(t.segment_urls)) for t in tracks] == [
        ("video", "vi.mp4", 1), ("audio", "ai.mp4", 1)]


def test_ts_hls_asks_for_track_path_only_when_fmp4():
    with _client(_hls_routes()) as client:
        ref = StreamRef("https://h.example.test/v/master.m3u8", "m3u8")
        with pytest.raises(hls.Fmp4StreamError):
            hls.resolve_segments(client, ref)


def _mpd_routes(n_video: int = 4, n_audio: int = 4, init: bytes = CLEAR_INIT) -> dict:
    prefix = "/t/tok/assets/0d6b9a3e/"
    routes = {prefix + "master.mpd": _mpd().encode()}
    for track, count in (("video_1", n_video), ("audio_0_0", n_audio)):
        routes[f"{prefix}{track}/init.mp4"] = init
        for n in range(1, count + 1):
            routes[f"{prefix}{track}/seg-{n}.m4s"] = f"{track}-{n}".encode()
    return routes


def test_fmp4_download_resumes_existing_parts(tmp_path):
    hits: list[str] = []
    parts = tmp_path / "lesson.part"
    (parts / "video").mkdir(parents=True)
    (parts / "video" / "00000.m4s").write_bytes(b"kept")  # from an earlier, interrupted run
    (parts / "video" / "00001.m4s").write_bytes(b"")  # zero-size: fetched again
    with _client(_mpd_routes(), hits) as client:
        out = dash.download_tracks(StreamRef(BASE, "mpd"), parts, workers=2, client=client,
                                   progress=False)
    assert set(out) == {"video", "audio"}
    assert [p.name for p in out["video"]] == ["init.mp4", *[f"{i:05d}.m4s" for i in range(4)]]
    assert out["video"][1].read_bytes() == b"kept"
    assert out["video"][2].read_bytes() == b"video_1-2"
    assert "/t/tok/assets/0d6b9a3e/video_1/seg-1.m4s" not in hits
    assert out["audio"][-1].read_bytes() == b"audio_0_0-4"


def test_download_refuses_encrypted_init_before_segments(tmp_path):
    hits: list[str] = []
    with _client(_mpd_routes(init=DRM_INIT), hits) as client, \
            pytest.raises(EncryptedStreamError):
        dash.download_tracks(StreamRef(BASE, "mpd"), tmp_path / "x.part", client=client,
                             progress=False)
    assert not any(h.endswith(".m4s") for h in hits)


def test_download_raises_token_expired_on_403(tmp_path):
    routes = _mpd_routes()
    with _client(routes, forbidden={"/t/tok/assets/0d6b9a3e/video_1/seg-3.m4s"}) as client, \
            pytest.raises(TokenExpiredError):
        dash.download_tracks(StreamRef(BASE, "mpd"), tmp_path / "x.part", client=client,
                             progress=False, retries=0)


def test_bare_m4s_prefers_sibling_mpd():
    seg = "https://cdn.example.test/t/tok/assets/0d6b9a3e/audio_0_0/seg-0002.m4s"
    with _client(_mpd_routes()) as client:
        tracks = dash.resolve_tracks(client, StreamRef(seg, "m4s"))
    assert [t.name for t in tracks] == ["video", "audio"]


def test_bare_m4s_probes_sibling_segments_and_tracks():
    routes = _mpd_routes(n_video=7, n_audio=5)
    del routes["/t/tok/assets/0d6b9a3e/master.mpd"]
    seg = "https://cdn.example.test/t/tok/assets/0d6b9a3e/audio_0_0/seg-2.m4s"
    with _client(routes) as client:
        tracks = {t.name: t for t in dash.resolve_tracks(client, StreamRef(seg, "m4s"))}
    assert tracks["audio"].init_url.endswith("/audio_0_0/init.mp4")
    assert len(tracks["audio"].segment_urls) == 5
    assert tracks["video"].init_url.endswith("/video_1/init.mp4")
    assert tracks["video"].segment_urls[-1].endswith("/video_1/seg-7.m4s")
