"""Unit and integration tests for TMDB API & YouTube Trailer integration."""

from pathlib import Path
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.db.database import Base, get_db
from app.db.seed import seed_cohort_data, seed_movies
from app.main import create_app
from app.services.tmdb_service import (
    TMDBService,
    build_tmdb_image_url,
    select_best_youtube_trailer,
    tmdb_service,
)


@pytest.fixture()
def tmdb_test_client(tmp_path: Path):
    db_file = tmp_path / "tmdb_test.db"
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
    tmdb_service.clear_memory_cache()

    with TestClient(app) as client:
        yield client, SessionLocal

    tmdb_service.clear_memory_cache()
    engine.dispose()


def test_select_best_youtube_trailer_prioritizes_official_youtube():
    videos = [
        {"site": "Vimeo", "type": "Trailer", "official": True, "key": "vimeo123", "size": 1080},
        {"site": "YouTube", "type": "Teaser", "official": True, "key": "teaser123", "size": 1080},
        {"site": "YouTube", "type": "Trailer", "official": False, "key": "fanTrailer", "size": 1080},
        {
            "site": "YouTube",
            "type": "Trailer",
            "official": True,
            "key": "zSWdZVtXT7E",
            "name": "Interstellar — Official Trailer",
            "size": 1080,
            "published_at": "2014-05-16T18:00:00Z",
        },
    ]
    selected = select_best_youtube_trailer(videos)
    assert selected is not None
    assert selected.youtube_key == "zSWdZVtXT7E"
    assert selected.official is True
    assert selected.embed_url == "https://www.youtube.com/embed/zSWdZVtXT7E"

    # When no YouTube trailer exists -> returns None (never fabricates fake IDs)
    assert select_best_youtube_trailer([{"site": "YouTube", "type": "Clip", "key": "clip99"}]) is None
    assert select_best_youtube_trailer([]) is None


def test_tmdb_enrichment_caching_trailer_and_secret_isolation(tmdb_test_client, monkeypatch):
    client, _ = tmdb_test_client
    secret_key = "SUPER_SECRET_TMDB_KEY_DO_NOT_LEAK"
    monkeypatch.setattr(settings, "tmdb_api_key", secret_key)
    monkeypatch.setattr(settings, "tmdb_read_access_token", "")

    mock_bundle = {
        "id": 157336,
        "title": "Interstellar",
        "overview": "TMDB overview for Interstellar.",
        "tagline": "Mankind was born on Earth.",
        "release_date": "2014-11-05",
        "runtime": 169,
        "vote_average": 8.43,
        "poster_path": "/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg",
        "backdrop_path": "/xJHokMbljvjADYdit5fK5VQsXEG.jpg",
        "genres": [{"id": 878, "name": "Science Fiction"}, {"id": 18, "name": "Drama"}],
        "credits": {
            "cast": [{"name": "Matthew McConaughey"}, {"name": "Anne Hathaway"}],
            "crew": [{"job": "Director", "name": "Christopher Nolan"}],
        },
        "videos": {
            "results": [
                {
                    "site": "YouTube",
                    "type": "Trailer",
                    "official": True,
                    "key": "zSWdZVtXT7E",
                    "name": "Official Trailer",
                    "size": 1080,
                }
            ]
        },
    }

    call_counter = {"count": 0}

    def fake_fetch_bundle(tmdb_id: int):
        call_counter["count"] += 1
        return mock_bundle

    with patch.object(tmdb_service, "fetch_movie_bundle", side_effect=fake_fetch_bundle):
        # First call enriches & caches in SQLite
        detail1 = client.get("/api/v1/movies/interstellar")
        assert detail1.status_code == 200
        m1 = detail1.json()["movie"]
        assert m1["poster_url"] == build_tmdb_image_url("/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg", "w500")
        assert m1["backdrop_url"] == build_tmdb_image_url("/xJHokMbljvjADYdit5fK5VQsXEG.jpg", "w1280")
        assert m1["release_date"] == "2014-11-05"
        assert m1["trailer_youtube_key"] == "zSWdZVtXT7E"
        assert "Sci-Fi" in m1["genres"]
        assert call_counter["count"] == 1

        # Second call uses SQLite cache — zero duplicate TMDB API requests!
        detail2 = client.get("/api/v1/movies/interstellar")
        assert detail2.status_code == 200
        assert call_counter["count"] == 1

        # Trailer endpoint returns cached official YouTube trailer
        trailer_res = client.get("/api/v1/tmdb/movies/interstellar/trailer")
        assert trailer_res.status_code == 200
        tbody = trailer_res.json()
        assert tbody["available"] is True
        assert tbody["youtube_key"] == "zSWdZVtXT7E"
        assert tbody["official"] is True
        assert call_counter["count"] == 1

    # Status endpoint reports configured without leaking secret key
    status_res = client.get("/api/v1/tmdb/status")
    assert status_res.status_code == 200
    assert status_res.json()["configured"] is True
    assert status_res.json()["cached_movies"] >= 1
    assert secret_key not in status_res.text
    assert secret_key not in detail1.text


