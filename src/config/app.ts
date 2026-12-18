import { env } from '@/config/env'
import type { Role } from '@/types'

export const APP_NAME = 'Portal Litorâneo'
export const APP_SLOGAN = 'Seu novo imóvel, pertinho de você!'

export const ROLE_LABELS: Record<Role, string> = {
  master: 'Administrador Master',
  admin: 'Administrador',
  broker: 'Corretor',
  company: 'Imobiliária',
}

export const ROLE_HOME: Record<Role, string> = {
  master: '/master/dashboard',
  admin: '/master/imoveis',
  broker: '/corretor/dashboard',
  company: '/imobiliaria/dashboard',
}

export const BRAZILIAN_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]

export const PROPERTY_TYPE_LABELS: Record<string, string> = {
  apartamento: 'Apartamento',
  casa: 'Casa',
  cobertura: 'Cobertura',
  studio: 'Studio',
  sobrado: 'Sobrado',
  terreno: 'Terreno',
  sala_comercial: 'Sala comercial',
  galpao: 'Galpão',
}

export const PROPERTY_PURPOSE_LABELS: Record<string, string> = {
  venda: 'Venda',
  lancamento: 'Lançamento',
  locacao: 'Locação',
}

export const PROPERTY_STATUS_LABELS: Record<string, string> = {
  disponivel: 'Disponível',
  reservado: 'Reservado',
  vendido: 'Vendido',
  lancamento: 'Em lançamento',
}

export const DEVELOPMENT_STATUS_LABELS: Record<string, string> = {
  lancamento: 'Lançamento',
  em_obras: 'Em obras',
  pronto: 'Pronto para morar',
  entregue: 'Entregue',
}

export const SUBSCRIPTION_STATUS_LABELS: Record<string, string> = {
  active: 'Ativa',
  trial: 'Em teste',
  past_due: 'Vencida',
  canceled: 'Cancelada',
}

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: 'Pago',
  pending: 'Pendente',
  failed: 'Falhou',
  refunded: 'Estornado',
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  pix: 'PIX',
  credit_card: 'Cartão de crédito',
  boleto: 'Boleto',
}

export const USER_STATUS_LABELS: Record<string, string> = {
  active: 'Ativo',
  pending: 'Pendente',
  suspended: 'Suspenso',
}

export const BILLING_CYCLE_LABELS: Record<string, string> = {
  monthly: 'Mensal',
  yearly: 'Anual',
}

/** Período de demonstração. Em produção usa a data atual via `getReferenceDate()`. */
export const DEMO_TODAY = new Date('2026-12-16T12:00:00')

export function getReferenceDate(): Date {
  return env.isDemo ? new Date(DEMO_TODAY) : new Date()
}

export interface ImportColumnDef {
  key: string
  label: string
  required?: boolean
}

export const IMPORT_COLUMNS: readonly ImportColumnDef[] = [
  { key: 'code', label: 'Código do imóvel', required: true },
  { key: 'title', label: 'Título', required: true },
  { key: 'type', label: 'Tipo', required: true },
  { key: 'purpose', label: 'Finalidade', required: true },
  { key: 'price', label: 'Preço', required: true },
  { key: 'state', label: 'Estado', required: true },
  { key: 'city', label: 'Cidade', required: true },
  { key: 'neighborhood', label: 'Bairro', required: true },
  { key: 'address', label: 'Endereço' },
  { key: 'ownerName', label: 'Proprietário' },
  { key: 'ownerContact', label: 'Contato do proprietário' },
  { key: 'area', label: 'Metragem (m²)' },
  { key: 'bedrooms', label: 'Dormitórios' },
  { key: 'suites', label: 'Suítes' },
  { key: 'parking', label: 'Vagas' },
  { key: 'builder', label: 'Construtora' },
  { key: 'developer', label: 'Incorporadora' },
  { key: 'development', label: 'Empreendimento' },
  { key: 'status', label: 'Disponibilidade' },
  { key: 'pdfUrl', label: 'Link do PDF' },
  { key: 'images', label: 'Foto do imóvel' },
] as const
