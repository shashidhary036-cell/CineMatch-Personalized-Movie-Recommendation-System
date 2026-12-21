"""Module 5: Eigenvalue and Eigenvector Spectral Analysis.

Constructs a symmetric positive semi-definite (PSD) covariance/Gram matrix from
the centered User-Item Rating Matrix and performs exact eigendecomposition via
NumPy's symmetric eigensolver (`numpy.linalg.eigh`).

Mathematical Formulation
------------------------
Let R_c in R^{m x n} be the mean-centered rating matrix (missing entries = 0).

1. Item-space symmetric covariance/Gram matrix:
       A_item = (1 / max(m - 1, 1)) * R_c^T @ R_c   in R^{n x n}
   (Or user-space symmetric covariance matrix:
       A_user = (1 / max(n - 1, 1)) * R_c @ R_c^T   in R^{m x m})

2. Spectral Theorem for real symmetric matrices:
   Since A = A^T and A is PSD (x^T A x = ||R_c x||_2^2 / denom >= 0):
       A = V Lambda V^T
       A v_i = lambda_i v_i,   with lambda_1 >= lambda_2 >= ... >= lambda_p >= 0
       V^T V = I_p (orthonormal eigenvectors).

What the Resulting Components Represent
---------------------------------------
- Each **eigenvalue** lambda_i measures the rating variance captured along the
  i-th orthogonal principal axis (taste dimension).
- The **explained variance ratio** lambda_i / tr(A) tells what fraction of total
  rating structure is explained by component i.
- Each **eigenvector** v_i in R^n is a latent cinema taste direction whose largest
  positive and negative loadings identify movies (and their genres) that strongly
  co-vary or contrast across viewers (e.g., Cerebral Sci-Fi vs. Classical Drama).

Time Complexity
---------------
- Forming A_item = R_c^T @ R_c: O(m * n^2)
- Symmetric eigendecomposition `eigh(A_item)`: O(n^3)
- Total (item mode): O(m * n^2 + n^3)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping

import numpy as np

from app.math_engine.rating_matrix import RatingMatrixData


@dataclass
class ComponentInterpretation:
    """Data-driven explanation of what a principal eigenvector represents."""

    component_index: int
    eigenvalue: float
    explained_variance_ratio: float
    cumulative_variance_ratio: float
    top_positive_labels: list[tuple[str, float]]
    top_negative_labels: list[tuple[str, float]]
    summary: str


@dataclass
class EigenAnalysisResult:
    """Exact spectral decomposition outputs for a symmetric rating Gram matrix."""

    matrix_type: str
    symmetric_matrix: np.ndarray
    eigenvalues: np.ndarray
    eigenvectors: np.ndarray  # Columns v_i correspond to eigenvalues[i]
    explained_variance_ratio: np.ndarray
    cumulative_variance_ratio: np.ndarray
    trace: float
    leading_eigenvalue: float
    condition_number: float | None
    top_k_variance: float
    max_eigen_residual: float
    interpretations: list[ComponentInterpretation]


def analyze_eigen_spectrum(
    rating_data: RatingMatrixData,
    mode: str = "item_covariance",
    top_k: int = 4,
    item_labels: Mapping[int, str] | None = None,
    user_labels: Mapping[int, str] | None = None,
) -> EigenAnalysisResult:
    """Compute eigenvalues, eigenvectors, and component interpretations on a symmetric matrix.

    Parameters
    ----------
    rating_data:
        RatingMatrixData with mean-centered ratings.
    mode:
        - "item_covariance": A = R_c^T R_c / max(m-1, 1) (n x n symmetric PSD)
        - "user_covariance": A = R_c R_c^T / max(n-1, 1) (m x m symmetric PSD)
    top_k:
        Number of leading principal components to summarize and interpret.
    item_labels:
        Optional mapping from movie_id -> human-readable movie title/genre label.
    user_labels:
        Optional mapping from user_id -> human-readable user label.

    Time Complexity: O(m * n^2 + n^3) for item_covariance; O(n * m^2 + m^3) for user_covariance.
    """
    R_c = rating_data.centered_matrix
    m_users, n_movies = R_c.shape

    if mode == "user_covariance":
        dim = m_users
        denom = float(max(n_movies - 1, 1))
        A = (R_c @ R_c.T) / denom if dim > 0 else np.zeros((0, 0), dtype=np.float64)
        ids = rating_data.user_ids
        label_map = user_labels or {uid: f"User {uid}" for uid in ids}
    else:
        mode = "item_covariance"
        dim = n_movies
        denom = float(max(m_users - 1, 1))
        A = (R_c.T @ R_c) / denom if dim > 0 else np.zeros((0, 0), dtype=np.float64)
        ids = rating_data.movie_ids
        label_map = item_labels or {mid: f"Movie {mid}" for mid in ids}

    if dim == 0:
        empty = np.zeros(0, dtype=np.float64)
        return EigenAnalysisResult(
            matrix_type=mode,
            symmetric_matrix=A,
            eigenvalues=empty,
            eigenvectors=np.zeros((0, 0), dtype=np.float64),
            explained_variance_ratio=empty,
            cumulative_variance_ratio=empty,
            trace=0.0,
            leading_eigenvalue=0.0,
            condition_number=None,
            top_k_variance=0.0,
            max_eigen_residual=0.0,
            interpretations=[],
        )

    # Enforce exact numerical symmetry before eigh
    A = 0.5 * (A + A.T)
    raw_vals, raw_vecs = np.linalg.eigh(A)

    # Sort descending: lambda_1 >= lambda_2 >= ... >= lambda_p
    order = np.argsort(raw_vals)[::-1]
    eigenvalues = np.maximum(raw_vals[order], 0.0)
    eigenvectors = raw_vecs[:, order]

    trace = float(np.sum(eigenvalues))
    leading = float(eigenvalues[0]) if eigenvalues.size > 0 else 0.0

    if trace > 1e-12:
        explained = eigenvalues / trace
        cumulative = np.cumsum(explained)
    else:
        explained = np.zeros_like(eigenvalues)
        cumulative = np.zeros_like(eigenvalues)

    positive_eigs = eigenvalues[eigenvalues > 1e-10]
    condition_number = (
        round(float(positive_eigs[0] / positive_eigs[-1]), 4)
        if positive_eigs.size >= 2
        else (1.0 if positive_eigs.size == 1 else None)
    )

    k_eff = min(max(1, int(top_k)), dim)
    top_k_var = float(cumulative[k_eff - 1]) if cumulative.size > 0 else 0.0

    # Verify numerical accuracy of A v_i = lambda_i v_i across top components
    residuals = [
        float(np.linalg.norm(A @ eigenvectors[:, i] - eigenvalues[i] * eigenvectors[:, i]))
        for i in range(k_eff)
    ]
    max_residual = max(residuals) if residuals else 0.0

    # Build data-driven interpretations for leading components
    interpretations: list[ComponentInterpretation] = []
    for comp_idx in range(k_eff):
        eig_val = float(eigenvalues[comp_idx])
        vec = eigenvectors[:, comp_idx]
        var_ratio = float(explained[comp_idx])
        cum_ratio = float(cumulative[comp_idx])

        pos_order = np.argsort(vec)[::-1]
        neg_order = np.argsort(vec)

        top_pos = [
            (label_map.get(ids[i], str(ids[i])), round(float(vec[i]), 4))
            for i in pos_order[:3]
            if vec[i] > 1e-4
        ]
        top_neg = [
            (label_map.get(ids[i], str(ids[i])), round(float(vec[i]), 4))
            for i in neg_order[:3]
            if vec[i] < -1e-4
        ]

        if eig_val <= 1e-10:
            summary = (
                f"Component {comp_idx + 1} has near-zero variance (λ={eig_val:.4f}); "
                "more diverse user ratings are needed to span this dimension."
            )
        else:
            pos_text = ", ".join(name for name, _ in top_pos) or "none"
            neg_text = ", ".join(name for name, _ in top_neg) or "none"
            summary = (
                f"Component {comp_idx + 1} explains {var_ratio * 100:.1f}% of rating variance "
                f"(λ={eig_val:.4f}), driven positively by [{pos_text}] "
                f"and contrasted against [{neg_text}]."
            )

        interpretations.append(
            ComponentInterpretation(
                component_index=comp_idx + 1,
                eigenvalue=round(eig_val, 6),
                explained_variance_ratio=round(var_ratio, 6),
                cumulative_variance_ratio=round(cum_ratio, 6),
                top_positive_labels=top_pos,
                top_negative_labels=top_neg,
                summary=summary,
            )
        )

    return EigenAnalysisResult(
        matrix_type=mode,
        symmetric_matrix=A,
        eigenvalues=eigenvalues,
        eigenvectors=eigenvectors,
        explained_variance_ratio=explained,
        cumulative_variance_ratio=cumulative,
        trace=round(trace, 6),
        leading_eigenvalue=round(leading, 6),
        condition_number=condition_number,
        top_k_variance=round(top_k_var, 6),
        max_eigen_residual=max_residual,
        interpretations=interpretations,
    )
