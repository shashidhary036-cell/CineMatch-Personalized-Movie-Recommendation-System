"""Interactive Linear Algebra Experiment Engine for CineMatch Maths Lab.

All calculations run strictly in Python using NumPy, Pandas, and CineMatch's actual
`app.math_engine` modules — zero hardcoded outputs, zero random fake numbers, and
complete isolation from production database tables.
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np

from app.math_engine.cosine_similarity import compute_cosine_similarity_matrix
from app.math_engine.matrix_factorization import fit_matrix_factorization
from app.math_engine.preference_vectors import (
    CANONICAL_GENRES,
    build_movie_genre_matrix,
    build_user_preference_vector,
    compare_preference_vectors,
    l2_normalize,
    score_movies_by_preference,
    update_preference_vector_from_interactions,
)
from app.math_engine.rating_matrix import build_rating_matrix


DEFAULT_SAMPLE_MOVIES: list[dict[str, Any]] = [
    {"title": "Interstellar", "genres": ["Sci-Fi", "Adventure", "Drama"]},
    {"title": "Inception", "genres": ["Sci-Fi", "Thriller", "Action"]},
    {"title": "The Dark Knight", "genres": ["Action", "Crime", "Drama"]},
    {"title": "Spirited Away", "genres": ["Animation", "Fantasy", "Adventure"]},
    {"title": "La La Land", "genres": ["Romance", "Drama"]},
    {"title": "Se7en", "genres": ["Crime", "Mystery", "Thriller"]},
]


def _ensure_finite_1d(values: list[float], name: str) -> np.ndarray:
    if not values:
        raise ValueError(f"{name} must contain at least one finite number.")
    arr = np.asarray(values, dtype=np.float64)
    if arr.ndim != 1 or not np.all(np.isfinite(arr)):
        raise ValueError(f"{name} must contain only finite numeric values (no NaN or Infinity).")
    return arr


def _ensure_finite_2d(matrix: list[list[float]], name: str) -> np.ndarray:
    if not matrix or not matrix[0]:
        raise ValueError(f"{name} must be a non-empty 2D matrix.")
    col_len = len(matrix[0])
    for row_idx, row in enumerate(matrix):
        if len(row) != col_len:
            raise ValueError(
                f"{name} must be rectangular: row {row_idx + 1} has {len(row)} columns, expected {col_len}."
            )
    arr = np.asarray(matrix, dtype=np.float64)
    if arr.ndim != 2 or not np.all(np.isfinite(arr)):
        raise ValueError(f"{name} must contain only finite numeric values (no NaN or Infinity).")
    return arr


def _round_matrix(arr: np.ndarray, digits: int = 4) -> list[list[float]]:
    return [[round(float(v), digits) for v in row] for row in arr]


# ---------------------------------------------------------------------------
# EXPERIMENT 1: USER PREFERENCE VECTORS
# ---------------------------------------------------------------------------
def run_preference_vector_experiment(
    genre_weights: dict[str, float],
    compare_weights: dict[str, float] | None = None,
    simulated_movie_title: str | None = None,
    simulated_movie_genres: list[str] | None = None,
    simulated_rating: float | None = None,
    sample_movies: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Build a 10D preference vector, normalize it, optionally update it via a simulated
    rating interaction, compare against an optional peer vector, and score movies."""
    if not genre_weights:
        raise ValueError("Provide at least one genre weight between 0 and 10.")

    cleaned_weights: dict[str, float] = {}
    for k, v in genre_weights.items():
        val = float(v)
        if not math.isfinite(val) or val < 0.0 or val > 10.0:
            raise ValueError(f"Weight for '{k}' must be a finite number between 0 and 10.")
        cleaned_weights[k] = val

    basis = list(CANONICAL_GENRES)
    raw_vec = build_user_preference_vector(
        genre_weights=cleaned_weights,
        genre_basis=basis,
        normalize=False,
    )
    norm_val = float(np.linalg.norm(raw_vec))
    unit_vec = l2_normalize(raw_vec)
    is_zero = norm_val == 0.0

    movies_pool = sample_movies if sample_movies else DEFAULT_SAMPLE_MOVIES
    movie_genres_list = [list(m.get("genres") or []) for m in movies_pool]
    movie_matrix_raw = build_movie_genre_matrix(movie_genres_list, genre_basis=basis, normalize_rows=False)
    movie_matrix_unit = build_movie_genre_matrix(movie_genres_list, genre_basis=basis, normalize_rows=True)

    # Optional dynamic update demonstration from a simulated user rating
    updated_unit_vec = unit_vec.copy()
    interaction_note = None
    if simulated_movie_genres and simulated_rating is not None:
        sim_score = float(simulated_rating)
        if not math.isfinite(sim_score) or sim_score < 1.0 or sim_score > 5.0:
            raise ValueError("Simulated rating must be between 1.0 and 5.0.")
        sim_movie_vec = build_movie_genre_matrix([simulated_movie_genres], genre_basis=basis, normalize_rows=True)
        updated_unit_vec = update_preference_vector_from_interactions(
            explicit_pref_vector=raw_vec,
            movie_genre_matrix=sim_movie_vec,
            rated_movie_indices=[0],
            rated_scores=[sim_score],
        )
        direction = "pulled toward" if sim_score > 3.0 else ("pushed away from" if sim_score < 3.0 else "unchanged by")
        interaction_note = (
            f"Simulated {sim_score:.1f}★ rating on '{simulated_movie_title or 'Sample Film'}' "
            f"({', '.join(simulated_movie_genres)}) {direction} those genre axes."
        )

    # Score movies using exact unit dot product
    scores = score_movies_by_preference(updated_unit_vec, movie_matrix_unit)
    movie_matches: list[dict[str, Any]] = []
    for idx, m in enumerate(movies_pool):
        m_raw = movie_matrix_raw[idx]
        m_unit = movie_matrix_unit[idx]
        dot_val = float(np.dot(updated_unit_vec, m_unit))
        movie_matches.append(
            {
                "title": m["title"],
                "genres": list(m["genres"]),
                "binary_vector": [int(x) for x in m_raw],
                "unit_vector": [round(float(x), 4) for x in m_unit],
                "dot_product": round(dot_val, 4),
                "match_percent": round(float(scores[idx]) * 100.0, 1),
            }
        )
    movie_matches.sort(key=lambda item: item["dot_product"], reverse=True)

    # Optional peer comparison
    peer_comparison = None
    if compare_weights is not None:
        cleaned_peer: dict[str, float] = {}
        for k, v in compare_weights.items():
            val = float(v)
            if not math.isfinite(val) or val < 0.0 or val > 10.0:
                raise ValueError(f"Comparison weight for '{k}' must be a finite number between 0 and 10.")
            cleaned_peer[k] = val
        peer_raw = build_user_preference_vector(genre_weights=cleaned_peer, genre_basis=basis, normalize=False)
        comp = compare_preference_vectors(raw_vec, peer_raw)
        peer_comparison = {
            "peer_raw_vector": [round(float(x), 4) for x in peer_raw],
            "peer_unit_vector": [round(float(x), 4) for x in l2_normalize(peer_raw)],
            "cosine_similarity": comp.cosine_similarity,
            "angle_degrees": comp.angle_degrees,
            "euclidean_distance": comp.euclidean_distance,
            "dot_product": comp.dot_product,
            "identical": comp.identical,
            "has_zero_vector": comp.has_zero_vector,
        }

    squared_terms = [f"{float(v):.1f}²" for v in raw_vec if v > 0]
    steps = [
        f"1. Ordered 10D genre basis G = ({', '.join(basis)}).",
        f"2. Raw preference vector p = [{', '.join(f'{v:.1f}' for v in raw_vec)}].",
        f"3. Euclidean (L2) norm ||p||₂ = sqrt({' + '.join(squared_terms) if squared_terms else '0'}) = {norm_val:.4f}.",
        (
            "4. Zero vector detected (||p||₂ = 0) → unit vector safely stays 0 without dividing by zero."
            if is_zero
            else f"4. Unit direction p̂ = p / {norm_val:.4f} = [{', '.join(f'{v:.3f}' for v in unit_vec)}]."
        ),
        (
            f"5. Interaction update: {interaction_note}"
            if interaction_note
            else "5. No simulated rating interaction applied; using explicit unit preference vector p̂ directly."
        ),
        (
            f"6. Top movie alignment via dot product (p̂ · m̂): '{movie_matches[0]['title']}' "
            f"scored {movie_matches[0]['dot_product']:.4f} ({movie_matches[0]['match_percent']}%)."
            if movie_matches
            else "6. No sample movies supplied."
        ),
    ]

    if is_zero:
        interpretation = (
            "All genre weights are zero, producing the zero vector 0 ∈ ℝ¹⁰. CineMatch safely guards "
            "against division by zero and assigns 0.0 preference alignment until the user picks genres or rates films."
        )
    else:
        top_dim_idx = int(np.argmax(updated_unit_vec))
        interpretation = (
            f"The user's strongest taste direction lies along '{basis[top_dim_idx]}' "
            f"(unit coordinate {updated_unit_vec[top_dim_idx]:.3f}). Movies whose binary genre vectors "
            f"point in a similar direction yield high dot products (top match: {movie_matches[0]['title']}), "
            f"while movies sharing no genres are orthogonal (dot product = 0)."
        )

    return {
        "basis": basis,
        "raw_vector": [round(float(v), 4) for v in raw_vec],
        "norm": round(norm_val, 6),
        "unit_vector": [round(float(v), 4) for v in unit_vec],
        "updated_unit_vector": [round(float(v), 4) for v in updated_unit_vec],
        "is_zero_vector": is_zero,
        "interaction_note": interaction_note,
        "movie_matches": movie_matches,
        "peer_comparison": peer_comparison,
        "steps": steps,
        "interpretation": interpretation,
    }


