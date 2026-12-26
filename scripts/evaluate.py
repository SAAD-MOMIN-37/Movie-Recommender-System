"""Measure the recommender on film series, and compare it with the first version.

    python scripts/evaluate.py            # report
    python scripts/evaluate.py --search   # look for better weights, on the tuning half only

The question: given one film of a series, how many of the others are in its top five? Titles are never shown to the
model, so a series read from titles is an answer it has not seen. It is a narrow test: it says nothing about whether
people enjoy the picks, only whether films that belong together end up together.
"""

from __future__ import annotations

import json
import pickle
import sys
import zlib
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from recommender.features import FIELDS, load_films, series  # noqa: E402
from recommender.model import QUALITY, WEIGHTS, Recommender  # noqa: E402

films = load_films(ROOT)
groups = series(films)
queries = [(k, name) for name, group in groups.items() for k in group]
rows = np.array([k for k, _ in queries])
relevant = [set(groups[name]) - {k} for k, name in queries]
tuning = np.array([zlib.crc32(name.encode()) % 2 == 0 for _, name in queries])  # whole series fall on one side


def measure(scores: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Per query: share of the rest of the series in the top five, and whether any of it is there."""
    scores = scores.copy()
    scores[np.arange(len(rows)), rows] = -np.inf
    top = np.argsort(-scores, axis=1, kind="stable")[:, :5]
    hits = np.array([len(r & set(t)) for r, t in zip(relevant, top)])
    return hits / np.array([min(5, len(r)) for r in relevant]), hits > 0


def first_version() -> np.ndarray:
    with (ROOT / "similarity.pkl").open("rb") as fh:
        similarity = pickle.load(fh)
    with (ROOT / "movie_dict.pkl").open("rb") as fh:
        ids = list(pickle.load(fh)["movie_id"].values())
    at = {int(i): k for k, i in enumerate(ids)}
    order = [at[i] for i in films.id]
    return similarity[np.ix_([order[k] for k in rows], order)]


def main() -> None:
    rec = Recommender(ROOT)
    boost = 1 - QUALITY + QUALITY * rec.quality
    if "--search" in sys.argv:
        blocks = [rec.matrix[:, a:b] / np.sqrt(WEIGHTS[f]) for f, a, b in zip(FIELDS, rec.field_start, rec.field_start[1:])]
        sims = np.stack([(m[rows[tuning]] @ m.T).toarray() for m in blocks]).astype("f4")
        keep = np.flatnonzero(tuning)
        rng = np.random.default_rng(0)
        tried = []
        for w in rng.dirichlet(np.ones(5) * 1.5, 250):
            full = np.full((len(rows), len(films)), -1, "f4")
            full[keep] = np.tensordot(w.astype("f4"), sims, 1) * boost
            tried.append((measure(full)[0][tuning].mean(), w.round(2).tolist()))
        for score, w in sorted(tried, reverse=True)[:8]:
            print(f"{score:.3f}", dict(zip(FIELDS, w)))
        return

    now = (rec.matrix[rows] @ rec.matrix.T).toarray() * boost
    held_out = ~tuning
    result = {"films": len(films), "series": len(groups), "held_out_films": int(held_out.sum())}
    for name, scores in (("first", first_version()), ("now", now)):
        share, any_hit = measure(scores)
        result[name] = {"found": round(100 * share[held_out].mean(), 1), "any": round(100 * any_hit[held_out].mean(), 1),
                        "found_tuning": round(100 * share[tuning].mean(), 1)}
    share, _ = measure(now)
    # For the chart on the site: every held-out series, and for each of its films how many of the others were found.
    tested: dict[str, list] = {}
    for q in np.flatnonzero(held_out):
        others = min(5, len(relevant[q]))
        tested.setdefault(queries[q][1], []).append([int(rows[q]), round(share[q] * others), others])
    result["tested"] = [tested[name] for name in sorted(tested, key=lambda n: (-len(tested[n]), n))]
    (ROOT / "web" / "src" / "lib" / "evaluation.json").write_text(json.dumps(result, separators=(",", ":")) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in result.items() if k != "tested"}, indent=2))


if __name__ == "__main__":
    main()
