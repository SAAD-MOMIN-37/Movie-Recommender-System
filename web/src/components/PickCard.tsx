import Cover from './Cover'
import type { Film, Pick } from '../lib/engine'

export const CLUES = ['Story', 'Themes', 'Genre', 'Cast', 'Director']

/** The strongest things in common, in plain words. People first, because they are the easiest to recognise. */
export function reasons({ parts, shared }: Pick): string[] {
  const [story, themes, genres, cast, director] = shared
  const out: string[] = []
  if (director.length) out.push(`Directed by ${director[0]}`)
  if (cast.length) out.push(`With ${cast.join(', ')}`)
  if (themes.length) out.push(`Themes: ${themes.slice(0, 2).join(', ')}`)
  // One stray word in common is not a reason worth showing, so the plot has to have done real work.
  if (story.length && parts[0] >= 0.25) out.push(`In both plots: ${story[0]}`)
  if (out.length < 2 && genres.length) out.push(`Also ${genres.slice(0, 2).join(' and ').toLowerCase()}`)
  return out.slice(0, 3)
}

interface Props {
  film: Film; pick: Pick; rank: number; saved: boolean; canMix: boolean
  onOpen: () => void; onMix: () => void; onSave: () => void
}

export default function PickCard({ film, pick, rank, saved, canMix, onOpen, onMix, onSave }: Props) {
  const split = pick.parts.map((p, j) => [CLUES[j], Math.round(p * 100)] as const).filter(([, p]) => p > 0)
  return (
    <li className="pick">
      <button className="open" onClick={onOpen} aria-label={`${film.t}, ${film.y}. Show films like this`}>
        <span className="rank" aria-hidden="true">{rank}</span>
        <Cover film={film} size="small" />
        <span className="t">{film.t}</span>
        <span className="m">{[film.y, film.rt ? `${film.rt} min` : '', film.v !== null ? `${film.v.toFixed(1)}/10` : ''].filter(Boolean).join(', ')}</span>
      </button>
      <ul className="why">{reasons(pick).map(r => <li key={r}>{r}</li>)}</ul>
      <div className="split" role="img" aria-label={`Matched on ${split.map(([n, p]) => `${n.toLowerCase()} ${p}%`).join(', ')}`} title={split.map(([n, p]) => `${n} ${p}%`).join(', ')}>
        {pick.parts.map((p, j) => p > 0 && <i key={j} className={`clue-${j}`} style={{ flexGrow: p }} />)}
      </div>
      <div className="acts">
        {canMix && <button className="link" onClick={onMix} aria-label={`Add ${film.t} to the films you liked`}>Liked it too</button>}
        <button className="link" onClick={onSave} aria-pressed={saved} aria-label={`${saved ? 'Remove' : 'Save'} ${film.t}`}>{saved ? 'Saved' : 'Save'}</button>
      </div>
    </li>
  )
}
