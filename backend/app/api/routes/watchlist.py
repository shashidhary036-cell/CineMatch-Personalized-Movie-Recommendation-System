from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.db.database import get_db
from app.models import Movie, User, WatchlistItem
from app.schemas.watchlist import (
    WatchlistAddRequest,
    WatchlistItemOut,
    WatchlistResponse,
)

router = APIRouter(prefix="/watchlist", tags=["Watchlist"])


@router.get("", response_model=WatchlistResponse, summary="Retrieve user's saved watchlist movies")
def get_watchlist(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WatchlistResponse:
    stmt = (
        select(WatchlistItem)
        .options(joinedload(WatchlistItem.movie))
        .where(WatchlistItem.user_id == current_user.id)
        .order_by(WatchlistItem.added_at.desc())
    )
    items = list(db.scalars(stmt).all())
    return WatchlistResponse(
        items=[WatchlistItemOut.model_validate(item) for item in items],
        total=len(items),
    )


@router.post(
    "",
    response_model=WatchlistItemOut,
    status_code=status.HTTP_201_CREATED,
    summary="Add a movie to the user's watchlist",
)
def add_to_watchlist(
    payload: WatchlistAddRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WatchlistItemOut:
    movie = db.get(Movie, payload.movie_id)
    if movie is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Movie not found.",
        )

    existing = db.scalar(
        select(WatchlistItem).where(
            WatchlistItem.user_id == current_user.id,
            WatchlistItem.movie_id == payload.movie_id,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Movie is already in your watchlist.",
        )

    item = WatchlistItem(user_id=current_user.id, movie_id=payload.movie_id)
    db.add(item)
    db.commit()
    db.refresh(item)

    loaded = db.scalar(
        select(WatchlistItem)
        .options(joinedload(WatchlistItem.movie))
        .where(WatchlistItem.id == item.id)
    )
    return WatchlistItemOut.model_validate(loaded)


@router.delete(
    "/{movie_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a movie from the user's watchlist",
)
def remove_from_watchlist(
    movie_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    existing = db.scalar(
        select(WatchlistItem).where(
            WatchlistItem.user_id == current_user.id,
            WatchlistItem.movie_id == movie_id,
        )
    )
    if existing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Movie not found in your watchlist.",
        )

    db.delete(existing)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
