// A rate limit for the Cloudflare functions, the same as Bucket in recommender/guard.py.
// Counts live in one worker's memory. Cloudflare may run several workers, so a caller can get more than this in all.

/** Whose allowance a request uses. One home or server usually holds a whole IPv6 /64, so its addresses count as one. */
export function callerOf(ip: string | null): string {
  if (!ip) return '?'
  if (!ip.includes(':') || ip.includes('.')) return ip
  const [head, tail] = ip.toLowerCase().split('::')
  const start = head ? head.split(':') : []
  const end = tail ? tail.split(':') : []
  const all = tail === undefined ? start : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill('0'), ...end]
  return all.slice(0, 4).map(part => part.replace(/^0+(?=.)/, '')).join(':')
}

export function createLimit(now: () => number = Date.now, remember = 10_000) {
  const callers = new Map<string, [left: number, seen: number]>()
  /** Seconds until the caller may try again; 0 lets this request through. */
  return (caller: string, perMinute: number): number => {
    if (!(perMinute > 0)) return 0
    const at = now()
    const [before, seen] = callers.get(caller) ?? [perMinute, at]
    const left = Math.min(perMinute, before + ((at - seen) / 60_000) * perMinute)
    const ok = left >= 1
    callers.delete(caller) // so that the map stays in order of last use
    callers.set(caller, [ok ? left - 1 : left, at])
    if (callers.size > remember) callers.delete(callers.keys().next().value!)
    return ok ? 0 : ((1 - left) * 60) / perMinute
  }
}

/** The RATE_LIMIT setting: requests a minute, 120 unless set, 0 for no limit. */
export const allowance = (setting?: string) => {
  const n = Number(setting?.trim() || 120)
  return Number.isFinite(n) ? n : 120
}

export const refused = (wait: number) => new Response(JSON.stringify({ error: 'Too many requests. Wait a moment and try again.' }), {
  status: 429,
  headers: {
    'content-type': 'application/json', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'retry-after': String(Math.floor(wait) + 1),
    'access-control-allow-origin': '*', 'access-control-expose-headers': 'Retry-After',
  },
})
