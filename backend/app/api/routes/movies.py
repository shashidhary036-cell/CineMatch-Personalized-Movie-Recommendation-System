from collections import Counter

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.database import get_db
from app.models import Movie, User
from app.schemas.movie import (
    GenreCountOut,
    MovieCreate,
    MovieDetailResponse,
    MovieListResponse,
    MovieOut,
    MovieVideoOut,
)
from app.services.recommendation_service import get_similar_movies_for_movie
from app.services.tmdb_service import tmdb_service

router = APIRouter(prefix="/movies", tags=["Movies"])


def _matches_decade(year: int, decade: str) -> bool:
    if not decade.endswith("s"):
        return True
    try:
        start = int(decade[:-1])
        return start <= year < start + 10
    except ValueError:
        return True


def _resolve_movie_by_identifier(db: Session, movie_identifier: str) -> Movie | None:
    movie: Movie | None = None
    if movie_identifier.isdigit():
        movie = db.get(Movie, int(movie_identifier))
    if movie is None:
        movie = db.scalar(select(Movie).where(Movie.slug == movie_identifier))
    if movie is None and movie_identifier.startswith("tmdb-"):
        raw_tid = movie_identifier[len("tmdb-") :]
        if raw_tid.isdigit():
            tid = int(raw_tid)
            movie = db.scalar(select(Movie).where(Movie.tmdb_id == tid))
            if movie is None and tmdb_service.is_configured:
                try:
                    movie, _ = tmdb_service.import_single_movie_by_tmdb_id(db=db, tmdb_id=tid)
                except Exception:
                    return None
    return movie


@router.get("", response_model=MovieListResponse, summary="List, search, and filter movies")
def list_movies(
    search: str | None = Query(
        default=None, description="Search movie title, genre, release year, director, or cast"
    ),
    genre: str | None = Query(default=None, description="Filter by genre name"),
    year: int | None = Query(default=None, ge=1888, le=2100, description="Filter by exact release year"),
    decade: str | None = Query(default=None, description="Filter by decade e.g. 2010s"),
    min_rating: float | None = Query(default=None, ge=0.0, le=10.0),
    featured: bool | None = Query(default=None),
    trending: bool | None = Query(default=None),
    sort_by: str = Query(
        default="rating_desc",
        pattern="^(rating_desc|year_desc|year_asc|title_asc)$",
    ),
    limit: int = Query(default=100, ge=1, le=300),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> MovieListResponse:
    movies = list(db.scalars(select(Movie)).all())

    # Lazily enrich only a bounded batch of un-synced seed movies so large catalogs stay fast
    if tmdb_service.is_configured:
        enriched_now = 0
        for movie in movies:
            if movie.tmdb_synced_at is None and enriched_now < 5:
                if tmdb_service.enrich_movie(db, movie, force=False):
                    enriched_now += 1

    if search and search.strip():
        needle = search.strip().lower()
        movies = [
            m
            for m in movies
            if needle in m.title.lower()
            or needle in str(m.year)
            or (m.release_date and needle in m.release_date.lower())
            or needle in m.director.lower()
            or needle in m.synopsis.lower()
            or any(needle in g.lower() for g in (m.genres or []))
            or any(needle in c.lower() for c in (m.cast or []))
        ]

    if genre and genre.strip() and genre.strip().lower() != "all":
        target_genre = genre.strip().lower()
        movies = [
            m
            for m in movies
            if m.genre.lower() == target_genre
            or any(g.lower() == target_genre for g in (m.genres or []))
        ]

    if year is not None:
        movies = [m for m in movies if m.year == year]

    if decade and decade.strip() and decade.strip().lower() != "all":
        movies = [m for m in movies if _matches_decade(m.year, decade.strip())]

    if min_rating is not None:
        movies = [m for m in movies if m.rating >= min_rating]

    if featured is not None:
        movies = [m for m in movies if m.featured is featured]

    if trending is not None:
        movies = [m for m in movies if m.trending is trending]

    if sort_by == "year_desc":
        movies.sort(key=lambda m: (-m.year, -m.rating))
    elif sort_by == "year_asc":
        movies.sort(key=lambda m: (m.year, -m.rating))
    elif sort_by == "title_asc":
        movies.sort(key=lambda m: m.title.lower())
    else:
        movies.sort(key=lambda m: (-m.rating, -m.year))

    total = len(movies)
    paged = movies[offset : offset + limit]
    return MovieListResponse(
        items=[MovieOut.model_validate(m) for m in paged],
        total=total,
    )


@router.get("/genres", response_model=list[GenreCountOut], summary="List available genres and film counts")
def list_genres(db: Session = Depends(get_db)) -> list[GenreCountOut]:
    movies = db.scalars(select(Movie)).all()
    counts: Counter[str] = Counter()
    for movie in movies:
        for genre in set(movie.genres or [movie.genre]):
            counts[genre] += 1
    return [
        GenreCountOut(name=name, count=count)
        for name, count in counts.most_common()
    ]


@router.get(
    "/{movie_identifier}/similar",
    response_model=list[MovieOut],
    summary="Compute top similar movies using Linear Algebra item cosine similarity",
)
def get_similar_movies(
    movie_identifier: str,
    limit: int = Query(default=5, ge=1, le=20),
    db: Session = Depends(get_db),
) -> list[MovieOut]:
    movie = _resolve_movie_by_identifier(db, movie_identifier)
    if movie is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Movie not found.",
        )
    similar = get_similar_movies_for_movie(db=db, movie_id=movie.id, top_k=limit)
    return [MovieOut.model_validate(m) for m in similar]


