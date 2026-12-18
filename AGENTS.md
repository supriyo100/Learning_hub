# AI-Enabled Video RAG

Download course videos → OCR + VLM to text → RAG. Solo project; lean version of the
AI-SDLC backbone in `claude_repo.md` (load its parts only on their trigger).

**Current phase:** P1 ingest (downloader) built; P2/P3 not started. Status: `docs/sdlc/PROJECT.yaml`.

## Layout
- `pipelines/p1-ingest-download/`: `p1-download` CLI (Playwright login → HLS download → mp4)
- `pipelines/p2-video-to-text/`, `pipelines/p3-rag/`: stubs (README describes input contract)
- `shared/python/common/`: `llmops_common` (paths, logging), shared by all phases
- `contracts/schemas/`: the only interface between phases (e.g. `lesson-manifest.schema.json`)
- `data/`: gitignored outputs (`raw/`, `interim/`, `processed/`, `.browser-profile/`)
- `docs/`: `project/` requirements, `superpowers/{specs,plans}/`, `adr/`, `plans/`, `work/`
- `notebooks/`: exploration only; call library/CLI code, never hold pipeline logic

## Commands
- `uv sync` · `uv run pytest` · `uv run ruff check .`
- `uv run p1-download login | list | fetch [--chapter N] [--lesson N] [--force]`

## Hard rules
- `shared/` = template's `platform/` (renamed: a top-level `platform` package shadows stdlib).
- A phase imports only `llmops_common` and reads `contracts/`; never another phase's `src/`.
- Never commit `data/`, media, the saved course HTML, or anything with a signed token/JWT.
- Never log full media URLs (they carry tokens); log the last path segment only.
- No DRM/encryption circumvention: encrypted streams are reported and skipped.
- Plan before code: spec in `docs/superpowers/specs/`, plan in `docs/superpowers/plans/`.
- Tests use synthetic fixtures only; no real course media in the repo.
