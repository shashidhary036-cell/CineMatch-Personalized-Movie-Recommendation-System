from collections import OrderedDict
import re

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.routes.movies import _resolve_movie_by_identifier
from app.core.config import settings
from app.db.database import get_db
from app.models import Movie, User
from app.schemas.movie import MovieOut
from app.schemas.tmdb import (
    TMDBCataloguePageResponse,
    TMDBCatalogueSectionPreviewOut,
    TMDBCatalogueSectionsResponse,
    TMDBImportCatalogResponse,
    TMDBImportSingleResponse,
    TMDBSearchItemOut,
    TMDBSearchResponse,
    TMDBStatusResponse,
    TMDBSyncResponse,
    TMDBVideoOut,
    TrailerResponse,
)
from app.services.tmdb_service import (
    CATALOGUE_SECTIONS,
    TMDBRateLimitError,
    TMDBRequestError,
    _resolve_genres_from_ids,
    build_tmdb_image_url,
    tmdb_service,
)

router = APIRouter(prefix="/tmdb", tags=["TMDB"])

ALLOWED_IMAGE_SIZES = {"w185", "w342", "w500", "w780", "w1280"}
SAFE_IMAGE_FILENAME_RE = re.compile(r"^[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$", re.IGNORECASE)
_IMAGE_CACHE: OrderedDict[str, tuple[bytes, str]] = OrderedDict()
_IMAGE_CACHE_MAX_ITEMS = 300


def _fetch_tmdb_image_bytes(target_url: str) -> tuple[bytes, str]:
    """Download raw image bytes and content type from TMDB's image CDN."""
    try:
        with httpx.Client(timeout=settings.tmdb_request_timeout_seconds, follow_redirects=True) as client:
            upstream = client.get(target_url)
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach TMDB image CDN.",
        ) from exc

    if upstream.status_code != 200 or not upstream.content:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND
            if upstream.status_code == 404
            else status.HTTP_502_BAD_GATEWAY,
            detail="TMDB image unavailable.",
        )

    media_type = (upstream.headers.get("content-type") or "image/jpeg").split(";")[0].strip()
    if not media_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unexpected upstream content type.",
        )
    return upstream.content, media_type


@router.get(
    "/image/{size}/{filename}",
    summary="Cached TMDB poster and backdrop image proxy for ISP-resilient delivery",
)
def proxy_tmdb_image(size: str, filename: str) -> Response:
    """Fetch and cache TMDB poster/backdrop images server-side so browsers on ISP-restricted networks load posters reliably."""
    if size not in ALLOWED_IMAGE_SIZES or not SAFE_IMAGE_FILENAME_RE.fullmatch(filename):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid TMDB image size or filename.",
        )

    cache_key = f"{size}/{filename}"
    cached = _IMAGE_CACHE.get(cache_key)
    if cached is not None:
        _IMAGE_CACHE.move_to_end(cache_key)
        content, media_type = cached
        return Response(
            content=content,
            media_type=media_type,
            headers={
                "Cache-Control": "public, max-age=604800, immutable",
                "X-CineMatch-Image-Cache": "HIT",
            },
        )

    base = settings.tmdb_image_base_url.rstrip("/")
    content, media_type = _fetch_tmdb_image_bytes(f"{base}/{size}/{filename}")

    _IMAGE_CACHE[cache_key] = (content, media_type)
    _IMAGE_CACHE.move_to_end(cache_key)
    while len(_IMAGE_CACHE) > _IMAGE_CACHE_MAX_ITEMS:
        _IMAGE_CACHE.popitem(last=False)

    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Cache-Control": "public, max-age=604800, immutable",
            "X-CineMatch-Image-Cache": "MISS",
        },
    )


@router.get(
    "/status",
    response_model=TMDBStatusResponse,
    summary="Check TMDB integration status without exposing credentials",
)
def get_tmdb_status(db: Session = Depends(get_db)) -> TMDBStatusResponse:
    total_movies = db.scalar(select(func.count(Movie.id))) or 0
    cached_movies = (
        db.scalar(select(func.count(Movie.id)).where(Movie.tmdb_synced_at.is_not(None)))
        or 0
    )
    return TMDBStatusResponse(
        configured=tmdb_service.is_configured,
        image_base_url=settings.tmdb_image_base_url,
        cached_movies=cached_movies,
        total_movies=total_movies,
    )


