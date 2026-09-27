"""A real browser with a persistent, repo-local profile so the user logs in only once."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from llmops_common.log import get_logger
from llmops_common.paths import data_dir
from playwright.sync_api import BrowserContext, Page, sync_playwright
from playwright.sync_api import Error as PlaywrightError
from playwright.sync_api import TimeoutError as PlaywrightTimeout

LOGGED_IN_SELECTOR = "#headerDropDownButton"  # account avatar, shown only when signed in
log = get_logger("p1.browser")


class NotLoggedInError(RuntimeError):
    pass


def profile_dir() -> Path:
    path = data_dir() / ".browser-profile"
    path.mkdir(parents=True, exist_ok=True)
    return path


@contextmanager
def open_context(headless: bool = False,
                 channel: str | None = "chrome") -> Iterator[BrowserContext]:
    """Installed Chrome by default (plays H.264, needs no download); bundled Chromium fallback."""
    options = {
        "headless": headless,
        "viewport": {"width": 1366, "height": 850},
        "args": ["--autoplay-policy=no-user-gesture-required", "--mute-audio"],
    }
    with sync_playwright() as pw:
        try:
            ctx = pw.chromium.launch_persistent_context(str(profile_dir()), channel=channel,
                                                        **options)
        except PlaywrightError:
            if channel is None:
                raise
            log.warning("Chrome channel %r unavailable; using bundled Chromium "
                        "(run `uv run playwright install chromium` if this fails)", channel)
            ctx = pw.chromium.launch_persistent_context(str(profile_dir()), **options)
        try:
            yield ctx
        finally:
            try:
                ctx.close()
            except PlaywrightError:
                log.debug("browser was already closed")  # e.g. the user closed the window


def is_logged_in(page: Page, timeout_s: float = 20) -> bool:
    try:
        page.wait_for_selector(LOGGED_IN_SELECTOR, timeout=timeout_s * 1000)
        return True
    except PlaywrightTimeout:
        return False


def require_login(page: Page) -> None:
    if not is_logged_in(page):
        raise NotLoggedInError("Not logged in: run `uv run p1-download login` first")


def interactive_login(ctx: BrowserContext, url: str, timeout_s: float = 600) -> None:
    page = ctx.pages[0] if ctx.pages else ctx.new_page()
    page.goto(url, wait_until="domcontentloaded")
    print("Log in to the course in the browser window that just opened "
          f"(waiting up to {timeout_s / 60:.0f} min)...")
    if not is_logged_in(page, timeout_s):
        raise NotLoggedInError("Login was not completed in time")
