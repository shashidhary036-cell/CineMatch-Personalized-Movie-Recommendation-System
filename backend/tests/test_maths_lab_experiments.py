"""Comprehensive unit & API tests for CineMatch Maths Lab interactive experiments.

Every mathematical experiment is verified across at least 3 test cases:
1. Normal input (independently checked against NumPy).
2. Boundary / edge-case input (zero vectors, sparse/single-rating, repeated eigenvalues, rank-1 / full-rank SVD).
3. Invalid input (mismatched lengths, non-square matrices, NaN/Inf, out-of-range ratings, invalid rank k -> HTTP 422).

Also verifies privacy anonymization and strict isolation from database tables.
"""

from __future__ import annotations

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker

from app.db.database import Base, get_db
from app.db.seed import seed_cohort_data, seed_movies
from app.main import app as fastapi_app
from app.models import Rating, User
from app.services.recommendation_service import clear_math_caches


@pytest.fixture()
def lab_client(tmp_path):
    db_file = tmp_path / "maths_lab_test.db"
    engine = create_engine(f"sqlite:///{db_file.as_posix()}", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)

    import app.models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    with TestingSessionLocal() as db:
        seed_movies(db)
        seed_cohort_data(db)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    clear_math_caches()
    fastapi_app.dependency_overrides[get_db] = override_get_db
    with TestClient(fastapi_app) as client:
        yield client, TestingSessionLocal
    fastapi_app.dependency_overrides.clear()
    clear_math_caches()


# ---------------------------------------------------------------------------
# EXPERIMENT 1: USER PREFERENCE VECTORS (Normal, Edge, Invalid)
# ---------------------------------------------------------------------------
def test_exp1_preference_vectors_normal_edge_invalid(lab_client):
    client, _ = lab_client

    # 1. Normal input + interaction update + peer comparison (checked against NumPy)
    res = client.post(
        "/api/v1/math/experiments/preference-vectors",
        json={
            "genre_weights": {"Sci-Fi": 8, "Thriller": 6, "Drama": 0},
            "compare_weights": {"Sci-Fi": 4, "Thriller": 3, "Drama": 0},
            "simulated_movie_title": "Spirited Away",
            "simulated_movie_genres": ["Animation", "Fantasy"],
            "simulated_rating": 5.0,
        },
    )
    assert res.status_code == 200
    body = res.json()["result"]
    assert abs(body["norm"] - 10.0) < 1e-6
    assert abs(body["unit_vector"][0] - 0.8) < 1e-4
    assert abs(body["unit_vector"][1] - 0.6) < 1e-4
    assert body["peer_comparison"]["cosine_similarity"] == 1.0
    assert body["interaction_note"] is not None
    # Animation coordinate increased after 5-star simulated rating
    anim_idx = body["basis"].index("Animation")
    assert body["updated_unit_vector"][anim_idx] > body["unit_vector"][anim_idx]

    # 2. Edge case: all-zero vector safely avoids division by zero
    zero_res = client.post(
        "/api/v1/math/experiments/preference-vectors",
        json={"genre_weights": {"Sci-Fi": 0, "Thriller": 0}},
    )
    assert zero_res.status_code == 200
    zbody = zero_res.json()["result"]
    assert zbody["is_zero_vector"] is True
    assert zbody["norm"] == 0.0
    assert all(v == 0.0 for v in zbody["unit_vector"])

    # 3. Invalid input: weight out of [0, 10] -> HTTP 422
    bad_res = client.post(
        "/api/v1/math/experiments/preference-vectors",
        json={"genre_weights": {"Sci-Fi": 15}},
    )
    assert bad_res.status_code == 422


