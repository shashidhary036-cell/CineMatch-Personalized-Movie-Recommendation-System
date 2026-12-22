from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from app.db.database import Base, get_db
from app.db.seed import seed_movies
from app.main import create_app
from app.models import User


@pytest.fixture()
def test_env(tmp_path: Path):
    db_file = tmp_path / "test_cinematch.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(Engine, "connect")
    def _enable_fk(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
    Base.metadata.create_all(bind=engine)
    with TestingSessionLocal() as db:
        seed_movies(db)

    app = create_app()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as client:
        yield client, TestingSessionLocal

    engine.dispose()


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_full_user_auth_and_profile_flow(test_env):
    client, SessionLocal = test_env

    # Protected route without token -> 401
    assert client.get("/api/v1/users/me").status_code == 401

    # Invalid registration payload -> 422
    bad_reg = client.post(
        "/api/v1/auth/register",
        json={"name": "A", "email": "not-an-email", "password": "123"},
    )
    assert bad_reg.status_code == 422

    # Valid registration -> 201 + JWT + hashed password stored
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Priya Nair",
            "email": "priya@cinematch.edu",
            "password": "securepassword123",
            "favorite_genre": "Sci-Fi",
        },
    )
    assert reg.status_code == 201
    body = reg.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == "priya@cinematch.edu"
    token = body["access_token"]

    # Confirm password is hashed with bcrypt in SQLite (never plaintext)
    with SessionLocal() as db:
        db_user = db.scalar(select(User).where(User.email == "priya@cinematch.edu"))
        assert db_user is not None
        assert db_user.password_hash != "securepassword123"
        assert db_user.password_hash.startswith("$2")

    # Duplicate registration -> 409
    dup = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Priya Clone",
            "email": "PRIYA@cinematch.edu",
            "password": "securepassword123",
        },
    )
    assert dup.status_code == 409

    # Login with wrong password -> 401
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "priya@cinematch.edu", "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401

    # Login with valid password -> 200
    good_login = client.post(
        "/api/v1/auth/login",
        json={"email": "priya@cinematch.edu", "password": "securepassword123"},
    )
    assert good_login.status_code == 200
    assert good_login.json()["access_token"]

    # Profile GET & PUT
    me = client.get("/api/v1/users/me", headers=_auth_header(token))
    assert me.status_code == 200
    assert me.json()["name"] == "Priya Nair"

    updated = client.put(
        "/api/v1/users/me",
        headers=_auth_header(token),
        json={
            "name": "Priya N.",
            "handle": "priya_linalg",
            "bio": "Linear algebra and sci-fi enthusiast.",
            "avatar_theme": "indigo-cyan",
        },
    )
    assert updated.status_code == 200
    assert updated.json()["handle"] == "@priya_linalg"
    assert updated.json()["bio"] == "Linear algebra and sci-fi enthusiast."
    assert updated.json()["avatar_theme"] == "indigo-cyan"


