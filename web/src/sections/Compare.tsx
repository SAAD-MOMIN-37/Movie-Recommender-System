import { useMemo, useState } from 'react'
import Cover from '../components/Cover'
import FilmSearch from '../components/FilmSearch'
import Score from '../components/Score'
import { CLUES } from '../components/PickCard'
import type { Engine, Film } from '../lib/engine'

const ordinal = (n: number) => {
  const end = { one: 'st', two: 'nd', few: 'rd', other: 'th' } as Record<string, string>
  return `${n.toLocaleString('en')}${end[new Intl.PluralRules('en', { type: 'ordinal' }).select(n)]}`
}

interface Props { films: Film[]; engine: Engine | null; start: [number, number]; onMix: (ks: number[]) => void }

export default function Compare({ films, engine, start, onMix }: Props) {
  const [[a, b], setPair] = useState(start)
  const same = a === b
  const link = useMemo(() => (engine && !same ? { ...engine.compare(a, b), place: engine.placeOf(a, b) } : null), [engine, a, b, same])
  const side = (k: number, set: (k: number) => void, label: string) => (
    <div className="side"><Cover film={films[k]} size="small" /><p><strong>{films[k].t}</strong> {films[k].y}</p><Score film={films[k]} votes={false} /><FilmSearch films={films} label={label} onPick={set} /></div>
  )
  return (
    <section className="sec counter" id="compare">
      <div className="wrap">
        <h2>What links two films?</h2>
        <p className="lead">Put any two on the counter and see what they share.</p>
        <div className="pair">
          {side(a, k => setPair([k, b]), 'Swap film 1')}
          <div className="link-up" aria-live="polite">
            {link && link.similarity > 0 && <>
              <p className="place">{films[b].t} is the <strong>{link.place === 1 ? 'closest' : `${ordinal(link.place)} closest`}</strong> of {(films.length - 1).toLocaleString('en')} films to {films[a].t}.</p>
              <dl>{CLUES.map((c, j) => (
                <div key={c} className={link.shared[j].length ? '' : 'nothing'}>
                  <dt>{c}</dt><dd>{link.shared[j].length ? link.shared[j].join(', ') : 'Nothing shared'}</dd>
                  <i className={`clue-${j}`} style={{ width: `${link.parts[j] * 100}%` }} />
                </div>
              ))}</dl>
              <button className="more" onClick={() => onMix([a, b])}>Find films like both</button>
            </>}
            {link && link.similarity === 0 && <p className="place">These two share nothing we can see: no plot words, themes, genres or people.</p>}
            {same && <p className="place">That’s the same film twice. Change one of them.</p>}
          </div>
          {side(b, k => setPair([a, k]), 'Swap film 2')}
        </div>
      </div>
    </section>
  )
}
