from fastapi.testclient import TestClient


def test_example_app_endpoints(monkeypatch):
    monkeypatch.setenv("APP_VERSION", "9.9.9")
    import main

    client = TestClient(main.app)
    assert client.get("/health").json()["status"] == "healthy"
    assert client.get("/").json()["hostname"]
    assert client.get("/version").json()["version"] == "9.9.9"
    metrics = client.get("/metrics")
    assert metrics.headers["content-type"].startswith("text/plain")
    assert "app_requests_total" in metrics.text


def test_backend_serves_site_and_previews_policy(tmp_path):
    from backend.app import create_app

    assert TestClient(create_app(tmp_path / "missing")).get("/").status_code == 404
    (tmp_path / "index.html").write_text("<title>built</title>", "utf-8")
    client = TestClient(create_app(tmp_path))
    assert "<title>" in client.get("/").text
    assert client.get("/backend/app.py").status_code == 404
    body = {
        "images": [{"id": "a", "tags": [], "pushed": 30}],
        "policy": {
            "rules": [
                {
                    "rulePriority": 1,
                    "action": {"type": "expire"},
                    "selection": {
                        "tagStatus": "untagged",
                        "countType": "sinceImagePushed",
                        "countUnit": "days",
                        "countNumber": 14,
                    },
                }
            ]
        },
    }
    assert client.post("/api/lifecycle/preview", json=body).json()["a"]["outcome"] == "expired"
    body["policy"]["rules"][0]["selection"]["countNumber"] = 0
    assert client.post("/api/lifecycle/preview", json=body).status_code == 422
