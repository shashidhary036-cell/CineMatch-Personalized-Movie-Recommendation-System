"""Unit and integration tests for CineMatch Linear Algebra Recommendation Engine.

Covers all 6 mathematical modules, Scikit-learn numerical cross-checks,
spectral/SVD algebraic identities, all 7 edge cases, and real SQLite execution.
"""

from pathlib import Path

import numpy as np
import pytest
from sklearn.metrics.pairwise import cosine_similarity as sk_cosine_similarity
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from app.core.security import hash_password
from app.db.database import Base
from app.db.seed import seed_movies
from app.math_engine import (
    CANONICAL_GENRES,
    MovieInput,
    UserPreferenceInput,
    analyze_eigen_spectrum,
    build_movie_genre_matrix,
    build_preference_similarity_matrix,
    build_rating_matrix,
    build_rating_matrix_from_db,
    build_user_preference_vector,
    compare_preference_vectors,
    compute_cosine_similarity_matrix,
    compute_movie_similarity_matrix,
    compute_svd,
    compute_user_similarity_matrix,
    find_similar_users,
    fit_matrix_factorization,
    generate_recommendations,
    score_movies_by_preference,
)
from app.models import Movie, Rating, User, UserPreference
from app.services.recommendation_service import (
    get_recommendations_for_user,
    run_full_math_diagnostics,
)


def _sample_movies() -> list[MovieInput]:
    return [
        MovieInput(id=1, title="Interstellar", genres=["Sci-Fi", "Drama"], catalog_rating=8.7),
        MovieInput(id=2, title="Inception", genres=["Sci-Fi", "Thriller", "Action"], catalog_rating=8.8),
        MovieInput(id=3, title="Arrival", genres=["Sci-Fi", "Mystery", "Drama"], catalog_rating=7.9),
        MovieInput(id=4, title="Parasite", genres=["Thriller", "Drama"], catalog_rating=8.5),
        MovieInput(id=5, title="Past Lives", genres=["Romance", "Drama"], catalog_rating=7.9),
        MovieInput(id=6, title="Spirited Away", genres=["Animation", "Fantasy"], catalog_rating=8.6),
    ]


def _sample_ratings() -> list[tuple[int, int, float]]:
    # Users 1 & 2 love Sci-Fi/Thriller; User 3 prefers Romance/Animation; User 4 has 1 rating; User 5 has 0 ratings.
    return [
        (1, 1, 5.0), (1, 2, 5.0), (1, 5, 2.0), (1, 6, 2.0),
        (2, 1, 5.0), (2, 2, 4.0), (2, 3, 5.0), (2, 4, 4.0), (2, 5, 2.0),
        (3, 1, 2.0), (3, 2, 2.0), (3, 5, 5.0), (3, 6, 5.0),
        (4, 1, 5.0),  # Single-rating user
    ]


# ---------------------------------------------------------------------------
# MODULE 1: User Preference Vectors
# ---------------------------------------------------------------------------
def test_module1_preference_vectors_and_comparisons():
    u1 = build_user_preference_vector(selected_genres=["Sci-Fi", "Thriller"])
    u2 = build_user_preference_vector(selected_genres=["Sci-Fi", "Thriller"])
    u3 = build_user_preference_vector(selected_genres=["Romance", "Animation"])
    u_zero = build_user_preference_vector()

    # Identical preferences edge case
    same = compare_preference_vectors(u1, u2)
    assert same.identical is True
    assert same.cosine_similarity == pytest.approx(1.0, abs=1e-6)
    assert same.angle_degrees == pytest.approx(0.0, abs=1e-4)
    assert same.euclidean_distance == pytest.approx(0.0, abs=1e-6)
    assert same.has_zero_vector is False

    # Orthogonal preferences
    orth = compare_preference_vectors(u1, u3)
    assert orth.identical is False
    assert orth.cosine_similarity == pytest.approx(0.0, abs=1e-6)
    assert orth.angle_degrees == pytest.approx(90.0, abs=1e-4)

    # Zero vector safety
    zero_cmp = compare_preference_vectors(u1, u_zero)
    assert zero_cmp.has_zero_vector is True
    assert zero_cmp.cosine_similarity == 0.0

    # Weighted preference vector & movie alignment
    weighted = build_user_preference_vector(
        genre_weights={"Sci-Fi": 10, "Thriller": 8, "Romance": 0}
    )
    movies = _sample_movies()
    G = build_movie_genre_matrix([m.genres for m in movies], genre_basis=CANONICAL_GENRES)
    scores = score_movies_by_preference(weighted, G)
    # Inception (Sci-Fi, Thriller, Action) and Interstellar (Sci-Fi, Drama) outrank Romance/Animation
    assert scores[1] > scores[4]
    assert scores[0] > scores[5]

    # Pairwise preference similarity matrix matches Scikit-learn
    P = np.vstack([u1, u2, u3, weighted])
    ours = build_preference_similarity_matrix(P)
    expected = sk_cosine_similarity(P)
    assert np.allclose(ours, expected, atol=1e-10)


