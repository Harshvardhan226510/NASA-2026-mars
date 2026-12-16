import { mapTools } from './map-tools.js'
import { marsLayers } from './mars-layers.js'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { PlanetImageLayer } from '../atlas/context-imagery.js'
import { planetImageryProvider } from '../atlas/context-display.js'
import { MarsTerrain, BASE_URL, CTX_URL, overviewElevation } from '../atlas/planet.js'
import { REGIONAL_IMAGERY, regionalTileUrl } from '../atlas/regional-sources.js'
import { startGraphics, watchGraphics } from '../atlas/graphics-startup.js'
import { stableGlobeDetail } from '../atlas/globe-loading.js'
import { GroundSky } from '../atlas/ground-sky.js'
import { marsSun, solarAt } from '../atlas/solar-geometry.js'

const el = (id) => document.getElementById(id)
const layers = [
  {
    url: '/color-overview-{x}.jpg',
    size: 2048,
    max: 0,
    source: 'Viking overview',
    nativeMeters: 5210,
    colourReference: '/color-overview-{x}.jpg',
  },
  { url: BASE_URL, size: 256, max: 7, source: 'Viking', nativeMeters: 232, colourReference: BASE_URL },
  {
    url: CTX_URL,
    size: 512,
    max: 12,
    source: 'CTX',
    nativeMeters: 5,
    colourReference: BASE_URL,
    maskEdges: true,
    polarOverview: true,
    opticalGaps: { base: BASE_URL, primary: CTX_URL },
  },
  ...Object.entries(REGIONAL_IMAGERY).map(([id, s]) => ({
    url: regionalTileUrl(id),
    source: s.name,
    size: 256,
    min: s.min,
    max: s.max,
    nativeMeters: s.metres,
    bounds: s.bounds,
    colourReference: BASE_URL,
    reuseDetail: false,
  })),
]
const R = 3396190,
  wrap = (x) => ((((x + 180) % 360) + 360) % 360) - 180
