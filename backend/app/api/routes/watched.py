from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.db.database import get_db
from app.models import Movie, User, WatchedMovie
from app.schemas.watched import (
    WatchedAddRequest,
    WatchedListResponse,
    WatchedMovieOut,
)

router = APIRouter(prefix="/watched", tags=["Watched Movies"])


@router.get(
    "",
    response_model=WatchedListResponse,
    summary="Retrieve movies the authenticated user has watched",
)
def get_watched_movies(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WatchedListResponse:
    stmt = (
        select(WatchedMovie)
        .options(joinedload(WatchedMovie.movie))
        .where(WatchedMovie.user_id == current_user.id)
        .order_by(WatchedMovie.watched_at.desc())
    )
    items = list(db.scalars(stmt).all())
    return WatchedListResponse(
        items=[WatchedMovieOut.model_validate(item) for item in items],
        total=len(items),
    )


@router.post(
    "",
    response_model=WatchedMovieOut,
    status_code=status.HTTP_201_CREATED,
    summary="Mark a movie as watched for the authenticated user",
)
def mark_movie_watched(
    payload: WatchedAddRequest,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WatchedMovieOut:
    movie = db.get(Movie, payload.movie_id)
    if movie is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Movie not found.",
        )

    existing = db.scalar(
        select(WatchedMovie)
        .options(joinedload(WatchedMovie.movie))
        .where(
            WatchedMovie.user_id == current_user.id,
            WatchedMovie.movie_id == payload.movie_id,
        )
    )
    if existing is not None:
        response.status_code = status.HTTP_200_OK
        return WatchedMovieOut.model_validate(existing)

    entry = WatchedMovie(user_id=current_user.id, movie_id=payload.movie_id)
    db.add(entry)
    db.commit()
    db.refresh(entry)

    loaded = db.scalar(
        select(WatchedMovie)
        .options(joinedload(WatchedMovie.movie))
        .where(WatchedMovie.id == entry.id)
    )
    return WatchedMovieOut.model_validate(loaded)


@router.delete(
    "/{movie_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a movie from the user's watched history",
)
def unmark_movie_watched(
    movie_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    existing = db.scalar(
        select(WatchedMovie).where(
            WatchedMovie.user_id == current_user.id,
            WatchedMovie.movie_id == movie_id,
        )
    )
    if existing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Movie is not marked as watched.",
        )

    db.delete(existing)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
