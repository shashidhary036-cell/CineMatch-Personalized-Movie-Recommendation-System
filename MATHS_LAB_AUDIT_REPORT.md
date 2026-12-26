# CineMatch Maths Lab — Complete Functional Audit Report

**Project:** CineMatch – Personalized Movie Recommendation System  
**Audit Date:** December 25, 2026  
**Scope:** End-to-end inspection, mathematical verification, interactivity upgrade, privacy hardening, and automated + live browser QA of the CineMatch Maths Lab (`/math-analysis`).

---

## 1. All Mathematical Experiments Discovered (Inventory)

Before changes were made, the project contained **6 backend mathematical modules** (`backend/app/math_engine/`) but only **5 visualization panels** in the frontend Maths Lab (`frontend/src/pages/MathAnalysisPage.jsx`):

| # | Linear Algebra Experiment | Backend Module | Original Frontend Status | Upgraded Status |
|---|---|---|---|---|
| 1 | **User Preference Vectors** | `preference_vectors.py` | **Missing from Maths Lab UI & `/math/analysis`** | **Added (Live DB + Interactive Sandbox)** |
| 2 | **User–Movie Rating Matrix** | `rating_matrix.py` | Live heatmap only (no custom input / steps) | **Live DB Heatmap + Interactive Matrix Sandbox** |
| 3 | **Cosine Similarity** | `cosine_similarity.py` | Live matrix/chart only (no custom vector calculator) | **Live DB Matrix + Interactive Vector Calculator** |
| 4 | **Matrix Factorization** | `matrix_factorization.py` | Live RMSE & shapes only (actual `P`, `Qᵀ`, `R̂` hidden) | **Live DB Convergence + Interactive `P`, `Qᵀ`, `R̂` Sandbox** |
| 5 | **Eigenvalues & Eigenvectors** | `eigen_analysis.py` | Live covariance scree only (no custom `A` or `Av=λv` table) | **Live DB Spectrum + Interactive `Av = λv` Verifier** |
| 6 | **Singular Value Decomposition (SVD)** | `svd_engine.py` | Live singular values & 2D scatter only (`U, Σ, Vᵀ, Xₖ` hidden) | **Live DB 2D Map + Interactive `U, Σ, Vᵀ` Calculator** |

**Python Libraries Used:** `NumPy` (`np.linalg.norm`, `np.linalg.eigh`, `np.linalg.eig`, `np.linalg.svd`, vectorized matrix ops), `Pandas` (`pivot_table`, `reindex` for sparse rating matrix construction), `Scikit-learn` (cross-checked in unit tests), `FastAPI` + `Pydantic v2` (strict validation).

---

## 2. Original Implementation Status

- **Good news from Phase 1 inspection:** All 6 core algorithms in `backend/app/math_engine/` were **genuinely implemented** in Python/NumPy/Pandas — **zero** hardcoded mathematical results, **zero** random dummy outputs, and real database connectivity through `GET /api/v1/math/analysis`.
- **However, the Maths Lab UX and transparency had significant functional gaps** (detailed in Section 3 below) that prevented users from entering their own vectors/matrices, inspecting factor matrices (`P`, `Qᵀ`, `U`, `Σ`, `Vᵀ`), verifying `Av = λv` step-by-step, or experimenting with User Preference Vectors at all.

---

## 3. Errors & Gaps Discovered

1. **Missing Experiment 1 in Maths Lab:** `User Preference Vectors` existed in `preference_vectors.py` and powered cold-start recommendations, but had **no panel** in `MathAnalysisPage.jsx` and was omitted from `GET /api/v1/math/analysis`.
2. **Non-Interactive Read-Only Panels:** Users could only adjust global hyperparameters (`k`, `λ`, normalization) on the database snapshot; they could not enter custom vectors (e.g., Vector A and Vector B for Cosine Similarity) or custom matrices to run live calculations and inspect step-by-step work.
3. **Hidden Factor & Decomposition Matrices:**
   - Matrix Factorization showed only matrix dimensions (`m × k`), not the actual factor matrices `P`, `Qᵀ`, or reconstructed `R̂`.
   - Eigenvalues showed summary residuals without displaying the input matrix `A`, individual eigenvectors `vᵢ`, or per-eigenpair `Avᵢ` vs. `λᵢvᵢ` comparison.
   - SVD showed singular values and 2D coordinates without showing `Uₖ`, `Σₖ`, `Vₖᵀ`, reconstructed `Xₖ`, or the Eckart–Young per-rank Frobenius error curve.
