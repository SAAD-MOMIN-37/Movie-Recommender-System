import { useEffect, useState, type ReactNode } from 'react'
import Icon from './Icon'

interface Props {
  links: [id: string, name: string][]; saved: number; home: boolean
  onHome: () => void; visit: (id: string) => (e: React.MouseEvent) => void
  /** The search box, shown here whenever the large one is out of sight. */
  children: ReactNode
}

export default function SiteHeader({ links, saved, home, onHome, visit, children }: Props) {
  const [past, setPast] = useState(false)
  const [at, setAt] = useState('')
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    if (!home) { setAt(''); return }
    // The section crossing the middle of the screen is the one being read.
    const look = () => {
      const big = document.querySelector('.hero .find')
      setPast(!!big && big.getBoundingClientRect().bottom < 60)
      const middle = window.innerHeight * 0.45
      setAt(links.find(([id]) => { const r = document.getElementById(id)?.getBoundingClientRect(); return r && r.top < middle && r.bottom > middle })?.[0] ?? '')
    }
    look()
    window.addEventListener('scroll', look, { passive: true })
    return () => window.removeEventListener('scroll', look)
  }, [home, links])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false)
      if (e.key !== '/' || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('input, select, textarea')) return
      const box = document.querySelector<HTMLInputElement>('.bar .find input') ?? document.querySelector<HTMLInputElement>('.hero .find input')
      if (box) { e.preventDefault(); box.focus() }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const search = !home || past
  const to = (id: string) => (e: React.MouseEvent) => { setMenu(false); visit(id)(e) }
  return (
    <header className={`bar ${search ? 'lifted' : ''}`}>
      <div className="bar-in">
        <a className="mark" href="/" onClick={e => { e.preventDefault(); setMenu(false); onHome() }}>
          <svg viewBox="0 0 30 26" width="30" height="26" aria-hidden="true"><rect x="1" y="3" width="7" height="20" rx="1.5" fill="#FFD23F" /><rect x="10" y="0" width="7" height="23" rx="1.5" fill="#F0765E" /><rect x="19.5" y="3.4" width="7" height="20" rx="1.5" fill="#35C4C1" transform="rotate(-11 23 13)" /><rect y="23.4" width="30" height="2.6" rx="1" fill="#fff" /></svg>
          Staff Picks
        </a>
        {search && <div className="bar-find">{children}</div>}
        <nav id="site-menu" className={menu ? 'shown' : ''} aria-label="Site">
          {links.map(([id, name]) => <a key={id} href={`/#${id}`} onClick={to(id)} aria-current={at === id ? 'location' : undefined}>{name}</a>)}
        </nav>
        {saved > 0 && <a className="kept" href="#saved" aria-label={`Saved films: ${saved}`} onClick={e => { e.preventDefault(); setMenu(false); document.getElementById('saved')?.scrollIntoView() }}><Icon name="save" filled /><span>{saved}</span></a>}
        <button className="burger" aria-expanded={menu} aria-controls="site-menu" aria-label={menu ? 'Close menu' : 'Open menu'} onClick={() => setMenu(!menu)}><Icon name={menu ? 'close' : 'menu'} /></button>
      </div>
    </header>
  )
}
