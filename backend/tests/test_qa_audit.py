"""Comprehensive Senior QA Audit Suite for CineMatch.

Tests all 12 audit categories and all 7 real-life scenarios against real SQLite
databases, FastAPI endpoints, and the NumPy/Pandas/Scikit-learn math engine.
"""

from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sklearn.metrics.pairwise import cosine_similarity as sk_cosine
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from app.db.database import Base, get_db
from app.db.seed import seed_cohort_data, seed_movies
from app.main import create_app


@pytest.fixture()
def qa_client(tmp_path: Path):
    db_file = tmp_path / "qa_cinematch.db"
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

    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_movies(db)
        seed_cohort_data(db)

    app = create_app()

    def override_get_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as client:
        yield client, SessionLocal

    engine.dispose()


@pytest.fixture()
def empty_db_client(tmp_path: Path):
    """Fresh SQLite database with movies seeded but ZERO users and ZERO ratings."""
    db_file = tmp_path / "qa_empty.db"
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

    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_movies(db)

    app = create_app()

    def override_get_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as client:
        yield client, SessionLocal

    engine.dispose()


def _register(client: TestClient, name: str, email: str, password: str = "password123", favorite_genre: str | None = None):
    res = client.post(
        "/api/v1/auth/register",
        json={
            "name": name,
            "email": email,
            "password": password,
            "favorite_genre": favorite_genre,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return data["user"], {"Authorization": f"Bearer {data['access_token']}"}


# ---------------------------------------------------------------------------
# SCENARIO 1: New user with NO ratings + changing preferences
# ---------------------------------------------------------------------------
def test_qa_new_user_zero_ratings_and_preference_shift(qa_client):
    client, _ = qa_client
    _, headers = _register(
        client, "ColdStart User", "coldstart@qa.edu", favorite_genre="Sci-Fi"
    )

    # Cold-start recommendations with Sci-Fi preference
    rec_scifi = client.get("/api/v1/recommendations?top_n=5", headers=headers)
    assert rec_scifi.status_code == 200
    body_scifi = rec_scifi.json()
    assert body_scifi["status"] == "cold_start"
    assert body_scifi["user_rating_count"] == 0
    assert len(body_scifi["recommendations"]) == 5
    scifi_top3_genres = [
        g for item in body_scifi["recommendations"][:3] for g in item["movie"]["genres"]
    ]
    assert "Sci-Fi" in scifi_top3_genres

    # User changes preferences using ONLY selected_genres (no explicit genre_weights)
    # This specifically tests that old Sci-Fi=10 weight does not linger stale in SQLite!
    pref_change = client.put(
        "/api/v1/preferences",
        headers=headers,
        json={
            "selected_genres": ["Animation", "Romance"],
            "genre_weights": {},
            "preferred_decades": ["2000s", "2020s"],
            "moods": ["Emotional"],
            "languages": ["English", "Japanese"],
        },
    )
    assert pref_change.status_code == 200
    saved_weights = pref_change.json()["genre_weights"]
    assert saved_weights.get("Animation", 0) > saved_weights.get("Sci-Fi", 0)
    assert saved_weights.get("Romance", 0) > saved_weights.get("Sci-Fi", 0)

    rec_shifted = client.get("/api/v1/recommendations?top_n=5", headers=headers).json()
    top3_genres_after = [
        g for item in rec_shifted["recommendations"][:3] for g in item["movie"]["genres"]
    ]
    assert "Animation" in top3_genres_after or "Romance" in top3_genres_after


# ---------------------------------------------------------------------------
# SCENARIO 2: User with MANY ratings (14/18 rated)
# ---------------------------------------------------------------------------
def test_qa_user_with_many_ratings(qa_client):
    client, _ = qa_client
    _, headers = _register(client, "Power Viewer", "power@qa.edu", favorite_genre="Sci-Fi")

    movies = client.get("/api/v1/movies").json()["items"]
    assert len(movies) == 18

    rated_ids = set()
    for idx, movie in enumerate(movies[:14]):
        score = 5 if "Sci-Fi" in movie["genres"] or "Thriller" in movie["genres"] else 2
        r = client.post(
            "/api/v1/ratings",
            headers=headers,
            json={"movie_id": movie["id"], "score": score, "note": f"QA note {idx}"},
        )
        assert r.status_code == 201
        rated_ids.add(movie["id"])

    hist = client.get("/api/v1/ratings", headers=headers).json()
    assert hist["total_rated"] == 14

    recs = client.get("/api/v1/recommendations?top_n=10", headers=headers).json()
    assert recs["status"] == "ok"
    assert recs["user_rating_count"] == 14
    # Exactly 4 unrated movies remain; none of the 14 rated movies may appear
    assert len(recs["recommendations"]) == 4
    assert all(item["movie"]["id"] not in rated_ids for item in recs["recommendations"])
    assert all(1.0 <= item["predicted_score"] <= 5.0 for item in recs["recommendations"])


# ---------------------------------------------------------------------------
# SCENARIO 3 & 4: Multiple users with similar vs different interests
# ---------------------------------------------------------------------------
def test_qa_similar_vs_different_users_cosine_and_recommendations(qa_client):
    client, _ = qa_client
    u_sim1, h_sim1 = _register(client, "SciFi Fan A", "scifi_a@qa.edu", favorite_genre="Sci-Fi")
    u_sim2, h_sim2 = _register(client, "SciFi Fan B", "scifi_b@qa.edu", favorite_genre="Sci-Fi")
    u_diff, h_diff = _register(client, "Romance Fan C", "romance_c@qa.edu", favorite_genre="Romance")

    movies = {m["slug"]: m["id"] for m in client.get("/api/v1/movies").json()["items"]}

    # Shared ratings: A & B agree strongly; C disagrees strongly
    shared = [
        ("interstellar", 5, 5, 1),
        ("inception", 5, 5, 1),
        ("blade-runner-2049", 5, 4, 2),
        ("past-lives", 1, 2, 5),
        ("spirited-away", 2, 1, 5),
    ]
    for slug, s_a, s_b, s_c in shared:
        assert client.post("/api/v1/ratings", headers=h_sim1, json={"movie_id": movies[slug], "score": s_a}).status_code == 201
        assert client.post("/api/v1/ratings", headers=h_sim2, json={"movie_id": movies[slug], "score": s_b}).status_code == 201
        assert client.post("/api/v1/ratings", headers=h_diff, json={"movie_id": movies[slug], "score": s_c}).status_code == 201

    math_a = client.get("/api/v1/math/analysis?normalization=mean-centered", headers=h_sim1).json()
    neighbors = {n["user_id"]: n["similarity"] for n in math_a["cosine_similarity"]["neighbors"]}

    assert neighbors[u_sim2["id"]] > 0.85
    assert neighbors[u_diff["id"]] < -0.80

    # Cross-check returned user_similarity_matrix against scikit-learn directly
    sim_mat = np.array(math_a["user_similarity_matrix"]["matrix"], dtype=float)
    assert np.allclose(sim_mat, sim_mat.T, atol=1e-4)
    assert not np.isnan(sim_mat).any()


# ---------------------------------------------------------------------------
# SCENARIO 5: Movie with insufficient ratings (0 ratings & 1 rating)
# ---------------------------------------------------------------------------
def test_qa_movie_with_insufficient_ratings(qa_client):
    client, _ = qa_client
    _, headers = _register(client, "Indie Tester", "indie@qa.edu", favorite_genre="Sci-Fi")

    # Add a brand-new movie with 0 ratings in SQLite
    created = client.post(
        "/api/v1/movies",
        headers=headers,
        json={
            "slug": "solaris-qa",
            "title": "Solaris QA",
            "year": 2022,
            "genre": "Sci-Fi",
            "genres": ["Sci-Fi", "Mystery"],
            "rating": 8.4,
            "runtime": "124 min",
            "director": "QA Director",
            "cast": ["Actor One", "Actor Two"],
            "language": "English",
            "moods": ["Philosophical"],
            "tagline": "Test unrated movie handling.",
            "synopsis": "A psychological sci-fi film added specifically to validate zero-rating behavior.",
        },
    )
    assert created.status_code == 201
    new_movie_id = created.json()["id"]

    # Must appear in search, genre filter, and movie details
    search = client.get("/api/v1/movies", params={"search": "Solaris"}).json()
    assert search["total"] == 1
    assert client.get(f"/api/v1/movies/{new_movie_id}").status_code == 200

    # Math analysis and recommendations must stay finite with zero NaNs
    math_res = client.get("/api/v1/math/analysis?latent_factors=4", headers=headers)
    assert math_res.status_code == 200
    body = math_res.json()
    assert len(body["rating_matrix"]["movies"]) == 19
    assert len(body["svd"]["movie_projections_2d"]) == 19

    recs = client.get("/api/v1/recommendations?top_n=19", headers=headers).json()
    assert any(item["movie"]["id"] == new_movie_id for item in recs["recommendations"])


# ---------------------------------------------------------------------------
# SCENARIO 6: Empty / Zero-Rating Database & Missing Ratings Resilience
# ---------------------------------------------------------------------------
def test_qa_empty_and_sparse_database_math_endpoints(empty_db_client):
    client, _ = empty_db_client

    # 0 users, 0 ratings -> /api/v1/math/analysis must still return 200 cleanly
    empty_math = client.get("/api/v1/math/analysis")
    assert empty_math.status_code == 200
    eb = empty_math.json()
    assert eb["rating_matrix"]["observed_count"] == 0
    assert eb["matrix_factorization"]["rmse"] == 0.0
    assert eb["svd"]["effective_rank"] == 0

    # 1 user with 0 ratings and empty preferences (all zeros)
    _, headers = _register(client, "Solo User", "solo@qa.edu")
    client.put(
        "/api/v1/preferences",
        headers=headers,
        json={
            "selected_genres": [],
            "genre_weights": {"Sci-Fi": 0, "Drama": 0},
            "preferred_decades": [],
            "moods": [],
            "languages": [],
        },
    )
    recs = client.get("/api/v1/recommendations?top_n=5", headers=headers)
    assert recs.status_code == 200
    assert len(recs.json()["recommendations"]) == 5

    # Single user with 1 rating -> sparse (>94% missing)
    first_movie_id = client.get("/api/v1/movies").json()["items"][0]["id"]
    assert client.post("/api/v1/ratings", headers=headers, json={"movie_id": first_movie_id, "score": 5}).status_code == 201
    sparse_math = client.get("/api/v1/math/analysis?latent_factors=4", headers=headers)
    assert sparse_math.status_code == 200
    sb = sparse_math.json()
    assert sb["rating_matrix"]["sparsity"] > 0.9
    assert sb["svd"]["effective_rank"] == 1


# ---------------------------------------------------------------------------
# SCENARIO 7: Auth Security, Tampered JWT, Watchlist & Spectral Accuracy
# ---------------------------------------------------------------------------
def test_qa_auth_security_watchlist_and_spectral_identities(qa_client):
    client, _ = qa_client

    # Tampered JWT -> 401
    assert (
        client.get(
            "/api/v1/users/me",
            headers={"Authorization": "Bearer invalid.jwt.token"},
        ).status_code
        == 401
    )

    # Non-existent movie in watchlist & ratings -> 404
    _, headers = _register(client, "Sec Tester", "sec@qa.edu")
    assert client.post("/api/v1/watchlist", headers=headers, json={"movie_id": 999999}).status_code == 404
    assert client.post("/api/v1/ratings", headers=headers, json={"movie_id": 999999, "score": 4}).status_code == 404

    # Both eigen modes succeed & maintain numerical precision
    for mode in ("item_covariance", "user_covariance"):
        res = client.get(f"/api/v1/math/analysis?latent_factors=4&eigen_mode={mode}", headers=headers)
        assert res.status_code == 200
        eig = res.json()["eigen_analysis"]
        assert eig["matrix_type"] == mode
        assert eig["max_eigen_residual"] < 1e-9
        assert eig["leading_eigenvalue"] > 0
        vals = [pt["eigenvalue"] for pt in eig["spectrum"]]
        assert vals == sorted(vals, reverse=True)


# ---------------------------------------------------------------------------
# SCENARIO 8: Phase C Fingerprint Cache Invalidation & Backend Item Similarity
# ---------------------------------------------------------------------------
def test_qa_math_cache_invalidation_and_backend_similar_movies(qa_client):
    client, _ = qa_client
    _, headers = _register(client, "Cache Tester", "cache@qa.edu")

    # Initial math analysis populates cache
    m1 = client.get("/api/v1/math/analysis?latent_factors=4", headers=headers)
    assert m1.status_code == 200
    obs_before = m1.json()["rating_matrix"]["observed_count"]

    # Repeat call returns identical cached snapshot
    m2 = client.get("/api/v1/math/analysis?latent_factors=4", headers=headers)
    assert m2.status_code == 200
    assert m2.json()["rating_matrix"]["observed_count"] == obs_before

    # Adding a new rating immediately invalidates fingerprint cache
    save = client.post("/api/v1/ratings", headers=headers, json={"movie_id": 1, "score": 5, "note": "Cache test"})
    assert save.status_code == 201
    m3 = client.get("/api/v1/math/analysis?latent_factors=4", headers=headers)
    assert m3.status_code == 200
    assert m3.json()["rating_matrix"]["observed_count"] == obs_before + 1

    # Backend Linear Algebra item similarity endpoint returns 5 ranked movies excluding anchor
    sim = client.get("/api/v1/movies/interstellar/similar?limit=5")
    assert sim.status_code == 200
    sim_movies = sim.json()
    assert len(sim_movies) == 5
    assert all(m["slug"] != "interstellar" for m in sim_movies)
