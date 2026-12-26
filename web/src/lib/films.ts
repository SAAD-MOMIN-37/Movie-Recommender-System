import type { Film } from './engine.ts'

/** catalog.json as scripts/export_static.py writes it: one column per field, in film order. */
export interface Packed {
  genres: string[]; i: number[]; t: string[]; y: number[]; g: string[]
  v: (number | null)[]; rt: (number | null)[]; n: number[]; q: number[]; l: string[]; s: Record<string, string>
}

export const unpack = (c: Packed): Film[] => c.i.map((i, k) => {
  const all = [...c.g[k]].map(x => c.genres[x.charCodeAt(0) - 65])
  return {
    i, t: c.t[k], y: c.y[k] ? String(c.y[k]) : '', g: all.slice(0, 3), ag: all.slice(3), v: c.v[k], rt: c.rt[k], n: c.n[k], q: c.q[k] / 1000, l: c.l[k],
    s: c.s[k] ?? c.t[k].toLowerCase().replace(/^the /, ''),
  }
})
