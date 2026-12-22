from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class MovieCreate(BaseModel):
    slug: str = Field(..., min_length=2, max_length=140, pattern=r"^[a-z0-9-]+$")
    title: str = Field(..., min_length=1, max_length=200)
    year: int = Field(..., ge=1888, le=2100)
    genre: str = Field(..., min_length=1, max_length=60)
    genres: list[str] = Field(default_factory=list)
    rating: float = Field(..., ge=0.0, le=10.0)
    runtime: str = Field(..., min_length=1, max_length=40)
    director: str = Field(..., min_length=1, max_length=140)
    cast: list[str] = Field(default_factory=list)
    language: str = Field(default="English", max_length=60)
    moods: list[str] = Field(default_factory=list)
    tagline: str = Field(default="", max_length=300)
    synopsis: str = Field(..., min_length=10)
    featured: bool = False
    trending: bool = False
    tmdb_id: int | None = Field(default=None, gt=0)
    poster_url: str | None = Field(default=None, max_length=500)
    backdrop_url: str | None = Field(default=None, max_length=500)
    release_date: str | None = Field(default=None, max_length=20)
    poster_theme: dict = Field(default_factory=dict)


class MovieOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    title: str
    year: int
    genre: str
    genres: list[str]
    rating: float
    runtime: str
    director: str
    cast: list[str]
    language: str
    moods: list[str]
    tagline: str
    synopsis: str
    featured: bool
    trending: bool
    tmdb_id: int | None = None
    poster_url: str | None = None
    backdrop_url: str | None = None
    release_date: str | None = None
    trailer_youtube_key: str | None = None
    trailer_name: str | None = None
    trailer_official: bool | None = None
    tmdb_synced_at: datetime | None = None
    poster_theme: dict
    created_at: datetime


class MovieListResponse(BaseModel):
    items: list[MovieOut]
    total: int


class MovieVideoOut(BaseModel):
    youtube_key: str
    name: str
    site: str = "YouTube"
    type: str = "Trailer"
    official: bool = False
    size: int | None = None
    published_at: str | None = None
    embed_url: str


class MovieDetailResponse(BaseModel):
    movie: MovieOut
    similar_movies: list[MovieOut]
    videos: list[MovieVideoOut] = []


class GenreCountOut(BaseModel):
    name: str
    count: int
