# Design: Repo base structure + Phase 1 course-video downloader

**Date:** 2026-09-27 · **Status:** approved in chat, awaiting written-spec review
**Source requirement:** `Document/project/problem 1.md` (moves to `docs/project/`)
**Template:** `claude_repo.md` + `claude_repo/` (AI-SDLC backbone v3.1), applied in a lean form

## 1. Intent

Build the base of the AI_Enabled_Video_RAG repo: download course videos, turn them into text
documents with OCR + VLM, then build RAG over those documents. The repo is split by
**pipeline phase**. This spec delivers the lean repo skeleton plus **Phase 1**: an automated
downloader for every video lesson in the TagMango-hosted course
"LLMOPS-Industry Ready Projects" (learn.krishnaikacademy.com), for the user's own enrolled
account and personal study/RAG use.

**Success criteria**
- `uv run p1-download login` opens a browser. The user logs in once and the session persists.
- `uv run p1-download list` writes a manifest of all chapters and lessons in the course (~68).
- `uv run p1-download fetch` downloads every video lesson as `.mp4` and updates the manifest.
  Re-running skips completed lessons and resumes partial ones.
- Phase 2 can consume the output using only `contracts/schemas/lesson-manifest.schema.json`.

**Out of scope:** Phases 2 and 3 (they get only a stub README each), the full Tier 0 backbone
(hooks, skills, gate agents, CI), justfile, bypassing DRM/encryption, and downloading
non-video resources.

## 2. Findings that constrain the design

- The saved `Krish Naik Academy - Courses.html` is a JS-rendered SPA snapshot. It contains
  lesson **titles** but a video ID only for the lesson that was open
  (`690f69414bffc0d39ec0ed3d`), so the lesson-to-video mapping must be discovered live.
- Media URLs look like `https://tagmango.com/t/<JWT>/assets/tm-encode/<videoId>/original_res_video/og_NNN.ts`.
  The JWT payload is `{sub: userId, pfx: "/assets/tm-encode/<videoId>/", iat, exp}` with a
  6 h lifetime. That means one token per video, and tokens must be fetched just before they are used.
- The player is Bitmovin and the stream is HLS (`.ts` segments served from S3/CloudFront). Requests
  carry `Origin`/`Referer: https://learn.krishnaikacademy.com`.
- Tools: Python 3.13, uv 0.6, git and node are present. **ffmpeg and just are absent.**
- The existing `pyproject.toml` is broken: typos `dockling` → `docling` and `yt_dp` → `yt-dlp`,
  `authors`/`license` duplicated inside `[project.optional-dependencies]`, and
  `packages.find where="research_and_analyst"` points at a folder that does not exist.

## 3. Repository layout (lean, phase-differentiated)

```
LLMOPs/
├── CLAUDE.md                     # ≤60 lines: purpose, current phase, layout, commands, hard rules
├── pyproject.toml                # fixed; uv workspace root (members: platform/python/*, pipelines/*)
├── .gitignore  .editorconfig
├── claude_repo.md  claude_repo/  # template spec, reference only, unchanged
├── pipelines/
│   ├── p1-ingest-download/       # PHASE 1: built in this spec
│   │   ├── pyproject.toml        # package p1_download, script entry `p1-download`
│   │   ├── README.md
│   │   ├── src/p1_download/
│   │   └── tests/{unit,fixtures}/
│   ├── p2-video-to-text/README.md  # PHASE 2 stub: OCR + VLM → structured docs
│   └── p3-rag/README.md            # PHASE 3 stub: chunk / embed / retrieve
├── platform/python/common/       # shared package `llmops_common`: settings, logging, paths
├── contracts/schemas/lesson-manifest.schema.json   # P1 → P2 handoff
├── notebooks/p1_download_walkthrough.ipynb
├── data/                         # gitignored: raw/, interim/, processed/, .browser-profile/
└── docs/
    ├── sdlc/PROJECT.yaml         # project facts + phase list/status
    ├── plans/  adr/  work/       # per-change plans, ADRs, session logs
    ├── project/                  # moved from Document/project/
    └── superpowers/specs/        # this file
```

**Boundary rules (from §3.1 of the template):** a pipeline imports only `platform/python/*` and
data shapes defined in `contracts/`. Phases never import each other's `src/`, and they exchange
data only through files that conform to a contract schema. `data/` and the browser profile are
never committed. The saved course HTML stays at the root, gitignored, because it contains a
live signed token.

## 4. Phase 1 components (`pipelines/p1-ingest-download/src/p1_download/`)

