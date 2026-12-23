"""Flask app: a JSON API plus the built React site from web/dist."""

from __future__ import annotations

import os
from pathlib import Path

from flask import Flask, abort, jsonify, request, send_from_directory

from .model import Recommender
from .posters import poster_url

ROOT = Path(__file__).resolve().parent.parent


def film_json(rec: Recommender, k: int) -> dict:
    f = rec.films[k]
    return {"id": f.id, "title": f.title, "year": f.year, "genres": f.genres, "rating": f.rating, "runtime": f.runtime}


def create_app(recommender: Recommender | None = None) -> Flask:
    dist = Path(os.getenv("FRONTEND_DIST", ROOT / "web" / "dist"))
    app = Flask(__name__, static_folder=None)
    rec = recommender or Recommender(Path(os.getenv("DATA_DIR", ROOT)))

    @app.get("/health")
    def health():
        return {"status": "ok", "films": len(rec.films)}

    @app.get("/api/search")
    def search():
        q = request.args.get("q", "")[:80]
        limit = min(max(request.args.get("limit", 8, type=int), 1), 25)
        return jsonify([film_json(rec, k) for k in rec.search(q, limit)])

    @app.get("/api/films/<int:movie_id>")
    def film(movie_id: int):
        k = rec.index_of.get(movie_id)
        if k is None:
            abort(404, description=f"No film with TMDB id {movie_id} in this collection.")
        return {**film_json(rec, k), "overview": rec.films[k].overview,
                "recommendations": [{**film_json(rec, j), "similarity": round(s, 4)} for j, s in rec.recommend(k)]}

    @app.get("/api/poster")
    def poster():
        # Same contract as the Cloudflare function in web/functions, so the React site works with either.
        k = rec.index_of.get(request.args.get("id", type=int) or -1)
        if k is None:
            return {"poster": None}
        f = rec.films[k]
        return {"poster": poster_url(f.title, f.year)}

    @app.errorhandler(404)
    def not_found(err):
        if request.path.startswith("/api/"):
            return {"error": err.description}, 404
        if dist.is_dir():
            return send_from_directory(dist, "index.html")
        return {"error": "Build the site first: cd web && npm run build"}, 404

    @app.get("/")
    @app.get("/<path:path>")
    def site(path: str = "index.html"):
        if not dist.is_dir():
            return {"error": "Build the site first: cd web && npm run build"}, 404
        return send_from_directory(dist, path)

    return app
