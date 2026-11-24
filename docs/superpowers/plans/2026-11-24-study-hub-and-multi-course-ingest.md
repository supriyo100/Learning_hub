# Study Hub + multi-course ingest Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Download every video and resource of courses 1–3 automatically (fMP4/`.m4s`, `/v2/` pages, Notion/Craft resources), and build the Study Hub (FastAPI + React) whose first app plays the local course library.

**Architecture:** Two tracks that share only `data/` and `contracts/`. **Track A** (run by a background agent, owner's order CR-008) extends `p1_download` and runs the downloads. **Track B** adopts the AI-SDLC harness (CR-006) and builds `apps/hub/` (backend + frontend). The hub reads the manifests and resource indexes that Track A writes; it never imports `p1_download`.

**Tech Stack:** Python 3.12, uv workspace, Playwright, httpx, imageio-ffmpeg, markdownify, pyyaml · FastAPI, SQLAlchemy 2 async + aiosqlite, Alembic, pydantic-settings, sse-starlette · React 19, Vite 6, TypeScript strict, TanStack Query/Virtual, Zustand, React Router, Vitest.

**Spec:** [docs/superpowers/specs/2026-11-24-study-hub-and-multi-course-ingest-design.md](../specs/2026-11-24-study-hub-and-multi-course-ingest-design.md)

## Global Constraints

- No DRM/encryption circumvention: `ContentProtection`, non-NONE `EXT-X-KEY`, or `tenc`/`pssh` → lesson marked `skipped` with error `"encrypted"`.
- Never log or commit full media URLs or signed attachment URLs; log the last path segment only (`hls.short()`).
- `data/` is never committed; tests use synthetic fixtures only.
- A phase imports only `llmops_common` and reads `contracts/`; the hub does the same.
- Hub binds `127.0.0.1`; API port 8765, Vite 5173.
- Branch `feat/study-hub`; never commit on `main`. Commits end with the Co-Authored-By line.
- Course registry (`config/courses.yaml`):

  | slug | url | platform | resources |
  |---|---|---|---|
  | `llmops-industry-ready-projects` | `https://learn.krishnaikacademy.com/web/courses/details/683161a6c18881e4c512a80b` | tagmango-v1 | — |
  | `ai-forward-deployed-engineer-bootcamp` | `https://learn.krishnaikacademy.com/v2/courses/6a8492f12689140f95e60b33` | tagmango-v2 | — |
  | `production-ai-engineering` | `https://learn.krishnaikacademy.com/v2/courses/6a16f8935e281281cd6b1128` | tagmango-v2 | notion: `https://krishnaikacademy.notion.site/Production-AI-Engineering-3a8eba9593d080d7b876e8ced7d541f1` |
  | `agentic-3` | `https://learn.krishnaikacademy.com/v2/courses/69f857e79c6204c4362455cb` | tagmango-v2 | craft: `https://bugs-sleep-6uj.craft.me/agentic3` |

## Review Focus

1. A v2 lesson that is an article/PDF, not a video → recorded with its `kind`, never fails the sync. (Task A2 test `test_v2_non_video_lesson_kept_with_kind`.)
2. Video-only fMP4 (no separate audio rendition) → muxed from the single track, no `-map 1:a`. (Task A5 test `test_merge_fmp4_video_only`.)
3. Token expires mid-download (6 h JWT) → re-capture once and resume from existing parts. (Task A4 test `test_fmp4_download_resumes_existing_parts`.)
4. Seeking in a large mp4 from the hub → HTTP 206 with correct `Content-Range`. (Task B2 test `test_media_range_request_returns_206`.)
5. A manifest lesson whose file was deleted from disk → shown as "not downloaded", not a 500. (Task B2 test `test_course_detail_missing_file_is_not_available`.)

---

## Track A — ingest (background agent)

Working dir `pipelines/p1-ingest-download/`. Run tests with `uv run pytest pipelines/p1-ingest-download -q`.

### Task A0: Live capture spike (throwaway)

**Files:** Create `docs/work/2026-11-24-v2-capture-spike.md`

- [ ] Open one lesson of each v2 course in the persistent profile (`open_context(headless=False)`), log every request whose path ends in `.mpd`, `.m3u8`, `.m4s`, `.mp4`, or whose response is JSON from the course API. If `is_logged_in` fails, run `uv run p1-download login --course-url <v2 url>` and wait for the owner.
- [ ] Record (last path segment only, no tokens): stream type, init-segment pattern, audio/video split, encryption markers, the course-structure request path and the JSON keys holding chapters/lessons, and a v2 logged-in selector.
- [ ] Save a **redacted, shortened** sample MPD/m3u8 and course JSON as test fixtures under `tests/fixtures/v2/` (replace hosts with `example.test`, strip tokens).
- [ ] Commit: `docs(p1): v2 + m4s capture spike notes and redacted fixtures`.

### Task A1: Course registry

**Files:** Create `config/courses.yaml`, `src/p1_download/registry.py`, `tests/unit/test_registry.py`

**Interfaces — Produces:** `@dataclass(frozen=True) Course(slug: str, title: str, url: str, platform: Literal["tagmango-v1","tagmango-v2"], resources: tuple[Resource, ...])`; `Resource(kind: Literal["notion","craft"], url: str)`; `load_courses(path: Path | None = None) -> list[Course]` (default `repo_root()/config/courses.yaml`).

- [ ] Test `test_load_courses_reads_all_four` (4 courses, slugs as in the table, `agentic-3` has one craft resource) and `test_unknown_platform_rejected` (raises `ValueError`).
- [ ] Implement with `yaml.safe_load`; add `pyyaml` to the package deps. Title may be blank in YAML (filled from the site at list time).
- [ ] Commit.

### Task A2: v2 catalog

**Files:** Create `src/p1_download/catalog_v2.py`, `tests/unit/test_catalog_v2.py`; Modify `catalog.py` (dispatch), `browser_session.py` (v2 login selector as a second accepted selector).

**Interfaces — Produces:** `parse_course_json(data: dict, course_url: str) -> tuple[str, list[Lesson]]`; `v2_lesson_url(course_url: str, chapter_id: str) -> str` returning `<base>/v2/courses/<course_id>/learn?chapter=<chapter_id>`; `list_lessons(ctx, course_url, platform="tagmango-v1")` dispatches on platform. v2 catalog intercepts the course-structure response found in A0; DOM fallback only if A0 finds no JSON.

- [ ] Tests from the A0 fixture: `test_parse_course_json_lessons_in_order` (chapter/lesson indices start at 1, titles stripped, `lesson_id` = chapter id), `test_v2_lesson_url`, `test_v2_non_video_lesson_kept_with_kind`.
- [ ] Implement; run tests; commit.

### Task A3: Stream classification

**Files:** Modify `capture.py`, `models.py`, `tests/unit/test_capture.py`

**Interfaces — Produces:** `StreamRef.kind` ∈ `{"m3u8","ts","mpd","m4s"}`; `classify_stream_url(url) -> str | None` also returns `"mpd"` for `.mpd` and `"m4s"` for `tagmango.com/assets/.../*.m4s`. Capture prefers manifest kinds (`mpd`/`m3u8`) over segment kinds when both are seen within the capture window.

- [ ] Tests: `test_classify_mpd`, `test_classify_m4s_tagmango_asset`, `test_capture_prefers_manifest_over_segment` (existing fake-page pattern in `test_capture_browser.py`).
- [ ] Implement; run; commit.

### Task A4: DASH / fMP4 download

**Files:** Create `src/p1_download/dash.py`, `tests/unit/test_dash.py`, fixtures; Modify `hls.py` (`#EXT-X-MAP`, `#EXT-X-MEDIA` audio), `pipeline.py`.

**Interfaces — Produces:** `@dataclass Track(name: Literal["video","audio"], init_url: str | None, segment_urls: list[str])`; `parse_mpd(text: str, base_url: str) -> list[Track]` (highest-bandwidth video + best audio; `SegmentTemplate` `$Number$`/`$Time$`/`$RepresentationID$`, `SegmentTimeline`, `BaseURL`; raises `EncryptedStreamError` on `ContentProtection`); `resolve_tracks(client, ref: StreamRef) -> list[Track]` for mpd, fMP4 m3u8 and bare m4s (probe `seg-NNNN.m4s` siblings + `init.mp4`, like `probe_segments`); `download_tracks(ref, parts_dir, workers=8, ...) -> dict[str, list[Path]]` writing `parts_dir/<track>/init.mp4` + `NNNNN.m4s`, skipping files already present with non-zero size; check init for `tenc`/`pssh` boxes → `EncryptedStreamError`.

- [ ] Tests: `test_parse_mpd_number_template`, `test_parse_mpd_segment_timeline`, `test_parse_mpd_content_protection_raises`, `test_hls_ext_x_map_and_audio_media`, `test_init_with_pssh_is_encrypted`, `test_fmp4_download_resumes_existing_parts` (httpx `MockTransport`).
- [ ] Implement; `fetch_lesson` routes `mpd`/`m4s`/fMP4-`m3u8` to the track path, `.ts` path unchanged. Run; commit.

### Task A5: fMP4 merge

**Files:** Modify `merge.py`, `tests/unit/test_merge.py`

**Interfaces — Produces:** `merge_tracks(tracks: dict[str, list[Path]], dest: Path, keep_parts: bool = False) -> MediaInfo` — byte-join init+segments per track, then `ffmpeg -i video.mp4 [-i audio.mp4] -c copy -map 0:v [-map 1:a] -movflags +faststart dest`.

- [ ] Tests with tiny ffmpeg-generated fMP4 (`-f mp4 -movflags frag_keyframe+empty_moov`, split with `-f dash` into init+m4s in `tmp_path`): `test_merge_fmp4_video_and_audio` (duration ≈ source ±0.5 s), `test_merge_fmp4_video_only`.
- [ ] Implement; run; commit.

### Task A6: `sync` command + scheduler script

**Files:** Modify `cli.py`; Create `scripts/sync-courses.ps1`, `tests/unit/test_cli_sync.py`; README section.

**Interfaces — Produces:** `p1-download sync [--course SLUG] [--headless] [--skip-videos] [--skip-resources] [--workers N]`; per course: list → merge manifest (`data/raw/<slug>/manifest.json`, existing `manifest` module, course dir = slug) → fetch pending → resources. Exit 0 if every course finished (failures recorded per lesson), 1 if a course could not be listed.

- [ ] Test `test_sync_runs_each_course_and_continues_after_failure` (monkeypatched list/fetch/resources).
- [ ] Implement; ps1 runs `uv run p1-download sync --headless` from repo root, logs to `data/logs/sync-<date>.log`; README shows `Register-ScheduledTask` nightly. Commit.

### Task A7: Resource saver

**Files:** Create `src/p1_download/resources/{__init__,crawl,save}.py`, `contracts/schemas/resource-index.schema.json`, tests with a local static HTML fixture site.

**Interfaces — Produces:** `save_resources(course: Course, out_dir: Path, *, clone_repos: bool = False, max_depth: int = 3) -> Path` (returns `index.json` path). Output per spec §6.4: `pages/<NN-slug>/{index.html,page.md,assets/}`, `links.json`, `index.json` = `{course_slug, root_url, saved_at, pages:[{n, title, url_tail, dir, assets:[...]}], external_links: int}`; Craft attachment names logged by filename only.

- [ ] Tests: `test_crawl_same_site_only_depth_limited`, `test_page_saved_as_html_md_assets`, `test_index_matches_schema`, `test_rerun_skips_unchanged_assets`.
- [ ] Implement; run; commit.

### Task A8: Run it

- [ ] `uv run pytest -q` and `uv run ruff check .` green.
- [ ] `uv run p1-download sync` (headed the first time) for `ai-forward-deployed-engineer-bootcamp`, `production-ai-engineering`, `agentic-3`; re-run until no lesson is pending except failures with a recorded cause. Report counts per course (downloaded/failed/skipped, GB on disk).

---

## Track B — AI-SDLC base + Study Hub (main session)

### Task B0: Adopt the AI-SDLC harness (CR-006)

**Files:** Create `scripts/ai-sdlc/{_lib.sh,lint.sh,typecheck.sh,test-unit.sh,test-all.sh,secret-scan.sh,doctor.sh,sdlc.ps1}`, `tools/ai_sdlc/secret_scan.py`, `.claude/rules/{00-global,02-backend,03-frontend,06-testing,07-security,11-git}.md`, `.claude/agents/{backend-engineer,frontend-engineer,qa-engineer,code-reviewer}.md`, `.github/workflows/pr-validation.yml`, `AGENTS.md`; Modify `CLAUDE.md`.

Ported from `E:\ai-sdlc-project-template`, re-pointed from `dummy-project/` to this repo: Python gates run `uv run ruff check .` / `uv run pytest`; frontend gates run `npm --prefix apps/hub/frontend run lint|typecheck|test` when `apps/hub/frontend/package.json` exists. Same exit-code contract (0 ok · 1 check failed · 2 usage · 3 tool missing), logs in `.ai-sdlc/logs/`. Hooks are **not** ported yet (they assume the template's tiers); recorded in CR-006.

- [ ] `bash scripts/ai-sdlc/test-all.sh` prints a pass line; `secret-scan.sh` flags a planted `eyJ…` JWT in a temp file and passes on the repo. Commit.

### Task B1: Hub backend core

**Files:** `apps/hub/backend/pyproject.toml` (workspace member `hub`, script `hub = "hub.cli:main"`), `src/hub/{main.py,cli.py}`, `src/hub/core/{config,lifespan,db,deps,errors,registry,logging}.py`, `tests/`.

**Interfaces — Produces:** `Settings` (pydantic-settings, prefix `HUB_`: `data_dir`, `db_url` default `sqlite+aiosqlite:///<data>/hub/hub.db`, `apps_enabled: list[str]`, `host="127.0.0.1"`, `port=8765`); `create_app(settings: Settings | None = None) -> FastAPI`; `AppSpec(id, name, icon, order, enabled, router, on_startup, on_shutdown)`; deps `SettingsDep`, `SessionDep = Annotated[AsyncSession, Depends(get_session)]`; `GET /api/health` → `{"status":"ok"}`; `GET /api/apps` → enabled `AppSpec`s (id, name, icon, order, available).

- [ ] Tests: `test_health`, `test_apps_lists_enabled_only`, `test_failing_app_startup_marks_unavailable`. WAL pragma on connect. Commit.

### Task B2: Course Library API

**Files:** `src/hub/apps/courses/{__init__,models,indexer,router,schemas}.py`, `src/hub/media/streaming.py`, tests with a synthetic `data/raw/<course>/manifest.json` + 1 s ffmpeg-generated mp4.

**Interfaces — Produces:** `reindex(session, raw_dir) -> int` (upserts courses/chapters/lessons from every `data/raw/*/manifest.json`; `available` = file exists); `GET /api/courses` → `[{slug,title,lessons,downloaded,duration_s,progress_pct}]`; `GET /api/courses/{slug}` → chapters with lessons (`id,title,index,kind,available,duration_s,position_s,completed`); `GET /api/media/{lesson_id}` range-aware `FileResponse` with ETag; `PUT /api/progress/{lesson_id}` `{position_s, completed}`; `GET /api/courses/{slug}/resources` → resource `index.json` or `[]`; `POST /api/courses/reindex`.

- [ ] Tests: `test_reindex_reads_manifest`, `test_course_detail_missing_file_is_not_available`, `test_media_range_request_returns_206`, `test_progress_roundtrip`. Commit.

### Task B3: Frontend shell

**Files:** `apps/hub/frontend/` (Vite React TS), `src/app/{main.tsx,App.tsx,registry.ts,AppSwitcher.tsx,queryClient.ts}`, `src/shared/api/`, `src/apps/{courses,videorag,study-converter}/index.ts`, ESLint `no-restricted-imports` between apps.

**Interfaces — Produces:** `HubApp { id; label; icon; routes: RouteObject[]; enabled }`; app switcher dropdown driven by `/api/apps` ∩ frontend registry; VideoRAG and Study Converter show a "coming soon" page. Vite proxies `/api` → 8765. Look decided with the `frontend-design` skill.

- [ ] `npm run lint && npm run typecheck && npm run test` pass; `test_app_switcher_lists_registered_apps`. Commit.

### Task B4: Course Library UI + player

**Files:** `src/apps/courses/{routes.tsx,CourseGrid.tsx,CoursePage.tsx,Player.tsx,LessonList.tsx,useProgress.ts}`.

Course grid with progress → course page: virtualized chapter/lesson list + `<video>` player (keys Space/K, J/L ±10 s, ←/→ ±5 s, Shift+> / Shift+< speed, F fullscreen, N/P next/prev), resume from `position_s`, save every 10 s / on pause / `sendBeacon` on unload, auto-next, resources tab.

- [ ] Vitest: `test_player_keyboard_shortcuts`, `test_progress_saved_on_pause`. Manual: `uv run hub --dev`, open LLMOps course, seek works. Commit.

### Task B5: Serve + jobs

`uv run hub` serves `frontend/dist` + API; `POST /api/jobs/sync` spawns `uv run p1-download sync --headless` as an asyncio subprocess, SSE `/api/jobs/{id}/events` streams its log lines; Jobs page in the shell. Test `test_job_sse_streams_lines` (fake command). Commit.
