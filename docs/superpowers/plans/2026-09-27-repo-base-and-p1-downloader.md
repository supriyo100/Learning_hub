# Repo base + Phase 1 downloader: Implementation Plan

> Compact plan: the user asked to keep token use down, so code lives only in the source files.
> Execution is native (inline), with TDD per task and a commit per task.

**Goal:** A lean, phase-split repo plus a `p1-download` CLI that downloads every video lesson of the course.
**Spec:** `docs/superpowers/specs/2026-09-27-repo-base-and-p1-downloader-design.md`
**Stack:** Python 3.11–3.13, uv workspace, hatchling, Playwright (installed Chrome via `channel="chrome"`, falls back to bundled Chromium), httpx, tqdm, imageio-ffmpeg, jsonschema, beautifulsoup4.

## Global constraints
- Pipelines import only `llmops_common` and read `contracts/` files. No imports across phases.
- No tokens, real media, or `data/` in git. Log only the last path segment of media URLs.
- Paths: `LLMOPS_ROOT` and `LLMOPS_DATA_DIR` env overrides (used by tests).

## DOM facts (from the saved page)
- Chapter: `li.ant-menu-submenu` › `.submenu_title h4`. Collapsed chapters do not render their lessons.
- Lesson: `li.ant-menu-item[data-menu-id$=<24-hex lessonId>]` › `.number-index span`, `.content-title h4`, `.content-title h6` ("Video …").
- Lesson URL = `<course_url>?chapter=<lessonId>`. Course title = `.page_title_header h3`. Logged-in marker = `#headerDropDownButton`.

## Tasks
1. **Skeleton:** git hygiene files, root pyproject (uv workspace, `package=false`), README, CLAUDE.md, PROJECT.yaml, p2/p3 stubs, move `Document/project` → `docs/project`, `llmops_common` (`paths`, `log`) + tests, p1 package skeleton. Verify with `uv sync` and `pytest`.
2. **models + naming:** `Lesson/StreamRef/MediaInfo/Status`, `slugify`, `lesson_output_path`. Tests cover Windows-illegal characters, emoji-only titles, and length ≤ 60.
3. **Contract + manifest:** schema, `load/save(atomic, validated)/merge_lessons/mark/find_manifest`. Tests: re-running `list` keeps statuses, non-video → skipped, lessons that disappear are kept.
4. **catalog:** `parse_catalog(html, course_url)` (pure, fixture-tested) + `list_lessons(ctx, url)`, which expands each chapter and merges lessons by ID.
5. **hls:** `parse_playlist`, `resolve_segments` (master → best variant; encrypted → error), `probe_segments` (fallback from a `.ts` URL), `download_segments` (parallel, resumable, retry 5xx, 401/403 → `TokenExpiredError`). Tests run against a local HTTP server.
6. **merge:** concat → ffmpeg `-c copy` → mp4, probe duration, clean up parts. Test uses an ffmpeg-generated HLS fixture.
7. **capture + browser_session:** `classify_stream_url`, `jwt_expiry`, `video_id_from_url` (unit-tested), `capture_stream`, `open_context`, `interactive_login`, `require_login`.
8. **pipeline + cli + notebook:** `select_lessons`, `fetch_lesson` (re-captures once on token expiry), `run_fetch` (a failure → mark and continue, not logged in → abort). CLI `login/list/fetch`, `python -m p1_download`, notebook drives the CLI via subprocess (Playwright's sync API cannot run inside Jupyter's event loop).

## Review focus (each pinned by a test)
1. Re-running after an interruption → finished segments are not re-downloaded, finished lessons are skipped (hls resume, select_lessons).
2. Token expires mid-lesson → re-capture once and resume, then fail cleanly (pipeline test).
3. Re-running `list` → statuses are preserved (manifest test).
4. Titles containing `: ? / | *` or emoji → valid Windows paths (naming test).
5. Non-video lessons → `skipped`, never `failed` (manifest + select test).
