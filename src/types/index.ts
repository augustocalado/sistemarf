/**
 * Tipagem centralizada do Sistema FR.
 * Espelha o futuro schema do Supabase (snake_case nas tabelas, camelCase na aplicação).
 */

export type Role = 'master' | 'admin' | 'broker' | 'company'

export type EntityStatus = 'active' | 'pending' | 'suspended'

export interface PaginatedResult<T> {
  data: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

/* ------------------------------------------------------------------ */
/* Usuários e empresas                                                 */
/* ------------------------------------------------------------------ */

export interface User {
  id: string
  name: string
  email: string
  phone: string
  role: Role
  /** Registro profissional (CRECI) — usado por corretores */
  creci?: string
  /** Especialidade declarada pelo corretor */
  specialty?: string
  bio?: string
  /** Vínculo com uma imobiliária (company_members) */
  companyId?: string | null
  avatarUrl?: string
  instagramUrl?: string
  facebookUrl?: string
  tiktokUrl?: string
  city: string
  state: string
  status: EntityStatus
  planId?: string | null
  createdAt: string
  lastAccessAt?: string
  deletedAt?: string | null
  purgeAfter?: string | null
  /** Apenas no modo demonstração — nunca será armazenado assim em produção */
  password?: string
}

export interface Company {
  id: string
  name: string
  cnpj: string
  email: string
  phone: string
  city: string
  state: string
  address: string
  description?: string
  logoUrl?: string
  instagramUrl?: string
  facebookUrl?: string
  tiktokUrl?: string
  status: EntityStatus
  planId: string | null
  createdAt: string
}

export interface CompanyMember {
  id: string
  companyId: string
  userId: string
  role: 'admin' | 'broker'
  joinedAt: string
}

export interface Builder {
  id: string
  name: string
  cnpj: string
  email: string
  phone: string
  city: string
  state: string
  website?: string
  description?: string
  status: EntityStatus
  createdAt: string
}

export type Developer = Builder

/* ------------------------------------------------------------------ */
/* Imóveis e empreendimentos                                           */
/* ------------------------------------------------------------------ */

export type PropertyType =
  | 'apartamento'
  | 'casa'
  | 'cobertura'
  | 'studio'
  | 'sobrado'
  | 'terreno'
  | 'sala_comercial'
  | 'galpao'

export type PropertyPurpose = 'venda' | 'lancamento' | 'locacao'

export type PropertyStatus = 'disponivel' | 'reservado' | 'vendido' | 'lancamento'

export interface Property {
  id: string
  code: string
  title: string
  description: string
  developmentId: string | null
  builderId: string
  developerId: string | null
  /** Imobiliária responsável (null para corredor autônomo) */
  companyId: string | null
  /** Usuário que cadastrou o imóvel — único com acesso ao endereço, proprietário e contato */
  createdByUserId: string
  /** Nome do proprietário — dado privado, visível apenas para quem cadastrou o imóvel */
  ownerName: string
  /** Contato do proprietário (telefone/WhatsApp/e-mail) — dado privado, visível apenas para quem cadastrou o imóvel */
  ownerContact: string
  /** WhatsApp público de atendimento de quem cadastrou o imóvel */
  advertiserWhatsapp?: string
  /** Links opcionais de redes sociais exibidos ao lado do WhatsApp (sobrescrevem os do perfil se preenchidos) */
  instagramUrl?: string
  facebookUrl?: string
  tiktokUrl?: string
  /** Comissão da venda — dado restrito a corretores, imobiliárias e administradores autenticados (nunca aparece no site público) */
  salesCommission?: string
  /** Condições de pagamento e diferenciais comerciais */
  paymentDirectFinancing?: boolean
  paymentBankFinancing?: boolean
  paymentMcmv?: boolean
  directFinancingDownPayment?: number
  isMultipropriedade?: boolean
  belowAppraisal?: boolean
  acceptsExchange?: boolean
  state: string
  city: string
  neighborhood: string
  /** Endereço completo — dado privado, visível apenas para quem cadastrou o imóvel */
  address: string
  type: PropertyType
  purpose: PropertyPurpose
  price: number
  /** Valor de condomínio mensal (quando aplicável) */
  condoFee?: number
  area: number
  bedrooms: number
  suites: number
  bathrooms: number
  parking: number
  status: PropertyStatus
  images: string[]
  /** Link externo para o PDF do imóvel ou tabela de vendas (sem upload no servidor) */
  pdfUrl?: string
  features: string[]
  createdAt: string
  updatedAt: string
}

export interface PdfTableLink {
  id: string
  title: string
  pdfUrl: string
  builderName?: string
  developmentName?: string
  city?: string
  state?: string
  notes?: string
  companyId: string | null
  createdByUserId: string
  createdByName: string
  createdAt: string
}

export interface Typology {
  id: string
  name: string
  area: number
  bedrooms: number
  suites: number
  parking: number
  price: number
}

export type DevelopmentStatus = 'lancamento' | 'em_obras' | 'pronto' | 'entregue'

export interface Development {
  id: string
  name: string
  builderId: string
  developerId: string | null
  address: string
  city: string
  state: string
  neighborhood: string
  description: string
  images: string[]
  floorPlans: string[]
  typologies: Typology[]
  status: DevelopmentStatus
  deliveryDate?: string
  createdAt: string
}

/* ------------------------------------------------------------------ */
/* Planos, assinaturas e pagamentos                                    */
/* ------------------------------------------------------------------ */

export interface Plan {
  id: string
  name: string
  description: string
  priceMonthly: number
  priceYearly: number
  users: number
  propertyLimit: number
  /** Limite máximo de fotos por imóvel para evitar sobrecarga de armazenamento */
  photoLimit: number
  features: string[]
  trialDays: number
  status: 'active' | 'inactive'
  highlighted?: boolean
  order: number
}

export type SubscriptionStatus = 'active' | 'trial' | 'past_due' | 'canceled'
export type BillingCycle = 'monthly' | 'yearly'

export interface Subscription {
  id: string
  planId: string
  holderType: 'user' | 'company'
  holderId: string
  status: SubscriptionStatus
  cycle: BillingCycle
  startedAt: string
  renewsAt: string
  amount: number
  createdAt: string
}

export type PaymentStatus = 'paid' | 'pending' | 'failed' | 'refunded'
export type PaymentMethod = 'pix' | 'credit_card' | 'boleto'

export interface Payment {
  id: string
  subscriptionId: string
  holderId: string
  holderName: string
  description: string
  amount: number
  status: PaymentStatus
  method: PaymentMethod
  dueDate: string
  paidAt?: string
  invoiceNumber: string
  gateway?: 'mercadopago' | 'manual'
  externalId?: string
  pixCode?: string
  cardBrand?: string
  cardLast4?: string
  installments?: number
  /** Plano e ciclo que serão liberados assim que o pagamento for confirmado */
  targetPlanId?: string
  targetCycle?: BillingCycle
}

/* ------------------------------------------------------------------ */
/* Interações do corretor                                              */
/* ------------------------------------------------------------------ */

export interface Favorite {
  id: string
  userId: string
  propertyId: string
  createdAt: string
}

export interface SearchFilters {
  term?: string
  state?: string
  city?: string
  neighborhood?: string
  type?: PropertyType | ''
  purpose?: PropertyPurpose | ''
  priceMin?: number
  priceMax?: number
  bedrooms?: number
  suites?: number
  parking?: number
  areaMin?: number
  areaMax?: number
  builderId?: string
  developerId?: string
  developmentId?: string
  status?: PropertyStatus | ''
  directFinancing?: boolean
  bankFinancing?: boolean
  mcmv?: boolean
  maxDownPayment?: number
  excludeMultipropriedade?: boolean
  belowAppraisal?: boolean
  acceptsExchange?: boolean
}

export interface SearchHistory {
  id: string
  userId: string
  label: string
  filters: SearchFilters
  resultsCount: number
  createdAt: string
}

/* ------------------------------------------------------------------ */
/* Importação, auditoria e histórico                                   */
/* ------------------------------------------------------------------ */

export type ImportFileType = 'xlsx' | 'csv' | 'xml'
export type ImportStatus = 'completed' | 'processing' | 'failed'

export interface PropertyImport {
  id: string
  fileName: string
  fileType: ImportFileType
  rows: number
  validRows: number
  duplicateRows: number
  invalidRows: number
  importedRows: number
  status: ImportStatus
  userId: string
  userName: string
  companyId: string | null
  mapping: Record<string, string>
  createdAt: string
}

export interface AuditLog {
  id: string
  userId: string
  userName: string
  action: string
  entity: string
  entityId?: string
  description: string
  createdAt: string
  ip: string
}

export interface PriceHistory {
  id: string
  propertyId: string
  oldPrice: number
  newPrice: number
  changedAt: string
  userId: string
  userName: string
}

export interface AppNotification {
  id: string
  /** null = visível para todos os perfis */
  role: Role | null
  /** Quando definido, apenas este usuário visualiza a notificação */
  targetUserId?: string
  propertyId?: string
  title: string
  message: string
  type: 'info' | 'success' | 'warning'
  createdAt: string
  href?: string
  readBy: string[]
}

export type AdminMessageCategory = 'atualizacao_sistema' | 'novidade' | 'manutencao' | 'comunicado' | 'outro'
export type AdminMessageScope = 'geral' | 'individual'

export interface AdminMessage {
  id: string
  title: string
  body: string
  category: AdminMessageCategory
  scope: AdminMessageScope
  recipientUserIds: string[]
  senderId: string
  senderName: string
  createdAt: string
  readBy: string[]
}

export type MasterEmailDirection = 'outbound' | 'inbound'
export type MasterEmailStatus = 'sent' | 'delivered' | 'received' | 'failed'

export interface EmailPropertySnapshot {
  id: string
  code: string
  title: string
  price: number
  purpose: string
  area: number
  bedrooms: number
  suites: number
  parking: number
  city: string
  neighborhood: string
  state: string
  imageUrl: string | null
  publicUrl: string
  whatsappPhone?: string
}

export interface MasterEmail {
  id: string
  direction: MasterEmailDirection
  status: MasterEmailStatus
  resendEmailId?: string | null
  fromEmail: string
  toEmails: string[]
  replyTo?: string | null
  subject: string
  bodyText: string
  bodyHtml: string
  propertyIds: string[]
  propertySnapshots: EmailPropertySnapshot[]
  inReplyToId?: string | null
  messageId?: string | null
  isRead: boolean
  errorMessage?: string | null
  createdByUserId?: string | null
  createdAt: string
}

export type BannerSlot = 'hero_top' | 'hero_bottom' | 'between_sections' | 'mid_showcase' | 'all_pages'

export type BannerPageKey = 'home' | 'imoveis' | 'anuncio' | 'lancamentos' | 'parceiros' | 'cidades' | 'sobre' | 'contato'

export type BannerPaymentStatus = 'aguardando_pagamento' | 'aguardando_confirmacao' | 'pago'

export interface PromotionalBanner {
  id: string
  title: string
  subtitle?: string
  imageUrl: string
  slot: BannerSlot
  /** Páginas públicas onde o banner deve aparecer */
  pages?: BannerPageKey[]
  /** Imóvel do cliente divulgado no banner (opcional) */
  propertyId?: string | null
  /** URL externa alternativa quando o banner não aponta para um imóvel específico */
  targetUrl?: string
  clientName: string
  amountPaid?: number
  startsAt: string
  endsAt: string
  active: boolean
  order: number
  createdAt: string
  /** Fluxo de pedido pelo cliente (corretor/imobiliária) */
  requestedByUserId?: string
  needsDesign?: boolean
  designNotes?: string
  paymentStatus?: BannerPaymentStatus
}

/* ------------------------------------------------------------------ */
/* Importação — linhas e mapeamento                                    */
/* ------------------------------------------------------------------ */

export interface ImportColumn {
  key: string
  label: string
  required?: boolean
}

export interface ImportRow {
  rowNumber: number
  data: Record<string, string>
}

export interface ImportValidationRow {
  rowNumber: number
  data: Record<string, string>
  status: 'valid' | 'duplicate' | 'invalid'
  errors: string[]
}

/* ------------------------------------------------------------------ */
/* Autenticação e sessão                                               */
/* ------------------------------------------------------------------ */

export interface Session {
  userId: string
  name: string
  email: string
  role: Role
  companyId?: string | null
  loggedAt: string
  provider: 'demo' | 'supabase'
}

export interface AuthCredentials {
  email: string
  password: string
  captchaToken?: string
}

export interface SignUpPayload {
  name: string
  email: string
  phone: string
  password: string
  role: Extract<Role, 'broker' | 'company'>
  city: string
  state: string
  companyName?: string
  cnpj?: string
  planId?: string
  instagramUrl?: string
  facebookUrl?: string
  tiktokUrl?: string
  captchaToken?: string
}

/* ------------------------------------------------------------------ */
/* Dashboards                                                          */
/* ------------------------------------------------------------------ */

export interface MasterMetrics {
  totalBrokers: number
  totalCompanies: number
  totalProperties: number
  propertiesWithoutPhoto: number
  stalePropertiesCount: number
  totalDevelopments: number
  activeSubscriptions: number
  overdueSubscriptions: number
  monthlyRevenue: number
  newUsersLast30Days: number
  recentProperties: Property[]
  revenueByMonth: { month: string; receita: number; meta: number }[]
  brokerageGrowth: { month: string; corretores: number; imobiliarias: number }[]
  propertiesByState: { state: string; total: number }[]
  planDistribution: { name: string; value: number; color: string }[]
}

export interface BrokerMetrics {
  availableProperties: number
  favoritesCount: number
  searchesCount: number
  featuredDevelopments: Development[]
  recentProperties: Property[]
  recentSearches: SearchHistory[]
}

export interface CompanyMetrics {
  teamCount: number
  activeProperties: number
  reservedProperties: number
  soldProperties: number
  totalPortfolioValue: number
  propertiesByCity: { city: string; total: number }[]
  teamPerformance: { name: string; favorites: number; searches: number }[]
  importsCount: number
}

/* ------------------------------------------------------------------ */
/* Relatórios                                                          */
/* ------------------------------------------------------------------ */

export type ReportPeriod = '30d' | '90d' | '12m'

export interface ReportSummary {
  period: ReportPeriod
  newUsers: number
  newProperties: number
  newSubscriptions: number
  revenue: number
  conversionRate: number
  revenueSeries: { label: string; receita: number; novasAssinaturas: number }[]
  usersByRole: { name: string; value: number; color: string }[]
  topCities: { city: string; properties: number; avgPrice: number }[]
}
