import numpy as np
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_optional_current_user
from app.db.database import get_db
from app.math_engine import (
    CANONICAL_GENRES,
    analyze_eigen_spectrum,
    build_movie_genre_matrix,
    build_rating_matrix,
    build_user_preference_vector,
    compute_svd,
    compute_user_similarity_matrix,
    find_similar_users,
    fit_matrix_factorization,
    l2_normalize,
    score_movies_by_preference,
    update_preference_vector_from_interactions,
)
from app.math_engine.lab_experiments import (
    run_cosine_similarity_experiment,
    run_eigenvalue_experiment,
    run_matrix_factorization_experiment,
    run_preference_vector_experiment,
    run_rating_matrix_experiment,
    run_svd_experiment,
)
from app.models import User
from app.schemas.math_api import (
    CosineNeighborOut,
    CosineSimilarityOut,
    EigenAnalysisOut,
    EigenInterpretationOut,
    EigenSpectrumPointOut,
    LossPointOut,
    MathAnalysisParametersOut,
    MathAnalysisResponse,
    MatrixFactorizationOut,
    MatrixMovieLabel,
    MatrixUserLabel,
    MFTopPredictionOut,
    PreferenceMovieMatchOut,
    PreferenceVectorSummaryOut,
    RatingMatrixOut,
    SingularValuePointOut,
    SVDMovieProjectionOut,
    SVDOut,
    SVDUserProjectionOut,
    UserSimilarityMatrixOut,
)
from app.schemas.math_lab import (
    CosineSimilarityExperimentRequest,
    EigenvalueExperimentRequest,
    ExperimentResponse,
    MatrixFactorizationExperimentRequest,
    PreferenceVectorExperimentRequest,
    RatingMatrixExperimentRequest,
    SVDExperimentRequest,
)
from app.services.recommendation_service import (
    get_cached_math_analysis,
    get_dataset_fingerprint,
    load_dataset_from_db,
    set_cached_math_analysis,
)

router = APIRouter(prefix="/math", tags=["Mathematical Analysis"])

PUBLIC_COHORT_HANDLES = {
    "@maya_scifi",
    "@dev_noir",
    "@sora_frames",
    "@liam_imax",
    "@elena_auteur",
}


def _safe_user_display(user_obj: User, current_user_id: int | None) -> tuple[str, str]:
    """Protect user PII in Maths Lab: expose seeded cohort names and the active user only."""
    if current_user_id is not None and user_obj.id == current_user_id:
        return user_obj.name, user_obj.handle
    if user_obj.handle in PUBLIC_COHORT_HANDLES:
        return user_obj.name, user_obj.handle
    return f"Member #{user_obj.id}", f"@member_{user_obj.id}"