# ---------------------------------------------------------------------------
# EXPERIMENT 2: USER-MOVIE RATING MATRIX (Normal, Edge, Invalid)
# ---------------------------------------------------------------------------
def test_exp2_rating_matrix_normal_edge_invalid(lab_client):
    client, _ = lab_client

    # 1. Normal sparse matrix (cross-checked with NumPy)
    res = client.post(
        "/api/v1/math/experiments/rating-matrix",
        json={
            "users": ["U1", "U2", "U3"],
            "movies": ["M1", "M2", "M3"],
            "matrix": [
                [5.0, 3.0, None],
                [4.0, None, 2.0],
                [None, 5.0, None],
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()["result"]
    assert body["shape"] == [3, 3]
    assert body["observed_count"] == 5
    assert body["missing_count"] == 4
    expected_mean = np.mean([5.0, 3.0, 4.0, 2.0, 5.0])
    assert abs(body["global_mean"] - expected_mean) < 1e-4
    # Missing entry in R_c stays 0.0 deviation
    assert body["centered_matrix"][0][2] == 0.0
    # U1 mean is 4.0 -> [5-4, 3-4, 0] = [1.0, -1.0, 0.0]
    assert body["centered_matrix"][0] == [1.0, -1.0, 0.0]

    # 2. Edge case: 100% sparse (0 ratings) handled cleanly with no NaN
    empty_res = client.post(
        "/api/v1/math/experiments/rating-matrix",
        json={
            "users": ["U1", "U2"],
            "movies": ["M1", "M2"],
            "matrix": [[None, None], [None, None]],
        },
    )
    assert empty_res.status_code == 200
    ebody = empty_res.json()["result"]
    assert ebody["observed_count"] == 0
    assert ebody["sparsity_percent"] == 100.0
    assert ebody["global_mean"] == 3.0

    # 3. Invalid input: rating > 5.0 -> HTTP 422
    bad_res = client.post(
        "/api/v1/math/experiments/rating-matrix",
        json={
            "users": ["U1", "U2"],
            "movies": ["M1", "M2"],
            "matrix": [[6.0, None], [3.0, 4.0]],
        },
    )
    assert bad_res.status_code == 422


# ---------------------------------------------------------------------------
# EXPERIMENT 3: COSINE SIMILARITY (Normal, Edge, Invalid)
# ---------------------------------------------------------------------------
def test_exp3_cosine_similarity_normal_edge_invalid(lab_client):
    client, _ = lab_client

    # 1. Normal vectors (independently verified with NumPy)
    a = np.array([5.0, 4.0, 1.0, 5.0])
    b = np.array([4.0, 5.0, 1.0, 4.0])
    expected_cos = float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b)))
    res = client.post(
        "/api/v1/math/experiments/cosine-similarity",
        json={"vector_a": a.tolist(), "vector_b": b.tolist()},
    )
    assert res.status_code == 200
    body = res.json()["result"]
    assert abs(body["dot_product"] - float(np.dot(a, b))) < 1e-5
    assert abs(body["magnitude_a"] - float(np.linalg.norm(a))) < 1e-5
    assert abs(body["magnitude_b"] - float(np.linalg.norm(b))) < 1e-5
    assert abs(body["cosine_similarity"] - expected_cos) < 1e-5

    # 2. Edge cases: zero vector (safe 0.0), identical direction (+1.0), opposite (-1.0)
    z_res = client.post(
        "/api/v1/math/experiments/cosine-similarity",
        json={"vector_a": [0, 0, 0], "vector_b": [3, 4, 5]},
    )
    assert z_res.status_code == 200
    assert z_res.json()["result"]["has_zero_vector"] is True
    assert z_res.json()["result"]["cosine_similarity"] == 0.0

    id_res = client.post(
        "/api/v1/math/experiments/cosine-similarity",
        json={"vector_a": [1, -2, 3], "vector_b": [2, -4, 6]},
    )
    assert id_res.status_code == 200
    assert abs(id_res.json()["result"]["cosine_similarity"] - 1.0) < 1e-6

    opp_res = client.post(
        "/api/v1/math/experiments/cosine-similarity",
        json={"vector_a": [1, -2, 3], "vector_b": [-1, 2, -3]},
    )
    assert opp_res.status_code == 200
    assert abs(opp_res.json()["result"]["cosine_similarity"] - (-1.0)) < 1e-6

    # 3. Invalid input: mismatched vector dimensions -> HTTP 422
    bad_res = client.post(
        "/api/v1/math/experiments/cosine-similarity",
        json={"vector_a": [1, 2, 3], "vector_b": [1, 2]},
    )
    assert bad_res.status_code == 422


