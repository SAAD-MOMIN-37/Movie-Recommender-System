# API

JSON over GET. No key, and any site may call it.

There are two ways to run it, and they give the same answers:

- **On Cloudflare**, next to the site, at `https://flickshelf.pages.dev/api`: `web/functions/api/[[path]].ts`.
- **With Python**: `python app.py`, or the `Dockerfile`. This one has interactive documentation at `/api/docs`.

`tests/test_api.py` sends about 200 requests to both and compares the answers.

## Endpoints

| Path | Returns |
|---|---|
| `/api/describe?q=a funny 90s film with Jim Carrey` | picks for a plain description, and how it was read |
| `/api/recommend?like=862,348` | picks for one to three films, by TMDB id |
| `/api/compare?a=155&b=1124` | what two films share |
| `/api/browse?genre=Comedy&order=hidden` | best rated films, or with `order=hidden`, well rated ones few people know |
| `/api/search?q=spiderman` | films by title, forgiving small mistakes |
| `/api/films/862` | one film, its plot and five picks |
| `/api/poster?id=862` | poster address, or null |
| `/api/picture?name=…&width=342` | a TMDB poster from the catalogue, passed on for networks that block TMDB (Cloudflare only) |
| `/health` | status and film count (Python only) |

`describe`, `recommend` and `browse` also take:

| Parameter | Meaning |
|---|---|
| `genre` | such as `Comedy`, or `Comedy,Horror` for films with either |
| `from`, `to` | release years |
| `max_runtime` | minutes |
| `min_rating` | TMDB rating, 0 to 10 |
| `language` | original language code, such as `fr`, or `fr,ja` for either |
| `skip_series=1` | leave out films from the same series (not used by `browse`) |
| `limit` | 1 to 25 |

## A pick

```json
{
  "id": 1124, "title": "The Prestige", "year": "2006", "genres": ["Drama", "Mystery", "Thriller"], "rating": 8.0, "runtime": 130,
  "similarity": 0.1643,
  "matched_on": { "story": 0.0, "keywords": 0.0, "genres": 0.3, "cast": 0.456, "director": 0.243 },
  "in_common": { "genres": ["Thriller", "Drama"], "cast": ["Michael Caine", "Christian Bale"], "director": ["Christopher Nolan"] }
}
```

`describe` wraps its picks with `understood` (how each part was read), `ignored` (words that matched nothing) and
`loosened` (true if no film had all the genres asked for).

## Errors

`{"error": "..."}` with status 400 for a bad request, 404 for an unknown film or path, and 429 when a
caller goes over the limit. A 429 says how many seconds to wait in `Retry-After`.

## Limits

120 requests a minute per address, on both versions. Set `RATE_LIMIT` to change it.

On Cloudflare the limit is approximate. Each worker counts in its own memory and Cloudflare may run several, so a caller
can get more than 120 in all. Answers already in Cloudflare's cache do not count. Posters looked up on OMDb have a
separate allowance of the same size. It slows a script down; it is not protection against a large attack.

## Running the Python server

| Variable | Default | |
|---|---|---|
| `PORT`, `HOST` | `5000`, `127.0.0.1` | |
| `RATE_LIMIT` | `120` | requests a minute per address; `0` turns it off |
| `OMDB_API_KEY` | none | for the few films TMDB has no poster for |

Answers carry an `ETag` that changes with the model, and may be cached for an hour. Logs hold the path, status and time
of each request, never the search text. The limit is kept in memory, so each server process counts separately.
