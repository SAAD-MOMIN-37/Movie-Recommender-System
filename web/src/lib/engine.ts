// The recommender itself. It runs in the browser and in the Cloudflare functions, and mirrors recommender/model.py;
// tests/test_api.py runs both on the same requests and checks that they agree.
import { createReader, type Ask, type Lexicon } from './describe.ts'

export interface Film {
  i: number; t: string; y: string; g: string[]; ag: string[]; v: number | null; rt: number | null
  n: number; q: number; l: string; s: string
  /** Poster name on TMDB, empty if it has none. Missing until the poster list has loaded. */
  p?: string
}
export interface ModelInfo {
  films: number; entries: number; scale: number; quality: number; required: number
  fields: string[]; weights: number[]; starts: number[]; terms: string[]; lexicon: Lexicon
}
/** A film fits if it has any of the genres and any of the languages. An empty list means all. */
export interface Filters { genres: string[]; from: number; to: number; maxRuntime: number; minRating: number; languages: string[]; skipSeries: boolean }
export interface Pick { k: number; similarity: number; parts: number[]; shared: string[][] }
/** The films a request can lead to before any filters, and the series its films belong to. */
export interface Pool { films: number[]; series: Set<string> }
export interface Result { picks: Pick[]; total: number }
export type Engine = ReturnType<typeof createEngine>

export const NO_FILTERS: Filters = { genres: [], from: 0, to: 9999, maxRuntime: 0, minRating: 0, languages: [], skipSeries: false }
export const MAX_LIKED = 3

/** Does a film fit the filters? `series` holds the series to leave out when skipSeries is on. */
export function passes(f: Film, w: Filters, series: Set<string>) {
  const year = Number(f.y) || 0
  return (!w.genres.length || w.genres.some(g => f.g.includes(g) || f.ag.includes(g)))
    && ((w.from === 0 && w.to === 9999) || (year >= w.from && year <= w.to))
    && (!w.maxRuntime || (f.rt !== null && f.rt <= w.maxRuntime))
    && (!w.minRating || (f.v !== null && f.v >= w.minRating))
    && (!w.languages.length || w.languages.includes(f.l))
    && !(w.skipSeries && series.has(f.s))
}