@router.get(
    "/movies/{movie_identifier}/trailer",
    response_model=TrailerResponse,
    summary="Retrieve official YouTube trailer metadata for a movie via TMDB",
)
def get_movie_trailer(
    movie_identifier: str,
    refresh: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> TrailerResponse:
    movie = _resolve_movie_by_identifier(db, movie_identifier)
    if movie is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Movie not found.",
        )

    trailer = tmdb_service.get_trailer_for_movie(db, movie, force_refresh=refresh)
    raw_videos = tmdb_service.get_videos_for_movie(db, movie, force_refresh=refresh)
    video_items = [
        TMDBVideoOut(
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

    if trailer is None and video_items:
        # Only non-trailer/teaser clips exist; keep trailer available=False unless Trailer/Teaser
        playable = next(
            (v for v in video_items if v.type.lower() in {"trailer", "teaser"}),
            None,
        )
        if playable is not None:
            return TrailerResponse(
                movie_id=movie.id,
                title=movie.title,
                available=True,
                youtube_key=playable.youtube_key,
                embed_url=playable.embed_url,
                name=playable.name,
                official=playable.official,
                video_type=playable.type,
                message=(
                    f"Official {playable.type.lower()} available."
                    if playable.official
                    else f"{playable.type} available."
                ),
                videos=video_items,
            )

    if trailer is None:
        return TrailerResponse(
            movie_id=movie.id,
            title=movie.title,
            available=False,
            youtube_key=None,
            embed_url=None,
            name=None,
            official=None,
            video_type=None,
            message="Trailer currently unavailable.",
            videos=video_items,
        )

    matched_video = next((v for v in video_items if v.youtube_key == trailer.youtube_key), None)
    resolved_type = matched_video.type if matched_video else trailer.video_type

    return TrailerResponse(
        movie_id=movie.id,
        title=movie.title,
        available=True,
        youtube_key=trailer.youtube_key,
        embed_url=trailer.embed_url,
        name=trailer.name,
        official=trailer.official,
        video_type=resolved_type,
        message=(
            f"Official {resolved_type.lower()} available."
            if trailer.official
            else f"{resolved_type} available."
        ),
        videos=video_items,
    )


@router.post(
    "/sync",
    response_model=TMDBSyncResponse,
    summary="Sync and cache TMDB metadata for catalog movies in SQLite",
)
def sync_catalog_with_tmdb(
    force: bool = Query(default=False),
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TMDBSyncResponse:
    movies = list(db.scalars(select(Movie).order_by(Movie.id)).all())
    if not tmdb_service.is_configured:
        return TMDBSyncResponse(
            configured=False,
            synced_count=0,
            skipped_count=len(movies),
            total_movies=len(movies),
        )

    synced = 0
    skipped = 0
    for movie in movies:
        if tmdb_service.enrich_movie(db, movie, force=force):
            synced += 1
        else:
            skipped += 1

    return TMDBSyncResponse(
        configured=True,
        synced_count=synced,
        skipped_count=skipped,
        total_movies=len(movies),
    )


@router.post(
    "/import-catalog",
    response_model=TMDBImportCatalogResponse,
    summary="Import diverse real movies from TMDB into the catalog without overwriting existing rows",
)
def import_tmdb_catalog(
    target_count: int = Query(default=200, ge=20, le=300),
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TMDBImportCatalogResponse:
    if not tmdb_service.is_configured:
        total = db.scalar(select(func.count(Movie.id))) or 0
        return TMDBImportCatalogResponse(
            configured=False,
            imported_count=0,
            skipped_count=0,
            total_movies=total,
        )

    imported, skipped, total_movies = tmdb_service.import_catalog_from_tmdb(
        db=db,
        target_count=target_count,
    )
    return TMDBImportCatalogResponse(
        configured=True,
        imported_count=imported,
        skipped_count=skipped,
        total_movies=total_movies,
    )


@router.post(
    "/import/{tmdb_id}",
    response_model=TMDBImportSingleResponse,
    summary="Import a single movie from TMDB into the CineMatch catalog by TMDB ID",
)
def import_single_tmdb_movie(
    tmdb_id: int,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TMDBImportSingleResponse:
    if not tmdb_service.is_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="TMDB API credentials are not configured on the backend.",
        )

    try:
        movie, created = tmdb_service.import_single_movie_by_tmdb_id(db=db, tmdb_id=tmdb_id)
    except TMDBRateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        ) from exc
    except TMDBRequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return TMDBImportSingleResponse(
        created=created,
        movie=MovieOut.model_validate(movie),
    )


def _format_tmdb_items(
    raw_items: list[dict],
    existing_by_tmdb_id: dict[int, str],
    limit: int | None = None,
) -> list[TMDBSearchItemOut]:
    """Deduplicate TMDB movie items by tmdb_id and normalize metadata with graceful fallbacks."""
    formatted: list[TMDBSearchItemOut] = []
    seen_ids: set[int] = set()
    for item in raw_items:
        raw_id = item.get("id")
        if raw_id is None:
            continue
        tid = int(raw_id)
        if tid in seen_ids:
            continue
        title = str(item.get("title") or item.get("original_title") or "").strip()
        if not title:
            continue
        seen_ids.add(tid)

        overview = str(item.get("overview") or "").strip() or "Description currently unavailable."
        release = str(item.get("release_date") or "").strip() or None
        parsed_year = (
            int(release[:4]) if release and len(release) >= 4 and release[:4].isdigit() else None
        )
        vote = item.get("vote_average")
        primary_genre, genres_list = _resolve_genres_from_ids(item.get("genre_ids"))
        local_slug = existing_by_tmdb_id.get(tid)

        formatted.append(
            TMDBSearchItemOut(
                tmdb_id=tid,
                title=title,
                overview=overview,
                release_date=release,
                year=parsed_year,
                rating=round(float(vote), 1) if isinstance(vote, (int, float)) and vote > 0 else None,
                genre=primary_genre,
                genres=genres_list,
                poster_url=build_tmdb_image_url(item.get("poster_path"), size="w342"),
                backdrop_url=build_tmdb_image_url(item.get("backdrop_path"), size="w1280"),
                already_in_catalog=local_slug is not None,
                local_slug=local_slug,
            )
        )
        if limit is not None and len(formatted) >= limit:
            break
    return formatted


def _get_existing_tmdb_slug_map(db: Session) -> dict[int, str]:
    rows = db.execute(select(Movie.tmdb_id, Movie.slug).where(Movie.tmdb_id.is_not(None))).all()
    return {int(tid): slug for tid, slug in rows}


@router.get(
    "/catalogue/sections",
    response_model=TMDBCatalogueSectionsResponse,
    summary="Fetch preview rows for all 12 TMDB discovery catalogue sections (cached server-side)",
)
def get_tmdb_catalogue_sections(
    items_per_section: int = Query(default=12, ge=4, le=20),
    db: Session = Depends(get_db),
) -> TMDBCatalogueSectionsResponse:
    if not tmdb_service.is_configured:
        return TMDBCatalogueSectionsResponse(configured=False, sections=[])

    existing_map = _get_existing_tmdb_slug_map(db)
    raw_sections = tmdb_service.fetch_all_catalogue_sections_preview()
    out_sections: list[TMDBCatalogueSectionPreviewOut] = []
    for sec in raw_sections:
        items = _format_tmdb_items(sec["results"], existing_map, limit=items_per_section)
        out_sections.append(
            TMDBCatalogueSectionPreviewOut(
                section=sec["section"],
                title=sec["title"],
                subtitle=sec["subtitle"],
                kind=sec["kind"],
                total_results=sec["total_results"],
                has_more=sec["page"] < sec["total_pages"] or len(sec["results"]) > len(items),
                results=items,
            )
        )
    return TMDBCatalogueSectionsResponse(configured=True, sections=out_sections)


@router.get(
    "/catalogue/{section}",
    response_model=TMDBCataloguePageResponse,
    summary="Fetch a paginated page of any of the 12 TMDB discovery catalogue sections",
)
def get_tmdb_catalogue_page(
    section: str,
    page: int = Query(default=1, ge=1, le=500),
    db: Session = Depends(get_db),
) -> TMDBCataloguePageResponse:
    if section not in CATALOGUE_SECTIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported catalogue section '{section}'. Valid sections: {', '.join(CATALOGUE_SECTIONS.keys())}",
        )

    cfg = CATALOGUE_SECTIONS[section]
    if not tmdb_service.is_configured:
        return TMDBCataloguePageResponse(
            section=section,
            title=cfg["title"],
            subtitle=cfg["subtitle"],
            configured=False,
            page=page,
            total_pages=1,
            total_results=0,
            has_more=False,
            results=[],
        )

    try:
        data = tmdb_service.fetch_catalogue_section_page(section=section, page=page)
    except TMDBRateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        ) from exc
    except TMDBRequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    existing_map = _get_existing_tmdb_slug_map(db)
    items = _format_tmdb_items(data["results"], existing_map)
    return TMDBCataloguePageResponse(
        section=section,
        title=data["title"],
        subtitle=data["subtitle"],
        configured=True,
        page=data["page"],
        total_pages=data["total_pages"],
        total_results=data["total_results"],
        has_more=data["page"] < data["total_pages"],
        results=items,
    )


@router.get(
    "/search",
    response_model=TMDBSearchResponse,
    summary="Search TMDB movies via the backend proxy with pagination",
)
def search_tmdb_movies(
    query: str = Query(..., min_length=1, max_length=120),
    year: int | None = Query(default=None, ge=1888, le=2100),
    page: int = Query(default=1, ge=1, le=500),
    db: Session = Depends(get_db),
) -> TMDBSearchResponse:
    if not tmdb_service.is_configured:
        return TMDBSearchResponse(query=query, configured=False, page=page, total_pages=1, total_results=0, has_more=False, results=[])

    try:
        data = tmdb_service.search_movies_paginated(query=query, year=year, page=page)
    except TMDBRateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        ) from exc
    except TMDBRequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    existing_map = _get_existing_tmdb_slug_map(db)
    formatted = _format_tmdb_items(data["results"], existing_map)
    return TMDBSearchResponse(
        query=query,
        configured=True,
        page=data["page"],
        total_pages=data["total_pages"],
        total_results=data["total_results"],
        has_more=data["page"] < data["total_pages"],
        results=formatted,
    )
