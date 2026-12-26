import { useEffect, useRef, useState } from 'react'
import { posterFor } from '../lib/catalog'
import type { Film } from '../lib/engine'
import { coverColour, textOn } from '../lib/genres'

export default function Cover({ film, size }: { film: Film; size: 'large' | 'small' }) {
  const [src, setSrc] = useState<string | null>(null)
  const [broken, setBroken] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let live = true
    setSrc(null); setBroken(false)
    // Posters are only asked for once the cover is close to the screen.
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      seen.disconnect()
      posterFor(film.i).then(p => { if (live) setSrc(p) })
    }, { rootMargin: '200px' })
    if (box.current) seen.observe(box.current)
    return () => { live = false; seen.disconnect() }
  }, [film.i])

  if (src && !broken) return <div ref={box} className={`cover ${size}`}><img src={src} alt="" loading="lazy" onError={() => setBroken(true)} /></div>
  const bg = coverColour(film.g)
  const stripe = film.g[1] ? coverColour(film.g.slice(1)) : textOn(bg)
  return (
    <div ref={box} className={`cover ${size} made`} style={{ background: bg, color: textOn(bg), ['--stripe' as string]: stripe }} aria-hidden="true">
      <span className="c-title">{film.t}</span>
      <span className="c-year">{film.y}</span>
    </div>
  )
}
