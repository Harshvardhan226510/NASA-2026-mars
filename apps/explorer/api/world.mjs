import { tileURL } from '../lib/products.js'
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end()
  const { id, z, x, y } = req.query
  if (typeof id !== 'string' || ![z, x, y].every((n) => typeof n === 'string' && /^\d{1,4}$/.test(n)))
    return res.status(400).end()
  const url = tileURL(id, +z, +x, +y)
  if (!url) return res.status(400).end()
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(12500), redirect: 'error' })
    const type = r.headers.get('content-type')?.split(';')[0]
    if (!r.ok || !['image/jpeg', 'image/png'].includes(type))
      return res.status(r.status === 404 ? 404 : 502).end()
    const bytes = Buffer.from(await r.arrayBuffer())
    if (bytes.length > 1500000 || bytes.length < 64) return res.status(502).end()
    res.setHeader('Content-Type', type)
    res.setHeader(
      'Cache-Control',
      'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=604800',
    )
    res.status(200).end(bytes)
  } catch {
    res.status(503).end()
  }
}
