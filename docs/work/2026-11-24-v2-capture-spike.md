# v2 capture spike (Task A0): findings

**Date:** 2026-11-24 · **Branch:** `feat/ingest-v2` · URLs below are reduced to host + path
(tokens shown as `<tok>`, queries as `?<q>`); no media was downloaded.

## Session

- The saved browser profile had expired: every page, including the old `/web/courses/…`
  link, redirected to `/v2/auth/login` (mobile-number OTP form). The owner logged in again
  in a headed window; login was detected by the URL leaving `/v2/auth/`.
- The v1 logged-in selector `#headerDropDownButton` does not apply to v2. The URL test
  (not on `/v2/auth/…`) worked. No v2 avatar selector was recorded.
- A headed browser on a v2 lesson closed itself (context closed, no crash event) about
  15 s after the DRM player loaded, also with the licence/MPD requests blocked. A headless run
  that only read course pages worked. Not investigated further, because of the owner's
  decision below.
- **Owner decision (same day): stop using Playwright.** Capture, catalog and resources are
  being redesigned without it. A2, A6, A7 and the live A8 run are on hold. Only the offline
  tasks (A1, A3 pure functions, A4, A5) were built.

## Course structure (catalog source)

The v2 SPA loads JSON from the TagMango API: `api-prod-new.tagmango.com/courses/<courseId>`
and `api-prod-new.tagmango.com/v2/courses/<courseId>/modules?<q>` (auth header from the session):

| Request (last segment) | Holds |
|---|---|
| `…/<courseId>` | course: `title`, `isDrmEnabled`, `modules[]` (`_id`, `title`, `chapters: [<chapterId>…]`), `firstChapter`, `status`, `expiry` |
| `…/modules?<q>` | `result.mappedResponse[]`: one item per module (`title`, `__order`, `isLocked`), each with full `chapters[]` objects |
| `…/courses` | every course the user owns (title, `firstChapter`/`secondChapter` with `contentType`) |
| `…/progress` | per-user watch progress |

Chapter (lesson) object keys that matter: `_id`, `title`, `module`, `contentType`
(`video`, `article`, `iframe` seen), `isDrmEnabled`, `DRMTranscodingState`,
`compressedVideoUrlDash`, `compressedVideoUrlHls`, `embeddedLink` (iframe lessons),
`content` (article HTML), `totalDuration` (minutes), `isFreeChapter`.

Lesson URLs keep the form `/v2/courses/<courseId>/learn?chapter=<chapterId>`.

AI Forward Deployed Engineer Bootcamp (`6a8492f1…0b33`), title read from the JSON:
- course `isDrmEnabled: true`
- module "GET Started" (9 items): 3 `article`, 6 `iframe` (embedded links), all `isDrmEnabled: false`
- module "Live Session" (14 items): all `video`, all `isDrmEnabled: true`,
  `DRMTranscodingState: completed`

All three v2 courses (read from captured JSON, offline):

| slug | site title | course DRM | items | video (all `isDrmEnabled`) | article | iframe |
|---|---|---|---|---|---|---|
| `ai-forward-deployed-engineer-bootcamp` | AI Forward Deployed Engineer Bootcamp | true | 23 | 14 | 3 | 6 |
| `production-ai-engineering` | Advanced Route-Production AI Engineering- Research To Production - LLMs, RAG & Agents, GENAIOPS | true | 36 | 32 | 2 | 2 |
| `agentic-3` | Agentic AI & AgentOps Specialization Bootcamp 3.0 with Cloud | true | 48 | 39 | 5 | 4 |

## Stream

- The player requests `…/master.mpd` (DASH, `type="static"`, `isoff-main`) plus
  `…/fetch-pallycon-token` and a PallyCon `…/licensing` call: **PallyCon multi-DRM**.
- MPD layout: one video AdaptationSet (`video_1` 1280x720 avc1 ~3.3 Mbps, `video_2` 640x360)
  and one audio AdaptationSet (`audio_0_0`, mp4a 44.1 kHz). Each Representation has
  `SegmentTemplate initialization="$RepresentationID$/init.mp4"
  media="$RepresentationID$/seg-$Number$.m4s" startNumber="1"` with a `SegmentTimeline`
  (video: `d=540000` at timescale 90000, i.e. 6 s segments). This matches the owner's
  `…/<uuid>/audio_0_0/seg-NNNN.m4s` example.
- **Encryption: yes.** Every AdaptationSet has `ContentProtection`
  `urn:mpeg:dash:mp4protection:2011 value="cenc"` plus Widevine
  (`edef8ba9-…`) and PlayReady (`9a04f079-…`) `pssh`. The init segments of both tracks
  contain `tenc` and `pssh` boxes (video sample entry `encv`).
- The chapter JSON also offers `compressedVideoUrlHls`; it was not requested, so it was not
  checked. For `isDrmEnabled` chapters it is expected to be the same protected content.

## Consequence for the plan

- Per the hard rule (no DRM circumvention), every v2 lesson with `isDrmEnabled: true` (or an
  MPD with `ContentProtection`, or init with `tenc`/`pssh`) is recorded as `skipped` with
  error `"encrypted"`. On current evidence that is **every video lesson (85) of all three v2
  courses**. None of them can be downloaded under the project rules.
- Non-video lessons (`article`, `iframe`) should be kept with their `kind` (article HTML and
  embedded links can be saved as resources).
- `dash.py` (A4) is still built: it parses MPDs, raises `EncryptedStreamError` on
  `ContentProtection`, checks init segments for `tenc`/`pssh`, and downloads clear fMP4
  tracks. The fixture `tests/fixtures/v2/master.mpd` follows the live layout above, with a
  shortened timeline and the DRM markers removed (an encrypted variant is generated in tests).
