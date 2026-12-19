FROM python:3.13-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION

# Dependencies first: this layer is reused until requirements.txt changes.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && useradd --system --uid 10001 --no-create-home app

COPY main.py .

USER 10001

EXPOSE 8000

ENTRYPOINT ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port \"$PORT\""]
