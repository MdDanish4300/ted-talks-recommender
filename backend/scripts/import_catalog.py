"""Import the manifest-validated processed TED catalog into PostgreSQL."""

from __future__ import annotations

import sys
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import create_database_engine, create_session_factory  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.services.catalog_import import import_catalog, prepare_catalog_import  # noqa: E402

EXPECTED_REVISION = "cb54d1f6f374"


def main() -> None:
    configured_url = settings.database_url
    if configured_url is None:
        raise RuntimeError("TEDWISE_DATABASE_URL is required for catalog import")
    url = make_url(configured_url.get_secret_value())
    if not (
        url.drivername == "postgresql+psycopg"
        and url.host == "localhost"
        and url.port == 5432
        and url.database == "tedwise_db"
        and url.username == "postgres"
    ):
        raise RuntimeError("Refusing catalog import: configured database target is not the approved local TEDWise database")

    prepared = prepare_catalog_import(settings)
    engine = create_database_engine(configured_url)
    try:
        session_factory = create_session_factory(engine)
        with session_factory.begin() as session:
            revisions = session.execute(text("SELECT version_num FROM alembic_version")).scalars().all()
            if revisions != [EXPECTED_REVISION]:
                raise RuntimeError("Refusing catalog import: database does not have the approved catalog migration")
            result = import_catalog(session, prepared)
        state = "already matches source; no changes" if result.already_imported else "imported"
        print(
            f"Catalog {state}: talks={result.talk_count}, topics={result.topic_count}, "
            f"talk_topics={result.association_count}, fingerprint={prepared.ordered_fingerprint}"
        )
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
