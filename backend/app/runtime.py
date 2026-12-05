from dataclasses import dataclass

from app.core.config import Settings
from app.services.artifacts import LoadedArtifacts, load_artifacts
from app.services.catalog import Catalog, load_catalog


@dataclass(frozen=True, slots=True)
class RuntimeResources:
    catalog: Catalog
    artifacts: LoadedArtifacts


def load_runtime_resources(settings: Settings, mark_check=None) -> RuntimeResources:
    catalog = load_catalog(settings.catalog_path)
    if mark_check is not None:
        mark_check("catalog", "ok")
    artifacts = load_artifacts(settings, catalog, mark_check=mark_check)
    return RuntimeResources(catalog=catalog, artifacts=artifacts)
