import { useMemo, useState } from 'react'
import { search, type Film } from '../lib/catalog'

interface Props { films: Film[]; onPick: (k: number) => void; big?: boolean }

export default function FilmSearch({ films, onPick, big }: Props) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const results = useMemo(() => search(films, q), [films, q])
  const pick = (k: number) => { onPick(k); setQ(''); setOpen(false) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return setOpen(false)
    if (!results.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => (h + 1) % results.length) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => (h - 1 + results.length) % results.length) }
    if (e.key === 'Enter') { e.preventDefault(); pick(results[hi]) }
  }
  const showList = open && q.trim() !== ''
  return (
    <div className={`find ${big ? 'big' : ''}`}>
      <label htmlFor="film-q" className="sr">Search for a film</label>
      <input
        id="film-q" value={q} autoComplete="off" spellCheck={false} role="combobox" aria-expanded={showList} aria-controls="film-results"
        aria-activedescendant={showList && results.length ? `opt-${results[hi]}` : undefined}
        placeholder={films.length ? `Search ${films.length.toLocaleString()} films` : 'Loading films…'}
        onChange={e => { setQ(e.target.value); setOpen(true); setHi(0) }} onFocus={() => setOpen(true)} onKeyDown={onKey}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
      />
      {showList && (
        <ul id="film-results" role="listbox" className="results">
          {results.map((k, j) => (
            <li id={`opt-${k}`} key={k} role="option" aria-selected={j === hi} onMouseDown={() => pick(k)} onMouseEnter={() => setHi(j)}>
              <span>{films[k].t}</span><span className="yr">{films[k].y}</span>
            </li>
          ))}
          {results.length === 0 && <li className="none" role="option" aria-selected={false}>No film called “{q}” on these shelves. Check the spelling or try another title.</li>}
        </ul>
      )}
    </div>
  )
}
