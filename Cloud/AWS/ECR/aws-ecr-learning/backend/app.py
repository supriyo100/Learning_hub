"""Optional local server: the site plus a lifecycle preview API. Makes no AWS calls.

uvicorn backend.app:app --reload
"""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend.lifecycle_simulator import evaluate, validate

ROOT = Path(__file__).resolve().parents[1]
app = FastAPI(title="ECR learning site")


class PreviewRequest(BaseModel):
    images: list[dict]
    policy: dict


@app.get("/")
def index() -> FileResponse:
    return FileResponse(ROOT / "index.html")


@app.post("/api/lifecycle/preview")
def preview(body: PreviewRequest) -> dict:
    if errors := validate(body.policy):
        raise HTTPException(422, errors)
    return evaluate(body.images, body.policy)


app.mount("/src", StaticFiles(directory=ROOT / "src"), name="src")
