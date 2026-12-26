# Staff Picks (web)

Static React site for the recommender, deployed on Cloudflare Pages.

- `public/data/` holds the films and the model, written by `scripts/export_static.py`.
- `src/lib/engine.ts` ranks films in the browser, with the same rules as `recommender/model.py`.
- `functions/api/[[path]].ts` answers the JSON API with that same engine ([reference](../docs/API.md)).
- `functions/api/poster.ts` gives a film's poster address: from TMDB when `titles.json` has it, otherwise from OMDb. The key is read from the Pages secret `OMDB_API_KEY` and never reaches the browser; only ids in the catalogue are accepted.

```bash
npm install
npm run build
npx wrangler pages deploy dist --project-name saad-film-finder
npx wrangler pages secret put OMDB_API_KEY --project-name saad-film-finder
```
