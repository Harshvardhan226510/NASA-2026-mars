import { MOLA_HEIGHT } from '../atlas/global-terrain.js'
// Native regional cell centres. Weight by latitude so polar cells count less.
export function reliefData(heightAt, rows = MOLA_HEIGHT) {
  const cols = rows * 2
  const pixels = new Int16Array(cols * rows)
  const weights = new Float64Array(301)
  let total = 0
  for (let y = 0; y < rows; y++) {
    const lat = 90 - ((y + 0.5) * 180) / rows,
      weight = Math.cos((lat * Math.PI) / 180)
    for (let x = 0; x < cols; x++) {
      const h = heightAt(((x + 0.5) * 180) / rows - 180, lat)
      pixels[y * cols + x] = h
      const bucket = Math.max(0, Math.floor(h / 100) + 101)
      if (bucket < weights.length) weights[bucket] += weight
      total += weight
    }
  }
  for (let i = 1; i < weights.length; i++) weights[i] += weights[i - 1]
  return { pixels, below: (level) => (weights[100 + level / 100] * 100) / total }
}