def test_unavailable_trailer_and_search_by_year_and_linalg_preserved(tmdb_test_client, monkeypatch):
    client, _ = tmdb_test_client
    monkeypatch.setattr(settings, "tmdb_api_key", "")
    monkeypatch.setattr(settings, "tmdb_read_access_token", "")

    # Unavailable trailer returns exact required fallback message and null key
    res = client.get("/api/v1/tmdb/movies/interstellar/trailer")
    assert res.status_code == 200
    body = res.json()
    assert body["available"] is False
    assert body["youtube_key"] is None
    assert body["message"] == "Trailer currently unavailable."

    # Search by exact release year & genre & title
    by_year = client.get("/api/v1/movies", params={"year": 2014}).json()
    assert by_year["total"] == 3  # Interstellar, Ex Machina, Whiplash
    assert all(m["year"] == 2014 for m in by_year["items"])

    by_search_year = client.get("/api/v1/movies", params={"search": "2023"}).json()
    assert by_search_year["total"] >= 3

    by_year_and_genre = client.get("/api/v1/movies", params={"year": 2014, "genre": "Sci-Fi"}).json()
    assert by_year_and_genre["total"] == 2

    # Recommendations STILL execute the Linear Algebra engine (with full score breakdown)
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "maya.lin@cinematch.edu", "password": "cinematch2026"},
    )
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    recs = client.get("/api/v1/recommendations?top_n=5", headers=headers)
    assert recs.status_code == 200
    first = recs.json()["recommendations"][0]
    assert first["predicted_score"] > 0
    assert "svd_score" in first
    assert "matrix_factorization_score" in first
    assert "user_cf_score" in first
    assert first["movie"]["tmdb_id"] is not None


def test_tmdb_rate_limit_retry_and_network_failure_graceful(monkeypatch):
    service = TMDBService()
    monkeypatch.setattr(settings, "tmdb_api_key", "test-key")
    monkeypatch.setattr(settings, "tmdb_read_access_token", "")

    # Simulate 429 followed by 200 OK
    attempts = {"n": 0}

    def fake_get(self, url, headers=None, params=None):
        attempts["n"] += 1
        req = httpx.Request("GET", url)
        if attempts["n"] == 1:
            return httpx.Response(429, headers={"Retry-After": "0.01"}, request=req)
        return httpx.Response(200, json={"results": [{"id": 157336, "title": "Interstellar"}]}, request=req)

    with patch.object(httpx.Client, "get", fake_get):
        results = service.search_movies("Interstellar", year=2014)
        assert len(results) == 1
        assert results[0]["id"] == 157336
        assert attempts["n"] == 2


def test_tmdb_image_proxy_validation_and_caching(tmdb_test_client, monkeypatch):
    from app.api.routes import tmdb as tmdb_routes

    client, _ = tmdb_test_client
    tmdb_routes._IMAGE_CACHE.clear()

    # Reject disallowed size & unsafe filename (SSRF protection)
    assert client.get("/api/v1/tmdb/image/original/poster.jpg").status_code == 400
    assert client.get("/api/v1/tmdb/image/w342/bad..file.jpg").status_code == 400

    fake_jpeg = b"\xff\xd8\xff\xe0FAKEJPEGDATA"
    calls = {"count": 0}

    def fake_fetch(url: str) -> tuple[bytes, str]:
        calls["count"] += 1
        assert url.endswith("/w342/sample_poster_123.jpg")
        return fake_jpeg, "image/jpeg"

    monkeypatch.setattr(tmdb_routes, "_fetch_tmdb_image_bytes", fake_fetch)

    r1 = client.get("/api/v1/tmdb/image/w342/sample_poster_123.jpg")
    assert r1.status_code == 200
    assert r1.content == fake_jpeg
    assert r1.headers["x-cinematch-image-cache"] == "MISS"
    assert "max-age=604800" in r1.headers["cache-control"]

    # Second request hits in-memory cache without another upstream fetch
    r2 = client.get("/api/v1/tmdb/image/w342/sample_poster_123.jpg")
    assert r2.status_code == 200
    assert r2.content == fake_jpeg
    assert r2.headers["x-cinematch-image-cache"] == "HIT"
    assert calls["count"] == 1


