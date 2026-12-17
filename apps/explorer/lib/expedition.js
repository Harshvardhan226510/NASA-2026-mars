import { measure, interpolate, quantity } from './measure.js'
import { wrap, lightHours, solarModel } from './science.js'
import { marsSun, solarAt, solarFlux, solarPanelMetrics } from '../atlas/solar-geometry.js'

export const equipment = {
  crew_hab: 'Habitat',
  crew_rover: 'Rover',
  solar_array: 'Solar array',
  greenhouse_dome: 'Greenhouse',
  comms_mast: 'Radio mast',
  seis_station: 'Seismometer',
  weather_station: 'Weather',
  isru_plant: 'Resource plant',
  nuclear_reactor: 'Reactor',
}
export const missions = {
  perseverance: 'Perseverance',
  curiosity: 'Curiosity',
  spirit: 'Spirit',
  opportunity: 'Opportunity',
  ingenuity: 'Ingenuity',
}
export function validPoint(p) {
  return (
    Array.isArray(p) &&
    p.length === 2 &&
    p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 90 &&
    Math.abs(p[1]) <= 180
  )
}
export function restore(raw) {
  const items = Array.isArray(raw?.items) ? raw.items : []
  const route = Array.isArray(raw?.route) ? raw.route : []
  return {
    items: items
      .filter(
        (p) =>
          p && Object.hasOwn(equipment, p.kind) && validPoint(p.point) && Number.isFinite(p.heading),
      )
      .slice(0, 24),
    route: route.length <= 64 && route.every(validPoint) && measure(route, 1) ? route : [],
  }
}
const rad = Math.PI / 180
// All internal points are [latitude, longitude].
export function destination([y, x], bearing, distance, radius) {
  const d = distance / radius,
    theta = bearing * rad,
    phi = y * rad
  const lat = Math.asin(
    Math.max(
      -1,
      Math.min(1, Math.sin(phi) * Math.cos(d) + Math.cos(phi) * Math.sin(d) * Math.cos(theta)),
    ),
  )
  return [
    lat / rad,
    wrap(
      x +
        Math.atan2(
          Math.sin(theta) * Math.sin(d) * Math.cos(phi),
          Math.cos(d) - Math.sin(phi) * Math.sin(lat),
        ) /
          rad,
    ),
  ]
}
export function horizon(radius, height, receiver = 1.7) {
  const arc = (h) => radius * Math.acos(radius / (radius + h / 1000))
  return arc(height) + arc(receiver)
}
export function travelTime(km, speed) {
  const seconds = Math.round((km / speed) * 3600)
  if (seconds < 60) return seconds + ' s'
  if (seconds < 3600) return Math.floor(seconds / 60) + ' min ' + (seconds % 60) + ' s'
  const hours = seconds / 3600
  return hours >= 24 ? (hours / 24).toFixed(1) + ' days' : hours.toFixed(1) + ' h'
}
export function trackSegments(raw) {
  const lines = []
  for (const feature of raw.data.features) {
    const { type, coordinates } = feature.geometry
    const sol = feature.properties.sol ?? feature.properties.Sol
    for (const coords of type === 'LineString'
      ? [coordinates]
      : type === 'MultiLineString'
        ? coordinates
        : []) {
      const points = coords.map(([x, y]) => [y, wrap(x)])
      if (points.length > 1 && points.every(validPoint))
        lines.push({ points, sol, flight: feature.properties.Flight })
    }
  }
  return lines
}
// Playback uses distance within recorded segments. Never add a leg across a gap.
export function timeline(lines, radius) {
  const steps = []
  let length = 0
  for (const { points, sol, flight } of lines) {
    const stats = measure(points, radius)
    if (!stats) continue
    for (const [i, leg] of stats.legs.entries()) {
      if (leg < 1e-9) continue
      const a = points[i],
        b = points[i + 1]
      const gap = steps.length && i === 0 && measure([steps.at(-1).b, a], radius)?.length > 1e-6
      steps.push({ a, b, start: length, end: length + leg, leg, sol, flight, gap })
      length += leg
    }
  }
  function at(fraction) {
    if (!steps.length) return null
    const km = Math.max(0, Math.min(1, fraction)) * length
    let i = 0,
      j = steps.length - 1
    while (i < j) {
      const mid = (i + j) >> 1
      if (steps[mid].end < km) i = mid + 1
      else j = mid
    }
    const { a, b, sol, flight, leg, start } = steps[i]
    return { point: interpolate(a, b, (km - start) / leg), sol, flight, km, label: quantity(km) }
  }
  // Limit projected samples when rendering long mission archives.
  const stride = Math.max(1, Math.ceil(steps.length / 950)),
    path = []
  for (const [i, s] of steps.entries()) {
    if (!i || s.gap) path.push({ point: s.a, t: s.start / length, move: true })
    const count = Math.ceil(s.leg / (radius * 0.012))
    for (let k = 1; k < count; k++)
      path.push({ point: interpolate(s.a, s.b, k / count), t: (s.start + (s.leg * k) / count) / length })
    if (i % stride === 0 || steps[i + 1]?.gap || i === steps.length - 1)
      path.push({ point: s.b, t: s.end / length })
  }
  return { at, length, path }
}

export function sundial(id, point, fraction, height, now = Date.now()) {
  const [lat, lon] = point
  const date = new Date(Math.floor(now / 86400000) * 86400000 + lightHours[id] * 3600000 * fraction)
  if (id === 'mars') {
    if (date.getUTCFullYear() < 2000 || date.getUTCFullYear() > 2030) date.setUTCFullYear(2026)
    const sun = marsSun(date),
      local = solarAt(sun, lon, lat)
    const { shadowRatio } = solarPanelMetrics(local, solarFlux(sun.distance_au))
    return { ...local, date, shadow: shadowRatio === null ? null : height * shadowRatio }
  }
  const solar = solarModel(id, date)
  const alt = solar(lon, lat)
  const cos = (b) => {
    const [y, x] = destination(point, b, 0.0001, 1)
    return Math.sin(rad * solar(x, y))
  }
  const azimuth = (Math.atan2(cos(90) - cos(270), cos(0) - cos(180)) / rad + 360) % 360
  return { date, elevation: alt, azimuth, shadow: alt > 0.5 ? height / Math.tan(alt * rad) : null }
}
