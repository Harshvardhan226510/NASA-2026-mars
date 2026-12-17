import './style.css'
import {
  createIcons,
  Search,
  Orbit,
  Bookmark,
  Sparkles,
  ArrowUpRight,
  Play,
  MoveHorizontal,
  ArrowRight,
  Globe,
  Plus,
  Minus,
  Sun,
  X,
  Info,
} from 'lucide'
import { globe } from './orbit.js'
import { surface, coords } from './surface.js'
import { worldsUI } from './worlds.js'
import { places, facts } from '../lib/guide.js'
import { REGIONAL_IMAGERY } from '../atlas/regional-sources.js'

const $ = (s) => document.querySelector(s),
  id = (s) => document.getElementById(s)
createIcons({
  icons: {
    Search,
    Orbit,
    Bookmark,
    Sparkles,
    ArrowUpRight,
    Play,
    MoveHorizontal,
    ArrowRight,
    Globe,
    Plus,
    Minus,
    Sun,
    X,
    Info,
  },
})
const article = $('article'),
  aside = $('aside'),
  query = id('query'),
  results = id('results')
const node = (tag, text, parent = article) => {
  const item = document.createElement(tag)
  item.textContent = text
  parent.append(item)
  return item
}
function button(text, action, parent = article) {
  const b = node('button', text, parent)
  b.onclick = action
  return b
}
function link(label, url) {
  const a = node('a', label + ' ↗')
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener'
  return a
}
let timer,
  view = 0,
  sites = [],
  saved = [],
  trackData
function notice(s) {
  clearTimeout(timer)
  id('notice').textContent = s
  id('notice').hidden = false
  timer = setTimeout(() => (id('notice').hidden = true), 4600)
}
const key = 'pyxis-explorer-places'
try {
  saved = JSON.parse(localStorage.getItem(key) || '[]').filter(
    (p) => p.center?.length === 2 && p.center.every(Number.isFinite),
  )
} catch {}
const atlas = surface(
  (center, keep) => visit({ name: 'Surface point', center, type: 'Mars', zoom: 8 }, null, keep),
  notice,
  { close, sites: () => sites, choose: visit },
)
const regions = Object.values(REGIONAL_IMAGERY)
  .filter((s) => s.name.includes('HiRISE'))
  .map(({ name, bounds: [w, s, e, n] }) => ({
    name,
    center: [(w + e) / 2, (s + n) / 2],
    type: 'HiRISE footprint',
    zoom: 14,
    source: 'https://trek.nasa.gov/mars/',
  }))
