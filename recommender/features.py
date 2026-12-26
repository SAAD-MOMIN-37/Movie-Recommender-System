"""Turn the TMDB files into one row per film, and each kind of clue into its own set of vectors."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pandas as pd
from scipy.sparse import csr_matrix
from sklearn.feature_extraction.text import TfidfVectorizer

CAST = 5
FIELDS = ("story", "keywords", "genres", "cast", "director")


def _names(raw: str) -> list[str]:
    return [x["name"] for x in json.loads(raw) if x["name"].strip()] if isinstance(raw, str) else []


def load_films(data_dir: Path) -> pd.DataFrame:
    """One row per film, joined on the TMDB id.

    The notebook joined on title, which crossed the credits of films that share a name (Batman 1966 and 1989).
    """
    movies = pd.read_csv(data_dir / "tmdb_5000_movies.csv")
    credits = pd.read_csv(data_dir / "tmdb_5000_credits.csv").rename(columns={"movie_id": "id"})
    df = movies.merge(credits[["id", "cast", "crew"]], on="id", validate="one_to_one")
    df = df[df.overview.fillna("").str.strip() != ""].reset_index(drop=True)
    out = pd.DataFrame({"id": df.id.astype(int), "title": df.title.astype(str)})
    out["year"] = df.release_date.fillna("").str[:4]
    out["overview"] = df.overview.str.strip()
    out["tagline"] = df.tagline.fillna("")
    out["genres"] = df.genres.map(_names)
    out["keywords"] = df.keywords.map(_names)
    out["cast"] = df.cast.map(lambda raw: _names(raw)[:CAST])
    out["director"] = df.crew.map(lambda raw: [x["name"] for x in json.loads(raw) if x["job"] == "Director"])
    out["runtime"] = [int(r) if pd.notna(r) and r > 0 else None for r in df.runtime]
    out["runtime"] = out.runtime.astype(object).where(out.runtime.notna(), None)
    out["votes"] = df.vote_count.astype(int)
    out["vote_average"] = df.vote_average.astype(float)
    out["language"] = df.original_language
    return out


def load_pictures(data_dir: Path) -> dict[int, tuple[str, str]]:
    """TMDB's poster and backdrop names by film id, from scripts/fetch_posters.py. Empty when the file is not there."""
    path = data_dir / "tmdb_posters.csv"
    if not path.exists():
        return {}
    return {int(r.id): (r.poster, r.backdrop) for r in pd.read_csv(path, keep_default_na=False).itertuples()}


def vectors(films: pd.DataFrame) -> dict[str, tuple[csr_matrix, list[str]]]:
    """Unit-length TF-IDF vectors per field with their terms, so a dot product is a cosine similarity."""
    story = TfidfVectorizer(stop_words="english", sublinear_tf=True, min_df=2, max_df=0.2, ngram_range=(1, 2), token_pattern=r"\b[a-z0-9][a-z0-9']+")
    out = {"story": (story.fit_transform(films.overview + " " + films.tagline).tocsr(), list(story.get_feature_names_out()))}
    for name in FIELDS[1:]:
        whole = TfidfVectorizer(analyzer=lambda names: names, sublinear_tf=True)  # each name is one term, never split
        out[name] = (whole.fit_transform(films[name]).tocsr(), list(whole.get_feature_names_out()))
    return out


_NUMBERED = re.compile(r"\s+(?:part\s+)?(?:\d{1,2}|i{2,3}|iv|vi{0,3}|ix|x)$", re.I)


def series_key(title: str) -> str:
    """The name a film series shares, read from titles alone: 'Toy Story 3' and 'Toy Story' both give 'toy story'."""
    base = re.split(r":| - | and the | & the ", title, flags=re.I)[0].strip()
    return re.sub(r"^the ", "", _NUMBERED.sub("", base).lower()).strip()


def series(films: pd.DataFrame) -> dict[str, list[int]]:
    groups: dict[str, list[int]] = {}
    for k, title in enumerate(films.title):
        groups.setdefault(series_key(title), []).append(k)
    # Same exact title twice is usually a remake, not a series.
    return {s: g for s, g in groups.items() if len({films.title[k] for k in g}) > 1 and len(g) <= 25}