export function createEngine(films: Film[], info: ModelInfo, bin: ArrayBuffer) {
  const rows = new Uint32Array(bin, 0, info.films + 1)
  const at = (info.films + 1) * 4
  const terms = new Uint16Array(bin, at, info.entries)
  const values = new Uint16Array(bin, at + info.entries * 2, info.entries)
  const size = info.terms.length

  const fieldOf = (t: number) => info.starts.findLastIndex(s => s <= t)
  const has = (k: number, t: number) => terms.subarray(rows[k], rows[k + 1]).includes(t)
  const add = (query: Float64Array, k: number, weight: number) => {
    for (let e = rows[k]; e < rows[k + 1]; e++) query[terms[e]] += values[e] * info.scale * weight
  }
  const blend = (liked: number[]) => {
    const query = new Float64Array(size)
    liked.forEach(k => add(query, k, 1 / liked.length))
    return query
  }
  /** Similarity of every film to a query. */
  const against = (query: Float64Array) => {
    const out = new Float64Array(films.length)
    for (let k = 0; k < films.length; k++) {
      let sum = 0
      for (let e = rows[k]; e < rows[k + 1]; e++) sum += values[e] * info.scale * query[terms[e]]
      out[k] = sum
    }
    return out
  }
  /** With several liked films, half is the average and half the weakest match, so a film has to resemble all of them. */
  const toLiked = (liked: number[]) => {
    const each = liked.map(k => against(blend([k])))
    return each[0].map((_, k) => (each.reduce((a, s) => a + s[k], 0) / each.length + Math.min(...each.map(s => s[k]))) / 2)
  }

  /** What a query and film k have in common, by kind of clue. */
  const explain = (query: Float64Array, k: number) => {
    const common: [number, number][][] = info.fields.map(() => [])
    let total = 0
    for (let e = rows[k]; e < rows[k + 1]; e++) {
      const c = values[e] * info.scale * query[terms[e]]
      if (c <= 0) continue
      common[fieldOf(terms[e])].push([c, terms[e]])
      total += c
    }
    return {
      parts: common.map(c => (total ? c.reduce((a, [v]) => a + v, 0) / total : 0)),
      shared: common.map(c => c.sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 3).map(([, t]) => info.terms[t])),
    }
  }

  const boosted = (similarity: Float64Array) => similarity.map((s, k) => s * (1 - info.quality + info.quality * films[k].q))
  const ranked = (score: Float64Array, keep: (k: number) => boolean) => {
    const rank = score.map(x => Math.floor(x * 1e9 + 0.5)) // so a tie is a tie, whatever order the sums were done in
    const found: number[] = []
    for (let k = 0; k < films.length; k++) if (rank[k] > 0 && keep(k)) found.push(k)
    return found.sort((a, b) => rank[b] - rank[a] || a - b)
  }
  const best = (score: Float64Array, similarity: Float64Array, query: Float64Array, top: number, keep: (k: number) => boolean): Result => {
    const found = ranked(score, keep)
    return { picks: found.slice(0, top).map(k => ({ k, similarity: similarity[k], ...explain(query, k) })), total: found.length }
  }

  /** The best matches, best first, and how many films passed the filters. */
  const recommend = (liked: number[], top: number, w: Filters = NO_FILTERS): Result => {
    const similarity = toLiked(liked)
    const series = new Set(liked.map(k => films[k].s))
    return best(boosted(similarity), similarity, blend(liked), top, k => !liked.includes(k) && passes(films[k], w, series))
  }

  // Term rarity, and the reader for described searches, are only worked out when first needed.
  let reading: { rarity: Float64Array; read: (text: string) => Ask } | undefined
  const reader = () => {
    if (reading) return reading
    const count = new Float64Array(size)
    const votes = new Float64Array(size)
    for (let k = 0; k < films.length; k++) for (let e = rows[k]; e < rows[k + 1]; e++) { count[terms[e]]++; votes[terms[e]] += films[k].n }
    const titles = new Map<string, number>()
    films.map((_, k) => k).sort((a, b) => films[b].n - films[a].n || a - b).forEach(k => { const t = fold(films[k].t); if (!titles.has(t)) titles.set(t, k) })
    reading = { rarity: count.map(c => Math.log((1 + films.length) / (1 + c)) + 1), read: createReader(films, info, titles, votes) }
    return reading
  }

  const askScores = (ask: Ask): [Float64Array, Float64Array, Float64Array] => {
    const { rarity } = reader()
    const genres = info.fields.indexOf('genres')
    const required = new Set([...ask.people.flat(), ...(ask.genres.length ? ask.terms.filter(t => fieldOf(t) === genres) : [])])
    const factor = ask.liked.length ? 0 : ask.terms.some(t => !required.has(t)) ? info.required : 1
    const query = new Float64Array(size)
    let wanted = 0
    info.fields.forEach((_, f) => {
      const mine = ask.terms.filter(t => fieldOf(t) === f)
      if (!mine.length) return
      const weight = info.weights[f] * (required.has(mine[0]) ? factor : 1)
      const length = Math.sqrt(mine.reduce((a, t) => a + rarity[t] ** 2, 0))
      mine.forEach(t => { query[t] = (rarity[t] / length) * Math.sqrt(weight) })
      wanted += weight
    })
    const parts: [Float64Array, Float64Array][] = []
    if (ask.liked.length) parts.push([toLiked(ask.liked), blend(ask.liked)])
    if (wanted) { const q = query.map(x => x / Math.sqrt(wanted)); parts.push([against(q), q]) }
    if (!parts.length) return [Float64Array.from(films, f => f.q + 1e-9), new Float64Array(films.length), query] // only limits, such as "best 90s films"
    const mean = (j: 0 | 1) => parts[0][j].map((_, x) => parts.reduce((a, p) => a + p[j][x], 0) / parts.length)
    const similarity = mean(0)
    return [boosted(similarity), similarity, mean(1)]
  }

  /** Whether film k meets everything a request insists on. */
  const meets = (a: Ask) => {
    const limits: Filters = { ...NO_FILTERS, from: a.from, to: a.to, maxRuntime: a.maxRuntime, minRating: a.minRating, languages: a.language ? [a.language] : [] }
    return (k: number) => {
      const all = [...films[k].g, ...films[k].ag]
      return !a.liked.includes(k) && a.genres.every(g => all.includes(g)) && !a.notGenres.some(g => all.includes(g))
        && passes(films[k], limits, new Set()) && a.people.every(p => p.some(t => has(k, t)))
    }
  }

  /** Picks for a plain request, how it was read, and whether the genres had to be loosened to find anything. */
  const describe = (text: string, top: number, w: Filters = NO_FILTERS): Result & { ask: Ask; loosened: boolean } => {
    const ask = reader().read(text)
    if (!ask.understood.length) return { ask, picks: [], total: 0, loosened: false }
    const series = new Set(ask.liked.map(k => films[k].s))
    const find = (a: Ask) => { const ok = meets(a); return best(...askScores(a), top, k => ok(k) && passes(films[k], w, series)) }
    const found = find(ask)
    if (found.picks.length || !ask.genres.length) return { ask, ...found, loosened: false }
    const loose = find({ ...ask, genres: [] })
    return { ask, ...loose, loosened: loose.picks.length > 0 }
  }

  /** Every film the same request could lead to with no filters on, for counting what each filter would leave. */
  const pool = (liked: number[], text = ''): Pool => {
    if (!text) return { films: ranked(boosted(toLiked(liked)), k => !liked.includes(k)), series: new Set(liked.map(k => films[k].s)) }
    const ask = reader().read(text)
    if (!ask.understood.length) return { films: [], series: new Set() }
    const all = (a: Ask) => ranked(askScores(a)[0], meets(a))
    const strict = all(ask)
    return { films: strict.length || !ask.genres.length ? strict : all({ ...ask, genres: [] }), series: new Set(ask.liked.map(k => films[k].s)) }
  }

  /** How close two films are, and what they share. */
  const compare = (a: number, b: number): Pick => {
    const query = blend([a])
    return { k: b, similarity: against(query)[b], ...explain(query, b) }
  }

  /** Where b comes in a's list: 1 is the closest film of all. */
  const placeOf = (a: number, b: number) => {
    const rank = boosted(against(blend([a])))
    return 1 + rank.reduce((n, r, k) => n + (k !== a && r > rank[b] ? 1 : 0), 0)
  }

  /** A film's strongest clues of each kind. */
  const clues = (k: number, top = 4) => info.fields.map((_, f) => {
    const mine: [number, number][] = []
    for (let e = rows[k]; e < rows[k + 1]; e++) if (fieldOf(terms[e]) === f) mine.push([values[e], terms[e]])
    return mine.sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, top).map(([, t]) => info.terms[t])
  })

  return { recommend, describe, pool, compare, placeOf, clues }
}