4. **User PII Exposure on Public `/math/analysis` Endpoint:** `GET /api/v1/math/analysis` used `get_optional_current_user` and returned full names and handles of *all* registered users even when unauthenticated.
5. **Stale Environment Wording:** Several Math Lab panels hardcoded `"SQLite"` and `"port 8000"` in UI text even when connected to PostgreSQL in production.
6. **Missing Sandbox Input Validation:** No dedicated endpoints existed to safely validate custom user-supplied matrices/vectors against `NaN`, `Infinity`, mismatched dimensions, non-square matrices (for eigenvalues), zero-vector division, out-of-range ratings, or out-of-range SVD rank `k`.

---

## 4. Files Created & Modified

### Backend
- **Created** `backend/app/math_engine/lab_experiments.py` — Pure NumPy/Pandas interactive experiment engine for all 6 experiments with strict finiteness/shape validation, zero-vector safeguards, step-by-step calculations, and plain-English interpretations.
- **Created** `backend/app/schemas/math_lab.py` — Pydantic request/response schemas for all 6 interactive sandbox endpoints.
- **Modified** `backend/app/schemas/math_api.py` — Added `PreferenceVectorSummaryOut` and `PreferenceMovieMatchOut` to `MathAnalysisResponse`.
- **Modified** `backend/app/api/routes/math_analysis.py` — Added privacy anonymization (`_safe_user_display`), live `preference_vector` output on `GET /api/v1/math/analysis`, and 6 `POST /api/v1/math/experiments/...` endpoints returning structured `HTTP 422` errors on invalid inputs.
- **Created** `backend/tests/test_maths_lab_experiments.py` — Automated tests covering Normal, Edge-Case, and Invalid inputs for all 6 experiments plus privacy & DB-isolation checks.

### Frontend
- **Modified** `frontend/src/services/apiClient.js` — Added all 6 interactive experiment methods to centralized `mathApi`.
- **Created** `frontend/src/components/math/MatrixTablePreview.jsx` — Reusable matrix renderer, 9-part pedagogy strip (`Purpose`, `CineMatch Role`, `Live DB vs. Isolated Sandbox` badge), and step-by-step calculation + plain-English explanation block.
- **Created** `frontend/src/components/math/PreferenceVectorsPanel.jsx` — Module 01: Live DB 10D preference vector + Interactive Genre Slider Calculator & simulated rating updater.
- **Modified** `frontend/src/components/math/RatingMatrixPanel.jsx` — Added Interactive Matrix Sandbox (`R` & mean-centered `R_c`) and fixed stale SQLite copy.
- **Modified** `frontend/src/components/math/CosineSimilarityPanel.jsx` — Added Interactive Cosine Similarity Vector Calculator (presets, dot product, magnitudes, angle, zero-vector safeguard, element-wise table).
- **Modified** `frontend/src/components/math/MatrixFactorizationPanel.jsx` — Added Interactive Factor Matrices Sandbox displaying `R`, `P`, `Qᵀ`, `R̂`, and predicted unseen ratings.
- **Modified** `frontend/src/components/math/EigenvalueAnalysisPanel.jsx` — Added Interactive `Av = λv` Verifier displaying `A`, `λᵢ`, `vᵢ`, `Avᵢ`, `λᵢvᵢ`, and exact `‖Av − λv‖₂` residuals.
- **Modified** `frontend/src/components/math/SVDVisualizationPanel.jsx` — Added Interactive `U, Σ, Vᵀ` Calculator displaying `X`, `Uₖ`, `Σₖ`, `Vₖᵀ`, `Xₖ`, Frobenius error, retained energy %, and Eckart–Young rank table.
- **Modified** `frontend/src/pages/MathAnalysisPage.jsx` — Connected all 6 modules, updated tabs to `All Experiments (6)`, and updated API inspector.

---

## 5. Mathematical Corrections & Safeguards Verified