function close() {
  view++
  aside.hidden = true
  results.hidden = true
}
function panel(label, title) {
  close()
  article.replaceChildren()
  aside.hidden = false
  aside.scrollTop = 0
  node('small', label)
  node('h2', title)
  return view
}
function home() {
  universe.leave()
  close()
  atlas.hide()
  id('mapui').hidden = true
  id('landing').hidden = false
  document.body.classList.remove('surface')
  history.replaceState(null, '', location.pathname)
  window.scrollTo(0, 0)
}
function openMap(center, zoom, mark = true) {
  id('landing').hidden = true
  id('mapui').hidden = false
  document.body.classList.add('surface')
  atlas.show(center, zoom, mark)
  history.replaceState(null, '', '#' + [...center, zoom].join(','))
}
function visit(p, tour = null, keep = false) {
  if (p.body) {
    query.value = ''
    return universe.go(p)
  }
  if (universe.current() !== 'mars') home()
  query.value = ''
  if (!keep) openMap(p.center, p.zoom ?? 6)
  panel(tour === null ? p.type : 'Guided tour · ' + (tour + 1) + ' / 4', p.name)
  node('code', coords(p.center))
  if (p.text) node('p', p.text)
  if (p.diameterKm) node('p', 'Catalogue extent · ' + p.diameterKm.toLocaleString() + ' km')
  const height = node('p', 'Reading MOLA topography…')
  atlas
    .elevation()
    .then((grid) => {
      height.textContent =
        'Regional elevation ≈ ' +
        (Math.round(grid.heightAt(...p.center) / 100) * 100).toLocaleString() +
        ' m · MOLA ¼° grid'
    })
    .catch(() => (height.textContent = 'Regional elevation unavailable'))
  if (p.photo) {
    const photo = button('', () => panorama(p))
    photo.className = 'photo'
    const image = node('img', '', photo)
    image.src = '/eva-evidence/' + p.photo + '.webp'
    image.alt = p.caption
    node('span', p.caption + ' ↗', photo)
  }
  if (p.name === places[2].name) button('Follow Perseverance →', walk).className = 'primary'
  if (p.name === places[1].name) button('Compare with Earth  →', compare)
  if (p.name === places[2].name) button('Mars through time  →', () => historyTour(0))
  if (tour !== null)
    button(tour === 3 ? 'End tour' : 'Next stop  →', () =>
      tour === 3 ? home() : visit(places[tour + 1], tour + 1),
    ).className = 'primary'
  const match = (x) => x.center.join() === p.center.join()
  const fav = button(saved.some(match) ? 'Remove bookmark' : 'Save place', () => {
    saved = saved.some(match) ? saved.filter((x) => !match(x)) : [...saved, p]
    fav.textContent = saved.some(match) ? 'Remove bookmark' : 'Save place'
    try {
      localStorage.setItem(key, JSON.stringify(saved))
    } catch {
      notice('Bookmarks will last for this session only.')
    }
  })
  button('Copy map link', async () => {
    try {
      await navigator.clipboard.writeText(
        location.origin + location.pathname + '#' + [...p.center, p.zoom ?? 6].join(','),
      )
      notice('Map link copied')
    } catch {
      notice('Clipboard unavailable')
    }
  })
  if (p.text || p.id)
    button('Ask TARS about ' + p.name, () => ask((p.id ? 'Where is ' : 'Tell me about ') + p.name))
  if (
    p.source &&
    /^https:\/\/(science\.nasa\.gov|trek\.nasa\.gov|planetarynames\.wr\.usgs\.gov)\//.test(p.source)
  )
    link('Source', p.source)
}
function panorama(p) {
  const dialog = node('dialog', '', document.body)
  const strip = node('div', '', dialog),
    img = node('img', '', strip)
  img.src = '/eva-evidence/' + p.photo + '.webp'
  img.alt = p.caption
  node('p', p.caption + ' · NASA / JPL-Caltech · Scroll or drag across the image', dialog)
  button('Close', () => dialog.close(), dialog)
  strip.onpointerdown = (e) => {
    strip.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  strip.onpointermove = (e) => {
    if (strip.hasPointerCapture(e.pointerId)) strip.scrollLeft -= e.movementX
  }
  dialog.onclose = () => dialog.remove()
  dialog.showModal()
}
async function walk() {
  const current = panel('Rover journal', 'Perseverance')
  const info = node('p', 'Loading NASA traverse…')
  try {
    trackData ??= await fetch('/spacecraft/tracks/perseverance.json').then((r) => r.json())
    if (current !== view) return
    const path = trackData.data.features
    const range = node('input', '')
    range.type = 'range'
    range.min = 0
    range.max = path.length - 1
    range.value = 0
    range.setAttribute('aria-label', 'Rover traverse segment')
    range.oninput = () => {
      const i = Number(range.value),
        line = path.slice(0, i + 1).flatMap((f) => f.geometry.coordinates)
      info.textContent =
        'Sol ' + path[i].properties.sol + ' · ' + (i + 1) + ' of ' + path.length + ' recorded drives'
      atlas.track(line)
    }
    range.oninput()
    button('Next drive →', () => {
      range.stepUp()
      range.oninput()
    })
    node(
      'p',
      'Slide through the recorded route. The mint line shows the traverse up to that drive. The archive ends at sol ' +
        path.at(-1).properties.sol +
        '.',
    )
    button('Back to Jezero', () => visit(places[2]))
    link('NASA traverse data', trackData.source)
  } catch {
    info.textContent = 'Rover tracks unavailable.'
  }
}
function ask(initial = '') {
  const world = universe.context()
  const current = panel((world?.name ?? 'Solar system') + ' guide', 'Ask TARS')
  node(
    'p',
    'Explore NASA observations and USGS place names. When Groq is enabled, your question is sent to Groq with the matching passages.',
  )
  const form = node('form', ''),
    box = node('input', '', form)
  box.placeholder = 'Ask about ' + (world?.name ?? 'the solar system')
  box.maxLength = 420
  box.required = true
  const submit = node('button', 'Ask →', form)
  submit.className = 'primary'
  async function run(question) {
    if (!question.trim() || submit.disabled) return
    box.value = question
    submit.disabled = true
    const pending = node('p', 'Searching the guide…')
    try {
      const r = await fetch('/api/tars', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, body: world?.id }),
      })
      if (r.status === 429) {
        pending.textContent = 'Try again in a minute.'
        return
      }
      const data = r.ok
        ? await r.json()
        : await (await import('../lib/retrieve.js')).answer(question, { sites })
      if (view !== current) return
      pending.remove()
      node('small', data.mode === 'groq' ? 'TARS · Groq' : 'From the archive')
      node('h3', question)
      node('p', data.answer)
      data.sources.forEach((s, i) => {
        link('[' + (i + 1) + '] ' + s.name, s.source)
        if (s.center || s.body)
          button('Visit ' + s.name, () =>
            visit(s.body ? s : (places.find((p) => p.name === s.name) ?? s)),
          )
      })
      aside.scrollTop = aside.scrollHeight
    } catch {
      if (view === current) {
        const { answer } = await import('../lib/retrieve.js')
        const data = await answer(question, { sites })
        pending.textContent = 'From the archive · ' + data.answer
        if (view === current) data.sources.forEach((s) => link(s.name, s.source))
      }
    } finally {
      submit.disabled = false
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    run(box.value)
  }
  for (const q of world?.id === 'mars'
    ? ['Why is Mars red?', 'Was there water?', 'How long is a day?']
    : world
      ? ['Tell me about ' + world.name, 'What explored ' + world.name + '?']
      : ['Tell me about Jupiter', 'Does Titan have lakes?'])
    button(q, () => run(q))
  if (initial) run(initial)
  else box.focus()
}
function compare() {
  openMap(places[1].center, 3)
  panel('Earth comparison', 'Two great canyons')
  node('p', 'How far would you travel from one end of each canyon to the other?')
  for (const [name, length] of [
    ['Valles Marineris', 4000],
    ['Grand Canyon', 446],
  ]) {
    node('h3', name + ' · ' + length.toLocaleString() + ' km')
    const bar = node('div', '')
    bar.className = 'distance'
    bar.style.width = length / 40 + '%'
  }
  node(
    'p',
    'The Martian system spans about nine times the length of the Grand Canyon measured along the Colorado River. These are approximate lengths, measured in different ways.',
  )
  link('NASA · Mars', facts)
  link('US National Park Service', 'https://www.nps.gov/grca/faqs.htm')
  button('Visit Valles Marineris', () => visit(places[1]))
}
function historyTour(index) {
  const steps = [
    [
      'About 3.5 billion years ago',
      'A river enters Jezero',
      'Water poured through the western rim. Sand and stones accumulated in a fan where the river met the lake.',
      [77.41, 18.49],
      8,
      'https://science.nasa.gov/resource/perseverance-rover-zooms-in-on-ancient-mars-river/',
    ],
    ['2012', 'Curiosity lands at Gale', places[3].text, places[3].center, 10, places[3].source],
    ['2021', 'Perseverance touches down', places[2].text, places[2].center, 11, places[2].source],
    [
      '2022',
      'At the delta',
      'Perseverance reached the ancient delta. Scientists can study the sedimentary layers up close and look for traces of past environments.',
      [77.41, 18.49],
      10,
      'https://science.nasa.gov/resource/perseverance-explores-the-jezero-crater-delta/',
    ],
  ]
  const [date, title, text, point, zoom, url] = steps[index]
  openMap(point, zoom)
  panel('Mars through time · ' + (index + 1) + ' / ' + steps.length, title)
  node('h3', date)
  node('p', text)
  node('p', 'Present-day imagery · regional view')
  link('NASA', url)
  if (index > 0) button('← Earlier', () => historyTour(index - 1))
  if (index + 1 < steps.length) button('Later →', () => historyTour(index + 1)).className = 'primary'
  else button('Follow the rover →', walk).className = 'primary'
}
function list(s, parent = article) {
  for (const p of s) {
    const item = button(p.name, () => visit(p), parent)
    node('span', p.type + '  ↗', item)
  }
}
id('all').onclick = () => {
  panel('Mars atlas', 'Places to explore')
  list(places)
  button('Mars through time  →', () => historyTour(0))
  button('Compare with Earth  →', compare)
  node('h3', 'High resolution')
  list(regions)
}
id('saved').onclick = () => {
  panel('Your collection', 'Saved places')
  const all = [...saved, ...universe.saved().map((p) => ({ ...p, type: p.body }))]
  if (all.length) list(all)
  else node('p', 'Visit a place and select Save place to keep it on this device.')
}
const universe = worldsUI({ node, button, panel, link, close, home, notice, ask, visit })
id('system').onclick = universe.system
id('credits').onclick = () => {
  panel('Imagery & science', 'Map sources')
  node(
    'p',
    'Solar textures by Solar System Scope (CC BY 4.0), NASA, JPL, USGS and Planetary Coverage. Maps are resized and shaded. Small irregular bodies use spherical projections. Cloud maps are illustrative.',
  )
  link('NASA Earthdata · GIBS', 'https://earthdata.nasa.gov/gibs')
  link('NASA Image and Video Library', 'https://images.nasa.gov/')
  link('Full image credits & licences', '/system/CREDITS.md')
  link('Solar System Scope', 'https://www.solarsystemscope.com/textures/')
  link('Creative Commons BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')
  node(
    'p',
    'The globe uses colourized Viking MDIM 2.1 imagery with illustrative shading. Finer CTX and HiRISE photography uses a coarser Viking colour reference. Coverage and sharpness vary.',
  )
  node(
    'p',
    'Terrain uses MOLA and HRSC. The day and night skies are simulations. Rover pictures are associated with the mission, not necessarily the exact map pin.',
  )
  for (const [name, url] of [
    ['NASA / Ames / USGS · Mars Trek', 'https://trek.nasa.gov/mars/'],
    ['NASA / JPL / MSSS · Caltech CTX', 'https://murray-lab.caltech.edu/CTX/'],
    ['NASA / JPL / University of Arizona · HiRISE', 'https://www.uahirise.org/'],
    ['USGS planetary names', 'https://planetarynames.wr.usgs.gov/'],
    ['NASA GISS · Mars24', 'https://www.giss.nasa.gov/tools/mars24/'],
    ['NASA · Mars facts', facts],
  ])
    link(name, url)
}
id('close').onclick = close
id('ask').onclick = () => ask()
id('home').onclick = id('back').onclick = home
id('start').onclick = () => {
  close()
  openMap([-86, 0], 2, false)
}
id('play-now').onclick = () => {
  close()
  openMap([-58.5877, -14.0059], 5, false)
  document.querySelector('#mapui .play-launch').click()
}
id('tour').onclick = () => visit(places[0], 0)
query.onfocus = query.oninput = () => {
  results.hidden = false
  results.replaceChildren()
  const q = query.value.trim().toLowerCase()
  const matches = q
    ? [
        ...universe.find(q),
        ...[...places, ...regions, ...sites].filter((p) => p.name.toLowerCase().includes(q)),
      ].slice(0, 8)
    : universe.current() === 'mars'
      ? places
      : universe.find('')
  list(matches, results)
  if (!matches.length) node('p', 'No matches. Open a world to search its local features.', results)
}
query.onkeydown = (e) => {
  if (e.key === 'Enter') results.querySelector('button')?.click()
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#search')) results.hidden = true
})
document.onkeydown = (e) => {
  if (e.key === 'Escape' && !$('dialog')) {
    close()
    query.blur()
  }
  if (e.key === '/' && !e.target.closest('input')) {
    e.preventDefault()
    query.focus()
  }
}
const pins = places.map((p, i) => {
  const pin = button(p.name, () => visit(p), id('pins'))
  const card = button('', () => visit(p), id('cards'))
  const photo = node('div', '', card)
  photo.style.backgroundImage =
    'url(' +
    (p.photo
      ? '/eva-evidence/' + (i === 2 ? 'cheyava-falls' : p.photo) + '.webp'
      : '/color-overview-0.jpg') +
    ')'
  if (i === 3) photo.style.backgroundSize = 'auto 165%'
  if (!p.photo) {
    const [x, y] = p.center
    photo.style.backgroundSize = '780% auto'
    photo.style.backgroundPosition = (((x + 180) / 180) * 780 - 50) / 6.8 + '% ' + (90 - y) / 1.8 + '%'
  }
  node('small', p.type, card)
  node('strong', p.name, card)
  node('span', '↗', card)
  return [pin, p.center]
})
globe(id('ball'), pins, (center) =>
  visit({ name: 'Surface point', center, type: 'Mars', zoom: 5 }),
).catch(() => notice('Globe imagery unavailable. Try Explore surface.'))
fetch('/mars-gazetteer.json')
  .then((r) => r.json())
  .then((d) => {
    sites = d.features.map((p) => ({
      ...p,
      zoom: Math.min(14, Math.max(2, Math.round(Math.log2(25000 / Math.max(0.1, p.diameterKm || 1))))),
    }))
    sites.sort((a, b) => (b.diameterKm || 0) - (a.diameterKm || 0))
    atlas.refreshLabels()
    if (document.activeElement === query) query.oninput()
  })
  .catch(() => notice('Full place search is unavailable. Featured destinations are ready.'))
window.addEventListener('hashchange', () => {
  if (!location.hash) home()
  else universe.loadHash()
})
universe.loadHash()
const parts = location.hash.slice(1).split(',').map(Number)
if (
  parts.length === 3 &&
  parts.every(Number.isFinite) &&
  Math.abs(parts[0]) <= 180 &&
  Math.abs(parts[1]) <= 90 &&
  parts[2] >= 1 &&
  parts[2] <= 20
) {
  visit(
    [...places, ...regions].find((p) => p.center.join() === parts.slice(0, 2).join()) ?? {
      name: 'Shared location',
      center: parts.slice(0, 2),
      type: 'Mars',
      zoom: parts[2],
    },
  )
}
