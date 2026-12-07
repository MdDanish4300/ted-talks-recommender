from types import SimpleNamespace
import re

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings
from app.main import create_app


@pytest.fixture
def catalog_client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")
        connection.create_function(
            "regexp_replace",
            4,
            lambda value, pattern, replacement, _flags: re.sub(
                pattern.replace("[[:space:]]", r"\s"), replacement, value
            ),
        )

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
            "('alpha', 0, 'https://www.ted.com/talks/alpha', 'Alpha', 'Alice', 'Climate ideas', 8.0, '2016-01-01 00:00:00'), "
            "('beta', 1, 'https://www.ted.com/talks/beta', 'Beta Education', 'Bob', 'Technology talk', 20.0, '2017-01-01 00:00:00'), "
            "('gamma', 2, 'https://www.ted.com/talks/gamma', 'Gamma', 'Alice', 'Learning design', 12.0, '2018-01-01 00:00:00')"
        )
        conn.exec_driver_sql(
            "INSERT INTO topics (id, name, name_key) VALUES "
            "(1, 'Science', 'science'), (2, 'Education', 'education'), (3, 'Design', 'design')"
        )
        conn.exec_driver_sql(
            "INSERT INTO talk_topics VALUES ('alpha', 1), ('alpha', 2), ('beta', 2), ('gamma', 3)"
        )

    session_factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    fake_resources = SimpleNamespace(
        catalog=SimpleNamespace(talks=(1,)),
        artifacts=SimpleNamespace(manifest=SimpleNamespace(artifact_version="test")),
    )
    app = create_app(
        app_settings=Settings(database_url=None),
        resource_loader=lambda _settings, _mark: fake_resources,
        session_factory_override=session_factory,
    )
    with TestClient(app) as client:
        yield client, engine
    engine.dispose()


def test_list_defaults_to_source_order_and_returns_pagination(catalog_client):
    client, _engine = catalog_client
    response = client.get("/api/v1/talks")

    assert response.status_code == 200
    payload = response.json()
    assert [item["id"] for item in payload["items"]] == ["alpha", "beta", "gamma"]
    assert (payload["total"], payload["page"], payload["page_size"], payload["total_pages"]) == (3, 1, 12, 1)
    assert "source_order" not in payload["items"][0]
    assert payload["items"][0]["tedUrl"] == "https://www.ted.com/talks/alpha"


def test_search_matches_title_speaker_and_description(catalog_client):
    client, _engine = catalog_client
    for query, talk_id in (("Beta Education", "beta"), ("Bob", "beta"), ("Climate ideas", "alpha")):
        response = client.get("/api/v1/talks", params={"q": query})
        assert response.status_code == 200
        assert [item["id"] for item in response.json()["items"]] == [talk_id]


def test_topic_filter_accepts_multiple_values_as_union(catalog_client):
    client, _engine = catalog_client
    response = client.get("/api/v1/talks", params=[("topic", "Science"), ("topic", "Design")])

    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == ["alpha", "gamma"]


def test_speaker_filter_is_case_insensitive_exact_match_and_normalizes_whitespace(catalog_client):
    client, _engine = catalog_client
    response = client.get("/api/v1/talks", params={"speaker": "  aLiCe   "})

    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == ["alpha", "gamma"]


def test_partial_speaker_name_does_not_match_a_longer_credited_label(catalog_client):
    client, engine = catalog_client
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "INSERT INTO talks VALUES "
            "('delta', 3, 'https://www.ted.com/talks/delta', 'Delta', 'Alice Smith', '', 9.0, '2019-01-01 00:00:00')"
        )

    partial = client.get("/api/v1/talks", params={"speaker": "Ali"})
    exact = client.get("/api/v1/talks", params={"speaker": "alice"})

    assert partial.status_code == 200
    assert partial.json()["items"] == []
    assert [item["id"] for item in exact.json()["items"]] == ["alpha", "gamma"]


def test_speaker_filter_normalizes_whitespace_in_catalog_credits(catalog_client):
    client, engine = catalog_client
    with engine.begin() as connection:
        connection.exec_driver_sql("UPDATE talks SET speaker='Becky  Blanton' WHERE id='alpha'")

    response = client.get("/api/v1/talks", params={"speaker": "  becky blanton  "})

    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == ["alpha"]


def test_speaker_topic_and_text_search_filters_combine(catalog_client):
    client, _engine = catalog_client
    response = client.get(
        "/api/v1/talks",
        params={"speaker": " alice ", "topic": "Science", "q": "Climate"},
    )

    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == ["alpha"]


@pytest.mark.parametrize(
    ("sort", "expected"),
    [
        ("alphabetical", ["alpha", "beta", "gamma"]),
        ("shortest", ["alpha", "gamma", "beta"]),
        ("longest", ["beta", "gamma", "alpha"]),
        ("newest", ["gamma", "beta", "alpha"]),
        ("oldest", ["alpha", "beta", "gamma"]),
    ],
)
def test_supported_sort_options_have_stable_ties(catalog_client, sort, expected):
    client, _engine = catalog_client
    response = client.get("/api/v1/talks", params={"sort": sort, "page_size": 100})

    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == expected