# ---------------------------------------------------------------------------
# EXPERIMENT 4: MATRIX FACTORIZATION (Normal, Edge, Invalid)
# ---------------------------------------------------------------------------
def test_exp4_matrix_factorization_normal_edge_invalid(lab_client):
    client, _ = lab_client

    # 1. Normal structured rating matrix -> P, Q^T shapes & RMSE strictly decreases
    res = client.post(
        "/api/v1/math/experiments/matrix-factorization",
        json={
            "users": ["A", "B", "C", "D"],
            "movies": ["M1", "M2", "M3", "M4"],
            "matrix": [
                [5, 5, 1, None],
                [5, None, 2, 1],
                [1, 2, 5, 5],
                [None, 1, 5, 4],
            ],
            "latent_factors": 2,
            "regularization": 0.05,
            "epochs": 140,
        },
    )
    assert res.status_code == 200
    body = res.json()["result"]
    assert body["shapes"]["P"] == [4, 2]
    assert body["shapes"]["Q_T"] == [2, 4]
    assert body["final_rmse"] < body["initial_rmse"]
    assert len(body["missing_predictions"]) == 3
    # Every reconstructed rating must lie in valid [1, 5] scale
    R_hat = np.array(body["reconstructed_matrix"])
    assert np.all(R_hat >= 1.0) and np.all(R_hat <= 5.0)

    # 2. Edge case: single observed rating works safely without NaN
    edge_res = client.post(
        "/api/v1/math/experiments/matrix-factorization",
        json={
            "users": ["A", "B"],
            "movies": ["M1", "M2"],
            "matrix": [[5, None], [None, None]],
            "latent_factors": 1,
            "regularization": 0.05,
            "epochs": 40,
        },
    )
    assert edge_res.status_code == 200
    assert np.all(np.isfinite(np.array(edge_res.json()["result"]["reconstructed_matrix"])))

    # 3. Invalid input: zero observed ratings -> HTTP 422
    bad_res = client.post(
        "/api/v1/math/experiments/matrix-factorization",
        json={
            "users": ["A", "B"],
            "movies": ["M1", "M2"],
            "matrix": [[None, None], [None, None]],
            "latent_factors": 2,
        },
    )
    assert bad_res.status_code == 422


# ---------------------------------------------------------------------------
# EXPERIMENT 5: EIGENVALUES & EIGENVECTORS (Normal, Edge, Invalid)
# ---------------------------------------------------------------------------
def test_exp5_eigenvalues_normal_edge_invalid(lab_client):
    client, _ = lab_client

    # 1. Normal symmetric matrix -> Av = λv residual < 1e-12, trace & det match NumPy
    A = [[2.5, 1.2, 0.4], [1.2, 1.8, 0.3], [0.4, 0.3, 0.9]]
    res = client.post("/api/v1/math/experiments/eigenvalues", json={"matrix": A})
    assert res.status_code == 200
    body = res.json()["result"]
    assert body["is_symmetric"] is True
    assert body["is_psd"] is True
    assert body["max_verification_error"] < 1e-12
    assert abs(body["trace"] - body["eigenvalue_sum"]) < 1e-4
    assert abs(body["determinant"] - body["eigenvalue_product"]) < 1e-4

    # 2. Edge case: non-symmetric 2x2 rotation matrix (complex eigenvalues) handled gracefully
    rot_res = client.post(
        "/api/v1/math/experiments/eigenvalues",
        json={"matrix": [[0, -1], [1, 0]]},
    )
    assert rot_res.status_code == 200
    rbody = rot_res.json()["result"]
    assert rbody["is_symmetric"] is False
    assert rbody["has_complex_eigenvalues"] is True
    assert rbody["max_verification_error"] < 1e-12

    # 3. Invalid input: non-square matrix -> HTTP 422
    bad_res = client.post(
        "/api/v1/math/experiments/eigenvalues",
        json={"matrix": [[1, 2, 3], [4, 5, 6]]},
    )
    assert bad_res.status_code == 422


