import { useMemo } from 'react'
import { NO_FILTERS, type Film, type Filters } from '../lib/engine'

const DECADES: [string, number, number][] = [['2010s', 2010, 2019], ['2000s', 2000, 2009], ['1990s', 1990, 1999], ['1980s', 1980, 1989], ['1970s', 1970, 1979], ['Before 1970', 1, 1969]]
const names = new Intl.DisplayNames(['en'], { type: 'language' })
const languageName = (code: string) => (code === 'cn' ? 'Cantonese' : names.of(code) ?? code)

interface Props { films: Film[]; filters: Filters; onChange: (f: Filters) => void }

export default function FilterBar({ films, filters, onChange }: Props) {
  const genres = useMemo(() => [...new Set(films.flatMap(f => [...f.g, ...f.ag]))].sort(), [films])
  const languages = useMemo(() => {
    const count = new Map<string, number>()
    films.forEach(f => count.set(f.l, (count.get(f.l) ?? 0) + 1))
    return [...count].filter(([, n]) => n >= 5).map(([l]) => l).sort((a, b) => languageName(a).localeCompare(languageName(b)))
  }, [films])
  const set = (part: Partial<Filters>) => onChange({ ...filters, ...part })
  const on = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS)

  return (
    <fieldset className="filters">
      <legend className="sr">Narrow the picks</legend>
      <label>Genre
        <select value={filters.genre} onChange={e => set({ genre: e.target.value })}>
          <option value="">Any</option>{genres.map(g => <option key={g}>{g}</option>)}
        </select>
      </label>
      <label>Released
        <select value={`${filters.from}-${filters.to}`} onChange={e => { const [from, to] = e.target.value.split('-').map(Number); set({ from, to }) }}>
          <option value="0-9999">Any time</option>{DECADES.map(([label, a, b]) => <option key={label} value={`${a}-${b}`}>{label}</option>)}
        </select>
      </label>
      <label>Length
        <select value={filters.maxRuntime} onChange={e => set({ maxRuntime: Number(e.target.value) })}>
          <option value={0}>Any</option><option value={90}>Up to 1 h 30</option><option value={120}>Up to 2 hours</option>
        </select>
      </label>
      <label>TMDB rating
        <select value={filters.minRating} onChange={e => set({ minRating: Number(e.target.value) })}>
          <option value={0}>Any</option><option value={6}>6 or more</option><option value={7}>7 or more</option><option value={8}>8 or more</option>
        </select>
      </label>
      <label>Language
        <select value={filters.language} onChange={e => set({ language: e.target.value })}>
          <option value="">Any</option>{languages.map(l => <option key={l} value={l}>{languageName(l)}</option>)}
        </select>
      </label>
      <label className="check"><input type="checkbox" checked={filters.skipSeries} onChange={e => set({ skipSeries: e.target.checked })} />Leave out sequels</label>
      {on && <button type="button" className="link" onClick={() => onChange(NO_FILTERS)}>Clear filters</button>}
    </fieldset>
  )
}
