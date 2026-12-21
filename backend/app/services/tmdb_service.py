"""Secure backend-only TMDB v3 API client with SQLite & in-memory caching.

Responsibilities:
- Communicates with The Movie Database (TMDB) v3 REST API strictly from FastAPI.
- Never exposes API keys or read access tokens to the frontend or error responses.
- Enriches local SQLite Movie records with official TMDB posters, backdrops,
  descriptions, release dates, genres, runtime, cast, director, ratings, and
  official YouTube trailers.
- Caches responses in SQLite (TTL configurable) + in-memory search cache and
  deduplicates concurrent requests per movie.
- Handles HTTP 429 rate limits, unavailable posters/trailers, and network errors
  gracefully without breaking CineMatch.
"""

from __future__ import annotations

import logging
import re
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Movie

logger = logging.getLogger(__name__)

YOUTUBE_EMBED_TEMPLATE = "https://www.youtube.com/embed/{key}"


@dataclass(frozen=True)
class TrailerInfo:
    """Official or best available YouTube trailer selected from TMDB videos."""

    youtube_key: str
    name: str
    official: bool
    embed_url: str


class TMDBRateLimitError(Exception):
    """Raised internally when TMDB responds with HTTP 429 after retries."""


class TMDBRequestError(Exception):
    """Raised internally on transient TMDB HTTP or network errors."""


