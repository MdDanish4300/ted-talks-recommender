#!/usr/bin/env python3
"""Collect TED oEmbed thumbnail URLs without downloading image files.

The collector reads the processed TED catalog and matches only by its exact
canonical URL. Requests are sequential, paced, and resumable from successful
rows in the output CSV.
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "data" / "processed" / "ted_talks_processed.csv"
OUTPUT = ROOT / "data" / "ted_talk_thumbnails.v1.csv"
REPORT = ROOT / "data" / "ted_talk_thumbnails_report.v1.json"
OEMBED_ENDPOINT = "https://www.ted.com/services/v1/oembed.json"
VERSION = "1.0.0"
FIELDS = ("talk_id", "slug", "title", "url", "thumbnail_url", "status", "error")
LOGGER = logging.getLogger("ted_thumbnail_collector")


def canonical_talk_slug(value: str) -> str:
    """Validate an HTTPS TED /talks/<slug> URL and return its slug."""
    parsed = urlsplit(value.strip())
    if (
        parsed.scheme != "https"
        or (parsed.hostname or "").lower() not in {"ted.com", "www.ted.com"}
        or parsed.port not in (None, 443)
        or parsed.query
        or parsed.fragment
    ):
        raise ValueError("invalid_canonical_ted_url")
    parts = [part for part in parsed.path.split("/") if part]
    if len(parts) != 2 or parts[0] != "talks" or not parts[1]:
        raise ValueError("invalid_canonical_ted_url")
    return parts[1]


def read_catalog(path: Path = CATALOG) -> list[dict[str, str]]:
    """Read the verified fields from the processed catalog."""
    with path.open("r", encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        required = {"url", "title"}
        if reader.fieldnames is None or not required.issubset(reader.fieldnames):
            raise ValueError("Processed catalog must contain url and title columns")
        records: list[dict[str, str]] = []
        for row in reader:
            url = (row.get("url") or "").strip()
            title = (row.get("title") or "").strip()
            try:
                slug = canonical_talk_slug(url)
                status, error = "not_attempted", ""
            except ValueError as exc:
                slug, status, error = "", "invalid_url", str(exc)
            records.append({
                "talk_id": slug,
                "slug": slug,
                "title": title,
                "url": url,
                "thumbnail_url": "",
                "status": status,
                "error": error,
            })
        return records


def read_success_cache(path: Path) -> dict[str, dict[str, str]]:
    """Load only exact-URL successes whose slug still agrees with that URL."""
    if not path.exists():
        return {}
    cache: dict[str, dict[str, str]] = {}
    with path.open("r", encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            url = (row.get("url") or "").strip()
            thumbnail = (row.get("thumbnail_url") or "").strip()
            try:
                slug = canonical_talk_slug(url)
                image = urlsplit(thumbnail)
                valid_image = image.scheme == "https" and bool(image.hostname)
                if row.get("status") == "success" and valid_image and row.get("talk_id") == slug:
                    cache[url] = {"thumbnail_url": thumbnail, "talk_id": slug, "slug": slug}
            except ValueError:
                continue
    return cache


def fetch_oembed(url: str, timeout: float = 10.0) -> dict[str, Any]:
    """Request metadata only; never request the thumbnail image itself."""
    query = urllib.parse.urlencode({"url": url})
    request = urllib.request.Request(
        f"{OEMBED_ENDPOINT}?{query}",
        headers={"Accept": "application/json", "User-Agent": "TEDWise-thumbnail-metadata/1.0"},
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        if response.status < 200 or response.status >= 300:
            raise urllib.error.HTTPError(request.full_url, response.status, "oEmbed request failed", response.headers, None)
        payload = json.load(response)
    if not isinstance(payload, dict):
        raise ValueError("invalid_oembed_response")
    return payload


def _request_result(
    url: str,
    *,
    fetch: Callable[[str, float], dict[str, Any]],
    timeout: float,
    retries: int,
    backoff: float,
) -> tuple[str, str]:
    last_error = "request_failed"
    for attempt in range(retries + 1):
        try:
            payload = fetch(url, timeout)
            thumbnail = payload.get("thumbnail_url")
            if not isinstance(thumbnail, str) or not thumbnail.strip():
                return "missing_thumbnail", "missing_thumbnail_url"
            thumbnail = thumbnail.strip()
            parsed = urlsplit(thumbnail)
            if parsed.scheme != "https" or not parsed.hostname:
                return "missing_thumbnail", "invalid_thumbnail_url"
            return "success", thumbnail
        except urllib.error.HTTPError as exc:
            last_error = f"http_{exc.code}"
            if exc.code < 500 and exc.code != 429:
                break
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = f"network_error: {exc}"
        except (ValueError, json.JSONDecodeError) as exc:
            last_error = f"invalid_response: {exc}"
            break
        if attempt < retries:
            time.sleep(backoff * (2**attempt))
    return "failed", last_error


def collect(
    records: list[dict[str, str]],
    *,
    cache: dict[str, dict[str, str]],
    limit: int,
    delay: float,
    timeout: float,
    retries: int,
    backoff: float,
    fetch: Callable[[str, float], dict[str, Any]] = fetch_oembed,
) -> list[dict[str, str]]:
    """Collect at most `limit` distinct uncached URLs, sequentially."""
    results: list[dict[str, str]] = []
    seen: set[str] = set()
    attempted = 0
    for record in records:
        row = dict(record)
        url = row["url"]
        if row["status"] == "invalid_url":
            results.append(row)
            LOGGER.warning("Invalid URL: %s", url)
            continue
        if url in seen:
            row.update(status="duplicate_url", error="duplicate_canonical_url")
            results.append(row)
            LOGGER.warning("Duplicate canonical URL: %s", url)
            continue
        seen.add(url)
        cached = cache.get(url)
        if cached and cached["talk_id"] == row["talk_id"]:
            row.update(thumbnail_url=cached["thumbnail_url"], status="success", error="")
            results.append(row)
            continue
        if attempted >= limit:
            results.append(row)
            continue
        attempted += 1
        status, value = _request_result(
            url, fetch=fetch, timeout=timeout, retries=retries, backoff=backoff
        )
        if status == "success":
            row.update(thumbnail_url=value, status=status, error="")
        else:
            row.update(thumbnail_url="", status=status, error=value)
        results.append(row)
        LOGGER.info("%d/%d %s: %s", attempted, limit, row["talk_id"], row["status"])
        if attempted < limit and delay:
            time.sleep(delay)
    return results


def write_csv(path: Path, records: list[dict[str, str]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as target:
        writer = csv.DictWriter(target, fieldnames=FIELDS, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(records)


def make_report(records: list[dict[str, str]], limit: int, delay: float, timeout: float) -> dict[str, Any]:
    counts = Counter(row["status"] for row in records)
    valid = len(records) - counts["invalid_url"]
    successful = counts["success"]
    failed = counts["failed"]
    return {
        "version": VERSION,
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "source_catalog": str(CATALOG.relative_to(ROOT)),
        "endpoint": OEMBED_ENDPOINT,
        "total_talks": len(records),
        "valid_ted_urls": valid,
        "successful_thumbnails": successful,
        "failed_requests": failed,
        "missing_thumbnail_urls": counts["missing_thumbnail"],
        "invalid_urls": counts["invalid_url"],
        "duplicate_urls": counts["duplicate_url"],
        "not_attempted": counts["not_attempted"],
        "success_percentage": round((successful / valid * 100), 2) if valid else 0.0,
        "status_counts": dict(sorted(counts.items())),
        "run": {"request_limit": limit, "sequential": True, "delay_seconds": delay, "timeout_seconds": timeout},
        "image_bytes_downloaded": False,
        "reuse_permission": "unresolved; oEmbed availability does not establish image reuse rights",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=10, help="maximum uncached canonical URLs to request (default: 10)")
    parser.add_argument("--delay", type=float, default=1.0, help="seconds between requests (default: 1)")
    parser.add_argument("--timeout", type=float, default=10.0, help="request timeout in seconds (default: 10)")
    parser.add_argument("--retries", type=int, default=2, help="retries for temporary/network errors (default: 2)")
    parser.add_argument("--backoff", type=float, default=1.0, help="initial exponential retry delay (default: 1)")
    parser.add_argument("--catalog", type=Path, default=CATALOG)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--report", type=Path, default=REPORT)
    args = parser.parse_args()
    if args.limit < 0 or args.delay < 0 or args.timeout <= 0 or args.retries < 0 or args.backoff < 0:
        parser.error("limit, delay, retries, and backoff must be nonnegative; timeout must be positive")
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    records = read_catalog(args.catalog)
    cache = read_success_cache(args.output)
    results = collect(
        records, cache=cache, limit=args.limit, delay=args.delay, timeout=args.timeout,
        retries=args.retries, backoff=args.backoff,
    )
    write_csv(args.output, results)
    report = make_report(results, args.limit, args.delay, args.timeout)
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"mapping": str(args.output), "report": str(args.report), **report}, indent=2))


if __name__ == "__main__":
    main()
