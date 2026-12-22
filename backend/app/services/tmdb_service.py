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
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Movie

logger = logging.getLogger(__name__)

YOUTUBE_EMBED_TEMPLATE = "https://www.youtube.com/embed/{key}"
SAFE_YOUTUBE_KEY_RE = re.compile(r"^[A-Za-z0-9_-]{6,20}$")
ALLOWED_VIDEO_TYPES: dict[str, int] = {
    "trailer": 5,
    "teaser": 4,
    "featurette": 3,
    "clip": 2,
    "behind the scenes": 1,
}

# Official TMDB genre IDs mapped to CineMatch canonical names (Science Fiction -> Sci-Fi)
TMDB_GENRE_ID_MAP: dict[int, str] = {
    878: "Sci-Fi",
    53: "Thriller",
    18: "Drama",
    28: "Action",
    80: "Crime",
    9648: "Mystery",
    16: "Animation",
    14: "Fantasy",
    10749: "Romance",
    12: "Adventure",
    35: "Comedy",
    27: "Horror",
    10751: "Family",
    36: "History",
    10752: "War",
    10402: "Music",
    99: "Documentary",
    37: "Western",
}

CANONICAL_GENRES_SET: set[str] = {
    "Sci-Fi",
    "Thriller",
    "Drama",
    "Action",
    "Crime",
    "Mystery",
    "Animation",
    "Fantasy",
    "Romance",
    "Adventure",
}

DISCOVER_GENRE_IDS: list[int] = [878, 53, 18, 28, 80, 9648, 16, 14, 10749, 12]

# 12 Discovery Catalogue Sections (strictly non-personalized TMDB discovery feeds)
CATALOGUE_SECTIONS: dict[str, dict[str, Any]] = {
    "trending": {
        "title": "Trending Movies",
        "subtitle": "Most talked-about films across TMDB this week (global catalogue, not personalized).",
        "kind": "featured",
        "endpoint": "/trending/movie/week",
        "params": {},
        "ttl": 900.0,
    },
    "popular": {
        "title": "Popular Movies",
        "subtitle": "High-momentum releases drawing global audiences right now.",
        "kind": "featured",
        "endpoint": "/movie/popular",
        "params": {},
        "ttl": 900.0,
    },
    "top_rated": {
        "title": "Top Rated Movies",
        "subtitle": "Highest community-rated cinema across all eras on TMDB.",
        "kind": "featured",
        "endpoint": "/movie/top_rated",
        "params": {},
        "ttl": 1800.0,
    },
    "now_playing": {
        "title": "Now Playing",
        "subtitle": "Current theatrical releases playing in cinemas worldwide.",
        "kind": "featured",
        "endpoint": "/movie/now_playing",
        "params": {},
        "ttl": 900.0,
    },
    "upcoming": {
        "title": "Upcoming Movies",
        "subtitle": "Anticipated theatrical releases arriving soon.",
        "kind": "featured",
        "endpoint": "/movie/upcoming",
        "params": {},
        "ttl": 1800.0,
    },
    "action": {
        "title": "Action Movies",
        "subtitle": "High-octane set pieces, espionage, and kinetic cinema.",
        "kind": "genre",
        "endpoint": "/discover/movie",
        "params": {"with_genres": "28", "sort_by": "popularity.desc", "vote_count.gte": 100},
        "ttl": 1200.0,
    },
    "comedy": {
        "title": "Comedy Movies",
        "subtitle": "Sharp satire, feel-good classics, and acclaimed comedies.",
        "kind": "genre",
        "endpoint": "/discover/movie",
        "params": {"with_genres": "35", "sort_by": "popularity.desc", "vote_count.gte": 100},
        "ttl": 1200.0,
    },
    "thriller": {
        "title": "Thriller Movies",
        "subtitle": "Edge-of-your-seat suspense, crime, and psychological tension.",
        "kind": "genre",
        "endpoint": "/discover/movie",
        "params": {"with_genres": "53", "sort_by": "popularity.desc", "vote_count.gte": 100},
        "ttl": 1200.0,
    },
    "sci_fi": {
        "title": "Science Fiction Movies",
        "subtitle": "Speculative futures, space odysseys, and mind-bending worlds.",
        "kind": "genre",
        "endpoint": "/discover/movie",
        "params": {"with_genres": "878", "sort_by": "popularity.desc", "vote_count.gte": 100},
        "ttl": 1200.0,
    },
    "romance": {
        "title": "Romance Movies",
        "subtitle": "Heartfelt stories, sweeping love epics, and intimate dramas.",
        "kind": "genre",
        "endpoint": "/discover/movie",
        "params": {"with_genres": "10749", "sort_by": "popularity.desc", "vote_count.gte": 100},
        "ttl": 1200.0,
    },
    "animation": {
        "title": "Animation Movies",
        "subtitle": "Acclaimed animated worlds, anime landmarks, and family favorites.",
        "kind": "genre",
        "endpoint": "/discover/movie",
        "params": {"with_genres": "16", "sort_by": "popularity.desc", "vote_count.gte": 100},
        "ttl": 1200.0,
    },
    "horror": {
        "title": "Horror Movies",
        "subtitle": "Supernatural chills, slashers, and atmospheric terror.",
        "kind": "genre",
        "endpoint": "/discover/movie",
        "params": {"with_genres": "27", "sort_by": "popularity.desc", "vote_count.gte": 100},
        "ttl": 1200.0,
    },
}