const latlng = ([x, y]) => [y, x]
export function coords([x, y]) {
  return (
    Math.abs(y).toFixed(3) +
    '°' +
    (y < 0 ? 'S' : 'N') +
    '  ' +
    Math.abs(x).toFixed(3) +
    '°' +
    (x < 0 ? 'W' : 'E')
  )
}
export function surface(pick, notice, { close, sites, choose }) {
  let lab
  let map,
    marker,
    trace,
    viewer,
    skyTime,
    skyMode = 0,
    engine,
    opening = false,
    version = 0,
    active = false,
    focus,
    flatLayers = []
  const flat = el('flat'),
    terrain = el('terrain')
  function quality() {
    const c = map.getCenter(),
      x = wrap(c.lng),
      y = c.lat
    const q = flatLayers
      .map((l) => l.qualityAt(x, y))
      .filter(Boolean)
      .sort((a, b) => a.metres - b.metres)[0]
    if (!viewer)
      el('position').textContent =
        coords([x, y]) +
        (q
          ? ' · ' +
            q.source +
            ' ~' +
            q.metres.toLocaleString('en', { maximumFractionDigits: 2 }) +
            ' m/px'
          : '')
  }
  const style = document.createElement('select')
  style.id = 'mars-style'
  style.setAttribute('aria-label', 'Mars imagery')
  for (const [key, label] of [
    ['auto', 'Detailed colour'],
    ['grey', 'Grayscale'],
    ['viking', 'Viking only'],
  ])
    style.add(new Option(label, key))
  el('mapui').append(style)
  function setStyle() {
    for (const [i, layer] of flatLayers.entries()) {
      const show = style.value !== 'viking' || i < 2
      layer.setOpacity(show ? 1 : 0)
      if (viewer && i < viewer.imageryLayers.length) viewer.imageryLayers.get(i).show = show
    }
    terrain.style.filter = style.value === 'grey' ? 'grayscale(1)' : ''
    flat.classList.toggle('monochrome', style.value === 'grey')
    viewer?.scene.requestRender()
  }
  style.onchange = setStyle
  function init() {
    const crs = L.extend({}, L.CRS.EPSG4326, {
      distance: (a, b) => (L.CRS.Earth.distance(a, b) * R) / 6371000,
    })
    map = L.map(flat, {
      crs,
      minZoom: 1,
      maxZoom: 20,
      maxBounds: [
        [-90, -360],
        [90, 360],
      ],
      zoomControl: false,
      attributionControl: false,
    })
    map.on('click', (e) => {
      if (Math.abs(e.latlng.lat) <= 90 && !lab.pick(e.latlng)) pick([wrap(e.latlng.lng), e.latlng.lat])
    })
    map.on('moveend zoomend', quality)
    for (const { url, size, min = 0, max, bounds, ...opts } of layers) {
      const area = bounds && [
        [bounds[1], bounds[0]],
        [bounds[3], bounds[2]],
      ]
      const layer = new PlanetImageLayer({
        ...opts,
        url,
        tilePixels: size,
        minZoom: min,
        maxNativeZoom: max,
        minimumSourceLevel: min,
        maxZoom: 20,
        immediateFallback: true,
        keepBuffer: 1,
        bounds: area,
        noWrap: !!bounds,
      })
      flatLayers.push(layer)
      layer.on('tileload', quality).addTo(map)
    }
    const host = el('mapui')
    lab = mapTools({
      map,
      host,
      bar: host,
      radius: R / 1000,
      id: 'mars',
      sites,
      choose,
      close,
      notify: notice,
      elevation: overviewElevation,
      extra: (root) => marsLayers(map, root, overviewElevation, notice),
    })
    L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map)
    marker = L.circleMarker([0, 0], {
      color: '#fff',
      weight: 2,
      fillColor: '#f86532',
      fillOpacity: 1,
      radius: 7,
      interactive: false,
    })
    trace = L.polyline([], { color: '#89ffeb', weight: 3, interactive: false }).addTo(map)
  }
  function stop3D() {
    version++
    if (viewer) {
      viewer.terrainProvider.dispose?.()
      viewer.destroy()
      viewer = null
    }
    terrain.hidden = true
    flat.hidden = !active
    el('dimension').textContent = '3D'
    el('sky').hidden = true
    el('ground-help').replaceChildren()
    lab?.setEnabled(active)
    if (map && active) {
      map.invalidateSize()
      quality()
    }
  }
  function show(p, zoom = 5, mark = true) {
    lab?.hide()
    active = true
    focus = p
    stop3D()
    if (!map) init()
    trace.setLatLngs([])
    map.setView(latlng(p), zoom, { animate: false })
    if (mark) marker.setLatLng(latlng(p)).addTo(map)
    else marker.remove()
    quality()
  }
  function loadCesium() {
    if (window.Cesium) return Promise.resolve(window.Cesium)
    return new Promise((resolve, reject) => {
      const css = document.createElement('link')
      css.rel = 'stylesheet'
      css.href = '/cesium/Widgets/widgets.css'
      document.head.append(css)
      const s = document.createElement('script')
      s.src = '/cesium/Cesium.js'
      s.onload = () => resolve(window.Cesium)
      s.onerror = () => reject(Error('Cesium unavailable'))
      document.head.append(s)
    })
  }
  function sky() {
    const C = window.Cesium
    const target = viewer.camera.positionCartographic
    const x = C.Math.toDegrees(target.longitude),
      y = C.Math.toDegrees(target.latitude)
    const height = viewer.scene.globe.getHeight(C.Cartographic.fromDegrees(x, y)) ?? 0
    let best = Infinity,
      local
    for (let i = 0; i < 148; i++) {
      const t = new Date(Date.UTC(2026, 0, 1) + i * 600000).toISOString()
      const sun = solarAt(marsSun(t), x, y),
        diff = Math.abs(sun.elevation - [13, 1, -35][skyMode])
      if (diff < best) {
        best = diff
        skyTime = t
        local = sun
      }
    }
    const night = local.elevation < -8
    viewer.scene.globe.showGroundAtmosphere = false
    for (let i = 0; i < viewer.imageryLayers.length; i++)
      viewer.imageryLayers.get(i).brightness = night ? 0.32 : skyMode === 1 ? 0.72 : 1
    viewer.camera.setView({
      destination: C.Cartesian3.fromDegrees(x, y, Math.max(12000, height + 5500)),
      orientation: {
        heading: C.Math.toRadians(local.azimuth),
        pitch: skyMode === 0 ? 0.038 : -0.04,
        roll: 0,
      },
    })
    viewer.scene.requestRender()
    notice('Simulated sky · Sun ' + local.elevation.toFixed(1) + '° · Tap the sun to cycle')
    skyMode = (skyMode + 1) % 3
  }
  async function toggle() {
    if (opening) return
    if (viewer) {
      stop3D()
      return
    }
    const ticket = ++version
    opening = true
    el('dimension').textContent = '…'
    const centre = map.getCenter(),
      zoom = map.getZoom()
    focus = [wrap(centre.lng), centre.lat]
    try {
      const C = await (engine ??= loadCesium())
      if (ticket !== version) return
      const ellipsoid = new C.Ellipsoid(R, R, R)
      C.Ellipsoid.default = ellipsoid
      terrain.hidden = false
      const result = await startGraphics(
        (options) =>
          new C.Viewer(terrain, {
            ellipsoid,
            globe: new C.Globe(ellipsoid),
            mapProjection: new C.GeographicProjection(ellipsoid),
            terrainProvider: new C.EllipsoidTerrainProvider({ ellipsoid }),
            skyAtmosphere: false,
            skyBox: false,
            baseLayer: false,
            animation: false,
            timeline: false,
            geocoder: false,
            baseLayerPicker: false,
            homeButton: false,
            navigationHelpButton: false,
            sceneModePicker: false,
            fullscreenButton: false,
            selectionIndicator: false,
            infoBox: false,
            requestRenderMode: true,
            ...options,
          }),
        { clear: () => terrain.replaceChildren() },
      )
      if (ticket !== version) {
        result.viewer.destroy()
        return
      }
      viewer = result.viewer
      watchGraphics(viewer, (e) => {
        console.warn(e)
        setTimeout(() => {
          if (ticket === version) {
            stop3D()
            notice('3D stopped. Your surface map is still open.')
          }
        }, 0)
      })
      viewer.terrainProvider = new MarsTerrain(C, ellipsoid)
      stableGlobeDetail(viewer, { compatible: result.mode !== 'standard' })
      const tilingScheme = new C.GeographicTilingScheme({ ellipsoid })
      for (const { url, size, max, bounds, min = 0, ...opts } of layers) {
        const provider = planetImageryProvider(
          C,
          {
            url,
            tilingScheme,
            tileWidth: size,
            tileHeight: size,
            maximumLevel: max,
            rectangle: bounds ? C.Rectangle.fromDegrees(...bounds) : undefined,
          },
          {
            ...opts,
            minimumSourceLevel: min,
            immediateFallback: true,
            sharedImages: true,
            onReady: () => viewer?.scene.requestRender(),
          },
        )
        viewer.imageryLayers.add(new C.ImageryLayer(provider, { minimumTerrainLevel: min }))
      }
      const skyBox = new GroundSky(viewer, { active: () => !!skyTime, time: () => skyTime })
      skyBox.enabled = true
      skyTime = null
      skyMode = 0
      const altitude = Math.min(5500000, Math.max(32000, 30000000 / 2 ** zoom))
      const [x, y] = focus
      viewer.camera.setView({ destination: C.Cartesian3.fromDegrees(x, y, altitude) })
      viewer.screenSpaceEventHandler.setInputAction(({ position }) => {
        const v = viewer.scene.globe.pick(viewer.camera.getPickRay(position), viewer.scene)
        if (!v) return
        const p = ellipsoid.cartesianToCartographic(v)
        pick([C.Math.toDegrees(p.longitude), C.Math.toDegrees(p.latitude)], true)
      }, C.ScreenSpaceEventType.LEFT_CLICK)
      lab.setEnabled(false)
      flat.hidden = true
      el('dimension').textContent = '2D'
      el('sky').hidden = false
      el('position').textContent = '3D terrain · Drag to move · Shift + drag to tilt'
    } catch (e) {
      console.warn(e)
      engine = null
      if (ticket === version) {
        stop3D()
        notice('3D unavailable. You can keep exploring in 2D.')
      }
    } finally {
      opening = false
    }
  }
  el('dimension').onclick = toggle
  el('sky').onclick = sky
  for (const [id, k] of [
    ['plus', 1],
    ['minus', -1],
  ])
    el(id).onclick = () => {
      if (viewer) {
        viewer.camera.zoomIn(k * viewer.camera.positionCartographic.height * 0.42)
        viewer.scene.requestRender()
      } else map.setZoom(map.getZoom() + k)
    }
  return {
    show,
    hide() {
      active = false
      stop3D()
    },
    refreshLabels() {
      lab?.refresh()
    },
    elevation: overviewElevation,
    track(line) {
      lab?.hide()
      stop3D()
      trace.setLatLngs(line.map(latlng))
      const end = latlng(line.at(-1))
      marker.setLatLng(end).addTo(map)
      map.setView(end, 14, { animate: false })
      if (innerWidth <= 780) map.panBy([0, Math.floor(innerHeight * 0.17)], { animate: false })
    },
  }
}
