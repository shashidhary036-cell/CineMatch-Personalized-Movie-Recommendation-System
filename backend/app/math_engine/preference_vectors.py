"""Module 1: User Preference Vectors.

Converts user-selected genres and explicit genre affinity weights into numerical
feature vectors in R^d, encodes movie genre profiles in the same vector space,
and supports exact vector comparisons (cosine similarity, Euclidean distance,
angular separation, and dot product).

Mathematical Definition
-----------------------
Given an ordered genre basis G = (g_1, g_2, ..., g_d):
- A user's raw preference vector is p in R^d, where p_j reflects either explicit
  affinity weight w_j in [0, 10] or binary selection indicator 1_{g_j in S}.
- Its L2-normalized unit direction is:
      p_hat = p / ||p||_2   if ||p||_2 > 0, else 0.
- Cosine similarity between two users' preference vectors u, v in R^d is:
      cos(theta) = (u . v) / (||u||_2 * ||v||_2) in [0, 1] (for non-negative weights).

Time Complexity
---------------
- Single vector construction: O(d)
- Pairwise vector comparison: O(d)
- Full m x m user preference similarity matrix: O(m^2 * d) via BLAS matrix multiply
- Scoring n movies against one user vector: O(n * d)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping, Sequence

import numpy as np

CANONICAL_GENRES: tuple[str, ...] = (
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
)


@dataclass(frozen=True)
class PreferenceComparison:
    """Exact linear algebra comparison between two preference vectors."""

    cosine_similarity: float
    euclidean_distance: float
    dot_product: float
    angle_degrees: float
    identical: bool
    has_zero_vector: bool


def build_genre_basis(
    extra_genres: Sequence[str] | None = None,
    base_genres: Sequence[str] = CANONICAL_GENRES,
) -> list[str]:
    """Return a deterministic, deduplicated ordered genre basis G = (g_1, ..., g_d)."""
    seen: set[str] = set()
    basis: list[str] = []
    for genre in list(base_genres) + list(extra_genres or []):
        cleaned = genre.strip()
        if cleaned and cleaned not in seen:
            seen.add(cleaned)
            basis.append(cleaned)
    return basis


def l2_normalize(vector: np.ndarray) -> np.ndarray:
    """Return unit-length L2 normalized vector; returns zero vector if norm is 0.

    Time Complexity: O(d)
    """
    vec = np.asarray(vector, dtype=np.float64)
    norm = float(np.linalg.norm(vec))
    if norm == 0.0:
        return np.zeros_like(vec, dtype=np.float64)
    return vec / norm


def build_user_preference_vector(
    selected_genres: Sequence[str] | None = None,
    genre_weights: Mapping[str, float | int] | None = None,
    genre_basis: Sequence[str] = CANONICAL_GENRES,
    normalize: bool = False,
) -> np.ndarray:
    """Convert user-selected genres and/or affinity weights into a vector p in R^d.

    Rules:
    - If `genre_weights` is provided with non-zero entries, use those numeric weights
      (clamped to >= 0), and ensure any explicitly `selected_genres` absent from
      weights receive a strong positive weight (8.0) so selection is never lost.
    - If only `selected_genres` is provided, produce a binary indicator vector in {0, 1}^d.
    - If neither is provided, return the zero vector 0 in R^d.

    Time Complexity: O(d)
    """
    basis = list(genre_basis)
    vector = np.zeros(len(basis), dtype=np.float64)
    selected_lower = {g.strip().lower() for g in (selected_genres or []) if g and g.strip()}
    weights_lower = {
        k.strip().lower(): max(0.0, float(v))
        for k, v in (genre_weights or {}).items()
        if k and k.strip()
    }
    has_weights = any(val > 0.0 for val in weights_lower.values())

    for idx, genre in enumerate(basis):
        key = genre.lower()
        if has_weights:
            val = weights_lower.get(key, 0.0)
            if val == 0.0 and key in selected_lower:
                val = 8.0
            vector[idx] = val
        elif key in selected_lower:
            vector[idx] = 1.0

    return l2_normalize(vector) if normalize else vector


def build_movie_genre_matrix(
    movie_genres_list: Sequence[Sequence[str]],
    genre_basis: Sequence[str] = CANONICAL_GENRES,
    normalize_rows: bool = True,
) -> np.ndarray:
    """Build an n x d movie-genre feature matrix G where each row represents a movie.

    Time Complexity: O(n * d)
    """
    n_movies = len(movie_genres_list)
    n_genres = len(genre_basis)
    if n_movies == 0 or n_genres == 0:
        return np.zeros((n_movies, n_genres), dtype=np.float64)

    index_map = {g.lower(): i for i, g in enumerate(genre_basis)}
    matrix = np.zeros((n_movies, n_genres), dtype=np.float64)

    for row_idx, genres in enumerate(movie_genres_list):
        for genre in genres or []:
            col_idx = index_map.get(genre.strip().lower())
            if col_idx is not None:
                matrix[row_idx, col_idx] = 1.0

    if normalize_rows:
        norms = np.linalg.norm(matrix, axis=1, keepdims=True)
        safe_norms = np.where(norms > 0.0, norms, 1.0)
        matrix = np.where(norms > 0.0, matrix / safe_norms, 0.0)

    return matrix


def compare_preference_vectors(
    vec_a: np.ndarray,
    vec_b: np.ndarray,
) -> PreferenceComparison:
    """Compare two user preference vectors using exact linear algebra metrics.

    Handles identical preferences (cos = 1.0, angle = 0.0 deg) and zero vectors
    safely without division-by-zero or NaN propagation.

    Time Complexity: O(d)
    """
    a = np.asarray(vec_a, dtype=np.float64)
    b = np.asarray(vec_b, dtype=np.float64)
    if a.shape != b.shape:
        raise ValueError(f"Preference vector shapes must match: {a.shape} vs {b.shape}")

    norm_a = float(np.linalg.norm(a))
    norm_b = float(np.linalg.norm(b))
    dot = float(np.dot(a, b))
    distance = float(np.linalg.norm(a - b))
    identical = bool(np.allclose(a, b, atol=1e-9))

    if norm_a == 0.0 or norm_b == 0.0:
        return PreferenceComparison(
            cosine_similarity=0.0,
            euclidean_distance=round(distance, 6),
            dot_product=round(dot, 6),
            angle_degrees=90.0,
            identical=identical,
            has_zero_vector=True,
        )

    cos_sim = float(np.clip(dot / (norm_a * norm_b), -1.0, 1.0))
    angle_deg = float(np.degrees(np.arccos(cos_sim)))

    return PreferenceComparison(
        cosine_similarity=round(cos_sim, 6),
        euclidean_distance=round(distance, 6),
        dot_product=round(dot, 6),
        angle_degrees=round(angle_deg, 4),
        identical=identical,
        has_zero_vector=False,
    )


def build_preference_similarity_matrix(user_pref_matrix: np.ndarray) -> np.ndarray:
    """Compute the m x m pairwise cosine similarity matrix across user preference vectors.

    Uses vectorized L2 normalization followed by S = P_hat @ P_hat^T.

    Time Complexity: O(m^2 * d)
    """
    P = np.asarray(user_pref_matrix, dtype=np.float64)
    if P.ndim != 2 or P.shape[0] == 0:
        return np.zeros((0, 0), dtype=np.float64)

    norms = np.linalg.norm(P, axis=1, keepdims=True)
    safe_norms = np.where(norms > 0.0, norms, 1.0)
    P_hat = np.where(norms > 0.0, P / safe_norms, 0.0)
    sim = P_hat @ P_hat.T
    return np.clip(sim, -1.0, 1.0)


def score_movies_by_preference(
    user_pref_vector: np.ndarray,
    movie_genre_matrix: np.ndarray,
) -> np.ndarray:
    """Compute cosine alignment score in [0, 1] between a user's preference vector
    and every movie's genre vector.

    Time Complexity: O(n * d)
    """
    G = np.asarray(movie_genre_matrix, dtype=np.float64)
    if G.ndim != 2 or G.shape[0] == 0:
        return np.zeros(0, dtype=np.float64)

    u_hat = l2_normalize(user_pref_vector)
    if float(np.linalg.norm(u_hat)) == 0.0:
        return np.zeros(G.shape[0], dtype=np.float64)

    g_norms = np.linalg.norm(G, axis=1, keepdims=True)
    safe_g_norms = np.where(g_norms > 0.0, g_norms, 1.0)
    G_hat = np.where(g_norms > 0.0, G / safe_g_norms, 0.0)

    scores = G_hat @ u_hat
    return np.clip(scores, 0.0, 1.0)


def update_preference_vector_from_interactions(
    explicit_pref_vector: np.ndarray,
    movie_genre_matrix: np.ndarray,
    rated_movie_indices: Sequence[int] | np.ndarray,
    rated_scores: Sequence[float] | np.ndarray,
    watchlist_movie_indices: Sequence[int] | np.ndarray = (),
    neutral_rating: float = 3.0,
    explicit_weight: float = 0.60,
    rating_weight: float = 0.30,
    watchlist_weight: float = 0.10,
) -> np.ndarray:
    """Dynamically update a user's preference vector using actual ratings and watchlist interactions.

    Mathematical Formulation
    ------------------------
    Given:
    - Explicit genre preference vector u_exp in R^d
    - Movie feature matrix G in R^{n x d} (rows g_i normalized)
    - User's observed ratings {(i, r_{ui})}
    - User's watchlist movie indices W_u

    We compute:
    1. Rating-derived taste update:
           u_rat = Sum_{i in Omega_u} (r_{ui} - 3.0) * g_i
       Positive ratings (4-5 stars) pull the preference vector toward those genres;
       negative ratings (1-2 stars) suppress disliked genres.
    2. Watchlist implicit interest vector:
           u_wl = Sum_{i in W_u} g_i
    3. Combined L2-normalized effective preference vector:
           u_eff = normalize(max(0, w_exp * u_exp_hat + w_rat * u_rat_hat + w_wl * u_wl_hat))

    If the user has no explicit genre sliders (u_exp = 0), u_eff is automatically
    constructed from their ratings and/or watchlist interactions.

    Time Complexity: O((|Omega_u| + |W_u| + 1) * d)
    """
    u_exp = np.asarray(explicit_pref_vector, dtype=np.float64)
    G = np.asarray(movie_genre_matrix, dtype=np.float64)
    d = u_exp.shape[0]
    if d == 0:
        return np.zeros(0, dtype=np.float64)

    has_exp = float(np.linalg.norm(u_exp)) > 0.0
    u_exp_hat = l2_normalize(u_exp) if has_exp else np.zeros(d, dtype=np.float64)

    # 1. Rating-derived vector (positive pull for >3 stars, negative suppression for <3 stars)
    u_rat_raw = np.zeros(d, dtype=np.float64)
    r_indices = list(rated_movie_indices)
    r_scores = list(rated_scores)
    if G.ndim == 2 and G.shape[0] > 0 and r_indices:
        for m_idx, score in zip(r_indices, r_scores):
            if 0 <= int(m_idx) < G.shape[0]:
                delta = float(score) - neutral_rating
                u_rat_raw += delta * G[int(m_idx)]
    rat_norm = float(np.linalg.norm(u_rat_raw))
    has_rat = rat_norm > 1e-12
    u_rat_hat = (u_rat_raw / rat_norm) if has_rat else np.zeros(d, dtype=np.float64)

    # 2. Watchlist implicit positive interest vector
    u_wl_raw = np.zeros(d, dtype=np.float64)
    wl_indices = list(watchlist_movie_indices)
    if G.ndim == 2 and G.shape[0] > 0 and wl_indices:
        for m_idx in wl_indices:
            if 0 <= int(m_idx) < G.shape[0]:
                u_wl_raw += G[int(m_idx)]
    has_wl = float(np.linalg.norm(u_wl_raw)) > 1e-12
    u_wl_hat = l2_normalize(u_wl_raw) if has_wl else np.zeros(d, dtype=np.float64)

    # Dynamically re-normalize active component weights
    components: list[tuple[float, np.ndarray]] = []
    if has_exp and explicit_weight > 0.0:
        components.append((explicit_weight, u_exp_hat))
    if has_rat and rating_weight > 0.0:
        components.append((rating_weight, u_rat_hat))
    if has_wl and watchlist_weight > 0.0:
        components.append((watchlist_weight, u_wl_hat))

    if not components:
        return np.zeros(d, dtype=np.float64)

    total_w = sum(w for w, _ in components)
    blended = np.zeros(d, dtype=np.float64)
    for w, vec in components:
        blended += (w / total_w) * vec

    # Clamp negative genre coordinates to 0 so dislikes attenuate rather than invert scores
    non_negative = np.maximum(blended, 0.0)
    if float(np.linalg.norm(non_negative)) <= 1e-12:
        # If every rated genre was strongly disliked, fall back cleanly to explicit or watchlist
        if has_exp:
            return u_exp_hat
        if has_wl:
            return u_wl_hat
        return np.zeros(d, dtype=np.float64)

    return l2_normalize(non_negative)
