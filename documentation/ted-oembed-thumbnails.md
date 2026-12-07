# TED oEmbed thumbnail pipeline

The collector reads `url` and `title` from `data/processed/ted_talks_processed.csv` and derives the preserved talk ID from the exact `/talks/<slug>` URL. It requests TED's JSON oEmbed endpoint sequentially. It reads only the response metadata and never requests image bytes.

## Files

- `scripts/fetch_ted_thumbnails.py` is the reusable collector.
- `data/ted_talk_thumbnails.v1.csv` contains one row per processed catalog talk with `talk_id`, `slug`, `title`, `url`, `thumbnail_url`, `status`, and `error`.
- `data/ted_talk_thumbnails_report.v1.json` contains counts, run settings, endpoint, and reuse limitation.

Statuses include `success`, `failed`, `missing_thumbnail`, `invalid_url`, `duplicate_url`, and `not_attempted`. Only `success` rows are exposed through FastAPI, and the backend verifies that `talk_id` is the slug extracted from that row's exact canonical URL. Re-running skips successful cached URLs and retries prior failures.

## Run

From the repository root, run a small sequential sample:

```powershell
python scripts/fetch_ted_thumbnails.py --limit 10
```

The default is ten requests, one second apart, with a ten second timeout and two retries for transient/network errors. Increase `--limit` only when the endpoint is reachable and the request volume is acceptable. A complete run can be requested with `--limit 2550`; requests remain sequential and paced. Successful rows are retained on subsequent runs.

## Collection results

The completed collection contains one row for each of the 2,550 catalog talks:

| Result | Count |
| --- | ---: |
| Successful thumbnails | 2,541 |
| Failed requests | 9 |
| Success rate | 99.65% |

All successful rows have a thumbnail URL. The nine failures consist of six HTTP 404 responses, two HTTP 410 responses, and one DNS lookup failure (`getaddrinfo failed`). A failed request has no thumbnail URL and remains eligible for retry by a later collector run.

## API and UI behavior

The existing optional `image` API field is populated from the exact URL mapping for catalog list, detail, and recommendation responses; no database or recommendation artifact changes are needed. The frontend prefers a successful API thumbnail, including for Ken Robinson. If the API has no thumbnail or Ken Robinson's TED thumbnail fails to load, it preserves his attributed Wikimedia image. Other talks use the existing fallback artwork; failed images fall back to category artwork and then the branded fallback.

## Rights and deployment

Permission to display TED thumbnail images remains unresolved. TED's [TED Talks Usage Policy](https://www.ted.com/about/our-organization/our-policies-terms/ted-talks-usage-policy) says TED does not license speaker photos or TED images outside formal licensing partnerships and press requests. Public availability through oEmbed does not grant reuse rights. The pipeline does not download or cache image bytes, but the app displays the returned remote thumbnail URLs. Confirm applicable permission or licensing before using these thumbnails in a deployed app.

The pre-existing `documentation/ted-image-map/v1/ted_image_mapping.v1.json` and frontend Ken Robinson attribution mapping are not overwritten or used as inputs to this pipeline.
