from typing import Literal

from pydantic import BaseModel, ConfigDict


class HealthResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["alive"] = "alive"


class ReadinessChecks(BaseModel):
    model_config = ConfigDict(extra="forbid")

    catalog: Literal["ok", "failed"]
    manifest: Literal["ok", "failed"]
    vectorizer: Literal["ok", "failed"]
    tfidf_matrix: Literal["ok", "failed"]
    similarity_matrix: Literal["ok", "failed"]


class ReadinessResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["ready", "not_ready"]
    checks: ReadinessChecks
    artifact_version: str | None = None
    catalog_rows: int | None = None
