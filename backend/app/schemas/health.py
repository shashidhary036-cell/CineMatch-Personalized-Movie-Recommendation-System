from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Health-check API payload."""

    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str
    database: str
    timestamp: datetime
