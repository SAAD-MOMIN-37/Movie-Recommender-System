"""TF-IDF + cosine-similarity recommender built in the notebook, loaded once."""

from __future__ import annotations

import json
import pickle
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

TOP_K = 5


@dataclass(frozen=True)
class Film:
    id: int
    title: str
    year: str
    genres: list[str]
    rating: float | None
    runtime: int | None
    overview: str


class Recommender:
    def __init__(self, data_dir: Path):
        with (data_dir / "movie_dict.pkl").open("rb") as fh:
            movies = pd.DataFrame(pickle.load(fh)).reset_index(drop=True)
        with (data_dir / "similarity.pkl").open("rb") as fh:
            self.similarity: np.ndarray = pickle.load(fh)  # (n, n) cosine similarities from the notebook
        meta = pd.read_csv(data_dir / "tmdb_5000_movies.csv").set_index("id")
        self.films: list[Film] = [self._film(int(r.movie_id), str(r.title), meta) for r in movies.itertuples()]
        self.index_of = {f.id: k for k, f in enumerate(self.films)}
        self.by_title: dict[str, int] = {}
        for k, f in enumerate(self.films):
            self.by_title.setdefault(f.title.lower(), k)

    @staticmethod
    def _film(movie_id: int, title: str, meta: pd.DataFrame) -> Film:
        if movie_id not in meta.index:
            return Film(movie_id, title, "", [], None, None, "")
        r = meta.loc[movie_id]
        date = r.release_date if isinstance(r.release_date, str) else ""
        runtime = int(r.runtime) if pd.notna(r.runtime) and r.runtime > 0 else None
        rating = round(float(r.vote_average), 1) if r.vote_count >= 20 else None  # too few votes to mean much
        overview = r.overview if isinstance(r.overview, str) else ""
        return Film(movie_id, title, date[:4], [g["name"] for g in json.loads(r.genres)][:3], rating, runtime, overview)

    def recommend(self, k: int, top: int = TOP_K) -> list[tuple[int, float]]:
        """Indices and scores of the most similar films, best first, excluding the film itself.

        A stable sort keeps ties in catalogue order, which is what the original sorted(enumerate(...)) did.
        """
        scores = self.similarity[k]
        order = np.argsort(-scores, kind="stable")
        return [(int(j), float(scores[j])) for j in order if j != k][:top]

    def search(self, query: str, limit: int = 8) -> list[int]:
        """Exact title first, then titles starting with the query, then titles containing it."""
        q = query.strip().lower()
        if not q:
            return []
        ranked = []
        for k, f in enumerate(self.films):
            t = f.title.lower()
            if q in t:
                ranked.append((0 if t == q else 1 if t.startswith(q) else 2, k))
        return [k for _, k in sorted(ranked)[:limit]]
