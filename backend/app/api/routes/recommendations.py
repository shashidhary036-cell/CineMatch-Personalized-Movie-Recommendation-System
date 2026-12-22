from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.database import get_db
from app.models import Movie, RecommendationHistory, User
from app.schemas.math_api import (
    RecommendationHistoryEntryOut,
    RecommendationHistoryResponse,
    RecommendationItemOut,
    RecommendationResponse,
)
from app.schemas.movie import MovieOut
from app.services.recommendation_service import (
    get_recommendations_for_user,
    record_recommendation_history,
)

router = APIRouter(prefix="/recommendations", tags=["Recommendations"])


@router.get(
    "",
    response_model=RecommendationResponse,
    summary="Generate personalized recommendations for the authenticated user",
)
def fetch_recommendations(
    top_n: int = Query(default=8, ge=1, le=20),
    latent_factors: int = Query(default=4, ge=2, le=12),
    regularization: float = Query(default=0.05, ge=0.001, le=1.0),
    normalization: str = Query(
        default="mean-centered",
        pattern="^(mean-centered|raw-ratings)$",
    ),
    exclude_watchlist: bool = Query(
        default=False,
        description="Optionally exclude movies already saved in the user's watchlist",
    ),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RecommendationResponse:
    result = get_recommendations_for_user(
        db=db,
        target_user_id=current_user.id,
        top_n=top_n,
        latent_factors=latent_factors,
        regularization=regularization,
        normalization=normalization,
        exclude_watchlist=exclude_watchlist,
    )

    movies_by_id = {m.id: m for m in db.scalars(select(Movie)).all()}
    items: list[RecommendationItemOut] = []
    for rec in result.recommendations:
        movie = movies_by_id.get(rec.movie_id)
        if movie is None:
            continue
        items.append(
            RecommendationItemOut(
                movie=MovieOut.model_validate(movie),
                predicted_score=rec.predicted_score,
                user_cf_score=rec.user_cf_score,
                movie_similarity_score=rec.movie_similarity_score,
                preference_score=rec.preference_score,
                matrix_factorization_score=rec.matrix_factorization_score,
                svd_score=rec.svd_score,
                reasons=rec.reasons,
            )
        )

    snapshot_items = [
        {
            "movie_id": item.movie.id,
            "slug": item.movie.slug,
            "title": item.movie.title,
            "predicted_score": item.predicted_score,
            "reasons": item.reasons[:2],
        }
        for item in items
    ]
    record_recommendation_history(
        db=db,
        user_id=current_user.id,
        status_str=result.status,
        user_rating_count=result.user_rating_count,
        weights_used=result.weights_used,
        snapshot_items=snapshot_items,
    )

    return RecommendationResponse(
        user_id=result.user_id,
        status=result.status,
        message=result.message,
        user_rating_count=result.user_rating_count,
        weights_used=result.weights_used,
        recommendations=items,
    )


@router.get(
    "/history",
    response_model=RecommendationHistoryResponse,
    summary="Retrieve user-specific recommendation history snapshots",
)
def fetch_recommendation_history(
    limit: int = Query(default=10, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RecommendationHistoryResponse:
    rows = list(
        db.scalars(
            select(RecommendationHistory)
            .where(RecommendationHistory.user_id == current_user.id)
            .order_by(RecommendationHistory.created_at.desc(), RecommendationHistory.id.desc())
            .limit(limit)
        ).all()
    )
    return RecommendationHistoryResponse(
        items=[RecommendationHistoryEntryOut.model_validate(row) for row in rows],
        total=len(rows),
    )
