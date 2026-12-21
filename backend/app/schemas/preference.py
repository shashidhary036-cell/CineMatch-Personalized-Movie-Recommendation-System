from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class PreferenceUpdate(BaseModel):
    selected_genres: list[str] = Field(default_factory=list)
    genre_weights: dict[str, int] = Field(default_factory=dict)
    preferred_decades: list[str] = Field(default_factory=list)
    moods: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=list)

    @field_validator("genre_weights")
    @classmethod
    def validate_weights(cls, weights: dict[str, int]) -> dict[str, int]:
        for genre, weight in weights.items():
            if not isinstance(weight, int) or weight < 0 or weight > 10:
                raise ValueError(f"Weight for '{genre}' must be an integer between 0 and 10.")
        return weights


class PreferenceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    selected_genres: list[str]
    genre_weights: dict[str, int]
    preferred_decades: list[str]
    moods: list[str]
    languages: list[str]
    updated_at: datetime
