// Reads a plain request such as "a funny 90s film with Jim Carrey". Mirrors recommender/describe.py step by step.
import type { Film, ModelInfo } from './engine'

export interface Lexicon {
  genres: Record<string, string>; languages: Record<string, string>
  short: string[]; good: string[]; negate: string[]; between: string[]; ignore: string[]
}
export type Kind = 'like' | 'when' | 'length' | 'genre' | 'without' | 'language' | 'rating' | 'person' | 'director' | 'about'
export interface Ask {
  liked: number[]; terms: number[]; genres: string[]; notGenres: string[]; people: number[][]
  from: number; to: number; maxRuntime: number; minRating: number; language: string
  understood: [Kind, string][]; ignored: string[]
}

export const words = (text: string) =>
  text.toLowerCase().replace(/\u2019/g, "'").normalize('NFKD').replace(/\p{M}/gu, '').match(/[a-z0-9]+(?:'[a-z0-9]+)?/g) ?? []

const own = <T,>(o: Record<string, T>, k: string): T | undefined => (Object.hasOwn(o, k) ? o[k] : undefined)

/** `titles` maps a folded title to its best-known film; `votes` is the total votes of the films that have each term. */
export function createReader(films: Film[], info: ModelInfo, titles: Map<string, number>, votes: Float64Array) {
  const lex = info.lexicon
  const vocab = info.terms
  const each = (field: string, f: (t: number) => void) => {
    const j = info.fields.indexOf(field)
    for (let t = info.starts[j]; t < info.starts[j + 1]; t++) f(t)
  }
  const story = new Map<string, number>()
  const genre = new Map<string, number>()
  const themes = new Map<string, number>()
  const people = new Map<string, { cast?: number; director?: number }>()
  const fame = new Map<string, number>()
  each('story', t => story.set(vocab[t], t))
  each('genres', t => genre.set(vocab[t], t))
  each('keywords', t => { const w = words(vocab[t]).join(' '); if (!themes.has(w)) themes.set(w, t) })
  for (const role of ['cast', 'director'] as const) {
    each(role, t => {
      const name = words(vocab[t]).join(' ')
      const p = people.get(name) ?? {}
      p[role] ??= t
      people.set(name, p)
      fame.set(name, (fame.get(name) ?? 0) + votes[t])
    })
  }
  const surname = new Map<string, string>()
  for (const name of [...people.keys()].sort((a, b) => fame.get(b)! - fame.get(a)! || (a < b ? -1 : 1))) {
    const last = name.split(' ').at(-1)!
    if (name.includes(' ') && last.length >= 4 && !surname.has(last)) surname.set(last, name)
  }

  return (text: string): Ask => {
    const w = words(text).slice(0, 40)
    const used = w.map(() => false)
    const got: Ask = {
      liked: [], terms: [], genres: [], notGenres: [], people: [], from: 0, to: 9999, maxRuntime: 0, minRating: 0, language: '', understood: [], ignored: [],
    }
    const say = (kind: Kind, what: string) => got.understood.push([kind, what])
    const phrase = (i: number, n: number) => (i + n <= w.length && !used.slice(i, i + n).includes(true) ? w.slice(i, i + n).join(' ') : null)
    const take = (i: number, n: number) => used.fill(true, i, i + n)
    const term = (t: number) => (got.terms.includes(t) ? false : !!got.terms.push(t))

    // Films to resemble: "like Alien", "similar to Up and Shrek".
    for (let i = 0; i < w.length; i++) {
      let j = w[i] === 'like' ? i + 1 : w[i] === 'similar' && w[i + 1] === 'to' ? i + 2 : 0
      while (j && got.liked.length < 3) {
        let n = 8
        let k: number | undefined
        for (; n > 0; n--) {
          const p = phrase(j, n)
          k = p ? titles.get(p.replace(/[ ']/g, '')) : undefined
          if (k !== undefined) break
        }
        if (k === undefined) break
        if (!got.liked.includes(k)) { got.liked.push(k); say('like', String(k)) }
        take(j, n)
        j = ['and', 'or'].includes(w[j + n]) ? j + n + 1 : 0
      }
    }

    // Years and length.
    w.forEach((t, i) => {
      if (used[i]) return
      const before = w[i - 1] ?? ''
      const decade = /^(19|20)?(\d)0'?s$/.exec(t)
      if (decade) {
        const start = Number(decade[1] ?? (Number(decade[2]) >= 2 ? 19 : 20)) * 100 + Number(decade[2]) * 10
        got.from = start; got.to = start + 9
        say('when', `${start}s`); take(i, 1)
      } else if (/^(19\d\d|20[01]\d)$/.test(t)) {
        const year = Number(t)
        if (before === 'before') { got.from = 1; got.to = year - 1 }
        else if (before === 'after' || before === 'since') { got.from = year + (before === 'after' ? 1 : 0); got.to = 9998 }
        else got.from = got.to = year
        say('when', ['before', 'after', 'since'].includes(before) ? `${before} ${t}` : t); take(i, 1)
      } else if (/^\d{1,3}$/.test(t) && /^(min|mins|minutes?|hours?)$/.test(w[i + 1] ?? '')) {
        const minutes = Number(t) * (w[i + 1].startsWith('hour') ? 60 : 1)
        if (minutes >= 30) { got.maxRuntime = minutes; say('length', `up to ${minutes} min`); take(i, 2) }
      }
    })

    // Genres, languages, "short" and "good".
    for (let i = 0; i < w.length; i++) {
      for (const n of [2, 1]) {
        const p = phrase(i, n)
        if (p === null) continue
        const back = i >= 2 && lex.between.includes(w[i - 1]) ? i - 2 : i - 1
        const negated = back >= 0 && lex.negate.includes(w[back])
        const g = own(lex.genres, p)
        const l = own(lex.languages, p)
        const known = g !== undefined && genre.has(g)
        if (known) {
          const list = negated ? got.notGenres : got.genres
          if (!list.includes(g)) { list.push(g); say(negated ? 'without' : 'genre', g) }
          if (!negated) term(genre.get(g)!)
        }
        if (l && !negated) { got.language = l; say('language', l) }
        if (lex.short.includes(p) && !negated && !got.maxRuntime) { got.maxRuntime = 90; say('length', 'up to 90 min') }
        else if (lex.good.includes(p) && !negated) {
          if (!got.minRating) say('rating', '7 or more')
          got.minRating = 7
        } else if (!g && !(l && !negated)) continue
        take(i, n)
        break
      }
    }

    // People, by full name, or by surname after "by", "with" and the like.
    for (let i = 0; i < w.length; i++) {
      const before = w[i - 1] ?? ''
      for (const n of [4, 3, 2, 1]) {
        const p = phrase(i, n)
        if (p === null) continue
        const name = n > 1 ? (people.has(p) ? p : undefined)
          : ['by', 'with', 'from', 'starring', 'featuring', 'directed'].includes(before) ? surname.get(p) : undefined
        if (!name) continue
        const roles = people.get(name)!
        const only = before === 'by' ? roles.director : undefined
        const terms = only !== undefined ? [only] : [roles.cast, roles.director].filter(t => t !== undefined)
        if (!got.people.some(x => x.join() === terms.join())) {
          got.people.push(terms)
          say(only !== undefined ? 'director' : 'person', vocab[terms[0]])
          terms.forEach(term)
        }
        take(i, n)
        break
      }
    }

    // Themes, then plot words. A word can be both.
    const free = w.map((t, i) => !used[i] && !lex.ignore.includes(t))
    const known = w.map(() => false)
    for (const n of [4, 3, 2, 1]) {
      for (let i = 0; i < w.length; i++) {
        const p = phrase(i, n)
        if (p === null || !free[i] || !free[i + n - 1] || known.slice(i, i + n).includes(true)) continue
        const form = [p, `${p}s`, p.endsWith('s') ? p.slice(0, -1) : p].find(f => themes.has(f))
        if (form === undefined) continue
        const t = themes.get(form)!
        if (term(t)) say('about', vocab[t])
        known.fill(true, i, i + n)
      }
    }
    w.forEach((t, i) => {
      if (!free[i]) return
      const s = story.get(t)
      if (s !== undefined) { if (term(s) && !known[i]) say('about', t) }
      else if (!known[i] && !got.ignored.includes(t)) got.ignored.push(t)
    })
    return got
  }
}
