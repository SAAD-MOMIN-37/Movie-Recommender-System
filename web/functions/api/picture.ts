// Cloudflare Pages Function: GET /api/picture?name=<poster name>&width=<92, 185, 342 or 500>
// Passes on a TMDB poster for visitors whose network cannot reach TMDB. The page asks only after TMDB itself failed.
// Only posters in the catalogue are served, so this cannot be used as an open proxy.
import titles from './titles.json'

const POSTERS = new Set((Object.values(titles) as unknown as [string, string, string?][]).map(t => t[2]).filter(Boolean))
const WIDTHS = ['92', '185', '342', '500']

export const onRequestGet: PagesFunction = async ({ request, waitUntil }) => {
  const q = new URL(request.url).searchParams
  const name = q.get('name') ?? '', width = q.get('width') ?? ''
  if (!POSTERS.has(name) || !WIDTHS.includes(width)) return new Response(null, { status: 404 })
  const cache = caches.default, key = new Request(`https://picture-cache.internal/${width}/${name}`)
  const hit = await cache.match(key)
  if (hit) return hit
  try {
    const r = await fetch(`https://image.tmdb.org/t/p/w${width}/${name}.jpg`)
    if (!r.ok || !r.headers.get('content-type')?.startsWith('image/')) return new Response(null, { status: 502 })
    const picture = new Response(r.body, { headers: { 'content-type': r.headers.get('content-type')!, 'cache-control': 'public, max-age=2592000', 'x-content-type-options': 'nosniff' } })
    waitUntil(cache.put(key, picture.clone()))
    return picture
  } catch {
    return new Response(null, { status: 502 })
  }
}