# ---------------------------------------------------------------------------
# MODULE 2: User-Item Rating Matrix
# ---------------------------------------------------------------------------
def test_module2_rating_matrix_missing_values_and_single_rating():
    user_ids = [1, 2, 3, 4, 5]
    movie_ids = [1, 2, 3, 4, 5, 6]
    r_data = build_rating_matrix(user_ids, movie_ids, _sample_ratings())

    assert r_data.shape == (5, 6)
    assert r_data.observed_count == 14
    assert r_data.sparsity == pytest.approx(1.0 - 14 / 30, abs=1e-5)

    # Missing entries are NaN in raw_matrix and 0.0 in centered_matrix
    assert np.isnan(r_data.raw_matrix[0, 2])  # User 1 did not rate Movie 3
    assert r_data.centered_matrix[0, 2] == 0.0

    # User 5 (0 ratings) has zero centered row and global_mean baseline
    assert np.allclose(r_data.centered_matrix[4], 0.0)
    assert r_data.user_means[4] == pytest.approx(r_data.global_mean)

    # User 4 (1 rating = 5.0 on Movie 1) retains non-zero positive centered signal!
    assert r_data.centered_matrix[3, 0] > 0.0


# ---------------------------------------------------------------------------
# MODULE 3: Cosine Similarity
# ---------------------------------------------------------------------------
def test_module3_cosine_similarity_matches_sklearn_and_handles_unrated():
    user_ids = [1, 2, 3, 4, 5]
    movie_ids = [1, 2, 3, 4, 5, 6]
    r_data = build_rating_matrix(user_ids, movie_ids, _sample_ratings())

    sim_users = compute_user_similarity_matrix(r_data, normalization="mean-centered")
    sk_sim = sk_cosine_similarity(r_data.centered_matrix)
    assert np.allclose(sim_users, sk_sim, atol=1e-10)

    # Exact analytical cosine similarity between User 1 and User 2 is sqrt(6) / 4 ≈ 0.612372
    assert sim_users[0, 1] == pytest.approx(np.sqrt(6) / 4.0, abs=1e-6)
    assert sim_users[0, 2] < -0.7

    # Zero-rating User 5 produces 0.0 similarity (never NaN)
    assert not np.isnan(sim_users).any()
    assert np.allclose(sim_users[4], 0.0)

    # Nearest neighbors for User 1 put User 2 first
    neighbors = find_similar_users(1, r_data, top_k=3)
    assert neighbors[0].user_id == 2
    assert neighbors[0].similarity == pytest.approx(np.sqrt(6) / 4.0, abs=1e-5)

    # Movie with 0 ratings (add Movie 7 unrated Sci-Fi film) still gets genre similarity
    movies = _sample_movies() + [
        MovieInput(id=7, title="Unrated Sci-Fi", genres=["Sci-Fi", "Drama"], catalog_rating=8.0)
    ]
    r_with_unrated = build_rating_matrix(user_ids, [m.id for m in movies], _sample_ratings())
    G = build_movie_genre_matrix([m.genres for m in movies])
    movie_sim = compute_movie_similarity_matrix(r_with_unrated, movie_genre_matrix=G)
    assert not np.isnan(movie_sim).any()
    # Unrated Sci-Fi/Drama movie (idx 6) matches Interstellar (idx 0, Sci-Fi/Drama) with similarity 1.0
    assert movie_sim[6, 0] == pytest.approx(1.0, abs=1e-6)


# ---------------------------------------------------------------------------
# MODULE 4: Matrix Factorization
# ---------------------------------------------------------------------------
def test_module4_matrix_factorization_learns_and_reduces_rmse():
    r_data = build_rating_matrix([1, 2, 3, 4], [1, 2, 3, 4, 5, 6], _sample_ratings())
    mf = fit_matrix_factorization(
        r_data, latent_factors=3, regularization=0.02, learning_rate=0.03, epochs=200, seed=42
    )

    assert mf.P.shape == (4, 3)
    assert mf.Q.shape == (6, 3)
    assert mf.predicted_matrix.shape == (4, 6)
    assert np.all((mf.predicted_matrix >= 1.0) & (mf.predicted_matrix <= 5.0))
    assert len(mf.loss_history) >= 2
    assert mf.loss_history[-1]["rmse"] < mf.loss_history[0]["rmse"]
    assert mf.rmse < 0.35

    # Edge case: completely empty ratings
    empty_r = build_rating_matrix([1, 2], [1, 2, 3], [])
    empty_mf = fit_matrix_factorization(empty_r, latent_factors=4)
    assert empty_mf.rmse == 0.0
    assert not np.isnan(empty_mf.predicted_matrix).any()


