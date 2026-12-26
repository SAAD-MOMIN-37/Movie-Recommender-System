import { useMemo } from 'react'
import type { Film } from '../lib/engine'
import Cover from './Cover'

const REPO = 'https://github.com/SAAD-MOMIN-37/Movie-Recommender-System'
interface Props { films: Film[]; sections: [id: string, name: string][]; visit: (id: string) => (e: React.MouseEvent) => void; onPick: (k: number) => void }

const out = (href: string, name: string) => <li><a href={href} target="_blank" rel="noreferrer">{name}</a></li>

export default function SiteFooter({ films, sections, visit, onPick }: Props) {
  // Films that many people rate highly, so a blind pick is a safe one.
  const good = useMemo(() => films.map((_, k) => k).filter(k => films[k].p && (films[k].v ?? 0) >= 7.4 && films[k].n >= 800), [films])
  const any = () => good[Math.floor(Math.random() * good.length)]
  const five = useMemo(() => [...good].sort(() => Math.random() - 0.5).slice(0, 5), [good])
  const list = (some: [string, string][]) => <ul>{some.map(([id, name]) => <li key={id}><a href={`/#${id}`} onClick={visit(id)}>{name}</a></li>)}</ul>
  return (
    <footer className="foot">
      {good.length > 0 && (
        <div className="wrap last">
          <div><h2>Can’t choose? Leave it to us.</h2><p>We’ll hand you one that plenty of people rate highly.</p><button className="blind" onClick={() => onPick(any())}>Surprise me</button></div>
          <ul className="lean" aria-hidden="true">{five.map(k => <li key={k}><Cover film={films[k]} size="small" sizes="130px" /></li>)}</ul>
        </div>
      )}
      <div className="under-shelf">
        <div className="wrap cols">
          <div className="who"><p className="mark">Staff Picks</p><p>{films.length ? films.length.toLocaleString('en') : 'Thousands of'} films, and a reason for every pick.</p></div>
          <nav aria-label="Find a film"><h3>Find a film</h3>{list(sections.slice(0, 3))}</nav>
          <nav aria-label="About the picks"><h3>About the picks</h3>{list(sections.slice(3))}</nav>
          <div><h3>Behind the counter</h3><ul>{out(REPO, 'Code on GitHub')}{out(`${REPO}/blob/main/docs/MODEL.md`, 'Model notes')}{out('https://github.com/SAAD-MOMIN-37', 'Built by Saad Momin')}</ul></div>
          <div className="credit">
            <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer"><img src="/tmdb.svg" alt="The Movie Database (TMDB)" width="154" height="20" loading="lazy" /></a>
            <p>This product uses the TMDB API but is not endorsed or certified by TMDB. Film data and most pictures come from TMDB, a few posters from OMDb.</p>
          </div>
        </div>
      </div>
    </footer>
  )
}
