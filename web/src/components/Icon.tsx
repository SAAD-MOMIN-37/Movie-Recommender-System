const PATHS = {
  save: 'M6 3h12v18l-6-4.5L6 21z', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', menu: 'M4 7h16M4 12h16M4 17h16', close: 'M6 6l12 12M18 6L6 18',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20', add: 'M12 5v14M5 12h14', down: 'M6 9l6 6 6-6',
  star: 'M12 3l2.7 5.9 6.3.8-4.7 4.3 1.3 6.3L12 17.2l-5.6 3.1 1.3-6.3L3 9.7l6.3-.8z',
}
export default function Icon({ name, filled }: { name: keyof typeof PATHS; filled?: boolean }) {
  return <svg className="icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
}
