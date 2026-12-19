# Amazon ECR learning platform

18 modules with simulators, diagrams, 15 labs and interview practice.

## Run it
Needs Node 22.6 or newer. No AWS credentials.

    npm install
    npm run dev                        # http://localhost:5173
    npm run build && npm run preview   # production build

Built with Vite, React and TypeScript. Opening `index.html` directly no longer works; use one of the
commands above. Mermaid is bundled; only the fonts come from a CDN.

Optional Python server for the built site (adds `POST /api/lifecycle/preview`):

    npm run build
    uv run --no-project --with-requirements backend/requirements.txt uvicorn backend.app:app

## Demo app

    cd examples/fastapi-app
    docker build --build-arg APP_VERSION=1.0.0 -t ai-inference-api:v1 .
    docker run --rm -p 8000:8000 ai-inference-api:v1

## Tests

    npm test                  # engine, simulators, every module
    npm run build             # includes the type check
    uv run --no-project --with-requirements backend/requirements.txt python -m pytest -c pytest.ini tests

boto3 calls are stubbed; nothing reaches AWS. Run these from this folder.

## Edit
`diagrams/`, `labs/` and `tools/figures.json` are imported directly; the dev server picks changes up.
After adding a picture to `../assets` and `figures.json`, run `python tools/copy_figures.py`.
`python tools/make_excalidraw.py` regenerates the hand-drawn diagrams (overwrites edits).

## Layout

    index.html   src/{components,modules,styles,figures,test}
    backend/     app.py, ecr_manager.py, lifecycle_simulator.py
    examples/    fastapi-app, boto3, terraform, lambda-container, ecs, eks, cicd
    diagrams/    mermaid (14), excalidraw (3)
    labs/        15 labs
    tests/       Python tests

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
