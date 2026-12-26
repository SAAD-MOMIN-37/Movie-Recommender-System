"""Run the recommender locally: API and website on http://localhost:5000.

    export OMDB_API_KEY=...   # optional, for posters
    python app.py
"""

import os

from recommender.web import create_app

app = create_app()

if __name__ == "__main__":
    app.run(host=os.getenv("HOST", "127.0.0.1"), port=int(os.getenv("PORT", "5000")), debug=os.getenv("FLASK_DEBUG") == "1")
