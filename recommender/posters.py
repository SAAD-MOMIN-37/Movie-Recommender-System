"""Poster lookup through OMDb. The key comes from the environment and is never sent to the browser."""

from __future__ import annotations

import os
from functools import lru_cache

import requests

OMDB_URL = "https://www.omdbapi.com/"
POSTER_HOST = "https://m.media-amazon.com/"


@lru_cache(maxsize=2048)
def poster_url(title: str, year: str) -> str | None:
    key = os.getenv("OMDB_API_KEY", "")
    if not key:
        return None
    params = {"t": title, "apikey": key}
    if year:
        params["y"] = year
    try:
        data = requests.get(OMDB_URL, params=params, timeout=5).json()
    except (requests.RequestException, ValueError):
        poster_url.cache_clear()  # do not remember a network failure
        return None
    poster = data.get("Poster", "")
    return poster if data.get("Response") == "True" and poster.startswith(POSTER_HOST) else None
