import { HelioVector, RotationAxis } from 'astronomy-engine'
import { marsSun, solarAt } from '../atlas/solar-geometry.js'
const rad = Math.PI / 180
export const wrap = (x) => ((((x + 180) % 360) + 360) % 360) - 180
export const lightHours = { mars: 24.66, earth: 24, moon: 708.7, venus: 2802, mercury: 4222, pluto: 153 }
export function solarModel(id, time) {
  if (id === 'mars') {
    const sun = marsSun(time)
    return (x, y) => solarAt(sun, x, y).elevation
  }
  const name = id[0].toUpperCase() + id.slice(1)
  const { ra, dec, spin } = RotationAxis(name, time)
  const { x, y, z } = HelioVector(name, time)
  const a = ra * 15 * rad,
    d = dec * rad
  // Inertial vector toward the Sun in the body's equator and node frame.
  const u = x * Math.sin(a) - y * Math.cos(a)
  const v = (x * Math.cos(a) + y * Math.sin(a)) * Math.sin(d) - z * Math.cos(d)
  const w = -(x * Math.cos(a) + y * Math.sin(a)) * Math.cos(d) - z * Math.sin(d)
  const lat = Math.atan2(w, Math.hypot(u, v)),
    lon = Math.atan2(v, u) - spin * rad
  return (x, y) =>
    Math.asin(
      Math.max(
        -1,
        Math.min(
          1,
          Math.sin(y * rad) * Math.sin(lat) +
            Math.cos(y * rad) * Math.cos(lat) * Math.cos(x * rad - lon),
        ),
      ),
    ) / rad
}

const cache = new Map()
export function loadField(key) {
  if (!cache.has(key))
    cache.set(
      key,
      decode(key).catch((e) => {
        cache.delete(key)
        throw e
      }),
    )
  return cache.get(key)
}
async function decode(key) {
  const [scale, base64] = (await import('./field-data.js')).default[key]
  const raw = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const bytes = new DataView(
    await new Response(
      new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer(),
  )
  const grid = Float32Array.from(
    { length: bytes.byteLength / 2 },
    (_, i) => scale * bytes.getInt16(i * 2, true),
  )
  if (key === 'wind')
    return (x, y) => {
      const i = Math.round(((wrap(x) + 180) * 63) / 360) * 48 + Math.round(((y + 90) * 47) / 180)
      const east = grid[i],
        north = grid[i + 64 * 48]
      return { speed: Math.hypot(east, north), direction: (Math.atan2(east, north) / rad + 540) % 360 }
    }
  return (x, y) =>
    grid[Math.min(89, Math.max(0, Math.floor((90 - y) / 2))) * 180 + Math.floor((wrap(x) + 180) / 2)]
}
export const lunarElevation = async () => ({ heightAt: await loadField('lunarHeight') })
export function observationAge(stamp, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(stamp)) / 60000)
  if (!Number.isFinite(minutes) || minutes < -5) return 'Time unavailable'
  return (minutes > 30 ? 'Stale · ' : '') + Math.max(0, minutes) + ' min ago'
}
export function formatWind({ speed, direction }) {
  return (
    speed.toFixed(1) + ' m/s' + (speed > 0 ? ' from ' + (Math.round(direction) % 360) + '°' : ' · calm')
  )
}
