import {
  PURPOSE_LABELS,
  SITE_URL,
  STATUS_LABELS,
  TYPE_LABELS,
  buildPropertyUrl,
  escapeHtml,
  formatBrl,
  isHttpUrl,
  slugifyText,
  supabaseSelect,
} from './_seo.js'

const NAV_LINKS = [
  { href: '/', label: 'Início' },
  { href: '/imoveis', label: 'Imóveis' },
  { href: '/lancamentos', label: 'Lançamentos' },
  { href: '/cidades', label: 'Cidades' },
  { href: '/parceiros', label: 'Parceiros' },
  { href: '/planos', label: 'Planos' },
  { href: '/sobre', label: 'Sobre' },
  { href: '/contato', label: 'Contato' },
]

function normalizeCompare(value = '') {
  return slugifyText(String(value).trim())
}

function renderLayout({ title, description, canonicalUrl, image, jsonLd, bodyHtml }) {
  const ogImage = image && isHttpUrl(image) ? image : `${SITE_URL}/logo-portal-litoraneo.jpg`
  const navHtml = NAV_LINKS.map(
    (l) => `<a href="${SITE_URL}${l.href}" style="margin-right:14px;color:#0b1f3c;text-decoration:none;font-weight:600;">${escapeHtml(l.label)}</a>`,
  ).join('')

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="icon" href="${SITE_URL}/favicon.ico" sizes="48x48" />
  <link rel="icon" type="image/png" sizes="48x48" href="${SITE_URL}/favicon-48x48.png" />
  <link rel="icon" type="image/png" sizes="96x96" href="${SITE_URL}/favicon-96x96.png" />
  <link rel="icon" type="image/png" sizes="144x144" href="${SITE_URL}/favicon-144x144.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="${SITE_URL}/pwa-icon-192.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="${SITE_URL}/apple-touch-icon.png" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <link rel="alternate" type="text/markdown" href="${SITE_URL}/llms.txt" title="Portal Litorâneo — Guia para IAs" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="pt_BR" />
  <meta property="og:site_name" content="Portal Litorâneo" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta property="og:image:alt" content="${escapeHtml(title)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  ${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''}
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;max-width:1040px;margin:0 auto;padding:24px;color:#0b1f3c;line-height:1.6;">
  <header style="border-bottom:1px solid #e2e8f0;padding-bottom:14px;margin-bottom:24px;">
    <a href="${SITE_URL}/" style="font-size:20px;font-weight:800;color:#0b1f3c;text-decoration:none;">Portal Litorâneo</a>
    <nav aria-label="Menu principal" style="margin-top:10px;font-size:14px;">${navHtml}</nav>
  </header>
  <main>${bodyHtml}</main>
  <footer style="border-top:1px solid #e2e8f0;margin-top:36px;padding-top:16px;font-size:13px;color:#475569;">
    <p><strong>Portal Litorâneo</strong> — Seu novo imóvel, pertinho de você! Imóveis à venda, locação e lançamentos no litoral brasileiro.</p>
    <p>
      <a href="${SITE_URL}/imoveis">Imóveis</a> ·
      <a href="${SITE_URL}/lancamentos">Lançamentos</a> ·
      <a href="${SITE_URL}/cidades">Cidades</a> ·
      <a href="${SITE_URL}/parceiros">Parceiros</a> ·
      <a href="${SITE_URL}/planos">Planos</a> ·
      <a href="${SITE_URL}/sobre">Sobre</a> ·
      <a href="${SITE_URL}/contato">Contato</a> ·
      <a href="${SITE_URL}/privacidade">Privacidade</a> ·
      <a href="${SITE_URL}/sitemap.xml">Sitemap</a>
    </p>
  </footer>
</body>
</html>`
}

function renderPropertyCard(p) {
  const url = buildPropertyUrl(p)
  const typeLabel = TYPE_LABELS[p.type] || p.type || 'Imóvel'
  const purposeLabel = PURPOSE_LABELS[p.purpose] || p.purpose || 'Venda'
  const statusLabel = STATUS_LABELS[p.status] || p.status || ''
  const priceText = `${formatBrl(p.price)}${p.purpose === 'locacao' ? '/mês' : ''}`
  const thumb = Array.isArray(p.images) ? p.images.find(isHttpUrl) : null
  const specs = [
    Number(p.area) > 0 ? `${p.area} m²` : '',
    Number(p.bedrooms) > 0 ? `${p.bedrooms} dorm.` : '',
    Number(p.suites) > 0 ? `${p.suites} suíte(s)` : '',
    Number(p.parking) > 0 ? `${p.parking} vaga(s)` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return `<article style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:14px;">
    ${thumb ? `<a href="${escapeHtml(url)}"><img src="${escapeHtml(thumb)}" alt="${escapeHtml(p.title)}" style="max-width:320px;width:100%;height:auto;border-radius:8px;display:block;margin-bottom:10px;" /></a>` : ''}
    <p style="font-size:12px;color:#ea580c;font-weight:700;margin:0 0 4px;">${escapeHtml(purposeLabel)} · ${escapeHtml(typeLabel)}${statusLabel ? ` · ${escapeHtml(statusLabel)}` : ''}</p>
    <h3 style="margin:0 0 6px;font-size:18px;"><a href="${escapeHtml(url)}" style="color:#0b1f3c;text-decoration:none;">${escapeHtml(p.title)}</a></h3>
    <p style="margin:0 0 6px;color:#475569;font-size:14px;">${escapeHtml(p.neighborhood)}, ${escapeHtml(p.city)}/${escapeHtml(p.state)}</p>
    <p style="margin:0 0 6px;font-size:18px;font-weight:800;">${escapeHtml(priceText)}</p>
    ${specs ? `<p style="margin:0 0 8px;font-size:13px;color:#334155;">${escapeHtml(specs)}</p>` : ''}
    <a href="${escapeHtml(url)}" style="font-size:13px;font-weight:700;color:#ea580c;">Ver detalhes do imóvel →</a>
  </article>`
}

function buildPropertyItemListJsonLd(properties, listName) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: listName,
    numberOfItems: properties.length,
    itemListElement: properties.slice(0, 50).map((p, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: buildPropertyUrl(p),
      name: `${p.title} — ${p.neighborhood}, ${p.city}/${p.state}`,
    })),
  }
}

export default async function handler(req, res) {
  const page = String(req.query?.page || 'home').trim().toLowerCase()

  const propertiesQuery =
    'select=id,code,title,description,type,purpose,status,price,condo_fee,area,bedrooms,suites,bathrooms,parking,city,neighborhood,state,images,features,updated_at,created_at&order=updated_at.desc&limit=200'

  let html = ''

  if (page === 'home') {
    const [settingsRows, properties] = await Promise.all([
      supabaseSelect('platform_settings', 'select=data&id=eq.default&limit=1').catch(() => []),
      supabaseSelect('properties', propertiesQuery).catch(() => []),
    ])
    const settings = settingsRows[0]?.data || {}
    const cities = Array.from(new Set(properties.map((p) => p.city).filter(Boolean))).sort((a, b) =>
      String(a).localeCompare(String(b), 'pt-BR'),
    )
    const canonicalUrl = `${SITE_URL}/`
    const title = 'Portal Litorâneo — Seu novo imóvel, pertinho de você!'
    const description =
      cities.length > 0
        ? `Imóveis à venda, locação e lançamentos no litoral brasileiro, incluindo ${cities.slice(0, 6).join(', ')} no Portal Litorâneo. Atendimento direto com corretores e imobiliárias parceiras.`
        : 'Portal Litorâneo — Imóveis à venda, locação e lançamentos em Santos, Praia Grande, Cubatão, Guarujá, Balneário Camboriú, Florianópolis e todo o litoral brasileiro.'

    const jsonLd = [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'Portal Litorâneo',
        url: SITE_URL,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${SITE_URL}/imoveis?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'RealEstateAgent',
        name: settings.platformName || 'Portal Litorâneo',
        url: SITE_URL,
        logo: `${SITE_URL}/logo-portal-litoraneo.jpg`,
        ...(settings.supportEmail ? { email: settings.supportEmail } : {}),
        ...(settings.supportPhone ? { telephone: settings.supportPhone } : {}),
        areaServed: cities.length > 0 ? cities : ['Praia Grande', 'Santos', 'Guarujá', 'Balneário Camboriú'],
      },
      ...(properties.length > 0 ? [buildPropertyItemListJsonLd(properties, 'Imóveis em destaque no Portal Litorâneo')] : []),
    ]

    const cityLinksHtml = cities
      .map(
        (city) =>
          `<a href="${SITE_URL}/imoveis?cidade=${encodeURIComponent(city)}" style="display:inline-block;margin:0 8px 8px 0;padding:6px 12px;border:1px solid #cbd5e1;border-radius:999px;color:#0b1f3c;text-decoration:none;font-size:14px;">Imóveis em ${escapeHtml(city)}</a>`,
      )
      .join('')

    const bodyHtml = `
      <section>
        <h1>Portal Litorâneo — Seu novo imóvel, pertinho de você!</h1>
        <p>${escapeHtml(description)}</p>
        <p><a href="${SITE_URL}/imoveis">Explorar todos os imóveis (${properties.length})</a> · <a href="${SITE_URL}/lancamentos">Ver lançamentos</a> · <a href="${SITE_URL}/planos">Planos para corretores e imobiliárias</a></p>
      </section>
      ${cities.length > 0 ? `<section style="margin-top:24px;"><h2>Cidades com imóveis publicados</h2><div>${cityLinksHtml}</div></section>` : ''}
      <section style="margin-top:24px;">
        <h2>Imóveis recentes no litoral (${properties.length})</h2>
        ${properties.length > 0 ? properties.map(renderPropertyCard).join('') : `<p>Explore o catálogo atualizado em <a href="${SITE_URL}/imoveis">Imóveis no Portal Litorâneo</a>.</p>`}
      </section>
    `
    html = renderLayout({ title, description, canonicalUrl, jsonLd, bodyHtml })
  } else if (page === 'imoveis') {
    const rawCity = String(req.query?.cidade || '').trim()
    const rawNeighborhood = String(req.query?.bairro || '').trim()
    const allProperties = await supabaseSelect('properties', propertiesQuery).catch(() => [])

    const filtered = allProperties.filter((p) => {
      if (rawCity && normalizeCompare(p.city) !== normalizeCompare(rawCity)) return false
      if (rawNeighborhood && normalizeCompare(p.neighborhood) !== normalizeCompare(rawNeighborhood)) return false
      return true
    })

    const queryParts = []
    if (rawCity) queryParts.push(`cidade=${encodeURIComponent(rawCity)}`)
    if (rawNeighborhood) queryParts.push(`bairro=${encodeURIComponent(rawNeighborhood)}`)
    const canonicalUrl = `${SITE_URL}/imoveis${queryParts.length > 0 ? `?${queryParts.join('&')}` : ''}`

    const locationLabel = [rawNeighborhood, rawCity].filter(Boolean).join(', ')
    const title = locationLabel
      ? `Imóveis à venda e locação em ${locationLabel} | Portal Litorâneo`
      : 'Imóveis à Venda, Locação e Lançamentos no Litoral | Portal Litorâneo'
    const description = locationLabel
      ? `Encontre ${filtered.length} imóvel(is) em ${locationLabel} no Portal Litorâneo. Apartamentos, casas, coberturas e lançamentos com contato direto pelo WhatsApp.`
      : `Explore ${allProperties.length} imóveis à venda, locação e lançamentos no litoral brasileiro no Portal Litorâneo. Filtre por cidade, bairro, preço e quartos.`

    const cities = Array.from(new Set(allProperties.map((p) => p.city).filter(Boolean))).sort((a, b) =>
      String(a).localeCompare(String(b), 'pt-BR'),
    )
    const neighborhoodsInCity = rawCity
      ? Array.from(
          new Set(
            allProperties
              .filter((p) => normalizeCompare(p.city) === normalizeCompare(rawCity))
              .map((p) => p.neighborhood)
              .filter(Boolean),
          ),
        ).sort((a, b) => String(a).localeCompare(String(b), 'pt-BR'))
      : []

    const breadcrumbs = [
      { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE_URL}/` },
      { '@type': 'ListItem', position: 2, name: 'Imóveis', item: `${SITE_URL}/imoveis` },
    ]
    if (rawCity) {
      breadcrumbs.push({
        '@type': 'ListItem',
        position: 3,
        name: rawCity,
        item: `${SITE_URL}/imoveis?cidade=${encodeURIComponent(rawCity)}`,
      })
    }
    if (rawCity && rawNeighborhood) {
      breadcrumbs.push({
        '@type': 'ListItem',
        position: 4,
        name: rawNeighborhood,
        item: canonicalUrl,
      })
    }

    const jsonLd = [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        description,
        url: canonicalUrl,
      },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: breadcrumbs },
      ...(filtered.length > 0 ? [buildPropertyItemListJsonLd(filtered, title)] : []),
    ]

    const listToShow = filtered.length > 0 ? filtered : allProperties
    const bodyHtml = `
      <h1>${escapeHtml(locationLabel ? `Imóveis em ${locationLabel}` : 'Imóveis no litoral brasileiro')}</h1>
      <p>${escapeHtml(description)}</p>
      ${
        neighborhoodsInCity.length > 0
          ? `<section style="margin:16px 0;"><h2>Bairros em ${escapeHtml(rawCity)}</h2><p>${neighborhoodsInCity
              .map(
                (b) =>
                  `<a href="${SITE_URL}/imoveis?cidade=${encodeURIComponent(rawCity)}&amp;bairro=${encodeURIComponent(b)}" style="margin-right:10px;">${escapeHtml(b)}</a>`,
              )
              .join('')}</p></section>`
          : ''
      }
      <section style="margin-top:20px;">
        <h2>${filtered.length > 0 ? `Resultados encontrados (${filtered.length})` : `Outros imóveis disponíveis (${allProperties.length})`}</h2>
        ${listToShow.map(renderPropertyCard).join('')}
      </section>
      ${
        cities.length > 0
          ? `<section style="margin-top:24px;"><h2>Explorar por cidade</h2><p>${cities
              .map((c) => `<a href="${SITE_URL}/imoveis?cidade=${encodeURIComponent(c)}" style="margin-right:10px;">${escapeHtml(c)}</a>`)
              .join('')}</p></section>`
          : ''
      }
    `
    html = renderLayout({ title, description, canonicalUrl, jsonLd, bodyHtml })
  } else if (page === 'lancamentos') {
    const [developments, properties] = await Promise.all([
      supabaseSelect('developments', 'select=id,name,city,neighborhood,state,status,delivery_date,description&order=created_at.desc&limit=100').catch(
        () => [],
      ),
      supabaseSelect('properties', `${propertiesQuery}&or=(purpose.eq.lancamento,status.eq.lancamento)`).catch(() => []),
    ])
    const canonicalUrl = `${SITE_URL}/lancamentos`
    const title = 'Lançamentos e Empreendimentos no Litoral | Portal Litorâneo'
    const description =
      'Conheça os lançamentos imobiliários, empreendimentos em obras e prontos para morar publicados no Portal Litorâneo.'
    const jsonLd = [
      { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description, url: canonicalUrl },
      ...(properties.length > 0 ? [buildPropertyItemListJsonLd(properties, 'Lançamentos imobiliários')] : []),
    ]
    const bodyHtml = `
      <h1>Lançamentos e Empreendimentos</h1>
      <p>${escapeHtml(description)}</p>
      ${
        developments.length > 0
          ? `<section><h2>Empreendimentos (${developments.length})</h2><ul>${developments
              .map(
                (d) =>
                  `<li><strong>${escapeHtml(d.name)}</strong> — ${escapeHtml(d.neighborhood || '')}${d.city ? `, ${escapeHtml(d.city)}/${escapeHtml(d.state || '')}` : ''}${d.description ? `<br/>${escapeHtml(String(d.description).slice(0, 220))}` : ''}</li>`,
              )
              .join('')}</ul></section>`
          : ''
      }
      ${
        properties.length > 0
          ? `<section style="margin-top:20px;"><h2>Unidades em lançamento (${properties.length})</h2>${properties.map(renderPropertyCard).join('')}</section>`
          : `<p>Confira também todos os <a href="${SITE_URL}/imoveis">imóveis disponíveis no Portal Litorâneo</a>.</p>`
      }
    `
    html = renderLayout({ title, description, canonicalUrl, jsonLd, bodyHtml })
  } else if (page === 'cidades') {
    const properties = await supabaseSelect('properties', propertiesQuery).catch(() => [])
    const byCity = new Map()
    for (const p of properties) {
      if (!p.city) continue
      const key = String(p.city).trim()
      if (!byCity.has(key)) byCity.set(key, { state: p.state || '', count: 0, neighborhoods: new Set() })
      const entry = byCity.get(key)
      entry.count += 1
      if (p.neighborhood) entry.neighborhoods.add(String(p.neighborhood).trim())
    }
    const sortedCities = Array.from(byCity.entries()).sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0], 'pt-BR'))
    const canonicalUrl = `${SITE_URL}/cidades`
    const title = 'Cidades e Bairros com Imóveis no Litoral | Portal Litorâneo'
    const description =
      'Navegue por todas as cidades e bairros do litoral brasileiro com imóveis à venda, locação e lançamentos no Portal Litorâneo.'
    const jsonLd = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description, url: canonicalUrl }
    const bodyHtml = `
      <h1>Cidades e Bairros com Imóveis</h1>
      <p>${escapeHtml(description)}</p>
      ${sortedCities
        .map(
          ([city, info]) => `<section style="margin:18px 0;padding:14px;border:1px solid #e2e8f0;border-radius:10px;">
            <h2 style="margin:0 0 6px;"><a href="${SITE_URL}/imoveis?cidade=${encodeURIComponent(city)}">${escapeHtml(city)}${info.state ? `/${escapeHtml(info.state)}` : ''} (${info.count} imóveis)</a></h2>
            <p style="margin:0;">${Array.from(info.neighborhoods)
              .sort((a, b) => a.localeCompare(b, 'pt-BR'))
              .map(
                (b) =>
                  `<a href="${SITE_URL}/imoveis?cidade=${encodeURIComponent(city)}&amp;bairro=${encodeURIComponent(b)}" style="margin-right:10px;">${escapeHtml(b)}</a>`,
              )
              .join('')}</p>
          </section>`,
        )
        .join('')}
    `
    html = renderLayout({ title, description, canonicalUrl, jsonLd, bodyHtml })
  } else if (page === 'planos') {
    const plans = await supabaseSelect(
      'plans',
      'select=id,name,description,price_monthly,price_yearly,users,property_limit,photo_limit,trial_days,features&status=eq.active&order=sort_order.asc',
    ).catch(() => [])
    const canonicalUrl = `${SITE_URL}/planos`
    const title = 'Planos para Corretores e Imobiliárias | Portal Litorâneo'
    const description =
      'Conheça os planos do Portal Litorâneo para corretores autônomos, imobiliárias e construtoras. Comece grátis ou teste os planos profissionais.'
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url: canonicalUrl,
    }
    const bodyHtml = `
      <h1>Planos para Corretores e Imobiliárias</h1>
      <p>${escapeHtml(description)}</p>
      ${plans
        .map((plan) => {
          const priceStr = Number(plan.price_monthly) === 0 ? 'Gratuito' : `${formatBrl(plan.price_monthly)}/mês`
          const feats = Array.isArray(plan.features) ? plan.features : []
          return `<article style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:14px;">
            <h2>${escapeHtml(plan.name)} — ${escapeHtml(priceStr)}</h2>
            ${plan.description ? `<p>${escapeHtml(plan.description)}</p>` : ''}
            <ul>
              <li>Até ${escapeHtml(plan.property_limit)} imóveis publicados</li>
              <li>Até ${escapeHtml(plan.photo_limit)} fotos por imóvel</li>
              ${Number(plan.users) > 1 ? `<li>Até ${escapeHtml(plan.users)} usuários na equipe</li>` : ''}
              ${Number(plan.trial_days) > 0 && Number(plan.price_monthly) > 0 ? `<li>${escapeHtml(plan.trial_days)} dias de teste grátis</li>` : ''}
              ${feats.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
            </ul>
          </article>`
        })
        .join('')}
    `
    html = renderLayout({ title, description, canonicalUrl, jsonLd, bodyHtml })
  } else if (page === 'parceiros') {
    const [companies, builders] = await Promise.all([
      supabaseSelect('companies', 'select=id,name,city,state,phone&status=eq.active&order=name.asc&limit=100').catch(() => []),
      supabaseSelect('builders', 'select=id,name,city,state&status=eq.active&order=name.asc&limit=100').catch(() => []),
    ])
    const canonicalUrl = `${SITE_URL}/parceiros`
    const title = 'Parceiros — Imobiliárias e Construtoras | Portal Litorâneo'
    const description =
      'Conheça as imobiliárias e construtoras parceiras que publicam imóveis, lançamentos e tabelas no Portal Litorâneo.'
    const jsonLd = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description, url: canonicalUrl }
    const bodyHtml = `
      <h1>Imobiliárias e Construtoras Parceiras</h1>
      <p>${escapeHtml(description)}</p>
      ${
        companies.length > 0
          ? `<section><h2>Imobiliárias (${companies.length})</h2><ul>${companies
              .map((c) => `<li><strong>${escapeHtml(c.name)}</strong>${c.city ? ` — ${escapeHtml(c.city)}/${escapeHtml(c.state || '')}` : ''}</li>`)
              .join('')}</ul></section>`
          : ''
      }
      ${
        builders.length > 0
          ? `<section><h2>Construtoras (${builders.length})</h2><ul>${builders
              .map((b) => `<li><strong>${escapeHtml(b.name)}</strong>${b.city ? ` — ${escapeHtml(b.city)}/${escapeHtml(b.state || '')}` : ''}</li>`)
              .join('')}</ul></section>`
          : ''
      }
    `
    html = renderLayout({ title, description, canonicalUrl, jsonLd, bodyHtml })
  } else if (page === 'sobre') {
    const settingsRows = await supabaseSelect('platform_settings', 'select=data&id=eq.default&limit=1').catch(() => [])
    const settings = settingsRows[0]?.data || {}
    const canonicalUrl = `${SITE_URL}/sobre`
    const title = 'Sobre | Portal Litorâneo'
    const description =
      settings.aboutLead ||
      'Portal Litorâneo — Seu novo imóvel, pertinho de você! Plataforma imobiliária dedicada a conectar compradores, corretores e imobiliárias em todo o litoral brasileiro.'
    const jsonLd = { '@context': 'https://schema.org', '@type': 'AboutPage', name: title, description, url: canonicalUrl }
    const bodyHtml = `
      <h1>Sobre o Portal Litorâneo</h1>
      <p>${escapeHtml(description)}</p>
      <p>Nosso objetivo é centralizar imóveis à venda, locação e lançamentos no litoral brasileiro com busca rápida, ficha completa e contato direto com corretores e imobiliárias parceiras.</p>
      <p><a href="${SITE_URL}/imoveis">Ver imóveis disponíveis</a> · <a href="${SITE_URL}/planos">Conhecer planos</a> · <a href="${SITE_URL}/contato">Fale conosco</a></p>
    `
    html = renderLayout({ title, description, canonicalUrl, jsonLd, bodyHtml })
  } else if (page === 'contato') {
    const settingsRows = await supabaseSelect('platform_settings', 'select=data&id=eq.default&limit=1').catch(() => [])
    const settings = settingsRows[0]?.data || {}
    const canonicalUrl = `${SITE_URL}/contato`
    const title = 'Contato | Portal Litorâneo'
    const description =
      'Fale com a equipe do Portal Litorâneo para atendimento imobiliário, parcerias ou contratação de banners publicitários em todo o litoral brasileiro.'
    const jsonLd = { '@context': 'https://schema.org', '@type': 'ContactPage', name: title, description, url: canonicalUrl }
    const bodyHtml = `
      <h1>Fale com o Portal Litorâneo</h1>
      <p>${escapeHtml(description)}</p>
      <ul>
        ${settings.supportEmail ? `<li><strong>E-mail:</strong> ${escapeHtml(settings.supportEmail)}</li>` : ''}
        ${settings.supportPhone ? `<li><strong>WhatsApp / Telefone:</strong> ${escapeHtml(settings.supportPhone)}</li>` : ''}
      </ul>
    `
    html = renderLayout({ title, description, canonicalUrl, jsonLd, bodyHtml })
  } else if (page === 'privacidade') {
    const canonicalUrl = `${SITE_URL}/privacidade`
    const title = 'Política de Privacidade e Proteção de Dados (LGPD) | Portal Litorâneo'
    const description =
      'Saiba como o Portal Litorâneo coleta, protege e trata dados pessoais em conformidade com a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018).'
    const jsonLd = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url: canonicalUrl }
    const bodyHtml = `
      <h1>Política de Privacidade e Proteção de Dados (LGPD)</h1>
      <p>${escapeHtml(description)}</p>
      <p>O Portal Litorâneo adota boas práticas de segurança, controle de acesso e transparência no tratamento de dados pessoais conforme a Lei nº 13.709/2018 (LGPD).</p>
    `
    html = renderLayout({ title, description, canonicalUrl, jsonLd, bodyHtml })
  } else {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    return res.status(404).send('<h1>Página não encontrada</h1>')
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
  res.status(200).send(html)
}
