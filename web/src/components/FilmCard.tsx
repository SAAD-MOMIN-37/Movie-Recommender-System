import Cover from './Cover'
import SaveButton from './SaveButton'
import Score from './Score'
import type { Film } from '../lib/engine'

/** A film on a shelf: the poster, its name and its rating. */
export default function FilmCard({ film, saved, onOpen, onSave, sizes }: { film: Film; saved: boolean; onOpen: () => void; onSave: () => void; sizes?: string }) {
  return (
    <li className="case">
      <button className="open" onClick={onOpen} aria-label={`${film.t}, ${film.y}. Show films like this`}><Cover film={film} size="small" sizes={sizes} /></button>
      <div className="label"><p className="t">{film.t}</p><p className="m">{film.y}</p><div className="row"><Score film={film} votes={false} /><SaveButton title={film.t} saved={saved} onSave={onSave} /></div></div>
    </li>
  )
}
