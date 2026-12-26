"""Write the JSON files the static website reads, from the same Recommender the API uses.

    python scripts/export_static.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from recommender.model import Recommender  # noqa: E402


def main() -> None:
    rec = Recommender(ROOT)
    data = ROOT / "web" / "public" / "data"
    data.mkdir(parents=True, exist_ok=True)
    # In "r", j is a position in this same list, which is how the site looks films up.
    catalog = [{"i": f.id, "t": f.title, "y": f.year, "g": f.genres, "v": f.rating, "rt": f.runtime,
                "r": [[j, round(s, 3)] for j, s in rec.recommend(k)]} for k, f in enumerate(rec.films)]
    dump = lambda obj, path: path.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")  # noqa: E731
    dump(catalog, data / "catalog.json")
    dump({str(f.id): f.overview for f in rec.films if f.overview}, data / "overviews.json")
    dump({str(f.id): [f.title, f.year] for f in rec.films}, ROOT / "web" / "functions" / "api" / "titles.json")
    print(f"Wrote {len(catalog)} films")


if __name__ == "__main__":
    main()
