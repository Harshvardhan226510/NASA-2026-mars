import { playground } from './playground.js'
import { science } from './science.js'
import { vectorCanvas } from './projection.js'
import { drawGlobeTools, globeTarget, attach } from './globe-tools.js'
import L from 'leaflet'
import { measure, nearest, pathSamples, quantity } from '../lib/measure.js'
import { byId } from '../lib/system.js'
import './map-tools.css'

function grid(map, layer) {
  const bounds = map.getBounds(),
    west = bounds.getWest(),
    east = bounds.getEast()
  const north = Math.min(bounds.getNorth(), 90),
    south = Math.max(bounds.getSouth(), -90)
  const step =
    [
      90, 60, 30, 15, 10, 5, 2, 1, 0.5, 0.25, 0.1, 0.05, 0.02, 0.01, 0.005, 0.002, 0.001, 0.0005, 0.0002,
      0.0001,
    ].find((s) => map.project([0, s]).x - map.project([0, 0]).x < 180) ?? 0.0001
  const { x, y } = map.getSize()
  function line(points, p, value, axis) {
    L.polyline(points, {
      interactive: false,
      weight: value === 0 ? 2 : 1,
      color: value === 0 ? '#ffbf80' : '#fff',
      opacity: value === 0 ? 0.8 : 0.32,
      dashArray: value === 0 ? null : '4 6',
    }).addTo(layer)
    const suffix = value === 0 ? '' : axis[value > 0 ? 1 : 0]
    L.tooltip({ permanent: true, direction: 'center', className: 'lab-grid' })
      .setLatLng(p)
      .setContent(+Math.abs(value).toFixed(4) + '°' + suffix)
      .addTo(layer)
  }
  const label = map.containerPointToLatLng([x - 42, y - 150])
  for (let i = Math.ceil(west / step); i <= east / step; i++) {
    const lon = i * step
    line(
      [
        [north, lon],
        [south, lon],
      ],
      [Math.max(south, Math.min(north, label.lat)), lon],
      nearest(lon, 0),
      'WE',
    )
  }
  for (let i = Math.ceil(south / step); i <= north / step; i++) {
    const lat = i * step
    line(
      [
        [lat, west],
        [lat, east],
      ],
      [lat, label.lng],
      lat,
      'SN',
    )
  }
}

function names(map, layer, places, choose, drawing, points) {
  const bounds = map.getBounds(),
    center = map.getCenter(),
    shown = points.map(([lat, lng]) => map.latLngToContainerPoint([lat, nearest(lng, center.lng)]))
  for (const item of places) {
    const [x, y] = item.center,
      p = [y, nearest(x, center.lng)]
    if (!bounds.contains(p)) continue
    const pixel = map.latLngToContainerPoint(p)
    if (pixel.y < 155 || pixel.y > innerHeight - 90 || pixel.x < 20 || pixel.x > innerWidth - 125)
      continue
    if (shown.some((q) => Math.abs(q.x - pixel.x) < 155 && Math.abs(q.y - pixel.y) < 48)) continue
    shown.push(pixel)
    const marker = L.circleMarker(p, {
      radius: 4,
      color: '#fff',
      fillColor: '#1d1612',
      fillOpacity: 1,
      weight: 1.5,
      interactive: !drawing,
      bubblingMouseEvents: false,
    }).addTo(layer)
    const text = document.createElement('span')
    text.textContent = item.name
    marker
      .bindTooltip(text, {
        permanent: true,
        direction: 'right',
        interactive: !drawing,
        className: 'lab-name',
      })
      .on('click', () => choose(item))
    if (shown.length === 24 + points.length) break
  }
}

function profile(node, samples, elevation, imperial, mars) {
  const label = document.createElement('p')
  label.textContent = 'Reading regional elevations…'
  node.append(label)
  elevation()
    .then(({ heightAt }) => {
      if (!label.isConnected) return
      const values = samples.map((p) => heightAt(p.lon, p.lat)),
        lo = Math.min(...values),
        hi = Math.max(...values)
      const altitude = (v) =>
        Math.round((v * (imperial ? 3.28084 : 1)) / 50) * 50 + (imperial ? ' ft' : ' m')
      label.textContent =
        (mars ? 'MOLA · ¼° grid · ' : 'LOLA · 2° grid · ') + altitude(lo) + ' to ' + altitude(hi)
      const chart = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      chart.setAttribute('viewBox', '0 0 260 48')
      chart.setAttribute('aria-label', 'Regional elevation along the route, from start to end')
      chart.setAttribute('role', 'img')
      const path = samples
        .map(
          ({ fraction }, i) =>
            fraction * 260 + ',' + (44 - (40 * (values[i] - lo)) / Math.max(100, hi - lo)),
        )
        .join(' ')
      chart.innerHTML =
        '<polygon points="0,48 ' +
        path +
        ' 260,48" fill="#ffa47733"/><polyline points="' +
        path +
        '" stroke="#ffb891" stroke-width="2" fill="none"/>'
      label.before(chart)
    })
    .catch(() => (label.textContent = 'Elevation profile unavailable'))
}