# ---------------------------------------------------------------------------
# EXPERIMENT 2: USER-MOVIE RATING MATRIX
# ---------------------------------------------------------------------------
def run_rating_matrix_experiment(
    users: list[str],
    movies: list[str],
    matrix: list[list[float | None]],
) -> dict[str, Any]:
    """Construct R in R^{m x n}, compute sparsity, baselines, and mean-centered matrix R_c."""
    if not users or not movies or not matrix:
        raise ValueError("Users, movies, and rating matrix must all be non-empty.")
    if len(matrix) != len(users):
        raise ValueError(f"Matrix row count ({len(matrix)}) must match user count ({len(users)}).")
    if len(users) > 12 or len(movies) > 15:
        raise ValueError("Sandbox rating matrix supports up to 12 users and 15 movies.")

    ratings_tuples: list[tuple[int, int, float]] = []
    for r_idx, row in enumerate(matrix):
        if len(row) != len(movies):
            raise ValueError(
                f"Row {r_idx + 1} has {len(row)} columns, expected {len(movies)} to match movies."
            )
        for c_idx, cell in enumerate(row):
            if cell is None:
                continue
            val = float(cell)
            if not math.isfinite(val) or val < 1.0 or val > 5.0:
                raise ValueError(
                    f"Rating at ({users[r_idx]}, {movies[c_idx]}) must be null (unrated) or between 1.0 and 5.0."
                )
            ratings_tuples.append((r_idx + 1, c_idx + 1, val))

    user_ids = list(range(1, len(users) + 1))
    movie_ids = list(range(1, len(movies) + 1))
    r_data = build_rating_matrix(user_ids=user_ids, movie_ids=movie_ids, ratings=ratings_tuples)

    total_cells = len(users) * len(movies)
    missing_count = total_cells - r_data.observed_count
    raw_serializable = [
        [None if np.isnan(v) else round(float(v), 2) for v in row]
        for row in r_data.raw_matrix
    ]
    centered_serializable = _round_matrix(r_data.centered_matrix, 4)

    steps = [
        f"1. Constructed Rating Matrix R of shape {len(users)} × {len(movies)} = {total_cells} cells.",
        f"2. Observed ratings |Ω| = {r_data.observed_count}; missing entries = {missing_count} (sparsity = {r_data.sparsity * 100:.1f}%).",
        f"3. Global rating mean μ = {r_data.global_mean:.4f} (computed strictly over observed entries).",
        "4. Computed per-user baselines b_u (users with 0 or constant ratings fall back to global/neutral baseline to avoid zero-collapsing).",
        "5. Mean-centered observed cells via R_c[u, j] = R[u, j] - b_u while keeping unobserved cells at 0.0 deviation (never 0 stars).",
    ]

    if r_data.observed_count == 0:
        interpretation = (
            "The matrix has zero observed ratings (100% sparse). All baselines safely fall back to the neutral "
            "3.0 midpoint and R_c is the zero matrix without producing NaN."
        )
    else:
        interpretation = (
            f"With {r_data.observed_count} observed ratings across {total_cells} possible pairs "
            f"({r_data.sparsity * 100:.1f}% sparse), mean-centering removes personal grading bias: positive cells "
            f"in R_c indicate movies a user liked MORE than their average, while negative cells indicate dislikes."
        )

    return {
        "shape": [len(users), len(movies)],
        "users": users,
        "movies": movies,
        "raw_matrix": raw_serializable,
        "centered_matrix": centered_serializable,
        "total_cells": total_cells,
        "observed_count": r_data.observed_count,
        "missing_count": missing_count,
        "sparsity_percent": round(r_data.sparsity * 100.0, 2),
        "global_mean": round(r_data.global_mean, 4),
        "user_means": [round(float(x), 4) for x in r_data.user_means],
        "centering_baselines": [round(float(x), 4) for x in r_data.centering_baselines],
        "item_means": [round(float(x), 4) for x in r_data.item_means],
        "steps": steps,
        "interpretation": interpretation,
    }


