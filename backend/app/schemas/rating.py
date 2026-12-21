from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.movie import MovieOut


class RatingCreate(BaseModel):
    movie_id: int = Field(..., gt=0)
    score: int = Field(..., ge=1, le=5)
    note: str = Field(default="", max_length=1000)


class RatingUpdate(BaseModel):
    score: int = Field(..., ge=1, le=5)
    note: str | None = Field(default=None, max_length=1000)


class RatingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    movie_id: int
    score: int
    note: str
    created_at: datetime
    updated_at: datetime
    movie: MovieOut


class RatingHistoryResponse(BaseModel):
    items: list[RatingOut]
    total_rated: int
    average_score: float | None = None
    five_star_count: int = 0
