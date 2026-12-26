// Answers the addresses given on stdin with the code that runs on Cloudflare, so test_api.py can compare it with FastAPI.
import { readFileSync } from 'node:fs'
import { answer } from '../web/src/lib/api.ts'
import { createEngine } from '../web/src/lib/engine.ts'
import { unpack } from '../web/src/lib/films.ts'

const read = name => readFileSync(new URL(`../web/public/data/${name}`, import.meta.url))
const json = name => JSON.parse(read(name).toString('utf8'))
const [films, info, bin] = [unpack(json('catalog.json')), json('model.json'), read('model.bin')]
const engine = createEngine(films, info, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength))
const source = { films, info, engine, overviews: async () => json('overviews.json') }
const out = []
for (const path of JSON.parse(readFileSync(0, 'utf8'))) out.push(path === 'films' ? films : await answer(source, new URL(path, 'http://local')))
process.stdout.write(JSON.stringify(out))
