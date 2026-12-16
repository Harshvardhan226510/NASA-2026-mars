import { bodies, byId, feature, searchKey } from '../lib/system.js'
import { planetaryMap, position, variants } from './planetary-map.js'
import { globe } from './orbit.js'
import { discovery } from './discovery.js'
import { orrery } from './orrery.js'
import './worlds.css'

const cache = new Map()
const earth = [
  ['Everest', 'Mountain', 86.925, 27.988],
  ['Grand Canyon', 'Canyon', -112.1, 36.1],
  ['Nile delta', 'River delta', 31.1, 31.1],
  ['Hawaii', 'Islands', -155.5, 19.6],
  ['Lake Victoria', 'Lake', 33, -1],
  ['Gulf of Aden', 'Gulf', 48, 12],
]
async function gazetteer(b) {
  if (!b.features.length)
    return b.id === 'earth'
      ? earth.map(([name, type, x, y]) => ({ name, type, center: [x, y], body: 'earth' }))
      : []
  if (!cache.has(b.id))
    cache.set(
      b.id,
      fetch('/system/' + b.id + '.json')
        .then((r) => r.json())
        .then((rows) => rows.map((row) => feature(b.id, row)))
        .catch(() => {
          cache.delete(b.id)
          return []
        }),
    )
  return cache.get(b.id)
}
const tours = [
  ['Where water hides', 'moon', 'ceres', 'europa', 'enceladus', 'titan'],
  ['Voyager at Uranus', 'uranus', 'miranda', 'ariel', 'umbriel', 'titania', 'oberon'],
  ['The giant planets', 'jupiter', 'saturn', 'uranus', 'neptune'],
  ['Volcanoes & scars', 'mercury', 'venus', 'io', 'mimas', 'vesta'],
  ['Beyond Neptune', 'triton', 'pluto', 'charon', 'haumea', 'makemake', 'eris'],
  ['Small worlds', 'phobos', 'deimos', 'vesta', 'bennu', '67p'],
]
export function worldsUI({ node, button, panel, link, close, home, notice, ask, visit }) {
  const host = document.createElement('div')
  host.id = 'universe'
  host.hidden = true
  const landing = document.querySelector('#landing'),
    query = document.querySelector('#query')
  landing.after(host)
  let controller = new AbortController(),
    current = 'mars',
    sites = [],
    trip,
    visited = new Set(),
    bookmarks = []
  try {
    visited = new Set(JSON.parse(localStorage.getItem('visited-worlds') || '[]'))
    bookmarks = JSON.parse(localStorage.getItem('world-bookmarks') || '[]').filter((p) =>
      Object.hasOwn(byId, p.body),
    )
  } catch {}
  const mark = (id) => {
    visited.add(id)
    try {
      localStorage.setItem('visited-worlds', JSON.stringify([...visited]))
    } catch {}
  }
  mark('mars')
  const context = () => byId[current]
  const { quiz, gallery } = discovery({ node, button, panel, link, open })
  function leave() {
    document.getElementById('notice').hidden = true
    controller.abort()
    host.hidden = true
    host.replaceChildren()
    current = 'mars'
    sites = []
    document.body.classList.remove('world-view', 'world-surface')
    query.placeholder = 'Search worlds and places'
    query.value = ''
    document.title = 'Pyxis Explorer • Mars'
  }
  function enter(id) {
    home()
    controller = new AbortController()
    host.hidden = false
    landing.hidden = true
    current = id
    const b = context()
    if (b) mark(id)
    document.body.classList.add('world-view')
    document.title = 'Pyxis Explorer • ' + (b?.name ?? 'Solar system')
    query.placeholder = b ? 'Search ' + b.name + ' or another world' : 'Find a world'
    history.replaceState(null, '', '#' + id)
    host.style.setProperty('--tone', b?.color ?? '#ffa477')
    return controller.signal
  }
  function inspect(p) {
    const b = context()
    panel(b.name + ' · ' + p.type, p.name)
    node('code', position(p.center))
    if (p.diameterKm) node('p', 'Catalogue extent · ' + p.diameterKm.toLocaleString() + ' km')
    node('p', p.id ? 'The pin marks the USGS catalogue centre.' : 'Map coordinates are approximate.')
    history.replaceState(null, '', '#' + [b.id, ...p.center, p.zoom].join(','))
    save(p)
    button('Copy map link', async () => {
      try {
        await navigator.clipboard.writeText(location.href)
        notice('Link copied')
      } catch {
        notice('Use the link in the address bar')
      }
    })
    if (p.id) link('USGS record', p.source)
    button('Ask TARS', () =>
      ask(p.id ? 'Where is ' + p.name + ' on ' + b.name + '?' : 'Tell me about ' + b.name),
    )
  }
  function save(p) {
    const matches = (v) => v.body === p.body && String(v.center) === String(p.center)
    const toggle = button(bookmarks.some(matches) ? 'Remove bookmark' : 'Save ' + p.name, () => {
      bookmarks = bookmarks.some(matches) ? bookmarks.filter((x) => !matches(x)) : [...bookmarks, p]
      toggle.textContent = bookmarks.some(matches) ? 'Remove bookmark' : 'Save ' + p.name
      try {
        localStorage.setItem('world-bookmarks', JSON.stringify(bookmarks))
      } catch {
        notice('Bookmarks last for this session only.')
      }
    })
  }
  async function map(b, p, layer = b.id) {
    const signal = enter(b.id)
    document.body.classList.add('world-surface')
    const list = await gazetteer(b)
    if (signal.aborted) return
    sites = list
    planetaryMap(host, b, list, p, layer, {
      node,
      button,
      notify: notice,
      close,
      signal,
      inspect,
      back: () => open(b.id),
    })
  }
  function chapter(b) {
    panel(b.type, b.headline)
    node('p', b.text)
    node('h3', b.topic)
    node('p', b.detail)
    node('small', 'Mission spotlight')
    node('h3', b.mission)
    if (b.rotation)
      node(
        'p',
        'One rotation · about ' +
          (b.rotation < 2 ? (b.rotation * 24).toFixed(1) + ' hours' : b.rotation + ' Earth days') +
          (b.cloud ? ' (approximate, varies by latitude)' : ''),
      )
    node(
      'p',
      b.illustration
        ? 'Reference image only. No geographic surface map is displayed.'
        : b.cloud
          ? 'The panorama is a static illustration. Cloud patterns and solar features change over time.'
          : 'Approximate spherical projection. Colour, resolution and coverage vary by source.',
    )
    button('NASA image library', () => gallery(b))
    save({ body: b.id, name: b.name })
    button('Compare sizes', () => compare(b))
    button('Ask TARS about ' + b.name, () => ask('Tell me about ' + b.name))
    link('NASA Science', b.source)
  }
  function compare(b) {
    panel('Mean diameter', 'Compare worlds')
    const choices = bodies.filter((o) => o.radius)
    const selectors = [b.radius ? b : byId.mars, b.id === 'earth' ? byId.moon : byId.earth].map(
      (chosen) => {
        const s = node('select', '')
        s.ariaLabel = 'Comparison world'
        for (const o of choices) s.add(new Option(o.name, o.id))
        s.value = chosen.id
        return s
      },
    )
    const chart = node('div', '')
    chart.className = 'scale-chart'
    const caption = node('p', '')
    function update() {
      const pair = selectors.map((s) => byId[s.value]).sort((a, b) => b.radius - a.radius)
      chart.replaceChildren()
      for (const body of pair) {
        const disk = mini(body, chart)
        disk.style.width = (body.radius / pair[0].radius) * 46 + '%'
      }
      caption.textContent =
        pair[0].name +
        ' is about ' +
        Number((pair[0].radius / pair[1].radius).toPrecision(3)).toLocaleString() +
        ' × as wide as ' +
        pair[1].name +
        '. Diameters are drawn to scale.'
    }
    selectors.forEach((s) => (s.onchange = update))
    update()
    link('JPL physical parameters', 'https://ssd.jpl.nasa.gov/planets/phys_par.html')
  }
  function mini(b, parent) {
    const icon = node('i', '', parent)
    icon.className = 'world-mini'
    icon.style.setProperty('--tone', b.color)
    icon.style.backgroundImage = 'url(/system/' + b.id + '-small.webp)'
    return icon
  }
  function directory(parent, group = 'Sun & planets') {
    const nav = node('div', '', parent)
    nav.className = 'world-rail'
    const bar = node('div', '', nav)
    bar.className = 'rail-tabs'
    const strip = node('div', '', nav)
    strip.className = 'rail-list'
    const tabs = []
    function display(label) {
      for (const t of tabs) t.setAttribute('aria-pressed', String(t.textContent === label))
      strip.replaceChildren()
      for (const b of bodies.filter((o) => o.group === label)) {
        const item = button('', () => open(b.id), strip)
        item.className = 'rail-entry'
        item.setAttribute('aria-current', String(b.id === current))
        mini(b, item)
        node('span', b.name, item)
      }
      strip.scrollLeft = 0
    }
    for (const label of new Set(bodies.map((b) => b.group)))
      tabs.push(button(label, () => display(label), bar))
    button('All worlds  ↗', catalog, bar)
    display(group)
  }
  function catalog() {
    panel('Explorer passport', visited.size + ' / ' + bodies.length + ' visited')
    for (const group of new Set(bodies.map((b) => b.group))) {
      node('h3', group)
      for (const b of bodies.filter((o) => o.group === group))
        button(b.name + (visited.has(b.id) ? '  ✓' : ''), () => open(b.id))
    }
  }
  function trips() {
    panel('Guided journeys', 'Pick a trip')
    for (const t of tours) {
      const btn = button(t[0], () => {
        trip = { t, step: 1 }
        open(t[1], true)
      })
      node('span', t.length - 1 + ' stops', btn)
    }
    button('Surprise me', surprise)
  }
  function surprise() {
    const unseen = bodies.filter((b) => !visited.has(b.id))
    const pool = unseen.length ? unseen : bodies.filter((b) => b.id !== current)
    open(pool[Math.floor(Math.random() * pool.length)].id)
  }
  function top(parent) {
    const bar = node('div', '', parent)
    bar.className = 'world-actions'
    button('Guided trips', trips, bar)
    button('World quiz', quiz, bar)
    if (current === 'mars') button('NASA photos', () => gallery(context()), bar)
    button('Compare sizes', () => compare(context() ?? byId.jupiter), bar)
    button('Surprise me', surprise, bar)
    button('Passport · ' + visited.size + '/' + bodies.length, catalog, bar)
  }
  function system() {
    trip = null
    const signal = enter('system')
    const stage = node('div', '', host)
    orrery(stage, bodies, { node, button, open, signal })
    directory(host)
    top(host)
  }
  function ring(parent) {
    for (const side of ['back', 'front']) {
      const el = node('div', '', parent)
      el.className = 'ring ' + side
    }
  }
  async function open(id, onTrip = false, layer = id) {
    if (!onTrip) trip = null
    if (id === 'mars') {
      home()
      return
    }
    const b = byId[id]
    if (!b) return system()
    const signal = enter(id)
    const hero = node('section', '', host)
    hero.className = 'world-hero'
    const intro = node('div', '', hero)
    intro.className = 'world-copy'
    button('← Solar system', system, intro).className = 'orbit-back'
    node('small', b.type, intro)
    node('h1', b.name, intro)
    node('p', b.text, intro)
    const stat = node('div', '', intro)
    stat.className = 'world-stats'
    for (const [k, v] of [
      ['Mean radius', b.radius ? b.radius.toLocaleString() + ' km' : 'Irregular'],
      ['Mission', b.mission],
    ]) {
      const column = node('div', '', stat)
      node('small', k, column)
      node('strong', v, column)
    }
    const actions = node('div', '', intro)
    actions.className = 'world-buttons'
    button(
      b.illustration ? 'View image ↗' : b.cloud ? 'Explore panorama ↗' : 'Explore map ↗',
      () => {
        if (!b.illustration) return map(b, null, layer)
        const modal = node('dialog', '', document.body)
        const image = node('img', '', modal)
        image.src = '/system/' + id + '.webp'
        image.alt = b.name
        node('p', b.name + ' · NASA Science · Reference image', modal)
        button('Close', () => modal.close(), modal)
        modal.onclose = () => modal.remove()
        modal.showModal()
      },
      actions,
    ).className = 'primary'
    button('Field guide', () => chapter(b), actions)
    if (variants[id])
      for (const [value, label] of variants[id])
        if (value !== layer)
          button(
            'View ' + label.toLowerCase(),
            () => (value === 'earthmodis' ? map(b, null, value) : open(id, onTrip, value)),
            intro,
          ).className = 'orbit-back'
    const stage = node('div', '', hero)
    stage.className = 'sphere-space ' + id
    const disc = node('div', '', stage)
    disc.className = 'disc'
    if (id === 'saturn') ring(disc)
    const hint = node(
      'span',
      b.illustration
        ? 'NASA Science · reference image'
        : b.cloud
          ? 'Illustrative view · drag to rotate'
          : layer === 'venusclouds'
            ? 'Illustrative clouds · drag to rotate'
            : 'Drag to rotate · select a point',
      stage,
    )
    hint.className = 'spin-caption'
    if (b.kind === 'Uranus' || id === 'triton')
      hint.textContent = 'Voyager mosaic · black areas lack imagery'
    const menu = node('div', '', host)
    menu.className = 'discover-row'
    if (trip) {
      const { t, step } = trip
      node('small', t[0] + ' · ' + step + ' / ' + (t.length - 1), menu)
      node('p', b.detail, menu)
      button(
        step === t.length - 1 ? 'Finish trip' : 'Next stop →',
        () => {
          if (step === t.length - 1) return system()
          trip.step++
          open(t[trip.step], true)
        },
        menu,
      )
    } else {
      button(b.topic + '  →', () => chapter(b), menu)
      button('NASA photos', () => gallery(b), menu)
      button('Ask TARS', () => ask('Tell me about ' + b.name), menu)
      if (b.moon) button('Orbiting ' + b.kind, () => open(b.kind.toLowerCase()), menu)
      for (const moon of bodies.filter((o) => o.kind === b.name))
        button(moon.name, () => open(moon.id), menu)
    }
    directory(host, b.group)
    top(host)
    if (b.illustration) {
      const img = node('img', '', disc)
      img.alt = b.name
      img.src = '/system/' + id + '.webp'
      return
    }
    const canvas = node('canvas', '', disc)
    canvas.tabIndex = 0
    canvas.ariaLabel = 'Rotate ' + b.name + ' with the arrow keys'
    disc.style.backgroundImage = 'url(/system/' + layer + '-small.webp)'
    const list = await gazetteer(b)
    if (signal.aborted) return
    sites = list
    const points =
      b.id === 'earth'
        ? sites
        : b.features.map((n) => sites.find((p) => searchKey(p.name) === searchKey(n))).filter(Boolean)
    const featured = points[0] ?? sites[0]
    const initial = featured
      ? [featured.center[0] + 10, b.kind === 'Uranus' ? -48 : featured.center[1] * 0.76]
      : [0, 8]
    const pins = []
    if (layer !== 'venusclouds' && featured && !['phobos', 'deimos', 'triton'].includes(id)) {
      const pin = button(featured.name, () => visit(featured), disc)
      pin.className = 'geo-pin'
      pins.push([pin, featured.center])
    }
    if (sites.length && !trip) {
      button(
        sites.length.toLocaleString() + ' places',
        () => {
          panel(b.name, 'Named places')
          const input = node('input', '')
          input.placeholder = 'Filter places'
          const choices = node('div', '')
          input.oninput = () => {
            choices.replaceChildren()
            for (const p of sites
              .filter((s) => searchKey(s.name).includes(searchKey(input.value)))
              .slice(0, 50))
              button(p.name, () => visit(p), choices)
          }
          input.oninput()
        },
        menu,
      )
    }
    try {
      await globe(
        canvas,
        pins,
        (center) =>
          map(
            b,
            b.cloud || layer === 'venusclouds'
              ? null
              : { name: b.name + ' point', type: 'Selected location', center, zoom: 3 },
            layer,
          ),
        { id, src: layer, signal, initial },
      )
    } catch {
      if (!signal.aborted) notice('Full globe unavailable. Open the map to retry.')
    }
  }
  function find(q) {
    const key = searchKey(q)
    return [
      ...bodies
        .filter((b) => searchKey(b.name).includes(key))
        .map((b) => ({ name: b.name, body: b.id, type: b.type })),
      ...sites.filter((p) => searchKey(p.name).includes(key)),
    ].slice(0, 8)
  }
  function go(p) {
    if (!Object.hasOwn(byId, p.body)) return
    if (p.body === 'mars') return home()
    if (p.center) map(byId[p.body], { ...p, zoom: p.zoom ?? 4 })
    else open(p.body)
  }
  function loadHash() {
    const [id, x, y, z] = location.hash.slice(1).split(',')
    if (id === 'system') return system()
    if (!Object.hasOwn(byId, id)) return
    if (
      id !== 'mars' &&
      !byId[id].illustration &&
      [x, y, z].every((v) => v && Number.isFinite(+v)) &&
      Math.abs(+x) <= 180 &&
      Math.abs(+y) <= 90
    )
      return go({ body: id, center: [+x, +y], zoom: +z, name: 'Shared point', type: 'Shared location' })
    open(id)
  }
  query.placeholder = 'Search worlds and places'
  const rail = node('div', '', landing)
  landing.insertBefore(rail, document.getElementById('highlights'))
  directory(rail)
  top(rail)
  return { leave, system, find, go, loadHash, context, current: () => current, saved: () => bookmarks }
}
