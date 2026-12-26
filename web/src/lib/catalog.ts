import { unpack, type Packed } from './films.ts'
import { createEngine, NO_FILTERS, type Film, type Filters, type ModelInfo } from './engine.ts'

const get = async (name: string, tries = 2): Promise<Response> => {
  try {
    const r = await fetch(`/data/${name}`)
    if (!r.ok) throw new Error(`${name}: ${r.status}`)
    return r
  } catch (e) {
    if (tries < 2) throw e
    await new Promise(r => setTimeout(r, 800))
    return get(name, tries - 1)
  }
}

export const loadCatalog = () => get('catalog.json').then(r => r.json() as Promise<Packed>).then(unpack)
export const loadPosters = () => get('posters.json').then(r => r.json() as Promise<string[]>)
export const loadOverviews = () => get('overviews.json').then(r => r.json() as Promise<Record<string, string>>)
export const loadBackdrops = () => get('backdrops.json').then(r => r.json() as Promise<Record<string, string>>)
/** A film's wide picture, which TMDB serves at 300, 780 and 1280. */
export const tmdbImage = (name: string, width: number) => `https://image.tmdb.org/t/p/w${width}/${name}.jpg`

export async function loadEngine(films: Film[]) {
  const [info, bin] = await Promise.all([get('model.json').then(r => r.json() as Promise<ModelInfo>), get('model.bin').then(r => r.arrayBuffer())])
  return createEngine(films, info, bin)
}

const posters = new Map<number, Promise<string | null>>()
/** For films without a TMDB poster: asks our server, which looks on OMDb. Null when there is none. */
export function posterFor(id: number) {
  if (!posters.has(id)) {
    posters.set(id, fetch(`/api/poster?v=2&id=${id}`).then(r => (r.ok ? r.json() : { poster: null })).then(d => d.poster ?? null).catch(() => null))
  }
  return posters.get(id)!
}

const KEYS = { from: 'from', to: 'to', maxRuntime: 'length', minRating: 'rating' } as const

/** The address holds the films and filters, so any result can be shared or bookmarked. */
export function toHash(films: Film[], liked: number[], ask: string, filters: Filters) {
  const p = new URLSearchParams(ask ? { q: ask } : { m: liked.map(k => films[k].i).join('.') })
  for (const [k, name] of Object.entries(KEYS)) {
    const v = filters[k as keyof typeof KEYS]
    if (v !== NO_FILTERS[k as keyof typeof KEYS]) p.set(name, String(v))
  }
  if (filters.genres.length) p.set('genre', filters.genres.join(','))
  if (filters.languages.length) p.set('lang', filters.languages.join(','))
  if (filters.skipSeries) p.set('series', 'skip')
  return `#${p}`
}

export function fromHash(films: Film[], hash: string): { liked: number[]; ask: string; filters: Filters } {
  const p = new URLSearchParams(hash.slice(1))
  const num = (name: string, fallback: number) => { const v = Number(p.get(name)); return p.has(name) && Number.isFinite(v) ? v : fallback }
  const names = (name: string) => [...new Set((p.get(name) ?? '').split(',').filter(Boolean))].slice(0, 30)
  const liked = (p.get('m') ?? '').split('.').map(id => films.findIndex(f => f.i === Number(id))).filter(k => k >= 0)
  return {
    liked: [...new Set(liked)].slice(0, 3),
    ask: (p.get('q') ?? '').slice(0, 200),
    filters: {
      genres: names('genre'), from: num('from', 0), to: num('to', 9999), maxRuntime: num('length', 0),
      minRating: num('rating', 0), languages: names('lang'), skipSeries: p.get('series') === 'skip',
    },
  }
}
