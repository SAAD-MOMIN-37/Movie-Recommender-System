import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import Icon from './Icon'
import { NO_FILTERS, passes, type Film, type Filters, type Pool } from '../lib/engine'
import { coverColour } from '../lib/genres'

/** Decades stand on the shelf as film cases: name, first year, last year, colour, text colour, height. */
const DECADES: [string, number, number, string, string, number][] = [
  ['Before 1970', 1, 1969, '#3B3F4A', '#FFFFFF', 128], ['1970s', 1970, 1979, '#0B7573', '#FFFFFF', 144], ['1980s', 1980, 1989, '#6D3FA6', '#FFFFFF', 136],
  ['1990s', 1990, 1999, '#B93A22', '#FFFFFF', 150], ['2000s', 2000, 2009, '#F5C518', '#14204A', 140], ['2010s', 2010, 2019, '#1F6FD1', '#FFFFFF', 146],
]
const LENGTHS: [string, number][] = [['Any', 0], ['Up to 1 h 30', 90], ['Up to 2 hours', 120]]
const RATINGS: [string, number][] = [['Any', 0], ['6 or more', 6], ['7 or more', 7], ['8 or more', 8]]
const SECTIONS = ['Genre', 'Released', 'Length', 'TMDB rating', 'Language'] as const
type Section = (typeof SECTIONS)[number]

