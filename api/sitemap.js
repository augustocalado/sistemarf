import { SITE_URL, buildPropertyUrl, escapeXml, isHttpUrl, supabaseSelect } from './_seo.js'

const STATIC_PAGES = [
  { path: '/', changefreq: 'daily', priority: '1.0', dynamicLastmod: true },
  { path: '/imoveis', changefreq: 'daily', priority: '0.95', dynamicLastmod: true },
  { path: '/lancamentos', changefreq: 'daily', priority: '0.9', dynamicLastmod: true },
  { path: '/cidades', changefreq: 'daily', priority: '0.9', dynamicLastmod: true },
  { path: '/planos', changefreq: 'weekly', priority: '0.85', dynamicLastmod: false },
  { path: '/parceiros', changefreq: 'weekly', priority: '0.8', dynamicLastmod: false },
  { path: '/sobre', changefreq: 'monthly', priority: '0.7', dynamicLastmod: false },
  { path: '/contato', changefreq: 'monthly', priority: '0.7', dynamicLastmod: false },
  { path: '/privacidade', changefreq: 'yearly', priority: '0.4', dynamicLastmod: false },
]

export default async function handler(_req, res) {
  const properties = await supabaseSelect(
    'properties',
    'select=id,code,title,type,purpose,bedrooms,city,neighborhood,state,images,updated_at,created_at&order=updated_at.desc&limit=5000',
  ).catch(() => [])

  const latestCatalogDate =
    properties.length > 0
      ? String(properties[0].updated_at || properties[0].created_at || new Date().toISOString()).slice(0, 10)
      : new Date().toISOString().slice(0, 10)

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
      lastmod: page.dynamicLastmod ? latestCatalogDate : undefined,
      changefreq: page.changefreq,
      priority: page.priority,
    })
  }

  // 2. Apenas cidades e bairros que realmente possuem imóveis publicados (evita páginas vazias/duplicadas no Google)
  const cityLastmod = new Map()
  const neighborhoodLastmod = new Map()

  for (const p of properties) {
    const pDate = String(p.updated_at || p.created_at || latestCatalogDate).slice(0, 10)
    const city = p.city ? String(p.city).trim() : ''
    const neighborhood = p.neighborhood ? String(p.neighborhood).trim() : ''
    if (city) {
      const prev = cityLastmod.get(city)
      if (!prev || pDate > prev) cityLastmod.set(city, pDate)
    }
    if (city && neighborhood) {
      const key = `${city}||${neighborhood}`
      const prev = neighborhoodLastmod.get(key)
      if (!prev || pDate > prev) neighborhoodLastmod.set(key, pDate)
    }
  }

  for (const [city, lastmod] of cityLastmod.entries()) {
    pushUrl({
      loc: `${SITE_URL}/imoveis?cidade=${encodeURIComponent(city)}`,
      lastmod,
      changefreq: 'daily',
      priority: '0.85',
    })
  }

  for (const [pair, lastmod] of neighborhoodLastmod.entries()) {
    const [city, neighborhood] = pair.split('||')
    pushUrl({
      loc: `${SITE_URL}/imoveis?cidade=${encodeURIComponent(city)}&bairro=${encodeURIComponent(neighborhood)}`,
      lastmod,
      changefreq: 'daily',
      priority: '0.8',
    })
  }

  // 3. Cada imóvel publicado com URL amigável (slug SEO) + Google Image Sitemap
  for (const p of properties) {
    const lastmod = String(p.updated_at || p.created_at || latestCatalogDate).slice(0, 10)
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
