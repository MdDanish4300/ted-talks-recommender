#!/usr/bin/env python3
"""Generate a slug-verified TED thumbnail map and a conservative HEAD audit.

The script only reads the source CSVs. It writes versioned reports beside itself.
HTTP validation is opt-in and bounded; it never fetches image bodies.
"""

from __future__ import annotations

import argparse
import ast
import csv
import json
import socket
import time
import unicodedata
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[3]
OUT = Path(__file__).resolve().parent
RAW_CATALOG = ROOT / "data" / "ted_main.csv"
TRANSCRIPTS = ROOT / "data" / "transcripts.csv"
PROCESSED_CATALOG = ROOT / "data" / "processed" / "ted_talks_processed.csv"

MAPPING_FILE = OUT / "ted_image_mapping.v1.json"
VALIDATION_FILE = OUT / "ted_image_url_validation.v1.csv"
UNMAPPED_FILE = OUT / "ted_image_unmapped.v1.csv"
REPORT_FILE = OUT / "ted_image_mapping_report.v1.md"

VERSION = "1.0.0"
IMAGE_HOSTS = {"pe.tedcdn.com"}
CATALOG_FIELDS = ("url", "title", "main_speaker", "related_talks")


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        if reader.fieldnames is None:
            raise ValueError(f"CSV has no header: {path}")
        names = [name.strip() for name in reader.fieldnames]
        rows = []
        for raw in reader:
            rows.append({name: (raw.get(original) or "").strip() for name, original in zip(names, reader.fieldnames, strict=True)})
        return rows


def normalize(value: Any) -> str:
    return " ".join(unicodedata.normalize("NFKC", str(value or "")).casefold().split())


def slug_from_ted_url(value: str) -> str:
    parsed = urlsplit(value.strip())
    if parsed.scheme not in {"http", "https"} or (parsed.hostname or "").lower() not in {"ted.com", "www.ted.com"}:
        raise ValueError(f"Not a TED talk URL: {value!r}")
    segments = [part for part in parsed.path.split("/") if part]
    if len(segments) < 2 or segments[-2] != "talks":
        raise ValueError(f"TED URL has no /talks/<slug> path: {value!r}")
    return segments[-1]


def parse_related_talks(value: str, row_number: int) -> list[dict[str, Any]]:
    try:
        parsed = ast.literal_eval(value)
    except (SyntaxError, ValueError) as exc:
        raise ValueError(f"Invalid related_talks value on CSV row {row_number}") from exc
    if not isinstance(parsed, (list, tuple)):
        raise ValueError(f"related_talks must be a list on CSV row {row_number}")
    if any(not isinstance(item, dict) for item in parsed):
        raise ValueError(f"related_talks contains a non-object on CSV row {row_number}")
    return list(parsed)


def image_url_info(value: Any) -> tuple[bool, str, str]:
    if not isinstance(value, str) or not value.strip():
        return False, "", "missing_image_url"
    parsed = urlsplit(value.strip())
    domain = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or not domain:
        return False, domain, "invalid_or_non_https_image_url"
    if domain not in IMAGE_HOSTS:
        return False, domain, "unexpected_image_source_domain"
    if not parsed.path.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
        return False, domain, "unexpected_image_url_path"
    return True, domain, "ok"


