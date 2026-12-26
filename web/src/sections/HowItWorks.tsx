import { useState } from 'react'
import { CLUES } from '../components/PickCard'
import type { Engine, Film } from '../lib/engine'

const WEIGHTS = [42, 21, 13, 20, 4]

export default function HowItWorks({ films, engine, examples }: { films: Film[]; engine: Engine | null; examples: number[] }) {
  const [k, setK] = useState(examples[0])
  const clues = engine?.clues(k)
  return (
    <section className="sec wrap how" id="how">
      <div className="steps">
        <h2>It reads the back of the box</h2>
        <ol>
          <li><h3>Collect the clues</h3><p>Every film is reduced to five kinds of clue: words from its plot, its themes, its genres, its first five cast members and its director.</p></li>
          <li><h3>Weigh them</h3><p>Rare clues count for more. “Gotham City” says far more about a film than “love”. The kinds are weighted too, as the box shows.</p></li>
          <li><h3>Compare them all</h3><p>Your film is matched against {(films.length - 1).toLocaleString('en')} others, here in your browser. A good rating settles near-ties.</p></li>
        </ol>
      </div>
      <div className="back">
        <div className="pickbox" role="group" aria-label="Which film">{examples.map(x => <button key={x} aria-pressed={x === k} onClick={() => setK(x)}>{films[x].t}</button>)}</div>
        <div className="box">
          <p className="box-title">{films[k].t}<span>{films[k].y}</span></p>
          <dl>{CLUES.map((c, j) => (
            <div key={c}><dt>{c}<b>{WEIGHTS[j]}%</b></dt><dd>{clues?.[j].length ? clues[j].join(', ') : 'None on record'}</dd><i className={`clue-${j}`} style={{ width: `${(WEIGHTS[j] / 42) * 100}%` }} /></div>
          ))}</dl>
          <p className="fine">The strongest clues for this film, and how much each kind can count towards a match.</p>
        </div>
      </div>
    </section>
  )
}
