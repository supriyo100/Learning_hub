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
