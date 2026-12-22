from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """Registered CineMatch user account."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    handle: Mapped[str] = mapped_column(String(60), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    bio: Mapped[str] = mapped_column(Text, default="", nullable=False)
    avatar_theme: Mapped[str] = mapped_column(String(40), default="violet-blue", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    ratings: Mapped[list["Rating"]] = relationship(
        "Rating", back_populates="user", cascade="all, delete-orphan"
    )
    preference: Mapped["UserPreference | None"] = relationship(
        "UserPreference",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    watchlist_items: Mapped[list["WatchlistItem"]] = relationship(
        "WatchlistItem", back_populates="user", cascade="all, delete-orphan"
    )
    watched_movies: Mapped[list["WatchedMovie"]] = relationship(
        "WatchedMovie", back_populates="user", cascade="all, delete-orphan"
    )
    recommendation_history: Mapped[list["RecommendationHistory"]] = relationship(
        "RecommendationHistory", back_populates="user", cascade="all, delete-orphan"
    )


class Movie(Base):
    """Movie catalog entry stored in SQLite."""

    __tablename__ = "movies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(140), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    year: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    genre: Mapped[str] = mapped_column(String(60), index=True, nullable=False)
    genres: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    rating: Mapped[float] = mapped_column(Float, nullable=False)
    runtime: Mapped[str] = mapped_column(String(40), nullable=False)
    director: Mapped[str] = mapped_column(String(140), nullable=False)
    cast: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    language: Mapped[str] = mapped_column(String(60), default="English", nullable=False)
    moods: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    tagline: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    synopsis: Mapped[str] = mapped_column(Text, nullable=False)
    featured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    trending: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    tmdb_id: Mapped[int | None] = mapped_column(Integer, unique=True, index=True, nullable=True)
    poster_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    backdrop_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    release_date: Mapped[str | None] = mapped_column(String(20), nullable=True)
    trailer_youtube_key: Mapped[str | None] = mapped_column(String(40), nullable=True)
    trailer_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    trailer_official: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    tmdb_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    poster_theme: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    ratings: Mapped[list["Rating"]] = relationship(
        "Rating", back_populates="movie", cascade="all, delete-orphan"
    )
    watchlist_entries: Mapped[list["WatchlistItem"]] = relationship(
        "WatchlistItem", back_populates="movie", cascade="all, delete-orphan"
    )
    watched_entries: Mapped[list["WatchedMovie"]] = relationship(
        "WatchedMovie", back_populates="movie", cascade="all, delete-orphan"
    )


class Rating(Base):
    """Explicit 1-to-5 movie rating by a user."""

    __tablename__ = "ratings"
    __table_args__ = (
        UniqueConstraint("user_id", "movie_id", name="uq_user_movie_rating"),
        CheckConstraint("score >= 1 AND score <= 5", name="ck_rating_score_range"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    movie_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("movies.id", ondelete="CASCADE"), index=True, nullable=False
    )
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    user: Mapped["User"] = relationship("User", back_populates="ratings")
    movie: Mapped["Movie"] = relationship("Movie", back_populates="ratings")


class UserPreference(Base):
    """User genre selections, preference weights, eras, moods, and languages."""

    __tablename__ = "user_preferences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    selected_genres: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    genre_weights: Mapped[dict[str, int]] = mapped_column(JSON, default=dict, nullable=False)
    preferred_decades: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    moods: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    languages: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    user: Mapped["User"] = relationship("User", back_populates="preference")


class WatchlistItem(Base):
    """Saved movie in a user's watchlist."""

    __tablename__ = "watchlist"
    __table_args__ = (
        UniqueConstraint("user_id", "movie_id", name="uq_user_movie_watchlist"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    movie_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("movies.id", ondelete="CASCADE"), index=True, nullable=False
    )
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    user: Mapped["User"] = relationship("User", back_populates="watchlist_items")
    movie: Mapped["Movie"] = relationship("Movie", back_populates="watchlist_entries")


class WatchedMovie(Base):
    """Tracks movies a user has watched (auto-recorded on rating or marked manually)."""

    __tablename__ = "watched_movies"
    __table_args__ = (
        UniqueConstraint("user_id", "movie_id", name="uq_user_movie_watched"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    movie_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("movies.id", ondelete="CASCADE"), index=True, nullable=False
    )
    watched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    user: Mapped["User"] = relationship("User", back_populates="watched_movies")
    movie: Mapped["Movie"] = relationship("Movie", back_populates="watched_entries")


class RecommendationHistory(Base):
    """Stores snapshots of personalized Linear Algebra recommendations generated for a user."""

    __tablename__ = "recommendation_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(40), nullable=False)
    user_rating_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    weights_used: Mapped[dict[str, float]] = mapped_column(JSON, default=dict, nullable=False)
    items: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    user: Mapped["User"] = relationship("User", back_populates="recommendation_history")
