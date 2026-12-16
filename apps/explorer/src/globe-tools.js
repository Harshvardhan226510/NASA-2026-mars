import { caption, centre } from './projection.js'
import { measure, pathSamples } from '../lib/measure.js'
import { REGIONAL_IMAGERY } from '../atlas/regional-sources.js'

export function attach(map, viewer) {
  map.removeCameraListener?.()
  map.viewer = viewer
  map.removeCameraListener = viewer?.camera.moveEnd.addEventListener(() => map.fire('viewpoint'))
  map.fire('projection')
  map.fire('viewpoint')
}

export function globeTarget(map, x, y, distance) {
  const v = map.viewer,
    C = window.Cesium
  v.camera.setView({ destination: C.Cartesian3.fromDegrees(x, y, distance, v.scene.globe.ellipsoid) })
  v.scene.requestRender()
  map.fire('viewpoint')
}

export function drawGlobeTools(
  ctx,
  view,
  map,
  { points, mode, radius, grid, labels, sites, crater, footprints },
) {
  const { xy, w, h } = view
  const center = centre(map)
  const v = map.viewer
  const span = Math.min(180, (v.camera.positionCartographic.height / (1000 * radius)) * 70)
  function line(sequence, stroke, width, fill = false) {
    let last,
      visible = true
    ctx.beginPath()
    for (const [x, y] of sequence) {
      const p = xy(x, y, width > 1)
      if (p && last) ctx.lineTo(p.x, p.y)
      else if (p) ctx.moveTo(p.x, p.y)
      else visible = false
      last = p
    }
    if (visible && fill) {
      ctx.fillStyle = '#ffd8a035'
      ctx.fill()
    }
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke()
  }
  if (grid) {
    const step =
      [45, 30, 15, 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.001].find(
        (s) => s <= span * 0.28,
      ) ?? 0.001
    const n = 32,
      extent = Math.min(180, Math.max(step * 6, span * 1.3))
    const x = center.lng,
      y = center.lat
    for (let j = -7; j <= 7; j++) {
      const lat = step * (Math.round(y / step) + j),
        lon = step * (Math.round(x / step) + j)
      const ticks = Array.from({ length: n + 1 }, (_, i) => extent * ((2 * i) / n - 1))
      if (Math.abs(lat) < 90)
        line(
          ticks.map((d) => [x + d, lat]),
          lat ? '#ffffff54' : '#ffb580',
          1,
        )
      line(
        ticks.map((d) => [lon, Math.max(-90, Math.min(90, y + d))]),
        lon ? '#ffffff54' : '#ffb580',
        1,
      )
      const p = xy(lon, y, true)
      if (p && Math.abs(j) % 2 === 0)
        caption(ctx, p.x, p.y, Number((((lon + 540) % 360) - 180).toFixed(3)) + '°', '#ffd3a6')
      const q = Math.abs(lat) < 90 && xy(x, lat, true)
      if (q && j && Math.abs(j) % 2 === 0)
        caption(ctx, q.x, q.y, Number(lat.toFixed(3)) + '°', '#ffd3a6')
    }
  }
  if (footprints) {
    for (const {
      bounds: [a, b, c, d],
      name,
    } of Object.values(REGIONAL_IMAGERY)) {
      if (!name.includes('HiRISE')) continue
      line(
        [
          [a, b],
          [c, b],
          [c, d],
          [a, d],
          [a, b],
        ],
        '#64f7df',
        2,
      )
      const p = xy((a + c) / 2, (b + d) / 2, true)
      if (p) {
        ctx.fillStyle = '#64f7df'
        ctx.fillRect(p.x - 3, p.y - 3, 6, 6)
        if (span < 6) caption(ctx, p.x, p.y - 15, name)
      }
    }
  }
  if (labels && !crater) {
    const seen = []
    for (const item of sites()) {
      const p = xy(...item.center)
      if (!p || p.x < 50 || p.x > w - 50 || p.y < 110 || p.y > h - 80) continue
      if (seen.some((q) => Math.abs(q.x - p.x) < 140 && Math.abs(q.y - p.y) < 40)) continue
      const location = xy(...item.center, true)
      if (location) caption(ctx, location.x, location.y, item.name)
      seen.push(p)
      if (seen.length >= 18) break
    }
  }
  if (crater) {
    const p = xy(...crater.center, true)
    if (p) caption(ctx, p.x, p.y, '•')
  }
  if (points.length >= 2) {
    const stat = measure(points, radius, mode === 'area')
    const path = pathSamples(points, stat.legs, 220).map((p) => [p.lon, p.lat])
    line(path, '#27180ebd', 6)
    line(path, '#ffd8a0', 3, stat.area !== null)
  }
  points.forEach(([y, x], i) => {
    const p = xy(x, y, true)
    if (p) caption(ctx, p.x, p.y, String(i + 1), '#ffbf86')
  })
}
