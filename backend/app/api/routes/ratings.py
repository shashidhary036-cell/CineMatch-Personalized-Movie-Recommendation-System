from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.db.database import get_db
from app.models import Movie, Rating, User, WatchedMovie
from app.schemas.rating import (
    RatingCreate,
    RatingHistoryResponse,
    RatingOut,
    RatingUpdate,
)

router = APIRouter(prefix="/ratings", tags=["Ratings"])


@router.get(
    "",
    response_model=RatingHistoryResponse,
    summary="Retrieve authenticated user's rating history",
)
def get_rating_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RatingHistoryResponse:
    stmt = (
        select(Rating)
        .options(joinedload(Rating.movie))
        .where(Rating.user_id == current_user.id)
        .order_by(Rating.updated_at.desc())
    )
    ratings = list(db.scalars(stmt).all())
    total = len(ratings)
    average = round(sum(r.score for r in ratings) / total, 2) if total > 0 else None
    five_star_count = sum(1 for r in ratings if r.score == 5)

    return RatingHistoryResponse(
        items=[RatingOut.model_validate(r) for r in ratings],
        total_rated=total,
        average_score=average,
        five_star_count=five_star_count,
    )


@router.post(
    "",
    response_model=RatingOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create or update a movie rating (1-5)",
)
def upsert_rating(
    payload: RatingCreate,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RatingOut:
    movie = db.get(Movie, payload.movie_id)
    if movie is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Movie not found.",
        )

    existing = db.scalar(
        select(Rating).where(
            Rating.user_id == current_user.id,
            Rating.movie_id == payload.movie_id,
        )
    )

    if existing is not None:
        existing.score = payload.score
        existing.note = payload.note.strip()
        db.add(existing)
        db.commit()
        db.refresh(existing)
        response.status_code = status.HTTP_200_OK
        rating_obj = existing
    else:
        rating_obj = Rating(
            user_id=current_user.id,
            movie_id=payload.movie_id,
            score=payload.score,
            note=payload.note.strip(),
        )
        db.add(rating_obj)
        db.commit()
        db.refresh(rating_obj)

    # Rating a movie automatically tracks it as watched
    existing_watched = db.scalar(
        select(WatchedMovie.id).where(
            WatchedMovie.user_id == current_user.id,
            WatchedMovie.movie_id == payload.movie_id,
        )
    )
    if existing_watched is None:
        db.add(WatchedMovie(user_id=current_user.id, movie_id=payload.movie_id))
        db.commit()

    loaded = db.scalar(
        select(Rating)
        .options(joinedload(Rating.movie))
        .where(Rating.id == rating_obj.id)
    )
    return RatingOut.model_validate(loaded)


@router.put(
    "/{movie_id}",
    response_model=RatingOut,
    summary="Update an existing movie rating (1-5)",
)
def update_rating(
    movie_id: int,
    payload: RatingUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RatingOut:
    existing = db.scalar(
        select(Rating)
        .options(joinedload(Rating.movie))
        .where(
            Rating.user_id == current_user.id,
            Rating.movie_id == movie_id,
        )
    )
    if existing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Rating not found for this movie.",
        )

    existing.score = payload.score
    if payload.note is not None:
        existing.note = payload.note.strip()

    db.add(existing)
    db.commit()
    db.refresh(existing)

    loaded = db.scalar(
        select(Rating)
        .options(joinedload(Rating.movie))
        .where(Rating.id == existing.id)
    )
    return RatingOut.model_validate(loaded)


@router.delete(
    "/{movie_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a user's movie rating",
)
def delete_rating(
    movie_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    existing = db.scalar(
        select(Rating).where(
            Rating.user_id == current_user.id,
            Rating.movie_id == movie_id,
        )
    )
    if existing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Rating not found for this movie.",
        )

    db.delete(existing)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
