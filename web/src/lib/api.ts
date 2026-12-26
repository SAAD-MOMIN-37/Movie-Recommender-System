// The JSON API as a plain function, used by web/functions on Cloudflare. It answers like recommender/web.py.
import { browse, MAX_LIKED, search, type Engine, type Film, type Filters, type ModelInfo, type Pick } from './engine.ts'

export interface Source { films: Film[]; info: ModelInfo; engine: Engine; overviews: () => Promise<Record<string, string>> }
export interface Answer { status: number; body: unknown }

class Refused extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export async function answer({ films, info, engine, overviews }: Source, url: URL): Promise<Answer> {
  const p = url.searchParams
  const number = (name: string, fallback: number, low: number, high: number) => {
    const raw = p.get(name)
    if (raw === null) return fallback
    const v = Number(raw)
    if (raw.trim() === '' || !Number.isFinite(v) || v < low || v > high) throw new Refused(400, `${name}: Input should be a number from ${low} to ${high}`)
    return v
  }
  const whole = (name: string, fallback: number, low: number, high: number) => {
    const v = number(name, fallback, low, high)
    if (!Number.isInteger(v)) throw new Refused(400, `${name}: Input should be a whole number`)
    return v
  }
  const text = (name: string, max: number, required = false) => {
    const v = p.get(name) ?? ''
    if ((required && !v) || v.length > max) throw new Refused(400, `${name}: Give 1 to ${max} characters`)
    return v
  }
  const names = (name: string) => (p.get(name) ?? '').split(',').map(x => x.trim()).filter(Boolean)
  const filters = (): Filters => ({
    genres: names('genre'), from: whole('from', 0, 0, 9999), to: whole('to', 9999, 0, 9999), maxRuntime: whole('max_runtime', 0, 0, 999),
    minRating: number('min_rating', 0, 0, 10), languages: names('language'), skipSeries: ['1', 'true', 'yes', 'on'].includes((p.get('skip_series') ?? '').toLowerCase()),
  })
  const limit = (fallback: number) => whole('limit', fallback, 1, 25)
  const position = (id: string | null) => {
    const k = id !== null && /^\d{1,9}$/.test(id) ? films.findIndex(f => f.i === Number(id)) : -1
    if (k < 0) throw new Refused(404, `No film with TMDB id ${(id ?? '').slice(0, 20)} in this collection.`)
    return k
  }
  const film = (k: number) => { const f = films[k]; return { id: f.i, title: f.t, year: f.y, genres: f.g, rating: f.v, runtime: f.rt } }
  const match = (x: Pick) => ({
    similarity: Math.round(x.similarity * 1e4) / 1e4,
    matched_on: Object.fromEntries(info.fields.map((n, j) => [n, Math.round(x.parts[j] * 1e3) / 1e3])),
    in_common: Object.fromEntries(info.fields.map((n, j) => [n, x.shared[j]] as const).filter(([, s]) => s.length)),
  })
  const picks = (list: Pick[]) => list.map(x => ({ ...film(x.k), ...match(x) }))

  try {
    const path = url.pathname.replace(/\/$/, '')
    const one = /^\/api\/films\/([^/]+)$/.exec(path)
    if (one) {
      const k = position(one[1])
      return { status: 200, body: { ...film(k), overview: (await overviews())[films[k].i] ?? '', recommendations: picks(engine.recommend([k], 5).picks) } }
    }
    switch (path) {
      case '/api/search': return { status: 200, body: search(films, text('q', 80), limit(8)).map(film) }
      case '/api/browse': {
        const order = p.get('order') ?? 'best'
        if (order !== 'best' && order !== 'hidden') throw new Refused(400, "order: Input should be 'best' or 'hidden'")
        return { status: 200, body: browse(films, filters(), limit(10), order).map(film) }
      }
      case '/api/recommend': {
        const ids = (p.get('like') ?? '').split(',').map(x => x.trim()).filter(Boolean)
        if (!ids.length || ids.length > MAX_LIKED || !ids.every(x => /^\d{1,9}$/.test(x))) throw new Refused(400, `Give one to ${MAX_LIKED} TMDB ids in 'like', separated by commas.`)
        return { status: 200, body: picks(engine.recommend([...new Set(ids.map(position))], limit(5), filters()).picks) }
      }
      case '/api/describe': {
        const r = engine.describe(text('q', 200, true), limit(5), filters())
        return { status: 200, body: {
          understood: r.ask.understood.map(([kind, t]) => ({ kind, text: kind === 'like' ? films[Number(t)].t : t })),
          ignored: r.ask.ignored, loosened: r.loosened, recommendations: picks(r.picks),
        } }
      }
      case '/api/compare': {
        const [a, b] = [position(p.get('a')), position(p.get('b'))]
        return { status: 200, body: { a: film(a), b: film(b), ...match(engine.compare(a, b)) } }
      }
      default: throw new Refused(404, 'No such endpoint.')
    }
  } catch (e) {
    if (e instanceof Refused) return { status: e.status, body: { error: e.message } }
    throw e
  }
}
