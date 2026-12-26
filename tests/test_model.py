from pathlib import Path

import pytest

from recommender.features import load_films, series_key
from recommender.model import Filters

ROOT = Path(__file__).resolve().parent.parent


def titles(rec, picks):
    return [rec.films[p.index].title for p in picks]


def find(rec, title):
    return rec.search(title)[0]


def test_same_name_films_keep_their_own_credits():
    df = load_films(ROOT)
    assert df.id.is_unique
    batman = df[df.title == "Batman"].set_index("year")
    assert batman.loc["1989", "director"] == ["Tim Burton"]
    assert "Adam West" in batman.loc["1966", "cast"]


def test_series_key():
    assert series_key("Toy Story 3") == series_key("Toy Story") == "toy story"
    assert series_key("The Godfather: Part II") == series_key("The Godfather")
    assert series_key("Apollo 13") != series_key("Apollo 18 Moon")


def test_picks_and_reasons(rec):
    picks = rec.recommend(find(rec, "Toy Story"))
    assert titles(rec, picks)[:2] == ["Toy Story 2", "Toy Story 3"]
    assert "Tom Hanks" in picks[0].shared["cast"]
    assert picks[0].shared["director"] == ["John Lasseter"]
    for p in picks:
        assert sum(p.parts.values()) == pytest.approx(1, abs=0.01)


def test_mixing_two_films_needs_both(rec):
    pair = [find(rec, "Toy Story"), find(rec, "Alien")]
    picks = rec.recommend(pair)
    assert "Galaxy Quest" in titles(rec, picks)
    assert not {p.index for p in picks} & set(pair)


def test_filters(rec):
    k = find(rec, "Toy Story")
    f = Filters(genres=("Comedy",), year_from=2000, year_to=2009, max_runtime=100, min_rating=6, skip_series=True)
    picks = rec.recommend(k, 10, f)
    assert len(picks) == 10
    for p in picks:
        film = rec.films[p.index]
        assert "Comedy" in rec.all_genres[p.index] and 2000 <= int(film.year) <= 2009
        assert film.runtime <= 100 and film.rating >= 6 and film.series != "toy story"


def test_several_genres_and_languages_mean_any_of_them(rec):
    k = find(rec, "Toy Story")
    picks = rec.recommend(k, 40, Filters(genres=("Horror", "Western"), languages=("en", "ja")))
    got = [rec.all_genres[p.index] & {"Horror", "Western"} for p in picks]
    assert all(got) and {"Horror"} in got and {"Western"} in got
    assert all(rec.films[p.index].language in ("en", "ja") for p in picks)


def test_search(rec):
    first = lambda q: rec.films[rec.search(q)[0]].title  # noqa: E731
    assert first("toy story") == "Toy Story"
    assert first("spiderman") == "Spider-Man"
    assert first("incpetion") == "Inception"
    assert first("amelie") == "Amélie"
    assert rec.search("  ") == [] and rec.search("zzzzqqqq") == []


def ask(rec, text, top=5):
    a, picks, loosened = rec.describe(text, top)
    return dict(a.understood), titles(rec, picks), loosened


def test_describe_people_years_and_genres(rec):
    said, found, _ = ask(rec, "a funny 90s film with Jim Carrey")
    assert said == {"when": "1990s", "genre": "Comedy", "person": "Jim Carrey"}
    assert {"Liar Liar", "Dumb and Dumber"} <= set(found)
    said, found, _ = ask(rec, "crime by tarantino")
    assert said["director"] == "Quentin Tarantino" and "Pulp Fiction" in found


def test_describe_themes_languages_and_negation(rec):
    assert ask(rec, "a scary film set in space")[1][0] == "Alien"
    assert ask(rec, "anime about a witch")[1][0] == "Howl's Moving Castle"
    a, picks, _ = rec.describe("short animated film, not scary", 25)
    assert a.max_runtime == 90 and a.not_genres == ("Horror",)
    assert all("Horror" not in rec.all_genres[p.index] and rec.films[p.index].runtime <= 90 for p in picks)


def test_describe_like_a_film(rec):
    a, picks, _ = rec.describe("like Inception but romantic")
    assert rec.films[a.liked[0]].title == "Inception"
    assert picks and all("Romance" in rec.all_genres[p.index] for p in picks)


def test_describe_only_limits_gives_best_rated(rec):
    a, picks, _ = rec.describe("best french films")
    assert titles(rec, picks)[0] == "Amélie"


def test_describe_is_honest_about_what_it_missed(rec):
    a, picks, _ = rec.describe("qwxz blorf")
    assert a.empty and a.ignored == ("qwxz", "blorf") and picks == []
    assert rec.describe("")[1] == [] and rec.describe("x" * 5000)[1] == []


def test_compare_and_browse(rec):
    p = rec.compare(find(rec, "The Dark Knight"), find(rec, "The Prestige"))
    assert p.shared["director"] == ["Christopher Nolan"]
    hidden = rec.browse(Filters(genres=("Comedy",)), 10, "hidden")
    assert len(hidden) == 10 and all(rec.films[k].rating >= 7 and rec.films[k].votes <= 300 for k in hidden)