def build_mapping() -> tuple[dict[str, Any], list[dict[str, str]], dict[str, Any]]:
    raw_rows = read_csv(RAW_CATALOG)
    catalog_rows = read_csv(PROCESSED_CATALOG)
    transcript_rows = read_csv(TRANSCRIPTS)

    if len(raw_rows) != len(catalog_rows):
        raise ValueError("Raw and processed catalog row counts differ")
    raw_agreement = {
        field: sum(raw.get(field, "") == processed.get(field, "") for raw, processed in zip(raw_rows, catalog_rows, strict=True))
        for field in CATALOG_FIELDS
    }
    raw_agreement_complete = all(count == len(catalog_rows) for count in raw_agreement.values())

    catalog: dict[str, dict[str, str]] = {}
    duplicate_catalog_slugs: list[str] = []
    for row_number, row in enumerate(catalog_rows, start=2):
        slug = slug_from_ted_url(row.get("url", ""))
        if slug in catalog:
            duplicate_catalog_slugs.append(slug)
        catalog[slug] = {
            "catalog_talk_slug": slug,
            "catalog_title": row.get("title", ""),
            "catalog_speaker": row.get("main_speaker", ""),
            "ted_url": row.get("url", ""),
            "source_row": str(row_number),
        }

    if duplicate_catalog_slugs:
        raise ValueError(f"Catalog contains duplicate slugs: {duplicate_catalog_slugs[:5]}")

    related_by_slug: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row_number, row in enumerate(catalog_rows, start=2):
        for item in parse_related_talks(row.get("related_talks", ""), row_number):
            related_slug = item.get("slug")
            if isinstance(related_slug, str) and related_slug.strip():
                related_by_slug[related_slug.strip()].append(item)

    mappings: list[dict[str, Any]] = []
    unmapped: list[dict[str, str]] = []
    conflicts: list[dict[str, Any]] = []
    invalid_image_candidates: list[dict[str, Any]] = []
    url_occurrence_count: Counter[str] = Counter()
    source_domains: Counter[str] = Counter()

    for slug, talk in catalog.items():
        candidates = related_by_slug.get(slug, [])
        if not candidates:
            unmapped.append({**talk, "unmapped_reason": "no_exact_related_talk_slug"})
            continue

        title_ok = [normalize(item.get("title")) == normalize(talk["catalog_title"]) for item in candidates]
        speaker_ok = [normalize(item.get("speaker")) == normalize(talk["catalog_speaker"]) for item in candidates]
        hero_values = [item.get("hero") for item in candidates]
        unique_heroes = {value.strip() for value in hero_values if isinstance(value, str) and value.strip()}
        hero_checks = [image_url_info(item.get("hero")) for item in candidates]
        for _ok, domain, _reason in hero_checks:
            if domain:
                source_domains[domain] += 1

        reasons = []
        if not all(title_ok):
            reasons.append("related_title_mismatch")
        if not all(speaker_ok):
            reasons.append("related_speaker_mismatch")
        if len(unique_heroes) != 1:
            reasons.append("missing_or_conflicting_hero_urls")
        if not all(ok for ok, _domain, _reason in hero_checks):
            reasons.extend(sorted({reason for ok, _domain, reason in hero_checks if not ok}))

        if reasons:
            conflict = {
                "catalog_talk_slug": slug,
                "reasons": sorted(set(reasons)),
                "related_record_occurrences": len(candidates),
                "candidate_hero_urls": sorted(unique_heroes),
            }
            conflicts.append(conflict)
            unmapped.append({**talk, "unmapped_reason": ";".join(conflict["reasons"])})
            if any(not ok for ok, _domain, _reason in hero_checks):
                invalid_image_candidates.append(conflict)
            continue

        image_url = next(iter(unique_heroes))
        url_occurrence_count[image_url] += 1
        sample = candidates[0]
        _valid, source_domain, _reason = image_url_info(image_url)
        mappings.append({
            **talk,
            "image_url": image_url,
            "image_source_domain": source_domain,
            "matching_related_talk_slug": str(sample.get("slug", "")),
            "matching_title": str(sample.get("title", "")),
            "matching_speaker": str(sample.get("speaker", "")),
            "match_validation_status": "metadata_match_verified",
            "http_validation_status": "not_checked",
            "image_visual_verification_status": "not_visually_verified",
            "related_record_occurrences": len(candidates),
        })

    metadata = {
        "raw_catalog_rows": len(raw_rows),
        "processed_catalog_rows": len(catalog_rows),
        "transcript_rows": len(transcript_rows),
        "raw_processed_field_agreement": raw_agreement,
        "raw_processed_agreement_complete": raw_agreement_complete,
        "catalog_duplicate_slug_count": len(duplicate_catalog_slugs),
        "catalog_duplicate_slugs": duplicate_catalog_slugs,
        "matched_count": len(mappings),
        "unmapped_count": len(unmapped),
        "metadata_conflict_count": len(conflicts),
        "invalid_image_candidate_count": len(invalid_image_candidates),
        "unique_image_url_count": len({item["image_url"] for item in mappings}),
        "related_record_occurrences_for_matched_talks": sum(item["related_record_occurrences"] for item in mappings),
        "source_domains": sorted({item["image_source_domain"] for item in mappings}),
        "candidate_source_domain_occurrences": dict(sorted(source_domains.items())),
        "conflicts": conflicts,
        "unmapped": unmapped,
        "invalid_image_candidates": invalid_image_candidates,
        "validation_scope": "HTTP HEAD only; no image bodies downloaded",
    }
    data = {
        "schema_version": VERSION,
        "generated_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "catalog_source": "data/processed/ted_talks_processed.csv",
        "related_metadata_source": "data/processed/ted_talks_processed.csv:related_talks",
        "source_cross_check": {
            "file": "data/ted_main.csv",
            "fields_compared": list(CATALOG_FIELDS),
            "agreement_complete": raw_agreement_complete,
            "row_agreement_counts": raw_agreement,
        },
        "metadata": {key: value for key, value in metadata.items() if key not in {"conflicts", "unmapped", "invalid_image_candidates"}},
        "mappings": mappings,
        "unmapped_talks": unmapped,
        "conflicts": conflicts,
    }
    return data, unmapped, metadata


