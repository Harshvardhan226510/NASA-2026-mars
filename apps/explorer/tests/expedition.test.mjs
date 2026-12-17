import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  destination,
  equipment,
  horizon,
  missions,
  restore,
  sundial,
  timeline,
  trackSegments,
} from '../lib/expedition.js'
import { measure } from '../lib/measure.js'

test('each piece of Pyxis equipment has a staged GLB model', () => {
  for (const kind of Object.keys(equipment))
    assert.equal(
      readFileSync('public/equipment/models/' + kind + '.glb').toString('ascii', 0, 4),
      'glTF',
    )
})
test('every mission archive can be replayed from start to finish', () => {
  for (const name of Object.keys(missions)) {
    const rows = trackSegments(JSON.parse(readFileSync('public/spacecraft/tracks/' + name + '.json')))
    const t = timeline(rows, 3396.19)
    assert.ok(t.length > 1, name)
    assert.equal(t.at(0).km, 0)
    assert.equal(t.at(1).km, t.length)
    assert.ok(t.at(0.5).point.every(Number.isFinite))
    if (name === 'ingenuity') assert.equal(t.at(1).flight, 72)
  }
})
test('archive gaps add no travel distance and no drawn segments', () => {
  const t = timeline(
    [
      {
        points: [
          [0, 179],
          [0, -179],
        ],
      },
      {
        points: [
          [0, 0],
          [0, 2],
        ],
      },
    ],
    1,
  )
  assert.ok(Math.abs(t.length - Math.PI / 45) < 1e-10)
  assert.ok(Math.abs(t.at(0.75).point[1] - 1) < 1e-9)
  assert.equal(t.path.filter((p) => p.move).length, 2)
})
test('radio horizon grows with height and plotted ring preserves spherical distance', () => {
  assert.ok(horizon(3396, 100) > horizon(3396, 10))
  for (const p of [
    [0, 179.99],
    [84, -62],
    [-12, 30],
  ]) {
    const q = destination(p, 89, 20, 3396)
    assert.ok(Math.abs(measure([p, q], 3396).length - 20) < 1e-7)
  }
})
test('reject bad stored placements and invalid route coordinates', () => {
  assert.deepEqual(
    restore({ items: [{ point: [10, 0], kind: '../other', heading: 0 }], route: [[0, Infinity]] }),
    { items: [], route: [] },
  )
})
test('sundial follows the Sun with no shadow after sunset', () => {
  const t = Date.parse('2026-03-20T00:00Z')
  assert.equal(sundial('earth', [0, 0], 0, 2, t).shadow, null)
  const a = sundial('earth', [0, 0], 0.4, 3, t),
    b = sundial('earth', [0, 0], 0.4, 6, t)
  assert.ok(a.shadow > 0 && Math.abs(2 * a.shadow - b.shadow) < 1e-8)
  assert.ok(a.azimuth > 75 && a.azimuth < 105)
})
