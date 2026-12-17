import { existsSync, readFileSync, writeFileSync, cpSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
const web = '../web/'
const pin = '9da85455fd0ef8fd9821eb68cd655040c58713b8'
const local = existsSync(web + 'src/planet.js')
if (local) {
  mkdirSync('atlas', { recursive: true })
  const loaded = new Set()
  function stage(name) {
    if (loaded.has(name)) return
    loaded.add(name)
    const code = readFileSync(web + 'src/' + name, 'utf8')
    writeFileSync('atlas/' + name, code)
    for (const [, dep] of code.matchAll(/['"]\.\/([\w-]+\.js)['"]/g)) stage(dep)
  }
  for (const module of [
    'planet',
    'context-imagery',
    'graphics-startup',
    'ground-sky',
    'globe-loading',
    'equipment-icons',
    'spacecraft-model',
  ])
    stage(module + '.js')
  writeFileSync(
    'atlas/planet-api.mjs',
    readFileSync(web + 'api/planet.mjs', 'utf8').replaceAll('../src/', './'),
  )
}
const names = [
  'color-overview-0.jpg',
  'color-overview-1.jpg',
  'globe-optical-tone.json',
  'globe-overview-0.jpg',
  'globe-overview-1.jpg',
  'mola-topography.dat',
  'mars-gazetteer.json',
  ...['perseverance', 'curiosity', 'opportunity', 'spirit', 'ingenuity'].map(
    (name) => 'spacecraft/tracks/' + name + '.json',
  ),
  ...[
    'crew_hab',
    'crew_rover',
    'comms_mast',
    'solar_array',
    'seis_station',
    'weather_station',
    'greenhouse_dome',
    'isru_plant',
    'nuclear_reactor',
  ].map((name) => 'equipment/models/' + name + '.glb'),
  'eva-evidence/three-forks.webp',
  'eva-evidence/gale-boxwork.webp',
  'eva-evidence/cheyava-falls.webp',
]
const hash = (data) => createHash('sha256').update(data).digest('hex')
if (process.argv.includes('--manifest') && local)
  writeFileSync(
    'assets.json',
    JSON.stringify(
      Object.fromEntries(names.map((n) => [n, hash(readFileSync(web + 'public/' + n))])),
      null,
      2,
    ) + '\n',
  )
const manifest = JSON.parse(readFileSync('assets.json', 'utf8'))
await Promise.all(
  names.map(async (name) => {
    const dest = 'public/' + name
    if (existsSync(dest) && hash(readFileSync(dest)) === manifest[name]) return
    mkdirSync(dirname(dest), { recursive: true })
    for (let attempt = 0; ; attempt++) {
      try {
        let data
        if (local) data = readFileSync(web + dest)
        else {
          const response = await fetch(
            'https://raw.githubusercontent.com/Harshvardhan226510/NASA-2026-mars/' +
              pin +
              '/apps/web/' +
              dest,
            { signal: AbortSignal.timeout(30000) },
          )
          if (!response.ok) throw Error(name + ' ' + response.status)
          data = Buffer.from(await response.arrayBuffer())
        }
        if (hash(data) !== manifest[name]) throw Error('Unexpected dataset checksum for ' + name)
        writeFileSync(dest, data)
        return
      } catch (e) {
        if (local || attempt === 2) throw e
        await sleep(1000)
      }
    }
  }),
)
const dir = 'node_modules/cesium/Build/Cesium/'
for (const item of ['Cesium.js', 'Workers', 'ThirdParty', 'Widgets', 'Assets'])
  cpSync(dir + item, 'public/cesium/' + item, { recursive: true })
await import('./stage-system.mjs')
