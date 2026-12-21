import re

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password, verify_password
from app.db.database import get_db
from app.models import Rating, User, UserPreference, WatchlistItem
from app.schemas.user import AuthTokenResponse, LoginRequest, RegisterRequest, UserOut

router = APIRouter(prefix="/auth", tags=["Authentication"])

DEFAULT_GENRES = [
    "Sci-Fi",
    "Thriller",
    "Drama",
    "Action",
    "Crime",
    "Mystery",
    "Animation",
    "Fantasy",
    "Romance",
    "Adventure",
]


def _generate_unique_handle(db: Session, name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_") or "cinephile"
    candidate = f"@{base[:48]}"
    suffix = 2
    while db.scalar(select(User.id).where(User.handle == candidate)) is not None:
        candidate = f"@{base[:44]}_{suffix}"
        suffix += 1
    return candidate


def build_user_out(db: Session, user: User) -> UserOut:
    ratings_count = db.scalar(
        select(func.count(Rating.id)).where(Rating.user_id == user.id)
    ) or 0
    watchlist_count = db.scalar(
        select(func.count(WatchlistItem.id)).where(WatchlistItem.user_id == user.id)
    ) or 0
    return UserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        handle=user.handle,
        bio=user.bio,
        avatar_theme=user.avatar_theme,
        created_at=user.created_at,
        ratings_count=ratings_count,
        watchlist_count=watchlist_count,
    )


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new CineMatch user account",
)
def register_user(payload: RegisterRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    user = User(
        name=payload.name,
        email=normalized_email,
        handle=_generate_unique_handle(db, payload.name),
        password_hash=hash_password(payload.password),
        bio="",
        avatar_theme="violet-blue",
    )
    db.add(user)
    db.flush()

    genre_weights = {genre: 5 for genre in DEFAULT_GENRES}
    selected_genres: list[str] = []
    if payload.favorite_genre:
        genre_weights[payload.favorite_genre] = 10
        selected_genres = [payload.favorite_genre]

    preference = UserPreference(
        user_id=user.id,
        selected_genres=selected_genres,
        genre_weights=genre_weights,
        preferred_decades=["2000s", "2010s", "2020s"],
        moods=[],
        languages=["English"],
    )
    db.add(preference)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    return AuthTokenResponse(access_token=token, user=build_user_out(db, user))


@router.post(
    "/login",
    response_model=AuthTokenResponse,
    summary="Authenticate user credentials and issue JWT",
)
def login_user(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(user.id)
    return AuthTokenResponse(access_token=token, user=build_user_out(db, user))
