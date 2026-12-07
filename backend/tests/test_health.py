from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


class FakeManifest:
    artifact_version = "test-v1"


class FakeCatalog:
    talks = (object(),)


class FakeArtifacts:
    manifest = FakeManifest()


class FakeResources:
    catalog = FakeCatalog()
    artifacts = FakeArtifacts()


def test_health_live_and_ready_when_resources_load():
    def load_resources(_settings, mark_check):
        for check in ("catalog", "manifest", "vectorizer", "tfidf_matrix", "similarity_matrix"):
            mark_check(check)
        return FakeResources()

    app = create_app(resource_loader=load_resources)
    with TestClient(app) as client:
        live = client.get("/health/live")
        ready = client.get("/health/ready")

    assert live.status_code == 200
    assert live.json() == {"status": "alive"}
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"
    assert ready.json()["artifact_version"] == "test-v1"
    assert ready.json()["catalog_rows"] == 1


def test_health_ready_returns_503_after_startup_validation_failure():
    def fail_to_load(_settings, mark_check):
        mark_check("catalog")
        raise ValueError("test validation error")

    with TestClient(create_app(resource_loader=fail_to_load)) as client:
        live = client.get("/health/live")
        ready = client.get("/health/ready")

    assert live.status_code == 200
    assert ready.status_code == 503
    assert ready.json()["status"] == "not_ready"
    assert ready.json()["checks"]["catalog"] == "ok"
    assert ready.json()["checks"]["manifest"] == "failed"


def test_cors_allows_only_configured_frontend_origins():
    app_settings = Settings(cors_origins=["https://tedwise.example"])
    app = create_app(
        app_settings=app_settings,
        resource_loader=lambda *_args: FakeResources(),
    )

    with TestClient(app) as client:
        allowed = client.options(
            "/api/v1/talks",
            headers={
                "Origin": "https://tedwise.example",
                "Access-Control-Request-Method": "GET",
            },
        )
        denied = client.options(
            "/api/v1/talks",
            headers={
                "Origin": "https://unapproved.example",
                "Access-Control-Request-Method": "GET",
            },
        )

    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == "https://tedwise.example"
    assert "access-control-allow-origin" not in denied.headers
