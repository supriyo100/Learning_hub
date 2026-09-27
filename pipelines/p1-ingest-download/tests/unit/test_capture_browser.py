"""capture_stream against a local page that mimics TagMango's click-to-load poster player."""

import time

import pytest
from p1_download import capture
from p1_download.models import Lesson

VID = "690f69414bffc0d39ec0ed3d"
PAGE = f"""<html><body>
<button id="headerDropDownButton">me</button>
<div class="poster"><button class="player-btn toggle-play iconPlayer">play</button></div>
<script>
  document.querySelector('.toggle-play').addEventListener('click', () => {{
    fetch('/t/a.b.c/assets/tm-encode/{VID}/master.m3u8');
  }});
</script>
</body></html>"""


@pytest.fixture
def browser_ctx():
    from p1_download.browser_session import open_context

    try:
        with open_context(headless=True) as ctx:
            yield ctx
    except Exception as exc:  # noqa: BLE001 - no Chrome/Chromium on this machine
        pytest.skip(f"browser unavailable: {exc}")


def test_capture_clicks_poster_play_button_to_load_the_stream(http_dir, browser_ctx):
    root, base, _ = http_dir
    (root / "lesson.html").write_text(PAGE, encoding="utf-8")
    lesson = Lesson(1, "c", 1, "l", "x" * 24, f"{base}/lesson.html", "video")
    ref = capture.capture_stream(browser_ctx, lesson, timeout_s=6)
    assert ref.kind == "m3u8"
    assert ref.video_id == VID


def test_context_exit_tolerates_browser_closed_by_user():
    from p1_download.browser_session import open_context

    try:
        with open_context(headless=True) as ctx:
            page = ctx.new_page()
            session = ctx.new_cdp_session(page)
            try:  # the user closing the Chrome window: the browser process goes away
                session.send("Browser.close")
            except Exception:  # noqa: BLE001 - connection drops while closing
                pass
            time.sleep(1)
    except Exception as exc:  # noqa: BLE001
        pytest.fail(f"cleanup raised: {exc!r}")
