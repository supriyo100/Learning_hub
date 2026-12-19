# ECR interactive learning site: design

**Intent.** A visual-first site that takes its learner from "what is an image" to a production
registry design for Amazon ECR. Source brief: the user's 18-phase ECR prompt (2026-12-19).

**Goals.** 18 modules (each WHAT/WHY/HOW/WHEN/WHERE/TRADE-OFFS/PRODUCTION/INTERVIEW), simulators for
the image lifecycle, tag mutability and lifecycle policies, 15 labs, 14 Mermaid and 3 Excalidraw
diagrams rendered in the page, a FastAPI + Docker example, a tested boto3 module, Terraform.
**Non-goals.** No real AWS calls from the site or tests. No accounts or server-side progress.
**Anti-goals.** Walls of text; invented limits or API parameters.

## Approaches
1. **Static HTML/CSS/JS, no build step (chosen).** Matches the existing S3/Lambda guides, opens by
   double-click. Cost: no components or types.
2. Vite + React + TypeScript. Better structure; needs npm install and a dev server, and is a second
   convention in `Cloud/AWS/`.
3. FastAPI server-rendered. Couples reading the material to running Python.

## Decisions
- Location: `Cloud/AWS/ECR/aws-ecr-learning/`. Classic scripts so `file://` works.
- `.mmd`, `.excalidraw` and `labs/*.md` are the sources; `tools/build.py` bundles them into JS and a
  test fails if the bundle is stale.
- Lifecycle logic lives in `lifecycle-engine.js` and `lifecycle_simulator.py`; a parity test keeps
  them identical. Semantics follow the ECR user guide's "evaluation rules".
- Mermaid loads from a CDN; offline, the page shows diagram source.
- Tests are self-contained (`pytest.ini`), run in an isolated uv environment, and leave the root
  project untouched. boto3 is tested with botocore `Stubber`, which validates parameters.

## Revision, 2026-12-19: Vite + React + TypeScript
The user chose approach 2 after seeing the static version (commit 97c4474). Decisions above about
classic scripts, `file://` and `tools/build.py` are superseded: sources are imported with Vite globs,
Mermaid comes from npm, tests use Vitest, and the site runs through a dev or preview server.
Module prose stays as authored HTML strings in typed modules; the shell and simulators are React.

