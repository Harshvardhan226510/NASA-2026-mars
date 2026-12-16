import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { retrieve, answer } from '../lib/retrieve.js'
import handler from '../api/tars.mjs'
import { point } from '../src/orbit.js'
import { tileAddress } from '../atlas/planet-api.mjs'
import { REGIONAL_IMAGERY } from '../atlas/regional-sources.js'
test('USGS search returns a real, linked location for a named feature', async () => {
  const sites = JSON.parse(readFileSync('public/mars-gazetteer.json')).features
  const result = await answer('Where is Hellas Planitia?', { sites })
  assert.equal(result.sources[0].name, 'Hellas Planitia')
  assert.deepEqual(result.sources[0].center, [70.5025, -42.4301])
  assert.match(result.sources[0].source, /Feature\/2432/)
})
test('the globe projects a centre, a pole and a limb correctly', () => {
  const [x, y] = point(0, 0, -1, 0.7)
  assert.ok(Math.abs(y - 0.7) < 1e-8)
  assert.equal(x, -1)
  assert.equal(point(1, 0, 0, 0)[0], Math.PI / 2)
  assert.equal(point(0, 1, 0, 0)[1], Math.PI / 2)
})
test('all high resolution links resolve inside registered bounds', () => {
  for (const [kind, entry] of Object.entries(REGIONAL_IMAGERY)) {
    const [w, s, e, n] = entry.bounds,
      z = entry.max
    const x = Math.floor((((w + e) / 2 + 180) * 2 ** z) / 180),
      y = Math.floor(((90 - (n + s) / 2) * 2 ** z) / 180)
    assert.ok(tileAddress({ kind, z, y, x }).url.includes(entry.product))
  }
  assert.throws(() => tileAddress({ kind: 'unregistered', z: 0, y: 0, x: 0 }))
})
test('the rover timeline has ordered, finite track samples', () => {
  const path = JSON.parse(readFileSync('public/spacecraft/tracks/perseverance.json')).data.features
  assert.ok(path.length > 500)
  path.forEach((f, i) => {
    assert.ok(f.geometry.coordinates.length > 0)
    assert.ok(f.geometry.coordinates.every(([x, y]) => x > 76 && x < 79 && y > 17 && y < 20))
    if (i) assert.ok(f.properties.sol >= path[i - 1].properties.sol)
  })
})
test('specific NASA evidence outranks generic Mars terms', () => {
  for (const [q, expected] of [
    ['Was there water?', 'Water on Mars'],
    ['Why is Mars red?', 'Why the red planet?'],
    ['How long is a day?', 'A Martian day'],
    ['Where is Perseverance?', 'Jezero Crater'],
    ['Olympus Mons', 'Olympus Mons'],
  ]) {
    assert.equal(retrieve(q)[0].name, expected)
  }
  assert.deepEqual(retrieve('What is the stock exchange?'), [])
})
test('no secret, unknown topics and broken citations stay in archive mode', async () => {
  assert.equal((await answer('Gale Crater')).mode, 'archive')
  let calls = 0
  const request = async () => {
    calls++
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Bad [9]' } }] }) }
  }
  assert.equal((await answer('unknown term', { key: 'mock', request })).mode, 'archive')
  assert.equal(calls, 0)
  assert.equal((await answer('Why red?', { key: 'mock', request })).mode, 'archive')
  assert.equal(calls, 1)
})
test('the Groq request includes retrieved evidence and citations stay attached', async () => {
  const result = await answer('Why red?', {
    key: 'mock',
    request: async (url, init) => {
      assert.equal(new URL(url).hostname, 'api.groq.com')
      assert.match(JSON.parse(init.body).messages[0].content, /rust/)
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'Iron oxidizes [1].' } }] }),
      }
    },
  })
  assert.equal(result.mode, 'groq')
  assert.match(result.sources[0].source, /science.nasa.gov/)
})
test('public TARS route rejects malformed, cross-origin and oversized input', async () => {
  const res = {
    setHeader() {},
    status(n) {
      this.code = n
      return this
    },
    end() {},
    json() {},
  }
  for (const [method, origin, question, status] of [
    ['GET', 'null', 'hi', 405],
    ['POST', 'null', 'hi', 403],
    ['POST', 'https://test', 'a'.repeat(421), 400],
  ]) {
    await handler(
      {
        method,
        headers: { origin, host: 'test', 'content-type': 'application/json' },
        body: { question },
      },
      res,
    )
    assert.equal(res.code, status)
  }
})
