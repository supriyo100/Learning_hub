# Amazon ECR learning platform

18 modules with simulators, diagrams, 15 labs and interview practice.

## Open it
Double-click `index.html`. No build, no server, no AWS credentials.
Fonts and Mermaid load from a CDN; offline, diagrams show as source text.

Optional server (adds `POST /api/lifecycle/preview`):

    uv run --no-project --with-requirements backend/requirements.txt uvicorn backend.app:app

## Demo app

    cd examples/fastapi-app
    docker build --build-arg APP_VERSION=1.0.0 -t ai-inference-api:v1 .
    docker run --rm -p 8000:8000 ai-inference-api:v1

## Tests

    uv run --no-project --with-requirements backend/requirements.txt python -m pytest -c pytest.ini tests
    node --test tests/engine.test.js

boto3 calls are stubbed; nothing reaches AWS. Run both from this folder.

## Edit
After changing `diagrams/`, `labs/` or `tools/figures.json`, run `python tools/build.py`.
`python tools/make_excalidraw.py` regenerates the hand-drawn diagrams (overwrites edits).

## Layout

    index.html   src/{components,modules,labs,diagrams,styles,figures}
    backend/     app.py, ecr_manager.py, lifecycle_simulator.py
    examples/    fastapi-app, boto3, terraform, lambda-container, ecs, eks, cicd
    diagrams/    mermaid (14), excalidraw (3)
    labs/        15 labs
    tests/

## Notes
- AWS facts were checked against the ECR and Lambda documentation on 2026-12-19. Check current quotas
  and pricing before relying on them.
- Lab commands use bash (Git Bash on Windows) and are run from this folder unless a lab says otherwise.
- The reference pictures come from third-party blogs and AWS pages, credited under each one.
  They are for private study; remove `src/figures/` before publishing this folder.
- The lifecycle simulator does not model archive-storage rules (`sinceImageTransitioned`) or manifest lists.

## References
- https://docs.aws.amazon.com/AmazonECR/latest/userguide/
- https://docs.aws.amazon.com/AmazonECR/latest/public/
- https://docs.aws.amazon.com/lambda/latest/dg/images-create.html