def test_date_sorting_uses_source_order_for_identical_dates(catalog_client):
    client, engine = catalog_client
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "UPDATE talks SET film_date='2017-01-01 00:00:00', title='Aardvark' WHERE id='gamma'"
        )

    newest = client.get("/api/v1/talks", params={"sort": "newest", "page_size": 100})
    oldest = client.get("/api/v1/talks", params={"sort": "oldest", "page_size": 100})

    assert [item["id"] for item in newest.json()["items"]] == ["beta", "gamma", "alpha"]
    assert [item["id"] for item in oldest.json()["items"]] == ["alpha", "beta", "gamma"]


def test_relevant_search_prioritizes_title_and_speaker_prefixes(catalog_client):
    client, _engine = catalog_client
    response = client.get("/api/v1/talks", params={"q": "a", "page_size": 100})

    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == ["alpha", "gamma", "beta"]


def test_pagination_boundaries_and_empty_page(catalog_client):
    client, _engine = catalog_client
    response = client.get("/api/v1/talks", params={"page": 2, "page_size": 1})

    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == ["beta"]
    assert response.json()["total_pages"] == 3

    beyond = client.get("/api/v1/talks", params={"page": 10, "page_size": 1})
    assert beyond.status_code == 200
    assert beyond.json()["items"] == []
    assert beyond.json()["total"] == 3


@pytest.mark.parametrize(
    "params",
    [
        {"page": 0},
        {"page_size": 101},
        {"page_size": 0},
        {"sort": "unsupported"},
        {"q": "   "},
        {"topic": "   "},
    ],
)
def test_invalid_query_parameters_return_422(catalog_client, params):
    client, _engine = catalog_client
    assert client.get("/api/v1/talks", params=params).status_code == 422


def test_get_talk_details_includes_topics(catalog_client):
    client, _engine = catalog_client
    response = client.get("/api/v1/talks/alpha")

    assert response.status_code == 200
    assert response.json()["id"] == "alpha"
    assert response.json()["topics"] == ["Education", "Science"]
    assert response.json()["year"] == 2016


def test_catalog_api_exposes_only_exact_url_thumbnail_successes(catalog_client, tmp_path, monkeypatch):
    from app.api import talks as talks_api

    mapping = tmp_path / "thumbnails.csv"
    mapping.write_text(
        "talk_id,slug,title,url,thumbnail_url,status,error\n"
        "alpha,alpha,Alpha,https://www.ted.com/talks/alpha,https://images.tedcdn/alpha.jpg,success,\n"
        "beta,beta,Beta,https://www.ted.com/talks/beta,https://images.tedcdn/beta.jpg,failed,http_503\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(talks_api.settings, "thumbnail_mapping_path", mapping)
    client, _engine = catalog_client

    listed = client.get("/api/v1/talks").json()
    detail = client.get("/api/v1/talks/alpha").json()

    assert listed["items"][0]["image"] == "https://images.tedcdn/alpha.jpg"
    assert listed["items"][1]["image"] is None
    assert detail["image"] == listed["items"][0]["image"]
    assert detail["tedUrl"] == "https://www.ted.com/talks/alpha"


def test_unknown_talk_returns_404(catalog_client):
    client, _engine = catalog_client
    assert client.get("/api/v1/talks/no-such-talk").status_code == 404


def test_facets_are_distinct_and_deterministically_ordered(catalog_client):
    client, _engine = catalog_client
    response = client.get("/api/v1/talks/facets")

    assert response.status_code == 200
    assert response.json() == {
        "topics": ["Design", "Education", "Science"],
        "speakers": ["Alice", "Bob"],
    }


def test_database_session_dependency_returns_503_when_unconfigured():
    fake_resources = SimpleNamespace(
        catalog=SimpleNamespace(talks=()),
        artifacts=SimpleNamespace(manifest=SimpleNamespace(artifact_version="test")),
    )
    app = create_app(
        app_settings=Settings(database_url=None),
        resource_loader=lambda _settings, _mark: fake_resources,
    )
    with TestClient(app) as client:
        response = client.get("/api/v1/talks")
    assert response.status_code == 503


def test_api_reads_do_not_change_test_database(catalog_client):
    client, engine = catalog_client
    before = Session(engine)
    try:
        counts_before = [
            before.execute(text(f"SELECT count(*) FROM {table}")).scalar_one()
            for table in ("talks", "topics", "talk_topics")
        ]
    finally:
        before.close()
    client.get("/api/v1/talks")
    after = Session(engine)
    try:
        counts_after = [
            after.execute(text(f"SELECT count(*) FROM {table}")).scalar_one()
            for table in ("talks", "topics", "talk_topics")
        ]
    finally:
        after.close()
    assert counts_after == counts_before == [3, 3, 4]