LANGUAGE_CODE_MAP: dict[str, str] = {
    "en": "English",
    "ko": "Korean",
    "ja": "Japanese",
    "fr": "French",
    "es": "Spanish",
    "hi": "Hindi",
    "te": "Telugu",
    "ta": "Tamil",
    "de": "German",
    "it": "Italian",
    "zh": "Chinese",
    "pt": "Portuguese",
}

GENRE_POSTER_THEMES: dict[str, dict[str, str]] = {
    "Sci-Fi": {"from": "#0b1026", "via": "#1e1b4b", "to": "#060812", "accent": "#60a5fa", "glow": "#8b5cf6", "motif": "orbit"},
    "Thriller": {"from": "#140f24", "via": "#271b45", "to": "#07070d", "accent": "#a78bfa", "glow": "#38bdf8", "motif": "prism"},
    "Drama": {"from": "#1a1326", "via": "#312042", "to": "#080810", "accent": "#c084fc", "glow": "#60a5fa", "motif": "horizon"},
    "Action": {"from": "#0f172a", "via": "#1e293b", "to": "#05070d", "accent": "#38bdf8", "glow": "#818cf8", "motif": "beam"},
    "Crime": {"from": "#18101c", "via": "#2b1933", "to": "#07070c", "accent": "#f59e0b", "glow": "#8b5cf6", "motif": "bars"},
    "Mystery": {"from": "#0e1224", "via": "#231942", "to": "#06070d", "accent": "#818cf8", "glow": "#22d3ee", "motif": "ring"},
    "Animation": {"from": "#14102b", "via": "#3b1d5e", "to": "#080812", "accent": "#e879f9", "glow": "#38bdf8", "motif": "burst"},
    "Fantasy": {"from": "#130f2c", "via": "#2e1a59", "to": "#07070f", "accent": "#a855f7", "glow": "#60a5fa", "motif": "eclipse"},
    "Romance": {"from": "#241021", "via": "#441c3d", "to": "#09070d", "accent": "#f472b6", "glow": "#a78bfa", "motif": "horizon"},
    "Adventure": {"from": "#0c1826", "via": "#1b334f", "to": "#06080f", "accent": "#34d399", "glow": "#60a5fa", "motif": "orbit"},
}


def _slugify_movie(title: str, year: int, existing_slugs: set[str]) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-") or "movie"
    base = base[:110]
    if base not in existing_slugs:
        existing_slugs.add(base)
        return base
    with_year = f"{base}-{year}"
    if with_year not in existing_slugs:
        existing_slugs.add(with_year)
        return with_year
    suffix = 2
    while f"{with_year}-{suffix}" in existing_slugs:
        suffix += 1
    unique = f"{with_year}-{suffix}"
    existing_slugs.add(unique)
    return unique


def _resolve_genres_from_ids(genre_ids: list[int] | None) -> tuple[str, list[str]]:
    names: list[str] = []
    for gid in genre_ids or []:
        mapped = TMDB_GENRE_ID_MAP.get(int(gid))
        if mapped and mapped not in names:
            names.append(mapped)
    if not names:
        return "Drama", ["Drama"]
    # Prioritize a canonical CineMatch genre as primary when available
    primary = next((g for g in names if g in CANONICAL_GENRES_SET), names[0])
    ordered = [primary, *[g for g in names if g != primary]]
    return primary, ordered[:4]