# ---------------------------------------------------------------------------
# EXPERIMENT 3: COSINE SIMILARITY
# ---------------------------------------------------------------------------
def run_cosine_similarity_experiment(
    vector_a: list[float],
    vector_b: list[float],
    labels: list[str] | None = None,
) -> dict[str, Any]:
    """Compute exact step-by-step cosine similarity between two custom vectors A and B."""
    a = _ensure_finite_1d(vector_a, "vector_a")
    b = _ensure_finite_1d(vector_b, "vector_b")
    if a.shape != b.shape:
        raise ValueError(
            f"Vector dimensions must match: Vector A has {a.shape[0]} values, Vector B has {b.shape[0]} values."
        )
    if a.shape[0] > 20:
        raise ValueError("Vectors may have at most 20 dimensions in the interactive sandbox.")

    dim_labels = (
        list(labels)[: a.shape[0]]
        if labels and len(labels) >= a.shape[0]
        else [f"d{i + 1}" for i in range(a.shape[0])]
    )

    products = a * b
    dot_product = float(np.dot(a, b))
    mag_a = float(np.linalg.norm(a))
    mag_b = float(np.linalg.norm(b))
    denominator = mag_a * mag_b
    distance = float(np.linalg.norm(a - b))
    identical = bool(np.allclose(a, b, atol=1e-9))
    has_zero_vector = bool(mag_a == 0.0 or mag_b == 0.0)

    if has_zero_vector:
        similarity = 0.0
        angle_deg = 90.0
        # Cross-check with CineMatch's matrix cosine routine
        sim_mat = compute_cosine_similarity_matrix(np.vstack([a, b]))
        assert abs(float(sim_mat[0, 1]) - similarity) < 1e-9
    else:
        similarity = float(np.clip(dot_product / denominator, -1.0, 1.0))
        angle_deg = float(np.degrees(np.arccos(similarity)))
        sim_mat = compute_cosine_similarity_matrix(np.vstack([a, b]))
        assert abs(float(sim_mat[0, 1]) - similarity) < 1e-6

    dot_expr = " + ".join(f"({a[i]:.2g}×{b[i]:.2g})" for i in range(a.shape[0]))
    mag_a_expr = " + ".join(f"{a[i]:.2g}²" for i in range(a.shape[0]))
    mag_b_expr = " + ".join(f"{b[i]:.2g}²" for i in range(b.shape[0]))

    steps = [
        f"1. Element-wise products: {dot_expr} = {dot_product:.4f} (Dot Product A · B).",
        f"2. Magnitude of A: ||A||₂ = sqrt({mag_a_expr}) = {mag_a:.4f}.",
        f"3. Magnitude of B: ||B||₂ = sqrt({mag_b_expr}) = {mag_b:.4f}.",
        f"4. Denominator: ||A||₂ × ||B||₂ = {mag_a:.4f} × {mag_b:.4f} = {denominator:.4f}.",
        (
            "5. Zero-vector safeguard triggered (denominator = 0) → safely returning cos(θ) = 0.0 instead of dividing by zero."
            if has_zero_vector
            else f"5. Cosine Similarity: cos(θ) = {dot_product:.4f} / {denominator:.4f} = {similarity:.6f} (angle θ = {angle_deg:.2f}°)."
        ),
    ]

    if has_zero_vector:
        interpretation = (
            "At least one input is the zero vector (magnitude 0). Division by zero is safely avoided, "
            "returning similarity = 0.0 (no directional overlap, such as a brand-new user with 0 ratings)."
        )
    elif similarity >= 0.9999:
        interpretation = (
            "Perfect directional alignment (cos(θ) = +1.0, θ = 0°). Both vectors point in the exact same "
            "taste direction — even if their magnitudes differ."
        )
    elif similarity >= 0.6:
        interpretation = (
            f"Strong positive similarity (cos(θ) = {similarity:.3f}, θ = {angle_deg:.1f}°). "
            "In CineMatch, these two users/movies are strong nearest neighbors."
        )
    elif similarity > 0.1:
        interpretation = (
            f"Moderate positive similarity (cos(θ) = {similarity:.3f}, θ = {angle_deg:.1f}°). "
            "They share partial overlap in preferences."
        )
    elif similarity >= -0.1:
        interpretation = (
            f"Nearly orthogonal (cos(θ) = {similarity:.3f}, θ = {angle_deg:.1f}°). "
            "Their tastes are independent / uncorrelated."
        )
    elif similarity > -0.6:
        interpretation = (
            f"Moderate negative similarity (cos(θ) = {similarity:.3f}, θ = {angle_deg:.1f}°). "
            "These vectors tend to disagree on rated movies."
        )
    else:
        interpretation = (
            f"Strongly opposite tastes (cos(θ) = {similarity:.3f}, θ = {angle_deg:.1f}°). "
            "What one vector rates high, the other rates low."
        )

    return {
        "labels": dim_labels,
        "vector_a": [round(float(x), 4) for x in a],
        "vector_b": [round(float(x), 4) for x in b],
        "elementwise_products": [round(float(x), 4) for x in products],
        "dot_product": round(dot_product, 6),
        "magnitude_a": round(mag_a, 6),
        "magnitude_b": round(mag_b, 6),
        "denominator": round(denominator, 6),
        "cosine_similarity": round(similarity, 6),
        "angle_degrees": round(angle_deg, 4),
        "euclidean_distance": round(distance, 6),
        "identical": identical,
        "has_zero_vector": has_zero_vector,
        "steps": steps,
        "interpretation": interpretation,
    }


