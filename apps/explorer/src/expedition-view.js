import { loadMarsModel, requestModelReady } from '../atlas/spacecraft-model.js'
import { vectorCanvas, caption, centre } from './projection.js'
import { globeTarget } from './globe-tools.js'
import { equipmentIcon } from '../atlas/equipment-icons.js'
import { destination, horizon, equipment } from '../lib/expedition.js'
import { nearest } from '../lib/measure.js'

export function focusArea(map, radius, point, km) {
  const [lat, lon] = point
  const mobile = innerWidth <= 780
  const px = Math.max(
    100,
    Math.min(innerWidth - (mobile ? 90 : 395), innerHeight * (mobile ? 0.36 : 0.65)),
  )
  const zoom = Math.max(
    map.getMinZoom(),
    Math.min(
      map.getMaxZoom(),
      Math.floor(
        Math.log2(
          (px * 2 * Math.PI * radius * Math.max(0.15, Math.cos((lat * Math.PI) / 180))) / (512 * km),
        ),
      ),
    ),
  )
  const offset = mobile ? [15, -innerHeight * 0.11] : [160, 0]
  const target = map.unproject(map.project([lat, lon], zoom).subtract(offset), zoom)
  if (map.viewer) {
    // Keep the target in the open portion of the canvas.
    const v = map.viewer
    const height = v.scene.globe.getHeight(window.Cesium.Cartographic.fromDegrees(lon, lat)) ?? 0
    const distance = Math.max(100, (km * 1000 * Math.max(innerHeight, innerWidth)) / px)
    const aim = destination(
      point,
      mobile ? 180 : 270,
      (km * Math.abs(mobile ? offset[1] : offset[0])) / px,
      radius,
    )
    globeTarget(map, aim[1], aim[0], Math.min(radius * 2500, distance) + height)
  } else map.setView(target, zoom, { animate: false })
}
export function current(map) {
  const p = centre(map)
  return [Math.min(89.99, Math.max(-89.99, p.lat)), nearest(p.lng, 0)]
}

