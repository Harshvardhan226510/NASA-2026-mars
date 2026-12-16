import { analysisLayer, raster, centre } from './projection.js'
import { reliefData } from '../lib/hypsometry.js'
import L from 'leaflet'
import { REGIONAL_IMAGERY } from '../atlas/regional-sources.js'
import { MOLA_HEIGHT } from '../atlas/global-terrain.js'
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
export function terrainLayers(map, root, elevation, notify, moon = false) {
  const rows = moon ? 90 : MOLA_HEIGHT
  root.insertAdjacentHTML(
    'beforeend',
    `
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

  const note = get('source')
  if (moon) {
    get('footprints').parentElement.remove()
    get('flood').parentElement.lastChild.textContent = ' What if the Moon had oceans?'
    get('ocean').querySelector('input').max = 9000
    note.innerHTML =
      '<a href="https://zenodo.org/records/11533784" target="_blank" rel="noopener noreferrer">LOLA / Wieczorek 2024</a> · 2° grid · relative to 1,737.4 km · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>'
  }
  const readout = document.createElement('span')
  readout.style.display = 'block'
  note.append(readout)
  let sample
  function report() {
    if (!sample || note.hidden) return
    const c = centre(map)
    readout.textContent = 'Regional height ≈ ' + (sample(c.lng, c.lat) / 1000).toFixed(1) + ' km'
  }
  map.on('moveend viewpoint', report)
  if (!moon) {
    const boxes = L.layerGroup().addTo(map)
    function footprints() {
      boxes.clearLayers()
      if (!get('footprints').checked || map.viewer) return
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
    map.on('moveend projection', footprints)
    get('footprints').onchange = footprints
  }
  const relief = get('relief'),
    flood = get('flood'),
    range = get('ocean').querySelector('input[type=range]')
  const tint = analysisLayer(map, 50),
    waterOverlay = analysisLayer(map, 60)
  let data, loading, colourLayer, frame
  function draw() {
    const level = Number(range.value)
    get('height').textContent = level.toLocaleString('en') + ' m'
    simulation.hidden = !flood.checked
    simulation.textContent = 'Simulated ocean · ' + get('height').textContent
    get('key').hidden = !relief.checked
    get('ocean').hidden = !flood.checked
    get('source').hidden = !relief.checked && !flood.checked
    if (!relief.checked) {
      tint(null)
      tinted = false
    }
    if (!flood.checked) waterOverlay(null)
    if (get('source').hidden) return
    if (!data) {
      get('share').textContent = 'Loading…'
      loading ??= elevation()
        .then(({ heightAt }) => {
          if (!root.isConnected) return
          sample = heightAt
          data = reliefData(heightAt, rows)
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
    report()
    if (relief.checked) {
      palette ??= Array.from({ length: 2801 }, (_, i) => [...colour(i * 10 - 8000), 185])
      colourLayer ??= raster(
        rows,
        (_, __, i) => palette[Math.max(0, Math.min(2800, Math.round((data.pixels[i] + 8000) / 10)))],
      )
      if (!tinted) tint(colourLayer)
    }
    tinted = relief.checked
    if (flood.checked) {
      get('share').textContent = data.below(level).toFixed(1) + '% underwater'
      waterOverlay(
        raster(rows, (_, __, i) => {
          const h = data.pixels[i]
          if (h < level) return [27, Math.max(59, 176 - (level - h) * 0.018), 236, 190]
        }),
      )
    }
  }
  let tinted = false
  relief.onchange = flood.onchange = draw
  range.oninput = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(draw)
  }
}