# ---------------------------------------------------------------------------
# EXPERIMENT 4: MATRIX FACTORIZATION
# ---------------------------------------------------------------------------
def run_matrix_factorization_experiment(
    users: list[str],
    movies: list[str],
    matrix: list[list[float | None]],
    latent_factors: int = 2,
    regularization: float = 0.05,
    epochs: int = 120,
) -> dict[str, Any]:
    """Factorize a custom sparse rating matrix R into P (m x k) and Q^T (k x n) via SGD."""
    if not users or not movies or not matrix:
        raise ValueError("Users, movies, and matrix must be non-empty.")
    if len(matrix) != len(users) or len(users) < 2 or len(movies) < 2:
        raise ValueError("Provide at least 2 users and 2 movies with matching matrix dimensions.")
    if len(users) > 10 or len(movies) > 12:
        raise ValueError("Sandbox Matrix Factorization supports up to 10 users and 12 movies.")
    if latent_factors < 1 or latent_factors > 6:
        raise ValueError("Latent factors k must be between 1 and 6.")
    if not math.isfinite(regularization) or regularization < 0.0 or regularization > 1.0:
        raise ValueError("Regularization λ must be between 0.0 and 1.0.")
    if epochs < 10 or epochs > 300:
        raise ValueError("Epochs must be between 10 and 300.")

    ratings_tuples: list[tuple[int, int, float]] = []
    for r_idx, row in enumerate(matrix):
        if len(row) != len(movies):
            raise ValueError(f"Row {r_idx + 1} has {len(row)} columns, expected {len(movies)}.")
        for c_idx, cell in enumerate(row):
            if cell is None:
                continue
            val = float(cell)
            if not math.isfinite(val) or val < 1.0 or val > 5.0:
                raise ValueError(
                    f"Rating at ({users[r_idx]}, {movies[c_idx]}) must be null or between 1.0 and 5.0."
                )
            ratings_tuples.append((r_idx + 1, c_idx + 1, val))

    if not ratings_tuples:
        raise ValueError("At least 1 observed rating is required to train Matrix Factorization.")

    r_data = build_rating_matrix(
        user_ids=list(range(1, len(users) + 1)),
        movie_ids=list(range(1, len(movies) + 1)),
        ratings=ratings_tuples,
    )
    mf = fit_matrix_factorization(
        rating_data=r_data,
        latent_factors=latent_factors,
        regularization=regularization,
        epochs=epochs,
        seed=42,
    )

    raw_out = [[None if np.isnan(v) else round(float(v), 2) for v in row] for row in r_data.raw_matrix]
    pred_out = _round_matrix(mf.predicted_matrix, 3)
    error_out = [
        [
            None if np.isnan(r_data.raw_matrix[i, j]) else round(float(r_data.raw_matrix[i, j] - mf.predicted_matrix[i, j]), 3)
            for j in range(len(movies))
        ]
        for i in range(len(users))
    ]

    missing_predictions: list[dict[str, Any]] = []
    for i in range(len(users)):
        for j in range(len(movies)):
            if not r_data.observed_mask[i, j]:
                missing_predictions.append(
                    {
                        "user": users[i],
                        "movie": movies[j],
                        "predicted_rating": round(float(mf.predicted_matrix[i, j]), 3),
                    }
                )
    missing_predictions.sort(key=lambda item: item["predicted_rating"], reverse=True)

    initial_rmse = mf.loss_history[0]["rmse"] if mf.loss_history else mf.rmse
    steps = [
        f"1. Loaded rating matrix R ({len(users)} × {len(movies)}) with {mf.observed_count} observed ratings and global mean μ = {mf.global_mean:.3f}.",
        f"2. Initialized dense latent matrices P ({len(users)} × {latent_factors}) and Q ({len(movies)} × {latent_factors}) plus user/movie biases.",
        f"3. Trained L2-regularized SGD (λ = {regularization}) strictly on observed entries Ω for {epochs} epochs.",
        f"4. Observed RMSE converged from {initial_rmse:.4f} → {mf.rmse:.4f}.",
        f"5. Reconstructed full rating matrix R̂ = clip(μ + b_u + b_i + P · Qᵀ, 1, 5), predicting {len(missing_predictions)} previously unrated cells.",
    ]

    interpretation = (
        f"Matrix Factorization compressed the {len(users)}×{len(movies)} sparse matrix into {latent_factors} hidden "
        f"latent dimensions per user (P) and per movie (Qᵀ), lowering observed RMSE from {initial_rmse:.3f} to {mf.rmse:.3f}. "
        + (
            f"The strongest newly predicted unseen pair is {missing_predictions[0]['user']} → "
            f"{missing_predictions[0]['movie']} ({missing_predictions[0]['predicted_rating']:.2f}★)."
            if missing_predictions
            else "All cells were already observed; reconstructed values closely match the original matrix."
        )
    )

    return {
        "users": users,
        "movies": movies,
        "shapes": {
            "R": [len(users), len(movies)],
            "P": [int(mf.P.shape[0]), int(mf.P.shape[1])],
            "Q_T": [int(mf.Q.T.shape[0]), int(mf.Q.T.shape[1])],
            "R_hat": [int(mf.predicted_matrix.shape[0]), int(mf.predicted_matrix.shape[1])],
        },
        "global_mean": round(mf.global_mean, 4),
        "user_biases": [round(float(x), 4) for x in mf.user_biases],
        "item_biases": [round(float(x), 4) for x in mf.item_biases],
        "original_matrix": raw_out,
        "P_matrix": _round_matrix(mf.P, 4),
        "Q_T_matrix": _round_matrix(mf.Q.T, 4),
        "reconstructed_matrix": pred_out,
        "observed_error_matrix": error_out,
        "initial_rmse": round(float(initial_rmse), 6),
        "final_rmse": mf.rmse,
        "loss_history": mf.loss_history,
        "missing_predictions": missing_predictions[:8],
        "steps": steps,
        "interpretation": interpretation,
    }


