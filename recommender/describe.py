"""Read a plain request such as "a funny 90s film with Jim Carrey" or "like Inception but romantic".

No language model: words are looked up in the genres, people, themes and plot words the films already have, so every
part of the reading can be shown to the person who asked. web/src/lib/describe.ts does the same in the browser, from
the lexicon and vocabulary in model.json; tests/test_api.py checks that they agree.
"""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass, field, replace
from pathlib import Path

from .features import FIELDS

LEXICON = json.loads((Path(__file__).parent / "lexicon.json").read_text(encoding="utf-8"))
MAX_WORDS = 40


@dataclass(frozen=True)
class Ask:
    liked: tuple[int, ...] = ()
    terms: tuple[int, ...] = ()
    genres: tuple[str, ...] = ()
    not_genres: tuple[str, ...] = ()
    people: tuple[tuple[int, ...], ...] = ()  # for each person, the terms that stand for them (as cast, as director)
    year_from: int = 0
    year_to: int = 9999
    max_runtime: int = 0
    min_rating: float = 0
    language: str = ""
    understood: tuple[tuple[str, str], ...] = field(default=(), compare=False)
    ignored: tuple[str, ...] = field(default=(), compare=False)

    @property
    def empty(self) -> bool:
        return not self.understood

    def without_genres(self) -> Ask:
        return replace(self, genres=())


def words(text: str) -> list[str]:
    text = unicodedata.normalize("NFKD", text.lower().replace("\u2019", "'"))
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.findall(r"[a-z0-9]+(?:'[a-z0-9]+)?", text)


