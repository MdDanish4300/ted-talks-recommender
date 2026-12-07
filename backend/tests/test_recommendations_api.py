from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient
from scipy.sparse import csr_matrix
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings
from app.main import create_app
from app.runtime import RuntimeResources
from app.services.recommendations import RecommendationService


TALK_IDS = ("alpha", "beta", "gamma")


class ApiTestVectorizer:
    def transform(self, documents):
        rows = []
        for document in documents:
            row = np.zeros(3, dtype=np.float64)
            terms = set(document.split())
            if "ai" in terms:
                row[0] = 1.0
            if "education" in terms:
                row[1] = 1.0
            if "science" in terms:
                row[2] = 1.0
            rows.append(row)
        return csr_matrix(rows)


@pytest.fixture
def recommendation_client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")

    with engine.begin() as conn:
        conn.exec_driver_sql(
            "CREATE TABLE talks (id TEXT PRIMARY KEY, source_order INTEGER NOT NULL UNIQUE, "
            "ted_url TEXT NOT NULL UNIQUE, title TEXT NOT NULL, speaker TEXT NOT NULL, "
            "description TEXT NOT NULL, duration_minutes DOUBLE PRECISION NOT NULL, film_date DATETIME NOT NULL)"
        )
        conn.exec_driver_sql(
            "CREATE TABLE topics (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE)"
        )
        conn.exec_driver_sql(
            "CREATE TABLE talk_topics (talk_id TEXT NOT NULL REFERENCES talks(id) ON DELETE CASCADE, "
            "topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE RESTRICT, PRIMARY KEY (talk_id, topic_id))"
        )
        conn.exec_driver_sql(
            "INSERT INTO talks VALUES "
            "('alpha', 0, 'https://www.ted.com/talks/alpha', 'Alpha education', 'Ada Speaker', 'Learning ideas', 10.0, '2016-01-01 00:00:00'), "
            "('beta', 1, 'https://www.ted.com/talks/beta', 'Beta AI', 'Ben Speaker', 'AI in education', 12.0, '2017-01-01 00:00:00'), "
            "('gamma', 2, 'https://www.ted.com/talks/gamma', 'Gamma science', 'Gia Speaker', 'Science ideas', 15.0, '2018-01-01 00:00:00')"
        )
        conn.exec_driver_sql(
            "INSERT INTO topics (id, name, name_key) VALUES "
            "(1, 'Education', 'education'), (2, 'AI', 'ai'), (3, 'Science', 'science')"
        )
        conn.exec_driver_sql(
            "INSERT INTO talk_topics VALUES ('alpha', 1), ('beta', 1), ('beta', 2), ('gamma', 3)"
        )

    resources = RuntimeResources(
        catalog=SimpleNamespace(ordered_talk_ids=TALK_IDS, talks=(object(), object(), object())),
        artifacts=SimpleNamespace(
            manifest=SimpleNamespace(
                talk_ids=list(TALK_IDS),
                feature_count=3,
                strategy="tfidf",
                artifact_version="api-test-v1",
            ),
            similarity_matrix=np.array(
                [
                    [1.0, 0.9, 0.8],
                    [0.9, 1.0, 0.2],
                    [0.8, 0.2, 1.0],
                ],
                dtype=np.float64,
            ),
            tfidf_matrix=csr_matrix(
                [
                    [0.0, 1.0, 0.0],
                    [1.0, 1.0, 0.0],
                    [0.0, 0.0, 1.0],
                ]
            ),
            vectorizer=ApiTestVectorizer(),
        ),
    )
    session_factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    app = create_app(
        app_settings=Settings(database_url=None),
        resource_loader=lambda _settings, _mark: resources,
        session_factory_override=session_factory,
    )
    with TestClient(app) as client:
        yield client, engine
    engine.dispose()


