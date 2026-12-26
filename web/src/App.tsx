import { useEffect, useMemo, useRef, useState } from 'react'
import Cover from './components/Cover'
import CircularText from './components/CircularText'
import FilmSearch from './components/FilmSearch'
import FilterBar from './components/FilterBar'
import PickCard, { CLUES } from './components/PickCard'
import Reading from './components/Reading'
import Score from './components/Score'
import SiteFooter from './components/SiteFooter'
import SiteHeader from './components/SiteHeader'
import FilmCard from './components/FilmCard'
import Spines from './components/Spines'
import Aisles from './sections/Aisles'
import Api from './sections/Api'
import Compare from './sections/Compare'
import Describe from './sections/Describe'
import HowItWorks from './sections/HowItWorks'
import Questions from './sections/Questions'
import Record from './sections/Record'
import { fromHash, loadBackdrops, loadCatalog, loadEngine, loadOverviews, loadPosters, tmdbImage, toHash } from './lib/catalog'
import { MAX_LIKED, NO_FILTERS, type Engine, type Film, type Filters } from './lib/engine'

const REPO = 'https://github.com/SAAD-MOMIN-37/Movie-Recommender-System'
const STARTERS = ['Inception', 'Toy Story', 'The Dark Knight', 'Mean Girls', 'Alien', 'The Notebook', 'The Godfather', 'Spirited Away', 'Pulp Fiction', 'Shrek',
  'The Shining', 'Titanic', 'Gladiator', 'Back to the Future', 'Django Unchained', 'Jurassic Park', 'Amélie',
  'Saving Private Ryan', 'The Matrix', 'Superbad', 'Whiplash', 'Frozen', 'Se7en', 'Up']
const MIXES = [['Toy Story', 'Alien'], ['Mean Girls', 'The Godfather'], ['Titanic', 'The Shining']]
const SECTIONS: [string, string][] = [['describe', 'Describe a film'], ['aisles', 'Browse'], ['compare', 'Compare'], ['how', 'How it works'], ['record', 'Track record'], ['api', 'API'], ['questions', 'Questions']]
const LINKS = [...SECTIONS.slice(1, 4), SECTIONS[5]]
const SAVED = 'staff-picks-saved'

