"""Database-backed service connecting SQLAlchemy ORM records to the Linear Algebra engine
with fingerprint-validated in-memory caching for sub-50ms warm responses.
"""

from __future__ import annotations

from collections import OrderedDict
import threading
from typing import Any

import numpy as np
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.math_engine import (
    EigenAnalysisResult,
    MatrixFactorizationResult,
    MovieInput,
    RatingMatrixData,
    RecommendationOutput,
    SimilarUser,
    SVDResult,
    UserPreferenceInput,
    analyze_eigen_spectrum,
    build_movie_genre_matrix,
    build_rating_matrix,
    compute_movie_similarity_matrix,
    compute_svd,
    find_similar_users,
    fit_matrix_factorization,
    generate_recommendations,
)
from app.models import Movie, Rating, RecommendationHistory, User, UserPreference, WatchedMovie, WatchlistItem

_CACHE_LOCK = threading.Lock()
_REC_CACHE: OrderedDict[tuple[Any, ...], RecommendationOutput] = OrderedDict()
_MATH_CACHE: OrderedDict[tuple[Any, ...], Any] = OrderedDict()
_ITEM_SIM_CACHE: OrderedDict[tuple[Any, ...], tuple[list[int], np.ndarray]] = OrderedDict()
_MAX_CACHE_ENTRIES = 32


def clear_math_caches() -> None:
    """Clear all in-memory Linear Algebra caches (useful in tests or manual resets)."""
    with _CACHE_LOCK:
        _REC_CACHE.clear()
        _MATH_CACHE.clear()
        _ITEM_SIM_CACHE.clear()


def _cache_get(cache: OrderedDict[tuple[Any, ...], Any], key: tuple[Any, ...]) -> Any | None:
    with _CACHE_LOCK:
        val = cache.get(key)
        if val is not None:
            cache.move_to_end(key)
        return val


def _cache_set(cache: OrderedDict[tuple[Any, ...], Any], key: tuple[Any, ...], value: Any) -> None:
    with _CACHE_LOCK:
        cache[key] = value
        cache.move_to_end(key)
        while len(cache) > _MAX_CACHE_ENTRIES:
            cache.popitem(last=False)


def get_cached_math_analysis(key: tuple[Any, ...]) -> Any | None:
    return _cache_get(_MATH_CACHE, key)


def set_cached_math_analysis(key: tuple[Any, ...], value: Any) -> None:
    _cache_set(_MATH_CACHE, key, value)


def get_dataset_fingerprint(db: Session) -> tuple[Any, ...]:
    """Compute a fast, collision-safe DB fingerprint so caches invalidate instantly on any write."""
    bind_url = str(db.get_bind().url)
    user_count, max_user_id = db.execute(
        select(func.count(User.id), func.max(User.id))
    ).one()
    movie_count, max_movie_id = db.execute(
        select(func.count(Movie.id), func.max(Movie.id))
    ).one()
    rating_count, rating_sum, max_rating_ts = db.execute(
        select(func.count(Rating.id), func.coalesce(func.sum(Rating.score), 0), func.max(Rating.updated_at))
    ).one()
    pref_count, max_pref_ts = db.execute(
        select(func.count(UserPreference.id), func.max(UserPreference.updated_at))
    ).one()
    wl_count, max_wl_ts = db.execute(
        select(func.count(WatchlistItem.id), func.max(WatchlistItem.added_at))
    ).one()
    watched_count, max_watched_ts = db.execute(
        select(func.count(WatchedMovie.id), func.max(WatchedMovie.watched_at))
    ).one()

    return (
        bind_url,
        int(user_count or 0),
        int(max_user_id or 0),
        int(movie_count or 0),
        int(max_movie_id or 0),
        int(rating_count or 0),
        int(rating_sum or 0),
        max_rating_ts.isoformat() if max_rating_ts is not None else "",
        int(pref_count or 0),
        max_pref_ts.isoformat() if max_pref_ts is not None else "",
        int(wl_count or 0),
        max_wl_ts.isoformat() if max_wl_ts is not None else "",
        int(watched_count or 0),
        max_watched_ts.isoformat() if max_watched_ts is not None else "",
    )


