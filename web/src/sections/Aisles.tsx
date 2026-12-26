import { useMemo, useRef, useState } from 'react'
import Cover from '../components/Cover'
import { browse, NO_FILTERS, type Film } from '../lib/engine'
import { coverColour, textOn } from '../lib/genres'

const AISLES = ['Comedy', 'Horror', 'Science Fiction', 'Romance', 'Animation', 'Crime', 'Adventure', 'War', 'Western', 'Documentary', 'Music', 'Mystery']

export default function Aisles({ films, onPick }: { films: Film[]; onPick: (k: number) => void }) {
  const [genre, setGenre] = useState(AISLES[0])
  const [order, setOrder] = useState<'best' | 'hidden'>('best')
  const row = useRef<HTMLUListElement>(null)
  const shelf = useMemo(() => browse(films, { ...NO_FILTERS, genre }, 12, order), [films, genre, order])
  const show = (g: string, o: 'best' | 'hidden') => { setGenre(g); setOrder(o); row.current?.scrollTo({ left: 0 }) }
  return (
    <section className="sec sheet" id="aisles">
      <div className="wrap">
        <div className="heads">
          <h2>Walk the aisles</h2>
          <div className="switch" role="group" aria-label="Which films">
            <button aria-pressed={order === 'best'} onClick={() => show(genre, 'best')}>Best rated</button>
            <button aria-pressed={order === 'hidden'} onClick={() => show(genre, 'hidden')}>Few people know</button>
          </div>
        </div>
        <div className="signs" role="group" aria-label="Genre">
          {AISLES.map(g => <button key={g} aria-pressed={g === genre} onClick={() => show(g, order)}
            style={g === genre ? { background: coverColour([g]), color: textOn(coverColour([g])), borderColor: 'transparent' } : undefined}>{g}</button>)}
        </div>
      </div>
      <div className="run" style={{ borderColor: coverColour([genre]) }}>
        <ul ref={row} tabIndex={0} aria-label={`${genre}, ${order === 'best' ? 'best rated' : 'few people know'}`}>
          {shelf.map(k => (
            <li key={k}><button className="open" onClick={() => onPick(k)}><Cover film={films[k]} size="small" /><span className="t">{films[k].t}</span>
              <span className="m">{[films[k].y, films[k].v !== null ? `${films[k].v!.toFixed(1)}/10` : ''].filter(Boolean).join(', ')}</span></button></li>
          ))}
        </ul>
      </div>
      {order === 'hidden' && <p className="wrap tip">Rated 7 or more by 30 to 300 people on TMDB.</p>}
    </section>
  )
}
