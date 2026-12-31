from app.core.config import Settings
from app.core.database import check_database_health
from app.schemas.health import HealthResponse


def get_health_status(settings: Settings) -> HealthResponse:
    """Compute service and database health without exposing secrets or DSNs."""
    db_status = check_database_health(settings)
    overall_status = "degraded" if db_status == "error" else "ok"
    return HealthResponse(
        status=overall_status,
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        database=db_status,
    )
