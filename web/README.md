# Staff Picks (web)

Static React site for the recommender, deployed on Cloudflare Pages.

- `public/data/catalog.json` holds the top five picks for every film, computed once from `similarity.pkl` with the same ranking as `app.py`.
- `functions/api/poster.ts` fetches posters from OMDb. The key is read from the Pages secret `OMDB_API_KEY` and never reaches the browser; only ids in the catalogue are accepted.

```bash
npm install
npm run build
npx wrangler pages deploy dist --project-name saad-film-finder
npx wrangler pages secret put OMDB_API_KEY --project-name saad-film-finder
```