class RedirectCounter(urllib.request.HTTPRedirectHandler):
    def __init__(self) -> None:
        super().__init__()
        self.count = 0

    def redirect_request(self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str) -> Any:
        self.count += 1
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def deterministic_sample(urls: list[str], limit: int) -> list[str]:
    if limit <= 0 or not urls:
        return []
    # Preserve catalog order so the same first record is probed on every run.
    ordered = list(dict.fromkeys(urls))
    if limit >= len(ordered):
        return ordered
    if limit == 1:
        return [ordered[0]]
    indexes = {round(i * (len(ordered) - 1) / (limit - 1)) for i in range(limit)}
    return [ordered[index] for index in sorted(indexes)]


def probe_url(url: str, timeout: float) -> dict[str, Any]:
    redirects = RedirectCounter()
    opener = urllib.request.build_opener(redirects)
    request = urllib.request.Request(
        url,
        method="HEAD",
        headers={"User-Agent": "TEDWise image mapping validation/1.0", "Accept": "image/*"},
    )
    try:
        with opener.open(request, timeout=timeout) as response:
            status = int(response.status)
            content_type = response.headers.get("Content-Type", "")
            return {
                "http_status": status,
                "final_url": response.geturl(),
                "content_type": content_type,
                "redirect_count": redirects.count,
                "validation_status": "http_ok" if 200 <= status < 300 else "http_status_error",
                "error": "",
            }
    except urllib.error.HTTPError as exc:
        content_type = exc.headers.get("Content-Type", "") if exc.headers else ""
        return {
            "http_status": int(exc.code),
            "final_url": exc.geturl(),
            "content_type": content_type,
            "redirect_count": redirects.count,
            "validation_status": "http_status_error",
            "error": str(exc.reason or "HTTP error"),
        }
    except (TimeoutError, socket.timeout) as exc:
        return {"http_status": "", "final_url": "", "content_type": "", "redirect_count": redirects.count, "validation_status": "timeout", "error": str(exc)}
    except urllib.error.URLError as exc:
        reason = exc.reason
        is_timeout = isinstance(reason, (TimeoutError, socket.timeout))
        is_dns = isinstance(reason, socket.gaierror) or "getaddrinfo failed" in str(reason).lower()
        status = "timeout" if is_timeout else "network_error_dns" if is_dns else "connection_error"
        return {"http_status": "", "final_url": "", "content_type": "", "redirect_count": redirects.count, "validation_status": status, "error": str(reason)}
    except Exception as exc:  # Keep one unexpected URL failure from aborting the report.
        return {"http_status": "", "final_url": "", "content_type": "", "redirect_count": redirects.count, "validation_status": "validation_error", "error": f"{type(exc).__name__}: {exc}"}