@router.get(
    "/{movie_identifier}",
    response_model=MovieDetailResponse,
    summary="View full movie details by numeric ID or slug",
)
def get_movie_details(
    movie_identifier: str,
    db: Session = Depends(get_db),
) -> MovieDetailResponse:
    movie = _resolve_movie_by_identifier(db, movie_identifier)
    if movie is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Movie not found.",
        )

    if tmdb_service.is_configured:
        tmdb_service.enrich_movie(db, movie, force=False)

    similar = get_similar_movies_for_movie(db=db, movie_id=movie.id, top_k=5)
    raw_videos = tmdb_service.get_videos_for_movie(db, movie, force_refresh=False)
    videos = [
        MovieVideoOut(
            youtube_key=v.youtube_key,
            name=v.name,
            site=v.site,
            type=v.type,
            official=v.official,
            size=v.size,
            published_at=v.published_at,
            embed_url=v.embed_url,
        )
        for v in raw_videos
    ]

    return MovieDetailResponse(
        movie=MovieOut.model_validate(movie),
        similar_movies=[MovieOut.model_validate(m) for m in similar],
        videos=videos,
    )


@router.post(
    "",
    response_model=MovieOut,
    status_code=status.HTTP_201_CREATED,
    summary="Store a new movie in the SQLite catalog",
)
def create_movie(
    payload: MovieCreate,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MovieOut:
    existing = db.scalar(select(Movie.id).where(Movie.slug == payload.slug))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A movie with slug '{payload.slug}' already exists.",
        )

    genres = payload.genres if payload.genres else [payload.genre]
    if payload.genre not in genres:
        genres = [payload.genre, *genres]

    movie = Movie(
        slug=payload.slug,
        title=payload.title.strip(),
        year=payload.year,
        genre=payload.genre.strip(),
        genres=genres,
        rating=payload.rating,
        runtime=payload.runtime.strip(),
        director=payload.director.strip(),
        cast=payload.cast,
        language=payload.language.strip(),
        moods=payload.moods,
        tagline=payload.tagline.strip(),
        synopsis=payload.synopsis.strip(),
        featured=payload.featured,
        trending=payload.trending,
        tmdb_id=payload.tmdb_id,
        poster_url=payload.poster_url,
        backdrop_url=payload.backdrop_url,
        release_date=payload.release_date,
        poster_theme=payload.poster_theme
        or {
            "from": "#111326",
            "via": "#1e1b4b",
            "to": "#07070d",
            "accent": "#8b5cf6",
            "glow": "#3b82f6",
            "motif": "beam",
        },
    )
    db.add(movie)
    db.commit()
    db.refresh(movie)

    if tmdb_service.is_configured:
        tmdb_service.enrich_movie(db, movie, force=False)

    return MovieOut.model_validate(movie)
