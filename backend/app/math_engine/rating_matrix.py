"""Module 2: User-Item Rating Matrix Construction.

Builds the User-Item Rating Matrix R in R^{m x n} from actual SQLite database
records (or equivalent structured records) using Pandas and NumPy, where:
- Rows correspond to users u_1, ..., u_m
- Columns correspond to movies m_1, ..., m_n
- Missing ratings are preserved as NaN in the raw matrix and handled without
  conflating unobserved entries with zero-star ratings.

Mathematical Treatment of Missing & Single-Rating Edge Cases
------------------------------------------------------------
1. Missing ratings:
   In collaborative filtering and SVD, treating an unrated movie as 0 biases
   all dot products downward. Instead, we compute per-user baselines mu_u and
   construct a mean-centered matrix R_centered where:
       R_centered[u, i] = R[u, i] - baseline_u   if (u, i) is observed
       R_centered[u, i] = 0.0                    if (u, i) is missing

2. Single-rating & constant-rating users:
   If a user has only one rating (e.g. a single 5-star film), subtracting their
   own mean (5.0) would collapse their entire row to 0, destroying all signal.
   To preserve directional signal for 1-rating or zero-variance users, their
   centering baseline falls back to the global mean mu (or 3.0 neutral midpoint).

Time Complexity
---------------
- Pivot & reindex construction: O(|Omega| + m * n)
- Baseline & centering computation: O(m * n)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

import numpy as np
import pandas as pd


@dataclass
class RatingMatrixData:
    """Structured representation of the User-Item Rating Matrix and baselines."""

    user_ids: list[int]
    movie_ids: list[int]
    user_index: dict[int, int]
    movie_index: dict[int, int]
    raw_df: pd.DataFrame
    raw_matrix: np.ndarray
    observed_mask: np.ndarray
    user_means: np.ndarray
    centering_baselines: np.ndarray
    item_means: np.ndarray
    global_mean: float
    centered_matrix: np.ndarray
    filled_matrix: np.ndarray
    sparsity: float
    observed_count: int

    @property
    def shape(self) -> tuple[int, int]:
        return (len(self.user_ids), len(self.movie_ids))


def build_rating_matrix(
    user_ids: Sequence[int],
    movie_ids: Sequence[int],
    ratings: Sequence[tuple[int, int, float]],
    neutral_default: float = 3.0,
) -> RatingMatrixData:
    """Construct the User-Item Rating Matrix R in R^{m x n} using Pandas and NumPy.

    Parameters
    ----------
    user_ids:
        Ordered sequence of user IDs forming matrix rows.
    movie_ids:
        Ordered sequence of movie IDs forming matrix columns.
    ratings:
        Sequence of (user_id, movie_id, score) tuples from the database.
    neutral_default:
        Fallback midpoint (3.0 on a 1-5 scale) when the database has zero ratings.

    Time Complexity: O(|Omega| + m * n)
    """
    ordered_users = list(dict.fromkeys(int(u) for u in user_ids))
    ordered_movies = list(dict.fromkeys(int(m) for m in movie_ids))
    m_users = len(ordered_users)
    n_movies = len(ordered_movies)

    user_index = {uid: idx for idx, uid in enumerate(ordered_users)}
    movie_index = {mid: idx for idx, mid in enumerate(ordered_movies)}

    if m_users == 0 or n_movies == 0:
        empty_df = pd.DataFrame(index=ordered_users, columns=ordered_movies, dtype=np.float64)
        empty_arr = np.zeros((m_users, n_movies), dtype=np.float64)
        return RatingMatrixData(
            user_ids=ordered_users,
            movie_ids=ordered_movies,
            user_index=user_index,
            movie_index=movie_index,
            raw_df=empty_df,
            raw_matrix=empty_arr,
            observed_mask=np.zeros((m_users, n_movies), dtype=bool),
            user_means=np.zeros(m_users, dtype=np.float64),
            centering_baselines=np.zeros(m_users, dtype=np.float64),
            item_means=np.zeros(n_movies, dtype=np.float64),
            global_mean=float(neutral_default),
            centered_matrix=empty_arr.copy(),
            filled_matrix=empty_arr.copy(),
            sparsity=1.0,
            observed_count=0,
        )

    if ratings:
        records_df = pd.DataFrame(
            [(int(u), int(m), float(s)) for u, m, s in ratings],
            columns=["user_id", "movie_id", "score"],
        )
        # Filter to known users and movies; average if duplicate pairs appear.
        records_df = records_df[
            records_df["user_id"].isin(user_index) & records_df["movie_id"].isin(movie_index)
        ]
        if not records_df.empty:
            pivoted = records_df.pivot_table(
                index="user_id",
                columns="movie_id",
                values="score",
                aggfunc="mean",
            )
            raw_df = pivoted.reindex(index=ordered_users, columns=ordered_movies).astype(
                np.float64
            )
        else:
            raw_df = pd.DataFrame(
                np.nan, index=ordered_users, columns=ordered_movies, dtype=np.float64
            )
    else:
        raw_df = pd.DataFrame(
            np.nan, index=ordered_users, columns=ordered_movies, dtype=np.float64
        )

    raw_matrix = raw_df.to_numpy(dtype=np.float64, copy=True)
    observed_mask = ~np.isnan(raw_matrix)
    observed_count = int(observed_mask.sum())
    total_cells = m_users * n_movies
    sparsity = float(1.0 - (observed_count / total_cells)) if total_cells > 0 else 1.0

    global_mean = (
        float(np.nanmean(raw_matrix)) if observed_count > 0 else float(neutral_default)
    )

    # Per-user observed means (fall back to global_mean for 0-rating users)
    user_counts = observed_mask.sum(axis=1)
    user_sums = np.where(observed_mask, raw_matrix, 0.0).sum(axis=1)
    user_means = np.where(user_counts > 0, user_sums / np.maximum(user_counts, 1), global_mean)

    # Hybrid centering baseline:
    # Users with >= 2 distinct rating values center around their own mean.
    # Users with 0 ratings, 1 rating, or identical constant ratings center around
    # global_mean (or neutral_default if rating == global_mean) so directional
    # signal is preserved instead of collapsing to a zero vector.
    centering_baselines = user_means.copy()
    for u_idx in range(m_users):
        if user_counts[u_idx] == 0:
            centering_baselines[u_idx] = global_mean
        else:
            vals = raw_matrix[u_idx, observed_mask[u_idx]]
            if vals.size == 1 or float(np.std(vals)) < 1e-9:
                # Choose neutral midpoint if user's single rating equals global_mean
                if abs(float(vals[0]) - global_mean) < 1e-6:
                    centering_baselines[u_idx] = (
                        neutral_default if abs(float(vals[0]) - neutral_default) > 1e-6 else 2.5
                    )
                else:
                    centering_baselines[u_idx] = global_mean

    # Per-item observed means (fall back to global_mean for unrated movies)
    item_counts = observed_mask.sum(axis=0)
    item_sums = np.where(observed_mask, raw_matrix, 0.0).sum(axis=0)
    item_means = np.where(item_counts > 0, item_sums / np.maximum(item_counts, 1), global_mean)

    # Centered matrix with missing ratings set to 0.0 deviation
    centered_matrix = np.where(
        observed_mask,
        raw_matrix - centering_baselines[:, np.newaxis],
        0.0,
    )

    # Filled dense matrix (unobserved cells filled with user baseline)
    filled_matrix = np.where(
        observed_mask,
        raw_matrix,
        centering_baselines[:, np.newaxis],
    )

    return RatingMatrixData(
        user_ids=ordered_users,
        movie_ids=ordered_movies,
        user_index=user_index,
        movie_index=movie_index,
        raw_df=raw_df,
        raw_matrix=raw_matrix,
        observed_mask=observed_mask,
        user_means=user_means,
        centering_baselines=centering_baselines,
        item_means=item_means,
        global_mean=global_mean,
        centered_matrix=centered_matrix,
        filled_matrix=filled_matrix,
        sparsity=round(sparsity, 6),
        observed_count=observed_count,
    )


def build_rating_matrix_from_db(db) -> RatingMatrixData:
    """Query SQLite Users, Movies, and Ratings tables and construct R in R^{m x n}."""
    from sqlalchemy import select
    from app.models import Movie, Rating, User

    user_ids = list(db.scalars(select(User.id).order_by(User.id)).all())
    movie_ids = list(db.scalars(select(Movie.id).order_by(Movie.id)).all())
    rating_rows = list(
        db.execute(select(Rating.user_id, Rating.movie_id, Rating.score)).all()
    )
    ratings = [(int(u), int(m), float(s)) for u, m, s in rating_rows]
    return build_rating_matrix(user_ids=user_ids, movie_ids=movie_ids, ratings=ratings)
