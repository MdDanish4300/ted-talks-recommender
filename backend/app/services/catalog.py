import ast
import hashlib
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from types import MappingProxyType
from typing import Mapping
from urllib.parse import urlsplit

import pandas as pd


CATALOG_COLUMNS = (
    "url",
    "title",
    "main_speaker",
    "description",
    "duration_minutes",
    "film_date",
    "tags_list",
)


@dataclass(frozen=True, slots=True)
class TalkRecord:
    """One catalog row. row_index is internal and never an API identifier."""

    row_index: int
    talk_id: str
    title: str
    speaker: str
    description: str
    topics: tuple[str, ...]
    duration_minutes: float
    year: int | None
    ted_url: str


@dataclass(frozen=True, slots=True)
class Catalog:
    talks: tuple[TalkRecord, ...]
    by_id: Mapping[str, TalkRecord]
    ordered_talk_ids: tuple[str, ...]
    ordered_fingerprint: str


def slug_from_ted_url(value: object) -> str:
    """Normalize a TED URL and return its final /talks/{slug} path segment."""

    url = str(value).strip()
    parsed = urlsplit(url)
    host = (parsed.hostname or "").lower()
    if parsed.scheme not in {"http", "https"} or host not in {"ted.com", "www.ted.com"}:
        raise ValueError("Catalog contains a non-TED or invalid URL")

    path = parsed.path.rstrip("/")
    prefix = "/talks/"
    if prefix not in path:
        raise ValueError("Catalog URL does not contain a TED talk slug")

    slug = path.rsplit(prefix, 1)[-1]
    if not slug or "/" in slug:
        raise ValueError("Catalog URL contains an empty or invalid talk slug")
    return slug


def fingerprint_ordered_ids(talk_ids: tuple[str, ...] | list[str]) -> str:
    """Hash UTF-8 IDs with one newline terminator per row (manifest v1 rule)."""

    payload = "".join(f"{talk_id}\n" for talk_id in talk_ids).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _parse_tags(value: object, row_index: int) -> tuple[str, ...]:
    try:
        parsed = ast.literal_eval(value) if isinstance(value, str) else value
    except (SyntaxError, ValueError) as exc:
        raise ValueError(f"Invalid tags_list at catalog row {row_index}") from exc
    if not isinstance(parsed, (list, tuple)) or any(not isinstance(tag, str) for tag in parsed):
        raise ValueError(f"Invalid tags_list at catalog row {row_index}")
    return tuple(tag.strip() for tag in parsed if tag.strip())


def _film_year(value: object) -> int | None:
    if pd.isna(value):
        return None
    timestamp = int(value)
    return datetime.fromtimestamp(timestamp, tz=timezone.utc).year


def load_catalog(csv_path: Path) -> Catalog:
    """Load needed display fields while preserving the CSV's original row order."""

    frame = pd.read_csv(csv_path, usecols=list(CATALOG_COLUMNS)).loc[:, list(CATALOG_COLUMNS)]
    talks: list[TalkRecord] = []
    ids: list[str] = []

    for row_index, row in enumerate(frame.itertuples(index=False, name=None)):
        values = dict(zip(CATALOG_COLUMNS, row, strict=True))
        talk_id = slug_from_ted_url(values["url"])
        ids.append(talk_id)
        talks.append(
            TalkRecord(
                row_index=row_index,
                talk_id=talk_id,
                title=str(values["title"]).strip(),
                speaker=str(values["main_speaker"]).strip(),
                description="" if pd.isna(values["description"]) else str(values["description"]).strip(),
                topics=_parse_tags(values["tags_list"], row_index),
                duration_minutes=float(values["duration_minutes"]),
                year=_film_year(values["film_date"]),
                ted_url=str(values["url"]).strip(),
            )
        )

    if not talks:
        raise ValueError("Processed catalog is empty")
    if any(not talk_id for talk_id in ids):
        raise ValueError("Catalog contains an empty talk slug")
    if len(set(ids)) != len(ids):
        raise ValueError("Catalog talk slugs are not unique")

    ordered_ids = tuple(ids)
    by_id = MappingProxyType({talk.talk_id: talk for talk in talks})
    return Catalog(
        talks=tuple(talks),
        by_id=by_id,
        ordered_talk_ids=ordered_ids,
        ordered_fingerprint=fingerprint_ordered_ids(ordered_ids),
    )