class Reader:
    def __init__(self, titles: dict[str, int], votes: list[int], vocab: list[str], starts: list[int], term_films):
        """`titles` maps a folded title to its best-known film; `term_films(t)` lists the films that have term t."""
        self.titles, self.vocab = titles, vocab
        at = {name: range(a, b) for name, a, b in zip(FIELDS, starts, starts[1:])}
        self.story = {vocab[t]: t for t in at["story"]}
        self.genre = {vocab[t]: t for t in at["genres"]}
        self.themes: dict[str, int] = {}
        for t in at["keywords"]:
            self.themes.setdefault(" ".join(words(vocab[t])), t)
        self.people: dict[str, dict[str, int]] = {}
        fame: dict[str, int] = {}
        for role in ("cast", "director"):
            for t in at[role]:
                name = " ".join(words(vocab[t]))
                self.people.setdefault(name, {}).setdefault(role, t)
                fame[name] = fame.get(name, 0) + sum(votes[k] for k in term_films(t))
        self.surname: dict[str, str] = {}  # 'nolan' means the best known Nolan
        for name in sorted(self.people, key=lambda n: (-fame[n], n)):
            if " " in name and len(name.split(" ")[-1]) >= 4:
                self.surname.setdefault(name.split(" ")[-1], name)

    def read(self, text: str) -> Ask:
        w = words(text)[:MAX_WORDS]
        used = [False] * len(w)
        got: dict = {"liked": [], "terms": [], "genres": [], "not_genres": [], "people": []}
        said: list[tuple[str, str]] = []

        def phrase(i: int, n: int) -> str | None:
            return " ".join(w[i:i + n]) if i + n <= len(w) and not any(used[i:i + n]) else None

        def take(i: int, n: int) -> None:
            used[i:i + n] = [True] * n

        def add(key: str, value) -> bool:
            if value in got[key]:
                return False
            got[key].append(value)
            return True

        # Films to resemble: "like Alien", "similar to Up and Shrek".
        i = 0
        while i < len(w):
            j = i + 1 if w[i] == "like" else i + 2 if w[i:i + 2] == ["similar", "to"] else 0
            while j and len(got["liked"]) < 3:
                n = next((n for n in range(8, 0, -1) if (p := phrase(j, n)) and p.replace(" ", "").replace("'", "") in self.titles), 0)
                if not n:
                    break
                k = self.titles["".join(w[j:j + n]).replace("'", "")]
                if add("liked", k):
                    said.append(("like", str(k)))
                take(j, n)
                j = j + n + 1 if j + n < len(w) and w[j + n] in ("and", "or") else 0
            i += 1

        # Years and length.
        for i, t in enumerate(w):
            if used[i]:
                continue
            before = w[i - 1] if i else ""
            if m := re.fullmatch(r"(19|20)?(\d)0'?s", t):
                start = int(m[1] or (19 if int(m[2]) >= 2 else 20)) * 100 + int(m[2]) * 10
                got["year_from"], got["year_to"] = start, start + 9
                said.append(("when", f"{start}s"))
                take(i, 1)
            elif re.fullmatch(r"19\d\d|20[01]\d", t):
                year = int(t)
                if before == "before":
                    got["year_from"], got["year_to"] = 1, year - 1
                elif before in ("after", "since"):
                    got["year_from"], got["year_to"] = year + (before == "after"), 9998
                else:
                    got["year_from"] = got["year_to"] = year
                said.append(("when", f"{before} {t}" if before in ("before", "after", "since") else t))
                take(i, 1)
            elif re.fullmatch(r"\d{1,3}", t) and i + 1 < len(w) and re.fullmatch(r"min|mins|minutes?|hours?", w[i + 1]):
                minutes = int(t) * (60 if w[i + 1].startswith("hour") else 1)
                if minutes >= 30:
                    got["max_runtime"] = minutes
                    said.append(("length", f"up to {minutes} min"))
                    take(i, 2)

        # Genres, languages, "short" and "good".
        for i in range(len(w)):
            for n in (2, 1):
                p = phrase(i, n)
                if p is None:
                    continue
                back = i - 2 if i >= 2 and w[i - 1] in LEXICON["between"] else i - 1
                negated = back >= 0 and w[back] in LEXICON["negate"]
                genre, language = LEXICON["genres"].get(p), LEXICON["languages"].get(p)
                if genre and genre in self.genre:
                    if add("not_genres" if negated else "genres", genre):
                        said.append(("without" if negated else "genre", genre))
                    if not negated and self.genre[genre] not in got["terms"]:
                        got["terms"].append(self.genre[genre])
                if language and not negated:
                    got["language"] = language
                    said.append(("language", language))
                if p in LEXICON["short"] and not negated and "max_runtime" not in got:
                    got["max_runtime"] = 90
                    said.append(("length", "up to 90 min"))
                elif p in LEXICON["good"] and not negated:
                    if "min_rating" not in got:
                        said.append(("rating", "7 or more"))
                    got["min_rating"] = 7
                elif not genre and not (language and not negated):
                    continue
                take(i, n)
                break

        # People, by full name, or by surname after "by", "with" and the like.
        for i in range(len(w)):
            before = w[i - 1] if i else ""
            for n in (4, 3, 2, 1):
                p = phrase(i, n)
                if p is None:
                    continue
                name = p if n > 1 and p in self.people else None
                if n == 1 and before in ("by", "with", "from", "starring", "featuring", "directed"):
                    name = self.surname.get(p)
                if not name:
                    continue
                roles = self.people[name]
                only = roles["director"] if before == "by" and "director" in roles else None
                terms = (only,) if only is not None else tuple(roles.values())
                if add("people", terms):
                    said.append(("director" if only is not None else "person", self.vocab[terms[0]]))
                    got["terms"] += [t for t in terms if t not in got["terms"]]
                take(i, n)
                break

        # Themes, then plot words. A word can be both.
        free = [not u and t not in LEXICON["ignore"] for u, t in zip(used, w)]
        known = [False] * len(w)
        for n in (4, 3, 2, 1):
            for i in range(len(w)):
                p = phrase(i, n)
                if p is None or not free[i] or not free[i + n - 1] or any(known[i:i + n]):
                    continue
                form = next((f for f in (p, p + "s", p[:-1] if p.endswith("s") else p) if f in self.themes), None)
                if form is not None:
                    if self.themes[form] not in got["terms"]:
                        got["terms"].append(self.themes[form])
                        said.append(("about", self.vocab[self.themes[form]]))
                    known[i:i + n] = [True] * n
        ignored = []
        for i, t in enumerate(w):
            if not free[i]:
                continue
            if t in self.story:
                if self.story[t] not in got["terms"]:
                    got["terms"].append(self.story[t])
                    if not known[i]:
                        said.append(("about", t))
            elif not known[i]:
                ignored.append(t)
        return Ask(**{k: tuple(v) if isinstance(v, list) else v for k, v in got.items()}, understood=tuple(said), ignored=tuple(dict.fromkeys(ignored)))