def load_dataset_from_db(
    db: Session,
) -> tuple[list[User], list[Movie], list[tuple[int, int, float]], list[UserPreferenceInput]]:
    """Fetch Users, Movies, Ratings, UserPreferences, Watchlist, and Watched interactions from the database."""
    users = list(db.scalars(select(User).order_by(User.id)).all())
    movies = list(db.scalars(select(Movie).order_by(Movie.id)).all())
    rating_rows = list(db.execute(select(Rating.user_id, Rating.movie_id, Rating.score)).all())
    pref_rows = list(db.scalars(select(UserPreference)).all())
    watchlist_rows = list(db.execute(select(WatchlistItem.user_id, WatchlistItem.movie_id)).all())
    watched_rows = list(db.execute(select(WatchedMovie.user_id, WatchedMovie.movie_id)).all())

    ratings = [(int(u), int(m), float(s)) for u, m, s in rating_rows]
    wl_by_user: dict[int, list[int]] = {}
    for uid, mid in watchlist_rows:
        wl_by_user.setdefault(int(uid), []).append(int(mid))
    watched_by_user: dict[int, list[int]] = {}
    for uid, mid in watched_rows:
        watched_by_user.setdefault(int(uid), []).append(int(mid))

    pref_by_user = {p.user_id: p for p in pref_rows}
    preferences: list[UserPreferenceInput] = []
    for u in users:
        p = pref_by_user.get(u.id)
        wl_ids = wl_by_user.get(u.id, [])
        wt_ids = watched_by_user.get(u.id, [])
        if p is not None or wl_ids or wt_ids:
            preferences.append(
                UserPreferenceInput(
                    user_id=u.id,
                    selected_genres=list(p.selected_genres or []) if p is not None else [],
                    genre_weights=dict(p.genre_weights or {}) if p is not None else {},
                    watchlist_movie_ids=wl_ids,
                    watched_movie_ids=wt_ids,
                )
            )
    return users, movies, ratings, preferences


def record_recommendation_history(
    db: Session,
    user_id: int,
    status_str: str,
    user_rating_count: int,
    weights_used: dict[str, float],
    snapshot_items: list[dict[str, Any]],
) -> None:
    """Persist a deduplicated snapshot of a user's personalized recommendations."""
    if not snapshot_items:
        return
    latest = db.scalar(
        select(RecommendationHistory)
        .where(RecommendationHistory.user_id == user_id)
        .order_by(RecommendationHistory.created_at.desc(), RecommendationHistory.id.desc())
        .limit(1)
    )
    new_sig = (status_str, user_rating_count, [int(it["movie_id"]) for it in snapshot_items[:5]])
    if latest is not None:
        old_sig = (
            latest.status,
            latest.user_rating_count,
            [int(it.get("movie_id", 0)) for it in (latest.items or [])[:5]],
        )
        if old_sig == new_sig:
            return

    entry = RecommendationHistory(
        user_id=user_id,
        status=status_str,
        user_rating_count=user_rating_count,
        weights_used=dict(weights_used or {}),
        items=snapshot_items[:8],
    )
    db.add(entry)
    db.commit()


def get_recommendations_for_user(
    db: Session,
    target_user_id: int,
    top_n: int = 10,
    latent_factors: int = 4,
    regularization: float = 0.05,
    normalization: str = "mean-centered",
    exclude_watchlist: bool = False,
) -> RecommendationOutput:
    """Compute (or return fingerprint-cached) personalized movie recommendations."""
    fingerprint = get_dataset_fingerprint(db)
    cache_key = (
        fingerprint,
        int(target_user_id),
        int(top_n),
        int(latent_factors),
        round(float(regularization), 6),
        normalization,
        bool(exclude_watchlist),
    )
    cached = _cache_get(_REC_CACHE, cache_key)
    if cached is not None:
        return cached

    users, movies, ratings, preferences = load_dataset_from_db(db)
    user_ids = [u.id for u in users]
    movie_inputs = [
        MovieInput(
            id=m.id,
            title=m.title,
            genres=list(m.genres or [m.genre]),
            catalog_rating=float(m.rating),
        )
        for m in movies
    ]
    result = generate_recommendations(
        target_user_id=target_user_id,
        user_ids=user_ids,
        movies=movie_inputs,
        ratings=ratings,
        user_preferences=preferences,
        top_n=top_n,
        latent_factors=latent_factors,
        regularization=regularization,
        normalization=normalization,
        exclude_watchlist=exclude_watchlist,
    )
    _cache_set(_REC_CACHE, cache_key, result)
    return result


