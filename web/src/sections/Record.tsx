import { useState } from 'react'
import type { Film } from '../lib/engine'
import evaluation from '../lib/evaluation.json'

const tested = evaluation.tested as [number, number, number][][]
const flat = tested.flat()
const all = flat.filter(([, f, o]) => f === o).length
const none = flat.filter(([, f]) => f === 0).length

export default function Record({ films }: { films: Film[] }) {
  const [at, setAt] = useState<[number, number, number] | null>(null)
  return (
    <section className="sec sheet" id="record">
      <div className="wrap record">
        <div>
          <h2>Does it work?</h2>
          <p className="lead">We hand it one film from a series and count how many of the others reach its top five. It never sees titles, so it has to find them from the clues.</p>
          <dl className="score">
            <div><dt>This version</dt><dd><span><i style={{ width: `${evaluation.now.found}%` }} /></span><b>{Math.round(evaluation.now.found)} in 100</b></dd></div>
            <div><dt>First version</dt><dd><span><i style={{ width: `${evaluation.first.found}%` }} /></span><b>{Math.round(evaluation.first.found)} in 100</b></dd></div>
          </dl>
          <p>None of these {flat.length} films were used to tune it. The test shows that related films end up together. It can’t show whether you’ll enjoy a pick.</p>
        </div>
        <figure>
          <div className="dots" role="img" aria-label={`${flat.length} test films: ${all} found the whole series, ${flat.length - all - none} found part of it and ${none} found none`} onMouseLeave={() => setAt(null)}>
            {tested.map((group, g) => <span key={g}>{group.map(x => <i key={x[0]} className={x[1] === x[2] ? 'all' : x[1] ? 'some' : 'none'} onMouseEnter={() => setAt(x)} onClick={() => setAt(x)} />)}</span>)}
          </div>
          <figcaption>
            <ul className="key"><li><i className="dot all" />Whole series found ({all})</li><li><i className="dot some" />Part of it ({flat.length - all - none})</li><li><i className="dot none" />None ({none})</li></ul>
            <p>{at ? `${films[at[0]].t}: found ${at[1]} of ${at[2]}` : 'One dot per film, grouped by series. Point at one to see which it is.'}</p>
          </figcaption>
        </figure>
      </div>
    </section>
  )
}