- **Zero-Vector Division Protection:** Both `Preference Vectors` (`‖p‖₂ = 0`) and `Cosine Similarity` (`‖A‖₂ = 0` or `‖B‖₂ = 0`) explicitly check norms before dividing, returning `0.0` similarity and `90.0°` cleanly without `NaN` or `ZeroDivisionError`.
- **NaN / Infinity Rejection:** `_ensure_finite_1d` and `_ensure_finite_2d` reject any non-finite input, ragged rows, or out-of-range ratings with `HTTP 422`.
- **Non-Square Eigenvalue Protection & Complex Eigenpairs:** Non-square matrices are rejected with `HTTP 422`; symmetric matrices use `numpy.linalg.eigh` (guaranteeing real eigenvalues & orthogonal eigenvectors), while non-symmetric square matrices (e.g., 2×2 rotation `[[0, -1], [1, 0]]`) use `numpy.linalg.eig` and format complex conjugate pairs cleanly without `NaN`.
- **Privacy Anonymization & Sandbox Isolation:** Non-cohort real users are anonymized as `Member #{id}` on public `/math/analysis` calls; all sandbox experiments run purely in memory and never insert/update/delete rows in the database.

---

## 6. Tests Executed

1. **Full Backend `pytest` Suite (`backend/.venv/Scripts/pytest.exe -v`):**
   - `tests/test_api.py` (5 tests)
   - `tests/test_math_engine.py` (10 tests)
   - `tests/test_maths_lab_experiments.py` (7 comprehensive suites — 3+ cases per experiment: Normal, Boundary/Edge, Invalid Input + Privacy & DB Isolation)
   - `tests/test_qa_audit.py` (7 tests)
   - `tests/test_tmdb_integration.py` (9 tests)
2. **Frontend Production Build (`npm run build` / Vite 8.4.4):** Verified clean bundling of all 2,934 modules including `MathAnalysisPage`.
3. **Live Local End-to-End Browser Verification (`http://127.0.0.1:5173/math-analysis` → `http://127.0.0.1:8000`):**
   - Executed every single one of the 6 interactive experiments in a real Chromium browser across normal inputs, edge cases (zero vectors, ultra-sparse ratings, 2×2 rotation matrix, rank-1 SVD), and invalid inputs (mismatched vectors, non-square matrix).

---

## 7. Test Results

| Test Suite / Verification | Executed | Result | Key Observed Proof |
|---|---|---|---|
| **Backend Full `pytest` Suite** | **38 tests** | **38 PASSED, 0 FAILED** | 100% pass across math engine, API, QA audit, TMDB, and all 6 new interactive experiments |
| **Frontend Vite Build** | 1 build | **PASSED** | Built cleanly in 10.14s (`0` build errors) |
| **Live Browser Exp 1 (Preference Vectors)** | Normal + Sim Rating + Zero Vector | **PASSED** | `‖p‖₂ = 18.2757`, 5★ rating shifted top match to `Spirited Away (0.707)`; zero vector `‖p‖₂ = 0.0000` (0 NaNs) |
| **Live Browser Exp 2 (Rating Matrix)** | Ultra-Sparse 4×4 | **PASSED** | `2/14` observed/missing, `87.5%` sparsity, `μ = 4.00★`, `R_c` computed cleanly |
| **Live Browser Exp 3 (Cosine Similarity)** | `[1,2,3]` vs `[4,5,6]`, Zero, Mismatched | **PASSED** | `A·B = 32.0000`, `cos(θ) = 0.9746`, `θ = 12.93°`; zero → `0.0000`; mismatched → clean `422` banner |
| **Live Browser Exp 4 (Matrix Factorization)** | 4×4 Sparse (`k=2, λ=0.05`) | **PASSED** | `P (4×2)`, `Qᵀ (2×4)`, `R̂ (4×4)` rendered; RMSE `1.7958 → 0.0755`; predicted `Bob → Sci-Fi 2: 4.22★` |
| **Live Browser Exp 5 (Eigenvalues)** | 3×3 Symmetric, Non-Square, 2×2 Rotation | **PASSED** | `λ₁ = 3.4963`, `tr = 5.200`, `det = 2.529`, max `‖Av−λv‖₂ = 6.38e-16`; non-square → clean `422`; rotation → `0 ± 1i` |
| **Live Browser Exp 6 (SVD)** | 4×3 (`k=2` & `k=1`) | **PASSED** | `k=2`: `99.01%` energy, err `1.1426`, full residual `2.2e-15`; `k=1`: `76.75%` energy, err `5.5404` |
| **Console / 5xx Errors in Browser** | All 6 modules | **PASSED** | `0` console errors, `0` HTTP 5xx errors |

---

## 8. Remaining Issues / Notes