# ---------------------------------------------------------------------------
# MODULE 5: Eigenvalues and Eigenvectors
# ---------------------------------------------------------------------------
def test_module5_eigen_analysis_spectral_properties():
    movies = _sample_movies()
    r_data = build_rating_matrix([1, 2, 3, 4], [m.id for m in movies], _sample_ratings())
    labels = {m.id: m.title for m in movies}

    eig = analyze_eigen_spectrum(r_data, mode="item_covariance", top_k=3, item_labels=labels)
    A = eig.symmetric_matrix

    # Symmetry & PSD check
    assert np.allclose(A, A.T, atol=1e-12)
    assert np.all(eig.eigenvalues >= 0.0)
    # Descending order
    assert np.all(np.diff(eig.eigenvalues) <= 1e-12)
    # Trace equals sum of eigenvalues
    assert eig.trace == pytest.approx(float(np.trace(A)), abs=1e-5)
    # Explained variance ratios sum to 1.0
    assert float(np.sum(eig.explained_variance_ratio)) == pytest.approx(1.0, abs=1e-6)
    # Orthonormal eigenvectors: V^T V = I
    V = eig.eigenvectors
    assert np.allclose(V.T @ V, np.eye(V.shape[1]), atol=1e-10)
    # Eigen-equation A v_i = lambda_i v_i holds to machine precision
    assert eig.max_eigen_residual < 1e-10
    # Component interpretations are generated and non-empty
    assert len(eig.interpretations) == 3
    assert "Component 1" in eig.interpretations[0].summary


# ---------------------------------------------------------------------------
# MODULE 6: Singular Value Decomposition (SVD)
# ---------------------------------------------------------------------------
def test_module6_numpy_svd_and_eigen_identity():
    movies = _sample_movies()
    r_data = build_rating_matrix([1, 2, 3, 4], [m.id for m in movies], _sample_ratings())
    titles = {m.id: m.title for m in movies}

    svd_full = compute_svd(r_data, rank_k=10, movie_titles=titles)  # k > min(m, n) clamped
    assert svd_full.effective_rank == 4
    assert svd_full.retained_energy_ratio == pytest.approx(1.0, abs=1e-6)
    assert np.allclose(svd_full.reconstructed_centered, r_data.centered_matrix, atol=1e-10)

    # Verify fundamental linear algebra identity: sigma_i^2 = (m - 1) * lambda_i
    eig = analyze_eigen_spectrum(r_data, mode="item_covariance", top_k=4)
    m_users = r_data.shape[0]
    assert np.allclose(
        svd_full.singular_values ** 2,
        eig.eigenvalues[: svd_full.effective_rank] * (m_users - 1),
        atol=1e-9,
    )

    # Lower rank retains strictly <= energy of higher rank
    svd_k1 = compute_svd(r_data, rank_k=1, movie_titles=titles)
    svd_k2 = compute_svd(r_data, rank_k=2, movie_titles=titles)
    assert 0.0 < svd_k1.retained_energy_ratio <= svd_k2.retained_energy_ratio <= 1.0
    assert len(svd_k2.movie_projections_2d) == len(movies)
    assert len(svd_k2.user_projections_2d) == 4


