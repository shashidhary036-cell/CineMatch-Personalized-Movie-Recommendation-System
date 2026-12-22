from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.movie import MovieOut


class WatchedAddRequest(BaseModel):
    movie_id: int = Field(..., gt=0)


class WatchedMovieOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    movie_id: int
    watched_at: datetime
    movie: MovieOut


class WatchedListResponse(BaseModel):
    items: list[WatchedMovieOut]
    total: int
