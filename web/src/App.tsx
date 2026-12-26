import { useEffect, useMemo, useState } from 'react'
import Cover from './components/Cover'
import CircularText from './components/CircularText'
import FilmSearch from './components/FilmSearch'
import { loadCatalog, loadOverviews, type Film } from './lib/catalog'

const REPO = 'https://github.com/SAAD-MOMIN-37/Movie-Recommender-System'
const STARTERS = ['Inception', 'Toy Story', 'The Dark Knight', 'Mean Girls', 'Alien', 'The Notebook']

const facts = (f: Film) => [f.y, f.rt ? `${f.rt} min` : '', f.g.join(', ')].filter(Boolean)

export default function App() {
  const [films, setFilms] = useState<Film[]>([])
  const [overviews, setOverviews] = useState<Record<string, string>>({})
  const [sel, setSel] = useState<number | null>(null)
  const [trail, setTrail] = useState<number[]>([])

  useEffect(() => {
    loadCatalog().then(c => {
      setFilms(c)
      const id = Number(new URLSearchParams(location.hash.slice(1)).get('m'))
      const k = c.findIndex(f => f.i === id)
      if (k >= 0) { setSel(k); setTrail([k]) }
    })
    loadOverviews().then(setOverviews).catch(() => {})
  }, [])

  const choose = (k: number, keepTrail = false) => {
    setSel(k)
    setTrail(t => (keepTrail ? [...t.filter(x => x !== k), k] : [k]).slice(-6))
    history.replaceState(null, '', `#m=${films[k].i}`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const starters = useMemo(() => STARTERS.map(t => films.findIndex(f => f.t === t)).filter(k => k >= 0), [films])
  const film = sel !== null ? films[sel] : null

  return (
    <>
      <header className={`band ${film ? 'slim' : ''}`}>
        <div className="wrap">
          <div className="top">
            <a className="mark" href="/" onClick={e => { e.preventDefault(); setSel(null); setTrail([]); history.replaceState(null, '', location.pathname) }}>Staff Picks</a>
            <nav aria-label="Site"><a href="#method">How picks are made</a><a href={REPO} target="_blank" rel="noreferrer">Code on GitHub</a></nav>
          </div>
          {!film && <h1>Name a film you liked. We’ll pull five more off the shelf.</h1>}
          <FilmSearch films={films} onPick={k => choose(k)} big={!film} />
          {!film && starters.length > 0 && (
            <div className="starters"><span>Or start with</span>{starters.map(k => <button key={k} onClick={() => choose(k)}>{films[k].t}</button>)}</div>
          )}
        </div>
      </header>

      {film && sel !== null && (
        <main className="wrap">
          {trail.length > 1 && (
            <nav className="trail" aria-label="Films you have looked at">
              {trail.map(k => <button key={k} aria-current={k === sel} onClick={() => choose(k, true)}>{films[k].t}</button>)}
            </nav>
          )}
          <section className="picked" aria-live="polite">
            <div className="tape">
              <Cover film={film} size="large" />
              <div className="sticker" aria-hidden="true"><CircularText text="STAFF PICK * STAFF PICK * " size={96} fontSize={12} fontWeight={800} color="#14204A" spinDuration={18} onHover="slowDown" /></div>
            </div>
            <div className="about">
              <p className="you">Because you liked</p>
              <h2>{film.t}</h2>
              <ul className="facts">{facts(film).map(x => <li key={x}>{x}</li>)}</ul>
              {film.v !== null && <p className="rating"><strong>{film.v.toFixed(1)}</strong> out of 10 on TMDB</p>}
              <p className="plot">{overviews[film.i] ?? ''}</p>
            </div>
          </section>

          <section className="shelf" aria-labelledby="shelf-h">
            <h3 id="shelf-h">Five films with a similar story, cast and crew</h3>
            <ol>
              {film.r.map(([k, s], j) => (
                <li key={k}>
                  <button onClick={() => choose(k, true)} aria-label={`${films[k].t}, ${films[k].y}. Show films like this`}>
                    <span className="rank" aria-hidden="true">{j + 1}</span>
                    <Cover film={films[k]} size="small" />
                    <span className="t">{films[k].t}</span>
                    <span className="m">{[films[k].y, films[k].g[0]].filter(Boolean).join(', ')}</span>
                    <span className="sim">Similarity {s.toFixed(2)}</span>
                  </button>
                </li>
              ))}
            </ol>
            <p className="tip">Pick any of these to see what sits next to it.</p>
          </section>
        </main>
      )}

      <section className="wrap method" id="method">
        <h2>How picks are made</h2>
        <p>Every one of the 4,806 films in the TMDB 5000 dataset is boiled down to a block of words: its plot summary, genres, keywords, top three cast and director. Those words become a 5,000-term TF-IDF vector, which weights terms that are distinctive to a film over ones every film shares.</p>
        <p>The five picks are the films whose vectors point most nearly the same way as your film’s, measured by cosine similarity, from 0 for nothing in common to 1 for identical. They were worked out ahead of time, so the page needs no server to answer.</p>
      </section>
      <footer className="wrap foot">Built by <a href="https://github.com/SAAD-MOMIN-37" target="_blank" rel="noreferrer">Saad Momin</a>. Film data from TMDB, posters from OMDb.</footer>
    </>
  )
}
