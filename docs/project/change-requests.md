# Change requests

Every change to scope or direction is logged here: the owner's input, what changed, and
where the spec records it. Newest at the bottom.

| ID | Date | Request (owner's words, condensed) | Decision | Spec |
|----|------|-------------------------------------|----------|------|
| CR-001 | 2026-11-24 | "Update the code base to use m4s" for three courses: AI Forward Deployed Engineer Bootcamp, Production AI Engineering (v2 + Notion resources), course `69f857e7…` (v2 + Craft resources). | P1 learns fMP4/`.m4s` (DASH or HLS-fMP4) and `/v2/` course pages. Encrypted streams are still skipped. | [2026-11-24 design §6](../superpowers/specs/2026-11-24-study-hub-and-multi-course-ingest-design.md) |
| CR-002 | 2026-11-24 | "A base UI that is a platform where I can add a drop-down to select different applications, data … see the courses locally and run the videos fast … later VideoRAG and a study converter." | Build a Study Hub with an app switcher. First app: Course Library. VideoRAG and Study Converter appear as placeholders. | §1, §5 |
| CR-003 | 2026-11-24 | First picked approach A (FastAPI + plain HTML), then: "Let's use C. React (Vite) front end with a FastAPI back end … connection control, Depends and other optimization, same for React … strong organized base to support heavy load." | Approach C replaces A. Lifespan-owned connections, DI via `Depends`, async SQLite (WAL), lazy-loaded app routes, TanStack Query. | §4, §5 |
| CR-004 | 2026-11-24 | "Also write script and automate downloads; get all resources from Notion and Craft pages." | `config/courses.yaml` + `p1-download sync` + Task Scheduler script. A resource saver crawls same-site sub-pages and attachments; external links are listed, and GitHub repos are cloned only with `--clone-repos`. | §6.1, §6.4 |
| CR-005 | 2026-11-24 | Clarifies "heavy load": "it can take up design to support many features." | The base is designed for extensibility: app contracts on both sides, import isolation, feature flags, a shared lesson index, and all heavy work as jobs. Still single-user and localhost. | §4, §5.4 |
| CR-006 | 2026-11-24 | "Take base template from E:i-sdlc-project-template — it provides AI-SDLC and makes steps deterministic." | Port the harness (gate scripts, secret scan, rules, agents, PR workflow) re-pointed at this repo. Hooks deferred. | §9a, plan B0 |
| CR-007 | 2026-11-24 | "Commit to `https://github.com/supriyo100/Learning_hub.git` and track from it." Also gave the Bootcamp link `…/v2/courses/6a8492f12689140f95e60b33`. | `origin` = Learning_hub; `main` (existing history) and `feat/study-hub` pushed with upstream tracking. Course 1 is a v2 course. | §2 |
| CR-008 | 2026-11-24 | "1st start and automate download, run it in an agent, then start working for UI." | Approval of the design. Track A (ingest + run downloads) runs in a background agent; Track B (harness + hub) in the main session. | §7, plan |