const names = new Intl.DisplayNames(['en'], { type: 'language' })
const languageName = (code: string) => { if (code === 'cn') return 'Cantonese'; try { return names.of(code) ?? code } catch { return code } }
const films = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'film' : 'films'}`
const flip = (list: string[], x: string) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x])
const picked = (list: string[]) => (!list.length ? 'Any' : list.length < 3 ? list.join(', ') : `${list.length} picked`)

const PHONE = '(max-width: 620px)'
function usePhone() {
  const [phone, setPhone] = useState(() => matchMedia(PHONE).matches)
  useEffect(() => {
    const m = matchMedia(PHONE)
    const look = () => setPhone(m.matches)
    m.addEventListener('change', look)
    return () => m.removeEventListener('change', look)
  }, [])
  return phone
}

function Tick({ on, count, onChange, children, colour }: { on: boolean; count?: number; onChange: () => void; children: ReactNode; colour?: string }) {
  return (
    <label className="tick">
      <input type="checkbox" checked={on} disabled={!on && count === 0} onChange={onChange} />
      {colour && <i style={{ background: colour }} />}
      <span>{children}</span>
      {count !== undefined && <small>{count.toLocaleString('en')}</small>}
    </label>
  )
}

interface Props {
  films: Film[]; filters: Filters; onChange: (f: Filters) => void
  /** The films these filters choose from, so each option can say how many it would leave. */
  pool: Pool | null
  /** How many films fit now. */
  total: number | null
}

export default function FilterBar({ films: all, filters: f, onChange, pool, total }: Props) {
  const id = useId()
  const phone = usePhone()
  const [open, setOpen] = useState<Section | null>(null)
  const [every, setEvery] = useState(false)
  const sheet = useRef<HTMLDialogElement>(null)
  const set = (part: Partial<Filters>) => onChange({ ...f, ...part })

  const genres = useMemo(() => {
    const n = new Map<string, number>()
    all.forEach(x => new Set([...x.g, ...x.ag]).forEach(g => n.set(g, (n.get(g) ?? 0) + 1)))
    return [...n].filter(([, c]) => c >= 5).sort((a, b) => b[1] - a[1]).map(([g]) => g)
  }, [all])
  const languages = useMemo(() => {
    const n = new Map<string, number>()
    all.forEach(x => n.set(x.l, (n.get(x.l) ?? 0) + 1))
    return [...n].filter(([, c]) => c >= 5).map(([l]) => l).sort((a, b) => languageName(a).localeCompare(languageName(b)))
  }, [all])

  /** What each option would leave if it were the only choice in its section. */
  const counts = useMemo(() => {
    if (!pool) return null
    const n = (part: Partial<Filters>) => pool.films.reduce((c, k) => c + (passes(all[k], { ...f, ...part }, pool.series) ? 1 : 0), 0)
    return {
      genre: new Map(genres.map(g => [g, n({ genres: [g] })])), language: new Map(languages.map(l => [l, n({ languages: [l] })])),
      decade: DECADES.map(([, from, to]) => n({ from, to })), length: LENGTHS.map(([, maxRuntime]) => n({ maxRuntime })), rating: RATINGS.map(([, minRating]) => n({ minRating })),
    }
  }, [pool, all, f, genres, languages])

  const dated = f.from !== NO_FILTERS.from || f.to !== NO_FILTERS.to
  const decade = DECADES.find(([, a, b]) => a === f.from && b === f.to)
  const released = !dated ? 'Any time' : decade?.[0] ?? `${f.from} to ${f.to}`
  const length = !f.maxRuntime ? 'Any' : LENGTHS.find(([, v]) => v === f.maxRuntime)?.[0] ?? `Up to ${f.maxRuntime} min`
  const rating = !f.minRating ? 'Any' : RATINGS.find(([, v]) => v === f.minRating)?.[0] ?? `${f.minRating} or more`
  const now: Record<Section, [string, boolean]> = {
    Genre: [picked(f.genres), f.genres.length > 0], Released: [released, dated], Length: [length, f.maxRuntime > 0],
    'TMDB rating': [rating, f.minRating > 0], Language: [picked(f.languages.map(languageName)), f.languages.length > 0],
  }
  const tags: [string, () => void][] = [
    ...f.genres.map((g): [string, () => void] => [g, () => set({ genres: flip(f.genres, g) })]),
    ...(dated ? [[released, () => set({ from: NO_FILTERS.from, to: NO_FILTERS.to })] as [string, () => void]] : []),
    ...(f.maxRuntime ? [[length, () => set({ maxRuntime: 0 })] as [string, () => void]] : []),
    ...(f.minRating ? [[`Rated ${rating}`, () => set({ minRating: 0 })] as [string, () => void]] : []),
    ...f.languages.map((l): [string, () => void] => [languageName(l), () => set({ languages: flip(f.languages, l) })]),
    ...(f.skipSeries ? [['No sequels', () => set({ skipSeries: false })] as [string, () => void]] : []),
  ]
  const clear = () => onChange(NO_FILTERS)

  const choices = (list: [string, number][], value: number, count: number[] | undefined, pick: (v: number) => void, star = false) => (
    <div className="choices">{list.map(([name, v], j) => (
      <button key={v} type="button" aria-pressed={v === value} disabled={v !== value && count?.[j] === 0} onClick={() => pick(v)}>{star && v > 0 && <Icon name="star" filled />}{name}</button>
    ))}</div>
  )
  const few = phone && !every ? genres.filter((g, j) => j < 6 || f.genres.includes(g)) : genres
  const body: Record<Section, ReactNode> = {
    Genre: <>
      <div className="ticks">{few.map(g => <Tick key={g} on={f.genres.includes(g)} count={counts?.genre.get(g)} colour={coverColour([g])} onChange={() => set({ genres: flip(f.genres, g) })}>{g}</Tick>)}</div>
      {phone && !every && <button type="button" className="link" onClick={() => setEvery(true)}>Show all genres</button>}
    </>,
    Released: <div className="decades">{DECADES.map(([name, from, to, background, color, height], j) => {
      const on = decade?.[0] === name
      return (
        <button key={name} type="button" aria-pressed={on} disabled={!on && counts?.decade[j] === 0} style={{ background, color, height: height + (on ? 22 : 0) }}
          onClick={() => set(on ? { from: NO_FILTERS.from, to: NO_FILTERS.to } : { from, to })}><b>{name}</b>{counts && <span>{films(counts.decade[j])}</span>}</button>
      )
    })}</div>,
    Length: choices(LENGTHS, f.maxRuntime, counts?.length, maxRuntime => set({ maxRuntime })),
    'TMDB rating': choices(RATINGS, f.minRating, counts?.rating, minRating => set({ minRating }), true),
    Language: <div className="ticks">{languages.map(l => <Tick key={l} on={f.languages.includes(l)} count={counts?.language.get(l)} onChange={() => set({ languages: flip(f.languages, l) })}>{languageName(l)}</Tick>)}</div>,
  }
  const sequels = <Tick on={f.skipSeries} onChange={() => set({ skipSeries: !f.skipSeries })}>Leave out sequels</Tick>
  const tagList = tags.length > 0 && (
    <ul className="tags" aria-label="Filters in use">{tags.map(([name, drop]) => <li key={name}><button type="button" onClick={drop} aria-label={`Remove ${name}`}>{name}<Icon name="close" /></button></li>)}</ul>
  )

  if (phone) return (
    <div className="filters">
      <button type="button" className="tab" data-on={tags.length > 0 || undefined} aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}><b>{tags.length ? `Filters, ${tags.length} in use` : 'Filters'}</b><Icon name="down" /></button>
      {tagList}
      <dialog ref={sheet} className="filter-sheet" aria-labelledby={`${id}-h`}>
        <header><h2 id={`${id}-h`}>Narrow the picks</h2><button type="button" onClick={() => sheet.current?.close()} aria-label="Close filters"><Icon name="close" /></button></header>
        <div className="parts">{SECTIONS.map(s => <section key={s}><h3>{s}</h3>{body[s]}</section>)}{sequels}</div>
        <footer>{tags.length > 0 && <button type="button" className="link" onClick={clear}>Clear</button>}<button type="button" className="more" onClick={() => sheet.current?.close()}>{total === null ? 'See the picks' : `Pick from ${films(total)}`}</button></footer>
      </dialog>
    </div>
  )
  return (
    <div className="filters" role="group" aria-label="Narrow the picks">
      <div className="tray">
        <div className="tabs">{SECTIONS.map(s => (
          <button key={s} type="button" className="tab" data-on={now[s][1] || undefined} aria-expanded={open === s} aria-controls={`${id}-drawer`} onClick={() => setOpen(open === s ? null : s)}><span>{s}<b>{now[s][0]}</b></span><Icon name="down" /></button>
        ))}</div>
        <div id={`${id}-drawer`} className="drawer" hidden={!open}>{open && body[open]}</div>
        <div className="tray-foot">{sequels}{total !== null && <strong>{films(total)} {total === 1 ? 'fits' : 'fit'}</strong>}{tags.length > 0 && <button type="button" className="link" onClick={clear}>Clear filters</button>}</div>
      </div>
      {tagList}
    </div>
  )
}
