# Lab 1: Build a Docker image

## Prerequisites

- Docker Desktop or Docker Engine running
- This repository checked out

## Objective

Build the FastAPI image, run it, and look inside its layers. No AWS account needed.

## Commands

```bash
cd examples/fastapi-app
docker build --build-arg APP_VERSION=1.0.0 -t ai-inference-api:v1 .
docker images ai-inference-api
docker history ai-inference-api:v1
docker inspect ai-inference-api:v1 --format '{{json .Config}}'
docker run -d --name api -p 8000:8000 ai-inference-api:v1
docker ps
curl -s localhost:8000/health
docker logs api
cd ../..
```

## Expected output

```text
{"status":"healthy","version":"1.0.0","hostname":"<container id>"}
```

## Explanation

Each `RUN` and `COPY` adds a read-only layer. A container adds one thin writable layer on top, which disappears with `docker rm`.

## Common errors

- `Cannot connect to the Docker daemon`: start Docker Desktop.
- `port is already allocated`: use `-p 8001:8000`.

## Validation

`docker exec api id` reports uid 10001, not root.

## Cleanup

```bash
docker stop api
docker rm api
```