def _default_theme_for_genre(primary_genre: str) -> dict[str, str]:
    return dict(
        GENRE_POSTER_THEMES.get(
            primary_genre,
            {"from": "#111326", "via": "#1e1b4b", "to": "#07070d", "accent": "#8b5cf6", "glow": "#3b82f6", "motif": "beam"},
        )
    )


@dataclass(frozen=True)
class TrailerInfo:
    """Official or best available YouTube trailer selected from TMDB videos."""

    youtube_key: str
    name: str
    official: bool
    embed_url: str
    video_type: str = "Trailer"
    size: int | None = None
    published_at: str | None = None


@dataclass(frozen=True)
class VideoInfo:
    """Normalized YouTube video metadata returned from TMDB `/videos`."""

    youtube_key: str
    name: str
    site: str
    type: str
    official: bool
    size: int | None
    published_at: str | None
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


def _is_valid_youtube_key(raw_key: Any) -> str | None:
    key = str(raw_key or "").strip()
    if not key or not SAFE_YOUTUBE_KEY_RE.fullmatch(key):
        return None
    return key


def select_youtube_videos(videos: list[dict[str, Any]], max_items: int = 8) -> list[VideoInfo]:
    """Extract, validate, deduplicate, and rank YouTube videos from TMDB `/videos`.

    Priority order:
    1. Official Trailer
    2. Unofficial Trailer
    3. Official Teaser
    4. Unofficial Teaser
    5. Featurette / Clip / Behind the Scenes (official prioritized)
    6. Resolution (`size`) and newest `published_at`

    Strictly validates YouTube keys and never invents or guesses video IDs.
    """
    candidates: list[tuple[tuple[int, int, int, str], VideoInfo]] = []
    seen_keys: set[str] = set()

    for video in videos or []:
        site = str(video.get("site") or "").strip()
        if site.lower() != "youtube":
            continue
        raw_type = str(video.get("type") or "").strip()
        type_rank = ALLOWED_VIDEO_TYPES.get(raw_type.lower(), 0)
        if type_rank == 0:
            continue
        key = _is_valid_youtube_key(video.get("key"))
        if not key or key in seen_keys:
            continue
        seen_keys.add(key)

        official = bool(video.get("official"))
        raw_size = video.get("size")
        size = int(raw_size) if isinstance(raw_size, int) and raw_size > 0 else None
        published_at = str(video.get("published_at") or "").strip() or None
        name = str(video.get("name") or f"{raw_type}").strip()

        sort_key = (
            type_rank,
            1 if official else 0,
            size or 0,
            published_at or "",
        )
        candidates.append(
            (
                sort_key,
                VideoInfo(
                    youtube_key=key,
                    name=name,
                    site="YouTube",
                    type=raw_type,
                    official=official,
                    size=size,
                    published_at=published_at,
                    embed_url=YOUTUBE_EMBED_TEMPLATE.format(key=key),
                ),
            )
        )

    candidates.sort(key=lambda pair: pair[0], reverse=True)
    return [item for _, item in candidates[:max_items]]


