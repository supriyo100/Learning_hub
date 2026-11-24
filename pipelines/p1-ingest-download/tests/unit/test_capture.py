import base64
import json
from datetime import UTC, datetime

from p1_download import capture


def _jwt(payload: dict) -> str:
    def enc(obj):
        return base64.urlsafe_b64encode(json.dumps(obj).encode()).rstrip(b"=").decode()
    return f"{enc({'alg': 'HS256'})}.{enc(payload)}.c2ln"


VID = "690f69414bffc0d39ec0ed3d"
TOKEN = _jwt({"exp": 1790549088})
TS = f"https://tagmango.com/t/{TOKEN}/assets/tm-encode/{VID}/original_res_video/og_059.ts"


def test_classify_stream_urls():
    assert capture.classify_stream_url(TS) == "ts"
    assert capture.classify_stream_url(f"https://cdn.x/a/{VID}/master.m3u8?sig=1") == "m3u8"
    assert capture.classify_stream_url("https://x/app.js") is None
    assert capture.classify_stream_url("https://x/other/seg.ts") is None  # not a course asset


def test_jwt_expiry_and_video_id():
    assert capture.jwt_expiry(TS) == datetime.fromtimestamp(1790549088, UTC)
    assert capture.jwt_expiry("https://x/no-token.ts") is None
    assert capture.video_id_from_url(TS) == VID


def test_stream_ref_from_url_fills_default_headers():
    ref = capture.stream_ref_from_url(TS)
    assert ref.kind == "ts" and ref.video_id == VID
    assert ref.headers["Referer"] == "https://learn.krishnaikacademy.com/"


UUID = "0d6b9a3e-1111-4222-8333-944455556666"


def test_classify_mpd():
    assert capture.classify_stream_url(f"https://cdn.example.test/{UUID}/master.mpd?x=1") == "mpd"


def test_classify_m4s_tagmango_asset():
    url = f"https://tagmango.com/t/{TOKEN}/assets/{UUID}/audio_0_0/seg-0001.m4s"
    assert capture.classify_stream_url(url) == "m4s"
    assert capture.classify_stream_url("https://other.example.test/x/seg-1.m4s") is None


def test_stream_ref_from_m4s_url():
    url = f"https://tagmango.com/t/{TOKEN}/assets/{UUID}/video_1/seg-0007.m4s"
    ref = capture.stream_ref_from_url(url)
    assert ref.kind == "m4s" and ref.expires_at is not None


def test_capture_prefers_manifest_over_segment():
    pick = capture.preferred_stream_kind
    assert pick({"m4s", "mpd"}, segment_age_s=0) == "mpd"
    assert pick({"ts", "m3u8"}, segment_age_s=0) == "m3u8"
    assert pick({"m4s"}, segment_age_s=1) is None  # still waiting for a manifest
    assert pick({"m4s"}, segment_age_s=6) == "m4s"
    assert pick({"ts"}, segment_age_s=6) == "ts"
    assert pick(set(), segment_age_s=99) is None
