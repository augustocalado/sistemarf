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

const decimalBrl = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatCurrency(value: number, withCents = false): string {
  if (!Number.isFinite(value)) return withCents ? 'R$ 0,00' : 'R$ 0'
  return withCents ? currencyCents.format(value) : currency.format(Math.round(value))
}

/** Formata valor numérico para campo de moeda brasileira sem prefixo (ex.: 97,90 ou 1.290,50). */
export function formatCurrencyInput(value: number): string {
  if (!Number.isFinite(value)) return '0,00'
  return decimalBrl.format(value)
}

/** Mantém apenas dígitos, vírgula e ponto durante a digitação de valores em Real brasileiro. */
export function sanitizeCurrencyInput(value: string): string {
  return value.replace(/[^\d.,]/g, '')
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
  const stripped = value.replace(/R\$/gi, '').replace(/[\s\u00A0]+/g, '')
  if (!stripped || !/\d/.test(stripped)) return undefined
  if (!/^[+-]?[\d.,]+$/.test(stripped)) return undefined

  const sign = stripped.startsWith('-') ? '-' : ''
  const unsigned = stripped.replace(/^[+-]/, '')
  const hasComma = unsigned.includes(',')
  const hasDot = unsigned.includes('.')

  let normalized = unsigned

  if (hasComma && hasDot) {
    const lastComma = unsigned.lastIndexOf(',')
    const lastDot = unsigned.lastIndexOf('.')
    if (lastComma > lastDot) {
      const parts = unsigned.split(',')
      if (parts.length !== 2 || !/^\d{1,3}(\.\d{3})+$/.test(parts[0]) || !/^\d*$/.test(parts[1])) {
        return undefined
      }
      normalized = `${parts[0].replace(/\./g, '')}.${parts[1]}`
    } else {
      const parts = unsigned.split('.')
      if (parts.length !== 2 || !/^\d{1,3}(,\d{3})+$/.test(parts[0]) || !/^\d*$/.test(parts[1])) {
        return undefined
      }
      normalized = `${parts[0].replace(/,/g, '')}.${parts[1]}`
    }
  } else if (hasComma) {
    const parts = unsigned.split(',')
    if (parts.length === 2) {
      normalized = `${parts[0]}.${parts[1]}`
    } else if (/^\d{1,3}(,\d{3})+$/.test(unsigned)) {
      normalized = unsigned.replace(/,/g, '')
    } else {
      return undefined
    }
  } else if (hasDot) {
    const parts = unsigned.split('.')
    if (parts.length === 2) {
      const [intPart, fracPart] = parts
      if (intPart.length >= 1 && intPart.length <= 3 && intPart !== '0' && fracPart.length === 3) {
        normalized = `${intPart}${fracPart}`
      } else {
        normalized = `${intPart}.${fracPart}`
      }
    } else if (/^\d{1,3}(\.\d{3})+$/.test(unsigned)) {
      normalized = unsigned.replace(/\./g, '')
    } else {
      return undefined
    }
  }

  const parsed = Number(`${sign}${normalized}`)
  return Number.isFinite(parsed) ? parsed : undefined
}

/** Interpreta valor monetário em Real brasileiro aceitando vírgula ou ponto (ex.: 97,90, 97.90, 1.290,90). */
export function parseCurrencyInput(value: string): number | undefined {
  const parsed = parseNumberInput(value)
  if (parsed === undefined) return undefined
  return Math.round(parsed * 100) / 100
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
