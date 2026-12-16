import L from 'leaflet'
import { products } from '../lib/products.js'
const wrap = (x) => ((((x + 180) % 360) + 360) % 360) - 180
export const position = ([x, y]) =>
  Math.abs(y).toFixed(2) +
  '°' +
  (y < 0 ? 'S' : 'N') +
  ' · ' +
  Math.abs(wrap(x)).toFixed(2) +
  '°' +
  (wrap(x) < 0 ? 'W' : 'E')
export const variants = {
  earth: [
    ['earth', 'Daylight'],
    ['earthnight', 'City lights'],
    ['earthmodis', 'Satellite by date'],
  ],
  venus: [
    ['venus', 'Radar'],
    ['venusclouds', 'Clouds'],
  ],
  ceres: [
    ['ceres', 'Dawn'],
    ['ceresrelief', 'Relief'],
  ],
  mercury: [
    ['mercury', 'MDIS'],
    ['mercurycolor', 'Enhanced colour'],
  ],
}
export function planetaryMap(host, b, sites, initial, layer, ui) {
  const { node, button, back, inspect, notify, signal } = ui
  const container = node('div', '', host)
  container.className = 'world-map'
  const crs = L.extend({}, L.CRS.EPSG4326, {
    distance: (a, c) => (L.CRS.Earth.distance(a, c) * b.radius) / 6371,
  })
  const map = L.map(container, {
    crs,
    minZoom: 1,
    maxZoom: b.id === 'earth' ? 8 : Math.max(5, (products[b.id]?.max ?? 4) + 1),
    maxBounds: [
      [-90, -540],
      [90, 540],
    ],
    zoomControl: false,
    attributionControl: false,
  })
  const coords = initial?.center ?? (b.kind === 'Uranus' ? [0, -40] : [0, 0])
  map.setView(
    [coords[1], coords[0]],
    initial?.zoom ?? Math.max(1, Math.ceil(Math.log2(innerWidth / 512))),
  )
  signal.addEventListener('abort', () => map.remove(), { once: true })
  const tools = node('div', '', host)
  tools.className = 'astro-tools'
  button('← ' + b.name, back, tools)
  button('+', () => map.zoomIn(), tools).ariaLabel = 'Zoom in'
  button('−', () => map.zoomOut(), tools).ariaLabel = 'Zoom out'
  const day = node('input', '', tools)
  day.type = 'date'
  day.hidden = true
  day.ariaLabel = 'Earth image date UTC'
  day.min = '2003-01-01'
  day.max = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
  day.value = '2025-06-15'
  day.onchange = () => {
    if (day.value && day.checkValidity()) setLayer('earthmodis')
  }
  const labelLayer = L.layerGroup().addTo(map)
  const readout = node('div', '', host)
  readout.className = 'world-coords'
  if (b.kind === 'Uranus' || b.id === 'triton')
    notify('Voyager coverage · black regions have no image data')
  const pin = L.circleMarker([0, 0], {
    radius: 7,
    color: '#fff',
    weight: 2,
    fillColor: b.color,
    fillOpacity: 1,
    interactive: false,
  })
  let basemap,
    detail,
    mode = layer,
    measuring = false,
    line,
    origin,
    labels = true,
    loaded = false,
    failed = false
  function update() {
    const center = map.getCenter(),
      p = [wrap(center.lng), center.lat]
    readout.textContent =
      (b.cloud || mode === 'venusclouds' ? 'Illustrative view' : position(p)) +
      ' · ' +
      (loaded
        ? b.id === 'earth'
          ? 'NASA GIBS'
          : 'NASA Trek'
        : failed
          ? 'Global overview · detail unavailable'
          : 'Global overview')
    labelLayer.clearLayers()
    if (!labels || measuring || b.cloud || mode === 'venusclouds') return
    const bounds = map.getBounds().pad(0.05),
      shown = []
    for (const item of sites) {
      const [x, y] = item.center,
        p = [y, x + 360 * Math.round((center.lng - x) / 360)]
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
        bubblingMouseEvents: false,
      }).addTo(labelLayer)
      const text = document.createElement('span')
      text.textContent = item.name
      marker
        .bindTooltip(text, {
          permanent: true,
          direction: 'right',
          interactive: true,
          className: 'astro-label',
        })
        .on('click', () => choose(item))
      if (shown.length === 24) break
    }
  }
  function setLayer(id) {
    mode = id
    loaded = false
    failed = false
    day.hidden = id !== 'earthmodis'
    basemap?.remove()
    detail?.remove()
    basemap = L.layerGroup(
      [-360, 0, 360].map((dx) =>
        L.imageOverlay(
          '/system/' + (id === 'earthmodis' ? 'earth' : id) + '.webp',
          [
            [-90, dx - 180],
            [90, dx + 180],
          ],
          { interactive: false, zIndex: 1 },
        ),
      ),
    ).addTo(map)
    if (id === 'earthmodis' || id === 'earth') {
      const layer =
        id === 'earthmodis'
          ? 'MODIS_Terra_CorrectedReflectance_TrueColor'
          : 'BlueMarble_ShadedRelief_Bathymetry'
      detail = L.tileLayer.wms('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi', {
        layers: layer,
        format: 'image/jpeg',
        version: '1.1.1',
        crs: L.CRS.EPSG4326,
        minZoom: id === 'earth' ? 4 : 1,
        maxNativeZoom: id === 'earth' ? 6 : 8,
        maxZoom: 8,
        zIndex: 3,
        updateWhenIdle: true,
        ...(id === 'earthmodis' ? { time: day.value } : {}),
      })
      detail.on('tileload', () => {
        if (mode === id && !loaded) {
          loaded = true
          update()
        }
      })
      detail.on('tileerror', () => {
        if (mode === id && !failed) {
          failed = true
          update()
        }
      })
      detail.addTo(map)
      if (id === 'earthmodis')
        notify('MODIS Terra · black gaps indicate missing coverage or polar night')
    }
    if (products[id]) {
      detail = L.tileLayer('/api/world?id=' + id + '&z={z}&x={x}&y={y}', {
        minZoom: 2,
        maxNativeZoom: products[id].max,
        maxZoom: map.getMaxZoom(),
        keepBuffer: 1,
        zIndex: 3,
        updateWhenIdle: true,
      })
      detail.on('tileload', () => {
        if (mode === id && !loaded) {
          loaded = true
          update()
        }
      })
      detail.on('tileerror', () => {
        if (mode === id && !failed) {
          failed = true
          update()
        }
      })
      detail.addTo(map)
    }
    if (id === 'venusclouds') {
      pin.remove()
      clearLine()
    }
    update()
  }
  if (variants[b.id]) {
    const select = node('select', '', tools)
    select.ariaLabel = 'Imagery'
    for (const [id, name] of variants[b.id]) select.add(new Option(name, id))
    tools.append(day)
    select.value = mode
    select.onchange = () => setLayer(select.value)
  }
  function clearLine() {
    origin = null
    line?.remove()
    measuring = false
    if (ruler) ruler.textContent = 'Measure'
    update()
  }
  let ruler
  if (!b.cloud) {
    const toggle = button(
      'Labels on',
      () => {
        labels = !labels
        toggle.textContent = 'Labels ' + (labels ? 'on' : 'off')
        update()
      },
      tools,
    )
    ruler = button(
      'Measure',
      () => {
        if (measuring) {
          clearLine()
          return
        }
        if (mode === 'venusclouds') return notify('Switch to radar to measure the terrain.')
        clearLine()
        measuring = true
        update()
        ruler.textContent = 'Cancel'
        notify('Select two points to measure distance')
      },
      tools,
    )
  }
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map)
  function choose(item) {
    const [x, y] = item.center,
      p = [y, x + 360 * Math.round((map.getCenter().lng - x) / 360)]
    if (measuring) {
      if (!origin) {
        origin = p
        pin.setLatLng(p).addTo(map)
        notify('Choose the second point')
        return
      }
      p[1] += 360 * Math.round((origin[1] - p[1]) / 360)
      const distance = map.distance(origin, p) / 1000
      if (distance < 0.0001) return
      line = L.polyline([origin, p], { color: '#ffb28a', dashArray: '6 5', interactive: false }).addTo(
        map,
      )
      line
        .bindTooltip(
          '≈ ' +
            distance.toLocaleString(undefined, { maximumFractionDigits: 2 }) +
            ' km · spherical distance',
          { permanent: true, direction: 'top' },
        )
        .openTooltip()
      measuring = false
      ruler.textContent = 'Measure'
      update()
      notify('Distance · ' + distance.toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' km')
      return
    }
    line?.remove()
    pin.setLatLng(p).addTo(map)
    inspect({ ...item, body: b.id, zoom: map.getZoom() })
  }
  map.on('click', (e) => {
    if (Math.abs(e.latlng.lat) > 90) return
    if (b.cloud || mode === 'venusclouds')
      return notify('Atmospheric patterns change over time. These positions are illustrative.')
    choose({
      name: b.name + ' point',
      center: [wrap(e.latlng.lng), e.latlng.lat],
      type: 'Selected location',
    })
  })
  map.on('moveend zoomend', update)
  setLayer(mode)
  if (initial && !b.cloud && mode !== 'venusclouds') choose(initial)
}
