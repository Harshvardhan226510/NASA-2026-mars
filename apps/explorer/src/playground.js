import { equipmentIcon } from '../atlas/equipment-icons.js'
import {
  equipment,
  missions,
  restore,
  timeline,
  trackSegments,
  destination,
  travelTime,
  horizon,
  sundial,
} from '../lib/expedition.js'
import { wrap, lightHours } from '../lib/science.js'
import { measure, quantity } from '../lib/measure.js'
import { current, focusArea, expeditionView } from './expedition-view.js'
import './playground.css'

export function playground({ map, host, root, id, radius, sites, notify, signal, challenge }) {
  const mars = id === 'mars'
  const games = {
    build: ['crew_hab', 'Build a base', 'Place real Pyxis models'],
    drive: ['crew_rover', 'Rover run', 'Draw a route and drive'],
    ...(mars ? { trails: ['catalog', 'Mission replay', 'Ride along on Mars'] } : {}),
    quake: ['seis_station', 'Quake lab', 'Race two waves'],
    radio: ['comms_mast', 'Radio reach', 'Connect two stations'],
    ...(lightHours[id] ? { sun: ['solar_array', 'Sundial', 'Move the Sun'] } : {}),
    hunt: ['sites', 'Find a place', 'Test your map skills'],
  }
  const key = 'pyxis-play-v1-' + id
  let stored
  try {
    stored = JSON.parse(localStorage.getItem(key))
  } catch {}
  const s = {
    ...restore(stored),
    mode: '',
    selected: -1,
    kind: 'crew_hab',
    progress: 0,
    speed: 10,
    height: 12,
    pair: [],
    pSpeed: 7,
    sSpeed: 4,
    seconds: 0,
    open: false,
  }
  let frame,
    playing = false,
    loading,
    revision = 0,
    undo,
    warning = false
  s.selected = s.items.length - 1
  const view = expeditionView(map, host, radius, s, signal)
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify({ items: s.items, route: s.route }))
    } catch {
      if (!warning) notify('Base and route saved for this visit only.')
      warning = true
    }
  }
  function snapshot() {
    undo = JSON.stringify({ items: s.items, route: s.route })
  }
  const part = (name) => root.querySelector('[data-pg="' + name + '"]')
  function action(key, text, fn, primary = false) {
    const b = document.createElement('button')
    b.dataset.pg = key
    b.textContent = text
    b.onclick = fn
    if (primary) b.className = 'pg-accent'
    return b
  }
  const create = (tag, text = '', cls = '') => {
    const n = document.createElement(tag)
    n.textContent = text
    n.className = cls
    return n
  }
  function row(...nodes) {
    const r = create('div', '', 'pg-row')
    r.append(...nodes)
    root.append(r)
    return r
  }
  function info(text) {
    const p = create('p', text, 'pg-info')
    root.append(p)
    return p
  }
  function slider(key, label, min, max, value, onchange) {
    const inp = document.createElement('input')
    inp.type = 'range'
    inp.min = min
    inp.max = max
    inp.value = value
    inp.setAttribute('aria-label', label)
    inp.dataset.pg = key
    inp.oninput = () => onchange(Number(inp.value))
    root.append(inp)
    return inp
  }
  function readout() {
    const el = create('div', '', 'pg-value')
    el.dataset.pg = 'value'
    root.append(el)
  }
  function text(value) {
    part('value').textContent = value
  }
  function pause() {
    cancelAnimationFrame(frame)
    playing = false
    if (part('start')) part('start').textContent = s.progress >= 1 ? 'Replay' : 'Play'
  }
  function play() {
    if (playing) return pause()
    if (s.progress >= 1) s.progress = 0
    let t = performance.now()
    const step = (now) => {
      if (!s.open || !root.isConnected) return pause()
      s.progress = Math.min(1, s.progress + Math.min(250, now - t) / (s.mode === 'quake' ? 6400 : 14500))
      t = now
      report()
      if (s.progress >= 1) pause()
      else frame = requestAnimationFrame(step)
    }
    playing = true
    part('start').textContent = 'Pause'
    frame = requestAnimationFrame(step)
  }
  function player() {
    slider('scrub', 'Replay position', 0, 1000, 0, (v) => {
      s.progress = v / 1000
      pause()
      report()
    })
    row(
      action('start', 'Play', play, true),
      action('restart', 'Rewind', () => {
        s.progress = 0
        pause()
        report()
      }),
    )
  }
  function menu() {
    root.replaceChildren()
    const grid = create('div', '', 'pg-menu')
    for (const [name, [icon, title, hint]] of Object.entries(games)) {
      if (name === 'hunt' && !sites().length) continue
      const b = action(name, '', () => open(name))
      b.innerHTML = equipmentIcon(icon)
      b.append(create('b', title), create('span', hint))
      grid.append(b)
    }
    if (challenge.available()) {
      const b = action('challenge', '', challenge.start)
      b.innerHTML = equipmentIcon('base')
      b.append(create('b', 'Crater challenge'), create('span', 'Measure a rim'))
      grid.append(b)
    }
    root.append(grid)
    info('Your base and route stay in this browser for each world.')
  }
  function open(mode = '') {
    revision++
    pause()
    if (s.mode === 'hunt') restoreGrid()
    s.mode = mode
    s.line = null
    s.pair = []
    s.progress = 0
    s.guess = null
    s.target = null
    s.post = null
    s.sun = null
    undo = null
    root.replaceChildren()
    if (!mode) menu()
    else {
      const back = action('menu', '‹ All', () => open())
      const heading = create('b', games[mode][1])
      const title = row(back, heading)
      title.classList.add('pg-title')
      if (mode === 'build') builder()
      if (mode === 'drive') drive()
      if (mode === 'trails') trails()
      if (mode === 'radio' || mode === 'quake') pair()
      if (mode === 'sun') shadow()
      if (mode === 'hunt') hunt()
      report()
    }
    root.parentElement.scrollTop = 0
    view.sync()
    view.refresh()
  }
  function edits() {
    row(
      action('undo', 'Undo', () => {
        if (!undo) return
        const state = restore(JSON.parse(undo))
        undo = null
        Object.assign(s, state)
        s.selected = s.items.length - 1
        changed()
      }),
      action('focus', 'Locate', locate),
      action('clear', 'Clear', () => {
        snapshot()
        if (s.mode === 'build') {
          s.items = []
          s.selected = -1
        } else s.route = []
        changed()
      }),
    )
  }
  function builder() {
    info('Pick equipment, then tap the map. Switch to 3D to see the models at an enlarged scale.')
    const grid = create('div', '', 'pg-palette')
    for (const [kind, name] of Object.entries(equipment)) {
      const b = action(kind, '', () => {
        s.kind = kind
        report()
      })
      b.innerHTML = equipmentIcon(kind)
      b.append(create('span', name))
      grid.append(b)
    }
    root.append(grid)
    readout()
    row(
      action(
        'sample',
        'Starter base',
        () => {
          snapshot()
          const p = current(map),
            km = Math.min(1, radius * 0.03)
          const layout = ['crew_hab', 'solar_array', 'comms_mast', 'crew_rover', 'greenhouse_dome']
          if (s.items.length + layout.length > 24) return notify('Make room for five pieces first.')
          s.items.push(
            ...layout.map((kind, i) => ({
              kind,
              point: destination(p, 90 * i, i ? km * 0.23 : 0, radius),
              heading: i * 30,
            })),
          )
          s.selected = s.items.length - 1
          changed()
          focusArea(map, radius, p, km)
        },
        true,
      ),
      action('rotate', 'Turn 45°', () => {
        if (!s.items[s.selected]) return
        snapshot()
        s.items[s.selected].heading = (s.items[s.selected].heading + 45) % 360
        changed()
      }),
    )
    row(
      action('prev', 'Previous', () => {
        s.selected = (s.selected + s.items.length - 1) % s.items.length
        report()
        view.refresh()
      }),
      action('remove', 'Remove', () => {
        snapshot()
        s.items.splice(s.selected, 1)
        s.selected = s.items.length - 1
        changed()
      }),
    )
    edits()
  }
  function drive() {
    info('Tap waypoints to steer. The route uses short spherical arcs and ignores obstacles.')
    readout()
    player()
    row(
      action('loop', 'Try a circuit', () => {
        const middle = current(map),
          extent = Math.min(12, radius * 0.02)
        snapshot()
        s.route = [
          [-90, 0.9],
          [-35, 0.68],
          [15, 1],
          [60, 0.7],
          [105, 1],
          [170, 0.8],
          [210, 0.56],
          [-90, 0.9],
        ].map(([angle, d]) => destination(middle, angle, d * extent, radius))
        changed()
        focusArea(map, radius, middle, extent * 2.7)
        play()
      }),
    )
    const speed = info('')
    speed.dataset.pg = 'speedtext'
    slider('speed', 'Simulated travel speed in km/h', 1, 50, s.speed, (v) => {
      s.speed = v
      report()
    })
    row(
      action('camp', 'Start at base', () => {
        if (!s.items.length) return notify('Place a habitat in Build a base first.')
        const p = (s.items.find((i) => i.kind === 'crew_hab') ?? s.items[0]).point
        snapshot()
        s.route = [p]
        changed()
        locate()
      }),
      action('return', 'Return', () => addPoint(s.route[0])),
    )
    edits()
    s.line = timeline([{ points: s.route }], radius)
  }
  function addPoint(p) {
    if (!p || s.route.length >= 64) return notify('A route holds up to 64 stops.')
    if (s.route.length) {
      const d = measure([s.route.at(-1), p], radius)
      if (!d || d.length < 1e-6) return notify('Choose another waypoint.')
    }
    snapshot()
    s.route.push(p)
    changed()
  }
  function changed() {
    pause()
    s.progress = 0
    if (s.mode === 'drive') s.line = timeline([{ points: s.route }], radius)
    persist()
    report()
    view.sync()
    view.refresh()
  }
  function locate() {
    if (s.mode === 'build') {
      const p = s.items[s.selected]?.point
      if (p) focusArea(map, radius, p, Math.min(1, radius * 0.03))
    } else if (s.mode === 'drive' && s.route.length === 1)
      focusArea(map, radius, s.route[0], Math.min(4, radius * 0.1))
    else if (s.line?.length) {
      const p = s.line.at(0.5).point
      let width = 0
      for (const q of s.line.path) width = Math.max(width, measure([q.point, p], radius)?.length ?? 0)
      focusArea(map, radius, p, Math.min(radius * 2, Math.max(0.15, width * 2.6)))
    }
  }
  function trails() {
    const select = create('select')
    select.ariaLabel = 'Mars mission'
    for (const [v, label] of Object.entries(missions)) select.add(new Option(label, v))
    root.append(select)
    readout()
    player()
    row(
      action('focus', 'Fit track', locate),
      action('zoom', 'Zoom to vehicle', () => {
        if (s.line?.length) focusArea(map, radius, s.line.at(s.progress).point, 0.65)
      }),
    )
    const note = info(''),
      source = create('a', 'Track source ↗')
    source.rel = 'noopener noreferrer'
    source.target = '_blank'
    root.append(source)
    select.onchange = async () => {
      const request = ++revision
      pause()
      s.line = null
      s.progress = 0
      source.hidden = true
      loading = 'Loading mission…'
      note.textContent = ''
      report()
      try {
        const res = await fetch('/spacecraft/tracks/' + select.value + '.json', { signal })
        if (!res.ok) throw Error()
        const data = await res.json()
        if (revision !== request || signal?.aborted) return
        const line = timeline(trackSegments(data), radius)
        if (!line.length) throw Error()
        s.line = line
        source.href = data.source
        source.hidden = false
        note.textContent =
          'Recorded path · replay paced by distance.' +
          (data.note ? ' Some positions are interpolated.' : '')
        locate()
      } catch {
        if (revision !== request || signal?.aborted) return
        loading = 'Track unavailable. Choose another mission.'
      }
      report()
    }
    select.onchange()
  }

  function pair() {
    const quake = s.mode === 'quake'
    info(
      quake
        ? 'Place an epicentre, then a station. Watch the faster wave arrive first.'
        : 'Place a mast, then a receiver. Raise the mast to extend its horizon.',
    )
    readout()
    if (quake) {
      player()
      info('Illustration · surface arcs at assumed speeds of 7 and 4 km/s. No event or interior data.')
    } else {
      slider('height', 'Antenna height in metres', 1, 150, s.height, (v) => {
        s.height = v
        report()
      })
      info('Smooth sphere · 1.7 m receiver. The circle ignores terrain and signal losses.')
    }
    row(
      action('demo', 'Try a pair', () => {
        const p = current(map)
        const span = quake ? radius * 0.12 : horizon(radius, 28)
        s.pair = [destination(p, 270, span / 2, radius), destination(p, 90, span / 2, radius)]
        setupPair()
        focusArea(map, radius, p, span * 2.5)
      }),
      action('reset', 'Clear', () => {
        s.pair = []
        setupPair()
      }),
    )
  }
  function setupPair() {
    s.progress = 0
    pause()
    s.connection = timeline([{ points: s.pair }], radius)
    report()
  }
  function shadow() {
    s.post = current(map)
    s.postHeight = 3
    s.time = 0.5
    info('Tap a spot and slide through a solar day. The shadow points away from the Sun.')
    readout()
    info('Time of day')
    slider('time', 'Time of day', 0, 240, 120, (v) => {
      s.time = v / 240
      report()
    })
    const h = info('')
    h.dataset.pg = 'heighttext'
    slider('pole', 'Post height in metres', 1, 30, 3, (v) => {
      s.postHeight = v
      report()
    })
    info(
      'Flat ground · shadow drawn to illustrate direction. Time here is independent of the lighting layer.',
    )
  }
  let gridAdded = false
  function restoreGrid() {
    const grid = root.parentElement.querySelector('[data-grid]')
    if (gridAdded) {
      grid.checked = false
      grid.onchange()
      gridAdded = false
    }
  }
  function hunt() {
    const candidates = sites().filter((p) => Math.abs(p.center[1]) < 80)
    if (!candidates.length) {
      info('No suitable targets on this map.')
      return
    }
    s.score = 0
    s.round = 0
    readout()
    const clue = info('')
    clue.dataset.pg = 'clue'
    function next() {
      const i = Math.floor(Math.random() * candidates.length)
      s.target = candidates.splice(i, 1)[0]
      s.guess = null
      s.round++
      const [x, y] = s.target.center
      clue.textContent =
        'Tap near ' +
        Math.abs(y).toFixed(1) +
        '°' +
        (y < 0 ? 'S' : 'N') +
        ', ' +
        Math.abs(x).toFixed(1) +
        '°' +
        (x < 0 ? 'W' : 'E') +
        '. Pan and zoom to aim.'
      if (map.viewer) {
        const { camera, scene } = map.viewer,
          C = window.Cesium
        camera.setView({
          destination: C.Cartesian3.fromDegrees(
            Math.round(x / 90) * 90,
            Math.round(y / 60) * 60,
            radius * 3000,
            scene.globe.ellipsoid,
          ),
        })
        scene.requestRender()
      } else map.setView([0, Math.round(x / 90) * 90], 1, { animate: false })
      gridOn()
      report()
    }
    function gridOn() {
      const toggle = root.parentElement.querySelector('[data-grid]')
      if (!toggle.checked) {
        gridAdded = true
        toggle.checked = true
        toggle.onchange()
      }
    }
    row(
      action(
        'again',
        'Next place',
        () => {
          if (!candidates.length || s.round === 5) return open('hunt')
          next()
        },
        true,
      ),
    )
    next()
  }
  function report() {
    if (!s.mode || !part('value')) return
    const line = s.line
    if (s.mode === 'build') {
      const chosen = s.items[s.selected]
      text(
        chosen
          ? equipment[chosen.kind] +
              ' · ' +
              chosen.heading +
              '° · ' +
              (s.selected + 1) +
              ' of ' +
              s.items.length
          : 'Ready to place · ' + equipment[s.kind],
      )
      for (const key of Object.keys(equipment))
        part(key).setAttribute('aria-pressed', String(key === s.kind))
      for (const key of ['rotate', 'remove', 'focus', 'clear']) part(key).disabled = !chosen
      part('prev').disabled = s.items.length < 2
    }
    if (s.mode === 'drive' || s.mode === 'trails') {
      const tip = line?.at(s.progress)
      const custom = s.mode === 'drive'
      if (custom) part('loop').parentElement.hidden = !!s.route.length
      text(
        tip
          ? [
              tip.flight && 'Flight ' + tip.flight,
              tip.sol != null && 'Sol ' + tip.sol,
              tip.label + ' / ' + quantity(line.length),
            ]
              .filter(Boolean)
              .join(' · ')
          : custom
            ? s.route.length
              ? 'Add another stop'
              : 'Tap to start a route'
            : loading,
      )
      for (const key of ['start', 'restart', 'scrub', 'focus']) part(key).disabled = !tip
      if (custom) {
        part('speedtext').textContent =
          s.speed +
          ' km/h' +
          (tip ? ' · trip time ' + travelTime(line.length, s.speed) : '') +
          ' · accelerated replay'
        part('clear').disabled = part('focus').disabled = !s.route.length
        part('return').disabled = !tip || !measure([s.route.at(-1), s.route[0]], radius)?.length
      } else part('zoom').disabled = !tip
    }
    if (s.mode === 'radio' || s.mode === 'quake') {
      const d = s.connection?.length ?? 0
      if (s.mode === 'radio') {
        const span = horizon(radius, s.height)
        text(
          s.height +
            ' m mast · horizon ' +
            quantity(span) +
            (d ? ' · ' + quantity(d) + (d <= span ? ' within reach' : ' beyond horizon') : ''),
        )
      } else {
        for (const key of ['start', 'restart', 'scrub']) part(key).disabled = !d
        s.seconds = (s.progress * d) / s.sSpeed
        text(
          !d
            ? s.pair.length
              ? 'Tap to add a station'
              : 'Tap to trigger a quake'
            : quantity(d) +
                ' · ' +
                s.seconds.toFixed(1) +
                ' s\n' +
                [s.pSpeed, s.sSpeed]
                  .map(
                    (speed, i) =>
                      (i ? 'S' : 'P') +
                      ' ' +
                      (s.seconds >= d / speed ? 'arrived' : (d / speed).toFixed(1) + ' s'),
                  )
                  .join(' · '),
        )
      }
    }
    if (s.mode === 'sun') {
      s.sun = sundial(id, s.post, s.time, s.postHeight)
      text(
        s.sun.date.toISOString().slice(0, 16).replace('T', ' ') +
          ' UTC\n' +
          (s.sun.shadow === null
            ? s.sun.elevation <= 0
              ? 'Below horizon'
              : 'Low Sun'
            : s.sun.shadow.toFixed(1) + ' m shadow'),
      )
      part('heighttext').textContent = 'Post height · ' + s.postHeight + ' m'
    }
    if (s.mode === 'hunt' && s.target) {
      text(
        'Round ' +
          s.round +
          ' · ' +
          s.target.name +
          '\n' +
          (s.guess
            ? quantity(s.connection.length) + ' away · ' + s.score + ' points'
            : 'Find the coordinates'),
      )
      part('again').disabled = !s.guess
      if (s.round === 5) part('again').textContent = 'Play again'
    }
    if (part('scrub')) part('scrub').value = s.progress * 1000
    if (part('undo')) part('undo').disabled = !undo
    view.refresh()
  }
  function pick({ lat, lng }) {
    if (!s.open || !s.mode) return false
    const p = [lat, wrap(lng)]
    if (s.mode === 'build') {
      if (s.items.length >= 24) {
        notify('Remove a piece before placing more.')
        return true
      }
      snapshot()
      s.selected = s.items.push({ point: p, kind: s.kind, heading: 0 }) - 1
      changed()
    }
    if (s.mode === 'drive') addPoint(p)
    if (s.mode === 'radio' || s.mode === 'quake') {
      if (s.pair.length === 2) s.pair = []
      if (s.pair.length && !measure([s.pair[0], p], radius)?.length) {
        notify('Choose a different point.')
        return true
      }
      s.pair.push(p)
      setupPair()
      if (s.mode === 'quake' && s.pair.length === 2) play()
    }
    if (s.mode === 'sun') {
      s.post = p
      report()
    }
    if (s.mode === 'hunt' && s.target && !s.guess) {
      const target = s.target.center.slice().reverse()
      if (!measure([p, target], radius)) return true
      s.guess = p
      s.connection = timeline([{ points: [p, target] }], radius)
      s.score += Math.round(100 * Math.exp(-s.connection.length / (radius * 0.2)))
      report()
    }
    return true
  }
  signal?.addEventListener('abort', pause)
  map.on('projection', () => {
    if (!s.open || !map.viewer) return
    if (s.mode === 'build' && s.items.length) {
      const p = s.items.at(-1).point
      const width = Math.max(
        Math.min(1, radius * 0.03),
        ...s.items.map((item) => (measure([item.point, p], radius)?.length ?? 0) * 2.7),
      )
      focusArea(map, radius, p, width)
    }
    if ((s.mode === 'trails' || s.mode === 'drive') && s.line?.length) locate()
  })
  return {
    pick,
    show(on) {
      if (on === s.open) {
        if (on && !s.mode) menu()
        return
      }
      s.open = on
      if (!on) pause()
      else if (!s.mode) menu()
      view.sync()
      view.refresh()
    },
  }
}
