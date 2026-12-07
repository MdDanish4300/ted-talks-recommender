# TEDWise Backend Foundation

This directory contains the Phase 2 FastAPI foundation. It reads the existing TEDWise
catalog and saved TF-IDF artifacts; it does not train models or write to Module 1–5 files.

## Configuration

Copy `.env.example` to `.env` for local overrides. Paths default to the approved files in
the repository root. Configure PostgreSQL with `TEDWISE_DATABASE_URL`; the example uses a
placeholder password and must be replaced locally:

```text
TEDWISE_DATABASE_URL=postgresql+psycopg://postgres:replace_me@localhost:5432/tedwise_db
```

Keep credentials in the ignored `backend/.env` file or environment variables. URL-encode
reserved characters in passwords. `app/core/database.py` provides a lazy SQLAlchemy engine
factory and session factory; creating the engine does not connect to the database. This
foundation does not create tables, run migrations, or import catalog data.

The backend requirements pin SQLAlchemy 2.x, Psycopg 3 with its binary extra, and Alembic.
Install the declared backend requirements with:

```powershell
.\venv\Scripts\python.exe -m pip install -r backend/requirements.txt
```

## Database migrations

Alembic reads `TEDWISE_DATABASE_URL` from the same settings and `backend/.env` configuration
as the application. From the repository root, create a future model-diff revision with:

```powershell
.\venv\Scripts\alembic.exe -c backend/alembic.ini revision --autogenerate -m "describe schema change"
```

Review and edit every generated revision before applying it. Apply reviewed migrations with:

```powershell
.\venv\Scripts\alembic.exe -c backend/alembic.ini upgrade head
```

To reverse one revision, use `downgrade -1` after reviewing its downgrade operations. This
configuration step does not apply migrations to the database.

## Importing the processed catalog

After applying the approved catalog migration, run the importer from the repository root:

```powershell
.\venv\Scripts\python.exe backend\scripts\import_catalog.py
```

The command reads `data/processed/ted_talks_processed.csv` in its existing row order and
validates its SHA-256, row count, ordered TED slugs, and ordered-ID fingerprint against
`backend/artifacts/tfidf-catalog-manifest.v1.json` before opening a database transaction.
It stores `source_order` from each original zero-based CSV row. Topics are deduplicated by
Unicode-normalized, case-folded, whitespace-collapsed `name_key`; the first display spelling
encountered in catalog order is retained in `topics.name`.

Talks, topics, and topic links are inserted in one transaction. A matching existing catalog
is treated as an idempotent no-op. Any partially populated or mismatching catalog causes the
command to stop without changing rows. The importer does not regenerate or modify the CSV,
manifest, recommendation artifacts, notebooks, or Module 1–5 files.

## Catalog manifest

`artifacts/tfidf-catalog-manifest.v1.json` is a pinned, backend-owned mapping from original
CSV row order to normalized TED URL slugs. Create it once with the explicit command below.
The FastAPI startup path only reads and validates this file; it never generates or replaces it.
The generator refuses to overwrite an existing manifest.

```powershell
python scripts/create_catalog_manifest.py
```

## Health endpoints

Run the API from the repository root with Uvicorn's app directory set to `backend`:

```powershell
.\venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend
```

- `GET /health/live` reports whether the process is responding.
- `GET /health/ready` returns 200 only when the catalog, pinned manifest, full-catalog
  vectorizer, sparse TF-IDF matrix, and similarity matrix all pass startup validation.
  Validation failures yield 503 without exposing local paths or artifact details.

## Catalog API

Catalog routes use PostgreSQL queries through request-scoped SQLAlchemy sessions. Search and
filters run in the database; the application loads only the requested page and its topics.

- `GET /api/v1/talks` returns `{items, total, page, page_size, total_pages}`. Each item uses
  the existing frontend-compatible talk fields: `id`, `title`, `speaker`, `description`,
  `topics`, `duration`, `year`, `image`, and `tedUrl`. `image` contains a successful exact-URL
  thumbnail mapping when available, or `null` so the frontend can use fallback artwork.
  Internal `source_order` is not exposed.
- Query parameters: `q` searches title, speaker, and description; repeat `topic` to match any
  selected topic; `speaker` performs a case-insensitive partial match; `sort` accepts
  `relevant`, `alphabetical`, `shortest`, or `longest`; `page` starts at 1; `page_size`
  defaults to 12 and is limited to 100. Ties are resolved by original `source_order`. With
  no search and default `relevant` sorting, the original catalog order is returned.
- `GET /api/v1/talks/{talk_id}` returns one talk with its topic display names, or 404.
- `GET /api/v1/talks/facets` returns deterministic `topics` and `speakers` string arrays.

Invalid pagination, sort, blank search, and blank topic inputs return 422. If no database URL
is configured, catalog routes return 503. The engine is created lazily at application startup;
each route closes its read-only request session after producing the response.

Only trusted, project-owned pickle artifacts may be loaded by this service.

## Production preparation

Start the API from the repository root with the container's `PORT` value:

```sh
python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port "${PORT:-8000}"
```

Set `TEDWISE_DATABASE_URL` to the managed PostgreSQL connection string. Before serving
catalog requests, apply the reviewed Alembic migration and import the pinned catalog using
the commands above. `GET /health/ready` checks the catalog and recommendation artifacts;
use it as the deployment readiness probe, and `/health/live` as the liveness probe.

Package these read-only runtime inputs with the backend release or mount them at the paths
configured by `TEDWISE_*_PATH`: `data/processed/ted_talks_processed.csv`,
`backend/artifacts/tfidf-catalog-manifest.v1.json`, `models/tfidf_vectorizer.pkl`,
`data/processed/features/tfidf_matrix.npz`, and
`data/processed/features/tfidf_similarity.npy`. They are local, untracked workspace files;
they are not included in a source checkout by default. The manifest validates their hashes,
catalog order, and installed scikit-learn version at startup. The current processed CSV is
about 68 MB and the similarity matrix is about 52 MB, so the target must allow the full
artifact set to be packaged or mounted. Recommendation artifacts are immutable runtime inputs;
PostgreSQL is the persistent store for the imported catalog.

For a separately hosted frontend, set `TEDWISE_CORS_ORIGINS` to a JSON array of exact
frontend origins (for example `["https://tedwise.example"]`) and set the frontend build-time
`VITE_TEDWISE_API_URL` to this API's public origin. Leave the CORS list empty when requests
are routed through a same-origin proxy. The API permits only its catalog/recommendation
methods and required JSON headers; it does not enable credentialed cross-origin requests.
No cloud database, hosting provider, domain, secret, or artifact storage has been provisioned
by this repository preparation.
