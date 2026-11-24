# Design: Study Hub platform (React + FastAPI) and multi-course ingest (m4s, v2 pages, resources)

**Date:** 2026-11-24 · **Status:** approved by owner 2026-11-24 ("1st start and automate download … then start working for ui") · Plan: `docs/superpowers/plans/2026-11-24-study-hub-and-multi-course-ingest.md`
**Change requests:** CR-001 to CR-004 in `docs/project/change-requests.md`
**Builds on:** `2026-09-27-repo-base-and-p1-downloader-design.md` (P1 downloader, manifest contract)

## 1. Intent

The owner studies several paid courses. They want one local place to **browse every
downloaded course and play its lessons quickly**, with the course's notes and resources next
to the video. The same place should later host other tools: **VideoRAG** (P3) and a
**study converter** that turns a lesson into a layout that is easy to study.

So the deliverable is a **platform** with an app switcher, not just a video page. Its first
app is the **Course Library**. Behind it, the downloader has to cover three new courses
(new `/v2/` player, `.m4s` streams), run unattended, and save each course's Notion or Craft
resource pages.

**Success criteria**
- `uv run hub` starts one local server. The browser shows the platform, and the app
  dropdown lists *Courses* (plus disabled placeholders for *VideoRAG* and *Study Converter*).
- The Course Library lists every course in `data/raw/*/manifest.json`. A lesson starts in
  under 1 s, and seeking anywhere in a 2 h video is instant. Speed control and keyboard
  shortcuts work, and watch position is remembered.
- Each course's saved resources (pages, images, PDFs, links) open inside the hub, offline.
- `uv run p1-download sync` processes every course in `config/courses.yaml`: it lists the
  lessons, downloads new videos (HLS `.ts` or fMP4 `.m4s`) and refreshes the resources. It
  resumes after an interruption, and a scheduled task can run it.
- Adding a new hub app means a backend module plus a frontend route folder and **one registry
  line on each side**. Nothing in the shell changes.

## 2. Inputs (as given by the owner)

| # | Course | Course link | Resource page |
|---|--------|-------------|---------------|
| 0 | LLMOPS-Industry Ready Projects (already downloaded: 59 mp4s) | `learn.krishnaikacademy.com/web/courses/details/683161a6c18881e4c512a80b` | none |
| 1 | AI Forward Deployed Engineer Bootcamp | `learn.krishnaikacademy.com/v2/courses/6a8492f12689140f95e60b33` (segments look like `tagmango.com/assets/<uuid>/audio_0_0/seg-NNNN.m4s`) | none given |
| 2 | Advanced Route: Production AI Engineering (LLMs, RAG & Agents, GenAIOps) | `learn.krishnaikacademy.com/v2/courses/6a16f8935e281281cd6b1128` (lesson form `…/learn?chapter=<id>`) | Notion: `krishnaikacademy.notion.site/Production-AI-Engineering-3a8eba9593d080d7b876e8ced7d541f1` |
| 3 | Course `69f857e79c6204c4362455cb` (name to be read from the site) | `learn.krishnaikacademy.com/v2/courses/69f857e79c6204c4362455cb/learn?chapter=…` | Craft: `bugs-sleep-6uj.craft.me/agentic3` ("Agentic 3.0") |

The owner's wording on the platform: *"a base UI that is a platform where I can add a
drop-down to select different applications, data … for the current case I want to see the
courses locally and run the videos fast … in future a VideoRAG and a converter that
organizes video lessons (visually best for study)."* On the stack: *"React (Vite) front end
with a FastAPI back end … manage FastAPI with connection control, Depends and other
optimizations, same for React … a strong organized base to support heavy load."*

## 3. Findings that constrain the design

- **Existing data:** `data/raw/llmops-industry-ready-projects/` holds a valid manifest and
  59 mp4s, so the hub can be built and tested on real local content right away.
- **Downloader today:** it handles only `.m3u8` and TagMango `tm-encode/…/og_NNN.ts`
  ([capture.py:92](../../../pipelines/p1-ingest-download/src/p1_download/capture.py)). It
  byte-joins MPEG-TS segments ([merge.py](../../../pipelines/p1-ingest-download/src/p1_download/merge.py)).
  The catalog parser reads the old `/web/courses/` Ant-menu sidebar only.