/** Films that fit the filters: the best rated, or well rated ones that few people have rated ("hidden"). */
export function browse(films: Film[], w: Filters, top: number, order: 'best' | 'hidden' = 'best'): number[] {
  const none = new Set<string>()
  const fits = films.map((_, k) => k).filter(k => passes(films[k], w, none) && (order === 'best' || (films[k].n >= 30 && films[k].n <= 300 && (films[k].v ?? 0) >= 7)))
  const score = (k: number) => (order === 'best' ? films[k].q : films[k].v!)
  return fits.sort((a, b) => score(b) - score(a) || films[b].n - films[a].n || a - b).slice(0, top)
}

/** Lower case, no accents, punctuation or spaces: 'Spider-Man' and 'spiderman' become the same. */
export const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]/gu, '')

const grams = (s: string) => {
  const padded = `  ${s} `
  return new Set(Array.from({ length: padded.length - 2 }, (_, i) => padded.slice(i, i + 3)))
}

const folded = new WeakMap<Film[], string[]>()

/** Exact title, titles starting with the query, titles containing it, then close spellings. Better-known films first. */
export function search(films: Film[], query: string, limit = 8): number[] {
  const q = fold(query)
  if (!q) return []
  if (!folded.has(films)) folded.set(films, films.map(f => fold(f.t)))
  const titles = folded.get(films)!
  const found: [number, number, number][] = []
  titles.forEach((t, k) => { if (t.includes(q)) found.push([t === q ? 0 : t.startsWith(q) ? 1 : 2, -films[k].n, k]) })
  if (!found.length && q.length >= 4) {
    const mine = grams(q)
    titles.forEach((t, k) => {
      const other = grams(t)
      let both = 0
      mine.forEach(g => { if (other.has(g)) both++ })
      const close = (2 * both) / (mine.size + other.size)
      if (close >= 0.4) found.push([3 - close, -films[k].n, k])
    })
  }
  return found.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).slice(0, limit).map(x => x[2])
}