def test_movies_search_filter_details_and_creation(test_env):
    client, _ = test_env

    # List seeded movies
    res = client.get("/api/v1/movies")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 18
    assert len(data["items"]) == 18

    # Search movies
    search_res = client.get("/api/v1/movies", params={"search": "Villeneuve"})
    assert search_res.status_code == 200
    assert search_res.json()["total"] >= 3

    # Filter by genre
    genre_res = client.get("/api/v1/movies", params={"genre": "Sci-Fi"})
    assert genre_res.status_code == 200
    assert genre_res.json()["total"] >= 5
    assert all("Sci-Fi" in m["genres"] for m in genre_res.json()["items"])

    # Genres count endpoint
    genres_list = client.get("/api/v1/movies/genres")
    assert genres_list.status_code == 200
    assert len(genres_list.json()) >= 8

    # Movie details by slug and numeric ID
    by_slug = client.get("/api/v1/movies/interstellar")
    assert by_slug.status_code == 200
    movie_id = by_slug.json()["movie"]["id"]
    assert len(by_slug.json()["similar_movies"]) == 5

    by_id = client.get(f"/api/v1/movies/{movie_id}")
    assert by_id.status_code == 200
    assert by_id.json()["movie"]["title"] == "Interstellar"

    # Unknown movie -> 404
    assert client.get("/api/v1/movies/does-not-exist").status_code == 404

    # Protected create movie
    reg = client.post(
        "/api/v1/auth/register",
        json={"name": "Curator", "email": "curator@cinematch.edu", "password": "password123"},
    )
    token = reg.json()["access_token"]

    created = client.post(
        "/api/v1/movies",
        headers=_auth_header(token),
        json={
            "slug": "tenet",
            "title": "Tenet",
            "year": 2020,
            "genre": "Sci-Fi",
            "genres": ["Sci-Fi", "Action", "Thriller"],
            "rating": 7.3,
            "runtime": "150 min",
            "director": "Christopher Nolan",
            "cast": ["John David Washington", "Robert Pattinson"],
            "language": "English",
            "moods": ["Mind-Bending", "Adrenaline"],
            "tagline": "Time runs out.",
            "synopsis": "An operative learns to manipulate the flow of time to prevent a global catastrophe.",
        },
    )
    assert created.status_code == 201
    assert created.json()["slug"] == "tenet"


def test_ratings_preferences_and_watchlist_crud(test_env):
    client, _ = test_env

    # Register user
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Rohan Verma",
            "email": "rohan@cinematch.edu",
            "password": "password123",
            "favorite_genre": "Thriller",
        },
    )
    token = reg.json()["access_token"]
    headers = _auth_header(token)

    movies = client.get("/api/v1/movies").json()["items"]
    m1_id = movies[0]["id"]
    m2_id = movies[1]["id"]

    # Auth protection on ratings/preferences/watchlist
    assert client.get("/api/v1/ratings").status_code == 401
    assert client.get("/api/v1/preferences").status_code == 401
    assert client.get("/api/v1/watchlist").status_code == 401

    # Invalid rating score (outside 1..5) -> 422
    assert (
        client.post(
            "/api/v1/ratings",
            headers=headers,
            json={"movie_id": m1_id, "score": 6},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/ratings",
            headers=headers,
            json={"movie_id": m1_id, "score": 0},
        ).status_code
        == 422
    )

    # Create rating -> 201
    r1 = client.post(
        "/api/v1/ratings",
        headers=headers,
        json={"movie_id": m1_id, "score": 4, "note": "Great pacing."},
    )
    assert r1.status_code == 201
    assert r1.json()["score"] == 4

    # Update rating via PUT -> 200
    r1_upd = client.put(
        f"/api/v1/ratings/{m1_id}",
        headers=headers,
        json={"score": 5, "note": "Even better on rewatch."},
    )
    assert r1_upd.status_code == 200
    assert r1_upd.json()["score"] == 5
    assert r1_upd.json()["note"] == "Even better on rewatch."

    # Add second rating & fetch history
    assert (
        client.post(
            "/api/v1/ratings",
            headers=headers,
            json={"movie_id": m2_id, "score": 4, "note": "Solid."},
        ).status_code
        == 201
    )
    hist = client.get("/api/v1/ratings", headers=headers)
    assert hist.status_code == 200
    assert hist.json()["total_rated"] == 2
    assert hist.json()["average_score"] == 4.5
    assert hist.json()["five_star_count"] == 1

    # Delete rating -> 204
    assert client.delete(f"/api/v1/ratings/{m2_id}", headers=headers).status_code == 204
    assert client.delete(f"/api/v1/ratings/{m2_id}", headers=headers).status_code == 404

    # Preferences GET & PUT
    pref_get = client.get("/api/v1/preferences", headers=headers)
    assert pref_get.status_code == 200
    assert "Thriller" in pref_get.json()["selected_genres"]

    pref_put = client.put(
        "/api/v1/preferences",
        headers=headers,
        json={
            "selected_genres": ["Sci-Fi", "Mystery"],
            "genre_weights": {"Sci-Fi": 10, "Mystery": 9, "Drama": 6},
            "preferred_decades": ["2010s", "2020s"],
            "moods": ["Mind-Bending", "Atmospheric"],
            "languages": ["English", "Korean"],
        },
    )
    assert pref_put.status_code == 200
    assert pref_put.json()["selected_genres"] == ["Sci-Fi", "Mystery"]
    assert pref_put.json()["genre_weights"]["Sci-Fi"] == 10

    # Watchlist POST, duplicate 409, GET, DELETE
    wl_add = client.post("/api/v1/watchlist", headers=headers, json={"movie_id": m1_id})
    assert wl_add.status_code == 201
    assert wl_add.json()["movie"]["id"] == m1_id

    wl_dup = client.post("/api/v1/watchlist", headers=headers, json={"movie_id": m1_id})
    assert wl_dup.status_code == 409

    wl_list = client.get("/api/v1/watchlist", headers=headers)
    assert wl_list.status_code == 200
    assert wl_list.json()["total"] == 1

    # Confirm user profile reflects live SQLite counts
    me = client.get("/api/v1/users/me", headers=headers).json()
    assert me["ratings_count"] == 1
    assert me["watchlist_count"] == 1

    assert client.delete(f"/api/v1/watchlist/{m1_id}", headers=headers).status_code == 204
    assert client.delete(f"/api/v1/watchlist/{m1_id}", headers=headers).status_code == 404


