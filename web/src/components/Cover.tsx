import { useEffect, useRef, useState } from 'react'
import { posterFor, tmdbImage } from '../lib/catalog'
import type { Film } from '../lib/engine'
import { coverColour, textOn } from '../lib/genres'

interface Props {
  film: Film; size: 'large' | 'small'
  /** How wide the cover is drawn, so the browser fetches no more than it needs. */
  sizes?: string
  /** For covers that are on screen straight away. */
  first?: boolean
}

/** A coloured case with the title on it. The poster covers it once it has arrived. */
export default function Cover({ film, size, sizes = '(max-width: 620px) 45vw, 210px', first }: Props) {
  const [found, setFound] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [broken, setBroken] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    setFound(null); setReady(false); setBroken(false)
    if (film.p !== '') return
    // The few films without a TMDB poster are looked up, once the cover is close to the screen.
    let live = true
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      seen.disconnect()
      posterFor(film.i).then(p => { if (live) setFound(p) })
    }, { rootMargin: '300px' })
    if (box.current) seen.observe(box.current)
    return () => { live = false; seen.disconnect() }
  }, [film.i, film.p])

  const bg = coverColour(film.g)
  const stripe = film.g[1] ? coverColour(film.g.slice(1)) : textOn(bg)
  const src = film.p ? tmdbImage(film.p, 342) : found
  return (
    <div ref={box} className={`cover ${size}`} style={{ background: ready ? 'transparent' : bg, color: textOn(bg), ['--stripe' as string]: stripe }} data-ready={ready || undefined} aria-hidden="true">
      <span className="c-title">{film.t}</span>
      <span className="c-year">{film.y}</span>
      {src && !broken && (
        <img key={src} src={src} srcSet={film.p ? [185, 342, 500].map(w => `${tmdbImage(film.p!, w)} ${w}w`).join(', ') : undefined} sizes={film.p ? sizes : undefined}
          alt="" width={342} height={513} decoding="async" loading={first ? 'eager' : 'lazy'} className={ready ? 'in' : ''}
          ref={el => { if (el?.complete && el.naturalWidth) setReady(true) }} onLoad={() => setReady(true)} onError={() => setBroken(true)} />
      )}
    </div>
  )
}