def test_tmdb_catalog_import_and_lazy_detail_enrichment(tmdb_test_client, monkeypatch):
    from app.services.tmdb_service import tmdb_service

    client, _ = tmdb_test_client
    monkeypatch.setattr(settings, "tmdb_api_key", "test-key")
    monkeypatch.setattr(settings, "tmdb_read_access_token", "")

    sample_list = [
        {
            "id": 990001,
            "title": "Arrival of Stars",
            "overview": "A deep-space odyssey through gravitational anomalies.",
            "poster_path": "/stars_poster.jpg",
            "backdrop_path": "/stars_bg.jpg",
            "release_date": "2022-11-04",
            "genre_ids": [878, 53],
            "vote_average": 8.4,
            "original_language": "en",
        },
        {
            "id": 990002,
            "title": "Interstellar",  # Duplicate of existing seeded movie -> must skip
            "overview": "Duplicate check.",
            "poster_path": "/dup.jpg",
            "backdrop_path": "/dup_bg.jpg",
            "release_date": "2014-11-05",
            "genre_ids": [878, 18],
            "vote_average": 8.7,
            "original_language": "en",
        },
    ]

    monkeypatch.setattr(tmdb_service, "fetch_tmdb_list", lambda endpoint, params=None: sample_list)

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "maya.lin@cinematch.edu", "password": "cinematch2026"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    imp = client.post("/api/v1/tmdb/import-catalog?target_count=25", headers=headers)
    assert imp.status_code == 200
    body = imp.json()
    assert body["configured"] is True
    assert body["imported_count"] == 1
    assert body["total_movies"] == 19

    # Verify canonical genre normalization ("Science Fiction" -> "Sci-Fi") and lazy detail hydration
    fake_bundle = {
        "id": 990001,
        "title": "Arrival of Stars",
        "overview": "Full enriched overview.",
        "tagline": "Beyond the event horizon.",
        "release_date": "2022-11-04",
        "runtime": 142,
        "vote_average": 8.4,
        "poster_path": "/stars_poster.jpg",
        "backdrop_path": "/stars_bg.jpg",
        "genres": [{"id": 878, "name": "Science Fiction"}, {"id": 53, "name": "Thriller"}],
        "credits": {
            "cast": [{"name": "Rebecca Ferguson"}, {"name": "Oscar Isaac"}],
            "crew": [{"job": "Director", "name": "Denis Villeneuve"}],
        },
        "videos": {
            "results": [
                {"site": "YouTube", "type": "Trailer", "official": True, "key": "xyz987654", "name": "Official Trailer"}
            ]
        },
    }
    monkeypatch.setattr(tmdb_service, "fetch_movie_bundle", lambda tid: fake_bundle)

    det = client.get("/api/v1/movies/arrival-of-stars")
    assert det.status_code == 200
    movie = det.json()["movie"]
    assert movie["genre"] == "Sci-Fi"
    assert movie["director"] == "Denis Villeneuve"
    assert movie["runtime"] == "142 min"
    assert "Rebecca Ferguson" in movie["cast"]
    assert movie["trailer_youtube_key"] == "xyz987654"


