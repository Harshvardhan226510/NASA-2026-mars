import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
const revision = 'c1c6b77c69dadbaf38de9701e70836d93e95c94d'
const base =
  'https://raw.githubusercontent.com/Harshvardhan226510/NASA-2026-mars/' +
  revision +
  '/apps/explorer/data/system/'
const local = 'data/system/',
  out = 'public/system/'
const hash = (data) => createHash('sha256').update(data).digest('hex')
const bytes = (name, buf) =>
  /\.(md|json)$/.test(name) ? Buffer.from(buf.toString('utf8').replaceAll('\r\n', '\n')) : buf
if (process.argv.includes('--manifest') && existsSync(local)) {
  const names = readdirSync(local).filter((f) => !f.startsWith('.'))
  writeFileSync(
    'system-assets.json',
    JSON.stringify(
      Object.fromEntries(names.map((n) => [n, hash(bytes(n, readFileSync(local + n)))])),
      null,
      2,
    ) + '\n',
  )
}
const manifest = JSON.parse(readFileSync('system-assets.json', 'utf8'))
const pending = Object.keys(manifest)
mkdirSync(out, { recursive: true })
async function stage(name) {
  if (existsSync(out + name) && hash(readFileSync(out + name)) === manifest[name]) return
  for (let attempt = 0; ; attempt++) {
    try {
      let data
      if (existsSync(local + name)) data = readFileSync(local + name)
      else {
        const r = await fetch(base + name, { signal: AbortSignal.timeout(24000) })
        if (!r.ok) throw Error(name + ' status ' + r.status)
        data = Buffer.from(await r.arrayBuffer())
      }
      data = bytes(name, data)
      if (hash(data) !== manifest[name]) throw Error('Unexpected atlas data for ' + name)
      writeFileSync(out + name, data)
      return
    } catch (e) {
      if (attempt >= 3 || existsSync(local + name)) throw e
      await sleep(700 * (attempt + 1))
    }
  }
}
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (pending.length) await stage(pending.shift())
  }),
)
