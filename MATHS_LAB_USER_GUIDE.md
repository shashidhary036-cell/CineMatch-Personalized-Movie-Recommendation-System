# CineMatch Maths Lab — Beginner-Friendly User Guide

Welcome to the **CineMatch Maths Lab**! This guide explains how to open the lab, run all **6 interactive Linear Algebra experiments**, understand every number on screen, and see how each concept powers movie recommendations in CineMatch.

---

## How to Open the Maths Lab

1. **Local Development:**
   - Start backend: `cd backend` → `.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000`
   - Start frontend: `cd frontend` → `npm run dev`
   - Open **http://127.0.0.1:5173/math-analysis** (or click **Math Lab** in the top navigation bar).
2. **Using Live DB vs. Interactive Sandbox:**
   - Every experiment has **two clean modes** labeled with a colored badge:
     - **Live CineMatch DB (Green Badge):** Real calculations computed from CineMatch's live database ratings (private non-cohort member names are automatically anonymized).
     - **Interactive Sandbox (Amber Badge):** An isolated playground where you can type your own vectors or matrices and click **Calculate** without touching or changing any database records.

---

## Experiment 1 — User Preference Vectors ($\mathbb{R}^{10}$)

- **What it does:** Turns your taste in 10 movie genres into a 10-number vector, normalizes it to length `1`, and matches it against movies using the **dot product**.
- **How to use it:**
  1. Drag any of the 10 genre sliders (`0` to `10`), or click a preset like **Sci-Fi & Thriller**, **Animation & Romance**, or **Zero Vector (Edge Case)**.
  2. *(Optional)* Check **Simulate rating "Spirited Away"** and choose `1★`–`5★` to watch your preference vector shift dynamically in response to a rating!
  3. Click **Calculate Vector**.
- **What the results mean:**
  - `‖p‖₂` is the Euclidean length of your raw sliders.
  - The **bar chart** shows your unit vector $\hat{\mathbf{p}}$ (values between `0` and `1`).
  - `p̂ · m̂` on the right ranks movies from `0.000` (no shared genres / orthogonal) to `1.000` (perfect genre alignment).
- **Connection to CineMatch:** Powers your very first personalized recommendations (**Cold-Start Mode**) before you rate any movies, and updates dynamically as you rate and save films.

---

## Experiment 2 — User–Movie Rating Matrix ($R$)

- **What it does:** Organizes ratings into a table where **rows = users** and **columns = movies**, preserving unrated movies as `∅` instead of `0` stars.
- **How to use it:**
  1. In **Live DB Heatmap**, inspect real ratings (`1★`–`5★`) and missing entries (`∅`), or click **Show All Movies** to expand columns.
  2. Switch to **Interactive Matrix Sandbox**, edit any cell with `1`–`5` (or leave blank for unrated `∅`), or click **Ultra-Sparse Edge Case**, then click **Calculate Matrix**.
- **What the results mean:**
  - **Sparsity %:** Percentage of unseen movies (real recommendation systems are typically >95% sparse).
  - **Mean-Centered Matrix $R_c$:** Positive numbers mean a user liked a film *above* their personal average; negative numbers mean *below* their average; `0.00` for missing cells avoids biasing predictions downward.
- **Connection to CineMatch:** Every collaborative filtering, factorization, eigenvalue, and SVD computation starts from this matrix.

---

## Experiment 3 — Cosine Similarity

- **What it does:** Measures the angle $\theta$ between any two vectors $A$ and $B$:
  $$\cos(\theta) = \frac{A \cdot B}{\|A\|_2 \, \|B\|_2} \in [-1, 1]$$
- **How to use it:**
  1. In **Interactive Vector Calculator**, type comma-separated numbers in **Vector A** (e.g., `5, 4, 1, 5`) and **Vector B** (e.g., `4, 5, 1, 4`), or click presets (**Similar Users**, **Identical Direction**, **Orthogonal**, **Opposite**, **Zero Vector**).
  2. Click **Calculate Cosine Similarity**.
  3. Switch to **Live DB User Matrix** to inspect CineMatch's real user-to-user similarity heatmap and peer rankings.
- **What the results mean:**
  - **`+1.0`** ($\theta = 0^\circ$): Identical taste direction.
  - **`0.0`** ($\theta = 90^\circ$): Unrelated / orthogonal tastes (also returned safely for zero vectors without crashing!).
  - **`−1.0`** ($\theta = 180^\circ$): Exact opposite tastes.
- **Connection to CineMatch:** Finds your closest movie-taste peers (**User-Based Collaborative Filtering**) and computes **More Movies Like This** on Movie Details pages.

