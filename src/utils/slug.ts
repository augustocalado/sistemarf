export interface SlugPropertyInput {
  id: string
  code?: string
  type?: string
  purpose?: string
  bedrooms?: number
  neighborhood?: string
  city?: string
  state?: string
  title?: string
}

export function slugifyText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Gera URL amigável rica em palavras-chave para SEO (Google e IAs):
 * Ex.: apartamento-venda-3-dormitorios-gonzaga-santos-sp--<id>
 */
export function buildPublicPropertySlug(p: SlugPropertyInput): string {
  const parts: string[] = []
  if (p.type) parts.push(p.type.replace(/_/g, '-'))
  if (p.purpose) parts.push(p.purpose)
  if (p.bedrooms && p.bedrooms > 0) parts.push(`${p.bedrooms}-dormitorios`)
  if (p.neighborhood) parts.push(p.neighborhood)
  if (p.city) parts.push(p.city)
  if (p.state) parts.push(p.state)
  if (parts.length === 0 && p.title) parts.push(p.title)

  const prefix = slugifyText(parts.join(' ')).slice(0, 90)
  return prefix ? `${prefix}--${p.id}` : p.id
}

export function buildPublicPropertyPath(p: SlugPropertyInput): string {
  return `/anuncio/${buildPublicPropertySlug(p)}`
}

/**
 * Extrai o ID do imóvel tanto de URLs amigáveis (`/anuncio/slug--<id>`)
 * quanto de URLs legadas (`/anuncio/<id>`).
 */
export function extractPropertyIdFromParam(param: string): string {
  const clean = decodeURIComponent(param || '').trim()
  const sep = clean.lastIndexOf('--')
  if (sep >= 0 && sep + 2 < clean.length) {
    return clean.slice(sep + 2)
  }
  return clean
}