export function expeditionView(map, host, radius, s, signal) {
  const icons = {}
  const models = new Map()
  function remove(item) {
    const entry = models.get(item)
    if (!entry) return
    models.delete(item)
    entry.cancel?.()
    if (!entry.viewer.isDestroyed() && entry.model) {
      entry.viewer.scene.primitives.remove(entry.model)
      entry.viewer.scene.requestRender()
    }
  }
  function clear() {
    for (const item of models.keys()) remove(item)
  }
  function sync() {
    const viewer = map.viewer
    if (!viewer || !s.open || s.mode !== 'build') return clear()
    const C = window.Cesium,
      scene = viewer.scene,
      ellipsoid = scene.globe.ellipsoid
    for (const [item, entry] of models) {
      if (viewer !== entry.viewer || !s.items.includes(item) || entry.heading !== item.heading)
        remove(item)
    }
    for (const item of s.items) {
      if (models.has(item)) continue
      const {
        kind,
        point: [lat, lon],
        heading,
      } = item
      const anchor = C.Cartesian3.fromDegrees(lon, lat, 0, ellipsoid)
      const modelMatrix = C.Transforms.headingPitchRollToFixedFrame(
        anchor,
        new C.HeadingPitchRoll((heading * Math.PI) / 180, 0, 0),
        ellipsoid,
      )
      const entry = { viewer, heading }
      models.set(item, entry)
      const current = () => models.get(item) === entry && !viewer.isDestroyed()
      loadMarsModel(C, {
        url: '/equipment/models/' + kind + '.glb',
        modelMatrix,
        scene,
        minimumPixelSize: 46,
        asynchronous: false,
        heightReference: C.HeightReference.CLAMP_TO_GROUND,
        backFaceCulling: false,
        enableVerticalExaggeration: false,
      })
        .then((model) => {
          if (!current()) {
            model.destroy()
            return
          }
          entry.model = scene.primitives.add(model)
          entry.cancel = requestModelReady(model, scene, {
            current,
            ready: () => {
              scene.requestRender()
              refresh()
            },
            failed: () => remove(item),
          })
        })
        .catch(() => {
          if (current()) remove(item)
        })
    }
  }
  map.on('projection', sync)
  signal?.addEventListener('abort', clear, { once: true })
  function draw(ctx, view) {
    if (!s.open) return
    const project = ([lat, lon]) => view.xy(lon, lat, true)
    const width = map.viewer ? Infinity : (512 * 2 ** map.getZoom()) / 2
    const accent = '#ffc690',
      mint = '#77ffde',
      blue = '#87c8ff'
    function marker(p, text, color = accent) {
      const q = project(p)
      if (!q) return
      ctx.fillStyle = color
      ctx.strokeStyle = '#10131b'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(q.x, q.y, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      if (text) caption(ctx, q.x, q.y - 21, text, color)
    }
    function path(points, color, size, dash = []) {
      ctx.beginPath()
      let last
      for (const { point, move } of points) {
        const q = project(point)
        if (q && last && !move && Math.abs(q.x - last.x) < width) ctx.lineTo(q.x, q.y)
        else if (q) ctx.moveTo(q.x, q.y)
        last = q
      }
      ctx.lineJoin = 'round'
      ctx.setLineDash(dash)
      ctx.lineWidth = size + 2
      ctx.strokeStyle = '#11172199'
      ctx.stroke()
      ctx.lineWidth = size
      ctx.strokeStyle = color
      ctx.stroke()
      ctx.setLineDash([])
    }
    function ring(p, km, color) {
      if (!km || km >= Math.PI * radius) return
      path(
        Array.from({ length: 121 }, (_, i) => ({ point: destination(p, i * 3, km, radius) })),
        color,
        2,
      )
    }
    function hardware(item, selected) {
      const { kind, point } = item
      const q = project(point)
      if (!q) return
      if (map.viewer && models.get(item)?.model?.ready) {
        if (selected) caption(ctx, q.x, q.y - 38, equipment[kind], accent)
        return
      }
      if (!icons[kind]) {
        const image = (icons[kind] = new Image())
        image.onload = refresh
        image.src =
          'data:image/svg+xml;charset=utf-8,' +
          encodeURIComponent(equipmentIcon(kind).replace('currentColor', '#fff'))
      }
      const x = q.x,
        y = q.y
      ctx.beginPath()
      ctx.arc(x, y, 15, 0, Math.PI * 2)
      ctx.fillStyle = selected ? '#a24322' : '#0e2831'
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = selected ? accent : mint
      ctx.stroke()
      if (icons[kind].naturalWidth) ctx.drawImage(icons[kind], x - 10, y - 10, 20, 20)
      if (selected) caption(ctx, x, y - 31, equipment[kind], accent)
    }
    if (s.mode === 'build') s.items.forEach((item, i) => hardware(item, i === s.selected))
    if (s.mode === 'drive' || s.mode === 'trails') {
      const line = s.line
      if (line?.length) {
        path(line.path, '#fff6e2', 2, [5, 5])
        const tip = line.at(s.progress)
        path([...line.path.filter((p) => p.t <= s.progress), { point: tip.point }], mint, 4)
        marker(line.at(0).point, 'Start', mint)
        marker(line.at(1).point, 'Finish')
        if (tip.flight) marker(tip.point, 'Flight ' + tip.flight, blue)
        else hardware({ kind: 'crew_rover', point: tip.point }, false)
      }
      if (s.mode === 'drive' && !line?.length && s.route.length) marker(s.route[0], 'Start', mint)
    }
    if (s.mode === 'radio' || s.mode === 'quake') {
      const [a, b] = s.pair
      const quake = s.mode === 'quake'
      if (a) {
        if (b) path(s.connection.path, '#ffffffba', 1, [4, 5])
        drawRing()
        marker(a, quake ? 'Epicentre' : 'Mast', accent)
        if (b) marker(b, quake ? 'Station' : 'Receiver', mint)
      }
      function drawRing() {
        if (quake) {
          ring(a, s.seconds * s.pSpeed, mint)
          ring(a, s.seconds * s.sSpeed, accent)
        } else ring(a, horizon(radius, s.height), mint)
      }
    }
    if (s.mode === 'sun' && s.sun) {
      const p = project(s.post)
      if (!p) return
      const { shadow, azimuth } = s.sun
      if (shadow !== null) {
        const dir = project(destination(s.post, azimuth + 180, Math.max(0.001, radius * 0.0001), radius))
        const bearing = ((azimuth + 180) * Math.PI) / 180
        const angle =
          map.viewer && dir
            ? Math.atan2(dir.y - p.y, dir.x - p.x)
            : Math.atan2(
                -Math.cos(bearing),
                Math.sin(bearing) / Math.max(0.001, Math.cos((s.post[0] * Math.PI) / 180)),
              )
        const length = Math.min(140, 30 + Math.log1p(shadow) * 24)
        const x = p.x + Math.cos(angle) * length,
          y = p.y + Math.sin(angle) * length
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(x, y)
        ctx.strokeStyle = '#0a101ccb'
        ctx.lineWidth = 9
        ctx.stroke()
        caption(ctx, x, y, shadow.toFixed(1) + ' m', mint)
      }
      marker(s.post, 'Sun ' + Math.round(s.sun.elevation) + '°')
    }
    if (s.mode === 'hunt' && s.guess) {
      marker(s.guess, 'Your guess', mint)
      marker(s.target.center.slice().reverse(), s.target.name, accent)
      path(s.connection.path, accent, 2, [6, 4])
    }
  }
  const refresh = vectorCanvas(map, host, draw, signal)
  return { refresh, sync }
}