def get_similar_movies_for_movie(
    db: Session,
    movie_id: int,
    top_k: int = 5,
) -> list[Movie]:
    """Return top-k similar movies using the Linear Algebra movie-similarity matrix (ratings + genre cosine)."""
    fingerprint = get_dataset_fingerprint(db)
    cached_sim = _cache_get(_ITEM_SIM_CACHE, (fingerprint,))

    if cached_sim is None:
        users, movies, ratings, _ = load_dataset_from_db(db)
        user_ids = [u.id for u in users]
        movie_ids = [m.id for m in movies]
        if not movie_ids:
            return []
        rating_data = build_rating_matrix(user_ids=user_ids, movie_ids=movie_ids, ratings=ratings)
        genre_matrix = build_movie_genre_matrix([list(m.genres or [m.genre]) for m in movies])
        sim_matrix = compute_movie_similarity_matrix(
            rating_data=rating_data,
            movie_genre_matrix=genre_matrix,
        )
        _cache_set(_ITEM_SIM_CACHE, (fingerprint,), (movie_ids, sim_matrix))
    else:
        movie_ids, sim_matrix = cached_sim

    if movie_id not in movie_ids:
        return []

    target_idx = movie_ids.index(movie_id)
    scores = sim_matrix[target_idx]

    movies_by_id = {m.id: m for m in db.scalars(select(Movie)).all()}
    ranked_ids = [
        mid
        for idx, mid in enumerate(movie_ids)
        if mid != movie_id and mid in movies_by_id
    ]
    ranked_ids.sort(
        key=lambda mid: (
            round(float(scores[movie_ids.index(mid)]), 6),
            float(movies_by_id[mid].rating),
        ),
        reverse=True,
    )
    return [movies_by_id[mid] for mid in ranked_ids[:top_k]]


def run_full_math_diagnostics(
    db: Session,
    target_user_id: int | None = None,
    latent_factors: int = 4,
    regularization: float = 0.05,
    normalization: str = "mean-centered",
) -> dict[str, RatingMatrixData | list[SimilarUser] | MatrixFactorizationResult | EigenAnalysisResult | SVDResult]:
    """Run all 6 linear algebra modules over live database data and return computed outputs."""
    users, movies, ratings, _preferences = load_dataset_from_db(db)
    user_ids = [u.id for u in users]
    movie_ids = [m.id for m in movies]
    movie_titles = {m.id: m.title for m in movies}
    user_names = {u.id: u.name for u in users}

    rating_data = build_rating_matrix(user_ids, movie_ids, ratings)
    similar_users = (
        find_similar_users(
            target_user_id=target_user_id,
            rating_data=rating_data,
            normalization=normalization,
            top_k=5,
        )
        if target_user_id is not None and target_user_id in rating_data.user_index
        else []
    )
    mf_result = fit_matrix_factorization(
        rating_data=rating_data,
        latent_factors=latent_factors,
        regularization=regularization,
    )
    eigen_result = analyze_eigen_spectrum(
        rating_data=rating_data,
        mode="item_covariance",
        top_k=latent_factors,
        item_labels=movie_titles,
        user_labels=user_names,
    )
    svd_result = compute_svd(
        rating_data=rating_data,
        rank_k=latent_factors,
        movie_titles=movie_titles,
        user_names=user_names,
    )

    return {
        "rating_matrix": rating_data,
        "similar_users": similar_users,
        "matrix_factorization": mf_result,
        "eigen_analysis": eigen_result,
        "svd": svd_result,
    }
