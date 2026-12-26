import { useMemo, useRef, useState } from 'react'
import FilmCard from '../components/FilmCard'
import Icon from '../components/Icon'
import { browse, NO_FILTERS, type Film } from '../lib/engine'
import { coverColour, textOn } from '../lib/genres'

const AISLES = ['Comedy', 'Horror', 'Science Fiction', 'Romance', 'Animation', 'Crime', 'Adventure', 'War', 'Western', 'Documentary', 'Music', 'Mystery']

interface Props { films: Film[]; saved: number[]; onSave: (id: number) => void; onPick: (k: number) => void }

export default function Aisles({ films, saved, onSave, onPick }: Props) {
  const [genre, setGenre] = useState(AISLES[0])
  const [order, setOrder] = useState<'best' | 'hidden'>('best')
  const row = useRef<HTMLUListElement>(null)
  const shelf = useMemo(() => browse(films, { ...NO_FILTERS, genres: [genre] }, 18, order), [films, genre, order])
  const show = (g: string, o: 'best' | 'hidden') => { setGenre(g); setOrder(o); row.current?.scrollTo({ left: 0 }) }
  const slide = (way: 1 | -1) => row.current?.scrollBy({ left: way * row.current.clientWidth * 0.7, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  return (
    <section className="sec sheet" id="aisles">
      <div className="wrap">
        <div className="heads">
          <h2>Walk the aisles</h2>
          <div className="tools">
          <div className="switch" role="group" aria-label="Which films">
            <button aria-pressed={order === 'best'} onClick={() => show(genre, 'best')}>Best rated</button>
            <button aria-pressed={order === 'hidden'} onClick={() => show(genre, 'hidden')}>Few people know</button>
          </div>
          <div className="arrows"><button onClick={() => slide(-1)} aria-label="Earlier films"><Icon name="back" /></button><button onClick={() => slide(1)} aria-label="More films"><Icon name="next" /></button></div>
          </div>
        </div>
        <div className="signs" role="group" aria-label="Genre">
          {AISLES.map(g => <button key={g} aria-pressed={g === genre} onClick={() => show(g, order)}
            style={g === genre ? { background: coverColour([g]), color: textOn(coverColour([g])), borderColor: 'transparent' } : undefined}>{g}</button>)}
        </div>
      </div>
      <div className="run" style={{ borderColor: coverColour([genre]) }}>
        <ul ref={row} tabIndex={0} aria-label={`${genre}, ${order === 'best' ? 'best rated' : 'few people know'}`}>
          {shelf.map(k => <FilmCard key={k} film={films[k]} saved={saved.includes(films[k].i)} onOpen={() => onPick(k)} onSave={() => onSave(films[k].i)} sizes="(max-width: 620px) 150px, 190px" />)}
        </ul>
      </div>
      {order === 'hidden' && <p className="wrap tip">Rated 7 or more by 30 to 300 people on TMDB.</p>}
    </section>
  )
}
