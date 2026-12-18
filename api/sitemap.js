import { SITE_URL, buildPropertyUrl, escapeXml, isHttpUrl, supabaseSelect } from './_seo.js'

const STATIC_PAGES = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/imoveis', changefreq: 'daily', priority: '0.95' },
  { path: '/lancamentos', changefreq: 'daily', priority: '0.9' },
  { path: '/parceiros', changefreq: 'weekly', priority: '0.8' },
  { path: '/planos', changefreq: 'weekly', priority: '0.9' },
  { path: '/cidades', changefreq: 'daily', priority: '0.9' },
  { path: '/sobre', changefreq: 'weekly', priority: '0.8' },
  { path: '/contato', changefreq: 'monthly', priority: '0.8' },
  { path: '/privacidade', changefreq: 'monthly', priority: '0.5' },
]

const CORE_CITIES = [
  'Santos',
  'Praia Grande',
  'Cubatão',
  'Guarujá',
  'São Vicente',
  'Balneário Camboriú',
  'Florianópolis',
  'Itapema',
  'Porto Belo',
  'Itajaí',
]

export default async function handler(_req, res) {
  const properties = await supabaseSelect(
    'properties',
    'select=id,code,title,type,purpose,bedrooms,city,neighborhood,state,images,updated_at,created_at&order=updated_at.desc&limit=5000',
  ).catch(() => [])

  const today = new Date().toISOString().slice(0, 10)
  const urls = []
  const seenLocs = new Set()

  const pushUrl = ({ loc, lastmod, changefreq, priority, images = [] }) => {
    if (seenLocs.has(loc)) return
    seenLocs.add(loc)
    const imgXml = images
      .filter(isHttpUrl)
      .slice(0, 5)
      .map(
        (img) =>
          `\n    <image:image>\n      <image:loc>${escapeXml(img)}</image:loc>\n    </image:image>`,
      )
      .join('')
    urls.push(
      `  <url>\n    <loc>${escapeXml(loc)}</loc>${lastmod ? `\n    <lastmod>${escapeXml(lastmod)}</lastmod>` : ''}\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>${imgXml}\n  </url>`,
    )
  }

  // 1. Páginas públicas institucionais e vitrine
  for (const page of STATIC_PAGES) {
    pushUrl({
      loc: `${SITE_URL}${page.path}`,
      lastmod: today,
      changefreq: page.changefreq,
      priority: page.priority,
    })
  }

  // 2. Cidades principais + todas as cidades e bairros que possuem imóveis reais publicados
  const citySet = new Set(CORE_CITIES)
  const neighborhoodPairs = new Set()

  for (const p of properties) {
    if (p.city) citySet.add(String(p.city).trim())
    if (p.city && p.neighborhood) {
      neighborhoodPairs.add(`${String(p.city).trim()}||${String(p.neighborhood).trim()}`)
    }
  }

  for (const city of citySet) {
    pushUrl({
      loc: `${SITE_URL}/imoveis?cidade=${encodeURIComponent(city)}`,
      lastmod: today,
      changefreq: 'daily',
      priority: '0.85',
    })
  }

  for (const pair of neighborhoodPairs) {
    const [city, neighborhood] = pair.split('||')
    pushUrl({
      loc: `${SITE_URL}/imoveis?cidade=${encodeURIComponent(city)}&bairro=${encodeURIComponent(neighborhood)}`,
      lastmod: today,
      changefreq: 'daily',
      priority: '0.8',
    })
  }

  // 3. Cada imóvel publicado com URL amigável (slug SEO) + Google Image Sitemap
  for (const p of properties) {
    const lastmod = String(p.updated_at || p.created_at || today).slice(0, 10)
    pushUrl({
      loc: buildPropertyUrl(p),
      lastmod,
      changefreq: 'daily',
      priority: '0.9',
      images: Array.isArray(p.images) ? p.images : [],
    })
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`

  res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
  res.status(200).send(xml)
}
