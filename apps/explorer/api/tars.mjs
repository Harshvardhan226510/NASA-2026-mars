import { answer } from '../lib/retrieve.js'
import { readFileSync } from 'node:fs'
import { byId, feature } from '../lib/system.js'
const worlds = new Map()
function locations(body) {
  if (!body || body === 'mars') return features()
  if (!Object.hasOwn(byId, body) || !byId[body].features.length) return []
  if (!worlds.has(body)) {
    const entries = JSON.parse(readFileSync('public/system/' + body + '.json', 'utf8'))
    worlds.set(
      body,
      entries.map((r) => feature(body, r)),
    )
  }
  return worlds.get(body)
}
let catalogue
function features() {
  if (!catalogue) catalogue = JSON.parse(readFileSync('public/mars-gazetteer.json', 'utf8')).features
  return catalogue
}
const requests = new Map()
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST required' })
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return res.status(415).end()
  if (
    req.headers.origin &&
    req.headers.origin !== 'https://' + req.headers.host &&
    req.headers.origin !== 'http://' + req.headers.host
  )
    return res.status(403).end()
  const question = req.body?.question
  if (typeof question !== 'string' || !question.trim() || question.length > 420)
    return res.status(400).json({ error: 'Check your question.' })
  const ip = req.headers['x-real-ip'] || req.socket?.remoteAddress
  const now = Date.now()
  for (const [key, slot] of requests) if (slot.expires < now) requests.delete(key)
  const slot = requests.get(ip) || { expires: now + 60000, count: 0 }
  requests.set(ip, slot)
  if (++slot.count > 12) return res.status(429).json({ error: 'Try again in a minute.' })
  return res.status(200).json(
    await answer(question, {
      sites: locations(req.body.body),
      body: req.body.body,
      key: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL || undefined,
    }),
  )
}
