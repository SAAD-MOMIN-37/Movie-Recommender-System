import { useId, useMemo, useRef, useState } from 'react'
import Icon from './Icon'
import { posterImage } from '../lib/pictures'
import { fold, search, type Film } from '../lib/engine'

interface Props {
  films: Film[]; onPick: (k: number) => void; big?: boolean; label?: string; skip?: number[]
  /** When given, the box also takes plain descriptions. */
  onAsk?: (text: string) => void
}

const NONE: number[] = []

export default function FilmSearch({ films, onPick, onAsk, big, label, skip = NONE }: Props) {
  const id = useId()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const box = useRef<HTMLInputElement>(null)
  const found = useMemo(() => search(films, q, 8 + skip.length).filter(k => !skip.includes(k)).slice(0, onAsk ? 6 : 8), [films, q, skip, onAsk])
  const text = q.trim()
  const asks = !!onAsk && text.length > 2
  // A real title match goes first. Guesses at a misspelt title come after the description.
  const titled = found.length > 0 && fold(films[found[0]].t).includes(fold(q))
  const wordy = text.split(/\s+/).length > 2
  const options: (number | 'ask')[] = !asks ? found : titled || (found.length > 0 && !wordy) ? [...found, 'ask'] : wordy ? ['ask'] : ['ask', ...found]
  const pick = (o: number | 'ask') => { if (o === 'ask') onAsk!(text); else onPick(o); setQ(''); setOpen(false) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return setOpen(false)
    if (!options.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi(h => (h + 1) % options.length) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => (h - 1 + options.length) % options.length) }
    if (e.key === 'Enter') { e.preventDefault(); pick(options[Math.min(hi, options.length - 1)]) }
  }
  const showList = open && text !== ''
  return (
    <div className={`find ${big ? 'big' : ''}`}>
      <label htmlFor={id} className="sr">{label ?? 'Search by title, or describe a film'}</label>
      <div className="search-box">
      <span className="glass"><Icon name="search" /></span>
      <input
        ref={box} id={id} value={q} maxLength={200} autoComplete="off" spellCheck={false} role="combobox" aria-expanded={showList} aria-controls={`${id}-list`}
        aria-activedescendant={showList && options.length ? `${id}-${options[hi]}` : undefined}
        placeholder={!films.length ? 'Loading films…' : label ?? 'A title, or “funny 90s film with Jim Carrey”'}
        onChange={e => { setQ(e.target.value); setOpen(true); setHi(0) }} onFocus={() => setOpen(true)} onKeyDown={onKey}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
      />
      {q && <button type="button" className="wipe" aria-label="Clear the search" onMouseDown={e => e.preventDefault()} onClick={() => { setQ(''); setHi(0); box.current?.focus() }}><Icon name="close" /></button>}
      </div>
      {showList && (
        <ul id={`${id}-list`} role="listbox" className="results">
          {options.map((o, j) => (
            <li id={`${id}-${o}`} key={o} role="option" aria-selected={j === hi} onMouseDown={() => pick(o)} onMouseEnter={() => setHi(j)} className={o === 'ask' ? 'ask' : undefined}>
              {o === 'ask' ? <><Icon name="search" /><span className="hit">Find films that fit “{text}”</span></> : <>
                {films[o].p ? <img src={posterImage(films[o].p!, 92)} alt="" width={34} height={51} /> : <span className="blank" />}
                <span className="hit"><b>{films[o].t}</b><span className="yr">{[films[o].y, films[o].g[0]].filter(Boolean).join(', ')}</span></span>
                {films[o].v !== null && <span className="yr num">{films[o].v!.toFixed(1)}</span>}</>}
            </li>
          ))}
          {options.length === 0 && <li className="none" role="option" aria-selected={false}>No film called “{q}” on these shelves. Check the spelling or try another title.</li>}
        </ul>
      )}
    </div>
  )
}
