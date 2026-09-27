import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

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


class _Handler(SimpleHTTPRequestHandler):
    """Static files plus failure injection: server.forbidden (403), server.fail_once (500)."""

    def log_message(self, *args):
        pass

    def _intercept(self) -> bool:
        server = self.server
        path = self.path.split("?", 1)[0]
        server.hits[path] = server.hits.get(path, 0) + 1
        if path in server.forbidden:
            self.send_error(403)
            return True
        if path in server.fail_once and server.hits[path] == 1:
            self.send_error(500)
            return True
        return False

    def do_GET(self):
        if not self._intercept():
            super().do_GET()

    def do_HEAD(self):
        if not self._intercept():
            super().do_HEAD()


@pytest.fixture
def http_dir(tmp_path):
    """Yield (root_dir, base_url, server) for a local static server on a free port."""
    root = tmp_path / "www"
    root.mkdir()
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(_Handler, directory=str(root)))
    server.hits, server.forbidden, server.fail_once = {}, set(), set()
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield root, f"http://127.0.0.1:{server.server_address[1]}", server
    server.shutdown()
    server.server_close()
