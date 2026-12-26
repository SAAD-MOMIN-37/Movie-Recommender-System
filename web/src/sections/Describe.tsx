import { useMemo, useState } from 'react'
import Cover from '../components/Cover'
import Reading from '../components/Reading'
import type { Engine, Film } from '../lib/engine'

const ASKS = ['a scary film set in space', 'funny 90s film with Jim Carrey', 'anime about a witch', 'crime by Tarantino', 'like The Matrix but a comedy']

interface Props { films: Film[]; engine: Engine | null; onAsk: (text: string) => void; onPick: (k: number) => void }

export default function Describe({ films, engine, onAsk, onPick }: Props) {
  const [text, setText] = useState(ASKS[0])
  const result = useMemo(() => engine?.describe(text, 3), [engine, text])
  return (
    <section className="sec wrap describe" id="describe">
      <div>
        <h2>No title in mind? Say what you’re after.</h2>
        <p className="lead">Type it in the search box the way you’d say it at the counter. Try one of these.</p>
        <ul className="asks">{ASKS.map(a => <li key={a}><button aria-pressed={a === text} onClick={() => setText(a)}>{a}</button></li>)}</ul>
      </div>
      <div className="answer" aria-live="polite">
        {result && <>
          <p className="you">We look for</p>
          <Reading ask={result.ask} films={films} />
          <ul className="three">{result.picks.map(p => (
            <li key={p.k}><button className="open" onClick={() => onPick(p.k)}><Cover film={films[p.k]} size="small" /><span className="t">{films[p.k].t}</span><span className="m">{films[p.k].y}</span></button></li>
          ))}</ul>
          <button className="more" onClick={() => onAsk(text)}>See all the picks</button>
        </>}
      </div>
    </section>
  )
}