def _normalize_title(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()


def build_tmdb_image_url(path: str | None, size: str = "w500") -> str | None:
    """Build a full TMDB image URL for the requested size (e.g., w342, w500, w1280)."""
    if not path or not isinstance(path, str):
        return None
    cleaned = path.strip()
    if not cleaned:
        return None
    if cleaned.startswith("http://") or cleaned.startswith("https://"):
        return cleaned
    if not cleaned.startswith("/"):
        cleaned = f"/{cleaned}"
    base = settings.tmdb_image_base_url.rstrip("/")
    return f"{base}/{size}{cleaned}"


def select_best_youtube_trailer(videos: list[dict[str, Any]]) -> TrailerInfo | None:
    """Select the best YouTube trailer from TMDB `/videos` results.

    Rules:
    - Site must be YouTube.
    - Type must be Trailer.
    - Official = True is strictly prioritized when available.
    - Never fabricates or guesses fake YouTube IDs; returns None if unavailable.
    """
    candidates: list[dict[str, Any]] = []
    for video in videos or []:
        site = str(video.get("site") or "").strip().lower()
        vtype = str(video.get("type") or "").strip().lower()
        key = str(video.get("key") or "").strip()
        if site == "youtube" and vtype == "trailer" and key:
            candidates.append(video)

    if not candidates:
        return None

    candidates.sort(
        key=lambda v: (
            1 if bool(v.get("official")) else 0,
            int(v.get("size") or 0),
            str(v.get("published_at") or ""),
        ),
        reverse=True,
    )
    best = candidates[0]
    key = str(best["key"]).strip()
    return TrailerInfo(
        youtube_key=key,
        name=str(best.get("name") or "Official Trailer").strip(),
        official=bool(best.get("official")),
        embed_url=YOUTUBE_EMBED_TEMPLATE.format(key=key),
    )


class TMDBService:
    """Cached, rate-limit-aware TMDB API service."""

    def __init__(self) -> None:
        self._memory_cache: dict[str, tuple[float, Any]] = {}
        self._cache_lock = threading.Lock()
        self._movie_locks: dict[int, threading.Lock] = {}
        self._movie_locks_guard = threading.Lock()

    def _get_movie_lock(self, movie_id: int) -> threading.Lock:
        with self._movie_locks_guard:
            lock = self._movie_locks.get(movie_id)
            if lock is None:
                lock = threading.Lock()
                self._movie_locks[movie_id] = lock
            return lock

    def clear_memory_cache(self) -> None:
        with self._cache_lock:
            self._memory_cache.clear()

    def _get_cached(self, key: str) -> Any | None:
        now = time.monotonic()
        with self._cache_lock:
            entry = self._memory_cache.get(key)
            if entry is None:
                return None
            expires_at, value = entry
            if now >= expires_at:
                del self._memory_cache[key]
                return None
            return value

    def _set_cached(self, key: str, value: Any, ttl_seconds: float = 900.0) -> None:
        expires_at = time.monotonic() + ttl_seconds
        with self._cache_lock:
            self._memory_cache[key] = (expires_at, value)

    @property
    def is_configured(self) -> bool:
        return settings.tmdb_is_configured

    def _request_json(
        self,
        endpoint: str,
        params: dict[str, Any] | None = None,
        max_retries: int = 2,
    ) -> dict[str, Any]:
        """Execute a GET request to TMDB v3 API with auth, timeout, and 429 handling."""
        if not self.is_configured:
            raise TMDBRequestError("TMDB API credentials are not configured on the backend.")

        base_url = settings.tmdb_base_url.rstrip("/")
        url = f"{base_url}/{endpoint.lstrip('/')}"
        headers = {"Accept": "application/json"}
        query = dict(params or {})

        if settings.tmdb_read_access_token.strip():
            headers["Authorization"] = f"Bearer {settings.tmdb_read_access_token.strip()}"
        elif settings.tmdb_api_key.strip():
            query["api_key"] = settings.tmdb_api_key.strip()

        timeout = httpx.Timeout(settings.tmdb_request_timeout_seconds)

        for attempt in range(max_retries + 1):
            try:
                with httpx.Client(timeout=timeout) as client:
                    response = client.get(url, headers=headers, params=query)

                if response.status_code == 429:
                    if attempt < max_retries:
                        retry_after = float(response.headers.get("Retry-After", "1"))
                        time.sleep(min(max(retry_after, 0.2), 2.0))
                        continue
                    raise TMDBRateLimitError("TMDB API rate limit reached.")

                if response.status_code == 401:
                    raise TMDBRequestError("Invalid TMDB API credentials.")

                if response.status_code == 404:
                    raise TMDBRequestError("Requested TMDB resource was not found.")

                response.raise_for_status()
                return response.json()
            except (TMDBRateLimitError, TMDBRequestError):
                raise
            except httpx.HTTPError as exc:
                if attempt < max_retries:
                    time.sleep(0.25 * (attempt + 1))
                    continue
                raise TMDBRequestError(f"TMDB network error: {exc.__class__.__name__}") from exc

        raise TMDBRequestError("TMDB request failed after retries.")

    def search_movies(
        self,
        query: str,
        year: int | None = None,
        page: int = 1,
    ) -> list[dict[str, Any]]:
        """Search TMDB movies by title and optional release year (cached in memory)."""
        cleaned = query.strip()
        if not cleaned or not self.is_configured:
            return []

        cache_key = f"search:{cleaned.lower()}:{year or ''}:{page}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            return cached

        params: dict[str, Any] = {
            "query": cleaned,
            "include_adult": "false",
            "language": "en-US",
            "page": page,
        }
        if year is not None:
            params["year"] = year

        data = self._request_json("/search/movie", params=params)
        results = list(data.get("results") or [])
        self._set_cached(cache_key, results, ttl_seconds=600.0)
        return results

    def fetch_movie_bundle(self, tmdb_id: int) -> dict[str, Any]:
        """Fetch TMDB movie details, credits, and videos in a single API call."""
        cache_key = f"movie_bundle:{tmdb_id}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            return cached

        data = self._request_json(
            f"/movie/{tmdb_id}",
            params={
                "append_to_response": "credits,videos",
                "language": "en-US",
            },
        )
        self._set_cached(cache_key, data, ttl_seconds=1800.0)
        return data

    def fetch_movie_videos(self, tmdb_id: int) -> list[dict[str, Any]]:
        """Fetch videos from TMDB `/movie/{id}/videos`."""
        cache_key = f"movie_videos:{tmdb_id}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            return cached

        data = self._request_json(f"/movie/{tmdb_id}/videos", params={"language": "en-US"})
        results = list(data.get("results") or [])
        self._set_cached(cache_key, results, ttl_seconds=1800.0)
        return results

    def resolve_tmdb_id(self, title: str, year: int) -> int | None:
        """Reliably match a movie title + year to a TMDB movie ID via validated search."""
        results = self.search_movies(query=title, year=year)
        if not results:
            results = self.search_movies(query=title)
        if not results:
            return None

        target_norm = _normalize_title(title)
        best_candidate: dict[str, Any] | None = None
        best_score = -1

        for item in results[:10]:
            cand_title = _normalize_title(str(item.get("title") or ""))
            cand_orig = _normalize_title(str(item.get("original_title") or ""))
            release = str(item.get("release_date") or "")
            cand_year = int(release[:4]) if len(release) >= 4 and release[:4].isdigit() else None

            score = 0
            if cand_title == target_norm or cand_orig == target_norm:
                score += 10
            elif target_norm in cand_title or cand_title in target_norm:
                score += 5
            else:
                continue

            if cand_year is not None:
                diff = abs(cand_year - year)
                if diff == 0:
                    score += 8
                elif diff == 1:
                    score += 4
                else:
                    continue

            if score > best_score:
                best_score = score
                best_candidate = item

        if best_candidate is None or best_candidate.get("id") is None:
            return None
        return int(best_candidate["id"])

    def _is_cache_fresh(self, movie: Movie) -> bool:
        if movie.tmdb_synced_at is None:
            return False
        synced_at = movie.tmdb_synced_at
        if synced_at.tzinfo is None:
            synced_at = synced_at.replace(tzinfo=timezone.utc)
        ttl = timedelta(hours=max(1, settings.tmdb_cache_ttl_hours))
        return datetime.now(timezone.utc) - synced_at < ttl

    def enrich_movie(
        self,
        db: Session,
        movie: Movie,
        force: bool = False,
    ) -> bool:
        """Enrich and cache a SQLite Movie record using TMDB data.

        Returns True if the movie was updated from TMDB, False if skipped/cached/unavailable.
        Preserves existing local fields when TMDB omits a value.
        """
        if not self.is_configured:
            return False

        lock = self._get_movie_lock(movie.id)
        with lock:
            if not force and self._is_cache_fresh(movie):
                return False

            try:
                tmdb_id = movie.tmdb_id
                if tmdb_id is None:
                    tmdb_id = self.resolve_tmdb_id(movie.title, movie.year)
                    if tmdb_id is None:
                        return False
                    movie.tmdb_id = tmdb_id

                bundle = self.fetch_movie_bundle(tmdb_id)
            except (TMDBRateLimitError, TMDBRequestError) as exc:
                logger.warning("TMDB enrichment skipped for movie '%s': %s", movie.title, exc)
                return False

            poster_url = build_tmdb_image_url(bundle.get("poster_path"), size="w500")
            backdrop_url = build_tmdb_image_url(bundle.get("backdrop_path"), size="w1280")
            overview = str(bundle.get("overview") or "").strip()
            release_date = str(bundle.get("release_date") or "").strip()
            runtime_mins = bundle.get("runtime")
            vote_avg = bundle.get("vote_average")
            tagline = str(bundle.get("tagline") or "").strip()

            genres_raw = [
                str(g.get("name")).strip()
                for g in (bundle.get("genres") or [])
                if g.get("name")
            ]
            # Map TMDB "Science Fiction" to CineMatch canonical "Sci-Fi" for consistency with math basis
            genres_normalized = [
                "Sci-Fi" if g == "Science Fiction" else g for g in genres_raw
            ]

            credits = bundle.get("credits") or {}
            cast_names = [
                str(member.get("name")).strip()
                for member in (credits.get("cast") or [])[:8]
                if member.get("name")
            ]
            directors = [
                str(member.get("name")).strip()
                for member in (credits.get("crew") or [])
                if str(member.get("job") or "").lower() == "director" and member.get("name")
            ]

            videos = (bundle.get("videos") or {}).get("results") or []
            trailer = select_best_youtube_trailer(videos)

            if poster_url:
                movie.poster_url = poster_url
            if backdrop_url:
                movie.backdrop_url = backdrop_url
            if overview:
                movie.synopsis = overview
            if tagline:
                movie.tagline = tagline
            if release_date:
                movie.release_date = release_date
                if len(release_date) >= 4 and release_date[:4].isdigit():
                    movie.year = int(release_date[:4])
            if isinstance(runtime_mins, int) and runtime_mins > 0:
                movie.runtime = f"{runtime_mins} min"
            if genres_normalized:
                movie.genres = genres_normalized
                movie.genre = genres_normalized[0]
            if cast_names:
                movie.cast = cast_names
            if directors:
                movie.director = ", ".join(directors[:2])
            if isinstance(vote_avg, (int, float)) and vote_avg > 0:
                movie.rating = round(float(vote_avg), 1)

            if trailer is not None:
                movie.trailer_youtube_key = trailer.youtube_key
                movie.trailer_name = trailer.name
                movie.trailer_official = trailer.official
            else:
                movie.trailer_youtube_key = None
                movie.trailer_name = None
                movie.trailer_official = None

            movie.tmdb_synced_at = datetime.now(timezone.utc)
            db.add(movie)
            db.commit()
            db.refresh(movie)
            return True

    def get_trailer_for_movie(
        self,
        db: Session,
        movie: Movie,
        force_refresh: bool = False,
    ) -> TrailerInfo | None:
        """Return cached or freshly fetched YouTube trailer for a movie (never fake)."""
        if not force_refresh and movie.trailer_youtube_key:
            return TrailerInfo(
                youtube_key=movie.trailer_youtube_key,
                name=movie.trailer_name or f"{movie.title} — Trailer",
                official=bool(movie.trailer_official),
                embed_url=YOUTUBE_EMBED_TEMPLATE.format(key=movie.trailer_youtube_key),
            )

        if not self.is_configured:
            return None

        # Enrich full bundle if stale/un-synced, else query /videos directly
        if force_refresh or not self._is_cache_fresh(movie):
            self.enrich_movie(db, movie, force=force_refresh)
            if movie.trailer_youtube_key:
                return TrailerInfo(
                    youtube_key=movie.trailer_youtube_key,
                    name=movie.trailer_name or f"{movie.title} — Trailer",
                    official=bool(movie.trailer_official),
                    embed_url=YOUTUBE_EMBED_TEMPLATE.format(key=movie.trailer_youtube_key),
                )
            return None

        if movie.tmdb_id is None:
            return None

        try:
            videos = self.fetch_movie_videos(movie.tmdb_id)
        except (TMDBRateLimitError, TMDBRequestError):
            return None

        trailer = select_best_youtube_trailer(videos)
        if trailer is not None:
            movie.trailer_youtube_key = trailer.youtube_key
            movie.trailer_name = trailer.name
            movie.trailer_official = trailer.official
            db.add(movie)
            db.commit()
        return trailer


tmdb_service = TMDBService()
