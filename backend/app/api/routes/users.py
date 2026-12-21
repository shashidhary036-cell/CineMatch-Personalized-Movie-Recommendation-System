from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.routes.auth import build_user_out
from app.db.database import get_db
from app.models import User
from app.schemas.user import UserOut, UserProfileUpdate

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=UserOut, summary="Get authenticated user profile")
def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    return build_user_out(db, current_user)


@router.put("/me", response_model=UserOut, summary="Update authenticated user profile")
def update_my_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    if payload.email is not None:
        normalized_email = payload.email.strip().lower()
        if normalized_email != current_user.email:
            email_taken = db.scalar(
                select(User.id).where(
                    User.email == normalized_email, User.id != current_user.id
                )
            )
            if email_taken is not None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="That email address is already registered to another user.",
                )
            current_user.email = normalized_email

    if payload.handle is not None and payload.handle != current_user.handle:
        handle_taken = db.scalar(
            select(User.id).where(
                User.handle == payload.handle, User.id != current_user.id
            )
        )
        if handle_taken is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="That handle is already taken.",
            )
        current_user.handle = payload.handle

    if payload.name is not None:
        current_user.name = payload.name.strip()
    if payload.bio is not None:
        current_user.bio = payload.bio.strip()
    if payload.avatar_theme is not None:
        current_user.avatar_theme = payload.avatar_theme.strip()

    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return build_user_out(db, current_user)
