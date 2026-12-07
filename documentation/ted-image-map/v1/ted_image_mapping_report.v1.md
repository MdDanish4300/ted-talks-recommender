# TED Talk image mapping and URL validation — v1

Generated: 2026-11-23T13:46:30+00:00

## Dataset and mapping results

- Catalog talks: **2,550**.
- Metadata-matched image records: **2,449 (96.0%)**.
- Explicitly unmapped talks: **101** (listed in `ted_image_unmapped.v1.csv` and the mapping JSON).
- Duplicate catalog slugs: **0**.
- Conflicting exact-slug records: **0**.
- Invalid image candidates: **0**.
- Related-record occurrences across mapped talks: **15,010**; each accepted talk had one unique hero URL across its occurrences.
- Unique mapped image URLs: **2,449**.
- Source domains: **pe.tedcdn.com**.

The raw `ted_main.csv` and processed CSV agree row-for-row for the four compared fields:
`url=2,550/2,550, title=2,550/2,550, main_speaker=2,550/2,550, related_talks=2,550/2,550`.
The processed CSV is the primary source because it is the backend catalog input; the raw CSV is an independent cross-check. `transcripts.csv` has 2,467 transcript/URL rows and supplies no image or video ID used by this mapping.

## Matching rules

- Catalog slug extracted from the TED `/talks/<slug>` URL must equal the `related_talks[].slug` exactly.
- Title and speaker must match after Unicode NFKC normalization, case-folding, and whitespace collapse; no fuzzy matching is used.
- Every repeated record for an accepted slug must have a valid HTTPS `hero` URL on `pe.tedcdn.com`; all repeated hero URLs must be identical.
- Metadata status in the JSON is `metadata_match_verified`. This does not mean the HTTP request or image appearance was verified.

## HTTP URL validation

Only HTTP HEAD requests are used; the script does not download or cache image bodies. The URL audit CSV has one row per unique mapped URL.
- Requested sample limit: **30** of 2,449 unique URLs; timeout **8s**; minimum inter-request delay **1s**; requests are sequential.
- HTTP responses received: **0**; 2xx image responses: **0**; HTTP/network failures: **1**; redirects observed: **0**; timeouts: **0**; non-image content types with HTTP response: **0**.
- Validation status counts: `{"network_error_dns": 1, "not_attempted_after_network_failure": 29, "not_attempted_sampling_limit": 2419}`.
- “Accessible” is counted only when HEAD returns 2xx and `Content-Type` begins with `image/`. A successful HEAD does not establish that the image depicts the talk; no image was visually verified.

## Unmatched, duplicate, and failed records

- Unmatched catalog talks: **101**. See `ted_image_unmapped.v1.csv`; the mapping JSON also preserves each slug/title/speaker and reason.
- Conflicts: **0** exact-slug groups rejected for mismatched metadata, missing/conflicting hero URLs, or invalid URL metadata. See the JSON `conflicts` array.
- URL validation failures: **1** HTTP/network failures among checked URLs. Unattempted records are not failures; their status explains why they were not checked.
- Duplicate related-talk occurrences are expected repetitions across source rows; they are counted in the mapping JSON. They were not treated as duplicate catalog talks.

## Licensing and use limitations

The image URLs are `hero` values in the dataset’s `related_talks` metadata and point to TED’s `pe.tedcdn.com` CDN. URL presence and accessibility do not establish reuse permission. TED’s published usage policy says it does not license speaker photos or TED images outside formal licensing partnerships and press requests. Obtain permission before public display or local caching; this report makes no legal determination. See the [TED Talks Usage Policy](https://www.ted.com/about/our-organization/our-policies-terms/ted-talks-usage-policy).

## Reproduction

From the repository root, run:

```powershell
python documentation/ted-image-map/v1/generate_ted_image_mapping.py
```

That regenerates the mapping and reports without network access. To request a small sequential HTTP HEAD sample:

```powershell
python documentation/ted-image-map/v1/generate_ted_image_mapping.py --validate-limit 30 --timeout 8 --delay 1
```

The validator stops the sample after the first DNS, connection, or timeout failure (or HTTP 429), records the failure, and marks remaining sample URLs unattempted. Do not raise the limit substantially without checking with TED and considering request volume.

## Verification limits

Metadata matching was performed against every processed catalog row and every related-talk entry. URL health was limited to the requested HEAD sample. HTTP HEAD can be unsupported or differ from a browser GET; no full response body, dimensions, pixel content, or visual identity was checked. The current execution environment may block outbound DNS/network access; such a failure is recorded as an environment/network error, not as a TED server response.
