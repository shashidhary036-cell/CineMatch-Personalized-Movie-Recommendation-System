"""Database-backed service connecting SQLite ORM records to the Linear Algebra engine."""

from __future__ import annotations

from sqlalchemy import select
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
    build_rating_matrix,
    find_similar_users,
    fit_matrix_factorization,
    generate_recommendations,
    compute_svd,
)
from app.models import Movie, Rating, User, UserPreference


def load_dataset_from_db(
    db: Session,
) -> tuple[list[User], list[Movie], list[tuple[int, int, float]], list[UserPreferenceInput]]:
    """Fetch Users, Movies, Ratings, and UserPreferences directly from SQLite."""
    users = list(db.scalars(select(User).order_by(User.id)).all())
    movies = list(db.scalars(select(Movie).order_by(Movie.id)).all())
    rating_rows = list(db.execute(select(Rating.user_id, Rating.movie_id, Rating.score)).all())
    pref_rows = list(db.scalars(select(UserPreference)).all())

    ratings = [(int(u), int(m), float(s)) for u, m, s in rating_rows]
    preferences = [
        UserPreferenceInput(
            user_id=p.user_id,
            selected_genres=list(p.selected_genres or []),
            genre_weights=dict(p.genre_weights or {}),
        )
        for p in pref_rows
    ]
    return users, movies, ratings, preferences


def get_recommendations_for_user(
    db: Session,
    target_user_id: int,
    top_n: int = 10,
    latent_factors: int = 4,
    regularization: float = 0.05,
    normalization: str = "mean-centered",
) -> RecommendationOutput:
    """Compute real personalized movie recommendations for `target_user_id` from SQLite."""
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
    return generate_recommendations(
        target_user_id=target_user_id,
        user_ids=user_ids,
        movies=movie_inputs,
        ratings=ratings,
        user_preferences=preferences,
        top_n=top_n,
        latent_factors=latent_factors,
        regularization=regularization,
        normalization=normalization,
    )


def run_full_math_diagnostics(
    db: Session,
    target_user_id: int | None = None,
    latent_factors: int = 4,
    regularization: float = 0.05,
    normalization: str = "mean-centered",
) -> dict[str, RatingMatrixData | list[SimilarUser] | MatrixFactorizationResult | EigenAnalysisResult | SVDResult]:
    """Run all 6 linear algebra modules over live SQLite data and return computed outputs."""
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
