from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.schemas.health import HealthResponse, ReadinessChecks, ReadinessResponse


router = APIRouter(tags=["health"])


@router.get("/health/live", response_model=HealthResponse)
def live() -> HealthResponse:
    return HealthResponse()


@router.get("/health/ready", response_model=ReadinessResponse)
def ready(request: Request) -> ReadinessResponse | JSONResponse:
    state = request.app.state.readiness
    payload = ReadinessResponse(
        status="ready" if state["ready"] else "not_ready",
        checks=ReadinessChecks(**state["checks"]),
        artifact_version=state.get("artifact_version"),
        catalog_rows=state.get("catalog_rows"),
    )
    if not state["ready"]:
        return JSONResponse(status_code=503, content=payload.model_dump(exclude_none=True))
    return payload
