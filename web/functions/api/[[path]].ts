// Cloudflare Pages Function: every /api address except /api/poster, answered at the edge from the site's own data files.
import { answer, type Source } from '../../src/lib/api'
import { createEngine, type ModelInfo } from '../../src/lib/engine'
import { unpack, type Packed } from '../../src/lib/films'
import { allowance, callerOf, createLimit, refused } from '../../src/lib/limit'

interface Env { ASSETS: Fetcher; RATE_LIMIT?: string }

const limit = createLimit()

let source: Promise<Source> | undefined // kept while this worker stays warm

async function open(env: Env, origin: string): Promise<Source> {
  const get = async (name: string) => {
    const r = await env.ASSETS.fetch(new URL(`/data/${name}`, origin))
    if (!r.ok) throw new Error(`${name}: ${r.status}`)
    return r
  }
  const [films, info, bin] = await Promise.all([
    get('catalog.json').then(r => r.json<Packed>()).then(unpack), get('model.json').then(r => r.json<ModelInfo>()), get('model.bin').then(r => r.arrayBuffer()),
  ])
  return { films, info, engine: createEngine(films, info, bin), overviews: () => get('overviews.json').then(r => r.json<Record<string, string>>()) }
}

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json', 'x-content-type-options': 'nosniff', 'access-control-allow-origin': '*',
    'cache-control': status === 200 ? 'public, max-age=3600' : 'no-store',
  },
})

export const onRequestGet: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const url = new URL(request.url)
  const hit = await caches.default.match(request)
  if (hit) return hit
  // Only answers that have to be worked out count towards the limit.
  const wait = limit(callerOf(request.headers.get('cf-connecting-ip')), allowance(env.RATE_LIMIT))
  if (wait) return refused(wait)
  try {
    source ??= open(env, url.origin)
    const { status, body } = await answer(await source, url)
    const response = reply(status, body)
    if (status === 200) waitUntil(caches.default.put(request, response.clone()))
    return response
  } catch (e) {
    source = undefined // so the next request loads the data again
    console.error(e)
    return reply(503, { error: 'The film data could not be loaded. Try again in a moment.' })
  }
}
