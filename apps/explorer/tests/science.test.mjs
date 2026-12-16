import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lightHours, solarModel, loadField, formatWind, observationAge } from '../lib/science.js'
import space from '../api/space.mjs'

test('supported lighting models put opposite points on opposite sides of the terminator', () => {
  const t = new Date('2026-03-20T12:00:00Z')
  for (const id of Object.keys(lightHours)) {
    const f = solarModel(id, t)
    assert.ok(Math.abs(f(15, 31) + f(195, -31)) < 1e-5, id)
  }
  assert.ok(solarModel('earth', t)(0, 0) > 87)
})
test('radial fields and topography have wrapped coordinates and distinct units', async () => {
  for (const id of ['earth', 'moon', 'mars', 'lunarHeight']) {
    const f = await loadField(id)
    assert.equal(f(-181, 31), f(179, 31))
    assert.ok(Number.isFinite(f(180, -90)))
  }
  const earth = await loadField('earth')
  assert.ok(earth(0, 88) < -40000)
  assert.ok(earth(0, -88) > 30000)
  const mars = await loadField('mars')
  assert.ok(Math.abs(mars(0, 0)) < 1000)
})
test('MCD component conversion returns meteorological direction from the source', async () => {
  const wind = await loadField('wind')
  const example = wind(-180, -90)
  assert.ok(Math.abs(example.speed - Math.hypot(0.6, 2.7)) < 0.001)
  assert.ok(Math.abs(example.direction - 12.53) < 0.1)
  assert.equal(formatWind({ speed: 5, direction: 90 }), '5.0 m/s from 90°')
  assert.deepEqual(wind(200, 33), wind(-160, 33))
})
test('age labels flag stale or invalid times', () => {
  const t = Date.parse('2026-10-10T12:00:00Z')
  assert.match(observationAge('2026-10-10T11:10:00Z', t), /Stale/)
  assert.equal(observationAge('bad', t), 'Time unavailable')
})
test('NOAA summaries retain independent observation times and fail closed', async (t) => {
  const sample = { bt: 5, bz_gsm: -3, time_tag: '2026-10-10T11:10:00Z' }
  const request = t.mock.method(global, 'fetch', async (url) =>
    Response.json([
      url.includes('mag-field') ? sample : { proton_speed: null, time_tag: sample.time_tag },
    ]),
  )
  const res = {
    status(code) {
      this.code = code
      return this
    },
    end() {},
    json(v) {
      this.data = v
    },
    setHeader() {},
  }
  await space({ method: 'GET' }, res)
  assert.equal(res.code, 200)
  assert.deepEqual(res.data, { field: { strength: 5, bz: -3, time: sample.time_tag } })
  request.mock.mockImplementation(async () => {
    throw Error('offline')
  })
  await space({ method: 'GET' }, res)
  assert.equal(res.code, 503)
  await space({ method: 'POST' }, res)
  assert.equal(res.code, 405)
})