# ---------------------------------------------------------------------------
# EXPERIMENT 5: EIGENVALUES & EIGENVECTORS
# ---------------------------------------------------------------------------
def run_eigenvalue_experiment(matrix: list[list[float]]) -> dict[str, Any]:
    """Compute eigenvalues, eigenvectors, and exact Av = λv verification for a square matrix A."""
    A = _ensure_finite_2d(matrix, "matrix")
    rows, cols = A.shape
    if rows != cols:
        raise ValueError(
            f"Eigenvalue decomposition requires a square matrix (n × n), but received {rows} × {cols}."
        )
    if rows < 2 or rows > 8:
        raise ValueError("Provide a square matrix between 2 × 2 and 8 × 8.")

    is_symmetric = bool(np.allclose(A, A.T, atol=1e-8))
    has_complex = False

    if is_symmetric:
        A_sym = 0.5 * (A + A.T)
        vals, vecs = np.linalg.eigh(A_sym)
        order = np.argsort(vals)[::-1]
        vals = vals[order]
        vecs = vecs[:, order]
    else:
        raw_vals, raw_vecs = np.linalg.eig(A)
        has_complex = bool(np.any(np.abs(np.imag(raw_vals)) > 1e-7))
        order = np.argsort(np.abs(raw_vals))[::-1]
        vals = raw_vals[order]
        vecs = raw_vecs[:, order]

    trace_val = float(np.trace(A))
    det_val = float(np.linalg.det(A))
    is_psd = bool(is_symmetric and np.all(np.real(vals) >= -1e-8))

    total_pos = float(np.sum(np.maximum(np.real(vals), 0.0))) if is_psd else 0.0
    pairs: list[dict[str, Any]] = []
    max_error = 0.0

    for i in range(rows):
        lam = vals[i]
        v = vecs[:, i]
        av = A @ v
        lam_v = lam * v
        err = float(np.linalg.norm(av - lam_v))
        max_error = max(max_error, err)

        if np.iscomplexobj(lam) and abs(float(np.imag(lam))) > 1e-7:
            lam_display = f"{float(np.real(lam)):.4f} {'+' if float(np.imag(lam)) >= 0 else '-'} {abs(float(np.imag(lam))):.4f}i"
            lam_real = round(float(np.real(lam)), 6)
            lam_imag = round(float(np.imag(lam)), 6)
            v_out = [f"{float(np.real(c)):.3f}{'+' if float(np.imag(c)) >= 0 else '-'}{abs(float(np.imag(c))):.3f}i" for c in v]
            av_out = [f"{float(np.real(c)):.3f}{'+' if float(np.imag(c)) >= 0 else '-'}{abs(float(np.imag(c))):.3f}i" for c in av]
            lv_out = [f"{float(np.real(c)):.3f}{'+' if float(np.imag(c)) >= 0 else '-'}{abs(float(np.imag(c))):.3f}i" for c in lam_v]
        else:
            lam_real = round(float(np.real(lam)), 6)
            lam_imag = 0.0
            lam_display = f"{lam_real:.4f}"
            v_real = np.real(v)
            av_real = np.real(av)
            lv_real = np.real(lam_v)
            v_out = [round(float(c), 4) for c in v_real]
            av_out = [round(float(c), 4) for c in av_real]
            lv_out = [round(float(c), 4) for c in lv_real]

        evr = round(max(lam_real, 0.0) / total_pos, 4) if (is_psd and total_pos > 1e-12) else None
        pairs.append(
            {
                "index": i + 1,
                "eigenvalue_display": lam_display,
                "eigenvalue_real": lam_real,
                "eigenvalue_imag": lam_imag,
                "eigenvector": v_out,
                "Av": av_out,
                "lambda_v": lv_out,
                "verification_error": float(f"{err:.3e}"),
                "explained_variance_ratio": evr,
            }
        )

    eig_sum_real = round(float(np.sum(np.real(vals))), 6)
    eig_prod_real = round(float(np.real(np.prod(vals))), 6)

    steps = [
        f"1. Validated square matrix A of size {rows} × {rows}. Symmetry check (A == Aᵀ): {'Symmetric' if is_symmetric else 'Non-symmetric'}.",
        f"2. Solved A v = λ v using {'numpy.linalg.eigh (symmetric spectral solver)' if is_symmetric else 'numpy.linalg.eig (general solver)'}.",
        f"3. Trace identity: tr(A) = {trace_val:.4f} vs. Σ λᵢ = {eig_sum_real:.4f}.",
        f"4. Determinant identity: det(A) = {det_val:.4f} vs. Π λᵢ = {eig_prod_real:.4f}.",
        f"5. Verified A vᵢ = λᵢ vᵢ across all {rows} eigenpairs: max residual ||Av − λv||₂ = {max_error:.2e}.",
    ]

    if is_symmetric and is_psd:
        interpretation = (
            f"Because A is real symmetric and positive semi-definite (just like CineMatch's rating covariance matrix), "
            f"all eigenvalues are real and non-negative, eigenvectors are mutually orthogonal, and the leading axis "
            f"λ₁ = {pairs[0]['eigenvalue_real']:.4f} captures {(pairs[0]['explained_variance_ratio'] or 0) * 100:.1f}% of variance. "
            f"Note: In CineMatch, eigenvalues serve as an analytical spectral diagnostic (linked to SVD via σᵢ² = (m−1)λᵢ), "
            f"not a direct recommendation ranking weight."
        )
    elif is_symmetric:
        interpretation = (
            f"A is real symmetric, so all eigenvalues are guaranteed real and eigenvectors are orthogonal. "
            f"Negative eigenvalues indicate stretching with direction reversal along those axes (max Av = λv error: {max_error:.2e})."
        )
    else:
        interpretation = (
            f"A is non-symmetric; {'it has complex conjugate eigenvalues (rotational component)' if has_complex else 'its eigenvalues happen to be real, though eigenvectors need not be orthogonal'}. "
            f"All eigenpairs satisfy Av = λv with max residual {max_error:.2e}."
        )

    return {
        "shape": [rows, cols],
        "original_matrix": _round_matrix(A, 4),
        "is_symmetric": is_symmetric,
        "is_psd": is_psd,
        "has_complex_eigenvalues": has_complex,
        "trace": round(trace_val, 6),
        "eigenvalue_sum": eig_sum_real,
        "determinant": round(det_val, 6),
        "eigenvalue_product": eig_prod_real,
        "max_verification_error": float(f"{max_error:.3e}"),
        "eigenpairs": pairs,
        "steps": steps,
        "interpretation": interpretation,
    }


