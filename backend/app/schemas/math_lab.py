"""Pydantic request/response schemas for interactive CineMatch Maths Lab experiments."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class PreferenceVectorExperimentRequest(BaseModel):
    genre_weights: dict[str, float] = Field(..., description="Map of genre names to weights in [0, 10]")
    compare_weights: dict[str, float] | None = Field(
        default=None, description="Optional second user weight map for vector comparison"
    )
    simulated_movie_title: str | None = Field(default=None, max_length=120)
    simulated_movie_genres: list[str] | None = Field(default=None)
    simulated_rating: float | None = Field(default=None, ge=1.0, le=5.0)


class RatingMatrixExperimentRequest(BaseModel):
    users: list[str] = Field(..., min_length=1, max_length=12)
    movies: list[str] = Field(..., min_length=1, max_length=15)
    matrix: list[list[float | None]] = Field(..., min_length=1, max_length=12)


class CosineSimilarityExperimentRequest(BaseModel):
    vector_a: list[float] = Field(..., min_length=1, max_length=20)
    vector_b: list[float] = Field(..., min_length=1, max_length=20)
    labels: list[str] | None = Field(default=None)


class MatrixFactorizationExperimentRequest(BaseModel):
    users: list[str] = Field(..., min_length=2, max_length=10)
    movies: list[str] = Field(..., min_length=2, max_length=12)
    matrix: list[list[float | None]] = Field(..., min_length=2, max_length=10)
    latent_factors: int = Field(default=2, ge=1, le=6)
    regularization: float = Field(default=0.05, ge=0.0, le=1.0)
    epochs: int = Field(default=120, ge=10, le=300)


class EigenvalueExperimentRequest(BaseModel):
    matrix: list[list[float]] = Field(..., min_length=2, max_length=8)


class SVDExperimentRequest(BaseModel):
    matrix: list[list[float]] = Field(..., min_length=2, max_length=10)
    rank_k: int = Field(default=2, ge=1, le=10)


class ExperimentResponse(BaseModel):
    experiment: str
    mode: str = "interactive_sandbox"
    result: dict[str, Any]
