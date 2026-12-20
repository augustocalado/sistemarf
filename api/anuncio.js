import {
  PURPOSE_LABELS,
  SCHEMA_TYPE_MAP,
  SITE_URL,
  STATUS_LABELS,
  TYPE_LABELS,
  buildPropertyUrl,
  escapeHtml,
  extractIdFromSlug,
  formatBrl,
  isHttpUrl,
  supabaseSelect,
} from './_seo.js'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function handler(req, res) {
  const rawSlug = String(req.query?.slug || '').trim()
  const id = extractIdFromSlug(rawSlug)

  if (!id || !UUID_REGEX.test(id)) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    return res.status(404).send(renderNotFound())
  }

  // Consulta via chave pública (respeita 100% RLS — nunca lê property_private_details!)
  const rows = await supabaseSelect(
    'properties',
    `select=id,code,title,description,type,purpose,status,price,condo_fee,area,bedrooms,suites,bathrooms,parking,city,neighborhood,state,images,features,pdf_url,advertiser_whatsapp,created_by_user_id,company_id,builder_id,created_at,updated_at&id=eq.${encodeURIComponent(id)}&limit=1`,
  ).catch(() => [])

  const property = rows[0]
  if (!property) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    return res.status(404).send(renderNotFound())
  }

  // Carrega nome público da construtora, do anunciante e imóveis relacionados na mesma cidade
  const [builderRows, userRows, companyRows, relatedRows] = await Promise.all([
    property.builder_id
      ? supabaseSelect('builders', `select=name&id=eq.${encodeURIComponent(property.builder_id)}&limit=1`).catch(() => [])
      : Promise.resolve([]),
    property.created_by_user_id
      ? supabaseSelect('users', `select=name,phone,role&id=eq.${encodeURIComponent(property.created_by_user_id)}&limit=1`).catch(() => [])
      : Promise.resolve([]),
    property.company_id
      ? supabaseSelect('companies', `select=name,phone&id=eq.${encodeURIComponent(property.company_id)}&limit=1`).catch(() => [])
      : Promise.resolve([]),
    property.city
      ? supabaseSelect(
          'properties',
          `select=id,code,title,type,purpose,bedrooms,city,neighborhood,state,price&city=eq.${encodeURIComponent(property.city)}&id=neq.${encodeURIComponent(property.id)}&order=updated_at.desc&limit=8`,
        ).catch(() => [])
      : Promise.resolve([]),
  ])

  const builderName = builderRows[0]?.name || ''
  const company = companyRows[0]
  const creator = userRows[0]
  const advertiserName =
    creator?.role === 'company' ? company?.name || creator?.name || 'Portal Litorâneo' : creator?.name || company?.name || 'Portal Litorâneo'
  const advertiserPhone = property.advertiser_whatsapp || company?.phone || creator?.phone || ''

  const canonicalUrl = buildPropertyUrl(property)
  const typeLabel = TYPE_LABELS[property.type] || property.type
  const purposeLabel = PURPOSE_LABELS[property.purpose] || property.purpose
  const statusLabel = STATUS_LABELS[property.status] || property.status
  const priceText = `${formatBrl(property.price)}${property.purpose === 'locacao' ? '/mês' : ''}`
  const features = Array.isArray(property.features) ? property.features : []
  const httpImages = (Array.isArray(property.images) ? property.images : []).filter(isHttpUrl)
  const primaryImage = httpImages[0] || `${SITE_URL}/logo-portal-litoraneo.jpg`

  const pageTitle = `${property.title} em ${property.neighborhood}, ${property.city}/${property.state} | Portal Litorâneo`
  const description = [
    `${purposeLabel} · ${typeLabel} em ${property.neighborhood}, ${property.city}/${property.state}.`,
    `${priceText}, ${property.area} m²${Number(property.bedrooms) > 0 ? `, ${property.bedrooms} dormitório(s)` : ''}${Number(property.suites) > 0 ? `, ${property.suites} suíte(s)` : ''}${Number(property.parking) > 0 ? `, ${property.parking} vaga(s)` : ''}.`,
    features.length > 0 ? `Comodidades: ${features.slice(0, 6).join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ')

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': ['RealEstateListing', SCHEMA_TYPE_MAP[property.type] || 'Residence'],
      '@id': canonicalUrl,
      url: canonicalUrl,
      name: property.title,
      description: property.description || description,
      sku: property.code,
      datePosted: property.created_at,
      dateModified: property.updated_at,
      image: httpImages.length > 0 ? httpImages : [primaryImage],
      floorSize: {
        '@type': 'QuantitativeValue',
        value: Number(property.area) || 0,
        unitCode: 'MTK',
      },
      ...(Number(property.bedrooms) > 0
        ? { numberOfBedrooms: Number(property.bedrooms), numberOfRooms: Number(property.bedrooms) }
        : {}),
      ...(Number(property.bathrooms) > 0 ? { numberOfBathroomsTotal: Number(property.bathrooms) } : {}),
      address: {
        '@type': 'PostalAddress',
        addressLocality: property.city,
        addressRegion: property.state,
        addressCountry: 'BR',
        ...(property.neighborhood ? { streetAddress: property.neighborhood } : {}),
      },
      ...(features.length > 0
        ? {
            amenityFeature: features.map((feat) => ({
              '@type': 'LocationFeatureSpecification',
              name: feat,
              value: true,
            })),
          }
        : {}),
      offers: {
        '@type': 'Offer',
        url: canonicalUrl,
        price: Number(property.price) || 0,
        priceCurrency: 'BRL',
        availability:
          property.status === 'disponivel' || property.status === 'lancamento'
            ? 'https://schema.org/InStock'
            : property.status === 'reservado'
              ? 'https://schema.org/LimitedAvailability'
              : 'https://schema.org/SoldOut',
        businessFunction:
          property.purpose === 'locacao'
            ? 'http://purl.org/goodrelations/v1#LeaseOut'
            : 'http://purl.org/goodrelations/v1#Sell',
        seller: {
          '@type': 'RealEstateAgent',
          name: advertiserName,
          ...(advertiserPhone ? { telephone: advertiserPhone } : {}),
        },
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Imóveis', item: `${SITE_URL}/imoveis` },
        {
          '@type': 'ListItem',
          position: 3,
          name: property.city,
          item: `${SITE_URL}/imoveis?cidade=${encodeURIComponent(property.city)}`,
        },
        {
          '@type': 'ListItem',
          position: 4,
          name: property.neighborhood,
          item: `${SITE_URL}/imoveis?cidade=${encodeURIComponent(property.city)}&bairro=${encodeURIComponent(property.neighborhood)}`,
        },
        { '@type': 'ListItem', position: 5, name: property.title, item: canonicalUrl },
      ],
    },
  ]

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="icon" href="${SITE_URL}/favicon.ico" sizes="48x48" />
  <link rel="icon" type="image/png" sizes="48x48" href="${SITE_URL}/favicon-48x48.png" />
  <link rel="icon" type="image/png" sizes="96x96" href="${SITE_URL}/favicon-96x96.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="${SITE_URL}/pwa-icon-192.png" />
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="pt_BR" />
  <meta property="og:site_name" content="Portal Litorâneo" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${escapeHtml(primaryImage)}" />
  <meta property="og:image:alt" content="${escapeHtml(property.title)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(primaryImage)}" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;max-width:960px;margin:0 auto;padding:24px;color:#0b1f3c;line-height:1.6;">
  <header>
    <nav aria-label="Breadcrumb" style="font-size:13px;color:#475569;margin-bottom:16px;">
      <a href="${SITE_URL}/">Início</a> /
      <a href="${SITE_URL}/imoveis">Imóveis</a> /
      <a href="${SITE_URL}/imoveis?cidade=${encodeURIComponent(property.city)}">${escapeHtml(property.city)}</a> /
      <a href="${SITE_URL}/imoveis?cidade=${encodeURIComponent(property.city)}&amp;bairro=${encodeURIComponent(property.neighborhood)}">${escapeHtml(property.neighborhood)}</a> /
      <span>${escapeHtml(property.code)}</span>
    </nav>
  </header>
  <main>
    <p style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#f97316;font-weight:700;">
      ${escapeHtml(purposeLabel)} · ${escapeHtml(typeLabel)} · ${escapeHtml(statusLabel)} · Código ${escapeHtml(property.code)}
    </p>
    <h1>${escapeHtml(property.title)}</h1>
    <p><strong>Localização:</strong> ${escapeHtml(property.neighborhood)}, ${escapeHtml(property.city)}/${escapeHtml(property.state)}</p>
    <p style="font-size:24px;font-weight:800;">${escapeHtml(priceText)}</p>
    ${property.condo_fee ? `<p>Condomínio: ${escapeHtml(formatBrl(property.condo_fee))}/mês</p>` : ''}
    ${httpImages[0] ? `<img src="${escapeHtml(httpImages[0])}" alt="${escapeHtml(property.title)}" style="max-width:100%;border-radius:12px;" />` : ''}
    <section>
      <h2>Características principais</h2>
      <ul>
        <li>Área privativa: ${escapeHtml(property.area)} m²</li>
        <li>Dormitórios: ${escapeHtml(property.bedrooms)}</li>
        <li>Suítes: ${escapeHtml(property.suites)}</li>
        <li>Banheiros: ${escapeHtml(property.bathrooms)}</li>
        <li>Vagas de garagem: ${escapeHtml(property.parking)}</li>
        ${builderName ? `<li>Construtora: ${escapeHtml(builderName)}</li>` : ''}
      </ul>
    </section>
    <section>
      <h2>Descrição do imóvel</h2>
      <p>${escapeHtml(property.description || description)}</p>
    </section>
    ${
      features.length > 0
        ? `<section>
      <h2>Comodidades e diferenciais</h2>
      <ul>${features.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>
    </section>`
        : ''
    }
    <section>
      <h2>Anunciante</h2>
      <p><strong>${escapeHtml(advertiserName)}</strong>${advertiserPhone ? ` · WhatsApp: ${escapeHtml(advertiserPhone)}` : ''}</p>
      <p><a href="${escapeHtml(canonicalUrl)}">Ver anúncio completo no Portal Litorâneo</a></p>
    </section>
    ${
      relatedRows.length > 0
        ? `<section style="margin-top:28px;border-top:1px solid #e2e8f0;padding-top:18px;">
      <h2>Outros imóveis em ${escapeHtml(property.city)}</h2>
      <ul>${relatedRows
        .map(
          (r) =>
            `<li><a href="${escapeHtml(buildPropertyUrl(r))}">${escapeHtml(r.title)} — ${escapeHtml(r.neighborhood)}, ${escapeHtml(r.city)}/${escapeHtml(r.state)} (${escapeHtml(formatBrl(r.price))})</a></li>`,
        )
        .join('')}</ul>
    </section>`
        : ''
    }
  </main>
  <footer style="margin-top:32px;border-top:1px solid #e2e8f0;padding-top:14px;font-size:13px;color:#475569;">
    <a href="${SITE_URL}/">Início</a> ·
    <a href="${SITE_URL}/imoveis">Imóveis</a> ·
    <a href="${SITE_URL}/lancamentos">Lançamentos</a> ·
    <a href="${SITE_URL}/cidades">Cidades</a> ·
    <a href="${SITE_URL}/planos">Planos</a> ·
    <a href="${SITE_URL}/sobre">Sobre</a> ·
    <a href="${SITE_URL}/contato">Contato</a>
  </footer>
</body>
</html>`

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
  res.status(200).send(html)
}

function renderNotFound() {
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Imóvel não encontrado | Portal Litorâneo</title>
  <meta name="robots" content="noindex, nofollow" />
</head>
<body>
  <h1>Imóvel não encontrado</h1>
  <p>Este anúncio não está mais disponível. <a href="${SITE_URL}/imoveis">Ver imóveis disponíveis no Portal Litorâneo</a>.</p>
</body>
</html>`
}
