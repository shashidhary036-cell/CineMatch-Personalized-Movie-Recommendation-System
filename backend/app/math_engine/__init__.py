"""Linear Algebra Recommendation Engine for CineMatch.

Modules:
1. preference_vectors  — User preference vector encoding & comparison
2. rating_matrix       — User-Item Rating Matrix construction (Pandas / NumPy)
3. cosine_similarity   — User-user, item-item cosine similarity & CF prediction
4. matrix_factorization — Regularized latent factor model with bias terms
5. eigen_analysis      — Symmetric Gram/covariance eigendecomposition (`eigh`)
6. svd_engine          — NumPy truncated SVD dimensionality reduction
7. recommender         — Adaptive hybrid recommendation engine
"""

from app.math_engine.cosine_similarity import (
    SimilarUser,
    compute_cosine_similarity_matrix,
    compute_movie_similarity_matrix,
    compute_user_similarity_matrix,
    find_similar_users,
    predict_item_based_similarity,
    predict_user_based_cf,
)
from app.math_engine.eigen_analysis import (
    ComponentInterpretation,
    EigenAnalysisResult,
    analyze_eigen_spectrum,
)
from app.math_engine.matrix_factorization import (
    MatrixFactorizationResult,
    fit_matrix_factorization,
)
from app.math_engine.preference_vectors import (
    CANONICAL_GENRES,
    PreferenceComparison,
    build_genre_basis,
    build_movie_genre_matrix,
    build_preference_similarity_matrix,
    build_user_preference_vector,
    compare_preference_vectors,
    l2_normalize,
    score_movies_by_preference,
    update_preference_vector_from_interactions,
)
from app.math_engine.rating_matrix import (
    RatingMatrixData,
    build_rating_matrix,
    build_rating_matrix_from_db,
)
from app.math_engine.recommender import (
    MovieInput,
    RecommendationItem,
    RecommendationOutput,
    UserPreferenceInput,
    generate_recommendations,
)
from app.math_engine.svd_engine import SVDResult, compute_svd

__all__ = [
    "CANONICAL_GENRES",
    "PreferenceComparison",
    "build_genre_basis",
    "build_movie_genre_matrix",
    "build_preference_similarity_matrix",
    "build_user_preference_vector",
    "compare_preference_vectors",
    "l2_normalize",
    "score_movies_by_preference",
    "update_preference_vector_from_interactions",
    "RatingMatrixData",
    "build_rating_matrix",
    "build_rating_matrix_from_db",
    "SimilarUser",
    "compute_cosine_similarity_matrix",
    "compute_movie_similarity_matrix",
    "compute_user_similarity_matrix",
    "find_similar_users",
    "predict_item_based_similarity",
    "predict_user_based_cf",
    "MatrixFactorizationResult",
    "fit_matrix_factorization",
    "ComponentInterpretation",
    "EigenAnalysisResult",
    "analyze_eigen_spectrum",
    "SVDResult",
    "compute_svd",
    "MovieInput",
    "UserPreferenceInput",
    "RecommendationItem",
    "RecommendationOutput",
    "generate_recommendations",
]
