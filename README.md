# CineMatch — Personalized Movie Recommendation System

**CineMatch** is a full-stack BTech Linear Algebra and Web Engineering project that recommends movies by combining six real mathematical algorithms implemented in Python (**NumPy**, **Pandas**, and **Scikit-learn**) with a modern dark-cinematic **React + FastAPI + SQLite** streaming web application and backend-proxied **TMDB v3** metadata & embedded **YouTube** official trailers.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Problem Statement](#2-problem-statement)
3. [Project Objectives](#3-project-objectives)
4. [Key Features](#4-key-features)
5. [Technology Stack](#5-technology-stack)
6. [Linear Algebra Concepts Implemented](#6-linear-algebra-concepts-implemented)
7. [System Architecture](#7-system-architecture)
8. [Project Folder Structure](#8-project-folder-structure)
9. [Installation Instructions](#9-installation-instructions)
10. [Backend Execution Instructions](#10-backend-execution-instructions)
11. [Frontend Execution Instructions](#11-frontend-execution-instructions)
12. [Environment Variable Setup](#12-environment-variable-setup)
13. [API Integrations & TMDB Attribution](#13-api-integrations--tmdb-attribution)
14. [Application Screenshots](#14-application-screenshots)
15. [Documentation Deliverables](#15-documentation-deliverables)
16. [Group Members & Contributions](#16-group-members--contributions)
17. [Future Scope](#17-future-scope)

---

## 1. Project Overview

Modern streaming platforms host thousands of titles across dozens of genres, eras, and storytelling styles. CineMatch bridges academic **Linear Algebra** with full-stack software engineering by turning user genre tastes and explicit star ratings (`1–5`) into numerical vectors and sparse matrices, computing similarities, latent factors, eigenvalues, and singular value decompositions live on the backend, and surfacing both **explainable movie recommendations** and an interactive **Mathematical Analysis Dashboard** (`/math-analysis`).

Every mathematical output—from the `5×18` SQLite rating matrix heatmap and `5×5` user similarity matrix to the SGD convergence curve (`RMSE = 0.0825`), leading eigenvalue (`λ₁ = 5.2688`, residual `2.73 × 10⁻¹⁵`), and rank-4 truncated SVD (`94.7%` retained Frobenius energy)—is calculated dynamically from the SQLite database with zero hardcoded or dummy mathematical results.

---

## 2. Problem Statement

Traditional movie discovery tools suffer from four core limitations:

1. **Static, Non-Personalized Lists:** Generic "Top Rated" or "Trending" lists recommend the exact same titles to every viewer regardless of individual taste.
2. **Sparse Rating Matrices:** Most viewers rate only a small subset of movies, leaving missing entries (`∅ / NaN`) that distort naive similarity metrics if wrongly replaced with zeros.
3. **Cold-Start Failures:** Pure rating-based collaborative filtering struggles when a brand-new user has zero ratings or only a single rating.
4. **Black-Box Opacity:** Commercial recommenders hide the mathematical reasoning behind suggestions, giving users and students no visibility into vectors, cosine angles, latent factors, eigenvalues, or SVD projections.

---

## 3. Project Objectives

- Build a decoupled full-stack movie discovery platform using **React**, **FastAPI**, and **SQLite** with real bcrypt/JWT authentication and relational persistence.
- Implement all **six Linear Algebra recommendation modules** cleanly in modular, unit-tested Python using NumPy, Pandas, and Scikit-learn.
- Combine User-Based Collaborative Filtering, Movie Similarity, Preference Vectors, Regularized Matrix Factorization, and Truncated SVD inside an **edge-case-safe adaptive hybrid engine** (handling 0-rating, 1-rating, unrated-movie, and all-rated scenarios).
- Provide transparent **"Why Recommended"** explanations with an expandable 5-model score breakdown and a live **Mathematical Analysis Dashboard**.
- Enrich movie records securely with live **TMDB v3** posters, widescreen backdrops, cast, directors, release dates, and embedded **YouTube** official trailers via a backend-only cached proxy.

---

## 4. Key Features

- **Real Authentication & User Profiles:** Registration, login, bcrypt password hashing (12 salt rounds), HS256 JWT bearer authentication, protected React routes, and editable profile settings.
- **Personalized Movie Dashboard (`/dashboard`):** Dynamic greeting, live search bar, featured TMDB spotlight carousel, *Recommended for You* with expandable 5-model mathematical score breakdown, *Trending*, *Popular Genres*, *Similar Movies*, and *Recently Rated*.
- **Movie Discovery & Multi-Filter Search (`/discover`):** Server-side filtering by movie title, genre, exact release year, decade, minimum rating, and sort order.
- **Rich Movie Details & Embedded Trailers (`/movies/:slug`):** High-resolution TMDB backdrop and poster, overview, release date, runtime, cast, director, interactive `1–5` star rating widget, Watchlist toggle, and a responsive **Watch Trailer** modal embedding official YouTube trailers directly on-site (unmounting the iframe immediately on close to stop playback).
- **Preference Vector Studio (`/preferences`):** Interactive `0–10` genre weight sliders across the 10-genre basis, live vector preview `u ∈ ℝ¹⁰`, release eras, moods, and languages persisted to SQLite.
- **My Watchlist (`/watchlist`) & My Ratings (`/ratings`):** Full CRUD persistence with instant reactive recalculation of recommendations and math visualizations.
- **Interactive Mathematical Analysis Dashboard (`/math-analysis`):** Live rating matrix heatmap, `m×m` user similarity matrix & bar chart, MF SGD RMSE convergence curve, eigenvalue scree plot & data-driven eigenvector interpretations, and NumPy SVD singular value spectrum + 2D latent scatter projection with interactive controls (`k`, `λ`, normalization mode, covariance basis).
- **Credits & TMDB Attribution (`/credits`):** Approved TMDB branding, attribution notice, and live cache diagnostics.

---

## 5. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, Recharts 3, Lucide React |
| **Backend** | Python 3.13, FastAPI, Uvicorn, Pydantic v2 & `pydantic-settings`, HTTPX |
| **Security & Auth** | `bcrypt` password hashing, `PyJWT` (HS256 signed JWT tokens), CORS middleware |
| **Database** | SQLite with SQLAlchemy 2.0 ORM (`PRAGMA foreign_keys=ON`, 5 normalized tables) |
| **Linear Algebra & ML** | NumPy, Pandas, Scikit-learn (cross-verification & metrics) |
| **External APIs** | The Movie Database (TMDB) v3 API (backend-only cached proxy), YouTube IFrame Embed |
| **Testing** | Pytest (22 automated tests across API, Math Engine, QA Audit, and TMDB integration) |

---

## 6. Linear Algebra Concepts Implemented

All six mathematical algorithms live in separate Python modules under `backend/app/math_engine/` and are combined by `recommender.py`:

| # | Concept | Source Module | Mathematical Formulation | Verified Live Output (SQLite Cohort) |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **User Preference Vectors** | `preference_vectors.py` | $\mathbf{u} = [w_1, \dots, w_{10}] \in \mathbb{R}^{10}$, $\hat{\mathbf{u}} = \mathbf{u}/\|\mathbf{u}\|_2$ | Maya Lin: `u = [10, 9, 6, 7, 5, 8, 4, 4, 2, 7]`, `‖u‖₂ = 20.976` |
| **2** | **User-Item Rating Matrix** | `rating_matrix.py` | $R \in \mathbb{R}^{m \times n}$, missing $= \text{NaN}$, $R_c[u,i] = r_{ui} - b_u$ | `5 × 18` matrix, `40` observed ratings, `55.56%` sparse, `μ = 4.25` |
| **3** | **Cosine Similarity & CF** | `cosine_similarity.py` | $\cos(\theta) = \frac{\mathbf{u}\cdot\mathbf{v}}{\|\mathbf{u}\|_2\|\mathbf{v}\|_2} \in [-1, 1]$ | Matches Scikit-learn (`< 1e-10`); Maya–Liam `+0.6513`, Maya–Sora `-0.3689` |
| **4** | **Matrix Factorization** | `matrix_factorization.py` | $\hat{r}_{ui} = \mu + b_u + b_i + \mathbf{p}_u\cdot\mathbf{q}_i^T$ (L2-regularized SGD over $\Omega$) | `P (5×4)`, `Q (18×4)`, `λ = 0.05`, `120` epochs: RMSE `1.0445 → 0.0825` |
| **5** | **Eigenvalues & Eigenvectors** | `eigen_analysis.py` | $A = \frac{1}{m-1}R_c^T R_c = A^T$, $A\mathbf{v}_i = \lambda_i\mathbf{v}_i$ (`np.linalg.eigh`) | `λ₁ = 5.2688`, `tr(A) = 10.9375`, top-4 variance `94.7%`, residual `2.73e-15` |
| **6** | **Truncated SVD** | `svd_engine.py` | $R_c = U\Sigma V^T \approx U_k\Sigma_k V_k^T$ (`np.linalg.svd`) | `σ = [4.59, 3.44, 2.25, 1.87, 1.52]`, energy `94.7%`, RMSE `0.1547`, `σ₁²/4 = λ₁` |
| **★** | **Adaptive Hybrid Recommender** | `recommender.py` | Weighted blend: User CF (25%) + Movie Sim (20%) + Pref Vec (20%) + MF (20%) + SVD (15%) | Automatically adapts weights for `cold_start`, `single_rating`, unrated movies, and `all_movies_rated` |

---

## 7. System Architecture

```mermaid
flowchart LR
    UI["React 19 + Vite + Tailwind CSS\n12 Pages • Recharts Visualizations\n(frontend/)"]
    API["FastAPI REST API (/api/v1)\nPydantic Validation • bcrypt + JWT Auth\n(backend/app/api/)"]
    MATH["Linear Algebra Engine (Python)\nPreference Vectors • Rating Matrix • Cosine\nMatrix Factorization • Eigen • NumPy SVD\n(backend/app/math_engine/)"]
    DB[("SQLite + SQLAlchemy 2.0\nusers • movies • ratings\nuser_preferences • watchlist")]
    TMDB["TMDB v3 API + YouTube Embed\nBackend-only Key • Two-Tier SQLite Cache\n(backend/app/services/tmdb_service.py)"]

    UI <-->|"REST JSON + Bearer JWT"| API
    API --> MATH
    API <--> DB
    MATH <--> DB
    API <-->|"Cached Metadata & Trailers"| TMDB
```

---

## 8. Project Folder Structure

```text
CineMatch-Personalized-Movie-Recommendation-System/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py                        # JWT auth & DB session dependencies
│   │   │   ├── router.py                      # /api/v1 router aggregator
│   │   │   └── routes/
│   │   │       ├── auth.py                    # Register, login, /me
│   │   │       ├── health.py                  # GET /api/v1/health
│   │   │       ├── math_analysis.py           # Live math dashboard payload
│   │   │       ├── movies.py                  # Catalog, search, genre/year filters, similar
│   │   │       ├── preferences.py             # Genre weights & preference vectors
│   │   │       ├── ratings.py                 # 1–5 star ratings CRUD
│   │   │       ├── recommendations.py         # Hybrid personalized recommendations
│   │   │       ├── tmdb.py                    # Backend-only TMDB status, sync & trailers
│   │   │       ├── users.py                   # Profile read & update
│   │   │       └── watchlist.py               # Watchlist / Favourites CRUD
│   │   ├── core/
│   │   │   ├── config.py                      # Pydantic settings (.env loader)
│   │   │   └── security.py                    # bcrypt hashing & HS256 JWT helpers
│   │   ├── db/
│   │   │   ├── database.py                    # SQLAlchemy 2.0 engine & FK enforcement
│   │   │   └── seed.py                        # Idempotent initial catalog & cohort seeder
│   │   ├── math_engine/
│   │   │   ├── preference_vectors.py          # Module 1: User preference vectors
│   │   │   ├── rating_matrix.py               # Module 2: Sparse user-item rating matrix
│   │   │   ├── cosine_similarity.py           # Module 3: Cosine similarity & CF
│   │   │   ├── matrix_factorization.py        # Module 4: Regularized SGD MF
│   │   │   ├── eigen_analysis.py              # Module 5: Symmetric covariance eigenanalysis
│   │   │   ├── svd_engine.py                  # Module 6: Truncated NumPy SVD
│   │   │   └── recommender.py                 # Adaptive hybrid recommendation engine
│   │   ├── models/models.py                   # 5 relational SQLite ORM tables
│   │   ├── schemas/                           # Pydantic v2 request/response schemas
│   │   ├── services/
│   │   │   ├── recommendation_service.py      # DB-to-math orchestration
│   │   │   └── tmdb_service.py                # Secure TMDB v3 client & two-tier cache
│   │   └── main.py                            # FastAPI app, lifespan & CORS
│   ├── data/.gitkeep                          # SQLite DB auto-created here on startup
│   ├── tests/                                 # 4 pytest suites (22 tests)
│   ├── .env.example                           # Safe backend env template (no secrets)
│   └── requirements.txt                       # Python dependencies
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── math/                          # 6 interactive Recharts & matrix panels
│   │   │   ├── movies/                        # MovieCard, MoviePoster, RecommendationCard, TrailerModal
│   │   │   ├── ui/                            # Badge, Button, SectionHeader, StarRating, TmdbAttribution
│   │   │   ├── Layout.jsx                     # Responsive navbar, sidebar & TMDB footer
│   │   │   └── ProtectedRoute.jsx             # JWT route guard
│   │   ├── context/CineMatchContext.jsx       # Auth, ratings, watchlist & live mathRevision state
│   │   ├── pages/                             # 12 complete React pages
│   │   ├── services/apiClient.js              # Axios client + JWT interceptors
│   │   └── App.jsx                            # React Router 7 routes
│   ├── .env.example                           # Safe frontend env template
│   ├── package.json
│   └── vite.config.js
├── CineMatch_Documentation/
│   ├── CineMatch_Project_Presentation.pptx    # 22-slide 6-member academic deck
│   └── CineMatch_Project_Explanation.pdf      # 29-page report + speaking notes & viva Q&A
├── docs/screenshots/                          # Verified live UI screenshots
├── .gitignore
└── README.md
```

---

## 9. Installation Instructions

### Prerequisites
- **Python 3.11+** (verified on Python 3.13)
- **Node.js 20+** and **npm**
- **Git**
- *(Optional, for live posters & trailers)* A free [TMDB v3 API Key](https://developer.themoviedb.org/docs/getting-started)

### Clone the Repository

```bash
git clone https://github.com/shashidhary036-cell/CineMatch-Personalized-Movie-Recommendation-System.git
cd CineMatch-Personalized-Movie-Recommendation-System
```

---

## 10. Backend Execution Instructions

### Windows (PowerShell)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Optional: Add your TMDB_API_KEY inside backend/.env for live posters & trailers
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### macOS / Linux

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Optional: Add your TMDB_API_KEY inside backend/.env for live posters & trailers
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- **Health Check:** `http://127.0.0.1:8000/api/v1/health`
- **Swagger API Docs:** `http://127.0.0.1:8000/docs`
- On first startup, FastAPI automatically creates `backend/data/cinematch.db`, creates all 5 relational tables, and seeds the initial movie catalog and demo cohort.

### Run Automated Backend & Math Tests

```bash
cd backend
pytest -v
```

*(Verifies all 22 tests across `test_api.py`, `test_math_engine.py`, `test_qa_audit.py`, and `test_tmdb_integration.py`.)*

---

## 11. Frontend Execution Instructions

Open a second terminal in the repository root:

### Windows (PowerShell)

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

### macOS / Linux

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open the application at **`http://127.0.0.1:5173`**.

> **Demo Account (Seeded Locally):** Email `maya.lin@cinematch.edu` | Password `cinematch2026` (or register any new account to test cold-start personalization immediately).

---

## 12. Environment Variable Setup

> **Security Policy:** Real `.env` files are strictly excluded via `.gitignore`. Never commit API keys, JWT secrets, or database files. Copy the provided `.env.example` templates locally.

### Backend (`backend/.env` from `backend/.env.example`)

| Variable | Example / Default | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | `sqlite:///./data/cinematch.db` | Local SQLite database path |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed React frontend origins |
| `JWT_SECRET_KEY` | `change-me-to-a-long-random-secret-key` | HS256 JWT signing secret |
| `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` | `1440` | Token expiry window (minutes) |
| `TMDB_API_KEY` | *(your TMDB v3 API key)* | Backend-only TMDB v3 credential (never sent to React) |
| `TMDB_READ_ACCESS_TOKEN` | *(optional v4 Bearer token)* | Alternative backend-only TMDB v4 token |
| `TMDB_CACHE_TTL_HOURS` | `24` | Two-tier SQLite + memory metadata cache duration |

### Frontend (`frontend/.env` from `frontend/.env.example`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000/api/v1` | FastAPI base endpoint for Axios |
| `VITE_APP_NAME` | `CineMatch` | Frontend application display name |

---

## 13. API Integrations & TMDB Attribution

### Core Backend REST Endpoints (`/api/v1`)
- **Auth & Users:** `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `GET/PUT /users/profile`
- **Movies & Search:** `GET /movies` (supports `?q=`, `?genre=`, `?year=`, `?decade=`, `?min_rating=`, `?sort_by=`), `GET /movies/{id}`, `GET /movies/{id}/similar`, `GET /movies/{id}/trailer`
- **Ratings, Preferences & Watchlist:** `GET/POST/DELETE /ratings`, `GET/PUT /preferences`, `GET/POST/DELETE /watchlist`
- **Linear Algebra & Recommendations:** `GET /recommendations` (returns personalized ranked list + 5-model score breakdown + reasons), `GET /math/analysis` (returns heatmap, similarity matrix, MF SGD convergence, eigen spectrum, and SVD projection)
- **TMDB Proxy:** `GET /tmdb/status`, `POST /tmdb/sync`, `GET /tmdb/search`, `GET /tmdb/movies/{tmdb_id}/trailer`

### TMDB Integration & Attribution
- All TMDB API calls execute strictly inside `backend/app/services/tmdb_service.py` using `TMDB_API_KEY` / `TMDB_READ_ACCESS_TOKEN` loaded from `backend/.env`.
- Movie posters (`w342`/`w500`), widescreen backdrops (`w1280`), cast, director, release dates, and official YouTube trailer keys are cached in SQLite with rate-limit (`429`) and network-failure resilience.
- **TMDB never replaces the Linear Algebra recommendation engine** — all recommendation scores come strictly from `backend/app/math_engine/`.

> **Attribution:** *This product uses the TMDB API but is not endorsed or certified by TMDB.*

---

## 14. Application Screenshots

| Landing Page | Personalized Dashboard |
| :---: | :---: |
| ![CineMatch Landing Page](docs/screenshots/landing.png) | ![CineMatch Dashboard](docs/screenshots/dashboard.png) |

| Explainable Recommendations & Model Breakdown | Movie Details (TMDB Backdrop & Poster) |
| :---: | :---: |
| ![Recommendations Breakdown](docs/screenshots/recommendations_breakdown.png) | ![Movie Details](docs/screenshots/movie_details_tmdb.png) |

| Live 5×18 SQLite Rating Matrix Heatmap | Live NumPy SVD & 2D Latent Projection |
| :---: | :---: |
| ![Rating Matrix Heatmap](docs/screenshots/rating_matrix_heatmap.png) | ![SVD Visualization](docs/screenshots/svd_visualization.png) |

---

## 15. Documentation Deliverables

Academic documentation generated from the actual implementation is included under `CineMatch_Documentation/`:

- [`CineMatch_Project_Presentation.pptx`](CineMatch_Documentation/CineMatch_Project_Presentation.pptx) — 22-slide dark cinematic presentation divided across 6 team members with mathematical diagrams, equations, and live screenshots.
- [`CineMatch_Project_Explanation.pdf`](CineMatch_Documentation/CineMatch_Project_Explanation.pdf) — 29-page academic report with Table of Contents, 7-point derivations for all Linear Algebra concepts, architecture/database documentation, verified outputs, and individual speaking notes + 5 viva Q&As per member.

---

## 16. Group Members & Contributions

| Member | Name & Roll No. | Assigned Presentation Slides & Technical Focus |
| :--- | :--- | :--- |
| **Member 1** | `[Name & Roll No.]` | Slides 1–5 — Introduction, Problem Statement, Objectives, System Architecture & SQLite Schema |
| **Member 2** | `[Name & Roll No.]` | Slides 6–8 — User Preference Vectors (`preference_vectors.py`) & Vector Operations |
| **Member 3** | `[Name & Roll No.]` | Slides 9–11 — User-Item Rating Matrix (`rating_matrix.py`) & Cosine Similarity (`cosine_similarity.py`) |
| **Member 4** | `[Name & Roll No.]` | Slides 12–14 — Matrix Factorization (`matrix_factorization.py`) & Hybrid Recommendation Engine (`recommender.py`) |
| **Member 5** | `[Name & Roll No.]` | Slides 15–17 — Eigenvalues, Eigenvectors (`eigen_analysis.py`) & Mathematical Analysis Dashboard |
| **Member 6** | `[Name & Roll No.]` | Slides 18–22 — Singular Value Decomposition (`svd_engine.py`), Full-Stack TMDB/YouTube Integration, Testing & Conclusion |

---

## 17. Future Scope

- **Large-Scale Dataset Ingestion:** Scale from the local SQLite catalog to MovieLens 100K/1M linked with TMDB IDs using `scipy.sparse` CSR matrices and `scipy.sparse.linalg.svds`.
- **Production Database & Caching:** Migrate SQLAlchemy to PostgreSQL and introduce Redis caching for precomputed latent factor matrices (`P`, `Q`) and similarity tables.
- **Offline Ranking Evaluation:** Add automated Precision@K, Recall@K, and NDCG@K cross-validation benchmarks inside the Math Lab.
- **Enhanced Security & Auth:** Add refresh-token rotation, email verification, and OAuth social sign-in.
- **Hybrid Neural Extensions:** Compare classical Linear Algebra models against Alternating Least Squares (ALS) and Neural Collaborative Filtering (NCF) side-by-side.
