"""Optional local server: the built site plus a lifecycle preview API. Makes no AWS calls.

npm run build && uvicorn backend.app:app
"""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend.lifecycle_simulator import evaluate, validate

DIST = Path(__file__).resolve().parents[1] / "dist"


class PreviewRequest(BaseModel):
    images: list[dict]
    policy: dict


def preview(body: PreviewRequest) -> dict:
    if errors := validate(body.policy):
        raise HTTPException(422, errors)
    return evaluate(body.images, body.policy)


def create_app(dist: Path = DIST) -> FastAPI:
    app = FastAPI(title="ECR learning site")
    app.post("/api/lifecycle/preview")(preview)
    if (dist / "index.html").is_file():  # only the build output is ever served
        app.mount("/", StaticFiles(directory=dist, html=True), name="site")
    return app


app = create_app()
