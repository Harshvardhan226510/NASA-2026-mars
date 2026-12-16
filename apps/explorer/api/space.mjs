// Fixed NOAA endpoints only. Never proxy user-supplied URLs.
const base = 'https://services.swpc.noaa.gov/products/summary/'
async function read(name) {
  const r = await fetch(base + name + '.json', { signal: AbortSignal.timeout(8500), redirect: 'error' })
  if (!r.ok) throw Error()
  const [v] = await r.json()
  if (!Number.isFinite(Date.parse(v.time_tag))) throw Error()
  return v
}
export default async function space(req, res) {
  if (req.method !== 'GET') return res.status(405).end()
  const [mag, wind] = await Promise.all([
    read('solar-wind-mag-field').catch(() => null),
    read('solar-wind-speed').catch(() => null),
  ])
  const result = {}
  if (
    Number.isFinite(mag?.bt) &&
    mag.bt >= 0 &&
    Number.isFinite(mag.bz_gsm) &&
    Math.abs(mag.bz_gsm) <= mag.bt + 1
  )
    result.field = { strength: mag.bt, bz: mag.bz_gsm, time: mag.time_tag }
  if (Number.isFinite(wind?.proton_speed) && wind.proton_speed > 0)
    result.wind = { speed: wind.proton_speed, time: wind.time_tag }
  if (!result.field && !result.wind) return res.status(503).end()
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60')
  res.status(200).json(result)
}
