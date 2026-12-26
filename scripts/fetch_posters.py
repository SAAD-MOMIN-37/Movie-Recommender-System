"""Find each film's poster and backdrop on TMDB and write tmdb_posters.csv.

The addresses come from an open copy of TMDB's film list on Hugging Face, looked up by TMDB id, so no key is needed.
An address is kept only if the title or year agrees with ours and TMDB still serves the picture.

    python scripts/fetch_posters.py
"""

from __future__ import annotations

import csv
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from recommender.features import load_films  # noqa: E402

ROWS = "https://datasets-server.huggingface.co/filter"
DATASET = "ada-datadruids/full_tmdb_movies_dataset"
IMAGES = "https://image.tmdb.org/t/p"
PATH = re.compile(r"/([A-Za-z0-9]{20,40})\.jpg")
web = requests.Session()
web.mount("https://", requests.adapters.HTTPAdapter(pool_maxsize=24, max_retries=2))


def rows(ids: list[int]) -> list[dict]:
    where = " OR ".join(f'"id"={i}' for i in ids)
    for wait in (2, 5, 15, 30, 0):
        r = web.get(ROWS, params={"dataset": DATASET, "config": "default", "split": "train", "where": where, "length": 100}, timeout=60)
        if r.ok:
            return [x["row"] for x in r.json()["rows"]]
        time.sleep(wait)
    r.raise_for_status()
    return []


def plain(title: str) -> str:
    return re.sub(r"\W+", "", title.casefold())


def served(size: str, name: str) -> bool:
    try:
        return web.head(f"{IMAGES}/{size}/{name}.jpg", timeout=20).ok
    except requests.RequestException:
        return False


def main() -> None:
    films = {f.id: f for f in load_films(ROOT).itertuples()}
    ids = list(films)
    with ThreadPoolExecutor(3) as pool:
        found = [r for batch in pool.map(rows, [ids[i:i + 80] for i in range(0, len(ids), 80)]) for r in batch]
    kept: dict[int, list[str]] = {}
    for r in found:
        f = films[r["id"]]
        same = plain(f.title) in (plain(r.get("title") or ""), plain(r.get("original_title") or "")) or (f.year and f.year == str(r.get("release_date") or "")[:4])
        if same:
            names = [PATH.fullmatch(r.get(k) or "") for k in ("poster_path", "backdrop_path")]
            kept[f.id] = [m[1] if m else "" for m in names]
    with ThreadPoolExecutor(20) as pool:
        posters = list(pool.map(lambda v: not v[0] or served("w92", v[0]), kept.values()))
        backdrops = list(pool.map(lambda v: not v[1] or served("w300", v[1]), kept.values()))
    gone = [posters.count(False), backdrops.count(False)]
    for v, p, b in zip(kept.values(), posters, backdrops):
        v[0], v[1] = v[0] if p else "", v[1] if b else ""
    with open(ROOT / "tmdb_posters.csv", "w", newline="", encoding="utf-8") as out:
        w = csv.writer(out, lineterminator="\n")
        w.writerow(["id", "poster", "backdrop"])
        w.writerows([i, *kept[i]] for i in sorted(kept) if any(kept[i]))
    print(f"{len(films)} films, {len(found)} found, {len(kept)} agree, {gone} pictures gone; "
          f"{sum(bool(v[0]) for v in kept.values())} posters, {sum(bool(v[1]) for v in kept.values())} backdrops")
    missing = sorted((f for f in films.values() if not kept.get(f.id, [""])[0]), key=lambda f: -f.votes) if hasattr(f, "votes") else []
    print("best known without a poster:", [f"{f.title} ({f.year})" for f in missing[:12]])


if __name__ == "__main__":
    main()