1. **Not Yet Deployed to Production (Render / Vercel):** Per deployment safety rules, all Maths Lab upgrades have been verified locally (`127.0.0.1:8000` + `127.0.0.1:5173`) and in automated tests without pushing to GitHub or touching production data. Pushing to `main` when you approve will deploy the upgraded Maths Lab to Render and Vercel automatically.
2. **FastAPI Deprecation Warning (Cosmetic):** Starlette emits a minor deprecation warning for `status.HTTP_422_UNPROCESSABLE_ENTITY` (recommending `HTTP_422_UNPROCESSABLE_CONTENT` in newer Starlette versions); behavior is identical (`HTTP 422`).
3. **Browser Session Expiry Toast on Stale Token:** If a browser still holds an old expired JWT in `localStorage` from an earlier server run, the background auth check triggers `401` and automatically clears the token while the Maths Lab remains fully usable.

---

## 9. How Each Experiment Works

1. **User Preference Vectors:** Converts 10 genre weights (`0–10`) into $\mathbf{p} \in \mathbb{R}^{10}$, computes $\|\mathbf{p}\|_2$, divides to obtain unit direction $\hat{\mathbf{p}}$, optionally applies an interaction update from a simulated movie rating, and scores movies via $\hat{\mathbf{p}} \cdot \hat{\mathbf{m}}_j$.
2. **User–Movie Rating Matrix:** Organizes user ratings (`1–5`) and missing entries (`∅`) into $R \in \mathbb{R}^{m \times n}$, computes sparsity and per-user baselines $b_u$, and forms the mean-centered matrix $R_c$ where unobserved entries stay `0.0` deviation rather than `0` stars.
3. **Cosine Similarity:** Takes any two equal-length vectors $A, B$, computes element-wise products, dot product $A \cdot B$, norms $\|A\|_2$ and $\|B\|_2$, and $\cos(\theta) = \frac{A \cdot B}{\|A\|_2 \|B\|_2}$ with safe zero-vector handling and geometric angle $\theta = \arccos(\cos \theta)$.
4. **Matrix Factorization:** Runs $L_2$-regularized Stochastic Gradient Descent strictly over observed ratings $\Omega$ to learn $P \in \mathbb{R}^{m \times k}$, $Q \in \mathbb{R}^{n \times k}$, and biases $b_u, b_i$, reconstructing $\hat{R} = \text{clip}(\mu + b_u + b_i + P Q^T, 1, 5)$ to predict unseen entries.
5. **Eigenvalues & Eigenvectors:** Solves $A\mathbf{v} = \lambda\mathbf{v}$ on any square matrix $A$ via `numpy.linalg.eigh` (symmetric) or `numpy.linalg.eig` (non-symmetric), explicitly multiplies $A\mathbf{v}_i$ and $\lambda_i \mathbf{v}_i$, reports residual $\|A\mathbf{v}_i - \lambda_i\mathbf{v}_i\|_2$, and verifies trace/determinant identities.
6. **Singular Value Decomposition (SVD):** Computes economy `numpy.linalg.svd` ($X = U \Sigma V^T$), truncates to rank $k$ ($X_k = U_k \Sigma_k V_k^T$), displays exact dimensions and matrix entries, computes Frobenius error $\|X - X_k\|_F$ and retained energy %, and compares every rank $k = 1 \dots \min(m, n)$.

---

## 10. How Each Experiment Contributes to CineMatch

- **Preference Vectors:** Directly powers **cold-start recommendations** (0 ratings) and dynamically updates from ratings/watchlist/watched interactions.
- **Rating Matrix:** Provides the masked, mean-centered numerical matrix $R$ & $R_c$ consumed by all collaborative filtering and decomposition engines.
- **Cosine Similarity:** Directly powers **User-Based Collaborative Filtering** (finding similar viewers) and **Similar Movies** on every Movie Details page.
- **Matrix Factorization:** Directly produces latent-factor rating predictions blended into CineMatch's hybrid personalized ranking score.
- **Eigenvalues & Eigenvectors:** Serves transparently as a **spectral variance diagnostic** (mathematically linked to SVD by $\sigma_i^2 = (m - 1)\lambda_i$), **not** as a direct separate weight in star predictions.
- **SVD:** Directly contributes low-rank collaborative filtering predictions to the hybrid engine and generates the 2D latent user/movie coordinates in the Math Lab.
