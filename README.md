<div align="center">

<img src="web/public/favicon.svg" alt="" width="72">

# FlickShelf

**Name a film you liked and get five more, with the reasons.**

[Open the live app](https://flickshelf.pages.dev) · [How the model works](docs/MODEL.md) · [API](docs/API.md) · [Run it locally](#run-it-locally)

<a href="docs/images/film.mp4"><img src="docs/images/film.webp" alt="The FlickShelf film: Toy Story comes off a shelf of film cases, five more follow with their reasons, a typed request finds five space horror films, and Toy Story mixed with Alien gives Galaxy Quest" width="100%"></a>

[Watch the film with sound](docs/images/film.mp4) (25 seconds)

</div>

FlickShelf compares 4,799 films by plot, themes, genre, cast and director. The recommender runs in your browser, so
there is no account and your searches stay on your device. Posters load from TMDB,
or through the site itself on networks that block TMDB.

## See it work

<a href="docs/images/demo.mp4"><img src="docs/images/demo.webp" alt="A tour of the site: picks for Toy Story, narrowed by genre and decade, then a search for a scary film set in space, then two films compared" width="100%"></a>

A tour of the site as it is, recorded in the browser. [Watch it as a video](docs/images/demo.mp4) (37 seconds, no sound)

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
    E --> F[web/public/data<br>film list, posters, model]
    F --> G[web/src/lib/engine.ts<br>same ranking, in TypeScript]
    G --> J[API on Cloudflare]
    K[TMDB pictures] --> I[React site]
    H[Poster function, for the few<br>TMDB has no poster for] --> I
    G --> I
```

- **Model:** Python with pandas, scikit-learn and SciPy. It runs ahead of time and is exported as plain files.
- **Site:** React and TypeScript, built with Vite. It ranks films itself, so picks need no server.
- **API:** the same answers from FastAPI or from Cloudflare, limited to 120 requests a minute per address.
- **Loading:** the film list comes first and is about 100 KB compressed. Poster names, the model, plots and wide pictures follow separately.

| Folder | Holds |
|---|---|
| `recommender/` | the model, the reader for plain requests, and the FastAPI server |
| `scripts/` | export for the site, evaluation, and the poster list |
| `web/` | the site, and the Cloudflare functions in `web/functions/` |
| `tests/` | tests for the model and both versions of the API |
| `docs/` | how the model works, and the API reference |

## Run it locally

You need Python 3.12, Node 22 or later, and [Git LFS](https://git-lfs.com) for the large data file.

```bash
git clone https://github.com/SAAD-MOMIN-37/flickshelf.git && cd flickshelf
python -m venv .venv && . .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt

cd web && npm install && npm run build && cd ..
export OMDB_API_KEY=your_key        # optional, for the few posters TMDB lacks; Windows: set OMDB_API_KEY=your_key
python app.py                       # http://localhost:5000, API docs at /api/docs
```

Or with Docker: `docker build -t flickshelf . && docker run -p 8000:8000 flickshelf`

### Tests

`pytest -q` checks the model, the API and the film list. It also sends about 200 requests to the Python and TypeScript versions and
compares the answers, which needs Node 23.6 or later and is skipped without it. GitHub runs the tests, builds the site and scans
for secrets on every pull request.

### Changing the model

After changing the model, run `python scripts/export_static.py` and `python scripts/evaluate.py`, then build the site again.
Posters are listed in `tmdb_posters.csv`; `python scripts/fetch_posters.py` rebuilds it in about two minutes, with no key.

## API

```bash
curl "https://flickshelf.pages.dev/api/describe?q=a+scary+film+set+in+space"
```

No key is needed. Every endpoint is listed in [docs/API.md](docs/API.md).

## Deploying

The site is on Cloudflare Pages:

```bash
cd web && npm run build
npx wrangler pages secret put OMDB_API_KEY --project-name flickshelf    # once, and optional
npx wrangler pages deploy dist --project-name flickshelf --branch main
```

A new secret takes effect with the next deploy. Without it, the 33 films TMDB has no poster for show a coloured cover.

## Credits and licence

Code under the [MIT licence](LICENSE). Film data from the TMDB 5000 dataset (Kaggle); posters from TMDB, and a few from the OMDb API. This
product uses TMDB data but is not endorsed or certified by TMDB.

Film posters belong to their owners and are shown to identify the films. The film's music and sounds were made for it.

Built by [Saad Momin](https://github.com/SAAD-MOMIN-37).
