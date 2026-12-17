import { formatArea, formatCurrency } from './format'

interface ShareableProperty {
  id: string
  code: string
  title: string
  city: string
  neighborhood: string
  state: string
  price: number
  area: number
  bedrooms: number
  suites: number
  parking: number
  purpose: string
}

/** Monta a mensagem de compartilhamento do imóvel para o WhatsApp. */
export function buildPropertyShareText(p: ShareableProperty, siteUrl = window.location.origin): string {
  const purposeLabel = p.purpose === 'lancamento' ? 'Lançamento' : p.purpose === 'locacao' ? 'Locação' : 'Venda'
  const lines = [
    `🏠 *${p.title}*`,
    `📍 ${p.neighborhood}, ${p.city}/${p.state}`,
    `💰 ${formatCurrency(p.price)}${p.purpose === 'locacao' ? '/mês' : ''} · ${purposeLabel}`,
    `📐 ${formatArea(p.area)}${p.bedrooms ? ` · ${p.bedrooms} dorm.` : ''}${p.suites ? ` (${p.suites} suítes)` : ''}${p.parking ? ` · ${p.parking} vaga(s)` : ''}`,
    `🔖 Código: ${p.code}`,
    '',
    `Veja mais detalhes no Portal Litorâneo: ${siteUrl}/imovel/${p.id}`,
  ]
  return lines.join('\n')
}

export function whatsappUrl(text: string, phone?: string): string {
  const digits = phone ? phone.replace(/\D/g, '') : ''
  const target = digits.length >= 10 ? `55${digits}` : ''
  return `https://wa.me/${target}?text=${encodeURIComponent(text)}`
}

export function openWhatsApp(text: string, phone?: string): void {
  window.open(whatsappUrl(text, phone), '_blank', 'noopener,noreferrer')
}