def test_tmdb_single_movie_import_and_search_flags(tmdb_test_client, monkeypatch):
    from app.services.tmdb_service import tmdb_service

    client, _ = tmdb_test_client
    monkeypatch.setattr(settings, "tmdb_api_key", "test-key")
    monkeypatch.setattr(settings, "tmdb_read_access_token", "")

    fake_bundle = {
        "id": 777123,
        "title": "Tenet",
        "overview": "Armed with only one word, Tenet, a protagonist fights for survival.",
        "tagline": "Time runs out.",
        "release_date": "2020-08-22",
        "runtime": 150,
        "vote_average": 7.2,
        "poster_path": "/tenet.jpg",
        "backdrop_path": "/tenet_bg.jpg",
        "original_language": "en",
        "genres": [{"id": 28, "name": "Action"}, {"id": 878, "name": "Science Fiction"}],
        "credits": {
            "cast": [{"name": "John David Washington"}, {"name": "Robert Pattinson"}],
            "crew": [{"job": "Director", "name": "Christopher Nolan"}],
        },
        "videos": {
            "results": [
                {"site": "YouTube", "type": "Trailer", "official": True, "key": "L3pk_TBkihU", "name": "Official Trailer"}
            ]
        },
    }
    monkeypatch.setattr(tmdb_service, "fetch_movie_bundle", lambda tid: fake_bundle)
    monkeypatch.setattr(
        tmdb_service,
        "search_movies_paginated",
        lambda query, year=None, page=1: {
            "page": page,
            "total_pages": 3,
            "total_results": 45,
            "results": [
                {
                    "id": 777123,
                    "title": "Tenet",
                    "overview": fake_bundle["overview"],
                    "release_date": "2020-08-22",
                    "vote_average": 7.2,
                    "genre_ids": [28, 878],
                    "poster_path": "/tenet.jpg",
                    "backdrop_path": "/tenet_bg.jpg",
                }
            ],
        },
    )

    # Before import: search marks already_in_catalog=False and includes pagination metadata
    s1 = client.get("/api/v1/tmdb/search?query=Tenet&page=1")
    assert s1.status_code == 200
    assert s1.json()["has_more"] is True
    assert s1.json()["total_pages"] == 3
    assert s1.json()["results"][0]["already_in_catalog"] is False

    # Import requires authentication
    assert client.post("/api/v1/tmdb/import/777123").status_code == 401

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "maya.lin@cinematch.edu", "password": "cinematch2026"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    imp1 = client.post("/api/v1/tmdb/import/777123", headers=headers)
    assert imp1.status_code == 200
    assert imp1.json()["created"] is True
    assert imp1.json()["movie"]["title"] == "Tenet"
    assert imp1.json()["movie"]["trailer_youtube_key"] == "L3pk_TBkihU"

    # Repeat import is idempotent (created=False)
    imp2 = client.post("/api/v1/tmdb/import/777123", headers=headers)
    assert imp2.status_code == 200
    assert imp2.json()["created"] is False

    # After import: search marks already_in_catalog=True with local_slug
    s2 = client.get("/api/v1/tmdb/search?query=Tenet")
    assert s2.status_code == 200
    assert s2.json()["results"][0]["already_in_catalog"] is True
    assert s2.json()["results"][0]["local_slug"] == "tenet"


