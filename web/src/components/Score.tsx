import type { Film } from '../lib/engine'

const short = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/** The TMDB rating out of ten, drawn as five stars, with how many people gave it. */
export default function Score({ film, votes = true }: { film: Film; votes?: boolean }) {
  if (film.v === null) return <span className="rate few">Too few ratings</span>
  return (
    <span className="rate" role="img" aria-label={`Rated ${film.v.toFixed(1)} out of 10 by ${film.n.toLocaleString('en')} people on TMDB`}>
      <b>{film.v.toFixed(1)}</b><i className="stars" style={{ ['--full' as string]: `${film.v * 10}%` }} />{votes && <small>{short.format(film.n)} votes</small>}
    </span>
  )
}
