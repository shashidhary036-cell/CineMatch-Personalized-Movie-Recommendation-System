from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.routes.auth import DEFAULT_GENRES
from app.db.database import get_db
from app.models import User, UserPreference
from app.schemas.preference import PreferenceOut, PreferenceUpdate

router = APIRouter(prefix="/preferences", tags=["Preferences"])


def _get_or_create_preference(db: Session, user_id: int) -> UserPreference:
    pref = db.scalar(select(UserPreference).where(UserPreference.user_id == user_id))
    if pref is None:
        pref = UserPreference(
            user_id=user_id,
            selected_genres=[],
            genre_weights={genre: 5 for genre in DEFAULT_GENRES},
            preferred_decades=["2000s", "2010s", "2020s"],
            moods=[],
            languages=["English"],
        )
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref


@router.get("", response_model=PreferenceOut, summary="Get authenticated user preferences")
def get_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PreferenceOut:
    pref = _get_or_create_preference(db, current_user.id)
    return PreferenceOut.model_validate(pref)


@router.put("", response_model=PreferenceOut, summary="Save or update user preferences")
def update_preferences(
    payload: PreferenceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PreferenceOut:
    pref = _get_or_create_preference(db, current_user.id)

    # Keep selected_genres and genre_weights strictly consistent:
    # 1. Explicit non-empty genre_weights -> use them directly and infer selected_genres if omitted.
    # 2. Explicit selected_genres with empty genre_weights -> derive fresh weights so stale weights do not linger.
    # 3. Both empty -> clear selections and zero out weights.
    selected_genres = [g.strip() for g in payload.selected_genres if g and g.strip()]

    if payload.genre_weights:
        genre_weights = dict(payload.genre_weights)
        if not selected_genres:
            selected_genres = [
                genre for genre, weight in genre_weights.items() if weight >= 7
            ]
    elif selected_genres:
        selected_lower = {g.lower() for g in selected_genres}
        genre_weights = {
            genre: (9 if genre.lower() in selected_lower else 2)
            for genre in DEFAULT_GENRES
        }
        for extra in selected_genres:
            if extra not in genre_weights:
                genre_weights[extra] = 9
    else:
        genre_weights = {genre: 0 for genre in DEFAULT_GENRES}

    pref.selected_genres = selected_genres
    pref.genre_weights = genre_weights
    pref.preferred_decades = payload.preferred_decades
    pref.moods = payload.moods
    pref.languages = payload.languages

    db.add(pref)
    db.commit()
    db.refresh(pref)
    return PreferenceOut.model_validate(pref)
