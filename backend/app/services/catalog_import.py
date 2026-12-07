"""Validated, transactional import of the pinned processed TED catalog."""

from __future__ import annotations

import math
import unicodedata
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import pandas as pd
from sqlalchemy import func, insert, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models import Talk, TalkTopic, Topic
from app.services.artifacts import load_manifest, validate_manifest_catalog
from app.services.catalog import load_catalog


class CatalogImportConflictError(RuntimeError):
    """The database contains a catalog that is not an exact import match."""


@dataclass(frozen=True, slots=True)
class PreparedCatalogImport:
    talks: tuple[dict[str, Any], ...]
    topics: tuple[dict[str, str], ...]
    associations: tuple[tuple[str, str], ...]
    talk_ids: tuple[str, ...]
    ordered_fingerprint: str


@dataclass(frozen=True, slots=True)
class CatalogImportResult:
    talk_count: int
    topic_count: int
    association_count: int
    already_imported: bool = False


def normalize_topic_name(name: str) -> str:
    """Normalize topic keys without changing the first-seen display spelling."""

    return " ".join(unicodedata.normalize("NFKC", name).casefold().split())


def prepare_catalog_import(settings: Settings) -> PreparedCatalogImport:
    """Validate source CSV identity/order against the pinned manifest, then map rows."""

    catalog = load_catalog(settings.catalog_path)
    manifest = load_manifest(settings.manifest_path)
    validate_manifest_catalog(manifest, catalog, settings.catalog_path)

    source = pd.read_csv(
        settings.catalog_path,
        usecols=["title", "main_speaker", "film_date"],
    ).loc[:, ["title", "main_speaker", "film_date"]]
    if len(source) != len(catalog.talks):
        raise ValueError("Source fields do not align with the manifest-validated catalog")
    if source[["title", "main_speaker", "film_date"]].isna().any().any():
        raise ValueError("Source contains a missing required talk title, speaker, or film date")

    talk_rows: list[dict[str, Any]] = []
    topic_by_key: dict[str, str] = {}
    associations: list[tuple[str, str]] = []
    for talk, source_row in zip(catalog.talks, source.itertuples(index=False, name=None), strict=True):
        source_title, source_speaker, source_film_date = source_row
        title = str(source_title).strip()
        speaker = str(source_speaker).strip()
        if not title or not speaker:
            raise ValueError(f"Source contains a blank required field at row {talk.row_index}")

        try:
            epoch_seconds = float(source_film_date)
            if not math.isfinite(epoch_seconds):
                raise ValueError
            film_date = datetime.fromtimestamp(epoch_seconds, tz=timezone.utc)
        except (OverflowError, OSError, TypeError, ValueError) as exc:
            raise ValueError(f"Invalid film date at catalog row {talk.row_index}") from exc

        duration = float(talk.duration_minutes)
        if not math.isfinite(duration) or duration <= 0:
            raise ValueError(f"Invalid duration at catalog row {talk.row_index}")

        talk_rows.append(
            {
                "id": talk.talk_id,
                "source_order": talk.row_index,
                "ted_url": talk.ted_url,
                "title": title,
                "speaker": speaker,
                "description": talk.description,
                "duration_minutes": duration,
                "film_date": film_date,
            }
        )

        seen_for_talk: set[str] = set()
        for display_name in talk.topics:
            name = " ".join(display_name.split())
            name_key = normalize_topic_name(name)
            if not name_key or name_key in seen_for_talk:
                continue
            seen_for_talk.add(name_key)
            topic_by_key.setdefault(name_key, name)
            associations.append((talk.talk_id, name_key))

    if not talk_rows:
        raise ValueError("Refusing to import an empty catalog")
    return PreparedCatalogImport(
        talks=tuple(talk_rows),
        topics=tuple({"name": name, "name_key": key} for key, name in topic_by_key.items()),
        associations=tuple(associations),
        talk_ids=catalog.ordered_talk_ids,
        ordered_fingerprint=catalog.ordered_fingerprint,
    )


def _catalog_matches(session: Session, prepared: PreparedCatalogImport) -> bool:
    talk_rows = session.scalars(select(Talk).order_by(Talk.source_order)).all()
    expected_talks = prepared.talks
    if len(talk_rows) != len(expected_talks):
        return False
    for actual, expected in zip(talk_rows, expected_talks, strict=True):
        actual_film_date = actual.film_date
        if actual_film_date.tzinfo is None:
            actual_film_date = actual_film_date.replace(tzinfo=timezone.utc)
        if (
            actual.id != expected["id"]
            or actual.source_order != expected["source_order"]
            or actual.ted_url != expected["ted_url"]
            or actual.title != expected["title"]
            or actual.speaker != expected["speaker"]
            or actual.description != expected["description"]
            or actual.duration_minutes != expected["duration_minutes"]
            or actual_film_date != expected["film_date"]
        ):
            return False

    topic_rows = session.execute(select(Topic.name, Topic.name_key)).all()
    if {(name, key) for name, key in topic_rows} != {
        (topic["name"], topic["name_key"]) for topic in prepared.topics
    }:
        return False

    association_rows = session.execute(
        select(TalkTopic.talk_id, Topic.name_key)
        .join(Topic, Topic.id == TalkTopic.topic_id)
    ).all()
    return set(association_rows) == set(prepared.associations)


def import_catalog(session: Session, prepared: PreparedCatalogImport) -> CatalogImportResult:
    """Bulk import into a caller-owned transaction; never commit or overwrite data."""

    counts = {
        Talk: session.scalar(select(func.count()).select_from(Talk)) or 0,
        Topic: session.scalar(select(func.count()).select_from(Topic)) or 0,
        TalkTopic: session.scalar(select(func.count()).select_from(TalkTopic)) or 0,
    }
    if any(counts.values()):
        expected = {
            Talk: len(prepared.talks),
            Topic: len(prepared.topics),
            TalkTopic: len(prepared.associations),
        }
        if counts == expected and _catalog_matches(session, prepared):
            return CatalogImportResult(
                talk_count=counts[Talk],
                topic_count=counts[Topic],
                association_count=counts[TalkTopic],
                already_imported=True,
            )
        raise CatalogImportConflictError(
            "Database catalog tables are populated and do not exactly match the pinned source; no rows changed"
        )

    session.execute(insert(Talk), list(prepared.talks))
    inserted_topics = session.execute(
        insert(Topic).values(list(prepared.topics)).returning(Topic.id, Topic.name_key)
    ).all()
    topic_ids = {name_key: topic_id for topic_id, name_key in inserted_topics}
    if set(topic_ids) != {topic["name_key"] for topic in prepared.topics}:
        raise RuntimeError("Inserted topic IDs do not match the prepared normalized topic keys")

    association_rows = [
        {"talk_id": talk_id, "topic_id": topic_ids[name_key]}
        for talk_id, name_key in prepared.associations
    ]
    if association_rows:
        session.execute(insert(TalkTopic), association_rows)

    return CatalogImportResult(
        talk_count=len(prepared.talks),
        topic_count=len(prepared.topics),
        association_count=len(association_rows),
    )
