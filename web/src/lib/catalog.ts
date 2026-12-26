export interface Film { i: number; t: string; y: string; g: string[]; v: number | null; rt: number | null; r: [number, number][] }

export const loadCatalog = () => fetch('/data/catalog.json').then(r => r.json() as Promise<Film[]>)
export const loadOverviews = () => fetch('/data/overviews.json').then(r => r.json() as Promise<Record<string, string>>)

const posters = new Map<number, Promise<string | null>>()
/** Poster URL from the edge function, which holds the OMDb key. Null when there is none. */
export function posterFor(id: number) {
  if (!posters.has(id)) {
    posters.set(id, fetch(`/api/poster?id=${id}`).then(r => (r.ok ? r.json() : { poster: null })).then(d => d.poster ?? null).catch(() => null))
  }
  return posters.get(id)!
}

/** Exact title first, then titles starting with the query, then titles containing it. */
export function search(films: Film[], q: string, limit = 8) {
  const s = q.trim().toLowerCase()
  if (!s) return []
  const ranked: [number, number][] = []
  films.forEach((f, k) => {
    const t = f.t.toLowerCase()
    if (t.includes(s)) ranked.push([t === s ? 0 : t.startsWith(s) ? 1 : 2, k])
  })
  return ranked.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, limit).map(([, k]) => k)
}