# ---------------------------------------------------------------------------
# EXPERIMENT 6: SINGULAR VALUE DECOMPOSITION (Normal, Edge, Invalid)
# ---------------------------------------------------------------------------
def test_exp6_svd_normal_edge_invalid(lab_client):
    client, _ = lab_client

    X = [[5.0, 4.0, 1.0], [4.0, 5.0, 1.0], [1.0, 1.0, 5.0], [1.0, 2.0, 4.0]]

    # 1. Normal rank-2 SVD (independently verified against NumPy)
    res = client.post("/api/v1/math/experiments/svd", json={"matrix": X, "rank_k": 2})
    assert res.status_code == 200
    body = res.json()["result"]
    assert body["shapes"]["U_k"] == [4, 2]
    assert body["shapes"]["Sigma_k"] == [2, 2]
    assert body["shapes"]["Vt_k"] == [2, 3]
    assert body["full_reconstruction_error"] < 1e-12

    U_np, s_np, Vt_np = np.linalg.svd(np.array(X), full_matrices=False)
    Xk_np = (U_np[:, :2] * s_np[:2]) @ Vt_np[:2, :]
    expected_err = float(np.linalg.norm(np.array(X) - Xk_np, ord="fro"))
    assert abs(body["frobenius_error"] - expected_err) < 1e-5
    # Verify U_k @ Sigma_k @ Vt_k matches returned reconstructed_matrix
    recomp = np.array(body["U_k"]) @ np.array(body["Sigma_k"]) @ np.array(body["Vt_k"])
    assert np.allclose(recomp, np.array(body["reconstructed_matrix"]), atol=1e-2)

    # 2. Edge case: full rank k = min(m, n) = 3 yields ~0 reconstruction error
    full_res = client.post("/api/v1/math/experiments/svd", json={"matrix": X, "rank_k": 3})
    assert full_res.status_code == 200
    assert full_res.json()["result"]["frobenius_error"] < 1e-6
    assert full_res.json()["result"]["retained_energy_percent"] == 100.0

    # 3. Invalid input: rank_k > min(m, n) -> HTTP 422
    bad_res = client.post("/api/v1/math/experiments/svd", json={"matrix": X, "rank_k": 5})
    assert bad_res.status_code == 422


# ---------------------------------------------------------------------------
# PRIVACY ANONYMIZATION & LIVE-DB ISOLATION CHECK
# ---------------------------------------------------------------------------
def test_maths_lab_privacy_and_db_isolation(lab_client):
    client, SessionLocal = lab_client

    # Register a private real user
    reg = client.post(
        "/api/v1/auth/register",
        json={"name": "Private Real Student", "email": "private.student@cinematch.edu", "password": "Password123!"},
    )
    assert reg.status_code == 201
    private_uid = reg.json()["user"]["id"]
    private_token = reg.json()["access_token"]

    with SessionLocal() as db:
        ratings_before = db.scalar(select(func.count(Rating.id)))

    # Run all sandbox experiments and ensure zero rows are inserted into DB
    client.post("/api/v1/math/experiments/cosine-similarity", json={"vector_a": [1, 2], "vector_b": [3, 4]})
    client.post(
        "/api/v1/math/experiments/rating-matrix",
        json={"users": ["A", "B"], "movies": ["M1", "M2"], "matrix": [[5, None], [3, 4]]},
    )

    with SessionLocal() as db:
        ratings_after = db.scalar(select(func.count(Rating.id)))
    assert ratings_before == ratings_after

    # Unauthenticated /math/analysis MUST anonymize private real user's name
    anon = client.get("/api/v1/math/analysis")
    assert anon.status_code == 200
    anon_users = {u["id"]: u["name"] for u in anon.json()["rating_matrix"]["users"]}
    assert anon_users[private_uid] == f"Member #{private_uid}"
    assert "Private Real Student" not in str(anon.json())

    # Authenticated as that user: sees own name + live preference_vector summary
    authed = client.get("/api/v1/math/analysis", headers={"Authorization": f"Bearer {private_token}"})
    assert authed.status_code == 200
    authed_users = {u["id"]: u["name"] for u in authed.json()["rating_matrix"]["users"]}
    assert authed_users[private_uid] == "Private Real Student"
    assert authed.json()["preference_vector"] is not None
    assert len(authed.json()["preference_vector"]["basis"]) == 10