def test_similar_talk_endpoint_preserves_rank_excludes_source_and_returns_schema(recommendation_client):
    client, _engine = recommendation_client
    response = client.get("/api/v1/talks/alpha/recommendations", params={"limit": 2})

    assert response.status_code == 200
    payload = response.json()
    assert payload["strategy"] == "tfidf"
    assert payload["total"] == 2
    assert [item["talk"]["id"] for item in payload["items"]] == ["beta", "gamma"]
    assert "alpha" not in [item["talk"]["id"] for item in payload["items"]]
    assert [item["score"] for item in payload["items"]] == [0.9, 0.8]
    first = payload["items"][0]
    assert first["talk"]["title"] == "Beta AI"
    assert first["talk"]["tedUrl"] == "https://www.ted.com/talks/beta"
    assert first["matchedTopics"] == ["Education"]
    assert "TF-IDF cosine similarity" in first["reason"]
    assert "source_order" not in first["talk"]


def test_unknown_talk_id_returns_404(recommendation_client):
    client, _engine = recommendation_client
    assert client.get("/api/v1/talks/missing/recommendations").status_code == 404


@pytest.mark.parametrize("limit", [0, 51])
def test_invalid_similar_talk_limit_returns_422(recommendation_client, limit):
    client, _engine = recommendation_client
    assert client.get("/api/v1/talks/alpha/recommendations", params={"limit": limit}).status_code == 422


def test_interest_endpoint_uses_tfidf_and_returns_ranked_catalog_talks(recommendation_client):
    client, _engine = recommendation_client
    response = client.post(
        "/api/v1/recommendations/interests",
        json={"interests": ["Education", "Artificial Intelligence"], "limit": 2},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["strategy"] == "tfidf"
    assert payload["total"] == 2
    assert [item["talk"]["id"] for item in payload["items"]] == ["beta", "alpha"]
    assert payload["items"][0]["score"] > payload["items"][1]["score"]
    assert payload["items"][0]["matchedTopics"] == ["AI", "Education"]
    assert "TF-IDF content similarity" in payload["items"][0]["reason"]


def test_empty_interests_returns_empty_success_response(recommendation_client):
    client, _engine = recommendation_client
    response = client.post("/api/v1/recommendations/interests", json={"interests": []})

    assert response.status_code == 200
    assert response.json() == {"strategy": "tfidf", "items": [], "total": 0}


def test_unsupported_interest_returns_422(recommendation_client):
    client, _engine = recommendation_client
    response = client.post("/api/v1/recommendations/interests", json={"interests": ["Astrology"]})

    assert response.status_code == 422


def test_invalid_interest_limit_and_request_shape_return_422(recommendation_client):
    client, _engine = recommendation_client
    too_large = client.post(
        "/api/v1/recommendations/interests",
        json={"interests": ["Education"], "limit": 51},
    )
    blank = client.post("/api/v1/recommendations/interests", json={"interests": [" "]})
    too_many = client.post(
        "/api/v1/recommendations/interests",
        json={"interests": ["Education"] * 21},
    )

    assert too_large.status_code == 422
    assert blank.status_code == 422
    assert too_many.status_code == 422


def test_zero_vector_returns_empty_recommendation_result(recommendation_client):
    client, _engine = recommendation_client
    response = client.post(
        "/api/v1/recommendations/interests",
        json={"interests": ["Innovation"]},
    )

    assert response.status_code == 200
    assert response.json()["items"] == []
    assert response.json()["total"] == 0


def test_database_records_remain_unchanged(recommendation_client):
    client, engine = recommendation_client
    with engine.connect() as conn:
        before = tuple(
            conn.execute(text(f"SELECT count(*) FROM {table}")).scalar_one()
            for table in ("talks", "topics", "talk_topics")
        )
    client.get("/api/v1/talks/alpha/recommendations")
    client.post("/api/v1/recommendations/interests", json={"interests": ["Education"]})
    with engine.connect() as conn:
        after = tuple(
            conn.execute(text(f"SELECT count(*) FROM {table}")).scalar_one()
            for table in ("talks", "topics", "talk_topics")
        )
    assert before == after == (3, 3, 4)