def select_best_youtube_trailer(
    videos: list[dict[str, Any]],
    allow_teaser_fallback: bool = False,
) -> TrailerInfo | None:
    """Select the best YouTube trailer from TMDB `/videos` results.

    Rules:
    - Site must be YouTube with a valid key (never invents fake IDs).
    - Strictly prioritizes Official Trailers (`type == Trailer`, `official == True`).
    - When `allow_teaser_fallback=True` and no Trailer exists, falls back to the
      best official/available YouTube Teaser returned by TMDB.
    """
    ranked = select_youtube_videos(videos, max_items=20)
    trailers = [v for v in ranked if v.type.lower() == "trailer"]
    chosen = trailers[0] if trailers else None

    if chosen is None and allow_teaser_fallback:
        teasers = [v for v in ranked if v.type.lower() == "teaser"]
        chosen = teasers[0] if teasers else None

    if chosen is None:
        return None

    return TrailerInfo(
        youtube_key=chosen.youtube_key,
        name=chosen.name or "Official Trailer",
        official=chosen.official,
        embed_url=chosen.embed_url,
        video_type=chosen.type,
        size=chosen.size,
        published_at=chosen.published_at,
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

    def search_movies_paginated(
        self,
        query: str,
        year: int | None = None,
        page: int = 1,
    ) -> dict[str, Any]:
        """Search TMDB movies with pagination metadata and in-memory TTL caching."""
        cleaned = query.strip()
        safe_page = max(1, min(int(page), 500))
        if not cleaned or not self.is_configured:
            return {"page": safe_page, "total_pages": 1, "total_results": 0, "results": []}

        cache_key = f"search_paged:{cleaned.lower()}:{year or ''}:{safe_page}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            return cached

        params: dict[str, Any] = {
            "query": cleaned,
            "include_adult": "false",
            "language": "en-US",
            "page": safe_page,
        }
        if year is not None:
            params["year"] = year

        data = self._request_json("/search/movie", params=params)
        payload = {
            "page": int(data.get("page") or safe_page),
            "total_pages": min(int(data.get("total_pages") or 1), 500),
            "total_results": int(data.get("total_results") or 0),
            "results": list(data.get("results") or []),
        }
        self._set_cached(cache_key, payload, ttl_seconds=600.0)
        return payload

    def search_movies(
        self,
        query: str,
        year: int | None = None,
        page: int = 1,
    ) -> list[dict[str, Any]]:
        """Search TMDB movies by title and optional release year (cached in memory)."""
        return list(self.search_movies_paginated(query=query, year=year, page=page)["results"])

    def fetch_catalogue_section_page(
        self,
        section: str,
        page: int = 1,
    ) -> dict[str, Any]:
        """Fetch a single paginated, cached TMDB catalogue section (1..500)."""
        config = CATALOGUE_SECTIONS.get(section)
        if config is None:
            raise ValueError(f"Unknown catalogue section '{section}'.")

        safe_page = max(1, min(int(page), 500))
        if not self.is_configured:
            return {
                "section": section,
                "title": config["title"],
                "subtitle": config["subtitle"],
                "kind": config["kind"],
                "page": safe_page,
                "total_pages": 1,
                "total_results": 0,
                "results": [],
            }

        cache_key = f"catalogue:{section}:p{safe_page}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            return cached

        params = {
            "language": "en-US",
            "include_adult": "false",
            "page": safe_page,
            **config["params"],
        }
        data = self._request_json(config["endpoint"], params=params)
        payload = {
            "section": section,
            "title": config["title"],
            "subtitle": config["subtitle"],
            "kind": config["kind"],
            "page": int(data.get("page") or safe_page),
            "total_pages": min(int(data.get("total_pages") or 1), 500),
            "total_results": int(data.get("total_results") or 0),
            "results": list(data.get("results") or []),
        }
        self._set_cached(cache_key, payload, ttl_seconds=float(config["ttl"]))
        return payload

    def fetch_all_catalogue_sections_preview(self) -> list[dict[str, Any]]:
        """Fetch page 1 of all 12 catalogue sections concurrently with caching."""
        section_keys = list(CATALOGUE_SECTIONS.keys())
        if not self.is_configured:
            return [self.fetch_catalogue_section_page(key, page=1) for key in section_keys]

        def _load_one(key: str) -> dict[str, Any]:
            try:
                return self.fetch_catalogue_section_page(key, page=1)
            except (TMDBRateLimitError, TMDBRequestError) as exc:
                logger.warning("TMDB catalogue section '%s' failed: %s", key, exc)
                cfg = CATALOGUE_SECTIONS[key]
                return {
                    "section": key,
                    "title": cfg["title"],
                    "subtitle": cfg["subtitle"],
                    "kind": cfg["kind"],
                    "page": 1,
                    "total_pages": 1,
                    "total_results": 0,
                    "results": [],
                }

        with ThreadPoolExecutor(max_workers=6) as pool:
            return list(pool.map(_load_one, section_keys))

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
        """Fetch videos from TMDB `/movie/{id}/videos` with international fallback."""
        cache_key = f"movie_videos:{tmdb_id}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            return cached

        data = self._request_json(f"/movie/{tmdb_id}/videos", params={"language": "en-US"})
        results = list(data.get("results") or [])

        # If en-US has no YouTube trailers/teasers, query all languages for international films
        if not select_best_youtube_trailer(results, allow_teaser_fallback=True):
            try:
                all_lang = self._request_json(f"/movie/{tmdb_id}/videos")
                extra = list(all_lang.get("results") or [])
                if extra:
                    seen = {str(v.get("key") or "") for v in results}
                    results.extend(v for v in extra if str(v.get("key") or "") not in seen)
            except (TMDBRateLimitError, TMDBRequestError):
                pass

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

    def _needs_full_detail_hydration(self, movie: Movie) -> bool:
        """Return True if a list-imported movie still needs full credits/runtime/trailer hydration."""
        return movie.director == "TMDB Verified"

    def enrich_movie(
        self,
        db: Session,
        movie: Movie,
        force: bool = False,
    ) -> bool:
        """Enrich and cache a Movie record using TMDB data.

        Returns True if the movie was updated from TMDB, False if skipped/cached/unavailable.
        Preserves existing local fields when TMDB omits a value.
        """
        if not self.is_configured:
            return False

        lock = self._get_movie_lock(movie.id)
        with lock:
            if not force and self._is_cache_fresh(movie) and not self._needs_full_detail_hydration(movie):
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

            videos = list((bundle.get("videos") or {}).get("results") or [])
            if not select_best_youtube_trailer(videos, allow_teaser_fallback=True):
                try:
                    videos = self.fetch_movie_videos(tmdb_id)
                except (TMDBRateLimitError, TMDBRequestError):
                    pass
            else:
                self._set_cached(f"movie_videos:{tmdb_id}", videos, ttl_seconds=1800.0)
            trailer = select_best_youtube_trailer(videos, allow_teaser_fallback=True)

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
            elif movie.director == "TMDB Verified":
                movie.director = "Not listed"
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

    def get_videos_for_movie(
        self,
        db: Session,
        movie: Movie,
        force_refresh: bool = False,
    ) -> list[VideoInfo]:
        """Return all valid, ranked YouTube videos from TMDB for a movie (cached)."""
        if not self.is_configured:
            if movie.trailer_youtube_key:
                key = _is_valid_youtube_key(movie.trailer_youtube_key)
                if key:
                    return [
                        VideoInfo(
                            youtube_key=key,
                            name=movie.trailer_name or f"{movie.title} — Trailer",
                            site="YouTube",
                            type="Trailer",
                            official=bool(movie.trailer_official),
                            size=None,
                            published_at=None,
                            embed_url=YOUTUBE_EMBED_TEMPLATE.format(key=key),
                        )
                    ]
            return []

        if movie.tmdb_id is None:
            self.enrich_movie(db, movie, force=force_refresh)
        if movie.tmdb_id is None:
            return []

        cache_key = f"movie_videos:{movie.tmdb_id}"
        if force_refresh:
            with self._cache_lock:
                self._memory_cache.pop(cache_key, None)

        try:
            raw_videos = self.fetch_movie_videos(movie.tmdb_id)
        except (TMDBRateLimitError, TMDBRequestError):
            if movie.trailer_youtube_key:
                key = _is_valid_youtube_key(movie.trailer_youtube_key)
                if key:
                    return [
                        VideoInfo(
                            youtube_key=key,
                            name=movie.trailer_name or f"{movie.title} — Trailer",
                            site="YouTube",
                            type="Trailer",
                            official=bool(movie.trailer_official),
                            size=None,
                            published_at=None,
                            embed_url=YOUTUBE_EMBED_TEMPLATE.format(key=key),
                        )
                    ]
            return []

        ranked = select_youtube_videos(raw_videos)
        best = select_best_youtube_trailer(raw_videos, allow_teaser_fallback=True)
        if best is not None and movie.trailer_youtube_key != best.youtube_key:
            movie.trailer_youtube_key = best.youtube_key
            movie.trailer_name = best.name
            movie.trailer_official = best.official
            db.add(movie)
            db.commit()
        return ranked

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

        trailer = select_best_youtube_trailer(videos, allow_teaser_fallback=True)
        if trailer is not None:
            movie.trailer_youtube_key = trailer.youtube_key
            movie.trailer_name = trailer.name
            movie.trailer_official = trailer.official
            db.add(movie)
            db.commit()
        return trailer

    def fetch_tmdb_list(self, endpoint: str, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        """Fetch a paginated list of movies from TMDB (/movie/popular, /movie/top_rated, /discover/movie)."""
        if not self.is_configured:
            return []
        query = {"language": "en-US", "include_adult": "false", **(params or {})}
        data = self._request_json(endpoint, params=query)
        return list(data.get("results") or [])

    def import_catalog_from_tmdb(
        self,
        db: Session,
        target_count: int = 200,
    ) -> tuple[int, int, int]:
        """Expand the database catalog with diverse, real TMDB movies without overwriting existing rows.

        Returns `(imported_count, skipped_count, total_movies)`.
        """
        existing_movies = list(db.scalars(select(Movie)).all())
        if not self.is_configured:
            return 0, len(existing_movies), len(existing_movies)

        existing_tmdb_ids = {int(m.tmdb_id) for m in existing_movies if m.tmdb_id is not None}
        existing_title_years = {(_normalize_title(m.title), int(m.year)) for m in existing_movies}
        existing_slugs = {m.slug for m in existing_movies}

        needed = max(0, target_count - len(existing_movies))
        if needed == 0:
            return 0, 0, len(existing_movies)

        # Balanced multi-source TMDB queries: top-rated, popular, and all 10 CineMatch genres
        sources: list[tuple[str, dict[str, Any], bool]] = [
            ("/movie/top_rated", {"page": 1}, False),
            ("/movie/top_rated", {"page": 2}, False),
            ("/movie/top_rated", {"page": 3}, False),
            ("/movie/popular", {"page": 1}, True),
            ("/movie/popular", {"page": 2}, True),
            ("/movie/popular", {"page": 3}, True),
        ]
        for gid in DISCOVER_GENRE_IDS:
            sources.append(
                (
                    "/discover/movie",
                    {
                        "with_genres": str(gid),
                        "sort_by": "vote_count.desc",
                        "vote_count.gte": 400,
                        "page": 1,
                    },
                    False,
                )
            )
            sources.append(
                (
                    "/discover/movie",
                    {
                        "with_genres": str(gid),
                        "sort_by": "vote_average.desc",
                        "vote_count.gte": 800,
                        "page": 1,
                    },
                    False,
                )
            )

        imported = 0
        skipped = 0
        now_utc = datetime.now(timezone.utc)
        new_records: list[Movie] = []

        for endpoint, params, mark_trending in sources:
            if imported >= needed:
                break
            try:
                items = self.fetch_tmdb_list(endpoint, params=params)
            except (TMDBRateLimitError, TMDBRequestError) as exc:
                logger.warning("TMDB catalog import source %s failed: %s", endpoint, exc)
                continue

            for item in items:
                if imported >= needed:
                    break

                raw_tmdb_id = item.get("id")
                title = str(item.get("title") or "").strip()
                overview = str(item.get("overview") or "").strip()
                poster_path = item.get("poster_path")
                release_date = str(item.get("release_date") or "").strip()

                if (
                    raw_tmdb_id is None
                    or not title
                    or not overview
                    or not poster_path
                    or len(release_date) < 4
                    or not release_date[:4].isdigit()
                ):
                    skipped += 1
                    continue

                tmdb_id = int(raw_tmdb_id)
                year = int(release_date[:4])
                if year < 1920 or year > 2030:
                    skipped += 1
                    continue

                norm_key = (_normalize_title(title), year)
                if tmdb_id in existing_tmdb_ids or norm_key in existing_title_years:
                    skipped += 1
                    continue

                primary_genre, genres_list = _resolve_genres_from_ids(item.get("genre_ids"))
                vote = item.get("vote_average")
                rating = round(float(vote), 1) if isinstance(vote, (int, float)) and vote > 0 else 7.5
                orig_lang = str(item.get("original_language") or "en").lower()
                language = LANGUAGE_CODE_MAP.get(orig_lang, "International")
                slug = _slugify_movie(title, year, existing_slugs)

                movie = Movie(
                    slug=slug,
                    title=title[:200],
                    year=year,
                    genre=primary_genre,
                    genres=genres_list,
                    rating=rating,
                    runtime="Feature Film",
                    director="TMDB Verified",
                    cast=[],
                    language=language,
                    moods=[],
                    tagline="",
                    synopsis=overview,
                    featured=False,
                    trending=bool(mark_trending and imported < 12),
                    tmdb_id=tmdb_id,
                    poster_url=build_tmdb_image_url(poster_path, size="w500"),
                    backdrop_url=build_tmdb_image_url(item.get("backdrop_path"), size="w1280"),
                    release_date=release_date[:20],
                    tmdb_synced_at=now_utc,
                    poster_theme=_default_theme_for_genre(primary_genre),
                )
                new_records.append(movie)
                existing_tmdb_ids.add(tmdb_id)
                existing_title_years.add(norm_key)
                imported += 1

        if new_records:
            db.add_all(new_records)
            db.commit()

        total_after = len(existing_movies) + imported
        return imported, skipped, total_after

    def import_single_movie_by_tmdb_id(self, db: Session, tmdb_id: int) -> tuple[Movie, bool]:
        """Import a single movie by TMDB ID (or return existing movie if already in catalog).

        Returns `(movie, created)`.
        """
        existing = db.scalar(select(Movie).where(Movie.tmdb_id == tmdb_id))
        if existing is not None:
            if self.is_configured and self._needs_full_detail_hydration(existing):
                self.enrich_movie(db, existing, force=True)
            return existing, False

        bundle = self.fetch_movie_bundle(tmdb_id)
        title = str(bundle.get("title") or "").strip()
        if not title:
            raise TMDBRequestError("TMDB movie bundle missing title.")

        release_date = str(bundle.get("release_date") or "").strip()
        year = int(release_date[:4]) if len(release_date) >= 4 and release_date[:4].isdigit() else 2024
        existing_slugs = set(db.scalars(select(Movie.slug)).all())
        slug = _slugify_movie(title, year, existing_slugs)

        genres_raw = [
            "Sci-Fi" if str(g.get("name")).strip() == "Science Fiction" else str(g.get("name")).strip()
            for g in (bundle.get("genres") or [])
            if g.get("name")
        ]
        primary_genre = next((g for g in genres_raw if g in CANONICAL_GENRES_SET), genres_raw[0] if genres_raw else "Drama")
        genres_ordered = [primary_genre, *[g for g in genres_raw if g != primary_genre]][:4] or [primary_genre]

        credits = bundle.get("credits") or {}
        cast_names = [
            str(m.get("name")).strip()
            for m in (credits.get("cast") or [])[:8]
            if m.get("name")
        ]
        directors = [
            str(m.get("name")).strip()
            for m in (credits.get("crew") or [])
            if str(m.get("job") or "").lower() == "director" and m.get("name")
        ]
        videos = list((bundle.get("videos") or {}).get("results") or [])
        if not select_best_youtube_trailer(videos, allow_teaser_fallback=True):
            try:
                videos = self.fetch_movie_videos(tmdb_id)
            except (TMDBRateLimitError, TMDBRequestError):
                pass
        else:
            self._set_cached(f"movie_videos:{tmdb_id}", videos, ttl_seconds=1800.0)
        trailer = select_best_youtube_trailer(videos, allow_teaser_fallback=True)
        runtime_mins = bundle.get("runtime")
        vote = bundle.get("vote_average")
        orig_lang = str(bundle.get("original_language") or "en").lower()

        movie = Movie(
            slug=slug,
            title=title[:200],
            year=year,
            genre=primary_genre,
            genres=genres_ordered,
            rating=round(float(vote), 1) if isinstance(vote, (int, float)) and vote > 0 else 0.0,
            runtime=f"{runtime_mins} min" if isinstance(runtime_mins, int) and runtime_mins > 0 else "Runtime unavailable",
            director=", ".join(directors[:2]) if directors else "Not listed",
            cast=cast_names,
            language=LANGUAGE_CODE_MAP.get(orig_lang, "International"),
            moods=[],
            tagline=str(bundle.get("tagline") or "").strip()[:300],
            synopsis=str(bundle.get("overview") or "No synopsis available.").strip(),
            featured=False,
            trending=False,
            tmdb_id=tmdb_id,
            poster_url=build_tmdb_image_url(bundle.get("poster_path"), size="w500"),
            backdrop_url=build_tmdb_image_url(bundle.get("backdrop_path"), size="w1280"),
            release_date=release_date[:20] if release_date else None,
            trailer_youtube_key=trailer.youtube_key if trailer else None,
            trailer_name=trailer.name if trailer else None,
            trailer_official=trailer.official if trailer else None,
            tmdb_synced_at=datetime.now(timezone.utc),
            poster_theme=_default_theme_for_genre(primary_genre),
        )
        db.add(movie)
        db.commit()
        db.refresh(movie)
        return movie, True


tmdb_service = TMDBService()
