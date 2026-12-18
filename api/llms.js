import {
  PURPOSE_LABELS,
  SITE_URL,
  STATUS_LABELS,
  TYPE_LABELS,
  buildPropertyUrl,
  formatBrl,
  supabaseSelect,
} from './_seo.js'

export default async function handler(req, res) {
  const isFull = req.query?.full === '1'

  const [settingsRows, plans, properties] = await Promise.all([
    supabaseSelect('platform_settings', 'select=data&id=eq.default&limit=1').catch(() => []),
    supabaseSelect('plans', 'select=id,name,description,price_monthly,price_yearly,users,property_limit,photo_limit,trial_days&status=eq.active&order=sort_order.asc').catch(() => []),
    supabaseSelect(
      'properties',
      `select=id,code,title,description,type,purpose,status,price,condo_fee,area,bedrooms,suites,bathrooms,parking,city,neighborhood,state,features,updated_at&order=updated_at.desc&limit=${isFull ? 500 : 150}`,
    ).catch(() => []),
  ])

  const settings = settingsRows[0]?.data || {}
  const platformName = settings.platformName || 'Portal Litorâneo'
  const slogan = settings.slogan || 'Seu novo imóvel, pertinho de você!'
  const supportEmail = settings.supportEmail || 'portallitoraneo@gmail.com'
  const supportPhone = settings.supportPhone || ''
  const aboutLead =
    settings.aboutLead ||
    'Portal imobiliário dedicado a imóveis à venda, locação e lançamentos em todas as cidades do litoral brasileiro, conectando compradores e investidores diretamente a corretores e imobiliárias parceiras.'

  const cities = Array.from(new Set(properties.map((p) => p.city).filter(Boolean))).sort((a, b) =>
    String(a).localeCompare(String(b), 'pt-BR'),
  )

  const lines = [
    `# ${platformName}`,
    '',
    `> ${slogan} ${aboutLead}`,
    '',
    '## Informações Gerais',
    `- Site oficial: ${SITE_URL}`,
    `- Sitemap dinâmico: ${SITE_URL}/sitemap.xml`,
    `- Catálogo de imóveis: ${SITE_URL}/imoveis`,
    `- Lançamentos: ${SITE_URL}/lancamentos`,
    `- Planos para corretores e imobiliárias: ${SITE_URL}/planos`,
    `- Parceiros: ${SITE_URL}/parceiros`,
    `- Cidades atendidas: ${SITE_URL}/cidades`,
    `- Contato: ${SITE_URL}/contato (${supportEmail}${supportPhone ? ` · ${supportPhone}` : ''})`,
    '',
    '## Cobertura Geográfica',
    cities.length > 0
      ? `Imóveis ativos publicados em: ${cities.join(', ')}. Atuação em todo o litoral brasileiro (Baixada Santista, Litoral de SP, SC, PR, RS, RJ, ES e Nordeste).`
      : 'Atuação em todas as cidades do litoral brasileiro: Santos, Praia Grande, Cubatão, Guarujá, São Vicente, Balneário Camboriú, Florianópolis, Itapema, Porto Belo, Itajaí e demais cidades costeiras.',
    '',
  ]

  if (plans.length > 0) {
    lines.push('## Planos Comerciais para Corretores e Imobiliárias')
    for (const plan of plans) {
      const priceLabel = Number(plan.price_monthly) === 0 ? 'Gratuito' : `${formatBrl(plan.price_monthly)}/mês`
      lines.push(
        `- **${plan.name}** (${priceLabel}): até ${plan.property_limit} imóveis, ${plan.photo_limit} fotos por imóvel${Number(plan.users) > 1 ? `, até ${plan.users} corretores` : ''}. ${plan.description || ''}`,
      )
    }
    lines.push('')
  }

  lines.push(`## Imóveis Disponíveis no Catálogo (${properties.length})`)
  if (properties.length === 0) {
    lines.push(`Consulte os imóveis atualizados em ${SITE_URL}/imoveis.`)
  } else {
    for (const p of properties) {
      const url = buildPropertyUrl(p)
      const typeLabel = TYPE_LABELS[p.type] || p.type
      const purposeLabel = PURPOSE_LABELS[p.purpose] || p.purpose
      const statusLabel = STATUS_LABELS[p.status] || p.status
      const priceStr = `${formatBrl(p.price)}${p.purpose === 'locacao' ? '/mês' : ''}`
      const specs = [
        `${p.area} m²`,
        Number(p.bedrooms) > 0 ? `${p.bedrooms} dorm.` : '',
        Number(p.suites) > 0 ? `${p.suites} suítes` : '',
        Number(p.parking) > 0 ? `${p.parking} vaga(s)` : '',
      ]
        .filter(Boolean)
        .join(', ')
      const feats = Array.isArray(p.features) && p.features.length > 0 ? p.features.slice(0, isFull ? 25 : 8).join(', ') : ''
      lines.push(
        `- [${p.title} (${p.code})](${url}): ${typeLabel} · ${purposeLabel} · ${statusLabel} · ${p.neighborhood}, ${p.city}/${p.state} · ${priceStr} · ${specs}${feats ? ` · Diferenciais: ${feats}` : ''}`,
      )
      if (isFull && p.description) {
        lines.push(`  Descrição: ${String(p.description).replace(/\s+/g, ' ').slice(0, 360)}`)
      }
    }
  }

  lines.push('')
  lines.push(`Versão completa para indexação por IAs: ${SITE_URL}/llms-full.txt`)

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
  res.status(200).send(lines.join('\n'))
}
