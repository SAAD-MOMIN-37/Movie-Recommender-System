"""Write the files the website reads, from the same Recommender the API uses.

    python scripts/export_static.py

catalog.json    one record per film
overviews.json  plot summaries
backdrops.json  the wide picture behind a chosen film, by TMDB id
model.json      the terms, where each kind of clue starts, and the words describe.ts understands
model.bin       the sparse film matrix: uint32 row starts, uint16 term numbers, uint16 values
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from recommender.describe import LEXICON  # noqa: E402
from recommender.features import FIELDS  # noqa: E402
from recommender.model import QUALITY, REQUIRED, WEIGHTS, Recommender  # noqa: E402


def dump(obj, path: Path) -> None:
    path.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")


def main() -> None:
    rec = Recommender(ROOT)
    data = ROOT / "web" / "public" / "data"
    data.mkdir(parents=True, exist_ok=True)
    dump([{"i": f.id, "t": f.title, "y": f.year, "g": f.genres, "ag": sorted(rec.all_genres[k] - set(f.genres)), "v": f.rating,
           "rt": f.runtime, "n": f.votes, "q": f.quality, "l": f.language, "s": f.series, "p": f.poster} for k, f in enumerate(rec.films)],
         data / "catalog.json")
    dump({str(f.id): f.overview for f in rec.films}, data / "overviews.json")
    dump({str(f.id): f.backdrop for f in rec.films if f.backdrop}, data / "backdrops.json")
    dump({str(f.id): [f.title, f.year, *([f.poster] if f.poster else [])] for f in rec.films}, ROOT / "web" / "functions" / "api" / "titles.json")

    m = rec.matrix
    if m.shape[1] > 65535:
        raise SystemExit("Too many terms for uint16")
    dump({"films": m.shape[0], "entries": int(m.nnz), "scale": rec.scale, "quality": QUALITY, "required": REQUIRED,
          "fields": FIELDS, "weights": [WEIGHTS[f] for f in FIELDS], "lexicon": LEXICON,
          "starts": rec.field_start, "terms": rec.vocab}, data / "model.json")
    (data / "model.bin").write_bytes(m.indptr.astype("<u4").tobytes() + m.indices.astype("<u2").tobytes()
                                     + np.round(m.data / rec.scale).astype("<u2").tobytes())
    print(f"Wrote {len(rec.films)} films, {m.shape[1]} terms, {m.nnz} entries")


if __name__ == "__main__":
    main()
