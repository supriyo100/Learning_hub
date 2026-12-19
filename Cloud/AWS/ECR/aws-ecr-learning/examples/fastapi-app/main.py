"""Small service used by the Docker, push and deploy labs."""

import os
import socket
import time

from fastapi import FastAPI, Request
from fastapi.responses import PlainTextResponse

app = FastAPI(title="ai-inference-api")
STARTED = time.time()
requests_total = 0


@app.middleware("http")
async def count_requests(request: Request, call_next):
    global requests_total
    requests_total += 1
    return await call_next(request)


def version() -> str:
    return os.environ.get("APP_VERSION", "dev")


@app.get("/")
def root() -> dict:
    return {"service": "ai-inference-api", "version": version(), "hostname": socket.gethostname()}


@app.get("/health")
def health() -> dict:
    return {"status": "healthy", "version": version(), "hostname": socket.gethostname()}


@app.get("/version")
def get_version() -> dict:
    return {"version": version()}


@app.get("/metrics", response_class=PlainTextResponse)
def metrics() -> str:
    return (
        "# TYPE app_requests_total counter\n"
        f"app_requests_total {requests_total}\n"
        "# TYPE app_uptime_seconds gauge\n"
        f"app_uptime_seconds {time.time() - STARTED:.0f}\n"
    )
