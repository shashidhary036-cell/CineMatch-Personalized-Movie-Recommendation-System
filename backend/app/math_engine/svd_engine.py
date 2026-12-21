"""Module 6: Singular Value Decomposition (SVD).

Implements truncated Singular Value Decomposition directly using NumPy
(`numpy.linalg.svd`) to compress the centered User-Item Rating Matrix into a
low-rank latent concept space, compute retained spectral energy, project users
and movies into 2D latent coordinates, and generate low-rank rating predictions.

Mathematical Formulation
------------------------
Given the mean-centered rating matrix R_c in R^{m x n}:

    R_c = U @ diag(s) @ V^T

where:
- U in R^{m x r} has orthonormal left singular vectors (user concept coordinates),
- s = (sigma_1, ..., sigma_r) contains non-negative singular values in descending order,
- V^T in R^{r x n} has orthonormal right singular vectors (movie concept coordinates),
- r = min(m, n).

Eckart-Young-Mirsky Optimal Rank-k Approximation:
Retaining the top k <= r singular values produces the closest rank-k matrix
in Frobenius and spectral norm:

    R_c^(k) = U_k @ diag(s_k) @ V_k^T

Retained Frobenius Energy Ratio:
    E_k = (Sum_{i=1}^k sigma_i^2) / (Sum_{j=1}^r sigma_j^2)

Predicted Ratings (adding back per-user centering baselines b_u):
    R_hat = clip(b_u @ 1^T + U_k @ diag(s_k) @ V_k^T, 1.0, 5.0)

Time Complexity
---------------
- Economy SVD via LAPACK (`full_matrices=False`): O(m * n * min(m, n))
- Rank-k reconstruction U_k @ Sigma_k @ V_k^T: O(m * n * k)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping

import numpy as np

from app.math_engine.rating_matrix import RatingMatrixData


@dataclass
class SVDResult:
    """Truncated NumPy SVD decomposition, energy metrics, projections, and predictions."""

    U_k: np.ndarray  # (m x k_eff)
    singular_values: np.ndarray  # All r singular values
    singular_values_k: np.ndarray  # Retained top k_eff singular values
    Vt_k: np.ndarray  # (k_eff x n)
    rank_k: int
    effective_rank: int
    retained_energy_ratio: float
    reconstructed_centered: np.ndarray  # (m x n)
    predicted_matrix: np.ndarray  # (m x n) clipped to [1.0, 5.0]
    reconstruction_rmse: float
    movie_projections_2d: list[dict[str, float | int | str]]
    user_projections_2d: list[dict[str, float | int | str]]


def compute_svd(
    rating_data: RatingMatrixData,
    rank_k: int = 4,
    movie_titles: Mapping[int, str] | None = None,
    user_names: Mapping[int, str] | None = None,
) -> SVDResult:
    """Perform NumPy SVD on `rating_data.centered_matrix` and retain top-k singular values.

    Handles edge cases gracefully:
    - Empty matrices or zero observed ratings: returns clean zero singular values and
      baseline predictions without raising errors.
    - Requested rank_k > min(m, n): automatically clamps effective_rank = min(k, m, n).
    - Effective rank == 1: 2D projections populate x = sigma_1 * v_1 and y = 0.0.

    Time Complexity: O(m * n * min(m, n))
    """
    R_c = rating_data.centered_matrix
    m_users, n_movies = R_c.shape
    requested_k = max(1, int(rank_k))

    if m_users == 0 or n_movies == 0:
        empty_1d = np.zeros(0, dtype=np.float64)
        empty_2d = np.zeros((m_users, n_movies), dtype=np.float64)
        return SVDResult(
            U_k=np.zeros((m_users, 0), dtype=np.float64),
            singular_values=empty_1d,
            singular_values_k=empty_1d,
            Vt_k=np.zeros((0, n_movies), dtype=np.float64),
            rank_k=requested_k,
            effective_rank=0,
            retained_energy_ratio=0.0,
            reconstructed_centered=empty_2d,
            predicted_matrix=empty_2d.copy(),
            reconstruction_rmse=0.0,
            movie_projections_2d=[],
            user_projections_2d=[],
        )

    U, s, Vt = np.linalg.svd(R_c, full_matrices=False)
    r = s.size
    k_eff = min(requested_k, r)

    U_k = U[:, :k_eff]
    s_k = s[:k_eff]
    Vt_k = Vt[:k_eff, :]

    total_energy = float(np.sum(s ** 2))
    retained_energy = (
        float(np.sum(s_k ** 2) / total_energy) if total_energy > 1e-12 else 0.0
    )

    # Low-rank centered reconstruction: U_k @ diag(s_k) @ Vt_k
    reconstructed_centered = (U_k * s_k[np.newaxis, :]) @ Vt_k
    predicted_raw = rating_data.centering_baselines[:, np.newaxis] + reconstructed_centered
    predicted_matrix = np.clip(predicted_raw, 1.0, 5.0)

    if rating_data.observed_count > 0:
        obs_true = rating_data.raw_matrix[rating_data.observed_mask]
        obs_pred = predicted_matrix[rating_data.observed_mask]
        rmse = float(np.sqrt(np.mean((obs_true - obs_pred) ** 2)))
    else:
        rmse = 0.0

    # 2D movie concept coordinates: V_k @ diag(s_k) (scaled by singular values)
    movie_coords = Vt_k.T * s_k[np.newaxis, :]  # shape (n_movies, k_eff)
    movie_projections: list[dict[str, float | int | str]] = []
    for idx, mid in enumerate(rating_data.movie_ids):
        x_val = float(movie_coords[idx, 0]) if k_eff >= 1 else 0.0
        y_val = float(movie_coords[idx, 1]) if k_eff >= 2 else 0.0
        movie_projections.append(
            {
                "movie_id": mid,
                "title": (movie_titles or {}).get(mid, f"Movie {mid}"),
                "x": round(x_val, 5),
                "y": round(y_val, 5),
            }
        )

    # 2D user concept coordinates: U_k @ diag(s_k)
    user_coords = U_k * s_k[np.newaxis, :]  # shape (m_users, k_eff)
    user_projections: list[dict[str, float | int | str]] = []
    for idx, uid in enumerate(rating_data.user_ids):
        x_val = float(user_coords[idx, 0]) if k_eff >= 1 else 0.0
        y_val = float(user_coords[idx, 1]) if k_eff >= 2 else 0.0
        user_projections.append(
            {
                "user_id": uid,
                "name": (user_names or {}).get(uid, f"User {uid}"),
                "x": round(x_val, 5),
                "y": round(y_val, 5),
            }
        )

    return SVDResult(
        U_k=U_k,
        singular_values=s,
        singular_values_k=s_k,
        Vt_k=Vt_k,
        rank_k=requested_k,
        effective_rank=k_eff,
        retained_energy_ratio=round(retained_energy, 6),
        reconstructed_centered=reconstructed_centered,
        predicted_matrix=predicted_matrix,
        reconstruction_rmse=round(rmse, 6),
        movie_projections_2d=movie_projections,
        user_projections_2d=user_projections,
    )
