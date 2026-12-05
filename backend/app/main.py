import logging
from contextlib import asynccontextmanager
from typing import Callable

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session, sessionmaker

from app.api.health import router as health_router
from app.api.recommendations import router as recommendations_router
from app.api.talks import router as talks_router
from app.core.config import Settings, settings
from app.core.database import create_database_engine, create_session_factory
from app.runtime import RuntimeResources, load_runtime_resources
from app.services.recommendations import RecommendationService


logger = logging.getLogger("tedwise.backend")
FAILED_CHECKS = {
    "catalog": "failed",
    "manifest": "failed",
    "vectorizer": "failed",
    "tfidf_matrix": "failed",
    "similarity_matrix": "failed",
}


def create_app(
    app_settings: Settings = settings,
    resource_loader: Callable[..., RuntimeResources] = load_runtime_resources,
    session_factory_override: sessionmaker[Session] | None = None,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        database_engine = None
        if session_factory_override is not None:
            app.state.session_factory = session_factory_override
        elif app_settings.database_url is not None:
            database_engine = create_database_engine(app_settings.database_url)
            app.state.session_factory = create_session_factory(database_engine)
        else:
            app.state.session_factory = None

        app.state.readiness = {
            "ready": False,
            "checks": dict(FAILED_CHECKS),
            "artifact_version": None,
            "catalog_rows": None,
        }
        app.state.recommendation_service = None

        def mark_check(name: str, value: str = "ok") -> None:
            app.state.readiness["checks"][name] = value

        try:
            resources = resource_loader(app_settings, mark_check)
            app.state.resources = resources
            if isinstance(resources, RuntimeResources):
                app.state.recommendation_service = RecommendationService(resources)
            app.state.readiness = {
                "ready": True,
                "checks": {key: "ok" for key in FAILED_CHECKS},
                "artifact_version": resources.artifacts.manifest.artifact_version,
                "catalog_rows": len(resources.catalog.talks),
            }
        except Exception:
            app.state.resources = None
            app.state.recommendation_service = None
            logger.exception("Backend resources failed startup validation")
        try:
            yield
        finally:
            if database_engine is not None:
                database_engine.dispose()

    application = FastAPI(
        title="TEDWise API",
        version="0.1.0",
        lifespan=lifespan,
    )
    application.include_router(health_router)
    application.include_router(talks_router)
    application.include_router(recommendations_router)
    if app_settings.cors_origins:
        application.add_middleware(
            CORSMiddleware,
            allow_origins=app_settings.cors_origins,
            allow_credentials=False,
            allow_methods=["GET", "POST"],
            allow_headers=["Accept", "Content-Type"],
        )
    return application


app = create_app()
