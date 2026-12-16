import { wrap, solarModel, lightHours, loadField, formatWind, observationAge } from '../lib/science.js'
import { centre, analysisLayer, raster, vectorCanvas, caption } from './projection.js'
const sources = {
  earth: [
    'NOAA WMM2025 · epoch 2025, 6,371.2 km radius',
    'https://www.ncei.noaa.gov/products/world-magnetic-model',
    55000,
  ],
  moon: ['Tsunakawa et al. / Wieczorek · 30 km altitude', 'https://zenodo.org/records/3873648', 6],
  mars: ['Langlais et al. 2019 · 150 km altitude', 'https://zenodo.org/records/3876714', 350],
}
function link(text, url) {
  return '<a target="_blank" rel="noopener noreferrer" href="' + url + '">' + text + '</a>'
}
function option(root, key, title, html) {
  root.insertAdjacentHTML(
    'beforeend',
    '<label><input type="checkbox" data-' +
      key +
      '> ' +
      title +
      '</label><div class="science-note" hidden>' +
      html +
      '</div>',
  )
  const panel = root.lastElementChild,
    toggle = panel.previousElementSibling.firstElementChild
  toggle.addEventListener('change', () => (panel.hidden = !toggle.checked))
  return [toggle, panel]
}
export function science(map, host, root, id, signal) {
  const get = (k) => root.querySelector('[data-' + k + ']')
  if (lightHours[id]) {
    const mars = id === 'mars'
    const [light, panel] = option(
      root,
      'light',
      'Day & night',
      '<div class="lab-between"><b data-utc></b><span data-sun></span></div><input aria-label="Advance through one solar day" type="range" min="0" max="240" value="0" data-time><p>Modelled at map centre · ' +
        (mars ? 'Mars24' : 'Astronomy Engine') +
        ' · no terrain shadows</p>',
    )
    panel.dataset.clock = ''
    const range = get('time'),
      start = new Date()
    start.setUTCHours(0, 0, 0, 0)
    if (mars && (start.getUTCFullYear() < 2000 || start.getUTCFullYear() > 2029))
      start.setTime(Date.UTC(2026, 0, 1))
    const show = analysisLayer(map, 85)
    let sun, timer
    function report() {
      if (!light.checked || !sun) return
      const c = centre(map)
      get('sun').textContent = 'Sun ' + Math.round(sun(c.lng, c.lat)) + '°'
    }
    function draw() {
      clearTimeout(timer)
      if (!light.checked) return show(null)
      const date = new Date(+start + (Number(range.value) / 240) * lightHours[id] * 3600000)
      sun = solarModel(id, date)
      get('utc').textContent = date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
      range.setAttribute('aria-valuetext', get('utc').textContent)
      report()
      timer = setTimeout(
        () => show(raster(180, (x, y) => [5, 10, 34, Math.min(195, Math.max(0, 100 - sun(x, y) * 13))])),
        50,
      )
    }
    map.on('moveend viewpoint', report)
    light.onchange = range.oninput = draw
    signal?.addEventListener('abort', () => clearTimeout(timer))
  }
  if (sources[id]) {
    const [name, url, limit] = sources[id]
    const [toggle, panel] = option(
      root,
      'field',
      'Magnetic field',
      '<b data-fieldvalue></b><div class="field-scale"></div><div class="lab-between"><span>Inward</span>0<span>Outward</span></div><p>Radial component at centre · 2° model · ±' +
        limit.toLocaleString('en') +
        ' nT colour range</p>' +
        link(name, url) +
        (id === 'earth'
          ? ''
          : ' · ' + link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')),
    )
    const show = analysisLayer(map, 70)
    let field, canvas
    function report() {
      if (!field || !toggle.checked) return
      const c = centre(map)
      get('fieldvalue').textContent =
        'Model · ' + field(c.lng, c.lat).toFixed(id === 'moon' ? 2 : id === 'mars' ? 1 : 0) + ' nT'
    }
    map.on('moveend viewpoint', report)
    toggle.onchange = async () => {
      if (!toggle.checked) return show(null)
      get('fieldvalue').textContent = 'Reading model…'
      try {
        field = await loadField(id)
        if (!toggle.checked || !panel.isConnected) return
        canvas ??= raster(90, (x, y) => {
          const b = field(x, y),
            a = Math.min(1, Math.sqrt(Math.abs(b) / limit))
          return b < 0 ? [42, 141, 255, 210 * a] : [255, 82, 56, 210 * a]
        })
        show(canvas)
        report()
      } catch {
        get('fieldvalue').textContent = 'Model unavailable'
      }
    }
  }
  if (id === 'earth' || id === 'mars') windLayer(map, host, root, id, signal)
  const [space, panel] = option(
    root,
    'space',
    'Space weather · Earth L1',
    '<div data-l1></div>' +
      link('NOAA SWPC · upstream of Earth', 'https://www.swpc.noaa.gov/products/real-time-solar-wind'),
  )
  const l1 = get('l1')
  let interval, request
  async function load() {
    request?.abort()
    const controller = (request = new AbortController())
    l1.textContent = 'Checking NOAA…'
    try {
      const r = await fetch('/api/space', { signal: controller.signal })
      if (!r.ok) throw Error()
      const { wind, field } = await r.json()
      if (controller.signal.aborted) return
      l1.replaceChildren()
      for (const [value, stamp] of [
        [wind ? 'Solar wind · ' + wind.speed + ' km/s' : 'Solar wind unavailable', wind?.time],
        [
          field
            ? 'Field · ' + field.strength + ' nT · Bz ' + field.bz + ' nT (GSM)'
            : 'Field unavailable',
          field?.time,
        ],
      ]) {
        const p = document.createElement('p')
        p.textContent = value
        l1.append(p)
        if (stamp) {
          const t = document.createElement('span')
          t.textContent = new Date(stamp).toISOString().slice(11, 16) + ' UTC · ' + observationAge(stamp)
          l1.append(t)
        }
      }
    } catch {
      if (!controller.signal.aborted)
        l1.textContent = 'NOAA observations unavailable. Retrying in 1 min.'
    }
  }
  function stop() {
    clearInterval(interval)
    request?.abort()
  }
  function sync() {
    stop()
    if (space.checked && map.labEnabled && panel.isConnected) {
      load()
      interval = setInterval(load, 60000)
    }
  }
  space.onchange = sync
  map.on('labvisibility', sync)
  signal?.addEventListener('abort', stop)
}

function windLayer(map, host, root, id, signal) {
  const mars = id === 'mars'
  const [toggle, panel] = option(
    root,
    'wind',
    mars ? 'Wind · climate model' : 'Wind · current model',
    '<b data-windvalue></b><p data-weather></p><p>10 m above surface · arrows point downwind · orange above 10 m/s</p>' +
      (mars
        ? link('Mars Climate Database 6.2', 'https://www-mars.lmd.jussieu.fr/mcd_python/') +
          ' · Ls 90° · noon at 0°E · 64 × 48 grid · LMD/OU/IAA/ESA/CNES. Illustrative climatology, no warranty.'
        : link('Open-Meteo · CC BY 4.0', 'https://open-meteo.com/') + ' · sampled model grid'),
  )
  const title = panel.querySelector('b'),
    detail = panel.querySelector('p')
  let model,
    observations = [],
    timer,
    interval,
    request
  const redraw = vectorCanvas(
    map,
    host,
    (ctx, view) => {
      if (!toggle.checked) return
      function arrow(x, y, wind) {
        if (!wind || wind.speed < 0.1) return
        const a = ((wind.direction + 180) * Math.PI) / 180
        const { w, h } = view
        const pos = view.xy(x, y, true)
        if (!pos || pos.x < 0 || pos.y < 0 || pos.x > w || pos.y > h) return
        const offset = view.xy(
          x + (0.02 * Math.sin(a)) / Math.max(0.02, Math.cos((y * Math.PI) / 180)),
          y + 0.02 * Math.cos(a),
          true,
        )
        if (!offset) return
        ctx.save()
        ctx.translate(pos.x, pos.y)
        ctx.rotate(
          map.viewer
            ? Math.atan2(offset.y - pos.y, offset.x - pos.x)
            : Math.atan2(-Math.cos(a), Math.sin(a) / Math.max(0.02, Math.cos((y * Math.PI) / 180))),
        )
        const size = 7 + Math.min(18, wind.speed)
        ctx.beginPath()
        ctx.moveTo(-size, 0)
        ctx.lineTo(size, 0)
        ctx.lineTo(size - 7, -5)
        ctx.moveTo(size, 0)
        ctx.lineTo(size - 7, 5)
        ctx.lineJoin = 'round'
        ctx.lineWidth = 5
        ctx.strokeStyle = '#08111dbd'
        ctx.stroke()
        ctx.lineWidth = 2.3
        ctx.strokeStyle = wind.speed > 10 ? '#ffcb76' : '#82ffeb'
        ctx.stroke()
        ctx.restore()
        if (!mars) caption(ctx, pos.x, pos.y + 24, wind.speed.toFixed(1) + ' m/s')
      }
      if (mars && model) {
        for (let i = 55; i < view.w; i += 98)
          for (let j = 105; j < view.h; j += 88) {
            const p = view.location(i, j)
            if (p && Math.abs(p.lat) < 88) arrow(p.lng, p.lat, model(p.lng, p.lat))
          }
      }
      for (const w of observations) arrow(w.lon, w.lat, w)
    },
    signal,
  )
  function report() {
    if (!toggle.checked) return
    const c = centre(map)
    if (mars && model) {
      title.textContent = formatWind(model(c.lng, c.lat))
      detail.textContent = 'Regional estimate at centre · fixed season'
    }
  }
  async function load() {
    request?.abort()
    const controller = (request = new AbortController())
    title.textContent = 'Loading wind…'
    observations = []
    redraw()
    try {
      if (mars) {
        model = await loadField('wind')
        report()
      } else {
        const c = centre(map)
        const step = Math.max(
          0.05,
          Math.min(
            25,
            map.viewer
              ? (13 * map.viewer.camera.positionCartographic.height) /
                  map.viewer.scene.globe.ellipsoid.maximumRadius
              : 90 / 2 ** map.getZoom(),
          ),
        )
        const lat = [],
          lon = []
        for (const dy of [0, -1, 1])
          for (const dx of [0, -1, 1]) {
            lat.push(Math.max(-89.9, Math.min(89.9, c.lat + dy * step)).toFixed(2))
            lon.push(wrap(c.lng + dx * step).toFixed(2))
          }
        const q = new URLSearchParams({
          latitude: lat.join(','),
          longitude: lon.join(','),
          current: 'wind_speed_10m,wind_direction_10m,temperature_2m,surface_pressure',
          wind_speed_unit: 'ms',
          timezone: 'GMT',
        })
        const r = await fetch('https://api.open-meteo.com/v1/forecast?' + q, {
          signal: controller.signal,
        })
        if (!r.ok) throw Error()
        const rows = await r.json()
        if (controller.signal.aborted) return
        observations = rows
          .map(({ current: v, latitude, longitude }) => ({
            lon: longitude,
            lat: latitude,
            speed: v?.wind_speed_10m,
            direction: v?.wind_direction_10m,
          }))
          .filter((o) => [o.lon, o.lat, o.speed, o.direction].every(Number.isFinite))
        const v = rows[0]?.current
        if (!Number.isFinite(v?.wind_speed_10m) || !Number.isFinite(v.wind_direction_10m)) throw Error()
        title.textContent = formatWind(observations[0])
        detail.textContent = [
          Number.isFinite(v.temperature_2m) ? v.temperature_2m + ' °C' : '',
          Number.isFinite(v.surface_pressure) ? v.surface_pressure + ' hPa' : '',
          v.time.replace('T', ' ') + ' UTC',
          observationAge(v.time + 'Z'),
        ]
          .filter(Boolean)
          .join(' · ')
      }
      redraw()
    } catch {
      if (controller.signal.aborted) return
      title.textContent = 'Wind unavailable'
      detail.textContent = 'Try again later.'
    }
  }
  function stop() {
    clearTimeout(timer)
    clearInterval(interval)
    request?.abort()
  }
  function sync() {
    stop()
    observations = []
    redraw()
    if (!toggle.checked || !map.labEnabled) return
    load()
    if (!mars) interval = setInterval(load, 900000)
  }
  toggle.onchange = sync
  map.on('moveend viewpoint', () => {
    if (!map.labEnabled || !toggle.checked) return
    if (mars) return report()
    clearTimeout(timer)
    request?.abort()
    title.textContent = 'Updating view…'
    detail.textContent = ''
    timer = setTimeout(load, 900)
  })
  map.on('labvisibility', sync)
  signal?.addEventListener('abort', stop)
}
