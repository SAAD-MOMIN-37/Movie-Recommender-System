import { useState } from 'react'
import { posterImage } from '../lib/pictures'
import type { Film } from '../lib/engine'
import { coverColour, textOn } from '../lib/genres'
import Cover from './Cover'
import Score from './Score'

/** A row of rental cases seen from the side. Colour is the main genre, the band is the second one. Pointing at one shows its front. */
export default function Spines({ films, shelf, onPick }: { films: Film[]; shelf: number[]; onPick: (k: number) => void }) {
  const [out, setOut] = useState<{ k: number; x: number; y: number } | null>(null)
  const [warm, setWarm] = useState(false)
  const show = (k: number, el: HTMLElement) => {
    const at = el.getBoundingClientRect(), rack = el.closest('.rack')!.getBoundingClientRect()
    setOut({ k, x: Math.min(Math.max(at.left + at.width / 2 - rack.left, 90), rack.width - 90), y: el.offsetHeight + 30 })
  }
  return (
    <div className="rack" onMouseEnter={() => setWarm(true)} onMouseLeave={() => setOut(null)}>
      <ul className="spines" aria-label="Films to start with">
        {shelf.map(k => {
          const f = films[k]
          const bg = coverColour(f.g)
          return (
            <li key={k}>
              <button onClick={() => onPick(k)} aria-label={`${f.t}, ${f.y}`} onMouseEnter={e => show(k, e.currentTarget)} onFocus={e => show(k, e.currentTarget)} onBlur={() => setOut(null)}
                style={{ background: bg, color: textOn(bg), height: 214 + (f.i % 5) * 9, ['--stripe' as string]: f.g[1] ? coverColour(f.g.slice(1)) : textOn(bg) }}>
                <span>{f.t}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {out && <div className="peek" key={out.k} style={{ left: out.x, bottom: out.y }} aria-hidden="true"><Cover film={films[out.k]} size="small" sizes="150px" first /><Score film={films[out.k]} votes={false} /></div>}
      {/* Fetch the fronts on the first visit, so each one is there when its case is pulled out. */}
      {warm && <div hidden>{shelf.map(k => films[k].p && <img key={k} src={posterImage(films[k].p!, 185)} alt="" />)}</div>}
    </div>
  )
}