- **`.m4s` means fMP4.** The example URL has a separate `audio_0_0/` track. That suggests DASH
  (an `.mpd` manifest) or HLS with fMP4 (`#EXT-X-MAP` init segments). Each track needs its own
  **init segment + media segments** joined in order, then ffmpeg **muxes audio and video**.
  Byte-joining across tracks is invalid. **Not yet verified on the live site** (it needs the
  owner's login), so the plan starts with a capture spike (§7.1).
- **Encryption:** DASH is often CENC-encrypted. The rule stands: `ContentProtection`,
  `EXT-X-KEY` (non-NONE) or a `tenc`/`pssh` box means *report and skip*. No circumvention.
- **Resource pages are public.** Neither needs a login. Both are JS-rendered.
  - Notion: about 16 dated sub-pages (Transformers 101, Token101, DSPY, KV Cache, …) with images.
  - Craft: about 18 sub-pages (`/agentic3/b/<UUID>/<slug>`), PDF attachments on
    `secure-res.craft.do/v2/<signed>/<name>.pdf` (the URLs carry a token, so log the filename
    only), and many external links (GitHub, Colab, Netlify slide sites, ChatGPT).
- **Tooling:** Node 22.14 and npm 11 are installed (pnpm is not). Python 3.13 and uv 0.6.
- **`.gitignore` has `*.ts`**, which would hide every TypeScript file. It must be narrowed
  (e.g. `data/**` already covers media; add `/*.ts` only where needed) before any frontend
  code is committed.

## 4. Approaches considered (for the platform)

| | Approach | Trade-off | Outcome |
|---|---|---|---|
| A | FastAPI + hand-written HTML/JS | Lightest. All-Python. Gets messy as apps grow. | Picked first, then replaced by CR-003 |
| B | Streamlit / Gradio | Fastest start. Poor video seeking, reruns the whole script, generic look. | Rejected |
| **C** | **React (Vite) + FastAPI** | Adds Node and a build step. Best structure for many apps, rich study UIs and heavy use. | **Chosen by owner (CR-003)** |

**What "heavy load" means here (owner, CR-005):** *"it can take up design to support many
features."* The base must carry **many apps and features over time** without the shell or
core changing, and without one feature's weight slowing the others. It does **not** mean
multi-user internet traffic: this stays a single-user localhost tool with no auth, Redis or
containers in this phase. Large libraries and long downloads during playback still need to
work smoothly, but extensibility is the main goal. The extension model is in §5.4.

## 5. Study Hub design

### 5.1 Layout

```
apps/hub/
├── backend/                         # uv workspace member, package `hub`, script `hub`
│   ├── pyproject.toml
│   ├── src/hub/
│   │   ├── main.py                  # create_app(): middleware, routers, static SPA mount
│   │   ├── core/
│   │   │   ├── config.py            # Settings (pydantic-settings, env prefix HUB_)
│   │   │   ├── lifespan.py          # owns engine, http client, job runner; clean shutdown
│   │   │   ├── db.py                # async SQLAlchemy engine + session factory (SQLite WAL)
│   │   │   ├── deps.py              # Annotated Depends aliases: SettingsDep, SessionDep, …
│   │   │   ├── errors.py            # problem+json error handlers
│   │   │   ├── registry.py          # AppSpec + list of enabled hub apps
│   │   │   └── logging.py           # structured logs, request id, token-safe URL redaction
│   │   ├── apps/
│   │   │   ├── courses/             # router · service · repository · schemas · models · indexer
│   │   │   └── jobs/                # download/sync job runner + SSE status
│   │   └── media/streaming.py       # safe path resolution, Range responses
│   └── tests/
└── frontend/                        # Vite + React + TypeScript (npm)
    ├── package.json  vite.config.ts  tsconfig.json
    └── src/
        ├── app/                     # shell: AppSwitcher, layout, router, providers, error boundary
        ├── apps/                    # one folder per hub app, lazy-loaded
        │   ├── courses/             # pages, components, hooks, api.ts
        │   ├── videorag/            # placeholder "coming soon"
        │   └── study-converter/     # placeholder
        ├── shared/                  # api client, generated types, ui primitives, hooks
        └── styles/                  # design tokens (CSS variables), global styles
```

The hub is not a pipeline phase. It follows the same rule anyway: it imports only
`llmops_common`, reads `contracts/` and `data/`, and starts P1 through its **CLI**
(subprocess), never through an import.

### 5.2 Backend (FastAPI)

- **Lifespan-owned resources.** One `AsyncEngine` (SQLAlchemy 2 + aiosqlite, `journal_mode=WAL`,
  `synchronous=NORMAL`, `busy_timeout`), one shared `httpx.AsyncClient` (bounded pool, timeouts),
  and the job runner. All are created at startup and disposed or cancelled at shutdown. Nothing
  opens connections at import time.
- **Dependency injection** via `Annotated[..., Depends()]` aliases in `core/deps.py`:
  - `SettingsDep` (cached)
  - `SessionDep`: one session per request through `yield`; commits on success, rolls back on error
  - service dependencies such as `CourseServiceDep` and `JobRunnerDep`
  Routers stay thin: router → service → repository. Tests override the dependencies.
- **Data store:** `data/hub/hub.db` (gitignored).
  - Tables: `courses`, `chapters`, `lessons` (an index built from the manifests),
    `watch_progress` (lesson_id, position_s, duration_s, completed, updated_at),
    `resource_pages`, `jobs`.
  - Manifests stay the source of truth. The **indexer** re-reads a manifest only when its mtime
    changes, at startup and when called through `POST /api/courses/reindex`, and upserts in one
    transaction.
  - Migrations: Alembic.
- **Video streaming:** `GET /api/media/{course}/{lesson_id}` resolves the path from the index
  (never from the request). It checks that the path stays under `data_dir`, then returns a
  `Range`-aware `FileResponse` with an `ETag` and `Cache-Control: private, max-age=…`. This
  gives instant seeking without loading files into memory.
- **Resources:** saved pages and assets are served read-only under
  `/api/resources/{course}/…` with the same path guard.
- **Jobs:** `POST /api/jobs/sync` (optionally per course) runs
  `uv run p1-download sync [--course X]` as an asyncio subprocess.
  - Concurrency: one sync per course at a time and a global cap (default 1).
  - Progress: stdout lines go into a ring buffer, and `GET /api/jobs/{id}/events` streams them
    over SSE. A job can be cancelled.
  - Job rows persist, so the history survives restarts.
- **Responses and middleware:**
  - ORJSON default responses.
  - GZip for JSON only, not media.
  - A request-id middleware.
  - Every list endpoint is paginated with a hard limit.
  - CORS is allowed only for the Vite dev origin.
  - The server binds to `127.0.0.1` only.
- **API surface (v1):**
  - `GET /api/apps` (registry)
  - `GET /api/courses`
  - `GET /api/courses/{slug}` (chapters + lessons + progress)
  - `PUT /api/progress/{lesson_id}`
  - `GET /api/courses/{slug}/resources`
  - `GET /api/media/…`
  - jobs endpoints
  - `GET /api/health`
  - OpenAPI at `/api/docs`
- **Run modes:** `uv run hub` serves the API and the built SPA (`frontend/dist`, hashed assets
  with `immutable` caching, SPA fallback to `index.html`). `uv run hub --dev` runs the API with
  reload; Vite runs separately on :5173 and proxies `/api`.

### 5.3 Frontend (React + Vite + TypeScript)

- **Shell and app switcher:** a top-bar dropdown driven by `GET /api/apps`, merged with a
  frontend registry (`src/apps/registry.ts`: id, label, icon, lazy route). Each app is a
  `React.lazy` route chunk, so code is split per app and only the open app's code loads. Each
  app has its own error boundary, so one broken app doesn't take down the shell.
- **Server state:** TanStack Query.
  - Caching, request dedupe and stale-while-revalidate.
  - `staleTime` tuned per resource.
  - Lesson lists are prefetched on hover.
  - Progress writes are optimistic.
- **Client state:** a small Zustand store for UI and player preferences (speed, volume,
  sidebar), persisted to `localStorage`.
- **Typed API:** TypeScript types are generated from FastAPI's OpenAPI with `openapi-typescript`
  (an npm script). The client is a thin `fetch` wrapper with `AbortController`, so the
  backend schemas are the single contract.
- **Performance:**
  - Long lesson lists are virtualized (TanStack Virtual).
  - Search input is debounced.
  - `React.memo` is used only where profiling shows a need.
  - Images and resource pages load lazily.
  - Bundle budget: initial JS ≤ 200 KB gzipped (checked with `vite build` output).
- **Course Library UX:**
  - Course picker, chapter/lesson tree with watched ticks and durations, search.
  - A native `<video>` player:
    - speed 0.75–3×
    - keys: Space/K play·pause, J/L ±10 s, ←/→ ±5 s, Shift+>/< speed, F fullscreen,
      N/P next·previous lesson
    - autoplay next lesson
  - Resume position:
    - saved every 10 s (debounced) and on pause
    - saved through `navigator.sendBeacon` when the page unloads
  - A "Continue where I left off" card.
  - A Resources tab that renders the saved pages and lists PDFs and external links.
- **Look:** done with the `frontend-design` skill during implementation. It's a calm,
  readable study UI with dark and light themes and tokens in CSS variables. No component
  library is needed for v1. *(Owner may want to see mockups first; see §9.)*
- **Quality:** ESLint (typescript-eslint, react-hooks), `tsc --noEmit`, Vitest + Testing
  Library, and one Playwright smoke test (shell loads, a lesson plays from synthetic data).

### 5.4 Extension model: built for many features

This is the core of the "strong organized base". Every feature, including the Course Library
itself, uses the same extension points, so the first app proves the model.

- **Backend app contract** (`core/registry.py`). Each app exports one `AppSpec`:
  - `id`, `name`, `icon`, `order`, `enabled`
  - `router` (mounted at `/api/apps/<id>/…`)
  - optional `on_startup` / `on_shutdown` hooks run by the lifespan
  - optional `models` (registered with Alembic)
  - optional `jobs` (named job types the runner can start)
  - optional `nav` (sub-pages it contributes)

  Apps import only from `hub.core` and `hub.shared`, never from each other. When apps need to
  share data, they do it through `hub.shared` services: course index, media resolver, job
  runner, settings. A lint/test check enforces the import rule.
- **Frontend app contract** (`src/apps/registry.ts`). Each app exports one `HubApp`:
  - `id`, `label`, `icon`
  - `routes`, lazy-loaded
  - optional `sidebar`, `commands` (for a command palette), `settingsPanel`

  Apps import only from `src/shared/`, enforced by an ESLint `no-restricted-imports` rule.
  Shared UI primitives, the API client, the query client and theme tokens live in `shared/`,
  so every app looks and behaves the same.
- **Feature flags:** `HUB_APPS_ENABLED` in settings, plus `enabled` in each `AppSpec`.
  `/api/apps` reports what is on, and the shell hides what is off. Unfinished apps can ship
  disabled.
- **Shared data across apps:** the course and lesson index is a platform service, not
  private to the Course Library. VideoRAG and the Study Converter will read lessons, media
  and resources through it. Their outputs (transcripts, study docs) attach to a `lesson_id`.
- **Heavy work goes through jobs, always.** Anything slow (downloads, VideoRAG indexing,
  conversion) is a named job type: queued, cancellable, with progress over SSE and history in
  the database. The UI stays responsive however many features are added.
  - The runner sits behind an interface. The in-process default can later be swapped for
    arq/RQ + Redis and more workers without touching apps.
- **Isolation of failure and weight:**
  - Per-app error boundaries and lazy chunks in the UI.
  - Per-app routers and optional startup hooks on the server.
  - A broken or disabled app cannot block startup: its hook errors are logged and the app is
    marked unavailable.
- **Adding an app:** create `hub/apps/<id>/` and `src/apps/<id>/` from a template folder
  (`apps/hub/templates/app/`, used by `npm run new-app <id>` and its Python counterpart), then
  add one registry line on each side. The plan includes a test that builds a dummy app this
  way.

## 6. Downloader upgrade (P1)

### 6.1 Course registry and automation
- `config/courses.yaml` (committed; links only, no tokens):
  `slug, title, url, platform (tagmango-v1 | tagmango-v2), resources: [{kind: notion|craft, url}]`.
- `uv run p1-download sync [--course SLUG] [--headless] [--skip-videos] [--skip-resources]`.
  For each course it lists the lessons, fetches the pending videos and refreshes the resources.
  It is resumable and continues past per-lesson failures, as the current `fetch` does.
- `scripts/sync-courses.ps1` plus a README section on registering it in Windows Task
  Scheduler (for example nightly). The hub's Jobs endpoint calls the same command.

### 6.2 v2 course pages
- `catalog.py` becomes per-platform: the existing `/web/` parser plus a new **v2** reader.
  The v2 reader prefers to **intercept the course-structure JSON** the v2 SPA fetches. If
  there isn't one, it falls back to parsing the DOM. Lesson URLs keep the
  `…/learn?chapter=<id>` form. The login check gets a v2 selector if it differs.

### 6.3 fMP4 / `.m4s` streams
- `capture.py` also recognises `.mpd`, fMP4 `.m3u8` and `.m4s` requests on
  `tagmango.com/assets/…`. `StreamRef.kind` gains `"mpd"`, and `"m4s"` with probing.
- New `dash.py`:
  - Parses the MPD (`SegmentTemplate` with `$Number$`/`$Time$`, `SegmentTimeline`, `BaseURL`).
  - Picks the highest-bandwidth video representation and the best audio representation.
  - Returns per-track `{init_url, segment_urls}`.
- The HLS path learns `#EXT-X-MAP` (fMP4 init) and separate audio renditions (`#EXT-X-MEDIA`).
- The download writes each track to `<lesson>.part/<track>/init.mp4 + NNNNN.m4s`, reusing the
  same parallel, resumable fetcher.
- Merge: for each track, byte-join init + segments (valid for fMP4), then run
  `ffmpeg -i video.mp4 -i audio.mp4 -c copy -map 0:v -map 1:a -movflags +faststart out.mp4`.
  The `.ts` path is unchanged.
- Encryption detection (§3) runs before any segment download.

### 6.4 Resource saver (`p1_download/resources/`)
- Uses Playwright with the existing browser setup (headless is fine; the pages are public).
- Starts from each root URL and crawls **same-site sub-pages only**: Notion sub-page links on
  the same `*.notion.site`, Craft `/agentic3/b/…`. Depth limit 3, deduplicated by page id.
- Each page is saved as:
  - `pages/<NN-slug>/index.html`, a sanitized snapshot with images rewritten to local files
  - `page.md`, Markdown made with markdownify
  - `assets/`: images, plus downloaded attachments (pdf, ipynb, excalidraw, zip)
- External links are collected into `links.json` (url, text, source page) and are not
  crawled. With `--clone-repos`, GitHub links get a shallow `git clone` into
  `resources/repos/`.
- Output goes to `data/raw/<course-slug>/resources/` with `index.json`. The format is
  described by a new contract, `contracts/schemas/resource-index.schema.json`.
- Re-running is incremental: unchanged assets (same size and ETag) are skipped.

## 7. Delivery order

1. **Spike (throwaway, owner logged in):** open one lesson each of course 2 and course 3 in
   the persistent profile and record:
   - the stream request types (MPD vs HLS, init segments, encryption markers)
   - the course-structure request
   - the v2 login selector
   The record goes in `docs/work/`, with URLs reduced to their last path segment.
2. **Hub backend base + Course Library API** against the existing LLMOps data.
3. **Hub frontend shell + Course Library UI.**
4. **P1 v2 catalog + fMP4/DASH download.**
5. **Resource saver + resources in the hub.**
6. **`courses.yaml`, `sync`, scheduler script, Jobs in the hub.**

Each step is tested and usable on its own.

**Owner's ordering (CR-008):** the downloads go first and run in a background agent
(spike → steps 4, 6, 5 → run the sync), while the main session adopts the AI-SDLC harness
(CR-006) and builds the hub (steps 2–3).

## 8. Constraints and rules carried over

- No DRM/encryption circumvention. Encrypted streams are reported and skipped.
- Never log or commit full media URLs or signed attachment URLs; log the last path segment.
- `data/` (videos, manifests, `hub.db`, saved resources, browser profile) is never committed.
- Tests use synthetic fixtures only (fake MPD/m3u8, tiny generated fMP4 via ffmpeg, fake
  manifests and resource pages).
- `node_modules/` and `apps/hub/frontend/dist/` are gitignored. The `*.ts` ignore rule is narrowed.

## 9. Open items

| Item | Owner of decision | Effect |
|---|---|---|
| Look of the hub: mockups before building, or the builder's call | Owner | Can be shown as browser mockups before step 3 |

## 9a. AI-SDLC base (CR-006)

The repo adopts the harness from the owner's `ai-sdlc-project-template`: one script per gate
in `scripts/ai-sdlc/` (same exit codes locally and in CI), `tools/ai_sdlc/secret_scan.py`,
path-scoped `.claude/rules/`, role agents, and a PR-validation workflow. Gates are re-pointed
from the template's `dummy-project/` to the uv workspace and `apps/hub/frontend`. The
template's Claude Code hooks are not ported in this round.

## 10. Left to the builder (decided as reasonable defaults)

- Ports: API 8765, Vite 5173.
- Package manager: npm (already installed).
- React 19, Vite 6, TypeScript strict.
- Python deps: fastapi, uvicorn[standard], sqlalchemy[asyncio], aiosqlite, alembic,
  pydantic-settings, orjson, sse-starlette, markdownify, pyyaml.
- Exact table columns, pagination sizes, cache max-age values and bundle-splitting details.
