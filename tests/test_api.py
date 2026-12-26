import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from recommender.features import FIELDS
from recommender.guard import Bucket
from recommender.web import create_app

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="module")
def client(rec):
    return TestClient(create_app(rec, rate_limit=0))


def test_film_and_recommend(client):
    body = client.get("/api/films/19995").json()
    assert body["title"] == "Avatar" and len(body["recommendations"]) == 5
    assert set(body["recommendations"][0]["matched_on"]) == set(FIELDS)
    got = client.get("/api/recommend?like=862,348&genre=Comedy&limit=3").json()
    assert len(got) == 3 and all("Comedy" in f["genres"] for f in got)


@pytest.mark.parametrize("path, status", [
    ("/api/recommend", 400), ("/api/recommend?like=1,2,3,4", 400), ("/api/recommend?like=abc", 400), ("/api/recommend?like=1", 404),
    ("/api/recommend?like=862&limit=99", 400), ("/api/films/1", 404), ("/api/describe?q=", 400), ("/api/browse?order=worst", 400),
    ("/api/compare?a=862&b=1", 404), ("/api/nothing", 404),
])
def test_errors_are_json(client, path, status):
    r = client.get(path)
    assert r.status_code == status and r.json()["error"]


def test_poster_without_a_key(client, monkeypatch):
    monkeypatch.delenv("OMDB_API_KEY", raising=False)
    for value in ("310706", "abc", "\u00b2", "9" * 40):  # the first is a film without a TMDB poster
        assert client.get("/api/poster", params={"id": value}).json() == {"poster": None}


def test_posters_come_from_tmdb(client, rec):
    named = [f for f in rec.films if f.poster]
    assert len(named) > 0.99 * len(rec.films)
    assert all(re.fullmatch(r"[A-Za-z0-9]{20,40}", name) for f in rec.films for name in (f.poster, f.backdrop) if name)
    assert client.get("/api/poster?id=424").json()["poster"].startswith("https://image.tmdb.org/t/p/w500/")  # Schindler's List
    site = json.loads((ROOT / "web/public/data/posters.json").read_text(encoding="utf-8"))
    assert site == [f.poster for f in rec.films]


def test_caching_and_headers(client):
    first = client.get("/api/search?q=alien")
    assert first.headers["cache-control"] == "public, max-age=3600" and first.headers["x-content-type-options"] == "nosniff"
    again = client.get("/api/search?q=alien", headers={"If-None-Match": first.headers["etag"]})
    assert again.status_code == 304 and not again.content
    assert client.get("/api/search?q=aliens").headers["etag"] != first.headers["etag"]
    assert "etag" not in client.get("/api/films/1").headers


def test_rate_limit(rec):
    limited = TestClient(create_app(rec, rate_limit=3))
    codes = [limited.get("/api/search?q=up").status_code for _ in range(5)]
    assert codes == [200, 200, 200, 429, 429]
    assert int(limited.get("/api/search?q=up").headers["retry-after"]) >= 1
    assert limited.get("/health").status_code == 200


def test_bucket_refills():
    now = [0.0]
    b = Bucket(60, clock=lambda: now[0])
    assert all(b.wait("a") == 0 for _ in range(60)) and b.wait("a") > 0
    assert b.wait("b") == 0
    now[0] = 1.0
    assert b.wait("a") == 0 and b.wait("a") > 0


def test_site_never_serves_files_outside_the_build(client):
    for path in ("/..%2f..%2fapp.py", "/%2e%2e/%2e%2e/requirements.txt"):
        assert "uvicorn" not in client.get(path).text


def test_documentation(client):
    paths = client.get("/api/openapi.json").json()["paths"]
    assert {"/api/recommend", "/api/describe", "/api/compare", "/api/browse"} <= set(paths)
    assert client.get("/api/docs").status_code == 200


def runs_typescript():
    node = shutil.which("node")
    if not node:
        return False
    major, minor = subprocess.run([node, "--version"], capture_output=True, text=True).stdout.strip("v\n").split(".")[:2]
    return (int(major), int(minor)) >= (23, 6)


