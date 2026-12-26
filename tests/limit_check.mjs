// Prints what the Cloudflare limiter answers, for tests/test_api.py to compare with the Python one.
import { allowance, callerOf, createLimit } from '../web/src/lib/limit.ts'

const { calls, perMinute, addresses, settings } = JSON.parse(process.argv[2])
let now = 0
const limit = createLimit(() => now * 1000)
console.log(JSON.stringify({
  waits: calls.map(([at, caller]) => { now = at; return limit(caller, perMinute) }),
  callers: addresses.map(a => callerOf(a)),
  allowances: settings.map(s => allowance(s ?? undefined)),
  off: createLimit()('a', 0),
}))
