"""Poster lookup through OMDb. The key comes from the environment and is never sent to the browser."""

from __future__ import annotations

import os

import requests

OMDB_URL = "https://www.omdbapi.com/"
POSTER_HOST = "https://m.media-amazon.com/"

_known: dict[tuple[str, str], str | None] = {}  # at most one entry per film in the collection


def poster_url(title: str, year: str) -> str | None:
    key = os.getenv("OMDB_API_KEY", "")
    if not key:
        return None
    if (title, year) not in _known:
        params = {"t": title, "apikey": key} | ({"y": year} if year else {})
        try:
            r = requests.get(OMDB_URL, params=params, timeout=5)
            r.raise_for_status()  # a used-up quota or a bad key is not an answer about this film
            data = r.json()
        except (requests.RequestException, ValueError):
            return None
        poster = data.get("Poster", "")
        _known[title, year] = poster if data.get("Response") == "True" and poster.startswith(POSTER_HOST) else None
    return _known[title, year]
