"""Module 4: Regularized Matrix Factorization.

Discovers low-rank latent user features P in R^{m x k} and latent movie features
Q in R^{n x k} such that the dot product plus user/item biases approximates the
observed entries of the User-Item Rating Matrix R.

Mathematical Formulation
------------------------
For observed rating entries Omega = {(u, i) : R[u, i] is observed}:

    r_hat(u, i) = mu + b_u + b_i + p_u . q_i^T

Objective function (L2-regularized squared error):
    L(P, Q, b_u, b_i) = Sum_{(u,i) in Omega} (r_{ui} - r_hat(u, i))^2
                        + lambda * (Sum_u (||p_u||_2^2 + b_u^2)
                                  + Sum_i (||q_i||_2^2 + b_i^2))

Optimization (Stochastic Gradient Descent with learning rate eta):
    e_{ui} = r_{ui} - r_hat(u, i)
    b_u <- b_u + eta * (e_{ui} - lambda * b_u)
    b_i <- b_i + eta * (e_{ui} - lambda * b_i)
    p_u <- p_u + eta * (e_{ui} * q_i - lambda * p_u)
    q_i <- q_i + eta * (e_{ui} * p_u - lambda * q_i)

Missing values (u, i) not in Omega are strictly masked out of the loss so
unrated movies are never treated as zero ratings.

Time Complexity
---------------
- Per epoch: O(|Omega| * k)
- Full training over E epochs: O(E * |Omega| * k)
- Full prediction matrix reconstruction P @ Q^T: O(m * n * k)
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from app.math_engine.rating_matrix import RatingMatrixData


@dataclass
class MatrixFactorizationResult:
    """Trained latent factor matrices, biases, predictions, and RMSE trajectory."""

    P: np.ndarray  # User latent factors (m x k)
    Q: np.ndarray  # Movie latent factors (n x k)
    user_biases: np.ndarray  # (m,)
    item_biases: np.ndarray  # (n,)
    global_mean: float
    predicted_matrix: np.ndarray  # Reconstructed ratings clipped to [1.0, 5.0]
    rmse: float
    loss_history: list[dict[str, float | int]]
    latent_factors: int
    regularization: float
    epochs: int
    observed_count: int


def fit_matrix_factorization(
    rating_data: RatingMatrixData,
    latent_factors: int = 4,
    regularization: float = 0.05,
    learning_rate: float = 0.02,
    epochs: int = 120,
    seed: int = 42,
) -> MatrixFactorizationResult:
    """Train regularized Matrix Factorization on observed ratings in `rating_data`.

    Handles edge cases cleanly:
    - 0 observed ratings: returns neutral prediction matrix with zero latent matrices.
    - k > max(m, n) or small matrices: safely caps effective rank to >= 1.
    - Deterministic initialization via `seed` for reproducible evaluation.

    Time Complexity: O(epochs * |Omega| * k + m * n * k)
    """
    m_users, n_movies = rating_data.shape
    k = max(1, int(latent_factors))
    reg = max(0.0, float(regularization))
    lr = max(1e-4, float(learning_rate))
    n_epochs = max(1, int(epochs))

    mu = float(rating_data.global_mean)

    if m_users == 0 or n_movies == 0 or rating_data.observed_count == 0:
        P = np.zeros((m_users, k), dtype=np.float64)
        Q = np.zeros((n_movies, k), dtype=np.float64)
        b_u = np.zeros(m_users, dtype=np.float64)
        b_i = np.zeros(n_movies, dtype=np.float64)
        pred = np.full((m_users, n_movies), np.clip(mu, 1.0, 5.0), dtype=np.float64)
        return MatrixFactorizationResult(
            P=P,
            Q=Q,
            user_biases=b_u,
            item_biases=b_i,
            global_mean=mu,
            predicted_matrix=pred,
            rmse=0.0,
            loss_history=[],
            latent_factors=k,
            regularization=reg,
            epochs=0,
            observed_count=0,
        )

    rng = np.random.default_rng(seed)
    scale = 1.0 / np.sqrt(k)
    P = rng.normal(loc=0.0, scale=0.1 * scale, size=(m_users, k))
    Q = rng.normal(loc=0.0, scale=0.1 * scale, size=(n_movies, k))
    b_u = np.zeros(m_users, dtype=np.float64)
    b_i = np.zeros(n_movies, dtype=np.float64)

    obs_rows, obs_cols = np.where(rating_data.observed_mask)
    obs_vals = rating_data.raw_matrix[obs_rows, obs_cols]
    n_obs = obs_vals.size
    indices = np.arange(n_obs)

    loss_history: list[dict[str, float | int]] = []
    record_stride = max(1, n_epochs // 25)

    for epoch in range(1, n_epochs + 1):
        rng.shuffle(indices)
        for idx in indices:
            u = int(obs_rows[idx])
            i = int(obs_cols[idx])
            r_ui = float(obs_vals[idx])

            pred_ui = mu + b_u[u] + b_i[i] + float(np.dot(P[u], Q[i]))
            err = r_ui - pred_ui

            # Simultaneous gradient step
            p_u_old = P[u].copy()
            b_u[u] += lr * (err - reg * b_u[u])
            b_i[i] += lr * (err - reg * b_i[i])
            P[u] += lr * (err * Q[i] - reg * P[u])
            Q[i] += lr * (err * p_u_old - reg * Q[i])

        if epoch == 1 or epoch == n_epochs or epoch % record_stride == 0:
            preds_obs = mu + b_u[obs_rows] + b_i[obs_cols] + np.sum(P[obs_rows] * Q[obs_cols], axis=1)
            epoch_rmse = float(np.sqrt(np.mean((obs_vals - preds_obs) ** 2)))
            loss_history.append({"epoch": epoch, "rmse": round(epoch_rmse, 6)})

    full_pred = mu + b_u[:, np.newaxis] + b_i[np.newaxis, :] + (P @ Q.T)
    clipped_pred = np.clip(full_pred, 1.0, 5.0)

    final_obs_preds = clipped_pred[obs_rows, obs_cols]
    final_rmse = float(np.sqrt(np.mean((obs_vals - final_obs_preds) ** 2)))

    return MatrixFactorizationResult(
        P=P,
        Q=Q,
        user_biases=b_u,
        item_biases=b_i,
        global_mean=mu,
        predicted_matrix=clipped_pred,
        rmse=round(final_rmse, 6),
        loss_history=loss_history,
        latent_factors=k,
        regularization=reg,
        epochs=n_epochs,
        observed_count=int(n_obs),
    )