# ---------------------------------------------------------------------------
# HYBRID RECOMMENDATION ENGINE & ALL EDGE CASES
# ---------------------------------------------------------------------------
def test_hybrid_recommender_and_all_edge_cases():
    movies = _sample_movies() + [
        MovieInput(id=7, title="Ex Machina", genres=["Sci-Fi", "Thriller"], catalog_rating=7.7)
    ]
    user_ids = [1, 2, 3, 4, 5, 6]
    # User 6 has rated EVERY movie
    all_rated_u6 = [(6, m.id, 4.0) for m in movies]
    ratings = _sample_ratings() + all_rated_u6

    prefs = [
        UserPreferenceInput(user_id=1, selected_genres=["Sci-Fi", "Thriller"], genre_weights={"Sci-Fi": 10, "Thriller": 8}),
        UserPreferenceInput(user_id=2, selected_genres=["Sci-Fi", "Thriller"], genre_weights={"Sci-Fi": 10, "Thriller": 8}),  # Identical to User 1
        UserPreferenceInput(user_id=3, selected_genres=["Romance", "Animation"], genre_weights={"Romance": 10, "Animation": 9}),
        UserPreferenceInput(user_id=4, selected_genres=["Sci-Fi"], genre_weights={"Sci-Fi": 9}),
        UserPreferenceInput(user_id=5, selected_genres=["Romance", "Animation"], genre_weights={"Romance": 10, "Animation": 9}),  # Cold start (0 ratings)
        UserPreferenceInput(user_id=6, selected_genres=["Drama"], genre_weights={"Drama": 8}),
    ]

    # 1. Standard user (User 1): should recommend unrated Sci-Fi/Thriller films (Arrival, Parasite, Ex Machina)
    rec_u1 = generate_recommendations(1, user_ids, movies, ratings, prefs, top_n=5)
    assert rec_u1.status == "ok"
    assert len(rec_u1.recommendations) == 3  # Movies 3, 4, 7 are unrated for User 1
    recommended_ids_u1 = {r.movie_id for r in rec_u1.recommendations}
    assert recommended_ids_u1 == {3, 4, 7}  # Includes unrated Movie 7!
    assert all(1.0 <= r.predicted_score <= 5.0 for r in rec_u1.recommendations)

    # 2. Cold-start new user with 0 ratings (User 5 prefers Romance/Animation)
    rec_u5 = generate_recommendations(5, user_ids, movies, ratings, prefs, top_n=5)
    assert rec_u5.status == "cold_start"
    assert rec_u5.user_rating_count == 0
    assert len(rec_u5.recommendations) == 5
    # Top 2 recommendations must be the Romance & Animation films (Past Lives id=5, Spirited Away id=6)
    top2_ids = {rec_u5.recommendations[0].movie_id, rec_u5.recommendations[1].movie_id}
    assert top2_ids == {5, 6}

    # 3. Single-rating user (User 4 rated only Interstellar=5)
    rec_u4 = generate_recommendations(4, user_ids, movies, ratings, prefs, top_n=5)
    assert rec_u4.status == "single_rating"
    assert rec_u4.user_rating_count == 1
    assert all(r.movie_id != 1 for r in rec_u4.recommendations)
    assert rec_u4.recommendations[0].movie_id in {2, 3, 7}  # Sci-Fi neighbors lead

    # 4. User who rated EVERY movie (User 6)
    rec_u6 = generate_recommendations(6, user_ids, movies, ratings, prefs, top_n=5)
    assert rec_u6.status == "all_movies_rated"
    assert rec_u6.recommendations == []

    # 5. Empty catalog edge case
    rec_empty = generate_recommendations(1, user_ids, [], [], prefs, top_n=5)
    assert rec_empty.status == "no_candidates"
    assert rec_empty.recommendations == []

    # 6. Empty recommendation limit (top_n=0)
    rec_zero = generate_recommendations(1, user_ids, movies, ratings, prefs, top_n=0)
    assert rec_zero.status == "no_candidates"
    assert rec_zero.recommendations == []


