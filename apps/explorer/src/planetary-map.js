import { world3D } from './world-3d.js'
import { terrainLayers } from './mars-layers.js'
import { lunarElevation } from '../lib/science.js'
import { mapTools } from './map-tools.js'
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
  const dimension = button('3D', () => {}, tools)
  button('+', () => globe.zoom(1), tools).ariaLabel = 'Zoom in'
  button('−', () => globe.zoom(-1), tools).ariaLabel = 'Zoom out'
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
          // Keep the overview below detail tiles even when it loads last.
          { pane: 'tilePane', interactive: false, zIndex: 1 },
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
    }
    lab?.setEnabled(id !== 'venusclouds')
    globe.imagery(id, day.value)
    update()
  }
  const lab = b.cloud
    ? null
    : mapTools({
        map,
        host,
        bar: tools,
        radius: b.radius,
        elevation: b.id === 'moon' ? lunarElevation : null,
        extra: b.id === 'moon' ? (root) => terrainLayers(map, root, lunarElevation, notify, true) : null,
        id: b.id,
        sites: () => sites,
        choose,
        close: ui.close,
        notify,
        signal,
      })
  const globe = world3D({
    map,
    host,
    b,
    lab,
    container,
    signal,
    notify,
    button: dimension,
    select,
    readout,
    update,
  })
  if (variants[b.id]) {
    const select = node('select', '', tools)
    select.ariaLabel = 'Imagery'
    for (const [id, name] of variants[b.id]) select.add(new Option(name, id))
    tools.append(day)
    select.value = mode
    select.onchange = () => setLayer(select.value)
  }
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map)
  function choose(item) {
    const [x, y] = item.center,
      p = [y, x + 360 * Math.round((map.getCenter().lng - x) / 360)]
    lab?.hide()
    pin.setLatLng(p).addTo(map)
    inspect({ ...item, body: b.id, zoom: map.getZoom() })
  }
  function select(e) {
    if (Math.abs(e.latlng.lat) > 90) return
    if (b.cloud || mode === 'venusclouds')
      return notify('Atmospheric patterns change over time. These positions are illustrative.')
    if (lab?.pick(e.latlng)) return
    choose({
      name: b.name + ' point',
      center: [wrap(e.latlng.lng), e.latlng.lat],
      type: 'Selected location',
    })
  }
  map.on('click', select)
  map.on('moveend zoomend', update)
  setLayer(mode)
  if (initial && !b.cloud && mode !== 'venusclouds') choose(initial)
}
