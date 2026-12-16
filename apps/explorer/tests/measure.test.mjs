import test from 'node:test'
import assert from 'node:assert/strict'
import { measure, pathSamples, quantity, nearest } from '../lib/measure.js'
import { reliefData } from '../lib/hypsometry.js'

function near(a, b, epsilon = 1e-8) {
  assert.ok(Math.abs(a - b) < epsilon, a + ' vs ' + b)
}
test('distance and perimeter use the map radius, including polar arcs', () => {
  const points = [
    [0, 0],
    [0, 90],
    [90, 90],
  ]
  for (const radius of [1, 6371, 3396.19]) {
    near(measure(points, radius).length, Math.PI * radius)
    for (const p of [points, [...points].reverse()]) {
      const result = measure(p, radius, true)
      near(result.length, 1.5 * Math.PI * radius)
      near(result.area, (Math.PI / 2) * radius ** 2, 1e-6)
    }
  }
})
test('short arcs stay together across the date line', () => {
  const p = [
    [0, 179],
    [0, -179],
    [1, -179],
    [1, 179],
  ]
  const stat = measure(p, 1, true)
  near(stat.legs[0], Math.PI / 90)
  near(
    stat.area,
    measure(
      p.map(([y, x]) => [y, nearest(x, 180) - 180]),
      1,
      true,
    ).area,
  )
  const samples = pathSamples(p, stat.legs)
  assert.ok(samples.every(({ lon }) => lon >= 178.99 && lon <= 181.01))
  near(samples[0].fraction, 0)
  near(samples.at(-1).fraction, 1)
  assert.equal(
    measure(
      [
        [10, 0],
        [-10, 180],
      ],
      1,
    ),
    null,
  )
})
test('small areas retain precision, open shapes do not report area', () => {
  const side = 1e-6
  const p = [
    [0, 0],
    [side, 0],
    [side, side],
    [0, side],
  ]
  near(measure(p, 1, true).area, ((side * Math.PI) / 180) ** 2, 1e-27)
  assert.equal(measure(p.slice(0, 2), 1, true).area, null)
  assert.equal(quantity(0.001), '1 m')
  assert.equal(quantity(1.609344 ** 2, true, true), '1 mi²')
  assert.equal(quantity(0.000001, false, true), '1 m²')
})
test('terrain below a threshold is area weighted and excludes equal heights', () => {
  const data = reliefData((lon, lat) => (Math.abs(lat) < 30 ? -1 : 100))
  near(data.below(-100), 0)
  near(data.below(0), 50)
  near(data.below(100), 50)
  near(data.below(200), 100)
})
