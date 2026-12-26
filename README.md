<div align="center">

# Staff Picks

**Name a film you liked and get five more, with the reasons.**

[Open the live app](https://saad-film-finder.pages.dev) · [How the model works](docs/MODEL.md) · [API](docs/API.md) · [Run it locally](#run-it-locally)

<img src="docs/images/home.jpg" alt="Home page: a search box above a shelf of film cases coloured by genre" width="100%">

</div>

Staff Picks compares 4,799 films by plot, themes, genre, cast and director. The recommender runs in your browser, so
there is no account. Posters load from TMDB.

## What you can do

- **Describe it.** "A scary film set in space" or "like The Matrix but a comedy". You see how each part was read.
- **See why.** Every pick lists what it shares with your film, and a bar shows how much each kind of clue counted.
- **Mix up to three films.** *Toy Story* plus *Alien* gives *Galaxy Quest*.
- **Compare any two films** and see what links them.
- **Browse by genre**, including well rated films that few people know.
- **Narrow it down** by genre, decade, length, rating or language, or leave out sequels. Pick several genres or languages at once; each option says how many films it would leave.
- **Search loosely.** "spiderman" and "incpetion" both find the right film.
- **Save films to watch.** The list stays in your browser.
- **Share a result.** The address holds the films and filters.

<img src="docs/images/picks.jpg" alt="The filters above posters of five picks for Toy Story, each with the cast, director and themes it shares and a coloured bar of clues" width="100%">

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/describe.jpg" alt="The search “crime by Tarantino” beside posters of three matching films"><br><b>Describe a film</b></td>
<td width="50%" valign="top"><img src="docs/images/compare.jpg" alt="Posters of The Dark Knight and The Prestige with the cast and director they share"><br><b>Compare two films</b></td>
</tr>
</table>

## Does it work?

Given one film from a series, the model finds **89%** of the others in its top five, against 66% for the first version.
It never sees titles, and these series were not used to tune it. This shows that related films end up together, not
that people enjoy the picks. [Method and limits](docs/MODEL.md#does-it-work).

## How it fits together

```mermaid
flowchart LR
    A[TMDB CSV files] --> B[recommender/features.py<br>five TF-IDF vectors per film]
    B --> C[recommender/model.py<br>weights and ranking]
    B2[recommender/describe.py<br>reads plain requests] --> C
    C --> D[FastAPI server]
    C --> E[scripts/export_static.py]
    E --> F[model.bin and catalog.json]
    F --> G[web/src/lib/engine.ts<br>same ranking, in TypeScript]
    G --> J[API on Cloudflare]
    K[TMDB pictures] --> I[React site]
    H[Poster function, for the few<br>TMDB has no poster for] --> I
    G --> I
```

## Run it locally

```bash
python -m venv .venv && . .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
pytest -q

cd web && npm install && npm run build && cd ..
export OMDB_API_KEY=your_key        # optional, for the few posters TMDB lacks; Windows: set OMDB_API_KEY=your_key
python app.py                       # http://localhost:5000, API docs at /api/docs
```

Or with Docker: `docker build -t staff-picks . && docker run -p 8000:8000 staff-picks`

After changing the model, run `python scripts/export_static.py` and `python scripts/evaluate.py`, then build the site again.
Posters are listed in `tmdb_posters.csv`; `python scripts/fetch_posters.py` rebuilds it in about two minutes, with no key.

## API

```bash
curl "http://localhost:5000/api/describe?q=a+scary+film+set+in+space"
```

Every endpoint is listed in [docs/API.md](docs/API.md).

## Deploying

The site is on Cloudflare Pages:

```bash
cd web && npm run build
npx wrangler pages deploy dist --project-name saad-film-finder
npx wrangler pages secret put OMDB_API_KEY --project-name saad-film-finder
```

## Credits and licence

Code under the [MIT licence](LICENSE). Film data from the TMDB 5000 dataset (Kaggle); posters from TMDB, and a few from the OMDb API. This
product uses TMDB data but is not endorsed or certified by TMDB.

Built by [Saad Momin](https://github.com/SAAD-MOMIN-37).
