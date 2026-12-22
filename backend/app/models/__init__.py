"""SQLAlchemy ORM models for CineMatch."""

from app.models.models import (
    Movie,
    Rating,
    RecommendationHistory,
    User,
    UserPreference,
    WatchedMovie,
    WatchlistItem,
)

__all__ = [
    "User",
    "Movie",
    "Rating",
    "UserPreference",
    "WatchlistItem",
    "WatchedMovie",
    "RecommendationHistory",
]