export function mapTools({
  map,
  host,
  bar,
  radius,
  id,
  sites,
  choose,
  close,
  notify,
  elevation,
  extra,
  signal,
}) {
  const trigger = document.createElement('button'),
    box = document.createElement('section')
  const mars = id === 'mars'
  trigger.className = 'lab-trigger'
  trigger.textContent = 'Map tools'
  trigger.setAttribute('aria-expanded', 'false')
  trigger.setAttribute('aria-label', 'Map tools · Measure and layers')
  const launcher = document.createElement('button')
  launcher.className = 'play-launch'
  launcher.innerHTML =
    '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M5 3L21 12 5 21Z" fill="currentColor"/></svg>Play'
  launcher.ariaLabel = 'Open playground'
  bar.append(trigger, launcher)
  const challengeWorld = id !== 'earth'
  box.className = 'map-lab'
  box.hidden = true
  box.ariaLabel = 'Map tools'
  box.innerHTML = `
    <div class="lab-row"><button data-tab="measure">Measure</button><button data-tab="layers">Layers</button><button data-tab="play">Play</button><button data-hide aria-label="Close map tools">×</button></div>
    <div data-play hidden></div>
    <div data-measure>
      <div class="lab-row"><button data-kind="distance">Distance</button><button data-kind="area">Area</button><button data-unit aria-label="Switch units">km</button></div>
      <div data-game hidden class="lab-row"><button data-next>Crater challenge</button><button data-exit>Exit</button></div>
      <div data-result aria-live="polite"></div>
      <div class="lab-row" data-edit><button data-undo>Undo</button><button data-clear>Clear</button><button data-finish>Finish</button></div>
    </div>
    <div data-layers hidden>
      <label><input data-grid type="checkbox"> Latitude &amp; longitude</label>
      <label><input data-labels type="checkbox"> Named places</label>
    </div>`
  host.append(box)
  const find = (key) => box.querySelector('[data-' + key + ']')
  const result = find('result'),
    layers = find('layers'),
    labels = find('labels'),
    lines = find('grid')
  const drawing = L.layerGroup().addTo(map),
    guides = L.layerGroup().addTo(map)
  let points = [],
    mode = 'distance',
    imperial = false,
    done = false,
    tab = 'measure',
    enabled = true,
    crater = null,
    round = -1
  const craters = () =>
    challengeWorld
      ? sites().filter(
          (p) =>
            p.type === 'Crater' &&
            Math.abs(p.center[1]) < 32 &&
            p.diameterKm >= Math.min(90, radius * 0.085) &&
            p.diameterKm <= Math.min(220, radius * 0.45),
        )
      : []
  function next() {
    const options = craters()
    if (!options.length) return
    round = (round + 1) % options.length
    crater = options[round]
    const [x, y] = crater.center
    const { x: w, y: h } = map.getSize()
    const mobile = w <= 780
    const span = mobile ? Math.min(w - 88, h * 0.6 - 180) : Math.min(w - 400, h - 200)
    // Keep the rim clear of the panel and account for longitude stretch.
    const pixels = Math.max(70, span * 0.87) * Math.cos((y * Math.PI) / 180)
    const zoom = Math.max(
      1,
      Math.min(
        map.getMaxZoom(),
        Math.floor(Math.log2((pixels * 2 * Math.PI * radius) / (512 * crater.diameterKm))),
      ),
    )
    const offset = mobile ? [22, 85 - h * 0.2] : [185, 12]
    const center = map.unproject(map.project([y, x], zoom).subtract(offset), zoom)
    if (map.viewer) globeTarget(map, x, y, 1000 * crater.diameterKm * 2.8)
    else map.setView(center, zoom, { animate: false })
    clear()
    box.scrollTop = 0
  }
  find('next').onclick = next
  find('exit').onclick = () => {
    crater = null
    clear()
  }
  labels.checked = !mars
  if (!mars && !sites().length) labels.parentElement.hidden = true
  map.labEnabled = true
  science(map, host, layers, id, signal)
  extra?.(layers)
  const redraw = vectorCanvas(
    map,
    host,
    (ctx, view) => {
      if (map.viewer && enabled)
        drawGlobeTools(ctx, view, map, {
          points: playing() ? [] : points,
          mode,
          radius,
          grid: lines.checked,
          labels: !playing() && labels.checked,
          sites,
          crater: playing() ? null : crater,
          footprints: find('footprints')?.checked,
        })
    },
    signal,
  )
  layers.addEventListener('change', redraw)
  const games = playground({
    map,
    host,
    root: find('play'),
    id,
    radius,
    sites,
    notify,
    signal,
    challenge: {
      available: () => craters().length > 0,
      start: () => {
        tab = 'measure'
        mode = 'distance'
        next()
      },
    },
  })
  const playing = () => enabled && !box.hidden && tab === 'play'
  const active = () => enabled && !box.hidden && tab === 'measure' && !done
  function refresh() {
    guides.clearLayers()
    redraw()
    if (!enabled || map.viewer) return
    if (crater && tab === 'measure' && !box.hidden) {
      const [x, y] = crater.center
      L.circleMarker([y, nearest(x, map.getCenter().lng)], {
        interactive: false,
        radius: 4,
        color: '#fff',
        fillColor: '#211510',
        fillOpacity: 1,
        weight: 1.5,
      }).addTo(guides)
      return
    }
    if (lines.checked) grid(map, guides)
    if (labels.checked && !playing()) names(map, guides, sites(), choose, active(), points)
  }
  labels.onchange = lines.onchange = refresh
  function paint() {
    drawing.clearLayers()
    if (!points.length || !enabled || map.viewer || playing()) return
    const stat = measure(points, radius, mode === 'area')
    const coords = pathSamples(points, stat.legs)
    const dx = nearest(points[0][1], map.getCenter().lng) - points[0][1]
    const path = coords.map((p) => [p.lat, p.lon + dx])
    const shape =
      stat.area !== null && Math.abs(coords.at(-1).lon - coords[0].lon) < 1 ? L.polygon : L.polyline
    for (const shift of [-360, 0, 360]) {
      const offset = dx + shift
      const b = map.getBounds().pad(0.2)
      if (
        path.length &&
        path.some((p) => p[1] + shift >= b.getWest() - 180 && p[1] + shift <= b.getEast() + 180)
      ) {
        const trace = path.map(([y, x]) => [y, x + shift])
        shape(trace, {
          interactive: false,
          color: '#211510',
          weight: 6,
          opacity: 0.75,
          fill: false,
        }).addTo(drawing)
        shape(trace, { interactive: false, color: '#ffd8a0', weight: 3, fillOpacity: 0.19 }).addTo(
          drawing,
        )
      }
      points.forEach(([lat, lon], i) => {
        const p = [lat, lon + offset]
        if (!b.contains(p)) return
        L.marker(p, {
          interactive: false,
          keyboard: false,
          icon: L.divIcon({ className: 'lab-point', html: String(i + 1), iconSize: [22, 22] }),
        }).addTo(drawing)
      })
    }
  }
  map.on('moveend', () => {
    refresh()
    paint()
  })
  function render() {
    const area = mode === 'area',
      count = points.length
    map.getContainer().classList.toggle('lab-drawing', active())
    trigger.setAttribute('aria-expanded', String(!box.hidden))
    for (const b of box.querySelectorAll('[data-tab]'))
      b.setAttribute('aria-pressed', String(tab === b.dataset.tab))
    for (const b of box.querySelectorAll('[data-kind]'))
      b.setAttribute('aria-pressed', String(mode === b.dataset.kind))
    layers.hidden = tab !== 'layers'
    find('measure').hidden = tab !== 'measure'
    find('play').hidden = tab !== 'play'
    games.show(playing())
    launcher.setAttribute('aria-expanded', String(playing()))
    find('unit').textContent = imperial ? 'mi' : 'km'
    find('game').hidden = area || !craters().length || (!crater && !!count)
    find('next').textContent = crater ? 'Next crater' : 'Crater challenge'
    find('exit').hidden = !crater
    find('finish').hidden = !!crater
    find('edit').hidden = !count
    find('finish').disabled = count < (area ? 3 : 2)
    find('finish').textContent = done ? 'Edit' : 'Finish'
    result.replaceChildren()
    refresh()
    paint()
    if (box.hidden || tab !== 'measure') return
    if (crater) {
      const title = document.createElement('b')
      title.textContent = crater.name + ' crater'
      result.append(title)
      const hint = document.createElement('p')
      result.append(hint)
      if (count < 2) {
        hint.textContent = count
          ? 'Now tap the opposite rim.'
          : 'Tap two opposite edges through the centre dot. How wide is it?'
        return
      }
      const width = measure(points, radius).length
      hint.textContent = 'Your span · ' + quantity(width, imperial)
      const link = document.createElement('a')
      link.href = crater.source
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = 'USGS diameter · ' + quantity(crater.diameterKm, imperial)
      result.append(link)
      const diff = document.createElement('p')
      const error = 100 * (width / crater.diameterKm - 1)
      diff.textContent =
        Math.abs(error) < 1
          ? 'Within 1% of the catalogue'
          : Math.round(Math.abs(error)) +
            '% ' +
            (error > 0 ? 'longer' : 'shorter') +
            ' than the catalogue'
      result.append(diff)
      return
    }
    if (count < (area ? 3 : 2)) {
      result.textContent = !count
        ? area
          ? 'Tap at least three points around a feature. Keep edges from crossing.'
          : 'Tap the map to start a path. Add points to follow a canyon or span a crater.'
        : area
          ? 'Add ' + (3 - count) + ' more ' + (count === 2 ? 'point.' : 'points.')
          : 'Tap another point to measure.'
      return
    }
    const stat = measure(points, radius, area),
      value = area ? stat.area : stat.length
    const compare = mars ? byId.earth : id === 'earth' ? byId.moon : byId.earth
    const amount = document.createElement('strong')
    amount.textContent = '≈ ' + quantity(value, imperial, area)
    result.append(amount)
    const detail = document.createElement('p')
    detail.textContent =
      (area ? 'Perimeter ' + quantity(stat.length, imperial) : count + ' points') +
      ' · spherical estimate'
    result.append(detail)
    const comparison = document.createElement('p')
    comparison.textContent =
      'Same coordinates on ' +
      (compare.id === 'moon' ? 'the Moon' : compare.name) +
      ' · ' +
      quantity(value * (compare.radius / radius) ** (area ? 2 : 1), imperial, area)
    result.append(comparison)
    if (!area && elevation && stat.length >= (mars ? 30 : 125))
      profile(result, pathSamples(points, stat.legs), elevation, imperial, mars)
  }
  function hide() {
    if (crater) {
      points = []
      crater = null
      done = false
    }
    box.hidden = true
    render()
  }
  function clear() {
    done = false
    points = []
    render()
  }
  trigger.onclick = () => {
    if (!box.hidden && tab !== 'play') return hide()
    if (tab === 'play') tab = 'measure'
    close()
    box.hidden = false
    render()
  }
  launcher.onclick = () => {
    if (playing()) return hide()
    close()
    box.hidden = false
    tab = 'play'
    box.scrollTop = 0
    render()
  }
  find('hide').onclick = hide
  const escape = (e) => {
    if (e.key === 'Escape' && !box.hidden) hide()
  }
  document.addEventListener('keydown', escape, { signal })
  for (const b of box.querySelectorAll('[data-tab]'))
    b.onclick = () => {
      tab = b.dataset.tab
      box.scrollTop = 0
      render()
    }
  for (const b of box.querySelectorAll('[data-kind]'))
    b.onclick = () => {
      const next = b.dataset.kind
      if (crater && next === mode) return
      crater = null
      if (!measure(points, radius, next === 'area'))
        return notify('Undo the last point to avoid an ambiguous route.')
      mode = next
      done = false
      render()
    }
  find('unit').onclick = () => {
    imperial = !imperial
    render()
  }
  find('undo').onclick = () => {
    points.pop()
    done = false
    render()
  }
  find('clear').onclick = clear
  find('finish').onclick = () => {
    done = !done
    render()
  }
  return {
    refresh: render,
    hide,
    connect(viewer) {
      attach(map, viewer)
      render()
    },
    setEnabled(on) {
      if (map.labEnabled !== on) {
        map.labEnabled = on
        map.fire('labvisibility')
      }
      enabled = on
      trigger.hidden = launcher.hidden = !on
      if (!on) hide()
      else render()
    },
    pick({ lat, lng }) {
      if (playing()) return games.pick({ lat, lng })
      if (!active()) return !!(crater && tab === 'measure' && !box.hidden)
      const p = [lat, nearest(lng, points.at(-1)?.[1] ?? lng)]
      if (points.length) {
        const m = measure([...points, p], radius, mode === 'area')
        if (!m) {
          notify('Choose a point away from the exact opposite side of the world.')
          return true
        }
        if (m.legs[points.length - 1] < 1e-8) return true
      }
      points.push(p)
      if (crater && points.length === 2) done = true
      render()
      return true
    },
  }
}