def on_the_edge(paths: list[str]) -> list:
    out = subprocess.run(["node", str(ROOT / "tests" / "edge_check.mjs")], input=json.dumps(paths), capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(out.stdout)


@pytest.mark.skipif(not runs_typescript(), reason="needs Node 23.6 or later to run TypeScript directly")
def test_film_list_unpacks_to_the_same_films(rec):
    assert on_the_edge(["films"])[0] == [
        {"i": f.id, "t": f.title, "y": f.year, "g": f.genres, "ag": sorted(rec.all_genres[k] - set(f.genres)), "v": f.rating,
         "rt": f.runtime, "n": f.votes, "q": f.quality, "l": f.language, "s": f.series} for k, f in enumerate(rec.films)]


@pytest.mark.skipif(not runs_typescript(), reason="needs Node 23.6 or later to run TypeScript directly")
def test_edge_limit_matches_the_python_one():
    calls = [(i * 0.25, "a" if i % 5 else "b") for i in range(200)] + [(500, "a"), (500, "a")]
    given = {
        "calls": calls, "perMinute": 60, "settings": [None, "", "30", "0", "lots"],
        "addresses": ["203.0.113.9", "2001:db8:0:1::5", "2001:0DB8::1:9:9:9:9", "2001:db8:0:2::5", "::1", None],
    }
    run = subprocess.run([shutil.which("node"), str(ROOT / "tests" / "limit_check.mjs"), json.dumps(given)], capture_output=True, text=True, check=True)
    edge = json.loads(run.stdout)
    now = [0.0]
    bucket = Bucket(60, clock=lambda: now[0])
    waits = []
    for now[0], caller in calls:
        waits.append(bucket.wait(caller))
    assert edge["waits"] == pytest.approx(waits, abs=1e-6)
    assert any(waits) and waits[-1] == 0
    assert edge["callers"] == ["203.0.113.9", "2001:db8:0:1", "2001:db8:0:1", "2001:db8:0:2", "0:0:0:0", "?"]
    assert edge["allowances"] == [120, 120, 30, 0, 120] and edge["off"] == 0


REQUESTS = [
    "a scary film set in space", "funny 90s movie with Jim Carrey", "like Inception but romantic", "like Alien and Shrek", "crime by tarantino",
    "best french films", "a heist in las vegas", "korean revenge thriller", "anime about a witch", "short animated film, not scary",
    "robots with feelings", "best war movie before 1990", "qwxz blorf", "time travel comedy", "zombie romance western musical horror",
    "Amélie", "similar to Up and Wall-E under 2 hours", "a boy and his dog", "80s action since 1985", "constructor toString", "with clint eastwood",
    "it\u2019s about dreams by nolan", "not a comedy, no horror", "films under 100 minutes", "1999", "love stories in paris",
]


def assert_close(ours, theirs, where):
    if isinstance(ours, dict):
        assert set(ours) == set(theirs), where
        for k in ours:
            assert_close(ours[k], theirs[k], f"{where}.{k}")
    elif isinstance(ours, list):
        assert len(ours) == len(theirs), where
        for i, (a, b) in enumerate(zip(ours, theirs)):
            assert_close(a, b, f"{where}[{i}]")
    elif isinstance(ours, float) or isinstance(theirs, float):
        assert theirs == pytest.approx(ours, abs=2e-3), where
    else:
        assert ours == theirs, where


@pytest.mark.skipif(not runs_typescript(), reason="needs Node 23.6 or later to run TypeScript directly")
def test_edge_api_gives_the_same_answers(client, rec):
    from urllib.parse import quote
    ids = [f.id for f in rec.films]
    paths = [f"/api/recommend?like={ids[k]}" for k in range(0, len(ids), 48)]
    paths += [f"/api/recommend?like={ids[k]},{ids[(k * 7 + 13) % len(ids)]}&genre=Drama&from=1990&to=1999&skip_series=1" for k in range(0, len(ids), 160)]
    paths += [f"/api/compare?a={ids[k]}&b={ids[(k * 3 + 5) % len(ids)]}" for k in range(0, len(ids), 160)]
    paths += [f"/api/describe?q={quote(q)}" for q in REQUESTS]
    paths += [f"/api/search?q={quote(q)}" for q in ("toy story", "spiderman", "incpetion", "the", "AMÉLIE", "8")]
    paths += ["/api/films/862", "/api/browse?genre=Comedy", "/api/browse?genre=Horror,%20Western&language=fr,ja&limit=25", "/api/recommend?like=862&genre=Horror,Crime,&limit=25", "/api/describe?q=heist&genre=Comedy,Drama&language=en,fr", "/api/browse?genre=,",
              "/api/browse?order=hidden&language=fr&max_runtime=100"]
    paths += ["/api/recommend", "/api/recommend?like=1", "/api/recommend?like=862&limit=0", "/api/describe?q=", "/api/films/1", "/api/nothing"]
    for path, theirs in zip(paths, on_the_edge(paths), strict=True):
        ours = client.get(path)
        assert ours.status_code == theirs["status"], path
        if ours.status_code == 200:
            assert_close(ours.json(), theirs["body"], path)
