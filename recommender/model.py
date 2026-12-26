"""Content-based recommender: five kinds of clue per film, weighted, compared by cosine similarity.

The same matrix is exported for the website (scripts/export_static.py), where web/src/lib/engine.ts scores it in the
browser. Keep `scores` here and `rank` there in step; tests/test_app.py checks that they agree.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix, hstack

from .describe import Ask, Reader
from .features import FIELDS, load_films, load_pictures, series_key, vectors

TOP_K = 5
MAX_LIKED = 3

# Chosen by scripts/evaluate.py --search on half of the film series; the other half is only used to report the result.
WEIGHTS = {"story": 0.42, "keywords": 0.21, "genres": 0.13, "cast": 0.20, "director": 0.04}

# Well-rated films win near-ties: the best can gain at most this share of their score over the worst.
QUALITY = 0.15

# In a described search, genres and people are already required, so they count for less than what is left to match.
REQUIRED = 0.3


@dataclass(frozen=True)
class Film:
    id: int
    title: str
    year: str
    genres: list[str]
    rating: float | None
    runtime: int | None
    overview: str
    votes: int
    quality: float
    language: str
    series: str
    poster: str = ""  # picture names on TMDB, or empty
    backdrop: str = ""


@dataclass(frozen=True)
class Filters:
    """A film fits if it has any of the genres and any of the languages. Empty means all."""
    genres: tuple[str, ...] = ()
    year_from: int = 0
    year_to: int = 9999
    max_runtime: int = 0
    min_rating: float = 0
    languages: tuple[str, ...] = ()
    skip_series: bool = False


@dataclass(frozen=True)
class Pick:
    index: int
    similarity: float
    parts: dict[str, float] = field(default_factory=dict)  # how much of the similarity each kind of clue gave
    shared: dict[str, list[str]] = field(default_factory=dict)  # the names and words in common, strongest first


def fold(text: str) -> str:
    """Lower case, no accents, punctuation or spaces: 'Spider-Man' and 'spiderman' become the same."""
    text = unicodedata.normalize("NFKD", text.lower())
    return re.sub(r"[^\w]|_", "", "".join(c for c in text if not unicodedata.combining(c)))


def _trigrams(s: str) -> set[str]:
    s = f"  {s} "
    return {s[i:i + 3] for i in range(len(s) - 2)}


class Recommender:
    def __init__(self, data_dir: Path):
        df = load_films(data_dir)
        # A rating from a handful of votes is pulled towards the average film (6.1).
        steady = (df.votes * df.vote_average + 150 * 6.1) / (df.votes + 150)
        quality = ((steady - 5) / 3).clip(0, 1).round(3)
        pictures = load_pictures(data_dir)
        self.films = [
            Film(int(r.id), r.title, r.year, r.genres[:3], round(r.vote_average, 1) if r.votes >= 20 else None, r.runtime,
                 r.overview, int(r.votes), float(q), r.language, series_key(r.title), *pictures.get(int(r.id), ("", "")))
            for r, q in zip(df.itertuples(), quality)
        ]
        self.all_genres = [set(g) for g in df.genres]
        self.quality = quality.to_numpy()
        self.index_of = {f.id: k for k, f in enumerate(self.films)}
        self.folded = [fold(f.title) for f in self.films]

        blocks, self.vocab, self.field_start = [], [], [0]
        for name, (matrix, terms) in vectors(df).items():
            shared = np.flatnonzero(matrix.getnnz(axis=0) > 1)  # a term only one film has cannot match anything
            blocks.append(matrix[:, shared] * np.sqrt(WEIGHTS[name]))
            self.vocab += [terms[j] for j in shared]
            self.field_start.append(len(self.vocab))
        self.matrix: csr_matrix = hstack(blocks).tocsr()
        self.matrix.sort_indices()
        # Stored on the website as 16-bit numbers, so use the same steps here and both rank alike.
        self.scale = float(self.matrix.data.max()) / 65535
        self.matrix.data = np.round(self.matrix.data / self.scale) * self.scale

        columns = self.matrix.tocsc()
        self.rarity = np.log((1 + len(self.films)) / (1 + np.diff(columns.indptr))) + 1  # the usual inverse document frequency
        titles: dict[str, int] = {}
        for k in sorted(range(len(self.films)), key=lambda k: (-self.films[k].votes, k)):
            titles.setdefault(self.folded[k], k)
        self.reader = Reader(titles, [f.votes for f in self.films], self.vocab, self.field_start,
                             lambda t: columns.indices[columns.indptr[t]:columns.indptr[t + 1]])

    def similarity(self, liked: list[int]) -> np.ndarray:
        """How close every film is to the liked ones.

        With several liked films, half is the average and half the weakest match, so a film has to resemble all of
        them rather than just one.
        """
        each = (self.matrix @ self.matrix[liked].T).toarray()
        return (each.mean(axis=1) + each.min(axis=1)) / 2

    def scores(self, liked: list[int]) -> tuple[np.ndarray, np.ndarray]:
        """Ranking score and plain similarity of every film to the liked ones."""
        similarity = self.similarity(liked)
        return similarity * (1 - QUALITY + QUALITY * self.quality), similarity

    def _passes(self, k: int, f: Filters, liked_series: set[str]) -> bool:
        film = self.films[k]
        year = int(film.year or 0)
        return (
            (not f.genres or not self.all_genres[k].isdisjoint(f.genres))
            and ((f.year_from == 0 and f.year_to == 9999) or f.year_from <= year <= f.year_to)
            and (not f.max_runtime or (film.runtime is not None and film.runtime <= f.max_runtime))
            and (not f.min_rating or (film.rating is not None and film.rating >= f.min_rating))
            and (not f.languages or film.language in f.languages)
            and not (f.skip_series and film.series in liked_series)
        )

    def recommend(self, liked: int | list[int], top: int = TOP_K, filters: Filters = Filters()) -> list[Pick]:
        """The best matches, best first. Films with nothing in common are never returned."""
        liked = [liked] if isinstance(liked, int) else list(dict.fromkeys(liked))
        ranking, similarity = self.scores(liked)
        series = {self.films[k].series for k in liked}
        query = np.asarray(self.matrix[liked].mean(axis=0)).ravel()
        return self._best(ranking, similarity, query, top, lambda j: j not in liked and self._passes(j, filters, series))

    def _best(self, ranking, similarity, query, top: int, keep) -> list[Pick]:
        picks: list[Pick] = []
        ranking = np.floor(ranking * 1e9 + 0.5)  # so a tie is a tie, whatever order the sums were done in
        for j in np.argsort(-ranking, kind="stable"):
            if len(picks) == top or ranking[j] <= 0:
                break
            if keep(j):
                picks.append(Pick(int(j), float(similarity[j]), *self._explain(query, int(j))))
        return picks

    def _explain(self, query: np.ndarray, j: int) -> tuple[dict[str, float], dict[str, list[str]]]:
        """What the query and film j have in common, by kind of clue."""
        common = query * self.matrix[[j]].toarray().ravel()
        total = common.sum()
        parts, shared = {}, {}
        for name, a, b in zip(FIELDS, self.field_start, self.field_start[1:]):
            block = common[a:b]
            parts[name] = round(float(block.sum() / total), 3) if total else 0.0
            best = np.argsort(-block, kind="stable")[:3]
            shared[name] = [self.vocab[a + t] for t in best if block[t] > 0]
        return parts, shared

    def describe(self, text: str, top: int = TOP_K, filters: Filters = Filters()) -> tuple[Ask, list[Pick], bool]:
        """Picks for a plain request, how it was read, and whether the genres had to be loosened to find anything."""
        ask = self.reader.read(text)
        if ask.empty:
            return ask, [], False
        liked = list(ask.liked)
        series = {self.films[k].series for k in liked}

        def fits(j: int, a: Ask) -> bool:
            has = self.all_genres[j]
            row = self.matrix.indices[self.matrix.indptr[j]:self.matrix.indptr[j + 1]]
            return (
                j not in liked and has.issuperset(a.genres) and not has.intersection(a.not_genres)
                and self._passes(j, Filters((), a.year_from, a.year_to, a.max_runtime, a.min_rating, (a.language,) if a.language else ()), set())
                and self._passes(j, filters, series)
                and all(any(t in row for t in person) for person in a.people)
            )

        picks = self._best(*self._ask_scores(ask), top, lambda j: fits(j, ask))
        if picks or not ask.genres:
            return ask, picks, False
        loose = ask.without_genres()
        picks = self._best(*self._ask_scores(loose), top, lambda j: fits(j, loose))
        return ask, picks, bool(picks)

    def _ask_scores(self, ask: Ask) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Ranking, similarity and the query behind them for a described search."""
        genre_a, genre_b = self.field_start[2], self.field_start[3]
        required = {t for person in ask.people for t in person} | ({t for t in ask.terms if genre_a <= t < genre_b} if ask.genres else set())
        free = [t for t in ask.terms if t not in required]
        factor = 0.0 if ask.liked else REQUIRED if free else 1.0
        query, wanted = np.zeros(len(self.vocab)), 0.0
        for name, a, b in zip(FIELDS, self.field_start, self.field_start[1:]):
            terms = [t for t in ask.terms if a <= t < b]
            if terms:
                weight = WEIGHTS[name] * (factor if terms[0] in required else 1)
                query[terms] = self.rarity[terms] / np.sqrt((self.rarity[terms] ** 2).sum()) * np.sqrt(weight)
                wanted += weight
        parts = []
        if ask.liked:
            liked = list(ask.liked)
            parts.append((self.similarity(liked), np.asarray(self.matrix[liked].mean(axis=0)).ravel()))
        if wanted:
            query /= np.sqrt(wanted)
            parts.append((self.matrix @ query, query))
        if not parts:  # only limits, such as "best 90s films": the best rated that fit
            return self.quality + 1e-9, np.zeros(len(self.films)), query
        similarity = sum(p[0] for p in parts) / len(parts)
        return similarity * (1 - QUALITY + QUALITY * self.quality), similarity, sum(p[1] for p in parts) / len(parts)

    def compare(self, a: int, b: int) -> Pick:
        """How close two films are, and what they share."""
        return Pick(b, float(self.similarity([a])[b]), *self._explain(self.matrix[[a]].toarray().ravel(), b))

    def browse(self, filters: Filters, top: int, order: str = "best") -> list[int]:
        """Films that fit the filters: the best rated, or well rated ones that few people have rated ("hidden")."""
        fits = [k for k in range(len(self.films)) if self._passes(k, filters, set())]
        if order == "hidden":
            fits = [k for k in fits if 30 <= self.films[k].votes <= 300 and (self.films[k].rating or 0) >= 7]
            return sorted(fits, key=lambda k: (-self.films[k].rating, -self.films[k].votes, k))[:top]
        return sorted(fits, key=lambda k: (-self.films[k].quality, -self.films[k].votes, k))[:top]

    def search(self, query: str, limit: int = 8) -> list[int]:
        """Exact title, then titles starting with the query, then containing it, then close spellings.

        Better-known films come first within each group.
        """
        q = fold(query)
        if not q:
            return []
        found = [(0 if t == q else 1 if t.startswith(q) else 2, -self.films[k].votes, k) for k, t in enumerate(self.folded) if q in t]
        if not found and len(q) >= 4:
            grams = _trigrams(q)
            for k, t in enumerate(self.folded):
                other = _trigrams(t)
                close = 2 * len(grams & other) / (len(grams) + len(other))
                if close >= 0.4:
                    found.append((3 - close, -self.films[k].votes, k))
        return [k for *_, k in sorted(found)[:limit]]