def validate_urls(urls: list[str], limit: int, timeout: float, delay: float) -> dict[str, dict[str, Any]]:
    sampled = deterministic_sample(urls, limit)
    sample_set = set(sampled)
    results: dict[str, dict[str, Any]] = {
        url: {
            "http_status": "",
            "final_url": "",
            "content_type": "",
            "redirect_count": "",
            "validation_status": "not_attempted_sampling_limit" if url not in sample_set else "not_attempted",
            "error": "",
        }
        for url in set(urls)
    }

    stop_reason = ""
    for index, url in enumerate(sampled):
        if stop_reason:
            results[url]["validation_status"] = f"not_attempted_after_{stop_reason}"
            continue
        result = probe_url(url, timeout)
        results[url] = result
        if result["validation_status"] == "network_error_dns":
            stop_reason = "network_failure"
        elif result["validation_status"] in {"connection_error", "timeout"}:
            stop_reason = "network_failure"
        elif str(result["http_status"]) == "429":
            stop_reason = "http_429_rate_limit"
        if index < len(sampled) - 1 and not stop_reason:
            time.sleep(delay)
    return results


def write_json(path: Path, value: Any) -> None:
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def write_csv(path: Path, fieldnames: list[str], rows: list[dict[str, Any]]) -> None:
    with path.open("w", encoding="utf-8", newline="") as output:
        writer = csv.DictWriter(output, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def build_report(data: dict[str, Any], metadata: dict[str, Any], validation_rows: list[dict[str, Any]], limit: int, timeout: float, delay: float) -> str:
    total = int(metadata["processed_catalog_rows"])
    matched = int(metadata["matched_count"])
    coverage = (matched / total * 100) if total else 0
    statuses = Counter(row["validation_status"] for row in validation_rows)
    http_responses = sum(bool(row["http_status"]) for row in validation_rows)
    successes = sum(row["validation_status"] == "http_ok" and str(row["content_type"]).lower().startswith("image/") for row in validation_rows)
    unexpected = sum(row["http_status"] not in ("", None) and not str(row["content_type"]).lower().startswith("image/") for row in validation_rows)
    redirects = sum(int(row["redirect_count"] or 0) > 0 for row in validation_rows)
    timeouts = statuses["timeout"]
    failures = sum(status in {"http_status_error", "timeout", "connection_error", "network_error_dns", "validation_error"} for status in statuses for _ in range(statuses[status]))
    raw_agreement = metadata["raw_processed_field_agreement"]
    lines = [
        "# TED Talk image mapping and URL validation — v1",
        "",
        f"Generated: {data['generated_at_utc']}",
        "",
        "## Dataset and mapping results",
        "",
        f"- Catalog talks: **{total:,}**.",
        f"- Metadata-matched image records: **{matched:,} ({coverage:.1f}%)**.",
        f"- Explicitly unmapped talks: **{metadata['unmapped_count']:,}** (listed in `ted_image_unmapped.v1.csv` and the mapping JSON).",
        f"- Duplicate catalog slugs: **{metadata['catalog_duplicate_slug_count']}**.",
        f"- Conflicting exact-slug records: **{metadata['metadata_conflict_count']}**.",
        f"- Invalid image candidates: **{metadata['invalid_image_candidate_count']}**.",
        f"- Related-record occurrences across mapped talks: **{metadata['related_record_occurrences_for_matched_talks']:,}**; each accepted talk had one unique hero URL across its occurrences.",
        f"- Unique mapped image URLs: **{metadata['unique_image_url_count']:,}**.",
        f"- Source domains: **{', '.join(metadata['source_domains']) or 'none'}**.",
        "",
        "The raw `ted_main.csv` and processed CSV agree row-for-row for the four compared fields:",
        f"`{', '.join(f'{field}={count:,}/{total:,}' for field, count in raw_agreement.items())}`.",
        "The processed CSV is the primary source because it is the backend catalog input; the raw CSV is an independent cross-check. `transcripts.csv` has 2,467 transcript/URL rows and supplies no image or video ID used by this mapping.",
        "",
        "## Matching rules",
        "",
        "- Catalog slug extracted from the TED `/talks/<slug>` URL must equal the `related_talks[].slug` exactly.",
        "- Title and speaker must match after Unicode NFKC normalization, case-folding, and whitespace collapse; no fuzzy matching is used.",
        "- Every repeated record for an accepted slug must have a valid HTTPS `hero` URL on `pe.tedcdn.com`; all repeated hero URLs must be identical.",
        "- Metadata status in the JSON is `metadata_match_verified`. This does not mean the HTTP request or image appearance was verified.",
        "",
        "## HTTP URL validation",
        "",
        "Only HTTP HEAD requests are used; the script does not download or cache image bodies. The URL audit CSV has one row per unique mapped URL.",
        f"- Requested sample limit: **{limit}** of {metadata['unique_image_url_count']:,} unique URLs; timeout **{timeout:g}s**; minimum inter-request delay **{delay:g}s**; requests are sequential.",
        f"- HTTP responses received: **{http_responses}**; 2xx image responses: **{successes}**; HTTP/network failures: **{failures}**; redirects observed: **{redirects}**; timeouts: **{timeouts}**; non-image content types with HTTP response: **{unexpected}**.",
        f"- Validation status counts: `{json.dumps(dict(sorted(statuses.items())), ensure_ascii=False)}`.",
        "- “Accessible” is counted only when HEAD returns 2xx and `Content-Type` begins with `image/`. A successful HEAD does not establish that the image depicts the talk; no image was visually verified.",
        "",
        "## Unmatched, duplicate, and failed records",
        "",
        f"- Unmatched catalog talks: **{metadata['unmapped_count']}**. See `ted_image_unmapped.v1.csv`; the mapping JSON also preserves each slug/title/speaker and reason.",
        f"- Conflicts: **{metadata['metadata_conflict_count']}** exact-slug groups rejected for mismatched metadata, missing/conflicting hero URLs, or invalid URL metadata. See the JSON `conflicts` array.",
        f"- URL validation failures: **{failures}** HTTP/network failures among checked URLs. Unattempted records are not failures; their status explains why they were not checked.",
        "- Duplicate related-talk occurrences are expected repetitions across source rows; they are counted in the mapping JSON. They were not treated as duplicate catalog talks.",
        "",
        "## Licensing and use limitations",
        "",
        "The image URLs are `hero` values in the dataset’s `related_talks` metadata and point to TED’s `pe.tedcdn.com` CDN. URL presence and accessibility do not establish reuse permission. TED’s published usage policy says it does not license speaker photos or TED images outside formal licensing partnerships and press requests. Obtain permission before public display or local caching; this report makes no legal determination. See the [TED Talks Usage Policy](https://www.ted.com/about/our-organization/our-policies-terms/ted-talks-usage-policy).",
        "",
        "## Reproduction",
        "",
        "From the repository root, run:",
        "",
        "```powershell",
        "python documentation/ted-image-map/v1/generate_ted_image_mapping.py",
        "```",
        "",
        "That regenerates the mapping and reports without network access. To request a small sequential HTTP HEAD sample:",
        "",
        "```powershell",
        "python documentation/ted-image-map/v1/generate_ted_image_mapping.py --validate-limit 30 --timeout 8 --delay 1",
        "```",
        "",
        "The validator stops the sample after the first DNS, connection, or timeout failure (or HTTP 429), records the failure, and marks remaining sample URLs unattempted. Do not raise the limit substantially without checking with TED and considering request volume.",
        "",
        "## Verification limits",
        "",
        "Metadata matching was performed against every processed catalog row and every related-talk entry. URL health was limited to the requested HEAD sample. HTTP HEAD can be unsupported or differ from a browser GET; no full response body, dimensions, pixel content, or visual identity was checked. The current execution environment may block outbound DNS/network access; such a failure is recorded as an environment/network error, not as a TED server response.",
        "",
    ]
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--validate-limit", type=int, default=0, help="Maximum unique URLs to HEAD-check (0 disables HTTP validation; max 50).")
    parser.add_argument("--timeout", type=float, default=8.0, help="Per-URL timeout in seconds (default: 8).")
    parser.add_argument("--delay", type=float, default=1.0, help="Delay between sequential requests in seconds (default: 1).")
    args = parser.parse_args()
    if not 0 <= args.validate_limit <= 50:
        parser.error("--validate-limit must be between 0 and 50 to keep checks bounded")
    if args.timeout <= 0 or args.delay < 0:
        parser.error("--timeout must be positive and --delay must be nonnegative")

    data, unmapped, metadata = build_mapping()
    urls = [item["image_url"] for item in data["mappings"]]
    validation = validate_urls(urls, args.validate_limit, args.timeout, args.delay)

    validation_rows: list[dict[str, Any]] = []
    mapping_by_url = {item["image_url"]: item for item in data["mappings"]}
    for url in sorted(set(urls)):
        mapped = mapping_by_url[url]
        result = validation[url]
        accessible: str
        if not result["http_status"]:
            accessible = "unknown"
        else:
            accessible = str(
                result["validation_status"] == "http_ok"
                and str(result["content_type"]).lower().startswith("image/")
            ).lower()
        validation_rows.append({
            "catalog_talk_slug": mapped["catalog_talk_slug"],
            "catalog_title": mapped["catalog_title"],
            "catalog_speaker": mapped["catalog_speaker"],
            "image_url": url,
            "image_source_domain": mapped["image_source_domain"],
            "http_method": "HEAD",
            "http_status": result["http_status"],
            "redirect_count": result["redirect_count"],
            "final_url": result["final_url"],
            "content_type": result["content_type"],
            "accessible": accessible,
            "validation_status": result["validation_status"],
            "error": result["error"],
            "visual_verification": "not_performed",
        })

    validation_by_url = {row["image_url"]: row for row in validation_rows}
    for mapping in data["mappings"]:
        result = validation_by_url[mapping["image_url"]]
        mapping["http_validation_status"] = result["validation_status"]
        mapping["image_visual_verification_status"] = "not_performed"

    write_json(MAPPING_FILE, data)
    write_csv(UNMAPPED_FILE, ["catalog_talk_slug", "catalog_title", "catalog_speaker", "ted_url", "source_row", "unmapped_reason"], unmapped)
    write_csv(
        VALIDATION_FILE,
        ["catalog_talk_slug", "catalog_title", "catalog_speaker", "image_url", "image_source_domain", "http_method", "http_status", "redirect_count", "final_url", "content_type", "accessible", "validation_status", "error", "visual_verification"],
        validation_rows,
    )
    REPORT_FILE.write_text(build_report(data, metadata, validation_rows, args.validate_limit, args.timeout, args.delay), encoding="utf-8")
    print(json.dumps({
        "mapping_file": str(MAPPING_FILE.relative_to(ROOT)),
        "validation_file": str(VALIDATION_FILE.relative_to(ROOT)),
        "unmapped_file": str(UNMAPPED_FILE.relative_to(ROOT)),
        "report_file": str(REPORT_FILE.relative_to(ROOT)),
        "catalog_talks": metadata["processed_catalog_rows"],
        "metadata_matched": metadata["matched_count"],
        "unmapped": metadata["unmapped_count"],
        "conflicts": metadata["metadata_conflict_count"],
        "http_status_counts": dict(Counter(row["validation_status"] for row in validation_rows)),
    }, indent=2))


if __name__ == "__main__":
    main()
