import csv
import hashlib
import json
from datetime import datetime, timezone

import pytest
from sqlalchemy import create_engine, event, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.services.catalog import fingerprint_ordered_ids, load_catalog
from app.services.catalog_import import (
    CatalogImportConflictError,
    import_catalog,
    normalize_topic_name,
    prepare_catalog_import,
)


def _write_source(tmp_path, rows):
    csv_path = tmp_path / "catalog.csv"
    fields = ["url", "title", "main_speaker", "description", "duration_minutes", "film_date", "tags_list"]
    with csv_path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)
    catalog = load_catalog(csv_path)
    manifest_path = tmp_path / "manifest.json"
    manifest_path.write_text(
        """{
          "schema_version": 1,
          "artifact_version": "test",
          "strategy": "tfidf",
          "generated_at_utc": "2026-01-01T00:00:00+00:00",
          "catalog_row_count": ROW_COUNT,
          "feature_count": 1,
          "fingerprint_scheme": "sha256-utf8-slug-plus-newline-per-row-v1",
          "ordered_talk_ids_sha256": "FINGERPRINT",
          "source_csv_sha256": "SOURCE_HASH",
          "sklearn_version": "1.9.1",
          "vectorizer_parameters": {},
          "talk_ids": TALK_IDS,
          "artifacts": {}
        }"""
        .replace("ROW_COUNT", str(len(catalog.talks)))
        .replace("FINGERPRINT", fingerprint_ordered_ids(catalog.ordered_talk_ids))
        .replace("SOURCE_HASH", hashlib.sha256(csv_path.read_bytes()).hexdigest())
        .replace("TALK_IDS", json.dumps(list(catalog.ordered_talk_ids))),
        encoding="utf-8",
    )
    return csv_path, manifest_path


def _settings(csv_path, manifest_path):
    return Settings(catalog_path=csv_path, manifest_path=manifest_path)


def _rows():
    return [
        {
            "url": "https://www.ted.com/talks/first_talk",
            "title": "First Talk",
            "main_speaker": "Ada Example",
            "description": "Description one",
            "duration_minutes": "10.5",
            "film_date": "1451606400",
            "tags_list": "['AI', '  Machine   Learning ', 'ai']",
        },
        {
            "url": "https://www.ted.com/talks/second_talk",
            "title": "Second Talk",
            "main_speaker": "Grace Example",
            "description": "Description two",
            "duration_minutes": "12.0",
            "film_date": "1483228800",
            "tags_list": "['ai', 'Design']",
        },
    ]


def _sqlite_engine():
    engine = create_engine("sqlite://")
    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "CREATE TABLE talks (id TEXT PRIMARY KEY, source_order INTEGER NOT NULL UNIQUE, "
            "ted_url TEXT NOT NULL UNIQUE, title TEXT NOT NULL, speaker TEXT NOT NULL, "
            "description TEXT NOT NULL, duration_minutes FLOAT NOT NULL, film_date DATETIME NOT NULL)"
        )
        conn.exec_driver_sql(
            "CREATE TABLE topics (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, "
            "name_key TEXT NOT NULL UNIQUE)"
        )
        conn.exec_driver_sql(
            "CREATE TABLE talk_topics (talk_id TEXT NOT NULL REFERENCES talks(id) ON DELETE CASCADE, "
            "topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE RESTRICT, "
            "PRIMARY KEY (talk_id, topic_id))"
        )
    return engine


def test_source_fingerprint_order_and_topic_deduplication(tmp_path):
    csv_path, manifest_path = _write_source(tmp_path, _rows())
    prepared = prepare_catalog_import(_settings(csv_path, manifest_path))

    assert [row["source_order"] for row in prepared.talks] == [0, 1]
    assert prepared.talk_ids == ("first_talk", "second_talk")
    assert prepared.ordered_fingerprint == fingerprint_ordered_ids(prepared.talk_ids)
    assert len(prepared.topics) == 3
    assert {row["name_key"] for row in prepared.topics} == {"ai", "machine learning", "design"}
    assert dict((row["name_key"], row["name"]) for row in prepared.topics)["ai"] == "AI"
    assert len(prepared.associations) == 4
    assert prepared.talks[0]["film_date"] == datetime(2016, 1, 1, tzinfo=timezone.utc)


