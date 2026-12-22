"""Hybrid Linear Algebra Recommendation Engine for CineMatch.

Combines four complementary mathematical signals into a unified, normalized
recommendation score in [0, 5] for every candidate unrated movie:

1. User-Based Collaborative Filtering (Module 3):
   Predicts ratings from cosine-similar users (blending rating cosine similarity
   with preference-vector cosine similarity when rating overlap is sparse).
2. Movie Similarity / Item-Based Signal (Module 3):
   Predicts affinity from item-item cosine similarity (ratings + movie genres)
   against the user's already-rated movies.
3. User Preference Similarity (Module 1):
   Measures cosine alignment between the user's preference vector u in R^d and
   each movie's genre vector g_i in R^d, scaled onto the 1-5 rating range.
4. Latent Factor Predictions (Modules 4 & 6):
   Combines regularized Matrix Factorization (R ≈ mu + b_u + b_i + P Q^T) and
   NumPy truncated SVD (R_c ≈ U_k Sigma_k V_k^T).

Adaptive Edge-Case Weighting
----------------------------
- Standard user (>= 2 ratings):
      w_cf = 0.25, w_item = 0.20, w_pref = 0.20, w_mf = 0.20, w_svd = 0.15
- Single-rating user (1 rating):
      Emphasizes item similarity + preference vector + global-mean-centered CF/MF/SVD
      so a single rating still produces meaningful personalized recommendations.
- Cold-start user (0 ratings):
      Shifts weight to Preference Vector alignment + Preference-Similar User CF
      + Catalog quality prior so new users immediately get accurate recommendations.
- Movies with 0 ratings:
      Scored cleanly via genre-based movie similarity and user preference alignment.
- Users who rated every movie:
      Returns an empty recommendations list with `status="all_movies_rated"`.
- Empty catalog / no candidates:
      Returns an empty recommendations list with `status="no_candidates"`.

Time Complexity
---------------
Dominated by the underlying decompositions:
- Rating matrix: O(|Omega| + m * n)
- Cosine similarities: O(m^2 * n + n^2 * m + m^2 * d)
- Matrix factorization: O(E * |Omega| * k)
- NumPy SVD: O(m * n * min(m, n))
- Candidate aggregation & ranking: O(n log n)
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Mapping, Sequence

import numpy as np

from app.math_engine.cosine_similarity import (
    compute_movie_similarity_matrix,
    compute_user_similarity_matrix,
    predict_item_based_similarity,
    predict_user_based_cf,
)
from app.math_engine.matrix_factorization import (
    MatrixFactorizationResult,
    fit_matrix_factorization,
)
from app.math_engine.preference_vectors import (
    build_genre_basis,
    build_movie_genre_matrix,
    build_preference_similarity_matrix,
    build_user_preference_vector,
    score_movies_by_preference,
    update_preference_vector_from_interactions,
)
from app.math_engine.rating_matrix import RatingMatrixData, build_rating_matrix
from app.math_engine.svd_engine import SVDResult, compute_svd


@dataclass(frozen=True)
class MovieInput:
    """Minimal movie record required by the mathematical recommendation engine."""

    id: int
    title: str
    genres: Sequence[str]
    catalog_rating: float = 7.0  # 0-10 scale prior


@dataclass(frozen=True)
class UserPreferenceInput:
    """User genre preference and interaction inputs for Module 1 vector construction."""

    user_id: int
    selected_genres: Sequence[str] = ()
    genre_weights: Mapping[str, float | int] = field(default_factory=dict)
    watchlist_movie_ids: Sequence[int] = ()
    watched_movie_ids: Sequence[int] = ()


@dataclass(frozen=True)
class RecommendationItem:
    """Single recommended movie with full mathematical score breakdown."""

    movie_id: int
    title: str
    predicted_score: float  # Unified score in [1.0, 5.0]
    user_cf_score: float
    movie_similarity_score: float
    preference_score: float
    matrix_factorization_score: float
    svd_score: float
    reasons: list[str]


@dataclass
class RecommendationOutput:
    """Complete recommendation response including status and diagnostic metadata."""

    user_id: int
    status: str  # "ok" | "cold_start" | "single_rating" | "all_movies_rated" | "no_candidates" | "user_not_found"
    message: str
    user_rating_count: int
    recommendations: list[RecommendationItem]
    weights_used: dict[str, float]


def _rescale_unit_to_rating(unit_scores: np.ndarray) -> np.ndarray:
    """Map [0, 1] cosine alignment scores linearly onto the [1.0, 5.0] rating scale."""
    return 1.0 + 4.0 * np.clip(unit_scores, 0.0, 1.0)


def generate_recommendations(
    target_user_id: int,
    user_ids: Sequence[int],
    movies: Sequence[MovieInput],
    ratings: Sequence[tuple[int, int, float]],
    user_preferences: Sequence[UserPreferenceInput] | None = None,
    top_n: int = 10,
    latent_factors: int = 4,
    regularization: float = 0.05,
    normalization: str = "mean-centered",
    exclude_watchlist: bool = False,
    rating_data: RatingMatrixData | None = None,
    mf_result: MatrixFactorizationResult | None = None,
    svd_result: SVDResult | None = None,
) -> RecommendationOutput:
    """Generate personalized movie recommendations combining all mathematical modules.

    Accepts optional precomputed `rating_data`, `mf_result`, and `svd_result`
    so callers can reuse fitted decompositions across multiple requests.
    """
    if not movies:
        return RecommendationOutput(
            user_id=target_user_id,
            status="no_candidates",
            message="No movies exist in the catalog to recommend.",
            user_rating_count=0,
            recommendations=[],
            weights_used={},
        )

    ordered_user_ids = list(dict.fromkeys(int(uid) for uid in user_ids))
    if target_user_id not in ordered_user_ids:
        return RecommendationOutput(
            user_id=target_user_id,
            status="user_not_found",
            message=f"User {target_user_id} was not found in the user matrix.",
            user_rating_count=0,
            recommendations=[],
            weights_used={},
        )

    movie_ids = [m.id for m in movies]
    movie_by_id = {m.id: m for m in movies}

    # Module 2: Build User-Item Rating Matrix
    r_data = (
        rating_data
        if rating_data is not None
        else build_rating_matrix(ordered_user_ids, movie_ids, ratings)
    )
    u_idx = r_data.user_index[target_user_id]
    user_obs_mask = r_data.observed_mask[u_idx]
    user_rating_count = int(user_obs_mask.sum())

    # Edge case: Exclude already-rated AND already-watched movies (plus optional watchlist)
    pref_map = {p.user_id: p for p in (user_preferences or [])}
    target_wl_ids = set(pref_map[target_user_id].watchlist_movie_ids) if target_user_id in pref_map else set()
    target_watched_ids = set(pref_map[target_user_id].watched_movie_ids) if target_user_id in pref_map else set()
    excluded_mask = user_obs_mask.copy()
    for mid in target_watched_ids:
        m_pos = r_data.movie_index.get(int(mid))
        if m_pos is not None:
            excluded_mask[m_pos] = True
    if exclude_watchlist and target_wl_ids:
        for mid in target_wl_ids:
            m_pos = r_data.movie_index.get(int(mid))
            if m_pos is not None:
                excluded_mask[m_pos] = True

    unrated_indices = np.where(~excluded_mask)[0]
    if unrated_indices.size == 0:
        return RecommendationOutput(
            user_id=target_user_id,
            status="all_movies_rated",
            message="You have already rated every movie in the catalog.",
            user_rating_count=user_rating_count,
            recommendations=[],
            weights_used={},
        )

    # Module 1: Build genre basis, interaction-updated user preference vectors, and movie genre matrix
    extra_genres: list[str] = []
    for m in movies:
        extra_genres.extend(m.genres)
    for p in pref_map.values():
        extra_genres.extend(p.selected_genres)
        extra_genres.extend(p.genre_weights.keys())

    genre_basis = build_genre_basis(extra_genres=extra_genres)
    movie_genre_matrix = build_movie_genre_matrix(
        [m.genres for m in movies],
        genre_basis=genre_basis,
        normalize_rows=True,
    )

    pref_vectors: list[np.ndarray] = []
    for row_idx, uid in enumerate(r_data.user_ids):
        explicit_vec = build_user_preference_vector(
            selected_genres=pref_map[uid].selected_genres if uid in pref_map else (),
            genre_weights=pref_map[uid].genre_weights if uid in pref_map else {},
            genre_basis=genre_basis,
            normalize=False,
        )
        obs_cols = np.where(r_data.observed_mask[row_idx])[0]
        obs_scores = r_data.raw_matrix[row_idx, obs_cols]
        # Combine watchlist + unrated watched movies as positive interaction signals
        interaction_movie_ids = set(pref_map[uid].watchlist_movie_ids if uid in pref_map else ())
        interaction_movie_ids.update(pref_map[uid].watched_movie_ids if uid in pref_map else ())
        wl_cols = [
            r_data.movie_index[int(mid)]
            for mid in interaction_movie_ids
            if int(mid) in r_data.movie_index and not r_data.observed_mask[row_idx, r_data.movie_index[int(mid)]]
        ]
        effective_vec = update_preference_vector_from_interactions(
            explicit_pref_vector=explicit_vec,
            movie_genre_matrix=movie_genre_matrix,
            rated_movie_indices=obs_cols,
            rated_scores=obs_scores,
            watchlist_movie_indices=wl_cols,
        )
        pref_vectors.append(effective_vec)

    user_pref_matrix = np.vstack(pref_vectors)
    target_pref_vec = user_pref_matrix[u_idx]
    has_user_pref = float(np.linalg.norm(target_pref_vec)) > 0.0
    has_interaction_updates = user_rating_count > 0 or len(target_wl_ids) > 0 or len(target_watched_ids) > 0

    # Preference alignment score for every movie (Module 1)
    pref_cos_movies = score_movies_by_preference(target_pref_vec, movie_genre_matrix)
    pref_rating_scale = (
        _rescale_unit_to_rating(pref_cos_movies)
        if has_user_pref
        else np.full(len(movies), r_data.global_mean, dtype=np.float64)
    )

    # User-User Preference Similarity Matrix (Module 1)
    pref_user_sim = build_preference_similarity_matrix(user_pref_matrix)

    # Module 3: Rating-based User-User & Movie-Movie Cosine Similarity
    rating_user_sim = compute_user_similarity_matrix(r_data, normalization=normalization)

    # Blend rating similarity with preference similarity:
    # For cold-start users (0 ratings), rating_user_sim row is all 0, so preference
    # similarity cleanly identifies like-minded peers whose ratings inform CF!
    if user_rating_count == 0:
        combined_user_sim = pref_user_sim
    elif user_rating_count == 1:
        combined_user_sim = 0.5 * rating_user_sim + 0.5 * pref_user_sim
    else:
        combined_user_sim = 0.75 * rating_user_sim + 0.25 * pref_user_sim

    cf_preds, cf_has_signal = predict_user_based_cf(
        target_user_id=target_user_id,
        rating_data=r_data,
        user_similarity=combined_user_sim,
    )

    movie_sim_matrix = compute_movie_similarity_matrix(
        rating_data=r_data,
        movie_genre_matrix=movie_genre_matrix,
        rating_weight=0.65,
    )
    item_preds, item_has_signal = predict_item_based_similarity(
        target_user_id=target_user_id,
        rating_data=r_data,
        movie_similarity=movie_sim_matrix,
    )

    # Module 4: Matrix Factorization
    mf = (
        mf_result
        if mf_result is not None
        else fit_matrix_factorization(
            rating_data=r_data,
            latent_factors=latent_factors,
            regularization=regularization,
        )
    )
    mf_preds = mf.predicted_matrix[u_idx]

    # Module 6: Truncated NumPy SVD
    svd = (
        svd_result
        if svd_result is not None
        else compute_svd(rating_data=r_data, rank_k=latent_factors)
    )
    svd_preds = svd.predicted_matrix[u_idx]

    # Catalog prior on 1-5 scale (useful tie-breaker & fallback for zero-rating cold start)
    catalog_prior = np.array(
        [float(np.clip((m.catalog_rating / 10.0) * 5.0, 1.0, 5.0)) for m in movies],
        dtype=np.float64,
    )

    # Select adaptive weights based on user's rating history
    if user_rating_count == 0:
        status = "cold_start"
        message = (
            "Cold-start recommendations generated from your preference vector, "
            "preference-similar viewers, and catalog quality prior."
        )
        base_weights = {
            "user_cf": 0.25,
            "movie_similarity": 0.0,
            "preference": 0.55 if has_user_pref else 0.0,
            "matrix_factorization": 0.0,
            "svd": 0.0,
            "catalog_prior": 0.20 if has_user_pref else 0.75,
        }
    elif user_rating_count == 1:
        status = "single_rating"
        message = (
            "Recommendations tailored from your initial rating using movie similarity, "
            "preference vectors, collaborative filtering, and latent factor models."
        )
        base_weights = {
            "user_cf": 0.20,
            "movie_similarity": 0.30,
            "preference": 0.25 if has_user_pref else 0.0,
            "matrix_factorization": 0.15,
            "svd": 0.10,
            "catalog_prior": 0.0 if has_user_pref else 0.25,
        }
    else:
        status = "ok"
        message = (
            "Hybrid recommendations combining user-based collaborative filtering, "
            "movie similarity, preference vectors, matrix factorization, and SVD."
        )
        base_weights = {
            "user_cf": 0.25,
            "movie_similarity": 0.20,
            "preference": 0.20 if has_user_pref else 0.0,
            "matrix_factorization": 0.20,
            "svd": 0.15,
            "catalog_prior": 0.0 if has_user_pref else 0.20,
        }

    # Aggregate signals cleanly per unrated candidate movie
    recommendations: list[RecommendationItem] = []
    for m_idx in unrated_indices:
        movie = movie_by_id[r_data.movie_ids[m_idx]]

        # Dynamically re-normalize weights when an individual signal has no support
        # (e.g., an unrated movie has no CF raters yet).
        active_components: list[tuple[str, float, float]] = []
        if base_weights["user_cf"] > 0.0 and cf_has_signal[m_idx]:
            active_components.append(("user_cf", base_weights["user_cf"], float(cf_preds[m_idx])))
        if base_weights["movie_similarity"] > 0.0 and item_has_signal[m_idx]:
            active_components.append(
                ("movie_similarity", base_weights["movie_similarity"], float(item_preds[m_idx]))
            )
        if base_weights["preference"] > 0.0 and has_user_pref:
            active_components.append(
                ("preference", base_weights["preference"], float(pref_rating_scale[m_idx]))
            )
        if base_weights["matrix_factorization"] > 0.0 and r_data.observed_count > 0:
            active_components.append(
                ("matrix_factorization", base_weights["matrix_factorization"], float(mf_preds[m_idx]))
            )
        if base_weights["svd"] > 0.0 and r_data.observed_count > 0:
            active_components.append(("svd", base_weights["svd"], float(svd_preds[m_idx])))
        if base_weights["catalog_prior"] > 0.0:
            active_components.append(
                ("catalog_prior", base_weights["catalog_prior"], float(catalog_prior[m_idx]))
            )

        if active_components:
            w_sum = sum(w for _, w, _ in active_components)
            total_score = sum((w / w_sum) * val for _, w, val in active_components)
        else:
            total_score = float(catalog_prior[m_idx])

        total_score = float(np.clip(total_score, 1.0, 5.0))

        reasons: list[str] = []
        if has_user_pref and pref_cos_movies[m_idx] >= 0.45:
            reasons.append(
                "Strong preference vector match (updated from your ratings & interactions)"
                if has_interaction_updates
                else "Strong genre preference vector match"
            )
        if cf_has_signal[m_idx] and cf_preds[m_idx] >= 3.8:
            reasons.append("Highly rated by cosine-similar users")
        if item_has_signal[m_idx] and item_preds[m_idx] >= 3.8:
            reasons.append("Similar to movies you rated highly")
        if user_rating_count >= 1 and mf_preds[m_idx] >= 3.9:
            reasons.append("High Matrix Factorization latent match")
        if user_rating_count >= 1 and svd_preds[m_idx] >= 3.9:
            reasons.append("Strong SVD concept alignment")
        if not reasons:
            reasons.append("Acclaimed catalog pick matching your discovery space")

        recommendations.append(
            RecommendationItem(
                movie_id=movie.id,
                title=movie.title,
                predicted_score=round(total_score, 4),
                user_cf_score=round(float(cf_preds[m_idx]), 4),
                movie_similarity_score=round(float(item_preds[m_idx]), 4),
                preference_score=round(float(pref_rating_scale[m_idx]), 4),
                matrix_factorization_score=round(float(mf_preds[m_idx]), 4),
                svd_score=round(float(svd_preds[m_idx]), 4),
                reasons=reasons,
            )
        )

    # Deterministic ranking: highest predicted score, then catalog rating, then title
    recommendations.sort(
        key=lambda rec: (
            -rec.predicted_score,
            -movie_by_id[rec.movie_id].catalog_rating,
            rec.title.lower(),
        )
    )

    limited = recommendations[: max(0, top_n)]
    if not limited:
        return RecommendationOutput(
            user_id=target_user_id,
            status="no_candidates",
            message="No recommendation candidates available for the requested limit.",
            user_rating_count=user_rating_count,
            recommendations=[],
            weights_used=base_weights,
        )

    return RecommendationOutput(
        user_id=target_user_id,
        status=status,
        message=message,
        user_rating_count=user_rating_count,
        recommendations=limited,
        weights_used=base_weights,
    )
