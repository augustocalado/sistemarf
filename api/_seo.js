export const SITE_URL = 'https://www.portallitoraneo.com.br'
export const SUPABASE_URL = (process.env.VITE_SUPABASE_URL || 'https://fnvuogpmeibmajvdbgdw.supabase.co').replace(/\/+$/, '')
export const SUPABASE_KEY =
  process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_0zg0LMypWorqAYnZOevKSA_-VFpw5E9'

export const TYPE_LABELS = {
  apartamento: 'Apartamento',
  casa: 'Casa',
  cobertura: 'Cobertura',
  studio: 'Studio',
  sobrado: 'Sobrado',
  terreno: 'Terreno',
  sala_comercial: 'Sala comercial',
  galpao: 'Galpão',
}

export const PURPOSE_LABELS = {
  venda: 'Venda',
  lancamento: 'Lançamento',
  locacao: 'Locação',
}

export const STATUS_LABELS = {
  disponivel: 'Disponível',
  reservado: 'Reservado',
  vendido: 'Vendido',
  lancamento: 'Lançamento',
}

export const SCHEMA_TYPE_MAP = {
  apartamento: 'Apartment',
  cobertura: 'Apartment',
  studio: 'Apartment',
  casa: 'SingleFamilyResidence',
  sobrado: 'SingleFamilyResidence',
  terreno: 'Residence',
  sala_comercial: 'Place',
  galpao: 'Place',
}

export function slugifyText(value = '') {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function buildPropertySlug(p) {
  const parts = []
  if (p.type) parts.push(String(p.type).replace(/_/g, '-'))
  if (p.purpose) parts.push(String(p.purpose))
  if (Number(p.bedrooms) > 0) parts.push(`${Number(p.bedrooms)}-dormitorios`)
  if (p.neighborhood) parts.push(String(p.neighborhood))
  if (p.city) parts.push(String(p.city))
  if (p.state) parts.push(String(p.state))
  if (parts.length === 0 && p.title) parts.push(String(p.title))
  const prefix = slugifyText(parts.join(' ')).slice(0, 90)
  return prefix ? `${prefix}--${p.id}` : String(p.id)
}

export function buildPropertyUrl(p) {
  return `${SITE_URL}/anuncio/${buildPropertySlug(p)}`
}

export function extractIdFromSlug(raw = '') {
  const clean = decodeURIComponent(String(raw)).trim()
  const sep = clean.lastIndexOf('--')
  if (sep >= 0 && sep + 2 < clean.length) return clean.slice(sep + 2)
  return clean
}

export function isHttpUrl(url) {
  return typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))
}

export function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function formatBrl(value) {
  const num = Number(value) || 0
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(num)
}

export async function supabaseSelect(table, queryString) {
  const url = `${SUPABASE_URL}/rest/v1/${table}?${queryString}`
  const response = await fetch(url, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      Accept: 'application/json',
    },
  })
  if (!response.ok) return []
  const data = await response.json().catch(() => [])
  return Array.isArray(data) ? data : []
}