@router.get(
    "/analysis",
    response_model=MathAnalysisResponse,
    summary="Compute live linear algebra analysis over SQLite ratings",
)
def get_math_analysis(
    latent_factors: int = Query(default=4, ge=2, le=12),
    regularization: float = Query(default=0.05, ge=0.001, le=1.0),
    normalization: str = Query(
        default="mean-centered",
        pattern="^(mean-centered|raw-ratings)$",
    ),
    eigen_mode: str = Query(
        default="item_covariance",
        pattern="^(item_covariance|user_covariance)$",
    ),
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> MathAnalysisResponse:
    fingerprint = get_dataset_fingerprint(db)
    cache_key = (
        fingerprint,
        current_user.id if current_user is not None else None,
        int(latent_factors),
        round(float(regularization), 6),
        normalization,
        eigen_mode,
    )
    cached_response = get_cached_math_analysis(cache_key)
    if cached_response is not None:
        return cached_response

    users, movies, ratings, preferences = load_dataset_from_db(db)
    user_ids = [u.id for u in users]
    movie_ids = [m.id for m in movies]

    current_uid = current_user.id if current_user is not None else None
    users_by_id = {u.id: u for u in users}
    movies_by_id = {m.id: m for m in movies}
    movie_titles = {m.id: m.title for m in movies}
    safe_display = {u.id: _safe_user_display(u, current_uid) for u in users}
    user_names = {uid: pair[0] for uid, pair in safe_display.items()}
    user_handles = {uid: pair[1] for uid, pair in safe_display.items()}

    # Resolve target user: authenticated user if present, otherwise first DB user
    target_uid: int | None = None
    if current_user is not None and current_user.id in users_by_id:
        target_uid = current_user.id
    elif user_ids:
        target_uid = user_ids[0]

    # 1. User-Item Rating Matrix (Module 2)
    r_data = build_rating_matrix(user_ids=user_ids, movie_ids=movie_ids, ratings=ratings)
    serializable_matrix: list[list[float | None]] = [
        [
            None if np.isnan(val) else round(float(val), 2)
            for val in row
        ]
        for row in r_data.raw_matrix
    ]

    user_labels = [
        MatrixUserLabel(id=u.id, name=user_names[u.id], handle=user_handles[u.id])
        for u in users
    ]
    movie_labels = [
        MatrixMovieLabel(id=m.id, slug=m.slug, title=m.title, genre=m.genre)
        for m in movies
    ]

    # 0. Live User Preference Vector (Module 1)
    pref_summary_out: PreferenceVectorSummaryOut | None = None
    if target_uid is not None:
        basis = list(CANONICAL_GENRES)
        pref_by_uid = {p.user_id: p for p in preferences}
        target_pref = pref_by_uid.get(target_uid)
        raw_weights = dict(target_pref.genre_weights or {}) if target_pref is not None else {}
        selected_g = list(target_pref.selected_genres or []) if target_pref is not None else []
        raw_vec = build_user_preference_vector(
            selected_genres=selected_g,
            genre_weights=raw_weights,
            genre_basis=basis,
            normalize=False,
        )
        unit_vec = l2_normalize(raw_vec)
        norm_val = float(np.linalg.norm(raw_vec))

        movie_genre_mat = build_movie_genre_matrix(
            [list(m.genres or [m.genre]) for m in movies],
            genre_basis=basis,
            normalize_rows=True,
        )
        eff_vec = unit_vec.copy()
        if target_uid in r_data.user_index:
            u_idx = r_data.user_index[target_uid]
            rated_cols = np.where(r_data.observed_mask[u_idx])[0]
            rated_vals = r_data.raw_matrix[u_idx, rated_cols]
            wl_indices = [
                r_data.movie_index[mid]
                for mid in (target_pref.watchlist_movie_ids if target_pref else [])
                if mid in r_data.movie_index
            ]
            eff_vec = update_preference_vector_from_interactions(
                explicit_pref_vector=raw_vec,
                movie_genre_matrix=movie_genre_mat,
                rated_movie_indices=rated_cols,
                rated_scores=rated_vals,
                watchlist_movie_indices=wl_indices,
            )

        pref_scores = score_movies_by_preference(eff_vec, movie_genre_mat)
        ranked_pref_idx = np.argsort(pref_scores)[::-1][:6] if pref_scores.size > 0 else []
        top_pref_matches = [
            PreferenceMovieMatchOut(
                movie_id=movies[int(idx)].id,
                slug=movies[int(idx)].slug,
                title=movies[int(idx)].title,
                genres=list(movies[int(idx)].genres or [movies[int(idx)].genre]),
                dot_product=round(float(pref_scores[int(idx)]), 4),
                match_percent=round(float(pref_scores[int(idx)]) * 100.0, 1),
            )
            for idx in ranked_pref_idx
        ]
        pref_summary_out = PreferenceVectorSummaryOut(
            target_user_id=target_uid,
            target_user_name=user_names.get(target_uid),
            basis=basis,
            explicit_weights={g: round(float(raw_vec[i]), 2) for i, g in enumerate(basis)},
            raw_vector=[round(float(v), 4) for v in raw_vec],
            norm=round(norm_val, 4),
            unit_vector=[round(float(v), 4) for v in unit_vec],
            effective_unit_vector=[round(float(v), 4) for v in eff_vec],
            top_movie_matches=top_pref_matches,
        )

    # 2. User-User Cosine Similarity Matrix & Top Neighbors (Module 3)
    sim_matrix = compute_user_similarity_matrix(r_data, normalization=normalization)
    sim_matrix_list = [
        [round(float(v), 4) for v in row]
        for row in sim_matrix
    ]

    neighbors_out: list[CosineNeighborOut] = []
    if target_uid is not None:
        neighbors = find_similar_users(
            target_user_id=target_uid,
            rating_data=r_data,
            similarity_matrix=sim_matrix,
            normalization=normalization,
            top_k=max(len(users) - 1, 0),
        )
        for item in neighbors:
            neighbor_user = users_by_id.get(item.user_id)
            if neighbor_user is None:
                continue
            neighbors_out.append(
                CosineNeighborOut(
                    user_id=item.user_id,
                    name=user_names[item.user_id],
                    handle=user_handles[item.user_id],
                    similarity=item.similarity,
                    co_rated_movies=item.co_rated_movies,
                )
            )

    # 3. Matrix Factorization (Module 4)
    mf = fit_matrix_factorization(
        rating_data=r_data,
        latent_factors=latent_factors,
        regularization=regularization,
        epochs=120,
        seed=42,
    )

    top_mf_predictions: list[MFTopPredictionOut] = []
    if target_uid is not None and target_uid in r_data.user_index:
        u_idx = r_data.user_index[target_uid]
        preds_for_user = mf.predicted_matrix[u_idx]
        unrated_mask = ~r_data.observed_mask[u_idx]
        candidate_indices = np.where(unrated_mask)[0]
        if candidate_indices.size == 0:
            candidate_indices = np.arange(len(movie_ids))
        ranked = sorted(
            candidate_indices,
            key=lambda idx: float(preds_for_user[idx]),
            reverse=True,
        )[:6]
        for m_idx in ranked:
            m_obj = movies_by_id[movie_ids[m_idx]]
            top_mf_predictions.append(
                MFTopPredictionOut(
                    movie_id=m_obj.id,
                    slug=m_obj.slug,
                    title=m_obj.title,
                    predicted_rating=round(float(preds_for_user[m_idx]), 4),
                )
            )

    # 4. Eigenvalue & Eigenvector Analysis (Module 5)
    eig = analyze_eigen_spectrum(
        rating_data=r_data,
        mode=eigen_mode,
        top_k=latent_factors,
        item_labels=movie_titles,
        user_labels=user_names,
    )

    max_spectrum_points = min(len(eig.eigenvalues), 12)
    spectrum_out = [
        EigenSpectrumPointOut(
            component=f"λ{idx + 1}",
            eigenvalue=round(float(eig.eigenvalues[idx]), 5),
            explained_variance_ratio=round(float(eig.explained_variance_ratio[idx]), 5),
            cumulative_variance_ratio=round(float(eig.cumulative_variance_ratio[idx]), 5),
        )
        for idx in range(max_spectrum_points)
    ]

    interpretations_out = [
        EigenInterpretationOut(
            component_index=interp.component_index,
            eigenvalue=interp.eigenvalue,
            explained_variance_ratio=interp.explained_variance_ratio,
            cumulative_variance_ratio=interp.cumulative_variance_ratio,
            top_positive_labels=interp.top_positive_labels,
            top_negative_labels=interp.top_negative_labels,
            summary=interp.summary,
        )
        for interp in eig.interpretations
    ]

    # 5. Singular Value Decomposition (Module 6)
    svd = compute_svd(
        rating_data=r_data,
        rank_k=latent_factors,
        movie_titles=movie_titles,
        user_names=user_names,
    )

    singular_values_out = [
        SingularValuePointOut(
            index=idx + 1,
            label=f"σ{idx + 1}",
            value=round(float(val), 5),
            retained=(idx < svd.effective_rank),
        )
        for idx, val in enumerate(svd.singular_values)
    ]

    svd_movies_out = [
        SVDMovieProjectionOut(
            movie_id=int(p["movie_id"]),
            slug=movies_by_id[int(p["movie_id"])].slug,
            title=str(p["title"]),
            genre=movies_by_id[int(p["movie_id"])].genre,
            x=float(p["x"]),
            y=float(p["y"]),
        )
        for p in svd.movie_projections_2d
        if int(p["movie_id"]) in movies_by_id
    ]

    svd_users_out = [
        SVDUserProjectionOut(
            user_id=int(p["user_id"]),
            name=user_names[int(p["user_id"])],
            handle=user_handles[int(p["user_id"])],
            x=float(p["x"]),
            y=float(p["y"]),
        )
        for p in svd.user_projections_2d
        if int(p["user_id"]) in users_by_id
    ]

    response_payload = MathAnalysisResponse(
        parameters=MathAnalysisParametersOut(
            latent_factors=latent_factors,
            regularization=regularization,
            normalization=normalization,
            eigen_mode=eigen_mode,
            target_user_id=target_uid,
        ),
        preference_vector=pref_summary_out,
        rating_matrix=RatingMatrixOut(
            users=user_labels,
            movies=movie_labels,
            matrix=serializable_matrix,
            sparsity=r_data.sparsity,
            observed_count=r_data.observed_count,
            global_mean=round(r_data.global_mean, 4),
        ),
        user_similarity_matrix=UserSimilarityMatrixOut(
            users=user_labels,
            matrix=sim_matrix_list,
        ),
        cosine_similarity=CosineSimilarityOut(
            target_user_id=target_uid,
            target_user_name=user_names.get(target_uid) if target_uid is not None else None,
            normalization=normalization,
            neighbors=neighbors_out,
        ),
        matrix_factorization=MatrixFactorizationOut(
            latent_factors=mf.latent_factors,
            regularization=mf.regularization,
            epochs=mf.epochs,
            observed_count=mf.observed_count,
            rmse=mf.rmse,
            user_factors_shape=list(mf.P.shape),
            item_factors_shape=list(mf.Q.shape),
            loss_history=[
                LossPointOut(epoch=int(pt["epoch"]), rmse=float(pt["rmse"]))
                for pt in mf.loss_history
            ],
            top_predicted_movies=top_mf_predictions,
        ),
        eigen_analysis=EigenAnalysisOut(
            matrix_type=eig.matrix_type,
            trace=eig.trace,
            leading_eigenvalue=eig.leading_eigenvalue,
            condition_number=eig.condition_number,
            top_k_variance=eig.top_k_variance,
            max_eigen_residual=eig.max_eigen_residual,
            spectrum=spectrum_out,
            interpretations=interpretations_out,
        ),
        svd=SVDOut(
            rank_k=svd.rank_k,
            effective_rank=svd.effective_rank,
            retained_energy_ratio=svd.retained_energy_ratio,
            reconstruction_rmse=svd.reconstruction_rmse,
            singular_values=singular_values_out,
            movie_projections_2d=svd_movies_out,
            user_projections_2d=svd_users_out,
        ),
    )
    set_cached_math_analysis(cache_key, response_payload)
    return response_payload


# ---------------------------------------------------------------------------
# INTERACTIVE MATHS LAB SANDBOX ENDPOINTS (Isolated from production DB writes)
# ---------------------------------------------------------------------------
@router.post(
    "/experiments/preference-vectors",
    response_model=ExperimentResponse,
    summary="Interactive Experiment 1: User Preference Vectors & Dot Product Scoring",
)
def experiment_preference_vectors(
    payload: PreferenceVectorExperimentRequest,
) -> ExperimentResponse:
    try:
        result = run_preference_vector_experiment(
            genre_weights=payload.genre_weights,
            compare_weights=payload.compare_weights,
            simulated_movie_title=payload.simulated_movie_title,
            simulated_movie_genres=payload.simulated_movie_genres,
            simulated_rating=payload.simulated_rating,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    return ExperimentResponse(experiment="preference_vectors", result=result)


@router.post(
    "/experiments/rating-matrix",
    response_model=ExperimentResponse,
    summary="Interactive Experiment 2: User-Movie Rating Matrix & Mean-Centering",
)
def experiment_rating_matrix(
    payload: RatingMatrixExperimentRequest,
) -> ExperimentResponse:
    try:
        result = run_rating_matrix_experiment(
            users=payload.users,
            movies=payload.movies,
            matrix=payload.matrix,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    return ExperimentResponse(experiment="rating_matrix", result=result)


@router.post(
    "/experiments/cosine-similarity",
    response_model=ExperimentResponse,
    summary="Interactive Experiment 3: Step-by-Step Cosine Similarity Calculator",
)
def experiment_cosine_similarity(
    payload: CosineSimilarityExperimentRequest,
) -> ExperimentResponse:
    try:
        result = run_cosine_similarity_experiment(
            vector_a=payload.vector_a,
            vector_b=payload.vector_b,
            labels=payload.labels,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    return ExperimentResponse(experiment="cosine_similarity", result=result)


@router.post(
    "/experiments/matrix-factorization",
    response_model=ExperimentResponse,
    summary="Interactive Experiment 4: Regularized SGD Matrix Factorization (R ≈ P · Qᵀ)",
)
def experiment_matrix_factorization(
    payload: MatrixFactorizationExperimentRequest,
) -> ExperimentResponse:
    try:
        result = run_matrix_factorization_experiment(
            users=payload.users,
            movies=payload.movies,
            matrix=payload.matrix,
            latent_factors=payload.latent_factors,
            regularization=payload.regularization,
            epochs=payload.epochs,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    return ExperimentResponse(experiment="matrix_factorization", result=result)


@router.post(
    "/experiments/eigenvalues",
    response_model=ExperimentResponse,
    summary="Interactive Experiment 5: Eigenvalues, Eigenvectors & Av = λv Verification",
)
def experiment_eigenvalues(
    payload: EigenvalueExperimentRequest,
) -> ExperimentResponse:
    try:
        result = run_eigenvalue_experiment(matrix=payload.matrix)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    return ExperimentResponse(experiment="eigenvalues", result=result)


@router.post(
    "/experiments/svd",
    response_model=ExperimentResponse,
    summary="Interactive Experiment 6: Truncated SVD (U, Σ, Vᵀ) & Reconstruction Error",
)
def experiment_svd(
    payload: SVDExperimentRequest,
) -> ExperimentResponse:
    try:
        result = run_svd_experiment(matrix=payload.matrix, rank_k=payload.rank_k)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    return ExperimentResponse(experiment="svd", result=result)
