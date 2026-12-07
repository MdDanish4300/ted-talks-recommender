import csv
import sys
import urllib.error
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from scripts.fetch_ted_thumbnails import (  # noqa: E402
    collect,
    read_catalog,
    read_success_cache,
    write_csv,
)
from app.services.thumbnails import load_verified_thumbnail_urls  # noqa: E402


def record(slug: str, title: str | None = None) -> dict[str, str]:
    return {
        "talk_id": slug,
        "slug": slug,
        "title": title or slug.title(),
        "url": f"https://www.ted.com/talks/{slug}",
        "thumbnail_url": "",
        "status": "not_attempted",
        "error": "",
    }


def test_collect_matches_successful_thumbnail_to_exact_canonical_url():
    rows = [record("talk_one"), record("talk_two")]
    calls = []

    def fake_fetch(url, _timeout):
        calls.append(url)
        return {"thumbnail_url": f"https://images.tedcdn.com/{url.rsplit('/', 1)[-1]}.jpg"}

    result = collect(rows, cache={}, limit=2, delay=0, timeout=1, retries=0, backoff=0, fetch=fake_fetch)
    assert calls == [row["url"] for row in rows]
    assert [(row["talk_id"], row["thumbnail_url"], row["status"]) for row in result] == [
        ("talk_one", "https://images.tedcdn.com/talk_one.jpg", "success"),
        ("talk_two", "https://images.tedcdn.com/talk_two.jpg", "success"),
    ]


def test_collect_handles_missing_thumbnail_failed_request_and_invalid_url():
    rows = [record("missing"), record("failed"), {
        **record("invalid"), "url": "https://example.com/talks/invalid", "talk_id": "", "slug": "",
        "status": "invalid_url", "error": "invalid_canonical_ted_url",
    }]

    def fake_fetch(url, _timeout):
        if url.endswith("/missing"):
            return {"title": "No image key"}
        raise urllib.error.HTTPError(url, 503, "temporarily unavailable", {}, None)

    result = collect(rows, cache={}, limit=2, delay=0, timeout=1, retries=0, backoff=0, fetch=fake_fetch)
    assert [row["status"] for row in result] == ["missing_thumbnail", "failed", "invalid_url"]
    assert result[0]["error"] == "missing_thumbnail_url"
    assert result[1]["error"] == "http_503"
    assert result[2]["thumbnail_url"] == ""


def test_resume_skips_successful_url_but_retries_failed_url():
    rows = [record("cached"), record("retry")]
    cache = {rows[0]["url"]: {"thumbnail_url": "https://images.tedcdn.com/cached.jpg", "talk_id": "cached", "slug": "cached"}}
    calls = []

    def fake_fetch(url, _timeout):
        calls.append(url)
        return {"thumbnail_url": "https://images.tedcdn.com/retry.jpg"}

    result = collect(rows, cache=cache, limit=1, delay=0, timeout=1, retries=0, backoff=0, fetch=fake_fetch)
    assert calls == [rows[1]["url"]]
    assert [row["status"] for row in result] == ["success", "success"]
    assert result[0]["thumbnail_url"] == "https://images.tedcdn.com/cached.jpg"


def test_duplicate_canonical_urls_are_not_queried_twice():
    first = record("same")
    second = {**first, "title": "Different title"}
    calls = []
    result = collect(
        [first, second], cache={}, limit=10, delay=0, timeout=1, retries=0, backoff=0,
        fetch=lambda url, _timeout: (calls.append(url) or {"thumbnail_url": "https://images.tedcdn/same.jpg"}),
    )
    assert len(calls) == 1
    assert [row["status"] for row in result] == ["success", "duplicate_url"]


def test_catalog_uses_actual_url_and_title_columns(tmp_path):
    path = tmp_path / "catalog.csv"
    path.write_text("title,url\nA talk,https://www.ted.com/talks/a_talk\n", encoding="utf-8")
    assert read_catalog(path) == [record("a_talk", "A talk")]


def test_backend_map_only_exposes_successful_exact_url_matching_rows(tmp_path):
    path = tmp_path / "map.csv"
    with path.open("w", encoding="utf-8", newline="") as target:
        writer = csv.DictWriter(target, fieldnames=["talk_id", "url", "thumbnail_url", "status"])
        writer.writeheader()
        writer.writerow({"talk_id": "alpha", "url": "https://www.ted.com/talks/alpha", "thumbnail_url": "https://img.tedcdn.com/a.jpg", "status": "success"})
        writer.writerow({"talk_id": "beta", "url": "https://www.ted.com/talks/beta", "thumbnail_url": "https://img.tedcdn.com/wrong.jpg", "status": "failed"})
        writer.writerow({"talk_id": "alpha", "url": "https://www.ted.com/talks/other", "thumbnail_url": "https://img.tedcdn.com/wrong.jpg", "status": "success"})
    mapping = load_verified_thumbnail_urls(str(path))
    assert mapping == {"https://www.ted.com/talks/alpha": "https://img.tedcdn.com/a.jpg"}


def test_success_cache_only_resumes_matching_success_rows(tmp_path):
    path = tmp_path / "map.csv"
    path.write_text(
        "talk_id,slug,title,url,thumbnail_url,status,error\n"
        "alpha,alpha,A,https://www.ted.com/talks/alpha,https://img.tedcdn.com/a.jpg,success,\n"
        "beta,beta,B,https://www.ted.com/talks/beta,,failed,http_503\n",
        encoding="utf-8",
    )
    assert read_success_cache(path) == {
        "https://www.ted.com/talks/alpha": {
            "thumbnail_url": "https://img.tedcdn.com/a.jpg", "talk_id": "alpha", "slug": "alpha"
        }
    }