def test_source_hash_mismatch_is_rejected(tmp_path):
    csv_path, manifest_path = _write_source(tmp_path, _rows())
    csv_path.write_text(csv_path.read_text(encoding="utf-8").replace("First Talk", "Changed Talk"), encoding="utf-8")

    with pytest.raises(ValueError, match="CSV fingerprint"):
        prepare_catalog_import(_settings(csv_path, manifest_path))


def test_ordered_ids_mismatch_is_rejected(tmp_path):
    csv_path, manifest_path = _write_source(tmp_path, _rows())
    content = manifest_path.read_text(encoding="utf-8").replace(
        '["first_talk", "second_talk"]', '["second_talk", "first_talk"]'
    )
    manifest_path.write_text(content, encoding="utf-8")

    with pytest.raises(ValueError, match="talk order"):
        prepare_catalog_import(_settings(csv_path, manifest_path))


def test_import_is_idempotent_and_does_not_duplicate_records(tmp_path):
    csv_path, manifest_path = _write_source(tmp_path, _rows())
    prepared = prepare_catalog_import(_settings(csv_path, manifest_path))
    engine = _sqlite_engine()
    try:
        with Session(engine) as session, session.begin():
            first = import_catalog(session, prepared)
        with Session(engine) as session, session.begin():
            second = import_catalog(session, prepared)
        assert not first.already_imported
        assert second.already_imported
        with engine.connect() as conn:
            assert conn.execute(text("SELECT count(*) FROM talks")).scalar_one() == 2
            assert conn.execute(text("SELECT count(*) FROM topics")).scalar_one() == 3
            assert conn.execute(text("SELECT count(*) FROM talk_topics")).scalar_one() == 4
    finally:
        engine.dispose()


def test_populated_nonmatching_catalog_is_left_untouched(tmp_path):
    csv_path, manifest_path = _write_source(tmp_path, _rows())
    prepared = prepare_catalog_import(_settings(csv_path, manifest_path))
    engine = _sqlite_engine()
    try:
        with Session(engine) as session, session.begin():
            session.execute(
                text("INSERT INTO talks VALUES (:id, 0, :url, 'Other', 'Speaker', '', 1.0, :film_date)"),
                {"id": "other", "url": "https://www.ted.com/talks/other", "film_date": "2016-01-01"},
            )
        with Session(engine) as session, session.begin():
            with pytest.raises(CatalogImportConflictError):
                import_catalog(session, prepared)
        with engine.connect() as conn:
            assert conn.execute(text("SELECT count(*) FROM talks")).scalar_one() == 1
    finally:
        engine.dispose()


def test_transaction_rolls_back_all_catalog_rows_on_failure(tmp_path):
    csv_path, manifest_path = _write_source(tmp_path, _rows())
    prepared = prepare_catalog_import(_settings(csv_path, manifest_path))
    engine = _sqlite_engine()
    try:
        with engine.begin() as conn:
            conn.exec_driver_sql(
                "CREATE TRIGGER reject_links BEFORE INSERT ON talk_topics "
                "BEGIN SELECT RAISE(ABORT, 'forced test failure'); END"
            )
        with pytest.raises(IntegrityError):
            with Session(engine) as session, session.begin():
                import_catalog(session, prepared)
        with engine.connect() as conn:
            assert conn.execute(text("SELECT count(*) FROM talks")).scalar_one() == 0
            assert conn.execute(text("SELECT count(*) FROM topics")).scalar_one() == 0
            assert conn.execute(text("SELECT count(*) FROM talk_topics")).scalar_one() == 0
    finally:
        engine.dispose()


def test_topic_normalization_collapses_case_unicode_and_whitespace():
    assert normalize_topic_name("  Machine   Learning ") == "machine learning"
    assert normalize_topic_name("ＡＩ") == "ai"
