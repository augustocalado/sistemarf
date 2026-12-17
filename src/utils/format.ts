import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { getReferenceDate } from '@/config/app'

const currency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
})

const currencyCents = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})

export function formatCurrency(value: number, withCents = false): string {
  if (!Number.isFinite(value)) return 'R$ 0'
  return withCents ? currencyCents.format(value) : currency.format(Math.round(value))
}

/** Formata valores grandes de forma compacta: R$ 1,2 mi */
export function formatCurrencyCompact(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`
  }
  if (Math.abs(value) >= 1_000) {
    return `R$ ${(value / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`
  }
  return formatCurrency(value)
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('pt-BR').format(value)
}

export function formatArea(value: number): string {
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(value)} m²`
}

export function formatDate(iso: string | undefined | null, pattern = 'dd/MM/yyyy'): string {
  if (!iso) return '—'
  try {
    return format(parseISO(iso), pattern, { locale: ptBR })
  } catch {
    return '—'
  }
}

export function formatDateTime(iso: string | undefined | null): string {
  return formatDate(iso, "dd/MM/yyyy 'às' HH:mm")
}

export function formatMonthYear(iso: string): string {
  try {
    return format(parseISO(iso), "MMM/yy", { locale: ptBR }).replace('.', '')
  } catch {
    return '—'
  }
}

/** Dias relativos à data de referência (hoje em produção ou data da demonstração) */
export function daysUntil(iso: string): number {
  try {
    return differenceInCalendarDays(parseISO(iso), getReferenceDate())
  } catch {
    return 0
  }
}

/** Dias decorridos desde a data informada até a data de referência */
export function daysSince(iso: string): number {
  try {
    return Math.max(0, differenceInCalendarDays(getReferenceDate(), parseISO(iso)))
  } catch {
    return 0
  }
}

export function formatRelative(iso: string | undefined | null): string {
  if (!iso) return '—'
  try {
    const diff = differenceInCalendarDays(getReferenceDate(), parseISO(iso))
    if (diff <= 0) return 'hoje'
    if (diff === 1) return 'ontem'
    if (diff < 30) return `há ${diff} dias`
    if (diff < 60) return 'há 1 mês'
    if (diff < 365) return `há ${Math.floor(diff / 30)} meses`
    return `há ${Math.floor(diff / 365)} ano(s)`
  } catch {
    return '—'
  }
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

export function maskCnpj(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 14)
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}

export function maskCreci(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 6)
  if (!digits) return ''
  return `CRECI/${digits}-F`
}

export function parseNumberInput(value: string): number | undefined {
  if (!value) return undefined
  const normalized = value.replace(/\./g, '').replace(',', '.')
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : undefined
}

/** Primeiro nome, usado em saudações e menus */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}

export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural
}