def test_tmdb_12_catalogue_sections_dedup_cache_and_tmdb_detail_route(tmdb_test_client, monkeypatch):
    from app.services.tmdb_service import CATALOGUE_SECTIONS, tmdb_service

    client, _ = tmdb_test_client
    tmdb_service.clear_memory_cache()
    monkeypatch.setattr(settings, "tmdb_api_key", "test-key")
    monkeypatch.setattr(settings, "tmdb_read_access_token", "")

    # Verify all 12 required catalogue sections exist
    expected_keys = {
        "trending", "popular", "top_rated", "now_playing", "upcoming",
        "action", "comedy", "thriller", "sci_fi", "romance", "animation", "horror",
    }
    assert expected_keys == set(CATALOGUE_SECTIONS.keys())

    # Reject unknown section with 400
    assert client.get("/api/v1/tmdb/catalogue/unknown_section").status_code == 400

    api_calls = {"count": 0}

    def fake_request_json(endpoint, params=None, max_retries=2):
        api_calls["count"] += 1
        return {
            "page": int((params or {}).get("page", 1)),
            "total_pages": 10,
            "total_results": 200,
            "results": [
                {
                    "id": 888001,
                    "title": "Cosmic Horizon",
                    "overview": "",  # Missing overview -> graceful fallback
                    "release_date": "2025-07-18",
                    "vote_average": 8.1,
                    "genre_ids": [878, 12],
                    "poster_path": None,  # Missing poster -> graceful null
                },
                {
                    "id": 888001,  # Duplicate tmdb_id -> must be deduplicated
                    "title": "Cosmic Horizon Duplicate",
                    "overview": "Duplicate",
                    "release_date": "2025-07-18",
                    "vote_average": 8.1,
                    "genre_ids": [878],
                    "poster_path": "/dup.jpg",
                },
            ],
        }

    monkeypatch.setattr(tmdb_service, "_request_json", fake_request_json)

    # First page fetch hits upstream once, deduplicates, and fills fallback description
    r1 = client.get("/api/v1/tmdb/catalogue/sci_fi?page=1")
    assert r1.status_code == 200
    body = r1.json()
    assert body["section"] == "sci_fi"
    assert body["title"] == "Science Fiction Movies"
    assert body["has_more"] is True
    assert len(body["results"]) == 1
    assert body["results"][0]["overview"] == "Description currently unavailable."
    assert body["results"][0]["poster_url"] is None
    assert body["results"][0]["genre"] == "Sci-Fi"
    assert api_calls["count"] == 1

    # Second identical fetch serves from server-side cache (still 1 upstream call)
    r2 = client.get("/api/v1/tmdb/catalogue/sci_fi?page=1")
    assert r2.status_code == 200
    assert api_calls["count"] == 1

    # All-sections overview returns all 12 sections
    all_sec = client.get("/api/v1/tmdb/catalogue/sections?items_per_section=6")
    assert all_sec.status_code == 200
    assert len(all_sec.json()["sections"]) == 12

    # Seamless click-through via /api/v1/movies/tmdb-{tmdb_id}
    monkeypatch.setattr(
        tmdb_service,
        "fetch_movie_bundle",
        lambda tid: {
            "id": tid,
            "title": "Cosmic Horizon",
            "overview": "Deep space exploration.",
            "tagline": "Beyond light.",
            "release_date": "2025-07-18",
            "runtime": 134,
            "vote_average": 8.1,
            "poster_path": "/cosmic.jpg",
            "backdrop_path": "/cosmic_bg.jpg",
            "original_language": "en",
            "genres": [{"id": 878, "name": "Science Fiction"}],
            "credits": {
                "cast": [{"name": "Emma Stone"}],
                "crew": [{"job": "Director", "name": "Alex Garland"}],
            },
            "videos": {"results": []},
        },
    )
    detail = client.get("/api/v1/movies/tmdb-888001")
    assert detail.status_code == 200
    assert detail.json()["movie"]["title"] == "Cosmic Horizon"
    assert detail.json()["movie"]["director"] == "Alex Garland"
    assert detail.json()["videos"] == []


