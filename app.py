"""Run Staff Picks locally: API and website on http://localhost:5000, documentation at /api/docs.

    export OMDB_API_KEY=...   # optional, for posters
    python app.py
"""

import logging
import os

import uvicorn

from recommender.web import create_app

logging.basicConfig(level=logging.INFO, format="%(message)s")
app = create_app()

if __name__ == "__main__":
    uvicorn.run(app, host=os.getenv("HOST", "127.0.0.1"), port=int(os.getenv("PORT", "5000")), access_log=False)
