"""Module 3: Cosine Similarity & Collaborative Filtering.

Computes exact cosine similarity across users and across movies using NumPy
(with optional Scikit-learn cross-check compatibility), identifies nearest-neighbor
users, builds movie-to-movie similarity combining rating vectors and genre vectors,
and generates User-Based Collaborative Filtering rating predictions.

Mathematical Formulation
------------------------
For two feature vectors x, y in R^k:
    cos(x, y) = (x . y) / (||x||_2 * ||y||_2) in [-1, 1]

Matrix form for X in R^{m x n}:
    X_hat[i] = X[i] / ||X[i]||_2   (if ||X[i]||_2 > 0, else 0)
    S = X_hat @ X_hat^T in [-1, 1]^{m x m}

User-Based Collaborative Filtering Prediction:
    r_hat(u, i) = b_u + [ Sum_{v in N_k(u, i)} s_{uv} * (r_{vi} - b_v) ]
                        / [ Sum_{v in N_k(u, i)} |s_{uv}| ]

where N_k(u, i) is the set of top-k users most similar to u who have actually
rated movie i, and b_u is user u's centering baseline.

Time Complexity
---------------
- User-user cosine similarity matrix S_U: O(m^2 * n)
- Item-item cosine similarity matrix S_I: O(n^2 * m)
- Finding top-k neighbors for one user: O(m log m)
- User-based CF prediction across all n movies for one user: O(n * k)
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from app.math_engine.rating_matrix import RatingMatrixData


@dataclass(frozen=True)
class SimilarUser:
    """Neighbor user identified via cosine similarity."""

    user_id: int
    similarity: float
    co_rated_movies: int


def compute_cosine_similarity_matrix(matrix: np.ndarray) -> np.ndarray:
    """Compute pairwise cosine similarity between all rows of a 2D matrix.

    Zero-norm rows (e.g., users or movies with no ratings) safely yield 0.0
    similarity with all other rows without producing NaN or warnings.

    Time Complexity: O(r^2 * c) for an r x c matrix.
    """
    X = np.asarray(matrix, dtype=np.float64)
    if X.ndim != 2 or X.shape[0] == 0:
        return np.zeros((0, 0), dtype=np.float64)

    norms = np.linalg.norm(X, axis=1, keepdims=True)
    non_zero = norms > 0.0
    safe_norms = np.where(non_zero, norms, 1.0)
    X_hat = np.where(non_zero, X / safe_norms, 0.0)

    similarity = X_hat @ X_hat.T
    return np.clip(similarity, -1.0, 1.0)


def compute_user_similarity_matrix(
    rating_data: RatingMatrixData,
    normalization: str = "mean-centered",
) -> np.ndarray:
    """Compute the m x m user-user cosine similarity matrix from ratings.

    Parameters
    ----------
    rating_data:
        RatingMatrixData constructed from database ratings.
    normalization:
        - "mean-centered" (default): uses centered_matrix (Adjusted/Pearson-like cosine).
        - "raw-ratings": uses raw ratings with missing values filled with 0.0.

    Time Complexity: O(m^2 * n)
    """
    if rating_data.shape[0] == 0:
        return np.zeros((0, 0), dtype=np.float64)

    if normalization == "raw-ratings":
        base = np.where(rating_data.observed_mask, rating_data.raw_matrix, 0.0)
    else:
        base = rating_data.centered_matrix

    return compute_cosine_similarity_matrix(base)


def compute_movie_similarity_matrix(
    rating_data: RatingMatrixData,
    movie_genre_matrix: np.ndarray | None = None,
    rating_weight: float = 0.65,
) -> np.ndarray:
    """Compute n x n movie-movie cosine similarity matrix.

    Handles movies with zero ratings gracefully:
    - Computes rating-column cosine similarity S_rating from R_centered^T.
    - When `movie_genre_matrix` is supplied, computes genre cosine similarity S_genre.
    - For movie pairs where both movies have observed ratings, blends:
          S = rating_weight * S_rating + (1 - rating_weight) * S_genre
    - For movie pairs where either movie has zero ratings, falls back cleanly to
      S_genre so unrated movies still participate in similarity-based discovery.

    Time Complexity: O(n^2 * m + n^2 * d)
    """
    n_movies = rating_data.shape[1]
    if n_movies == 0:
        return np.zeros((0, 0), dtype=np.float64)

    rating_sim = compute_cosine_similarity_matrix(rating_data.centered_matrix.T)
    has_ratings = rating_data.observed_mask.any(axis=0)

    if movie_genre_matrix is None or movie_genre_matrix.shape[0] != n_movies:
        return rating_sim

    genre_sim = compute_cosine_similarity_matrix(movie_genre_matrix)
    both_rated_mask = np.outer(has_ratings, has_ratings)
    w = float(np.clip(rating_weight, 0.0, 1.0))

    blended = np.where(
        both_rated_mask,
        w * rating_sim + (1.0 - w) * genre_sim,
        genre_sim,
    )
    np.fill_diagonal(blended, 1.0)
    return np.clip(blended, -1.0, 1.0)


def find_similar_users(
    target_user_id: int,
    rating_data: RatingMatrixData,
    similarity_matrix: np.ndarray | None = None,
    normalization: str = "mean-centered",
    top_k: int = 5,
    min_similarity: float = -1.0,
) -> list[SimilarUser]:
    """Identify the top-k users most similar to `target_user_id`.

    Time Complexity: O(m log m) given precomputed similarity matrix.
    """
    if target_user_id not in rating_data.user_index:
        return []

    sim_matrix = (
        similarity_matrix
        if similarity_matrix is not None
        else compute_user_similarity_matrix(rating_data, normalization=normalization)
    )
    target_idx = rating_data.user_index[target_user_id]
    target_obs = rating_data.observed_mask[target_idx]

    neighbors: list[SimilarUser] = []
    for other_idx, other_uid in enumerate(rating_data.user_ids):
        if other_idx == target_idx:
            continue
        score = float(sim_matrix[target_idx, other_idx])
        if score < min_similarity:
            continue
        co_rated = int(np.logical_and(target_obs, rating_data.observed_mask[other_idx]).sum())
        neighbors.append(
            SimilarUser(
                user_id=other_uid,
                similarity=round(score, 6),
                co_rated_movies=co_rated,
            )
        )

    neighbors.sort(key=lambda item: (-item.similarity, -item.co_rated_movies, item.user_id))
    return neighbors[: max(0, top_k)]


def predict_user_based_cf(
    target_user_id: int,
    rating_data: RatingMatrixData,
    user_similarity: np.ndarray,
    top_k_neighbors: int = 10,
) -> tuple[np.ndarray, np.ndarray]:
    """Predict ratings across all movies for `target_user_id` using User-Based CF.

    Returns
    -------
    predictions : np.ndarray of shape (n_movies,)
        Predicted rating in [1.0, 5.0] for each movie.
    has_signal : np.ndarray of shape (n_movies,), dtype=bool
        True where at least one positively-similar neighbor rated the movie.

    Time Complexity: O(n * m) worst case, O(n * k) with top-k filtering.
    """
    n_movies = rating_data.shape[1]
    if n_movies == 0 or target_user_id not in rating_data.user_index:
        return np.zeros(n_movies, dtype=np.float64), np.zeros(n_movies, dtype=bool)

    u_idx = rating_data.user_index[target_user_id]
    user_baseline = float(rating_data.centering_baselines[u_idx])
    predictions = np.full(n_movies, user_baseline, dtype=np.float64)
    has_signal = np.zeros(n_movies, dtype=bool)

    sims = user_similarity[u_idx].copy()
    sims[u_idx] = -np.inf  # Exclude self

    for m_idx in range(n_movies):
        # Consider neighbors who rated movie m_idx and have positive similarity
        raters = np.where(rating_data.observed_mask[:, m_idx] & (sims > 0.0))[0]
        if raters.size == 0:
            continue

        # Keep top_k most similar raters
        if raters.size > top_k_neighbors:
            top_order = np.argsort(sims[raters])[::-1][:top_k_neighbors]
            raters = raters[top_order]

        weights = sims[raters]
        deviations = rating_data.centered_matrix[raters, m_idx]
        denom = float(np.sum(np.abs(weights)))
        if denom > 0.0:
            pred = user_baseline + float(np.dot(weights, deviations)) / denom
            predictions[m_idx] = float(np.clip(pred, 1.0, 5.0))
            has_signal[m_idx] = True

    return predictions, has_signal


def predict_item_based_similarity(
    target_user_id: int,
    rating_data: RatingMatrixData,
    movie_similarity: np.ndarray,
    top_k_items: int = 10,
) -> tuple[np.ndarray, np.ndarray]:
    """Predict preference scores across all movies using item-item movie similarity.

    Works even when a user has only 1 rating: every candidate movie i is scored
    by its similarity to the movies user u has already rated, weighted by u's
    actual ratings.

    Time Complexity: O(n * |R_u|) where |R_u| is the number of movies rated by u.
    """
    n_movies = rating_data.shape[1]
    if n_movies == 0 or target_user_id not in rating_data.user_index:
        return np.zeros(n_movies, dtype=np.float64), np.zeros(n_movies, dtype=bool)

    u_idx = rating_data.user_index[target_user_id]
    rated_indices = np.where(rating_data.observed_mask[u_idx])[0]
    user_baseline = float(rating_data.centering_baselines[u_idx])

    predictions = np.full(n_movies, user_baseline, dtype=np.float64)
    has_signal = np.zeros(n_movies, dtype=bool)

    if rated_indices.size == 0:
        return predictions, has_signal

    rated_scores = rating_data.raw_matrix[u_idx, rated_indices]

    for m_idx in range(n_movies):
        sims = movie_similarity[m_idx, rated_indices]
        pos_mask = (sims > 0.0) & (rated_indices != m_idx)
        if not np.any(pos_mask):
            continue

        cand_sims = sims[pos_mask]
        cand_scores = rated_scores[pos_mask]
        if cand_sims.size > top_k_items:
            top_order = np.argsort(cand_sims)[::-1][:top_k_items]
            cand_sims = cand_sims[top_order]
            cand_scores = cand_scores[top_order]

        denom = float(np.sum(cand_sims))
        if denom > 0.0:
            pred = float(np.dot(cand_sims, cand_scores)) / denom
            predictions[m_idx] = float(np.clip(pred, 1.0, 5.0))
            has_signal[m_idx] = True

    return predictions, has_signal
