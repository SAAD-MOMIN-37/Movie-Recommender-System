import { useState } from 'react'

const CALLS = [
  { name: 'Describe', path: '/api/describe?q=a+scary+film+set+in+space&limit=2' },
  { name: 'Recommend', path: '/api/recommend?like=862,348&skip_series=1&limit=2' },
  { name: 'Compare', path: '/api/compare?a=155&b=1124' },
  { name: 'Browse', path: '/api/browse?genre=Comedy&order=hidden&limit=3' },
  { name: 'Search', path: '/api/search?q=spiderman&limit=3' },
]

export default function Api({ docs }: { docs: string }) {
  const [call, setCall] = useState(0)
  const [out, setOut] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    const start = performance.now()
    try {
      const r = await fetch(CALLS[call].path)
      const body = await r.json()
      setOut(`${r.status}, ${Math.round(performance.now() - start)} ms\n\n${JSON.stringify(body, null, 2)}`)
    } catch { setOut('The API did not answer. Check your connection and run it again.') }
    setBusy(false)
  }
  return (
    <section className="sec bench" id="api">
      <div className="wrap">
        <div>
          <h2>Put it in your own app</h2>
          <p className="lead">The same picks and reasons, as JSON. There’s no key and no sign-up.</p>
          <p><a href={docs} target="_blank" rel="noreferrer">Read the API reference</a></p>
        </div>
        <div className="term">
          <div className="calls" role="group" aria-label="Request">{CALLS.map((c, j) => <button key={c.name} aria-pressed={j === call} onClick={() => { setCall(j); setOut('') }}>{c.name}</button>)}</div>
          <div className="line"><code>GET {CALLS[call].path}</code><button className="go" onClick={run} disabled={busy}>{busy ? 'Running' : 'Run'}</button></div>
          <pre tabIndex={0} aria-live="polite">{out || 'Run the request to see a live answer.'}</pre>
        </div>
      </div>
    </section>
  )
}
