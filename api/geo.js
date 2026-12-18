export default function handler(req, res) {
  const rawCity = req.headers['x-vercel-ip-city'] || ''
  const rawRegion = req.headers['x-vercel-ip-country-region'] || ''
  const rawCountry = req.headers['x-vercel-ip-country'] || ''

  let city = ''
  try {
    city = decodeURIComponent(String(rawCity)).trim()
  } catch {
    city = String(rawCity).trim()
  }

  const state = String(rawRegion).trim().toUpperCase()
  const country = String(rawCountry).trim().toUpperCase()

  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.status(200).json({
    city: city || null,
    state: state || null,
    country: country || null,
    source: city ? 'vercel_ip' : 'unknown',
  })
}
