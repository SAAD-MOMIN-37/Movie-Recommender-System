import { useEffect, useState } from 'react'
import { posterFor, type Film } from '../lib/catalog'
import { coverColour, textOn } from '../lib/genres'

export default function Cover({ film, size }: { film: Film; size: 'large' | 'small' }) {
  const [src, setSrc] = useState<string | null>(null)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    let live = true
    setSrc(null); setBroken(false)
    posterFor(film.i).then(p => { if (live) setSrc(p) })
    return () => { live = false }
  }, [film.i])

  if (src && !broken) return <div className={`cover ${size}`}><img src={src} alt="" loading="lazy" onError={() => setBroken(true)} /></div>
  const bg = coverColour(film.g)
  const stripe = film.g[1] ? coverColour(film.g.slice(1)) : textOn(bg)
  return (
    <div className={`cover ${size} made`} style={{ background: bg, color: textOn(bg), ['--stripe' as string]: stripe }} aria-hidden="true">
      <span className="c-title">{film.t}</span>
      <span className="c-year">{film.y}</span>
    </div>
  )
}