# ---------------------------------------------------------------------------
# REAL SQLITE DATABASE INTEGRATION TEST
# ---------------------------------------------------------------------------
def test_math_engine_end_to_end_against_sqlite(tmp_path: Path):
    db_file = tmp_path / "math_integration.db"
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
        all_movies = list(db.query(Movie).order_by(Movie.id).all())
        assert len(all_movies) == 18

        u1 = User(name="Alice", email="alice@test.edu", handle="@alice", password_hash=hash_password("pass1234"))
        u2 = User(name="Bob", email="bob@test.edu", handle="@bob", password_hash=hash_password("pass1234"))
        u3 = User(name="Cara", email="cara@test.edu", handle="@cara", password_hash=hash_password("pass1234"))
        db.add_all([u1, u2, u3])
        db.flush()

        db.add_all([
            UserPreference(user_id=u1.id, selected_genres=["Sci-Fi", "Thriller"], genre_weights={"Sci-Fi": 10, "Thriller": 8}),
            UserPreference(user_id=u2.id, selected_genres=["Sci-Fi", "Action"], genre_weights={"Sci-Fi": 9, "Action": 8}),
            UserPreference(user_id=u3.id, selected_genres=["Romance", "Drama"], genre_weights={"Romance": 10, "Drama": 9}),
        ])

        db.add_all([
            Rating(user_id=u1.id, movie_id=all_movies[0].id, score=5, note="Brilliant"),
            Rating(user_id=u1.id, movie_id=all_movies[2].id, score=5, note="Mind-bending"),
            Rating(user_id=u1.id, movie_id=all_movies[13].id, score=2, note="Too slow for me"),
            Rating(user_id=u2.id, movie_id=all_movies[0].id, score=5, note="Loved it"),
            Rating(user_id=u2.id, movie_id=all_movies[1].id, score=5, note="Visual masterpiece"),
            Rating(user_id=u2.id, movie_id=all_movies[2].id, score=4, note="Great"),
            Rating(user_id=u2.id, movie_id=all_movies[13].id, score=2, note="Not my genre"),
        ])
        db.commit()

        # Verify direct DB rating matrix builder
        r_db = build_rating_matrix_from_db(db)
        assert r_db.shape == (3, 18)
        assert r_db.observed_count == 7

        # Verify recommendations from live SQLite records
        rec_u1 = get_recommendations_for_user(db, u1.id, top_n=5)
        assert rec_u1.status == "ok"
        assert len(rec_u1.recommendations) == 5

        # Cold-start Cara (0 ratings in SQLite)
        rec_u3 = get_recommendations_for_user(db, u3.id, top_n=5)
        assert rec_u3.status == "cold_start"
        assert len(rec_u3.recommendations) == 5

        # Verify full diagnostics run cleanly on SQLite
        diag = run_full_math_diagnostics(db, target_user_id=u1.id, latent_factors=3)
        assert diag["rating_matrix"].observed_count == 7
        assert diag["similar_users"][0].user_id == u2.id
        assert diag["similar_users"][0].similarity > 0.7
        assert diag["matrix_factorization"].rmse >= 0.0
        assert diag["eigen_analysis"].max_eigen_residual < 1e-10
        assert diag["svd"].effective_rank == 3

    engine.dispose()


def test_preference_vector_updates_from_ratings_and_watchlist():
    from app.math_engine import update_preference_vector_from_interactions

    basis = ["Sci-Fi", "Thriller", "Romance", "Animation"]
    G = build_movie_genre_matrix(
        [
            ["Sci-Fi", "Thriller"],  # movie 0
            ["Romance"],             # movie 1
            ["Animation"],           # movie 2
        ],
        genre_basis=basis,
        normalize_rows=True,
    )

    # User with NO explicit sliders, only 5-star Sci-Fi/Thriller and 1-star Romance
    u_from_ratings = update_preference_vector_from_interactions(
        explicit_pref_vector=np.zeros(4),
        movie_genre_matrix=G,
        rated_movie_indices=[0, 1],
        rated_scores=[5.0, 1.0],
    )
    assert np.isclose(np.linalg.norm(u_from_ratings), 1.0, atol=1e-9)
    assert u_from_ratings[0] > 0.5  # Sci-Fi pulled positively
    assert u_from_ratings[1] > 0.5  # Thriller pulled positively
    assert u_from_ratings[2] == 0.0  # Romance suppressed by 1-star rating

    # User with NO sliders & NO ratings, only Animation in watchlist
    u_from_wl = update_preference_vector_from_interactions(
        explicit_pref_vector=np.zeros(4),
        movie_genre_matrix=G,
        rated_movie_indices=[],
        rated_scores=[],
        watchlist_movie_indices=[2],
    )
    assert np.isclose(u_from_wl[3], 1.0, atol=1e-9)


def test_recommender_watchlist_interaction_and_optional_exclusion():
    movies = [
        MovieInput(1, "Sci-Fi One", ["Sci-Fi", "Action"], 8.5),
        MovieInput(2, "Sci-Fi Two", ["Sci-Fi", "Thriller"], 8.4),
        MovieInput(3, "Romance One", ["Romance", "Drama"], 8.6),
    ]
    # User 1 has 0 ratings and 0 explicit sliders, ONLY Sci-Fi One in watchlist
    prefs = [UserPreferenceInput(user_id=1, watchlist_movie_ids=[1])]

    res = generate_recommendations(
        target_user_id=1,
        user_ids=[1],
        movies=movies,
        ratings=[],
        user_preferences=prefs,
        top_n=3,
        exclude_watchlist=True,
    )
    assert res.status == "cold_start"
    rec_ids = [r.movie_id for r in res.recommendations]
    assert 1 not in rec_ids  # Watchlist movie excluded when exclude_watchlist=True
    assert rec_ids[0] == 2  # Sci-Fi Two ranked above higher-rated Romance One due to watchlist vector!
