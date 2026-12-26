import { useEffect, useRef, useState } from 'react'
import { posterFor } from '../lib/catalog'
import type { Film } from '../lib/engine'
import { coverColour, textOn } from '../lib/genres'
import { firstSource, otherSource, posterImage, posterSet, worked } from '../lib/pictures'

interface Props {
  film: Film; size: 'large' | 'small'
  /** How wide the cover is drawn, so the browser fetches no more than it needs. */
  sizes?: string
  /** For covers that are on screen straight away. */
  first?: boolean
}

/** A coloured case with the title on it. The poster covers it once it has arrived. */
export default function Cover(props: Props) {
  // A new film or poster starts afresh. Resetting in an effect instead could undo a second try that had already begun.
  return <Case key={`${props.film.i} ${props.film.p}`} {...props} />
}

function Case({ film, size, sizes = '(max-width: 620px) 45vw, 210px', first }: Props) {
  const [found, setFound] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(0)
  const [source, setSource] = useState(firstSource)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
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
  const src = film.p ? posterImage(film.p, 342, source) : found
  const done = () => { if (film.p && failed && !ready) worked(source); setReady(true) }
  const retry = () => { setFailed(n => n + 1); setSource(otherSource(source)) }
  return (
    <div ref={box} className={`cover ${size}`} style={{ background: ready ? 'transparent' : bg, color: textOn(bg), ['--stripe' as string]: stripe }} data-ready={ready || undefined} aria-hidden="true">
      <span className="c-title">{film.t}</span>
      <span className="c-year">{film.y}</span>
      {src && failed < (film.p ? 2 : 1) && (
        <img key={src} src={src} srcSet={film.p ? posterSet(film.p, source) : undefined} sizes={film.p ? sizes : undefined}
          alt="" width={342} height={513} decoding="async" loading={first ? 'eager' : 'lazy'} className={ready ? 'in' : ''}
          ref={el => { if (el?.complete && el.naturalWidth && !ready) done() }} onLoad={done} onError={retry} />
      )}
    </div>
  )
}
