"""Shared API dependencies for request-scoped database sessions."""

from collections.abc import Generator

from fastapi import HTTPException, Request
from sqlalchemy.orm import Session, sessionmaker

from app.services.recommendations import RecommendationService


def get_database_session(request: Request) -> Generator[Session, None, None]:
    factory: sessionmaker[Session] | None = getattr(request.app.state, "session_factory", None)
    if factory is None:
        raise HTTPException(status_code=503, detail="Database service is not configured")
    session = factory()
    try:
        yield session
    finally:
        session.close()


def get_recommendation_service(request: Request) -> RecommendationService:
    service = getattr(request.app.state, "recommendation_service", None)
    if service is None:
        raise HTTPException(status_code=503, detail="Recommendation service is not ready")
    return service