const facts = (f: Film) => [f.y, f.rt ? `${f.rt} min` : '', f.g.join(', ')].filter(Boolean)
const readSaved = (): number[] => {
  try { const v = JSON.parse(localStorage.getItem(SAVED) ?? '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'number') : [] } catch { return [] }
}
const listed = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

export default function App() {
  const [films, setFilms] = useState<Film[]>([])
  const [engine, setEngine] = useState<Engine | null>(null)
  const [failed, setFailed] = useState(false)
  const [overviews, setOverviews] = useState<Record<string, string>>({})
  const [backdrops, setBackdrops] = useState<Record<string, string>>({})
  const [liked, setLiked] = useState<number[]>([])
  const [ask, setAsk] = useState('')
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [shown, setShown] = useState(5)
  const [saved, setSaved] = useState<number[]>(readSaved)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let read = () => {}
    // A shared link opens on posters, so they start at once. The home page starts with the shelf, which has none.
    const early = location.hash.length > 1 ? loadPosters() : null
    early?.catch(() => {})
    loadCatalog().then(async c => {
      setFilms(c)
      ;(early ?? loadPosters()).then(p => setFilms(c.map((f, k) => ({ ...f, p: p[k] })))).catch(() => { /* the coloured covers stay */ })
      read = () => { const s = fromHash(c, location.hash); setLiked(s.liked); setAsk(s.ask); setFilters(s.filters); setShown(5) }
      read()
      window.addEventListener('popstate', read)
      const e = await loadEngine(c)
      setEngine(() => e)
    }).catch(() => setFailed(true))
    return () => window.removeEventListener('popstate', read)
  }, [])

  // Plots and wide pictures are large and only a film's own page shows them, so they wait for the picks.
  const one = liked.length === 1 && engine !== null
  useEffect(() => {
    if (!one) return
    loadBackdrops().then(setBackdrops).catch(() => {})
    loadOverviews().then(setOverviews).catch(() => {})
  }, [one])

  useEffect(() => { try { localStorage.setItem(SAVED, JSON.stringify(saved)) } catch { /* private window: the list lasts until the tab closes */ } }, [saved])

  /** Each result goes into the browser history, so Back returns to the last one. */
  const go = (next: number[], text = '') => {
    const kept = next.length && liked.length ? filters : NO_FILTERS
    setLiked(next); setAsk(text); setShown(5); setFilters(kept)
    history.pushState(null, '', next.length || text ? toHash(films, next, text, kept) : location.pathname)
    window.scrollTo({ top: 0, behavior: 'instant' })
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }
  const like = (next: number[]) => go(next)
  const describe = (text: string) => go([], text)
  const narrow = (f: Filters) => { setFilters(f); setShown(5); history.replaceState(null, '', toHash(films, liked, ask, f)) }
  /** Sections live on the home page, so go there first when a result is open. */
  const visit = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault()
    if (liked.length || ask) go([])
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView()))
  }
  const toggleSaved = (id: number) => setSaved(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]))

  const byTitle = useMemo(() => {
    // Better-known film first when two share a title.
    const m = new Map<string, number>()
    films.forEach((f, k) => { const had = m.get(f.t); if (had === undefined || films[had].n < f.n) m.set(f.t, k) })
    return m
  }, [films])
  const starters = STARTERS.map(t => byTitle.get(t)).filter(k => k !== undefined)
  const savedFilms = useMemo(() => saved.map(id => films.findIndex(f => f.i === id)).filter(k => k >= 0), [saved, films])
  const said = useMemo(() => (engine && ask ? engine.describe(ask, shown, filters) : null), [engine, ask, shown, filters])
  const alike = useMemo(() => (engine && liked.length ? engine.recommend(liked, shown, filters) : null), [engine, liked, shown, filters])
  const result = said ?? alike
  const pool = useMemo(() => (engine && (ask || liked.length) ? engine.pool(liked, ask) : null), [engine, liked, ask])
  const home = !liked.length && !ask
  const film = liked.length ? films[liked[0]] : null
  const full = liked.length >= MAX_LIKED

  return (
    <>
      <SiteHeader links={LINKS} saved={savedFilms.length} home={home} onHome={() => like([])} visit={visit}>
        <FilmSearch films={films} onPick={k => like([k])} onAsk={describe} />
      </SiteHeader>
      {failed && <p className="failed" role="alert">The film list did not load. Check your connection and reload the page.</p>}

      {home && (
        <div className="hero">
          <div className="wrap">
            <h1>Name a film you liked. We’ll pull five more off the shelf.</h1>
            <FilmSearch films={films} onPick={k => like([k])} onAsk={describe} big />
            {films.length > 0 && (
              <div className="starters"><span>Or mix two:</span>{MIXES.map(pair => {
                const ks = pair.map(t => byTitle.get(t)).filter(k => k !== undefined)
                return ks.length === 2 && <button key={pair.join()} onClick={() => like(ks)}>{pair.join(' + ')}</button>
              })}</div>
            )}
          </div>
          <Spines films={films} shelf={starters} onPick={k => like([k])} />
        </div>
      )}

      {film && liked.length === 1 && (
        <section className="marquee" aria-labelledby="film-h">
          {backdrops[film.i] && <img key={film.i} className="scene" src={tmdbImage(backdrops[film.i], 1280)} srcSet={`${tmdbImage(backdrops[film.i], 780)} 780w, ${tmdbImage(backdrops[film.i], 1280)} 1280w`} sizes="100vw" alt="" />}
          <div className="wrap picked">
            <div className="tape">
              <Cover film={film} size="large" sizes="(max-width: 620px) 120px, 250px" first />
              <div className="sticker" aria-hidden="true"><CircularText text="STAFF PICK * STAFF PICK * " size={96} fontSize={12} fontWeight={800} color="#14204A" spinDuration={18} onHover="slowDown" /></div>
            </div>
            <div className="about">
              <p className="you">Because you liked</p>
              <h2 id="film-h" ref={heading} tabIndex={-1}>{film.t}</h2>
              <Score film={film} />
              <p className="facts">{facts(film).join(', ')}</p>
              <p className="plot">{overviews[film.i] ?? ''}</p>
              <div className="does">
                <button className="blind" aria-pressed={saved.includes(film.i)} onClick={() => toggleSaved(film.i)}>{saved.includes(film.i) ? 'Saved' : 'Save to watch'}</button>
                <a href={`https://www.themoviedb.org/movie/${film.i}`} target="_blank" rel="noreferrer">See it on TMDB</a>
              </div>
            </div>
          </div>
        </section>
      )}

      {!home && films.length > 0 && (
        <main className="wrap">
          {ask ? (
            <section className="asked">
              <p className="you">You asked for</p>
              <h2 ref={heading} tabIndex={-1}>{ask}</h2>
              {said && said.ask.understood.length > 0 && <Reading ask={said.ask} films={films} />}
              {said && said.ask.understood.length > 0 && said.ask.ignored.length > 0 && <p className="tip">We couldn’t place {listed(said.ask.ignored.map(x => `“${x}”`))}, so we left {said.ask.ignored.length > 1 ? 'them' : 'it'} out.</p>}
              {said?.loosened && <p className="tip">Nothing is all of those genres at once, so these come closest.</p>}
            </section>
          ) : liked.length === 1 ? null : (
            <section className="mixed">
              <p className="you">Because you liked all of these</p>
              <h2 ref={heading} tabIndex={-1}>{listed(liked.map(k => films[k].t))}</h2>
              <ul>{liked.map(k => (
                <li key={k}><Cover film={films[k]} size="small" />
                  <button className="link" onClick={() => like(liked.filter(x => x !== k))} aria-label={`Remove ${films[k].t}`}>Remove</button></li>
              ))}</ul>
            </section>
          )}
          {liked.length > 0 && !full && <div className="add"><FilmSearch films={films} label={`Add ${liked.length === 1 ? 'a second' : 'a third'} film you liked`} skip={liked} onPick={k => like([...liked, k])} /></div>}

          <section className="shelf" aria-labelledby="shelf-h">
            <h3 id="shelf-h">{ask ? 'What we’d hand you' : liked.length > 1 ? 'Films that have something of each' : 'What to watch next'}</h3>
            <FilterBar films={films} filters={filters} onChange={narrow} pool={pool} total={result?.total ?? null} />
            <p className="sr" role="status">{result ? `${result.picks.length} picks shown` : ''}</p>
            {!result && !failed && <p className="tip">Looking along the shelves…</p>}
            {result && result.picks.length === 0 && (said && !said.ask.understood.length
              ? <p className="empty">We couldn’t match any of those words. Try a genre, an actor, a decade or a theme, such as “heist” or “time travel”.</p>
              : JSON.stringify(filters) !== JSON.stringify(NO_FILTERS)
                ? <div className="empty"><p>Nothing here fits all of that. Take off a filter, or start again.</p><button className="more" onClick={() => narrow(NO_FILTERS)}>Clear filters</button></div>
                : <p className="empty">Nothing on the shelves fits all of that. Try leaving something out.</p>)}
            {result && result.picks.length > 0 && <>
              <ol>
                {result.picks.map((p, j) => (
                  <PickCard key={films[p.k].i} film={films[p.k]} pick={p} rank={j + 1} saved={saved.includes(films[p.k].i)} canMix={liked.length > 0 && !full}
                    onOpen={() => like([p.k])} onMix={() => like([...liked, p.k])} onSave={() => toggleSaved(films[p.k].i)} />
                ))}
              </ol>
              <div className="under">
                <ul className="key" aria-label="Colours in the bars">{CLUES.map((c, j) => <li key={c}><i className={`clue-${j}`} />{c}</li>)}</ul>
                {result.total > shown && shown < 20 && <button className="more" onClick={() => setShown(shown + 5)}>Show five more</button>}
              </div>
            </>}
          </section>
        </main>
      )}

      {savedFilms.length > 0 && (
        <section className="wrap saved" id="saved">
          <h2>Saved to watch</h2>
          <p>Kept in this browser only.</p>
          <ul className="grid">{savedFilms.map(k => <FilmCard key={k} film={films[k]} saved onOpen={() => like([k])} onSave={() => toggleSaved(films[k].i)} />)}</ul>
        </section>
      )}

      {home && films.length > 0 && starters.length > 0 && <>
        <Describe films={films} engine={engine} saved={saved} onSave={toggleSaved} onAsk={describe} onPick={k => like([k])} />
        <Aisles films={films} saved={saved} onSave={toggleSaved} onPick={k => like([k])} />
        <Compare films={films} engine={engine} start={[byTitle.get('The Dark Knight')!, byTitle.get('The Prestige')!]} onMix={like} />
        <HowItWorks films={films} engine={engine} examples={['Toy Story', 'The Dark Knight', 'Jurassic Park'].map(t => byTitle.get(t)!)} />
        <Record films={films} />
        <Api docs={`${REPO}/blob/main/docs/API.md`} />
        <Questions />
      </>}

      <SiteFooter films={films} sections={SECTIONS} visit={visit} onPick={k => like([k])} />
    </>
  )
}
