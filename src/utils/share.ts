import { formatArea, formatCurrency } from './format'
import { buildPublicPropertyPath } from './slug'

interface ShareableProperty {
  id: string
  code: string
  title: string
  type?: string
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
    `Olá! Tenho interesse neste imóvel no Portal Litorâneo:`,
    `🏠 *${p.title}*`,
    `📍 ${p.neighborhood}, ${p.city}/${p.state}`,
    `💰 ${formatCurrency(p.price)}${p.purpose === 'locacao' ? '/mês' : ''} · ${purposeLabel}`,
    `📐 ${formatArea(p.area)}${p.bedrooms ? ` · ${p.bedrooms} dorm.` : ''}${p.suites ? ` (${p.suites} suítes)` : ''}${p.parking ? ` · ${p.parking} vaga(s)` : ''}`,
    `🔖 Código: ${p.code}`,
    '',
    `Link do anúncio: ${siteUrl}${buildPublicPropertyPath(p)}`,
  ]
  return lines.join('\n')
}

export function normalizeWhatsAppDigits(phone?: string): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('0') && digits.length >= 11) {
    digits = digits.replace(/^0+/, '')
  }
  if (digits.length >= 12 && digits.startsWith('55')) {
    return digits
  }
  if (digits.length >= 10 && digits.length <= 11) {
    return `55${digits}`
  }
  return ''
}

export function whatsappUrl(text: string, phone?: string): string {
  const target = normalizeWhatsAppDigits(phone)
  return `https://wa.me/${target}?text=${encodeURIComponent(text)}`
}

export function openWhatsApp(text: string, phone?: string): void {
  window.open(whatsappUrl(text, phone), '_blank', 'noopener,noreferrer')
}
