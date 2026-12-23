import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from recommender.model import Recommender  # noqa: E402
from recommender.web import create_app  # noqa: E402


@pytest.fixture(scope="session")
def rec():
    return Recommender(ROOT)


@pytest.fixture(scope="session")
def client(rec):
    return create_app(rec).test_client()


def test_avatar_recommendations_unchanged(client):
    body = client.get("/api/films/19995").get_json()
    assert body["title"] == "Avatar"
    assert [r["title"] for r in body["recommendations"]] == ["Aliens vs Predator: Requiem", "Aliens", "Falcon Rising", "Independence Day", "Titan A.E."]


def test_matches_original_ranking(rec):
    # The original app sorted enumerate(similarity[i]) descending and dropped the first entry.
    for k in range(0, len(rec.films), 97):
        original = sorted(enumerate(rec.similarity[k]), reverse=True, key=lambda x: x[1])[1:6]
        assert [j for j, _ in rec.recommend(k)] == [j for j, _ in original]


def test_static_catalog_in_sync(rec):
    path = ROOT / "web" / "public" / "data" / "catalog.json"
    if not path.exists():
        pytest.skip("static data not generated")
    catalog = json.loads(path.read_text(encoding="utf-8"))
    assert len(catalog) == len(rec.films)
    for k in range(0, len(catalog), 211):
        assert catalog[k]["i"] == rec.films[k].id
        assert [j for j, _ in catalog[k]["r"]] == [j for j, _ in rec.recommend(k)]


def test_search_and_errors(client, monkeypatch):
    assert client.get("/api/search?q=toy story").get_json()[0]["title"] == "Toy Story"
    assert client.get("/api/films/1").status_code == 404
    monkeypatch.delenv("OMDB_API_KEY", raising=False)
    assert client.get("/api/poster?id=19995").get_json() == {"poster": None}
    assert client.get("/api/poster?id=abc").get_json() == {"poster": None}