# ---------------------------------------------------------------------------
# EXPERIMENT 6: SINGULAR VALUE DECOMPOSITION (SVD)
# ---------------------------------------------------------------------------
def run_svd_experiment(matrix: list[list[float]], rank_k: int = 2) -> dict[str, Any]:
    """Compute economy NumPy SVD (X = U Σ Vᵀ), rank-k reconstruction, and exact Frobenius error."""
    X = _ensure_finite_2d(matrix, "matrix")
    m, n = X.shape
    if m < 2 or n < 2 or m > 10 or n > 10:
        raise ValueError("Provide a matrix between 2 × 2 and 10 × 10.")
    r = min(m, n)
    if rank_k < 1 or rank_k > r:
        raise ValueError(f"rank_k must be between 1 and min(m, n) = {r}.")

    U, s, Vt = np.linalg.svd(X, full_matrices=False)
    U_k = U[:, :rank_k]
    s_k = s[:rank_k]
    Sigma_k = np.diag(s_k)
    Vt_k = Vt[:rank_k, :]

    X_full = (U * s[np.newaxis, :]) @ Vt
    X_k = U_k @ Sigma_k @ Vt_k

    frob_orig = float(np.linalg.norm(X, ord="fro"))
    frob_full_err = float(np.linalg.norm(X - X_full, ord="fro"))
    frob_k_err = float(np.linalg.norm(X - X_k, ord="fro"))
    rel_err_pct = (frob_k_err / frob_orig * 100.0) if frob_orig > 1e-12 else 0.0
    total_energy = float(np.sum(s ** 2))
    retained_energy_pct = (float(np.sum(s_k ** 2)) / total_energy * 100.0) if total_energy > 1e-12 else 100.0

    # Per-rank comparison table (Eckart-Young monotonicity demonstration)
    rank_curve: list[dict[str, Any]] = []
    for k in range(1, r + 1):
        xk = (U[:, :k] * s[:k][np.newaxis, :]) @ Vt[:k, :]
        err_k = float(np.linalg.norm(X - xk, ord="fro"))
        energy_k = (float(np.sum(s[:k] ** 2)) / total_energy * 100.0) if total_energy > 1e-12 else 100.0
        rank_curve.append(
            {
                "k": k,
                "singular_value": round(float(s[k - 1]), 5),
                "retained_energy_percent": round(energy_k, 2),
                "frobenius_error": round(err_k, 5),
            }
        )

    steps = [
        f"1. Computed economy SVD via numpy.linalg.svd on X ({m} × {n}), yielding r = min({m}, {n}) = {r} singular values.",
        f"2. Singular values: σ = [{', '.join(f'{val:.4f}' for val in s)}]. Full reconstruction error ||X − UΣVᵀ||_F = {frob_full_err:.2e}.",
        f"3. Truncated to rank k = {rank_k}: U_k ({m}×{rank_k}), Σ_k ({rank_k}×{rank_k}), V_kᵀ ({rank_k}×{n}).",
        f"4. Reconstructed X_k = U_k · Σ_k · V_kᵀ: Frobenius error ||X − X_k||_F = {frob_k_err:.4f} ({rel_err_pct:.2f}% relative error).",
        f"5. Retained Frobenius energy = {retained_energy_pct:.2f}% (optimal rank-{rank_k} approximation by Eckart–Young–Mirsky theorem).",
    ]

    interpretation = (
        f"Retaining {rank_k} of {r} singular values captures {retained_energy_pct:.1f}% of the matrix's total "
        f"Frobenius energy with reconstruction error {frob_k_err:.4f}. In CineMatch collaborative filtering, "
        f"truncating small noisy singular values compresses user/movie ratings into clean latent concepts so missing "
        f"ratings can be predicted accurately."
    )

    return {
        "shapes": {
            "X": [m, n],
            "U_k": [m, rank_k],
            "Sigma_k": [rank_k, rank_k],
            "Vt_k": [rank_k, n],
            "X_k": [m, n],
        },
        "rank_k": rank_k,
        "max_rank": r,
        "original_matrix": _round_matrix(X, 4),
        "U_k": _round_matrix(U_k, 4),
        "singular_values": [round(float(v), 5) for v in s],
        "Sigma_k": _round_matrix(Sigma_k, 4),
        "Vt_k": _round_matrix(Vt_k, 4),
        "reconstructed_matrix": _round_matrix(X_k, 4),
        "full_reconstruction_error": float(f"{frob_full_err:.3e}"),
        "frobenius_error": round(frob_k_err, 6),
        "relative_error_percent": round(rel_err_pct, 2),
        "retained_energy_percent": round(retained_energy_pct, 2),
        "rank_curve": rank_curve,
        "steps": steps,
        "interpretation": interpretation,
    }