def test_live_recommendations_and_math_analysis_recalculation(test_env):
    client, SessionLocal = test_env
    from app.db.seed import seed_cohort_data

    # Seed realistic cohort users in SQLite so multi-user similarity/SVD/eigen run live
    with SessionLocal() as db:
        inserted_users = seed_cohort_data(db)
        assert inserted_users == 5

    # Unauthenticated /recommendations -> 401
    assert client.get("/api/v1/recommendations").status_code == 401

    # Register a new user
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Nikhil Rao",
            "email": "nikhil@cinematch.edu",
            "password": "password123",
            "favorite_genre": "Sci-Fi",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = _auth_header(token)

    # 1. Cold-start recommendations (0 ratings)
    rec_cold = client.get("/api/v1/recommendations", headers=headers)
    assert rec_cold.status_code == 200
    cold_body = rec_cold.json()
    assert cold_body["status"] == "cold_start"
    assert len(cold_body["recommendations"]) > 0
    assert len(cold_body["recommendations"][0]["reasons"]) >= 1

    # 2. Update preferences (switch to Romance + Animation)
    pref_upd = client.put(
        "/api/v1/preferences",
        headers=headers,
        json={
            "selected_genres": ["Animation", "Romance"],
            "genre_weights": {"Animation": 10, "Romance": 10, "Sci-Fi": 1},
            "preferred_decades": ["2000s", "2020s"],
            "moods": ["Emotional"],
            "languages": ["English", "Japanese"],
        },
    )
    assert pref_upd.status_code == 200

    # 3. Inspect Math Analysis BEFORE user rates anything
    math_before = client.get(
        "/api/v1/math/analysis",
        headers=headers,
        params={"latent_factors": 3, "regularization": 0.05},
    )
    assert math_before.status_code == 200
    before_body = math_before.json()
    obs_before = before_body["rating_matrix"]["observed_count"]
    assert len(before_body["user_similarity_matrix"]["matrix"]) == 6
    assert len(before_body["eigen_analysis"]["spectrum"]) >= 3
    assert len(before_body["svd"]["singular_values"]) >= 3
    assert len(before_body["svd"]["movie_projections_2d"]) == 18
    assert len(before_body["matrix_factorization"]["loss_history"]) >= 2

    # 4. User rates two movies -> SQLite rating matrix & similarities must recalculate
    movies = client.get("/api/v1/movies").json()["items"]
    by_slug = {m["slug"]: m["id"] for m in movies}
    assert (
        client.post(
            "/api/v1/ratings",
            headers=headers,
            json={"movie_id": by_slug["interstellar"], "score": 5, "note": "Amazing"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/ratings",
            headers=headers,
            json={"movie_id": by_slug["past-lives"], "score": 2, "note": "Too slow"},
        ).status_code
        == 201
    )

    # 5. Verify recalculated recommendations (now standard hybrid status="ok")
    rec_after = client.get("/api/v1/recommendations", headers=headers)
    assert rec_after.status_code == 200
    after_rec_body = rec_after.json()
    assert after_rec_body["status"] == "ok"
    assert after_rec_body["user_rating_count"] == 2
    rec_ids = {item["movie"]["id"] for item in after_rec_body["recommendations"]}
    assert by_slug["interstellar"] not in rec_ids
    assert by_slug["past-lives"] not in rec_ids

    # 6. Verify Math Analysis reflects the 2 new ratings in SQLite
    math_after = client.get(
        "/api/v1/math/analysis",
        headers=headers,
        params={"latent_factors": 3, "regularization": 0.05},
    )
    assert math_after.status_code == 200
    after_body = math_after.json()
    assert after_body["rating_matrix"]["observed_count"] == obs_before + 2
    assert len(after_body["cosine_similarity"]["neighbors"]) == 5
    assert any(n["similarity"] > 0.0 for n in after_body["cosine_similarity"]["neighbors"])


def test_watched_movies_and_recommendation_history_flow(test_env):
    client, _ = test_env

    # Register fresh user
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Watched History Tester",
            "email": "watched.tester@cinematch.edu",
            "password": "WatchPass2026!",
            "favorite_genre": "Sci-Fi",
        },
    )
    assert reg.status_code == 201
    headers = _auth_header(reg.json()["access_token"])

    movies = client.get("/api/v1/movies").json()["items"]
    by_slug = {m["slug"]: m["id"] for m in movies}

    # 1. Mark Inception as watched manually -> persisted & excluded from recommendations
    w1 = client.post("/api/v1/watched", headers=headers, json={"movie_id": by_slug["inception"]})
    assert w1.status_code == 201
    w_list = client.get("/api/v1/watched", headers=headers)
    assert w_list.status_code == 200
    assert w_list.json()["total"] == 1

    rec1 = client.get("/api/v1/recommendations?top_n=8", headers=headers)
    assert rec1.status_code == 200
    rec1_ids = {r["movie"]["id"] for r in rec1.json()["recommendations"]}
    assert by_slug["inception"] not in rec1_ids

    # 2. Rating Interstellar automatically marks it as watched too
    r_save = client.post(
        "/api/v1/ratings",
        headers=headers,
        json={"movie_id": by_slug["interstellar"], "score": 5, "note": "Masterpiece"},
    )
    assert r_save.status_code == 201
    w_list2 = client.get("/api/v1/watched", headers=headers).json()
    assert w_list2["total"] == 2

    # 3. Fetch updated recommendations -> new history snapshot persisted (deduplicated on repeat)
    rec2 = client.get("/api/v1/recommendations?top_n=8", headers=headers)
    assert rec2.status_code == 200
    assert rec2.json()["status"] == "single_rating"
    # Repeat identical request should not duplicate history
    assert client.get("/api/v1/recommendations?top_n=8", headers=headers).status_code == 200

    hist = client.get("/api/v1/recommendations/history", headers=headers)
    assert hist.status_code == 200
    hist_body = hist.json()
    assert hist_body["total"] == 2
    assert hist_body["items"][0]["status"] == "single_rating"
    assert hist_body["items"][1]["status"] == "cold_start"

    # 4. Unmark watched movie works cleanly
    assert client.delete(f"/api/v1/watched/{by_slug['inception']}", headers=headers).status_code == 204
    assert client.get("/api/v1/watched", headers=headers).json()["total"] == 1
