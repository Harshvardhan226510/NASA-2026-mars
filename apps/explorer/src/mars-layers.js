import { marsSun, solarAt } from '../atlas/solar-geometry.js'
import { reliefData } from '../lib/hypsometry.js'
import L from 'leaflet'
import { REGIONAL_IMAGERY } from '../atlas/regional-sources.js'
import { MOLA_HEIGHT, MOLA_WIDTH } from '../atlas/global-terrain.js'
import { nearest } from '../lib/measure.js'

const ramp = [
  [-8000, 31, 36, 109],
  [-4000, 44, 117, 185],
  [0, 71, 193, 172],
  [4000, 252, 206, 103],
  [8000, 226, 91, 49],
  [20000, 255, 244, 231],
]
function colour(height) {
  const i = ramp.findIndex(([v]) => height <= v)
  if (i <= 0) return (i === 0 ? ramp[0] : ramp.at(-1)).slice(1)
  const [lo, ...a] = ramp[i - 1],
    [hi, ...b] = ramp[i]
  return a.map((c, j) => c + ((b[j] - c) * (height - lo)) / (hi - lo))
}

let palette
function raster(data, water) {
  if (water === null) palette ??= Array.from({ length: 2801 }, (_, i) => colour(i * 10 - 8000))
  // Cap native zoom so looking closely never implies extra elevation detail.
  const layer = L.gridLayer({
    className: 'lab-height',
    maxNativeZoom: 2,
    maxZoom: 20,
    zIndex: 50,
    opacity: 0.74,
    updateWhenIdle: true,
  })
  layer.createTile = ({ x, y, z }) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const ctx = canvas.getContext('2d'),
      image = ctx.createImageData(256, 256)
    const scale = MOLA_HEIGHT / (256 * 2 ** z)
    for (let j = 0; j < 256; j++) {
      const row = Math.floor((256 * y + j + 0.5) * scale) * MOLA_WIDTH
      for (let i = 0; i < 256; i++) {
        const h = data.pixels[row + Math.floor((256 * x + i + 0.5) * scale)]
        const index = (256 * j + i) * 4
        if (water !== null) {
          if (h >= water) continue
          image.data.set([27, Math.max(59, 176 - (water - h) * 0.018), 236], index)
        } else image.data.set(palette[Math.max(0, Math.min(2800, Math.round((h + 8000) / 10)))], index)
        image.data[index + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
    return canvas
  }
  return layer
}
export function marsLayers(map, root, elevation, notify) {
  root.insertAdjacentHTML(
    'beforeend',
    `
    <label><input type="checkbox" data-light> Day &amp; night</label>
    <div data-clock hidden>
      <div class="lab-between"><b data-utc></b><span data-sun></span></div>
      <input aria-label="Time in Earth minutes from midnight UTC" type="range" min="0" max="1480" step="10" value="0" data-time>
      <p>Modelled sunlight at map centre · Mars24 · excludes local shadows</p>
    </div>
    <label><input type="checkbox" data-footprints> HiRISE image footprints</label>
    <div class="lab-terrain">
      <label><input type="checkbox" data-relief> Elevation colours</label>
      <div data-key hidden><div class="lab-ramp"></div><div class="lab-between"><span>−8 km</span><span>0</span><span>+20 km</span></div></div>
      <label><input type="checkbox" data-flood> What if Mars had oceans?</label>
      <div data-ocean hidden>
        <div class="lab-between"><b data-height></b><span data-share></span></div>
        <input aria-label="Hypothetical water level in metres" type="range" min="-8000" max="20000" step="100" value="-3500">
        <p>All terrain below this level turns blue, including isolated basins. This is a simulation.</p>
      </div>
      <p data-source hidden>MOLA · ¼° regional grid · Mars height datum</p>
    </div>`,
  )
  const simulation = document.createElement('span')
  simulation.className = 'lab-simulation'
  simulation.hidden = true
  root.closest('.map-lab').parentElement.querySelector('.lab-trigger').append(simulation)
  const get = (key) => root.querySelector('[data-' + key + ']')
  sunlight(map, get)
  const boxes = L.layerGroup().addTo(map)
  function footprints() {
    boxes.clearLayers()
    if (!get('footprints').checked) return
    for (const {
      name,
      bounds: [w, s, e, n],
    } of Object.values(REGIONAL_IMAGERY)) {
      if (!name.includes('HiRISE')) continue
      const dx = nearest(w, map.getCenter().lng) - w
      const options = { interactive: false, color: '#61f7e4', weight: 2, fillOpacity: 0.12 }
      const center = [(s + n) / 2, (w + e) / 2 + dx]
      const mark =
        map.getZoom() < 6
          ? L.circleMarker(center, { ...options, radius: 5 })
          : L.rectangle(
              [
                [s, w + dx],
                [n, e + dx],
              ],
              options,
            )
      mark.addTo(boxes)
      if (map.getZoom() >= 7)
        mark.bindTooltip(name, { permanent: true, direction: 'top', className: 'lab-name' })
    }
  }
  map.on('moveend', footprints)
  get('footprints').onchange = footprints
  const relief = get('relief'),
    flood = get('flood'),
    range = get('ocean').querySelector('input[type=range]')
  let data, loading, colourLayer, sea, frame
  function draw() {
    const level = Number(range.value)
    get('height').textContent = level.toLocaleString('en') + ' m'
    simulation.hidden = !flood.checked
    simulation.textContent = 'Simulated ocean · ' + get('height').textContent
    get('key').hidden = !relief.checked
    get('ocean').hidden = !flood.checked
    get('source').hidden = !relief.checked && !flood.checked
    if (!relief.checked) colourLayer?.remove()
    sea?.remove()
    if (get('source').hidden) return
    if (!data) {
      get('share').textContent = 'Loading…'
      loading ??= elevation()
        .then(({ heightAt }) => {
          data = reliefData(heightAt)
          draw()
        })
        .catch(() => {
          loading = null
          relief.checked = flood.checked = false
          draw()
          notify('Elevation data unavailable. Try again later.')
        })
      return
    }
    if (relief.checked) {
      colourLayer ??= raster(data, null)
      colourLayer.addTo(map)
    }
    if (flood.checked) {
      get('share').textContent = data.below(level).toFixed(1) + '% underwater'
      sea = raster(data, level).addTo(map)
    }
  }
  relief.onchange = flood.onchange = draw
  range.oninput = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(draw)
  }
}

// A low-resolution screen overlay keeps the moving terminator independent
// of the imagery tile cache and the zoom level.
function sunlight(map, get) {
  const pane = map.createPane('sunlight')
  pane.style.zIndex = '350'
  pane.style.pointerEvents = 'none'
  const canvas = document.createElement('canvas')
  pane.append(canvas)
  const toggle = get('light'),
    range = get('time')
  const day = 86400000,
    today = Math.floor(Date.now() / day) * day
  const start =
    today >= Date.UTC(2000, 0, 1) && today < Date.UTC(2030, 11, 30) ? today : Date.UTC(2026, 0, 1)
  let frame
  function draw() {
    const time = new Date(start + Number(range.value) * 60000)
    const sun = marsSun(time)
    const center = map.getCenter()
    const altitude = solarAt(sun, center.lng, center.lat).elevation
    get('utc').textContent = time.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
    get('sun').textContent = 'Sun ' + Math.round(altitude) + '°'
    const { x: w, y: h } = map.getSize()
    const a = map.containerPointToLatLng([0, 0]),
      b = map.containerPointToLatLng([w, h])
    const nx = Math.ceil(w / 6),
      ny = Math.ceil(h / 6)
    if (!nx || !ny) return
    canvas.width = nx
    canvas.height = ny
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
    L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0, 0]))
    const ctx = canvas.getContext('2d'),
      image = ctx.createImageData(nx, ny)
    for (let j = 0; j < ny; j++) {
      const lat = a.lat + ((b.lat - a.lat) * (j + 0.5)) / ny
      if (Math.abs(lat) > 90) continue
      for (let i = 0; i < nx; i++) {
        const lon = a.lng + ((b.lng - a.lng) * (i + 0.5)) / nx
        const angle = solarAt(sun, lon, lat).elevation
        const index = (j * nx + i) * 4
        image.data[index] = 5
        image.data[index + 1] = 10
        image.data[index + 2] = 34
        image.data[index + 3] = Math.min(195, Math.max(0, 100 - angle * 13))
      }
    }
    ctx.putImageData(image, 0, 0)
  }
  function schedule() {
    cancelAnimationFrame(frame)
    if (toggle.checked) frame = requestAnimationFrame(draw)
  }
  toggle.onchange = () => {
    canvas.hidden = get('clock').hidden = !toggle.checked
    range.setAttribute('aria-valuetext', new Date(start + Number(range.value) * 60000).toISOString())
    schedule()
  }
  range.oninput = toggle.onchange
  map.on('move resize', schedule)
}
