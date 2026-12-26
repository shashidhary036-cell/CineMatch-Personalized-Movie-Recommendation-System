from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.movie import MovieOut


class RecommendationItemOut(BaseModel):
    movie: MovieOut
    predicted_score: float
    user_cf_score: float
    movie_similarity_score: float
    preference_score: float
    matrix_factorization_score: float
    svd_score: float
    reasons: list[str]


class RecommendationResponse(BaseModel):
    user_id: int
    status: str
    message: str
    user_rating_count: int
    weights_used: dict[str, float]
    recommendations: list[RecommendationItemOut]


class RecommendationHistoryMovieOut(BaseModel):
    movie_id: int
    slug: str
    title: str
    predicted_score: float
    reasons: list[str] = []


class RecommendationHistoryEntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    user_rating_count: int
    weights_used: dict[str, float]
    items: list[RecommendationHistoryMovieOut]
    created_at: datetime


class RecommendationHistoryResponse(BaseModel):
    items: list[RecommendationHistoryEntryOut]
    total: int


class MatrixUserLabel(BaseModel):
    id: int
    name: str
    handle: str


class MatrixMovieLabel(BaseModel):
    id: int
    slug: str
    title: str
    genre: str


class RatingMatrixOut(BaseModel):
    users: list[MatrixUserLabel]
    movies: list[MatrixMovieLabel]
    matrix: list[list[float | None]]
    sparsity: float
    observed_count: int
    global_mean: float


class UserSimilarityMatrixOut(BaseModel):
    users: list[MatrixUserLabel]
    matrix: list[list[float]]


class CosineNeighborOut(BaseModel):
    user_id: int
    name: str
    handle: str
    similarity: float
    co_rated_movies: int


class CosineSimilarityOut(BaseModel):
    target_user_id: int | None
    target_user_name: str | None
    normalization: str
    neighbors: list[CosineNeighborOut]


class LossPointOut(BaseModel):
    epoch: int
    rmse: float


class MFTopPredictionOut(BaseModel):
    movie_id: int
    slug: str
    title: str
    predicted_rating: float


class MatrixFactorizationOut(BaseModel):
    latent_factors: int
    regularization: float
    epochs: int
    observed_count: int
    rmse: float
    user_factors_shape: list[int]
    item_factors_shape: list[int]
    loss_history: list[LossPointOut]
    top_predicted_movies: list[MFTopPredictionOut]


class EigenSpectrumPointOut(BaseModel):
    component: str
    eigenvalue: float
    explained_variance_ratio: float
    cumulative_variance_ratio: float


class EigenInterpretationOut(BaseModel):
    component_index: int
    eigenvalue: float
    explained_variance_ratio: float
    cumulative_variance_ratio: float
    top_positive_labels: list[tuple[str, float]]
    top_negative_labels: list[tuple[str, float]]
    summary: str


class EigenAnalysisOut(BaseModel):
    matrix_type: str
    trace: float
    leading_eigenvalue: float
    condition_number: float | None
    top_k_variance: float
    max_eigen_residual: float
    spectrum: list[EigenSpectrumPointOut]
    interpretations: list[EigenInterpretationOut]


class SingularValuePointOut(BaseModel):
    index: int
    label: str
    value: float
    retained: bool


class SVDMovieProjectionOut(BaseModel):
    movie_id: int
    slug: str
    title: str
    genre: str
    x: float
    y: float


class SVDUserProjectionOut(BaseModel):
    user_id: int
    name: str
    handle: str
    x: float
    y: float


class SVDOut(BaseModel):
    rank_k: int
    effective_rank: int
    retained_energy_ratio: float
    reconstruction_rmse: float
    singular_values: list[SingularValuePointOut]
    movie_projections_2d: list[SVDMovieProjectionOut]
    user_projections_2d: list[SVDUserProjectionOut]


class PreferenceMovieMatchOut(BaseModel):
    movie_id: int
    slug: str
    title: str
    genres: list[str]
    dot_product: float
    match_percent: float


class PreferenceVectorSummaryOut(BaseModel):
    target_user_id: int | None
    target_user_name: str | None
    basis: list[str]
    explicit_weights: dict[str, float]
    raw_vector: list[float]
    norm: float
    unit_vector: list[float]
    effective_unit_vector: list[float]
    top_movie_matches: list[PreferenceMovieMatchOut]


class MathAnalysisParametersOut(BaseModel):
    latent_factors: int
    regularization: float
    normalization: str
    eigen_mode: str
    target_user_id: int | None


class MathAnalysisResponse(BaseModel):
    parameters: MathAnalysisParametersOut
    preference_vector: PreferenceVectorSummaryOut | None = None
    rating_matrix: RatingMatrixOut
    user_similarity_matrix: UserSimilarityMatrixOut
    cosine_similarity: CosineSimilarityOut
    matrix_factorization: MatrixFactorizationOut
    eigen_analysis: EigenAnalysisOut
    svd: SVDOut
