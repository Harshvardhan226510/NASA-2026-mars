// The 2D maps use spherical radii in km. Coordinates follow Leaflet [latitude, longitude].
const rad = Math.PI / 180
const dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0)
const diff = (a, b) => a.map((x, i) => x - b[i])
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u]
function vector([lat, lon]) {
  const a = lat * rad,
    b = lon * rad
  return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)]
}
function angle(a, b) {
  return Math.atan2(Math.hypot(...cross(a, b)), dot(a, b))
}
export function nearest(x, ref) {
  return x + 360 * Math.round((ref - x) / 360)
}
export function measure(points, radius, closed = false) {
  const vectors = points.map(vector)
  const polygon = closed && points.length >= 3
  let length = 0,
    excess = 0
  const legs = []
  for (let i = 1; i < vectors.length + (polygon ? 1 : 0); i++) {
    const a = vectors[i - 1],
      b = vectors[i % vectors.length],
      arc = angle(a, b)
    // Opposite endpoints have infinitely many equally short routes.
    if (Math.PI - arc < 1e-9) return null
    legs.push(arc * radius)
    length += arc * radius
    if (polygon) {
      const o = vectors[0]
      // Signed solid angle. Differences avoid cancellation on tiny polygons.
      const det = dot(o, cross(diff(a, o), diff(b, o)))
      const denom = 1 + dot(o, a) + dot(a, b) + dot(b, o)
      if (Math.abs(denom) + Math.abs(det) < 1e-14) return null
      excess += 2 * Math.atan2(det, denom)
    }
  }
  const solid = Math.abs(excess) % (4 * Math.PI)
  return { length, legs, area: polygon ? Math.min(solid, 4 * Math.PI - solid) * radius ** 2 : null }
}
// Draw and sample the same short great-circle arcs used in the readout.
export function interpolate(start, end, t) {
  const a = vector(start),
    b = vector(end),
    arc = angle(a, b)
  if (arc < 1e-12) return start
  const [x, y, z] = a.map((v, i) => v * Math.sin((1 - t) * arc) + b[i] * Math.sin(t * arc))
  return [Math.atan2(z, Math.hypot(x, y)) / rad, nearest(Math.atan2(y, x) / rad, start[1])]
}
export function pathSamples(points, legs, count = 128) {
  const sum = legs.reduce((s, l) => s + l, 0)
  let d = 0
  const out = []
  for (const [i, leg] of legs.entries()) {
    const n = Math.max(1, Math.ceil((count * leg) / sum))
    for (let j = 0; j <= n; j++) {
      if (i && !j) continue
      const [lat, lon] = interpolate(points[i], points[(i + 1) % points.length], j / n)
      out.push({ lat, lon: nearest(lon, out.at(-1)?.lon ?? lon), fraction: (d + (j / n) * leg) / sum })
    }
    d += leg
  }
  return out
}
export function quantity(km, imperial = false, area = false) {
  const power = area ? 2 : 1
  let value = km / (imperial ? 1.609344 : 1) ** power,
    unit = imperial ? 'mi' : 'km'
  if (value < 0.1 ** power) {
    value *= (imperial ? 5280 : 1000) ** power
    unit = imperial ? 'ft' : 'm'
  }
  return value.toLocaleString('en', { maximumSignificantDigits: 4 }) + ' ' + unit + (area ? '²' : '')
}
