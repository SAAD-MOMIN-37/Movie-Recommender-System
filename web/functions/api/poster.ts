// Cloudflare Pages Function: GET /api/poster?id=<tmdb id>
// Most posters are on TMDB and their names are in titles.json. Only the rest are looked up on OMDb.
// The OMDb key lives only in the Pages secret OMDB_API_KEY; it never reaches the browser.
// Only ids from the bundled catalogue are accepted, so this cannot be used as an open proxy,
// and real answers are cached at the edge for 30 days. A refused key or a used-up limit is not an answer:
// it is logged and tried again after five minutes.
import { allowance, callerOf, createLimit, refused } from '../../src/lib/limit'
import titles from './titles.json'

interface Env { OMDB_API_KEY?: string; RATE_LIMIT?: string }

const limit = createLimit()
const TITLES = titles as unknown as Record<string, [string, string, string?]>
const json = (body: unknown, maxAge = 2592000) =>
  new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${maxAge}` },
  })

export const onRequestGet: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^\d{1,7}$/.test(id) || !TITLES[id]) return json({ poster: null }, 86400)
  const [title, year, picture] = TITLES[id]
  if (picture) return json({ poster: `https://image.tmdb.org/t/p/w500/${picture}.jpg` })
  if (!env.OMDB_API_KEY) return json({ poster: null }, 300)

  const cache = caches.default
  const key = new Request(`https://poster-cache.internal/v2/${id}`)
  const hit = await cache.match(key)
  if (hit) return hit
  // Only lookups that would reach OMDb count, so that one caller cannot use up its daily allowance.
  const wait = limit(callerOf(request.headers.get('cf-connecting-ip')), allowance(env.RATE_LIMIT))
  if (wait) return refused(wait)

  const q = new URLSearchParams({ t: title, apikey: env.OMDB_API_KEY })
  if (year) q.set('y', year)
  let poster: string | null = null
  try {
    const r = await fetch(`https://www.omdbapi.com/?${q}`, { cf: { cacheTtlByStatus: { '200-299': 2592000, '300-599': 0 } } })
    const d = (await r.json()) as { Response?: string; Poster?: string; Error?: string }
    if (d.Response !== 'True' && d.Error !== 'Movie not found!') {
      console.error(`OMDb gave no answer: ${r.status} ${d.Error ?? ''}`)
      return json({ poster: null }, 300)
    }
    if (d.Response === 'True' && d.Poster && d.Poster.startsWith('https://m.media-amazon.com/')) poster = d.Poster
  } catch {
    return json({ poster: null }, 300)
  }
  const res = json({ poster })
  waitUntil(cache.put(key, res.clone()))
  return res
}
