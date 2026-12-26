/** Posters come from TMDB. Some networks block it, so each can also come through our own address (functions/api/picture.ts). */
export type Source = 'tmdb' | 'ours'

let rescued = 0

/** Where to look first: TMDB, unless it has failed several times on this visit where our address worked. */
export const firstSource = (): Source => (rescued < 3 ? 'tmdb' : 'ours')
export const otherSource = (s: Source): Source => (s === 'tmdb' ? 'ours' : 'tmdb')
export const worked = (s: Source) => { if (s === 'ours') rescued++ }

export const posterImage = (name: string, width: number, source = firstSource()) =>
  source === 'tmdb' ? `https://image.tmdb.org/t/p/w${width}/${name}.jpg` : `/api/picture?name=${name}&width=${width}`

export const posterSet = (name: string, source: Source) => [185, 342, 500].map(w => `${posterImage(name, w, source)} ${w}w`).join(', ')
