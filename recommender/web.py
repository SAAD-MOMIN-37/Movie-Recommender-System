"""The API, plus the built React site from web/dist. Documentation is at /api/docs."""

from __future__ import annotations

import hashlib
import os
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import guard, schemas
from .features import FIELDS
from .model import MAX_LIKED, Filters, Pick, Recommender
from .posters import poster_url

ROOT = Path(__file__).resolve().parent.parent
NOT_FOUND = {404: {"model": schemas.Error}}
Limit = Annotated[int, Query(ge=1, le=25, description="How many films to return")]


def names(text: str) -> tuple[str, ...]:
    return tuple(x.strip() for x in text.split(",") if x.strip())


def filters(
    genre: Annotated[str, Query(description="Such as Comedy. Several, split by commas, mean any of them")] = "",
    year_from: Annotated[int, Query(alias="from", ge=0, le=9999, description="First release year")] = 0,
    year_to: Annotated[int, Query(alias="to", ge=0, le=9999, description="Last release year")] = 9999,
    max_runtime: Annotated[int, Query(ge=0, le=999, description="Longest running time in minutes")] = 0,
    min_rating: Annotated[float, Query(ge=0, le=10, description="Lowest TMDB rating")] = 0,
    language: Annotated[str, Query(description="Original language code, such as fr. Several, split by commas, mean any of them")] = "",
    skip_series: Annotated[bool, Query(description="Leave out films from the same series")] = False,
) -> Filters:
    return Filters(names(genre), year_from, year_to, max_runtime, min_rating, names(language), skip_series)


Narrow = Annotated[Filters, Depends(filters)]


def create_app(recommender: Recommender | None = None, rate_limit: int | None = None) -> FastAPI:
    dist = Path(os.getenv("FRONTEND_DIST", ROOT / "web" / "dist")).resolve()
    rec = recommender or Recommender(Path(os.getenv("DATA_DIR", ROOT)))
    version = hashlib.sha256(rec.matrix.data.tobytes() + rec.matrix.indices.tobytes() + rec.quality.tobytes()).hexdigest()[:12]

    app = FastAPI(title="Staff Picks API", version="3.0.0", docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json",
                  description="Film recommendations with reasons, from plot, themes, genre, cast and director.")
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"])  # public, read-only, no cookies
    guard.install(app, version, int(os.getenv("RATE_LIMIT", "120")) if rate_limit is None else rate_limit)

    def film(k: int) -> dict:
        f = rec.films[k]
        return {"id": f.id, "title": f.title, "year": f.year, "genres": f.genres, "rating": f.rating, "runtime": f.runtime}

    def match(p: Pick) -> dict:
        return {"similarity": round(p.similarity, 4), "matched_on": p.parts, "in_common": {n: p.shared[n] for n in FIELDS if p.shared[n]}}

    def picks(found: list[Pick]) -> list[dict]:
        return [{**film(p.index), **match(p)} for p in found]

    def position(movie_id: int) -> int:
        k = rec.index_of.get(movie_id)
        if k is None:
            raise HTTPException(404, f"No film with TMDB id {movie_id} in this collection.")
        return k

    @lru_cache(maxsize=4096)
    def recommended(liked: tuple[int, ...], limit: int, f: Filters) -> list[dict]:
        return picks(rec.recommend(list(liked), limit, f))

    @lru_cache(maxsize=2048)
    def described(q: str, limit: int, f: Filters) -> dict:
        ask, found, loosened = rec.describe(q, limit, f)
        said = [{"kind": kind, "text": rec.films[int(text)].title if kind == "like" else text} for kind, text in ask.understood]
        return {"understood": said, "ignored": list(ask.ignored), "loosened": loosened, "recommendations": picks(found)}

    @app.get("/health", response_model=schemas.Health, tags=["Service"])
    def health():
        return {"status": "ok", "films": len(rec.films), "model": version}

    @app.get("/api/search", response_model=list[schemas.Film], tags=["Films"], summary="Find films by title")
    def search(q: Annotated[str, Query(max_length=80)] = "", limit: Limit = 8):
        return [film(k) for k in rec.search(q, limit)]

    @app.get("/api/films/{movie_id}", response_model=schemas.FilmDetail, responses=NOT_FOUND, tags=["Films"], summary="One film and five picks")
    def one_film(movie_id: int):
        k = position(movie_id)
        return {**film(k), "overview": rec.films[k].overview, "recommendations": recommended((k,), 5, Filters())}

    @app.get("/api/browse", response_model=list[schemas.Film], tags=["Films"], summary="Best rated films, or well rated ones few people know")
    def browse(narrow: Narrow, order: Literal["best", "hidden"] = "best", limit: Limit = 10):
        return [film(k) for k in rec.browse(narrow, limit, order)]

    @app.get("/api/recommend", response_model=list[schemas.Pick], responses={400: {"model": schemas.Error}, **NOT_FOUND},
             tags=["Recommendations"], summary="Films like the ones you liked")
    def recommend(like: Annotated[str, Query(description="One to three TMDB ids, separated by commas", examples=["862,348"])], narrow: Narrow, limit: Limit = 5):
        ids = [x.strip() for x in like.split(",") if x.strip()]
        if not 1 <= len(ids) <= MAX_LIKED or not all(x.isascii() and x.isdigit() and len(x) < 10 for x in ids):
            raise HTTPException(400, f"Give one to {MAX_LIKED} TMDB ids in 'like', separated by commas.")
        return recommended(tuple(dict.fromkeys(position(int(x)) for x in ids)), limit, narrow)

    @app.get("/api/describe", response_model=schemas.Described, tags=["Recommendations"], summary="Films that fit a plain description")
    def describe(q: Annotated[str, Query(min_length=1, max_length=200, examples=["a funny 90s film with Jim Carrey"])], narrow: Narrow, limit: Limit = 5):
        return described(q, limit, narrow)

    @app.get("/api/compare", response_model=schemas.Comparison, responses=NOT_FOUND, tags=["Recommendations"], summary="What two films have in common")
    def compare(a: int, b: int):
        i, j = position(a), position(b)
        return {"a": film(i), "b": film(j), **match(rec.compare(i, j))}

    @app.get("/api/poster", response_model=schemas.Poster, tags=["Films"], summary="Poster address, or null")
    def poster(id: str = ""):
        k = rec.index_of.get(int(id)) if id.isascii() and id.isdigit() and len(id) < 10 else None
        return {"poster": None if k is None else poster_url(rec.films[k].title, rec.films[k].year, rec.films[k].poster)}

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, err: RequestValidationError):
        first = err.errors()[0]
        return JSONResponse({"error": f"{first['loc'][-1]}: {first['msg']}"}, 400)

    @app.exception_handler(StarletteHTTPException)
    async def failed(_: Request, err: StarletteHTTPException):
        return JSONResponse({"error": str(err.detail)}, err.status_code, err.headers)

    @app.get("/{path:path}", include_in_schema=False)
    def site(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "No such endpoint. The documentation is at /api/docs.")
        if not dist.is_dir():
            raise HTTPException(404, "Build the site first: cd web && npm run build")
        wanted = (dist / path).resolve()
        found = wanted.is_relative_to(dist) and wanted.is_file()
        return FileResponse(wanted if found else dist / "index.html")

    return app