| Module | Responsibility | Interface (sketch) | Depends on |
|---|---|---|---|
| `browser_session.py` | Persistent Playwright Chromium context at `data/.browser-profile/`. `login()` opens a headed window and waits until the user is logged in (course page shows the content list). Detects when the session has expired. | `open_context(headless) -> BrowserContext`, `ensure_logged_in(ctx)` | playwright |
| `catalog.py` | Loads the course page, expands all chapters, and extracts ordered chapters → lessons (title, index, lesson URL/ID, kind). | `list_lessons(ctx, course_url) -> list[Lesson]` | browser_session |
| `capture.py` | Opens one lesson and intercepts network requests matching `*.m3u8`, falling back to the first `tm-encode/.../*.ts`. Decodes the JWT `exp` (no signature check). | `capture_stream(ctx, lesson) -> StreamRef(url, headers, expires_at, video_id)` | browser_session |
| `hls.py` | Resolves master → highest-bandwidth media playlist. Downloads segments concurrently (default 8 workers) with retry/backoff into `<lesson>.part/NNNNN.ts`, skipping segments already complete (size verified). Raises `EncryptedStreamError` if `#EXT-X-KEY` with a method other than NONE appears. If there is no playlist (only a `.ts` URL is known), it enumerates `og_000.ts…` until a 403/404. | `download_segments(ref, out_dir, workers) -> list[Path]` | httpx, tqdm |
| `merge.py` | Byte-concatenates segments into `.ts`, remuxes with `ffmpeg -c copy` to `.mp4` (ffmpeg binary from `imageio-ffmpeg`), probes the duration, and deletes the parts on success. | `merge(parts, dest_mp4) -> MediaInfo` | imageio-ffmpeg |
| `manifest.py` | Atomically reads and writes `data/raw/<course-slug>/manifest.json`, validated against the contract schema. | `load/save`, `mark(lesson_id, status, **info)` | jsonschema, contracts |
| `models.py` | Dataclasses `Lesson`, `StreamRef`, `MediaInfo`, statuses. | — | — |
| `cli.py` | argparse CLI (stdlib, no extra dep): `login`, `list`, `fetch [--chapter N] [--lesson N] [--workers N] [--force] [--headless/--headed]`. | entry point `p1-download` | all |

**Output path:** `data/raw/llmops-industry-ready-projects/<NN>-<chapter-slug>/<NN>-<lesson-slug>.mp4`

**Manifest contract (`lesson-manifest.schema.json`)**, one record per lesson:
`course, chapter_index, chapter_title, lesson_index, lesson_title, lesson_id, kind, status
(pending|downloaded|failed|skipped), path, bytes, duration_s, video_id, downloaded_at, error`.

## 5. Data flow

1. `login`: headed browser, user signs in, profile persisted.
2. `list`: `catalog.list_lessons` → manifest records created/merged (existing statuses kept).
3. `fetch`: for each selected lesson with `kind == video` and status ≠ downloaded (or with `--force`):
   `capture_stream` (fresh token) → `download_segments` → `merge` → `manifest.mark(downloaded)`.
   Lessons run one at a time. Segments within a lesson download in parallel.

## 6. Error handling

- Per-lesson failure → `status=failed`, `error` recorded, continue with the next lesson. The exit
  code is non-zero if any lesson failed.
- HTTP 401/403 during segment download → re-capture the stream once and resume from the
  existing parts. If it fails again, mark the lesson failed.
- Login page detected / not authenticated → abort the run with "run `p1-download login`".
- `EncryptedStreamError` → mark failed with reason "encrypted/DRM stream: not supported".
- No stream captured within a timeout (default 45 s) → failed, reason "no stream found".
- Network errors → 5 retries with exponential backoff per segment.

## 7. Testing

- Unit (pytest, offline):
  - `hls.py` against a local `http.server` fixture serving a synthetic master + media playlist
    and tiny `.ts` files. Covers resume, retry-on-500, encrypted-playlist rejection, and
    enumeration fallback.
  - `merge.py` on synthetic `.ts` generated by ffmpeg (a 2 s test pattern) at test time.
  - `catalog.py` parsing against a trimmed, token-free HTML fixture derived from the saved page.
  - `capture.py` URL matching and JWT `exp` decoding on synthetic JWTs.
  - `manifest.py` schema validation, merge-preserves-status, atomic write.
- Manual smoke test (documented in the README): `login` → `list` → `fetch --lesson 1 --chapter 5`
  against the real site.
- No real course media or real tokens in the repo. The test fixtures are synthetic.

## 8. Base-structure deliverables

- `git init`. A `.gitignore` covering `data/`, `.venv/`, `__pycache__/`, `*.ts`, `*.mp4`,
  `Krish Naik Academy - Courses*`, `.browser-profile/`, and `graphify-out/` (except `graph.json`).
- A fixed root `pyproject.toml` as the uv workspace root. `docling` and `yt-dlp` are removed from
  the root deps for now (Phase 2 adds docling to its own package). `yt-dlp` is not needed
  because the HLS downloader is our own.
- Root `CLAUDE.md` (≤60 lines), `.editorconfig`, and `docs/sdlc/PROJECT.yaml`
  (name, summary, phases p1/p2/p3 with status, stack: Python 3.11–3.13 + uv, profiles: none).
- `platform/python/common` (`llmops_common`): `paths.py` (repo root, `data/` dirs) and
  `logging.py`. Nothing more until a second pipeline needs it.
- Move `Document/project/*` → `docs/project/`.
- Stub READMEs for p2 and p3 describing their input contract.

## 9. Risks

- TagMango UI/DOM changes break `catalog.py` selectors. Mitigation: keep the selectors in one
  place and cover them with the fixture test.
- The stream may use per-segment AES keys or Widevine on other lessons. The tool detects this and
  refuses; it does not circumvent.
- The platform's terms of service may restrict downloading. This tool is for the account
  holder's personal use only.
