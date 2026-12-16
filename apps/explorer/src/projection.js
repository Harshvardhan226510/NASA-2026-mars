import L from 'leaflet'
import { nearest } from '../lib/measure.js'

// Native canvases are shared between Leaflet and Cesium. No image requests are
// issued for analysis layers, and changing a slider replaces just that raster.
export function analysisLayer(map, order) {
  let image, flat, globe, owner
  function update() {
    flat?.remove()
    if (owner && !owner.isDestroyed() && globe) owner.imageryLayers.remove(globe)
    flat = globe = null
    owner = map.viewer
    if (!image || !map.labEnabled) {
      owner?.scene.requestRender()
      return
    }
    const source = image
    if (owner) {
      const C = window.Cesium
      const provider = new C.UrlTemplateImageryProvider({
        url: 'local-analysis/{z}/{x}/{y}',
        maximumLevel: 0,
        tileWidth: source.height,
        tileHeight: source.height,
        tilingScheme: new C.GeographicTilingScheme({ ellipsoid: owner.scene.globe.ellipsoid }),
      })
      provider.requestImage = (x) => {
        const c = document.createElement('canvas')
        c.width = c.height = source.height
        c.getContext('2d').drawImage(source, -x * c.width, 0)
        return Promise.resolve(c)
      }
      globe = owner.imageryLayers.addImageryProvider(provider)
      globe.analysisOrder = order
      for (let i = owner.imageryLayers.length - 2; i >= 0; i--) {
        if (!(owner.imageryLayers.get(i).analysisOrder > order)) break
        owner.imageryLayers.lower(globe)
      }
      owner.scene.requestRender()
    } else {
      flat = L.gridLayer({
        className: 'lab-height',
        zIndex: order,
        maxNativeZoom: 2,
        maxZoom: 20,
        updateWhenIdle: true,
      })
      flat.createTile = ({ x, y, z }) => {
        const c = document.createElement('canvas')
        c.width = c.height = 256
        const size = source.height / 2 ** z
        c.getContext('2d').drawImage(source, x * size, y * size, size, size, 0, 0, 256, 256)
        return c
      }
      flat.addTo(map)
    }
  }
  map.on('projection labvisibility', update)
  return (canvas) => {
    image = canvas
    update()
  }
}
export function raster(rows, sample) {
  const canvas = document.createElement('canvas')
  canvas.width = rows * 2
  canvas.height = rows
  const ctx = canvas.getContext('2d'),
    img = ctx.createImageData(rows * 2, rows)
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < rows * 2; i++) {
      const rgba = sample(
        ((i + 0.5) * 180) / rows - 180,
        90 - ((j + 0.5) * 180) / rows,
        j * 2 * rows + i,
      )
      if (rgba) img.data.set(rgba, 4 * (j * 2 * rows + i))
    }
  ctx.putImageData(img, 0, 0)
  return canvas
}
export function centre(map) {
  const v = map.viewer
  if (!v) return map.getCenter()
  const C = window.Cesium,
    c = v.canvas
  const point = new C.Cartesian2(c.clientWidth / 2, c.clientHeight / 2)
  const globe = v.scene.globe
  const xyz =
    globe.pick(v.camera.getPickRay(point), v.scene) ?? v.camera.pickEllipsoid(point, globe.ellipsoid)
  const p = xyz ? globe.ellipsoid.cartesianToCartographic(xyz) : v.camera.positionCartographic
  return { lng: C.Math.toDegrees(p.longitude), lat: C.Math.toDegrees(p.latitude) }
}
export function screen(map) {
  const v = map.viewer,
    w = innerWidth,
    h = innerHeight
  if (!v) {
    const center = map.getCenter().lng
    return {
      w,
      h,
      xy: (lon, lat) => map.latLngToContainerPoint([lat, nearest(lon, center)]),
      location: (x, y) => map.containerPointToLatLng([x, y]),
    }
  }
  const C = window.Cesium,
    ellipsoid = v.scene.globe.ellipsoid
  const eye = v.camera.positionWC,
    r = ellipsoid.maximumRadius
  return {
    w,
    h,
    xy(lon, lat, terrain = false) {
      const p = C.Cartographic.fromDegrees(lon, lat)
      if (terrain) p.height = v.scene.globe.getHeight(p) ?? 0
      const pos = ellipsoid.cartographicToCartesian(p)
      if (C.Cartesian3.dot(eye, pos) < r * r) return
      return v.scene.cartesianToCanvasCoordinates(pos)
    },
    location(x, y) {
      const pos = v.camera.pickEllipsoid(new C.Cartesian2(x, y), ellipsoid)
      if (!pos) return
      const p = ellipsoid.cartesianToCartographic(pos)
      return { lng: C.Math.toDegrees(p.longitude), lat: C.Math.toDegrees(p.latitude) }
    },
  }
}
export function vectorCanvas(map, host, draw, signal) {
  const canvas = document.createElement('canvas')
  canvas.className = 'science-vectors'
  host.append(canvas)
  let frame, unlisten
  function render() {
    frame = null
    if (!canvas.isConnected || !canvas.getClientRects().length) return
    if (canvas.width !== innerWidth) canvas.width = innerWidth
    if (canvas.height !== innerHeight) canvas.height = innerHeight
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    draw(ctx, screen(map))
  }
  function request() {
    frame ??= requestAnimationFrame(render)
  }
  function listen() {
    unlisten?.()
    unlisten = map.viewer?.scene.postRender.addEventListener(request)
    request()
  }
  map.on('move resize', request).on('projection', listen)
  signal?.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(frame)
      unlisten?.()
    },
    { once: true },
  )
  listen()
  return request
}
export function caption(ctx, x, y, text, color = '#fff') {
  ctx.font = '12px Segoe UI, sans-serif'
  const width = ctx.measureText(text).width
  ctx.fillStyle = '#0b111cda'
  ctx.beginPath()
  ctx.roundRect(x - width / 2 - 6, y - 11, width + 12, 22, 5)
  ctx.fill()
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y)
}
