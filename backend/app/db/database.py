from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings


def _ensure_sqlite_directory(database_url: str) -> None:
    """Ensure parent directory exists for file-backed SQLite databases."""
    prefix = "sqlite:///"
    if database_url.startswith(prefix) and not database_url.endswith(":memory:"):
        db_path = Path(database_url[len(prefix) :])
        db_path.parent.mkdir(parents=True, exist_ok=True)


DATABASE_URL = settings.resolved_database_url
_ensure_sqlite_directory(DATABASE_URL)

is_sqlite = DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if is_sqlite else {}
engine_kwargs: dict = {
    "connect_args": connect_args,
    "echo": False,
    "future": True,
    "pool_pre_ping": True,
}
if not is_sqlite:
    engine_kwargs["pool_recycle"] = 300

engine = create_engine(DATABASE_URL, **engine_kwargs)


if is_sqlite:
    @event.listens_for(Engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
        """Enable SQLite foreign key constraints on every connection."""
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


class Base(DeclarativeBase):
    """Base declarative class for SQLAlchemy ORM models."""


def get_db() -> Generator[Session, None, None]:
    """Provide a transactional SQLAlchemy session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _ensure_movie_tmdb_columns() -> None:
    """Safely add TMDB metadata columns to existing SQLite databases without data loss."""
    if not is_sqlite:
        return
    required_columns = {
        "tmdb_id": "INTEGER",
        "backdrop_url": "VARCHAR(500)",
        "release_date": "VARCHAR(20)",
        "trailer_youtube_key": "VARCHAR(40)",
        "trailer_name": "VARCHAR(200)",
        "trailer_official": "BOOLEAN",
        "tmdb_synced_at": "DATETIME",
    }
    with engine.begin() as connection:
        existing_cols = {
            row[1]
            for row in connection.execute(text("PRAGMA table_info(movies)")).fetchall()
        }
        if not existing_cols:
            return
        for col_name, col_type in required_columns.items():
            if col_name not in existing_cols:
                connection.execute(
                    text(f"ALTER TABLE movies ADD COLUMN {col_name} {col_type}")
                )


def init_db() -> None:
    """Initialize SQLite storage, migrate columns, and seed initial catalog & cohort."""
    # Import ORM models so they register with Base.metadata before create_all.
    import app.models  # noqa: F401
    from app.db.seed import seed_cohort_data, seed_movies

    _ensure_sqlite_directory(DATABASE_URL)
    Base.metadata.create_all(bind=engine)
    _ensure_movie_tmdb_columns()
    with SessionLocal() as db:
        seed_movies(db)
        seed_cohort_data(db)


def check_database_health() -> tuple[bool, str]:
    """Verify live connectivity to the SQLite database."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True, "connected"
    except Exception as exc:  # pragma: no cover - defensive runtime check
        return False, f"error: {exc.__class__.__name__}"
