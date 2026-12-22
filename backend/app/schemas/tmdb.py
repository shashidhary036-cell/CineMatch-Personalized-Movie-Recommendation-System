from pydantic import BaseModel

from app.schemas.movie import MovieOut


class TMDBStatusResponse(BaseModel):
    configured: bool
    image_base_url: str
    cached_movies: int
    total_movies: int


class TrailerResponse(BaseModel):
    movie_id: int
    title: str
    available: bool
    youtube_key: str | None = None
    embed_url: str | None = None
    name: str | None = None
    official: bool | None = None
    message: str


class TMDBSyncResponse(BaseModel):
    configured: bool
    synced_count: int
    skipped_count: int
    total_movies: int


class TMDBImportCatalogResponse(BaseModel):
    configured: bool
    imported_count: int
    skipped_count: int
    total_movies: int


class TMDBSearchItemOut(BaseModel):
    tmdb_id: int
    title: str
    overview: str
    release_date: str | None = None
    year: int | None = None
    rating: float | None = None
    poster_url: str | None = None
    backdrop_url: str | None = None
    already_in_catalog: bool = False
    local_slug: str | None = None


class TMDBSearchResponse(BaseModel):
    query: str
    configured: bool
    results: list[TMDBSearchItemOut]


class TMDBImportSingleResponse(BaseModel):
    created: bool
    movie: MovieOut
