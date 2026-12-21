from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.movie import MovieOut


class WatchlistAddRequest(BaseModel):
    movie_id: int = Field(..., gt=0)


class WatchlistItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    movie_id: int
    added_at: datetime
    movie: MovieOut


class WatchlistResponse(BaseModel):
    items: list[WatchlistItemOut]
    total: int
