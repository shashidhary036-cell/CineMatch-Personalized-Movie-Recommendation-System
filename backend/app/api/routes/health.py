from datetime import datetime, timezone

from fastapi import APIRouter, Response, status

from app.core.config import settings
from app.db.database import check_database_health
from app.schemas.health import HealthResponse

router = APIRouter(tags=["Health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Service and database health check",
)
def health_check(response: Response) -> HealthResponse:
    """Return API status and live SQLite connectivity."""
    db_ok, db_status = check_database_health()
    if not db_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return HealthResponse(
        status="ok" if db_ok else "degraded",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        database=db_status,
        timestamp=datetime.now(timezone.utc),
    )
