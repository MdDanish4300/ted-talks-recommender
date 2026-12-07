"""Lazy PostgreSQL engine and session-factory configuration."""

from pydantic import SecretStr
from sqlalchemy import create_engine as sqlalchemy_create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings


def create_database_engine(database_url: SecretStr | None = None) -> Engine:
    """Build an engine without opening a connection to PostgreSQL."""

    configured_url = database_url or settings.database_url
    if configured_url is None:
        raise RuntimeError("TEDWISE_DATABASE_URL is required for PostgreSQL access")

    return sqlalchemy_create_engine(
        configured_url.get_secret_value(),
        pool_pre_ping=True,
    )


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    """Create request-scoped SQLAlchemy sessions for the supplied engine."""

    return sessionmaker(
        bind=engine,
        autoflush=False,
        expire_on_commit=False,
    )
