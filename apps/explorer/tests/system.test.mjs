import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { bodies, byId, feature } from '../lib/system.js'
import { products, tileURL } from '../lib/products.js'
import { evidence } from '../lib/retrieve.js'
import { planetAt } from '../src/orrery.js'
import { photoResults } from '../src/discovery.js'
import { blendOpticalGap } from '../atlas/optical-gaps.js'
const json = (name) => JSON.parse(readFileSync('public/' + name + '.json', 'utf8'))
test('every world has native imagery and a guide', () => {
  assert.equal(Object.keys(byId).length, bodies.length)
  assert.equal(bodies.filter((b) => b.planet).length, 8)
  assert.equal(bodies.filter((b) => b.type === 'Dwarf planet').length, 5)
  for (const b of bodies) {
    assert.ok(existsSync('public/system/' + b.id + '-small.webp'), b.id)
    if (b.id !== 'mars') assert.ok(existsSync('public/system/' + b.id + '.webp'), b.id)
    assert.match(b.source, /^https:\/\/science.nasa.gov\//)
    if (b.moon) assert.ok(byId[b.kind.toLowerCase()])
  }
})
test('catalogue fields have valid geographic bounds, name and numeric ID', () => {
  let n = 0
  for (const body of bodies.filter((b) => b.features.length)) {
    const rows = json('system/' + body.id)
    for (const row of rows) {
      const p = feature(body.id, row)
      assert.ok(
        p.name.length &&
          Math.abs(p.center[0]) <= 180 &&
          Math.abs(p.center[1]) <= 90 &&
          Number.isInteger(p.id),
      )
    }
    n += rows.length
  }
  assert.equal(n, 13659)
})
test('TARS identifies moons, feature centres and the correct catalogue', () => {
  const sites = json('system/moon').map((row) => feature('moon', row))
  const p = evidence('Where is Tycho on the Moon?', sites, 'moon')[0]
  assert.equal(p.id, 6163)
  assert.equal(p.body, 'moon')
  assert.equal(p.center[0], -11.2153)
  assert.equal(evidence('How large is it?', [], 'saturn')[0].name, 'Saturn')
  assert.equal(evidence('Tell me about Io', [], 'saturn')[0].name, 'Io')
})
test('NASA Trek IDs and level limits match the checked products', () => {
  assert.deepEqual(products, json('system/products'))
  for (const [id, p] of Object.entries(products)) {
    assert.match(tileURL(id, p.max, 1, 1), /^https:\/\/trek.nasa.gov\/tiles\//)
    assert.equal(tileURL(id, p.max + 1, 0, 0), null)
    assert.equal(tileURL(id, 1, 4, 0), null)
  }
  assert.equal(tileURL('constructor', 1, 1, 1), null)
})
test('heliocentric orbital view advances by date', () => {
  for (const b of bodies.filter((b) => b.planet)) {
    const a = planetAt(b.name, new Date('2026-01-01')),
      next = planetAt(b.name, new Date('2026-03-01'))
    assert.ok(a.distance > 0 && Number.isFinite(a.angle))
    assert.notEqual(a.angle, next.angle)
  }
})
test('Mars coverage gaps get matching optical brightness and retain the CTX source mask', () => {
  const field = json('globe-optical-tone')
  assert.equal(field.schema, 'mars-optical-tone/1')
  assert.equal(field.values.length, 8192)
  const primary = new Uint8ClampedArray([90, 90, 90, 255, 0, 0, 0, 0])
  const base = new Uint8ClampedArray([97, 85, 60, 255, 120, 92, 74, 255])
  const out = blendOpticalGap(primary, base, 2, 1, field)
  assert.equal(out.pixels[7], 255)
  assert.equal(out.sourceOpacityMask[0], 1)
  assert.deepEqual(Array.from(out.pixels.slice(0, 4)), [90, 90, 90, 255])
  assert.equal(out.pixels[4], out.pixels[6])
})
test('gallery discards duplicate or unrelated image URLs', () => {
  const entry = {
    data: [{ title: 'Titan', nasa_id: 'PIA1' }],
    links: [{ render: 'image', href: 'https://images-assets.nasa.gov/image/PIA1/PIA1~small.jpg' }],
  }
  assert.equal(photoResults([entry, entry]).length, 1)
  assert.equal(
    photoResults([{ ...entry, links: [{ render: 'image', href: 'https://example.org/image' }] }]).length,
    0,
  )
})
