"""Read exact-URL, successful results from the TED oEmbed mapping."""

from __future__ import annotations

import csv
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit


def _ted_slug(value: str) -> str | None:
    parsed = urlsplit(value.strip())
    if (
        parsed.scheme != "https"
        or (parsed.hostname or "").lower() not in {"ted.com", "www.ted.com"}
        or parsed.query
        or parsed.fragment
    ):
        return None
    parts = [part for part in parsed.path.split("/") if part]
    return parts[1] if len(parts) == 2 and parts[0] == "talks" and parts[1] else None


@lru_cache(maxsize=8)
def load_verified_thumbnail_urls(path: str) -> dict[str, str]:
    """Return thumbnail URLs only for successful rows whose ID matches the URL."""
    mapping: dict[str, str] = {}
    source_path = Path(path)
    if not source_path.exists():
        return mapping
    with source_path.open("r", encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            ted_url = (row.get("url") or "").strip()
            thumbnail_url = (row.get("thumbnail_url") or "").strip()
            slug = _ted_slug(ted_url)
            image = urlsplit(thumbnail_url)
            if (
                row.get("status") == "success"
                and slug
                and row.get("talk_id") == slug
                and image.scheme == "https"
                and image.hostname
                and ted_url not in mapping
            ):
                mapping[ted_url] = thumbnail_url
    return mapping


def thumbnail_for_ted_url(ted_url: str, path: Path) -> str | None:
    """Look up a thumbnail using the canonical talk URL as the sole key."""
    return load_verified_thumbnail_urls(str(path.resolve())).get(ted_url.strip())
