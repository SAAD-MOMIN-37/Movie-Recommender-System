# Builds the site, then runs it with the API on port 8000.
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 HOST=0.0.0.0 PORT=8000
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py tmdb_5000_movies.csv tmdb_5000_credits.csv tmdb_posters.csv ./
COPY recommender/ recommender/
COPY --from=web /web/dist web/dist
RUN useradd --create-home staff
USER staff
EXPOSE 8000
HEALTHCHECK --start-period=30s CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)"]
CMD ["python", "app.py"]