def test_tmdb_multi_video_ranking_and_paginated_movie_trailer_flow(tmdb_test_client, monkeypatch):
    from app.services.tmdb_service import (
        select_best_youtube_trailer,
        select_youtube_videos,
        tmdb_service,
    )

    client, _ = tmdb_test_client
    tmdb_service.clear_memory_cache()
    monkeypatch.setattr(settings, "tmdb_api_key", "test-key")
    monkeypatch.setattr(settings, "tmdb_read_access_token", "")

    # 1. Verify strict YouTube key validation & ranking (Official Trailer > Unofficial Trailer > Official Teaser > Featurette)
    raw_videos = [
        {"site": "YouTube", "type": "Featurette", "official": True, "key": "featKey1234", "name": "Behind the Lens", "size": 1080},
        {"site": "YouTube", "type": "Teaser", "official": True, "key": "teasKey1234", "name": "Official Teaser", "size": 1080},
        {"site": "YouTube", "type": "Trailer", "official": False, "key": "fanTrl12345", "name": "Fan Cut Trailer", "size": 1080},
        {"site": "YouTube", "type": "Trailer", "official": True, "key": "offTrl12345", "name": "Official Trailer", "size": 1080},
        {"site": "YouTube", "type": "Trailer", "official": True, "key": "bad/key!<>", "name": "Invalid Key", "size": 1080},
        {"site": "Vimeo", "type": "Trailer", "official": True, "key": "vimeo123456", "name": "Vimeo Trailer", "size": 1080},
    ]
    ranked = select_youtube_videos(raw_videos)
    assert [v.youtube_key for v in ranked] == [
        "offTrl12345",
        "fanTrl12345",
        "teasKey1234",
        "featKey1234",
    ]
    # Teaser fallback works when no full Trailer is available
    teaser_only = select_best_youtube_trailer(
        [{"site": "YouTube", "type": "Teaser", "official": True, "key": "teasKey1234", "name": "Official Teaser"}],
        allow_teaser_fallback=True,
    )
    assert teaser_only is not None
    assert teaser_only.youtube_key == "teasKey1234"
    assert teaser_only.video_type == "Teaser"

    # 2. Paginated/searched TMDB movie accessed directly via /movies/tmdb-{id} AND /tmdb/movies/tmdb-{id}/trailer
    monkeypatch.setattr(
        tmdb_service,
        "fetch_movie_bundle",
        lambda tid: {
            "id": tid,
            "title": "Dune: Part Two",
            "overview": "Paul Atreides unites with Chani and the Fremen.",
            "tagline": "Long live the fighters.",
            "release_date": "2024-02-27",
            "runtime": 166,
            "vote_average": 8.3,
            "poster_path": "/dune2.jpg",
            "backdrop_path": "/dune2_bg.jpg",
            "original_language": "en",
            "genres": [{"id": 878, "name": "Science Fiction"}, {"id": 12, "name": "Adventure"}],
            "credits": {
                "cast": [{"name": "Timothee Chalamet"}, {"name": "Zendaya"}],
                "crew": [{"job": "Director", "name": "Denis Villeneuve"}],
            },
            "videos": {"results": raw_videos},
        },
    )

    # Direct trailer request using tmdb-{id} (as triggered from Discover pagination/search cards)
    tr_res = client.get("/api/v1/tmdb/movies/tmdb-693134/trailer")
    assert tr_res.status_code == 200
    tr_body = tr_res.json()
    assert tr_body["available"] is True
    assert tr_body["youtube_key"] == "offTrl12345"
    assert tr_body["official"] is True
    assert tr_body["video_type"] == "Trailer"
    assert len(tr_body["videos"]) == 4

    # Full details request returns all metadata + ranked videos array
    det_res = client.get("/api/v1/movies/tmdb-693134")
    assert det_res.status_code == 200
    det_body = det_res.json()
    assert det_body["movie"]["title"] == "Dune: Part Two"
    assert det_body["movie"]["director"] == "Denis Villeneuve"
    assert det_body["movie"]["runtime"] == "166 min"
    assert det_body["movie"]["release_date"] == "2024-02-27"
    assert det_body["movie"]["cast"] == ["Timothee Chalamet", "Zendaya"]
    assert len(det_body["videos"]) == 4
    assert det_body["videos"][0]["youtube_key"] == "offTrl12345"

    # 3. Movie with no director & no videos returns graceful fallbacks (never invents IDs)
    monkeypatch.setattr(
        tmdb_service,
        "fetch_movie_bundle",
        lambda tid: {
            "id": tid,
            "title": "Untitled Indie Short",
            "overview": "An archival film with no trailer.",
            "tagline": "",
            "release_date": "2026-01-15",
            "runtime": 0,
            "vote_average": 0.0,
            "poster_path": None,
            "backdrop_path": None,
            "original_language": "en",
            "genres": [{"id": 18, "name": "Drama"}],
            "credits": {"cast": [], "crew": []},
            "videos": {"results": []},
        },
    )
    monkeypatch.setattr(tmdb_service, "fetch_movie_videos", lambda tid: [])

    no_tr = client.get("/api/v1/tmdb/movies/tmdb-999404/trailer")
    assert no_tr.status_code == 200
    assert no_tr.json()["available"] is False
    assert no_tr.json()["youtube_key"] is None
    assert no_tr.json()["message"] == "Trailer currently unavailable."
    assert no_tr.json()["videos"] == []

    no_det = client.get("/api/v1/movies/tmdb-999404")
    assert no_det.status_code == 200
    assert no_det.json()["movie"]["director"] == "Not listed"
    assert no_det.json()["movie"]["runtime"] == "Runtime unavailable"
    assert no_det.json()["videos"] == []
