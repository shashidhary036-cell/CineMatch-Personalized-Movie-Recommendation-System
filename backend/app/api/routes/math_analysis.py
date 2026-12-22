import numpy as np
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_optional_current_user
from app.db.database import get_db
from app.math_engine import (
    analyze_eigen_spectrum,
    build_rating_matrix,
    compute_svd,
    compute_user_similarity_matrix,
    find_similar_users,
    fit_matrix_factorization,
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
    RatingMatrixOut,
    SingularValuePointOut,
    SVDMovieProjectionOut,
    SVDOut,
    SVDUserProjectionOut,
    UserSimilarityMatrixOut,
)
from app.services.recommendation_service import (
    get_cached_math_analysis,
    get_dataset_fingerprint,
    load_dataset_from_db,
    set_cached_math_analysis,
)

router = APIRouter(prefix="/math", tags=["Mathematical Analysis"])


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

    users, movies, ratings, _preferences = load_dataset_from_db(db)
    user_ids = [u.id for u in users]
    movie_ids = [m.id for m in movies]

    users_by_id = {u.id: u for u in users}
    movies_by_id = {m.id: m for m in movies}
    movie_titles = {m.id: m.title for m in movies}
    user_names = {u.id: u.name for u in users}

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
        MatrixUserLabel(id=u.id, name=u.name, handle=u.handle)
        for u in users
    ]
    movie_labels = [
        MatrixMovieLabel(id=m.id, slug=m.slug, title=m.title, genre=m.genre)
        for m in movies
    ]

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
                    name=neighbor_user.name,
                    handle=neighbor_user.handle,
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
            name=str(p["name"]),
            handle=users_by_id[int(p["user_id"])].handle,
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
