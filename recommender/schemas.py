"""What the API returns. FastAPI turns these into the documentation at /api/docs."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

Clue = Literal["story", "keywords", "genres", "cast", "director"]


class Film(BaseModel):
    id: int = Field(description="TMDB id", examples=[862])
    title: str = Field(examples=["Toy Story"])
    year: str
    genres: list[str]
    rating: float | None = Field(description="TMDB rating out of 10, or null with fewer than 20 votes")
    runtime: int | None = Field(description="Minutes")


class Pick(Film):
    similarity: float = Field(description="0 for nothing in common, 1 for identical")
    matched_on: dict[Clue, float] = Field(description="Share of the match that came from each kind of clue")
    in_common: dict[Clue, list[str]] = Field(description="Up to three names or words per kind of clue, strongest first")


class FilmDetail(Film):
    overview: str
    recommendations: list[Pick]


class Understood(BaseModel):
    kind: Literal["like", "when", "length", "genre", "without", "language", "rating", "person", "director", "about"]
    text: str


class Described(BaseModel):
    understood: list[Understood] = Field(description="How the request was read")
    ignored: list[str] = Field(description="Words that matched nothing in the collection")
    loosened: bool = Field(description="True if nothing had all the genres, so they were only preferred")
    recommendations: list[Pick]


class Comparison(BaseModel):
    a: Film
    b: Film
    similarity: float
    matched_on: dict[Clue, float]
    in_common: dict[Clue, list[str]]


class Poster(BaseModel):
    poster: str | None


class Health(BaseModel):
    status: Literal["ok"]
    films: int
    model: str = Field(description="Changes whenever the recommendations can change")


class Error(BaseModel):
    error: str
