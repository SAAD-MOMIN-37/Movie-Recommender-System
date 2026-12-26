import type { Film } from '../lib/engine'
import { coverColour, textOn } from '../lib/genres'

/** A row of rental cases seen from the side. Colour is the main genre, the band is the second one. */
export default function Spines({ films, shelf, onPick }: { films: Film[]; shelf: number[]; onPick: (k: number) => void }) {
  return (
    <ul className="spines" aria-label="Films to start with">
      {shelf.map(k => {
        const f = films[k]
        const bg = coverColour(f.g)
        return (
          <li key={k}>
            <button onClick={() => onPick(k)} aria-label={`${f.t}, ${f.y}`}
              style={{ background: bg, color: textOn(bg), height: 214 + (f.i % 5) * 9, ['--stripe' as string]: f.g[1] ? coverColour(f.g.slice(1)) : textOn(bg) }}>
              <span>{f.t}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
