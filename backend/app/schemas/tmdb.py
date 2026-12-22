from pydantic import BaseModel

from app.schemas.movie import MovieOut


class TMDBStatusResponse(BaseModel):
    configured: bool
    image_base_url: str
    cached_movies: int
    total_movies: int


class TMDBVideoOut(BaseModel):
    youtube_key: str
    name: str
    site: str = "YouTube"
    type: str = "Trailer"
    official: bool = False
    size: int | None = None
    published_at: str | None = None
    embed_url: str


class TrailerResponse(BaseModel):
    movie_id: int
    title: str
    available: bool
    youtube_key: str | None = None
    embed_url: str | None = None
    name: str | None = None
    official: bool | None = None
    video_type: str | None = None
    message: str
    videos: list[TMDBVideoOut] = []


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
    genre: str = "Drama"
    genres: list[str] = []
    poster_url: str | None = None
    backdrop_url: str | None = None
    already_in_catalog: bool = False
    local_slug: str | None = None


class TMDBSearchResponse(BaseModel):
    query: str
    configured: bool
    page: int = 1
    total_pages: int = 1
    total_results: int = 0
    has_more: bool = False
    results: list[TMDBSearchItemOut]


class TMDBCataloguePageResponse(BaseModel):
    section: str
    title: str
    subtitle: str
    configured: bool
    page: int
    total_pages: int
    total_results: int
    has_more: bool
    results: list[TMDBSearchItemOut]


class TMDBCatalogueSectionPreviewOut(BaseModel):
    section: str
    title: str
    subtitle: str
    kind: str
    total_results: int
    has_more: bool
    results: list[TMDBSearchItemOut]


class TMDBCatalogueSectionsResponse(BaseModel):
    configured: bool
    sections: list[TMDBCatalogueSectionPreviewOut]


class TMDBImportSingleResponse(BaseModel):
    created: bool
    movie: MovieOut
