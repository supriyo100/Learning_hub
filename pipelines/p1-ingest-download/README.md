# P1: Ingest / download course videos

Downloads every video lesson of a TagMango-hosted course (default: *LLMOPS-Industry Ready
Projects* on learn.krishnaikacademy.com) as `.mp4`, and records each one in the manifest that
Phase 2 reads. For the account holder's personal use. Encrypted/DRM streams are refused.

## How it works

1. **login**: opens your installed Chrome with a separate profile (`data/.browser-profile/`).
   You sign in once and the session persists. Your everyday Chrome profile is not touched.
2. **list**: opens the course player page, expands every chapter, reads the lessons into
   `data/raw/<course>/manifest.json` (contract: `contracts/schemas/lesson-manifest.schema.json`).
3. **fetch**: for each video lesson not yet downloaded, it opens the lesson and captures the
   player's signed stream URL (a fresh 6 h token). It then downloads the HLS segments in
   parallel into `<lesson>.part/`, byte-joins them, and remuxes to `.mp4` with ffmpeg
   (`-c copy`, bundled via imageio-ffmpeg). A 401/403 mid-download triggers one re-capture.

## Commands (run from the repo root)

```bash
uv run p1-download login                      # once
uv run p1-download list                       # build/refresh the manifest
uv run p1-download fetch                      # everything not yet downloaded
uv run p1-download fetch --chapter 5 --lesson 1   # one lesson (smoke test)
uv run p1-download fetch --force --chapter 5  # re-download a chapter
uv run p1-download grab "<copied og_NNN.ts or .m3u8 URL>" --title "Day 30 Intro"
```

`--course-url` accepts the course details page or any lesson link.
Interrupt at any time; rerunning the same command resumes (finished segments and finished
lessons are skipped).

Output: `data/raw/llmops-industry-ready-projects/<NN-chapter>/<NN-lesson>.mp4`

## Manual smoke test (real site)

1. `uv run p1-download login` and sign in.
2. `uv run p1-download list`. It should report about 68 lessons across the course's chapters.
3. `uv run p1-download fetch --chapter 5 --lesson 1`. The mp4 should play, and the manifest
   record should show `downloaded` with its duration.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Not logged in` | `uv run p1-download login` |
| `no video stream seen` | Run with the browser visible (default) and check that the lesson plays; raise the timeout in `capture.py` |
| Chrome not found | `uv run playwright install chromium` (the bundled fallback) |
| `encrypted/DRM stream` | Not supported by design |

Tests: `uv run pytest pipelines/p1-ingest-download` (offline, synthetic fixtures only).
