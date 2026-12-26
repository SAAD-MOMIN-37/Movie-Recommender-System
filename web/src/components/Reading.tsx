import type { Ask, Kind } from '../lib/describe'
import type { Film } from '../lib/engine'

const names = new Intl.DisplayNames(['en'], { type: 'language' })
const SAY: Record<Kind, (t: string) => string> = {
  like: t => `Like ${t}`, when: t => t, length: t => t, genre: t => t, without: t => `No ${t.toLowerCase()}`, language: t => `In ${names.of(t === 'cn' ? 'yue' : t)}`,
  rating: t => `Rated ${t}`, person: t => `With ${t}`, director: t => `By ${t}`, about: t => `About ${t}`,
}

/** How a described search was understood, so a wrong turn is easy to spot. */
export default function Reading({ ask, films }: { ask: Ask; films: Film[] }) {
  return (
    <ul className="reading" aria-label="How we read it">
      {ask.understood.map(([kind, t]) => <li key={kind + t}>{SAY[kind](kind === 'like' ? films[Number(t)].t : t)}</li>)}
    </ul>
  )
}