---

## Experiment 4 — Matrix Factorization ($R \approx P Q^T$)

- **What it does:** Splits a sparse rating matrix $R$ into two small dense matrices — **User Latent Factors $P$** (`m × k`) and **Movie Latent Factors $Q^T$** (`k × n`) — to uncover hidden themes and predict missing ratings.
- **How to use it:**
  1. In **Live DB Factorization**, watch the **SGD Training RMSE curve** drop across epochs and inspect top predicted movies.
  2. Switch to **Interactive Factor Matrices (`P, Qᵀ, R̂`)**, edit the 4×4 rating grid (leave some cells blank `∅`), choose latent rank `k` (`1`–`4`) and regularization `λ`, and click **Factorize Matrix**.
- **What the results mean:**
  - Inspect actual numerical tables for **Original $R$**, **User Matrix $P$**, **Movie Matrix $Q^T$**, and **Reconstructed $\hat{R}$**.
  - Check **Predicted Ratings for Previously Unrated (`∅`) Cells** to see how $P \cdot Q^T$ fills in missing ratings accurately!
- **Connection to CineMatch:** Directly supplies latent-factor rating predictions to CineMatch's hybrid recommender even when two users haven't rated the exact same movies.

---

## Experiment 5 — Eigenvalues & Eigenvectors ($A\mathbf{v} = \lambda\mathbf{v}$)

- **What it does:** Finds special directions (eigenvectors $\mathbf{v}_i$) of a square matrix $A$ that only get stretched by a factor (eigenvalue $\lambda_i$) without rotating, and proves $A\mathbf{v}_i = \lambda_i\mathbf{v}_i$ numerically.
- **How to use it:**
  1. In **Interactive `Av = λv` Verifier**, enter any square matrix (`2×2` up to `8×8`, one row per line) or pick a preset (**3×3 Symmetric Covariance**, **2×2 Symmetric**, **3×3 Diagonal**, **2×2 Rotation**).
  2. Click **Compute & Verify Av = λv**.
  3. Switch to **Live DB Covariance Spectrum** to inspect how much rating variance CineMatch's top eigenvalues capture.
- **What the results mean:**
  - Compare the **`A · vᵢ`** and **`λᵢ · vᵢ`** columns in the table — they match identically, with verification error `‖Av − λv‖₂` near `10⁻¹⁶` (machine precision).
  - For symmetric covariance matrices, `tr(A) = Σλᵢ` equals total variance.
- **Connection to CineMatch:** Used transparently as a **spectral variance diagnostic** (linked to SVD by $\sigma_i^2 = (m - 1)\lambda_i$), **not** as a direct star-rating ranking weight.

---

## Experiment 6 — Singular Value Decomposition ($X = U \Sigma V^T$)

- **What it does:** Factorizes *any* rectangular matrix $X$ into orthonormal user concepts ($U_k$), singular values ($\Sigma_k$), and orthonormal movie concepts ($V_k^T$), compressing data to rank $k$.
- **How to use it:**
  1. In **Live DB SVD & 2D Map**, explore the singular values bar chart and toggle the **2D Dimensionality Reduction** scatter plot between **Movies (`V·Σ`)** and **Users (`U·Σ`)**.
  2. Switch to **Interactive `U, Σ, Vᵀ` Calculator**, enter any rectangular matrix (`2×2` to `10×10`), adjust **Rank `k`** (try `k = 1`, `k = 2`, `k = 3`), and click **Compute SVD**.
- **What the results mean:**
  - Inspect exact shapes & values of **$U_k$**, **$\Sigma_k$**, **$V_k^T$**, and reconstructed **$X_k$**.
  - Watch the **Eckart–Young–Mirsky Table**: as `k` increases, **Retained Energy %** climbs toward `100%` while **Frobenius Error `‖X − Xₖ‖_F`** drops to `0`.
- **Connection to CineMatch:** Compresses sparse ratings into noise-filtered latent concepts for collaborative filtering predictions and builds the 2D taste map.

---

## Try Testing Edge & Invalid Cases!

To see CineMatch's input validation and mathematical safeguards in action:
- Enter **`0, 0, 0, 0`** in Cosine Similarity → safely returns `0.0000` (no division-by-zero crash).
- Enter **mismatched lengths** (`1, 2, 3` vs `1, 2`) in Cosine Similarity → displays a clear validation message.
- Enter a **non-square matrix** (`1, 2, 3` / `4, 5, 6`) in Eigenvalues → cleanly explains why a square matrix is required.
- Lower **Rank `k`** from `2` to `1` in SVD → watch Frobenius reconstruction error increase immediately.
