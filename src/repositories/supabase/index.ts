/**
 * Implementações Supabase dos repositórios do Sistema FR (Portal Litorâneo).
 * Ativadas automaticamente quando `VITE_DATA_PROVIDER=supabase` e as variáveis
 * `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` estão configuradas.
 */
import { getReferenceDate } from '@/config/app'
import { getSupabaseClient } from '@/lib/supabase'
import type {
  AdminMessage,
  AppNotification,
  AuditLog,
  Builder,
  Company,
  CompanyMember,
  Developer,
  Development,
  Favorite,
  PaginatedResult,
  Payment,
  PdfTableLink,
  Plan,
  PriceHistory,
  PromotionalBanner,
  Property,
  PropertyImport,
  SearchHistory,
  Subscription,
  User,
} from '@/types'
import { daysSince } from '@/utils/format'
import { isPropertyHiddenBySubscription } from '@/utils/subscriptionVisibility'
import type {
  AdminMessageRepository,
  AuditLogRepository,
  AuditQuery,
  BannerRepository,
  BuilderQuery,
  BuilderRepository,
  CompanyQuery,
  CompanyRepository,
  DeveloperRepository,
  DevelopmentQuery,
  DevelopmentRepository,
  FavoriteRepository,
  ImportQuery,
  ImportRepository,
  NotificationRepository,
  PageParams,
  PaymentQuery,
  PaymentRepository,
  PdfTableQuery,
  PdfTableRepository,
  PlanQuery,
  PlanRepository,
  PropertyQuery,
  PropertyRepository,
  SearchHistoryRepository,
  SubscriptionQuery,
  SubscriptionRepository,
  UserQuery,
  UserRepository,
} from '../interfaces'

/* ------------------------------------------------------------------ */
/* Helpers genéricos                                                   */
/* ------------------------------------------------------------------ */

type Row = Record<string, unknown>

function sb() {
  return getSupabaseClient()
}

function throwIfError(error: { message: string; code?: string } | null, fallback?: string): void {
  if (!error) return
  if (error.code === '23505') {
    throw new Error(fallback ?? `Registro duplicado: ${error.message}`)
  }
  throw new Error(error.message || fallback || 'Erro ao comunicar com o Supabase.')
}

function normalize(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function matchSearch(search: string | undefined, values: unknown[]): boolean {
  if (!search?.trim()) return true
  const term = normalize(search.trim())
  return values.some((v) => normalize(v).includes(term))
}

function sortItems<T>(items: T[], sortBy?: string, sortDir: 'asc' | 'desc' = 'desc'): T[] {
  if (!sortBy) return items
  const dir = sortDir === 'asc' ? 1 : -1
  return [...items].sort((a, b) => {
    const av = (a as Record<string, unknown>)[sortBy]
    const bv = (b as Record<string, unknown>)[sortBy]
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir
    return String(av ?? '').localeCompare(String(bv ?? ''), 'pt-BR') * dir
  })
}

function paginate<T>(items: T[], params: PageParams = {}): PaginatedResult<T> {
  const pageSize = params.pageSize ?? 10
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(1, params.page ?? 1), totalPages)
  const start = (page - 1) * pageSize
  return {
    data: sortItems(items, params.sortBy, params.sortDir).slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  }
}

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function toOptNum(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

function toStrArr(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => String(x)) : []
}

function cleanUuid(v: string | null | undefined): string | null {
  if (!v || !v.trim()) return null
  return v.trim()
}

/* ------------------------------------------------------------------ */
/* Mappers snake_case <-> camelCase                                    */
/* ------------------------------------------------------------------ */

function mapUser(r: Row): User {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    email: String(r.email ?? ''),
    phone: String(r.phone ?? ''),
    role: (r.role as User['role']) ?? 'broker',
    creci: r.creci ? String(r.creci) : undefined,
    specialty: r.specialty ? String(r.specialty) : undefined,
    bio: r.bio ? String(r.bio) : undefined,
    companyId: r.company_id ? String(r.company_id) : null,
    avatarUrl: r.avatar_url ? String(r.avatar_url) : undefined,
    instagramUrl: r.instagram_url ? String(r.instagram_url) : undefined,
    facebookUrl: r.facebook_url ? String(r.facebook_url) : undefined,
    tiktokUrl: r.tiktok_url ? String(r.tiktok_url) : undefined,
    city: String(r.city ?? ''),
    state: String(r.state ?? ''),
    status: (r.status as User['status']) ?? 'active',
    planId: r.plan_id ? String(r.plan_id) : null,
    createdAt: String(r.created_at ?? new Date().toISOString()),
    lastAccessAt: r.last_access_at ? String(r.last_access_at) : undefined,
    deletedAt: r.deleted_at ? String(r.deleted_at) : null,
    purgeAfter: r.purge_after ? String(r.purge_after) : null,
  }
}

function userToRow(data: Partial<User> & { id?: string; authUserId?: string }): Row {
  const row: Row = {}
  if (data.id !== undefined) row.id = data.id
  if (data.authUserId !== undefined) row.auth_user_id = data.authUserId
  if (data.name !== undefined) row.name = data.name
  if (data.email !== undefined) row.email = data.email.trim().toLowerCase()
  if (data.phone !== undefined) row.phone = data.phone
  if (data.role !== undefined) row.role = data.role
  if (data.creci !== undefined) row.creci = data.creci || null
  if (data.specialty !== undefined) row.specialty = data.specialty || null
  if (data.bio !== undefined) row.bio = data.bio || null
  if (data.companyId !== undefined) row.company_id = cleanUuid(data.companyId)
  if (data.avatarUrl !== undefined) row.avatar_url = data.avatarUrl || null
  if (data.instagramUrl !== undefined) row.instagram_url = data.instagramUrl.trim()
  if (data.facebookUrl !== undefined) row.facebook_url = data.facebookUrl.trim()
  if (data.tiktokUrl !== undefined) row.tiktok_url = data.tiktokUrl.trim()
  if (data.city !== undefined) row.city = data.city
  if (data.state !== undefined) row.state = data.state
  if (data.status !== undefined) row.status = data.status
  if (data.planId !== undefined) row.plan_id = data.planId || null
  if (data.lastAccessAt !== undefined) row.last_access_at = data.lastAccessAt
  return row
}

function mapCompany(r: Row): Company {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    cnpj: String(r.cnpj ?? ''),
    email: String(r.email ?? ''),
    phone: String(r.phone ?? ''),
    city: String(r.city ?? ''),
    state: String(r.state ?? ''),
    address: String(r.address ?? ''),
    description: r.description ? String(r.description) : undefined,
    logoUrl: r.logo_url ? String(r.logo_url) : undefined,
    instagramUrl: r.instagram_url ? String(r.instagram_url) : undefined,
    facebookUrl: r.facebook_url ? String(r.facebook_url) : undefined,
    tiktokUrl: r.tiktok_url ? String(r.tiktok_url) : undefined,
    status: (r.status as Company['status']) ?? 'active',
    planId: r.plan_id ? String(r.plan_id) : null,
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

function companyToRow(data: Partial<Company>): Row {
  const row: Row = {}
  if (data.name !== undefined) row.name = data.name
  if (data.cnpj !== undefined) row.cnpj = data.cnpj
  if (data.email !== undefined) row.email = data.email
  if (data.phone !== undefined) row.phone = data.phone
  if (data.city !== undefined) row.city = data.city
  if (data.state !== undefined) row.state = data.state
  if (data.address !== undefined) row.address = data.address
  if (data.description !== undefined) row.description = data.description || null
  if (data.logoUrl !== undefined) row.logo_url = data.logoUrl || null
  if (data.instagramUrl !== undefined) row.instagram_url = data.instagramUrl.trim()
  if (data.facebookUrl !== undefined) row.facebook_url = data.facebookUrl.trim()
  if (data.tiktokUrl !== undefined) row.tiktok_url = data.tiktokUrl.trim()
  if (data.status !== undefined) row.status = data.status
  if (data.planId !== undefined) row.plan_id = data.planId || null
  return row
}

function mapCompanyMember(r: Row): CompanyMember {
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    userId: String(r.user_id),
    role: (r.role as CompanyMember['role']) ?? 'broker',
    joinedAt: String(r.joined_at ?? new Date().toISOString()),
  }
}

function mapBuilder(r: Row): Builder {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    cnpj: String(r.cnpj ?? ''),
    email: String(r.email ?? ''),
    phone: String(r.phone ?? ''),
    city: String(r.city ?? ''),
    state: String(r.state ?? ''),
    website: r.website ? String(r.website) : undefined,
    description: r.description ? String(r.description) : undefined,
    status: (r.status as Builder['status']) ?? 'active',
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

function builderToRow(data: Partial<Builder>): Row {
  const row: Row = {}
  if (data.name !== undefined) row.name = data.name
  if (data.cnpj !== undefined) row.cnpj = data.cnpj
  if (data.email !== undefined) row.email = data.email
  if (data.phone !== undefined) row.phone = data.phone
  if (data.city !== undefined) row.city = data.city
  if (data.state !== undefined) row.state = data.state
  if (data.website !== undefined) row.website = data.website || null
  if (data.description !== undefined) row.description = data.description || null
  if (data.status !== undefined) row.status = data.status
  return row
}

function mapDevelopment(r: Row): Development {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    builderId: String(r.builder_id ?? ''),
    developerId: r.developer_id ? String(r.developer_id) : null,
    address: String(r.address ?? ''),
    city: String(r.city ?? ''),
    state: String(r.state ?? ''),
    neighborhood: String(r.neighborhood ?? ''),
    description: String(r.description ?? ''),
    images: toStrArr(r.images),
    floorPlans: toStrArr(r.floor_plans),
    typologies: Array.isArray(r.typologies) ? (r.typologies as Development['typologies']) : [],
    status: (r.status as Development['status']) ?? 'lancamento',
    deliveryDate: r.delivery_date ? String(r.delivery_date) : undefined,
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

function developmentToRow(data: Partial<Development>): Row {
  const row: Row = {}
  if (data.name !== undefined) row.name = data.name
  if (data.builderId !== undefined) row.builder_id = cleanUuid(data.builderId)
  if (data.developerId !== undefined) row.developer_id = cleanUuid(data.developerId)
  if (data.address !== undefined) row.address = data.address
  if (data.city !== undefined) row.city = data.city
  if (data.state !== undefined) row.state = data.state
  if (data.neighborhood !== undefined) row.neighborhood = data.neighborhood
  if (data.description !== undefined) row.description = data.description
  if (data.images !== undefined) row.images = data.images
  if (data.floorPlans !== undefined) row.floor_plans = data.floorPlans
  if (data.typologies !== undefined) row.typologies = data.typologies
  if (data.status !== undefined) row.status = data.status
  if (data.deliveryDate !== undefined) row.delivery_date = data.deliveryDate || null
  return row
}

function mapProperty(r: Row): Property {
  const privRaw = r.property_private_details
  const priv = (Array.isArray(privRaw) ? privRaw[0] : privRaw) as Row | null | undefined
  const brokerRaw = r.property_broker_details
  const broker = (Array.isArray(brokerRaw) ? brokerRaw[0] : brokerRaw) as Row | null | undefined
  return {
    id: String(r.id),
    code: String(r.code ?? ''),
    title: String(r.title ?? ''),
    description: String(r.description ?? ''),
    developmentId: r.development_id ? String(r.development_id) : null,
    builderId: r.builder_id ? String(r.builder_id) : '',
    developerId: r.developer_id ? String(r.developer_id) : null,
    companyId: r.company_id ? String(r.company_id) : null,
    createdByUserId: String(r.created_by_user_id ?? ''),
    ownerName: String(priv?.owner_name ?? r.owner_name ?? ''),
    ownerContact: String(priv?.owner_contact ?? r.owner_contact ?? ''),
    advertiserWhatsapp: r.advertiser_whatsapp ? String(r.advertiser_whatsapp) : '',
    instagramUrl: r.instagram_url ? String(r.instagram_url) : '',
    facebookUrl: r.facebook_url ? String(r.facebook_url) : '',
    tiktokUrl: r.tiktok_url ? String(r.tiktok_url) : '',
    salesCommission: broker?.sales_commission ? String(broker.sales_commission) : '',
    paymentDirectFinancing: Boolean(r.payment_direct_financing),
    paymentBankFinancing: Boolean(r.payment_bank_financing),
    paymentMcmv: Boolean(r.payment_mcmv),
    directFinancingDownPayment: toOptNum(r.direct_financing_down_payment),
    isMultipropriedade: Boolean(r.is_multipropriedade),
    belowAppraisal: Boolean(r.below_appraisal),
    acceptsExchange: Boolean(r.accepts_exchange),
    state: String(r.state ?? ''),
    city: String(r.city ?? ''),
    neighborhood: String(r.neighborhood ?? ''),
    address: String(priv?.address ?? r.address ?? ''),
    type: (r.type as Property['type']) ?? 'apartamento',
    purpose: (r.purpose as Property['purpose']) ?? 'venda',
    price: toNum(r.price),
    condoFee: toOptNum(r.condo_fee),
    area: toNum(r.area),
    bedrooms: toNum(r.bedrooms),
    suites: toNum(r.suites),
    bathrooms: toNum(r.bathrooms),
    parking: toNum(r.parking),
    status: (r.status as Property['status']) ?? 'disponivel',
    images: toStrArr(r.images),
    pdfUrl: r.pdf_url ? String(r.pdf_url) : undefined,
    features: toStrArr(r.features),
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? r.created_at ?? new Date().toISOString()),
  }
}

function propertyToRow(data: Partial<Property>): Row {
  const row: Row = {}
  if (data.code !== undefined) row.code = data.code
  if (data.title !== undefined) row.title = data.title
  if (data.description !== undefined) row.description = data.description
  if (data.developmentId !== undefined) row.development_id = cleanUuid(data.developmentId)
  if (data.builderId !== undefined) row.builder_id = cleanUuid(data.builderId)
  if (data.developerId !== undefined) row.developer_id = cleanUuid(data.developerId)
  if (data.companyId !== undefined) row.company_id = cleanUuid(data.companyId)
  if (data.createdByUserId !== undefined) row.created_by_user_id = data.createdByUserId
  if (data.state !== undefined) row.state = data.state
  if (data.city !== undefined) row.city = data.city
  if (data.neighborhood !== undefined) row.neighborhood = data.neighborhood
  if (data.type !== undefined) row.type = data.type
  if (data.purpose !== undefined) row.purpose = data.purpose
  if (data.price !== undefined) row.price = data.price
  if (data.condoFee !== undefined) row.condo_fee = data.condoFee ?? null
  if (data.area !== undefined) row.area = data.area
  if (data.bedrooms !== undefined) row.bedrooms = data.bedrooms
  if (data.suites !== undefined) row.suites = data.suites
  if (data.bathrooms !== undefined) row.bathrooms = data.bathrooms
  if (data.parking !== undefined) row.parking = data.parking
  if (data.status !== undefined) row.status = data.status
  if (data.images !== undefined) row.images = data.images
  if (data.pdfUrl !== undefined) row.pdf_url = data.pdfUrl || null
  if (data.advertiserWhatsapp !== undefined) row.advertiser_whatsapp = data.advertiserWhatsapp.trim()
  if (data.instagramUrl !== undefined) row.instagram_url = data.instagramUrl.trim()
  if (data.facebookUrl !== undefined) row.facebook_url = data.facebookUrl.trim()
  if (data.tiktokUrl !== undefined) row.tiktok_url = data.tiktokUrl.trim()
  if (data.paymentDirectFinancing !== undefined) row.payment_direct_financing = Boolean(data.paymentDirectFinancing)
  if (data.paymentBankFinancing !== undefined) row.payment_bank_financing = Boolean(data.paymentBankFinancing)
  if (data.paymentMcmv !== undefined) row.payment_mcmv = Boolean(data.paymentMcmv)
  if (data.directFinancingDownPayment !== undefined) row.direct_financing_down_payment = data.directFinancingDownPayment ?? null
  if (data.isMultipropriedade !== undefined) row.is_multipropriedade = Boolean(data.isMultipropriedade)
  if (data.belowAppraisal !== undefined) row.below_appraisal = Boolean(data.belowAppraisal)
  if (data.acceptsExchange !== undefined) row.accepts_exchange = Boolean(data.acceptsExchange)
  if (data.features !== undefined) row.features = data.features
  return row
}

const PROPERTY_SELECT_PUBLIC = '*'
const PROPERTY_SELECT_AUTH = '*, property_private_details(owner_name, owner_contact, address), property_broker_details(sales_commission)'
const PUBLIC_USER_COLUMNS =
  'id, name, phone, role, creci, specialty, bio, company_id, avatar_url, instagram_url, facebook_url, tiktok_url, city, state, status, created_at'

async function hasActiveAuthSession(): Promise<boolean> {
  const { data } = await sb().auth.getSession()
  return Boolean(data.session)
}

function mapPriceHistory(r: Row): PriceHistory {
  return {
    id: String(r.id),
    propertyId: String(r.property_id),
    oldPrice: toNum(r.old_price),
    newPrice: toNum(r.new_price),
    changedAt: String(r.changed_at ?? new Date().toISOString()),
    userId: String(r.user_id ?? ''),
    userName: String(r.user_name ?? ''),
  }
}

function mapPlan(r: Row): Plan {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    description: String(r.description ?? ''),
    priceMonthly: toNum(r.price_monthly),
    priceYearly: toNum(r.price_yearly),
    users: toNum(r.users, 1),
    propertyLimit: toNum(r.property_limit, 10),
    photoLimit: toNum(r.photo_limit, 3),
    features: toStrArr(r.features),
    trialDays: toNum(r.trial_days),
    status: (r.status as Plan['status']) ?? 'active',
    highlighted: Boolean(r.highlighted),
    order: toNum(r.sort_order),
  }
}

function planToRow(data: Partial<Plan> & { id?: string }): Row {
  const row: Row = {}
  if (data.id !== undefined) row.id = data.id
  if (data.name !== undefined) row.name = data.name
  if (data.description !== undefined) row.description = data.description
  if (data.priceMonthly !== undefined) row.price_monthly = data.priceMonthly
  if (data.priceYearly !== undefined) row.price_yearly = data.priceYearly
  if (data.users !== undefined) row.users = data.users
  if (data.propertyLimit !== undefined) row.property_limit = data.propertyLimit
  if (data.photoLimit !== undefined) row.photo_limit = data.photoLimit
  if (data.features !== undefined) row.features = data.features
  if (data.trialDays !== undefined) row.trial_days = data.trialDays
  if (data.status !== undefined) row.status = data.status
  if (data.highlighted !== undefined) row.highlighted = data.highlighted
  if (data.order !== undefined) row.sort_order = data.order
  return row
}

function mapSubscription(r: Row): Subscription {
  return {
    id: String(r.id),
    planId: String(r.plan_id),
    holderType: (r.holder_type as Subscription['holderType']) ?? 'user',
    holderId: String(r.holder_id),
    status: (r.status as Subscription['status']) ?? 'active',
    cycle: (r.cycle as Subscription['cycle']) ?? 'monthly',
    startedAt: String(r.started_at ?? new Date().toISOString()),
    renewsAt: String(r.renews_at ?? new Date().toISOString()),
    amount: toNum(r.amount),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

function subscriptionToRow(data: Partial<Subscription>): Row {
  const row: Row = {}
  if (data.planId !== undefined) row.plan_id = data.planId
  if (data.holderType !== undefined) row.holder_type = data.holderType
  if (data.holderId !== undefined) row.holder_id = data.holderId
  if (data.status !== undefined) row.status = data.status
  if (data.cycle !== undefined) row.cycle = data.cycle
  if (data.startedAt !== undefined) row.started_at = data.startedAt
  if (data.renewsAt !== undefined) row.renews_at = data.renewsAt
  if (data.amount !== undefined) row.amount = data.amount
  return row
}

function mapPayment(r: Row): Payment {
  return {
    id: String(r.id),
    subscriptionId: String(r.subscription_id),
    holderId: String(r.holder_id),
    holderName: String(r.holder_name ?? ''),
    description: String(r.description ?? ''),
    amount: toNum(r.amount),
    status: (r.status as Payment['status']) ?? 'pending',
    method: (r.method as Payment['method']) ?? 'pix',
    dueDate: String(r.due_date ?? new Date().toISOString()),
    paidAt: r.paid_at ? String(r.paid_at) : undefined,
    invoiceNumber: String(r.invoice_number ?? ''),
    gateway: r.gateway ? (r.gateway as Payment['gateway']) : undefined,
    externalId: r.external_id ? String(r.external_id) : undefined,
    pixCode: r.pix_code ? String(r.pix_code) : undefined,
    cardBrand: r.card_brand ? String(r.card_brand) : undefined,
    cardLast4: r.card_last4 ? String(r.card_last4) : undefined,
    installments: toOptNum(r.installments),
    targetPlanId: r.target_plan_id ? String(r.target_plan_id) : undefined,
    targetCycle: r.target_cycle ? (r.target_cycle as Payment['targetCycle']) : undefined,
  }
}

function paymentToRow(data: Partial<Payment>): Row {
  const row: Row = {}
  if (data.subscriptionId !== undefined) row.subscription_id = data.subscriptionId
  if (data.holderId !== undefined) row.holder_id = data.holderId
  if (data.holderName !== undefined) row.holder_name = data.holderName
  if (data.description !== undefined) row.description = data.description
  if (data.amount !== undefined) row.amount = data.amount
  if (data.status !== undefined) row.status = data.status
  if (data.method !== undefined) row.method = data.method
  if (data.dueDate !== undefined) row.due_date = data.dueDate
  if (data.paidAt !== undefined) row.paid_at = data.paidAt || null
  if (data.invoiceNumber !== undefined) row.invoice_number = data.invoiceNumber
  if (data.gateway !== undefined) row.gateway = data.gateway || null
  if (data.externalId !== undefined) row.external_id = data.externalId || null
  if (data.pixCode !== undefined) row.pix_code = data.pixCode || null
  if (data.cardBrand !== undefined) row.card_brand = data.cardBrand || null
  if (data.cardLast4 !== undefined) row.card_last4 = data.cardLast4 || null
  if (data.installments !== undefined) row.installments = data.installments ?? null
  if (data.targetPlanId !== undefined) row.target_plan_id = data.targetPlanId || null
  if (data.targetCycle !== undefined) row.target_cycle = data.targetCycle || null
  return row
}

function mapImport(r: Row): PropertyImport {
  return {
    id: String(r.id),
    fileName: String(r.file_name ?? ''),
    fileType: (r.file_type as PropertyImport['fileType']) ?? 'xlsx',
    rows: toNum(r.rows),
    validRows: toNum(r.valid_rows),
    duplicateRows: toNum(r.duplicate_rows),
    invalidRows: toNum(r.invalid_rows),
    importedRows: toNum(r.imported_rows),
    status: (r.status as PropertyImport['status']) ?? 'completed',
    userId: String(r.user_id ?? ''),
    userName: String(r.user_name ?? ''),
    companyId: r.company_id ? String(r.company_id) : null,
    mapping: (r.mapping as Record<string, string>) ?? {},
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

function mapPdfTable(r: Row): PdfTableLink {
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    pdfUrl: String(r.pdf_url ?? ''),
    builderName: r.builder_name ? String(r.builder_name) : undefined,
    developmentName: r.development_name ? String(r.development_name) : undefined,
    city: r.city ? String(r.city) : undefined,
    state: r.state ? String(r.state) : undefined,
    notes: r.notes ? String(r.notes) : undefined,
    companyId: r.company_id ? String(r.company_id) : null,
    createdByUserId: String(r.created_by_user_id ?? ''),
    createdByName: String(r.created_by_name ?? ''),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

function pdfTableToRow(data: Partial<PdfTableLink>): Row {
  const row: Row = {}
  if (data.title !== undefined) row.title = data.title
  if (data.pdfUrl !== undefined) row.pdf_url = data.pdfUrl
  if (data.builderName !== undefined) row.builder_name = data.builderName || null
  if (data.developmentName !== undefined) row.development_name = data.developmentName || null
  if (data.city !== undefined) row.city = data.city || null
  if (data.state !== undefined) row.state = data.state || null
  if (data.notes !== undefined) row.notes = data.notes || null
  if (data.companyId !== undefined) row.company_id = cleanUuid(data.companyId)
  if (data.createdByUserId !== undefined) row.created_by_user_id = data.createdByUserId
  if (data.createdByName !== undefined) row.created_by_name = data.createdByName
  return row
}

function mapFavorite(r: Row): Favorite {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    propertyId: String(r.property_id),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

function mapSearchHistory(r: Row): SearchHistory {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    label: String(r.label ?? ''),
    filters: (r.filters as SearchHistory['filters']) ?? {},
    resultsCount: toNum(r.results_count),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

function mapAuditLog(r: Row): AuditLog {
  return {
    id: String(r.id),
    userId: String(r.user_id ?? ''),
    userName: String(r.user_name ?? ''),
    action: String(r.action ?? ''),
    entity: String(r.entity ?? ''),
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    description: String(r.description ?? ''),
    createdAt: String(r.created_at ?? new Date().toISOString()),
    ip: String(r.ip ?? ''),
  }
}

function mapNotification(r: Row): AppNotification {
  return {
    id: String(r.id),
    role: (r.role as AppNotification['role']) ?? null,
    targetUserId: r.target_user_id ? String(r.target_user_id) : undefined,
    propertyId: r.property_id ? String(r.property_id) : undefined,
    title: String(r.title ?? ''),
    message: String(r.message ?? ''),
    type: (r.type as AppNotification['type']) ?? 'info',
    createdAt: String(r.created_at ?? new Date().toISOString()),
    href: r.href ? String(r.href) : undefined,
    readBy: toStrArr(r.read_by),
  }
}

function mapAdminMessage(r: Row): AdminMessage {
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    body: String(r.body ?? ''),
    category: (r.category as AdminMessage['category']) ?? 'comunicado',
    scope: (r.scope as AdminMessage['scope']) ?? 'geral',
    recipientUserIds: toStrArr(r.recipient_user_ids),
    senderId: String(r.sender_id ?? ''),
    senderName: String(r.sender_name ?? ''),
    createdAt: String(r.created_at ?? new Date().toISOString()),
    readBy: toStrArr(r.read_by),
  }
}

function mapBanner(r: Row): PromotionalBanner {
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    subtitle: r.subtitle ? String(r.subtitle) : undefined,
    imageUrl: String(r.image_url ?? ''),
    slot: (r.slot as PromotionalBanner['slot']) ?? 'hero_top',
    pages: toStrArr(r.pages) as PromotionalBanner['pages'],
    propertyId: r.property_id ? String(r.property_id) : null,
    targetUrl: r.target_url ? String(r.target_url) : undefined,
    clientName: String(r.client_name ?? ''),
    amountPaid: toOptNum(r.amount_paid),
    startsAt: String(r.starts_at ?? new Date().toISOString()),
    endsAt: String(r.ends_at ?? new Date().toISOString()),
    active: Boolean(r.active),
    order: toNum(r.sort_order),
    createdAt: String(r.created_at ?? new Date().toISOString()),
    requestedByUserId: r.requested_by_user_id ? String(r.requested_by_user_id) : undefined,
    needsDesign: Boolean(r.needs_design),
    designNotes: r.design_notes ? String(r.design_notes) : undefined,
    paymentStatus: r.payment_status ? (r.payment_status as PromotionalBanner['paymentStatus']) : undefined,
  }
}

function bannerToRow(data: Partial<PromotionalBanner>): Row {
  const row: Row = {}
  if (data.title !== undefined) row.title = data.title
  if (data.subtitle !== undefined) row.subtitle = data.subtitle || null
  if (data.imageUrl !== undefined) row.image_url = data.imageUrl
  if (data.slot !== undefined) row.slot = data.slot
  if (data.pages !== undefined) row.pages = data.pages ?? []
  if (data.propertyId !== undefined) row.property_id = cleanUuid(data.propertyId)
  if (data.targetUrl !== undefined) row.target_url = data.targetUrl || null
  if (data.clientName !== undefined) row.client_name = data.clientName
  if (data.amountPaid !== undefined) row.amount_paid = data.amountPaid ?? null
  if (data.startsAt !== undefined) row.starts_at = data.startsAt
  if (data.endsAt !== undefined) row.ends_at = data.endsAt
  if (data.active !== undefined) row.active = data.active
  if (data.order !== undefined) row.sort_order = data.order
  if (data.requestedByUserId !== undefined) row.requested_by_user_id = cleanUuid(data.requestedByUserId)
  if (data.needsDesign !== undefined) row.needs_design = data.needsDesign
  if (data.designNotes !== undefined) row.design_notes = data.designNotes || null
  if (data.paymentStatus !== undefined) row.payment_status = data.paymentStatus || null
  return row
}

/* ------------------------------------------------------------------ */
/* Usuários                                                            */
/* ------------------------------------------------------------------ */

export class SupabaseUserRepository implements UserRepository {
  async list(query: UserQuery = {}): Promise<PaginatedResult<User>> {
    const authed = await hasActiveAuthSession()
    let req = sb()
      .from('users')
      .select(authed ? '*' : PUBLIC_USER_COLUMNS)
    if (authed) {
      req = query.onlyDeleted ? req.not('deleted_at', 'is', null) : req.is('deleted_at', null)
    } else if (query.onlyDeleted) {
      return paginate([], query)
    }
    if (query.role) req = req.eq('role', query.role)
    if (query.status) req = req.eq('status', query.status)
    if (query.companyId !== undefined) {
      req = query.companyId === null ? req.is('company_id', null) : req.eq('company_id', query.companyId)
    }

    const [{ data, error }, { data: compRows }] = await Promise.all([
      req.order('created_at', { ascending: false }),
      query.search ? sb().from('companies').select('id, name') : Promise.resolve({ data: [] as Row[] }),
    ])
    throwIfError(error)

    const companyNames = new Map((compRows ?? []).map((c) => [String(c.id), String(c.name)]))
    const mapped = (data ?? []).map((r) => mapUser(r as unknown as Row))
    const filtered = query.search
      ? mapped.filter((u) => matchSearch(query.search, [u.name, u.email, u.phone, u.creci, companyNames.get(u.companyId ?? '')]))
      : mapped

    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async getById(id: string): Promise<User | null> {
    const authed = await hasActiveAuthSession()
    const { data, error } = await sb()
      .from('users')
      .select(authed ? '*' : PUBLIC_USER_COLUMNS)
      .eq('id', id)
      .maybeSingle()
    throwIfError(error)
    return data ? mapUser(data as unknown as Row) : null
  }

  async findByEmail(email: string): Promise<User | null> {
    const target = email.trim().toLowerCase()
    const { data, error } = await sb().from('users').select('*').ilike('email', target).is('deleted_at', null).maybeSingle()
    throwIfError(error)
    return data ? mapUser(data as Row) : null
  }

  async create(data: Omit<User, 'id' | 'createdAt'> & { id?: string; authUserId?: string }): Promise<User> {
    const payload = userToRow(data)
    const { data: created, error } = await sb().from('users').insert(payload).select('*').single()
    throwIfError(error, 'Já existe um usuário cadastrado com este e-mail.')
    return mapUser(created as Row)
  }

  async update(id: string, data: Partial<User>): Promise<User> {
    const payload = userToRow(data)
    if (Object.keys(payload).length === 0) {
      const existing = await this.getById(id)
      if (!existing) throw new Error(`Usuário não encontrado: ${id}`)
      return existing
    }
    const { data: updated, error } = await sb().from('users').update(payload).eq('id', id).select('*').single()
    throwIfError(error, 'Já existe outro usuário com este e-mail.')
    return mapUser(updated as Row)
  }

  async remove(id: string): Promise<void> {
    await sb().from('subscriptions').delete().eq('holder_type', 'user').eq('holder_id', id)
    const { error } = await sb().from('users').delete().eq('id', id)
    throwIfError(error)
  }

  async countByRole(role: User['role']): Promise<number> {
    const { count, error } = await sb().from('users').select('*', { count: 'exact', head: true }).eq('role', role).is('deleted_at', null)
    throwIfError(error)
    return count ?? 0
  }
}

/* ------------------------------------------------------------------ */
/* Imobiliárias                                                        */
/* ------------------------------------------------------------------ */

export class SupabaseCompanyRepository implements CompanyRepository {
  async list(query: CompanyQuery = {}): Promise<PaginatedResult<Company>> {
    let req = sb().from('companies').select('*')
    if (query.status) req = req.eq('status', query.status)
    const { data, error } = await req.order('created_at', { ascending: false })
    throwIfError(error)
    const mapped = (data ?? []).map((r) => mapCompany(r as Row))
    const filtered = query.search
      ? mapped.filter((c) => matchSearch(query.search, [c.name, c.cnpj, c.city, c.state, c.email]))
      : mapped
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async listAll(): Promise<Company[]> {
    const { data, error } = await sb().from('companies').select('*').order('created_at', { ascending: false })
    throwIfError(error)
    return (data ?? []).map((r) => mapCompany(r as Row))
  }

  async getById(id: string): Promise<Company | null> {
    const { data, error } = await sb().from('companies').select('*').eq('id', id).maybeSingle()
    throwIfError(error)
    return data ? mapCompany(data as Row) : null
  }

  async create(data: Omit<Company, 'id' | 'createdAt'>): Promise<Company> {
    const { data: created, error } = await sb().from('companies').insert(companyToRow(data)).select('*').single()
    throwIfError(error)
    return mapCompany(created as Row)
  }

  async update(id: string, data: Partial<Company>): Promise<Company> {
    const { data: updated, error } = await sb().from('companies').update(companyToRow(data)).eq('id', id).select('*').single()
    throwIfError(error)
    return mapCompany(updated as Row)
  }

  async remove(id: string): Promise<void> {
    await sb().from('subscriptions').delete().eq('holder_type', 'company').eq('holder_id', id)
    const { error } = await sb().from('companies').delete().eq('id', id)
    throwIfError(error)
  }

  async listMembers(companyId: string): Promise<CompanyMember[]> {
    if (!companyId) return []
    const { data, error } = await sb().from('company_members').select('*').eq('company_id', companyId)
    throwIfError(error)
    return (data ?? []).map((r) => mapCompanyMember(r as Row))
  }

  async listAllMembers(): Promise<CompanyMember[]> {
    const { data, error } = await sb().from('company_members').select('*')
    throwIfError(error)
    return (data ?? []).map((r) => mapCompanyMember(r as Row))
  }

  async addMember(member: Omit<CompanyMember, 'id' | 'joinedAt'>): Promise<CompanyMember> {
    const { data: created, error } = await sb()
      .from('company_members')
      .upsert(
        {
          company_id: member.companyId,
          user_id: member.userId,
          role: member.role,
        },
        { onConflict: 'company_id,user_id' },
      )
      .select('*')
      .single()
    throwIfError(error)
    await sb().from('users').update({ company_id: member.companyId }).eq('id', member.userId)
    return mapCompanyMember(created as Row)
  }

  async removeMember(memberId: string): Promise<void> {
    const { data: member } = await sb().from('company_members').select('user_id').eq('id', memberId).maybeSingle()
    const { error } = await sb().from('company_members').delete().eq('id', memberId)
    throwIfError(error)
    if (member?.user_id) {
      await sb().from('users').update({ company_id: null }).eq('id', member.user_id)
    }
  }
}

/* ------------------------------------------------------------------ */
/* Imóveis                                                             */
/* ------------------------------------------------------------------ */

export class SupabasePropertyRepository implements PropertyRepository {
  async list(query: PropertyQuery = {}): Promise<PaginatedResult<Property>> {
    const authed = await hasActiveAuthSession()
    let req = sb()
      .from('properties')
      .select(authed ? PROPERTY_SELECT_AUTH : PROPERTY_SELECT_PUBLIC)
    if (query.companyId) req = req.eq('company_id', query.companyId)
    if (query.createdByUserId) req = req.eq('created_by_user_id', query.createdByUserId)
    if (query.status) req = req.eq('status', query.status)
    if (query.state) req = req.eq('state', query.state)
    if (query.city) req = req.eq('city', query.city)
    if (query.neighborhood) req = req.eq('neighborhood', query.neighborhood)
    if (query.type) req = req.eq('type', query.type)
    if (query.purpose) req = req.eq('purpose', query.purpose)
    if (query.priceMin !== undefined) req = req.gte('price', query.priceMin)
    if (query.priceMax !== undefined) req = req.lte('price', query.priceMax)
    if (query.bedrooms !== undefined) req = req.gte('bedrooms', query.bedrooms)
    if (query.suites !== undefined) req = req.gte('suites', query.suites)
    if (query.parking !== undefined) req = req.gte('parking', query.parking)
    if (query.areaMin !== undefined) req = req.gte('area', query.areaMin)
    if (query.areaMax !== undefined) req = req.lte('area', query.areaMax)
    if (query.builderId) req = req.eq('builder_id', query.builderId)
    if (query.developerId) req = req.eq('developer_id', query.developerId)
    if (query.developmentId) req = req.eq('development_id', query.developmentId)
    if (query.directFinancing) req = req.eq('payment_direct_financing', true)
    if (query.bankFinancing) req = req.eq('payment_bank_financing', true)
    if (query.mcmv) req = req.eq('payment_mcmv', true)
    if (query.maxDownPayment !== undefined) {
      req = req.eq('payment_direct_financing', true).lte('direct_financing_down_payment', query.maxDownPayment)
    }
    if (query.excludeMultipropriedade) req = req.eq('is_multipropriedade', false)
    if (query.belowAppraisal) req = req.eq('below_appraisal', true)
    if (query.acceptsExchange) req = req.eq('accepts_exchange', true)

    const needsVisibilityContext = !query.includeUnpaid
    const search = query.term || query.search

    const [
      { data: propRows, error },
      subsRes,
      usersRes,
      companiesRes,
      buildersRes,
      developmentsRes,
    ] = await Promise.all([
      req.order('created_at', { ascending: false }),
      needsVisibilityContext && authed ? sb().from('subscriptions').select('*') : Promise.resolve({ data: [] as Row[] }),
      needsVisibilityContext ? sb().from('users').select('id, status') : Promise.resolve({ data: [] as Row[] }),
      needsVisibilityContext ? sb().from('companies').select('id, status') : Promise.resolve({ data: [] as Row[] }),
      search ? sb().from('builders').select('id, name') : Promise.resolve({ data: [] as Row[] }),
      search ? sb().from('developments').select('id, name') : Promise.resolve({ data: [] as Row[] }),
    ])
    throwIfError(error)

    const subscriptions = (subsRes.data ?? []).map((r) => mapSubscription(r as Row))
    const users = (usersRes.data ?? []).map((r) => mapUser(r as Row))
    const companies = (companiesRes.data ?? []).map((r) => mapCompany(r as Row))
    const builders = new Map((buildersRes.data ?? []).map((b) => [String(b.id), String(b.name)]))
    const developments = new Map((developmentsRes.data ?? []).map((d) => [String(d.id), String(d.name)]))

    const mapped = (propRows ?? []).map((r) => mapProperty(r as unknown as Row))
    const filtered = mapped.filter((p) => {
      if (needsVisibilityContext && isPropertyHiddenBySubscription(p, { subscriptions, users, companies })) return false
      if (query.alertFilter === 'no_photo' && p.images.length > 0) return false
      if (query.alertFilter === 'stale_15' && daysSince(p.updatedAt) <= 15) return false
      if (query.alertFilter === 'attention' && p.images.length > 0 && daysSince(p.updatedAt) <= 15) return false
      if (!search) return true
      const canSearchPrivate = Boolean(query.viewerId && p.createdByUserId === query.viewerId)
      return matchSearch(search, [
        p.code,
        p.title,
        p.city,
        p.neighborhood,
        ...(canSearchPrivate ? [p.address, p.ownerName, p.ownerContact] : []),
        builders.get(p.builderId),
        developments.get(p.developmentId ?? ''),
      ])
    })

    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async listAll(): Promise<Property[]> {
    const authed = await hasActiveAuthSession()
    const { data, error } = await sb()
      .from('properties')
      .select(authed ? PROPERTY_SELECT_AUTH : PROPERTY_SELECT_PUBLIC)
      .order('created_at', { ascending: false })
    throwIfError(error)
    return (data ?? []).map((r) => mapProperty(r as unknown as Row))
  }

  async getById(id: string): Promise<Property | null> {
    const authed = await hasActiveAuthSession()
    const { data, error } = await sb()
      .from('properties')
      .select(authed ? PROPERTY_SELECT_AUTH : PROPERTY_SELECT_PUBLIC)
      .eq('id', id)
      .maybeSingle()
    throwIfError(error)
    return data ? mapProperty(data as unknown as Row) : null
  }

  async create(data: Omit<Property, 'id' | 'createdAt' | 'updatedAt'>): Promise<Property> {
    const { data: created, error } = await sb().from('properties').insert(propertyToRow(data)).select('*').single()
    throwIfError(error, `Já existe um imóvel com o código ${data.code}.`)
    const propId = String((created as Row).id)
    if (data.ownerName || data.ownerContact || data.address) {
      await sb()
        .from('property_private_details')
        .upsert(
          {
            property_id: propId,
            owner_name: data.ownerName ?? '',
            owner_contact: data.ownerContact ?? '',
            address: data.address ?? '',
          },
          { onConflict: 'property_id' },
        )
        .then(() => undefined)
    }
    if (data.salesCommission?.trim()) {
      await sb()
        .from('property_broker_details')
        .upsert(
          {
            property_id: propId,
            sales_commission: data.salesCommission.trim(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'property_id' },
        )
        .then(() => undefined)
    }
    const full = await this.getById(propId)
    return full ?? mapProperty(created as Row)
  }

  async update(id: string, data: Partial<Property>): Promise<Property> {
    const payload = propertyToRow(data)
    if (Object.keys(payload).length > 0) {
      const { error } = await sb().from('properties').update(payload).eq('id', id)
      throwIfError(error, data.code ? `Já existe um imóvel com o código ${data.code}.` : undefined)
    }
    if (data.ownerName !== undefined || data.ownerContact !== undefined || data.address !== undefined) {
      const privPatch: Row = { property_id: id }
      if (data.ownerName !== undefined) privPatch.owner_name = data.ownerName
      if (data.ownerContact !== undefined) privPatch.owner_contact = data.ownerContact
      if (data.address !== undefined) privPatch.address = data.address
      await sb().from('property_private_details').upsert(privPatch, { onConflict: 'property_id' }).then(() => undefined)
    }
    if (data.salesCommission !== undefined) {
      await sb()
        .from('property_broker_details')
        .upsert(
          {
            property_id: id,
            sales_commission: data.salesCommission.trim(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'property_id' },
        )
        .then(() => undefined)
    }
    const full = await this.getById(id)
    if (!full) throw new Error(`Imóvel não encontrado: ${id}`)
    return full
  }

  async remove(id: string): Promise<void> {
    const { error } = await sb().from('properties').delete().eq('id', id)
    throwIfError(error)
  }

  async getPriceHistory(propertyId: string): Promise<PriceHistory[]> {
    const { data, error } = await sb()
      .from('price_history')
      .select('*')
      .eq('property_id', propertyId)
      .order('changed_at', { ascending: false })
    throwIfError(error)
    return (data ?? []).map((r) => mapPriceHistory(r as Row))
  }

  async addPriceHistory(entry: Omit<PriceHistory, 'id'>): Promise<PriceHistory> {
    const { data: created, error } = await sb()
      .from('price_history')
      .insert({
        property_id: entry.propertyId,
        old_price: entry.oldPrice,
        new_price: entry.newPrice,
        changed_at: entry.changedAt,
        user_id: cleanUuid(entry.userId),
        user_name: entry.userName,
      })
      .select('*')
      .single()
    throwIfError(error)
    return mapPriceHistory(created as Row)
  }
}

/* ------------------------------------------------------------------ */
/* Empreendimentos                                                     */
/* ------------------------------------------------------------------ */

export class SupabaseDevelopmentRepository implements DevelopmentRepository {
  async list(query: DevelopmentQuery = {}): Promise<PaginatedResult<Development>> {
    let req = sb().from('developments').select('*')
    if (query.status) req = req.eq('status', query.status)
    if (query.builderId) req = req.eq('builder_id', query.builderId)
    if (query.city) req = req.eq('city', query.city)

    const [{ data, error }, { data: builderRows }] = await Promise.all([
      req.order('created_at', { ascending: false }),
      query.search ? sb().from('builders').select('id, name') : Promise.resolve({ data: [] as Row[] }),
    ])
    throwIfError(error)

    const builders = new Map((builderRows ?? []).map((b) => [String(b.id), String(b.name)]))
    const mapped = (data ?? []).map((r) => mapDevelopment(r as Row))
    const filtered = query.search
      ? mapped.filter((d) => matchSearch(query.search, [d.name, d.city, d.neighborhood, builders.get(d.builderId)]))
      : mapped
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async listAll(): Promise<Development[]> {
    const { data, error } = await sb().from('developments').select('*').order('created_at', { ascending: false })
    throwIfError(error)
    return (data ?? []).map((r) => mapDevelopment(r as Row))
  }

  async getById(id: string): Promise<Development | null> {
    const { data, error } = await sb().from('developments').select('*').eq('id', id).maybeSingle()
    throwIfError(error)
    return data ? mapDevelopment(data as Row) : null
  }

  async create(data: Omit<Development, 'id' | 'createdAt'>): Promise<Development> {
    const { data: created, error } = await sb().from('developments').insert(developmentToRow(data)).select('*').single()
    throwIfError(error)
    return mapDevelopment(created as Row)
  }

  async update(id: string, data: Partial<Development>): Promise<Development> {
    const { data: updated, error } = await sb().from('developments').update(developmentToRow(data)).eq('id', id).select('*').single()
    throwIfError(error)
    return mapDevelopment(updated as Row)
  }

  async remove(id: string): Promise<void> {
    const { error } = await sb().from('developments').delete().eq('id', id)
    throwIfError(error)
  }
}

/* ------------------------------------------------------------------ */
/* Construtoras e incorporadoras                                       */
/* ------------------------------------------------------------------ */

export class SupabaseBuilderRepository implements BuilderRepository {
  async list(query: BuilderQuery = {}): Promise<PaginatedResult<Builder>> {
    let req = sb().from('builders').select('*')
    if (query.status) req = req.eq('status', query.status)
    const { data, error } = await req.order('name', { ascending: true })
    throwIfError(error)
    const mapped = (data ?? []).map((r) => mapBuilder(r as Row))
    const filtered = query.search
      ? mapped.filter((b) => matchSearch(query.search, [b.name, b.cnpj, b.city, b.state, b.email]))
      : mapped
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'name', sortDir: 'asc' })
  }

  async listAll(): Promise<Builder[]> {
    const { data, error } = await sb().from('builders').select('*').order('name', { ascending: true })
    throwIfError(error)
    return (data ?? []).map((r) => mapBuilder(r as Row))
  }

  async getById(id: string): Promise<Builder | null> {
    const { data, error } = await sb().from('builders').select('*').eq('id', id).maybeSingle()
    throwIfError(error)
    return data ? mapBuilder(data as Row) : null
  }

  async create(data: Omit<Builder, 'id' | 'createdAt'>): Promise<Builder> {
    const { data: created, error } = await sb().from('builders').insert(builderToRow(data)).select('*').single()
    throwIfError(error)
    return mapBuilder(created as Row)
  }

  async update(id: string, data: Partial<Builder>): Promise<Builder> {
    const { data: updated, error } = await sb().from('builders').update(builderToRow(data)).eq('id', id).select('*').single()
    throwIfError(error)
    return mapBuilder(updated as Row)
  }

  async remove(id: string): Promise<void> {
    const { error } = await sb().from('builders').delete().eq('id', id)
    throwIfError(error)
  }
}

export class SupabaseDeveloperRepository implements DeveloperRepository {
  async listAll(): Promise<Developer[]> {
    const { data, error } = await sb().from('developers').select('*').order('name', { ascending: true })
    throwIfError(error)
    return (data ?? []).map((r) => mapBuilder(r as Row))
  }

  async create(data: Omit<Developer, 'id' | 'createdAt'>): Promise<Developer> {
    const { data: created, error } = await sb().from('developers').insert(builderToRow(data)).select('*').single()
    throwIfError(error)
    return mapBuilder(created as Row)
  }

  async update(id: string, data: Partial<Developer>): Promise<Developer> {
    const { data: updated, error } = await sb().from('developers').update(builderToRow(data)).eq('id', id).select('*').single()
    throwIfError(error)
    return mapBuilder(updated as Row)
  }

  async remove(id: string): Promise<void> {
    const { error } = await sb().from('developers').delete().eq('id', id)
    throwIfError(error)
  }
}

/* ------------------------------------------------------------------ */
/* Planos                                                              */
/* ------------------------------------------------------------------ */

export class SupabasePlanRepository implements PlanRepository {
  async list(query: PlanQuery = {}): Promise<Plan[]> {
    let req = sb().from('plans').select('*')
    if (query.status) req = req.eq('status', query.status)
    const { data, error } = await req.order('sort_order', { ascending: true })
    throwIfError(error)
    const mapped = (data ?? []).map((r) => mapPlan(r as Row))
    return query.search ? mapped.filter((p) => matchSearch(query.search, [p.name, p.description])) : mapped
  }

  async getById(id: string): Promise<Plan | null> {
    const { data, error } = await sb().from('plans').select('*').eq('id', id).maybeSingle()
    throwIfError(error)
    return data ? mapPlan(data as Row) : null
  }

  async create(data: Omit<Plan, 'id'>): Promise<Plan> {
    const slug = data.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .toLowerCase()
      .replace(/^_|_$/g, '')
    const id = `plan_${slug || Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const { data: created, error } = await sb().from('plans').insert(planToRow({ ...data, id })).select('*').single()
    throwIfError(error)
    return mapPlan(created as Row)
  }

  async update(id: string, data: Partial<Plan>): Promise<Plan> {
    const { data: updated, error } = await sb().from('plans').update(planToRow(data)).eq('id', id).select('*').single()
    throwIfError(error)
    return mapPlan(updated as Row)
  }

  async remove(id: string): Promise<void> {
    const { error } = await sb().from('plans').delete().eq('id', id)
    throwIfError(error)
  }
}

/* ------------------------------------------------------------------ */
/* Assinaturas                                                         */
/* ------------------------------------------------------------------ */

export class SupabaseSubscriptionRepository implements SubscriptionRepository {
  async list(query: SubscriptionQuery = {}): Promise<PaginatedResult<Subscription>> {
    if (!(await hasActiveAuthSession())) return paginate([], query)
    let req = sb().from('subscriptions').select('*')
    if (query.status) req = req.eq('status', query.status)
    if (query.planId) req = req.eq('plan_id', query.planId)
    if (query.holderType) req = req.eq('holder_type', query.holderType)
    const { data, error } = await req.order('created_at', { ascending: false })
    throwIfError(error)
    const mapped = (data ?? []).map((r) => mapSubscription(r as Row))
    return paginate(mapped, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async listAll(): Promise<Subscription[]> {
    if (!(await hasActiveAuthSession())) return []
    const { data, error } = await sb().from('subscriptions').select('*').order('created_at', { ascending: false })
    throwIfError(error)
    return (data ?? []).map((r) => mapSubscription(r as Row))
  }

  async getById(id: string): Promise<Subscription | null> {
    if (!(await hasActiveAuthSession())) return null
    const { data, error } = await sb().from('subscriptions').select('*').eq('id', id).maybeSingle()
    throwIfError(error)
    return data ? mapSubscription(data as Row) : null
  }

  async getByHolder(holderType: 'user' | 'company', holderId: string): Promise<Subscription | null> {
    if (!(await hasActiveAuthSession())) return null
    const { data, error } = await sb()
      .from('subscriptions')
      .select('*')
      .eq('holder_type', holderType)
      .eq('holder_id', holderId)
      .order('created_at', { ascending: false })
    throwIfError(error)
    const list = (data ?? [])
      .map((r) => mapSubscription(r as Row))
      .sort((a, b) => (a.status === 'canceled' ? 1 : 0) - (b.status === 'canceled' ? 1 : 0) || b.createdAt.localeCompare(a.createdAt))
    return list[0] ?? null
  }

  async create(data: Omit<Subscription, 'id' | 'createdAt'>): Promise<Subscription> {
    const { data: created, error } = await sb().from('subscriptions').insert(subscriptionToRow(data)).select('*').single()
    throwIfError(error)
    return mapSubscription(created as Row)
  }

  async update(id: string, data: Partial<Subscription>): Promise<Subscription> {
    const { data: updated, error } = await sb().from('subscriptions').update(subscriptionToRow(data)).eq('id', id).select('*').single()
    throwIfError(error)
    return mapSubscription(updated as Row)
  }

  async changePlan(id: string, planId: string, cycle: Subscription['cycle'], amount: number): Promise<Subscription> {
    const renews = getReferenceDate()
    renews.setDate(renews.getDate() + (cycle === 'yearly' ? 365 : 30))
    return this.update(id, { planId, cycle, amount, status: 'active', renewsAt: renews.toISOString() })
  }

  async remove(id: string): Promise<void> {
    const { error } = await sb().from('subscriptions').delete().eq('id', id)
    throwIfError(error)
  }
}

/* ------------------------------------------------------------------ */
/* Pagamentos                                                          */
/* ------------------------------------------------------------------ */

export class SupabasePaymentRepository implements PaymentRepository {
  async list(query: PaymentQuery = {}): Promise<PaginatedResult<Payment>> {
    let req = sb().from('payments').select('*')
    if (query.status) req = req.eq('status', query.status)
    if (query.method) req = req.eq('method', query.method)
    if (query.subscriptionId) req = req.eq('subscription_id', query.subscriptionId)
    const { data, error } = await req.order('due_date', { ascending: false })
    throwIfError(error)
    const mapped = (data ?? []).map((r) => mapPayment(r as Row))
    const filtered = query.search
      ? mapped.filter((p) => matchSearch(query.search, [p.holderName, p.description, p.invoiceNumber]))
      : mapped
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'dueDate', sortDir: 'desc' })
  }

  async listAll(): Promise<Payment[]> {
    const { data, error } = await sb().from('payments').select('*').order('due_date', { ascending: false })
    throwIfError(error)
    return (data ?? []).map((r) => mapPayment(r as Row))
  }

  async create(data: Omit<Payment, 'id'>): Promise<Payment> {
    const { data: created, error } = await sb().from('payments').insert(paymentToRow(data)).select('*').single()
    throwIfError(error)
    return mapPayment(created as Row)
  }

  async update(id: string, data: Partial<Payment>): Promise<Payment> {
    const { data: updated, error } = await sb().from('payments').update(paymentToRow(data)).eq('id', id).select('*').single()
    throwIfError(error)
    return mapPayment(updated as Row)
  }
}

/* ------------------------------------------------------------------ */
/* Importações e Tabelas PDF                                           */
/* ------------------------------------------------------------------ */

export class SupabaseImportRepository implements ImportRepository {
  async list(query: ImportQuery = {}): Promise<PaginatedResult<PropertyImport>> {
    let req = sb().from('property_imports').select('*')
    if (query.companyId) req = req.eq('company_id', query.companyId)
    if (query.userId) req = req.eq('user_id', query.userId)
    if (query.status) req = req.eq('status', query.status)
    const { data, error } = await req.order('created_at', { ascending: false })
    throwIfError(error)
    const mapped = (data ?? []).map((r) => mapImport(r as Row))
    const filtered = query.search ? mapped.filter((i) => matchSearch(query.search, [i.fileName, i.userName])) : mapped
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async create(data: Omit<PropertyImport, 'id' | 'createdAt'>): Promise<PropertyImport> {
    const { data: created, error } = await sb()
      .from('property_imports')
      .insert({
        file_name: data.fileName,
        file_type: data.fileType,
        rows: data.rows,
        valid_rows: data.validRows,
        duplicate_rows: data.duplicateRows,
        invalid_rows: data.invalidRows,
        imported_rows: data.importedRows,
        status: data.status,
        user_id: cleanUuid(data.userId),
        user_name: data.userName,
        company_id: cleanUuid(data.companyId),
        mapping: data.mapping,
      })
      .select('*')
      .single()
    throwIfError(error)
    return mapImport(created as Row)
  }
}

export class SupabasePdfTableRepository implements PdfTableRepository {
  async list(query: PdfTableQuery = {}): Promise<PaginatedResult<PdfTableLink>> {
    let req = sb().from('pdf_table_links').select('*')
    if (query.companyId) req = req.eq('company_id', query.companyId)
    if (query.createdByUserId) req = req.eq('created_by_user_id', query.createdByUserId)
    const { data, error } = await req.order('created_at', { ascending: false })
    throwIfError(error)
    const mapped = (data ?? []).map((r) => mapPdfTable(r as Row))
    const filtered = query.search
      ? mapped.filter((item) =>
          matchSearch(query.search, [
            item.title,
            item.builderName,
            item.developmentName,
            item.city,
            item.state,
            item.createdByName,
          ]),
        )
      : mapped
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async getById(id: string): Promise<PdfTableLink | null> {
    const { data, error } = await sb().from('pdf_table_links').select('*').eq('id', id).maybeSingle()
    throwIfError(error)
    return data ? mapPdfTable(data as Row) : null
  }

  async create(data: Omit<PdfTableLink, 'id' | 'createdAt'>): Promise<PdfTableLink> {
    const { data: created, error } = await sb().from('pdf_table_links').insert(pdfTableToRow(data)).select('*').single()
    throwIfError(error)
    return mapPdfTable(created as Row)
  }

  async update(id: string, data: Partial<PdfTableLink>): Promise<PdfTableLink> {
    const { data: updated, error } = await sb().from('pdf_table_links').update(pdfTableToRow(data)).eq('id', id).select('*').single()
    throwIfError(error)
    return mapPdfTable(updated as Row)
  }

  async remove(id: string): Promise<void> {
    const { error } = await sb().from('pdf_table_links').delete().eq('id', id)
    throwIfError(error)
  }
}

/* ------------------------------------------------------------------ */
/* Favoritos e Histórico de buscas                                     */
/* ------------------------------------------------------------------ */

export class SupabaseFavoriteRepository implements FavoriteRepository {
  async listByUser(userId: string): Promise<Favorite[]> {
    const { data, error } = await sb()
      .from('favorites')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
    throwIfError(error)
    return (data ?? []).map((r) => mapFavorite(r as Row))
  }

  async isFavorite(userId: string, propertyId: string): Promise<boolean> {
    const { count, error } = await sb()
      .from('favorites')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('property_id', propertyId)
    throwIfError(error)
    return (count ?? 0) > 0
  }

  async add(userId: string, propertyId: string): Promise<Favorite> {
    const { data: created, error } = await sb()
      .from('favorites')
      .upsert({ user_id: userId, property_id: propertyId }, { onConflict: 'user_id,property_id' })
      .select('*')
      .single()
    throwIfError(error)
    return mapFavorite(created as Row)
  }

  async remove(userId: string, propertyId: string): Promise<void> {
    const { error } = await sb().from('favorites').delete().eq('user_id', userId).eq('property_id', propertyId)
    throwIfError(error)
  }

  async removeById(id: string): Promise<void> {
    const { error } = await sb().from('favorites').delete().eq('id', id)
    throwIfError(error)
  }
}

export class SupabaseSearchHistoryRepository implements SearchHistoryRepository {
  async listByUser(userId: string, limit?: number): Promise<SearchHistory[]> {
    let req = sb().from('search_history').select('*').eq('user_id', userId).order('created_at', { ascending: false })
    if (limit) req = req.limit(limit)
    const { data, error } = await req
    throwIfError(error)
    return (data ?? []).map((r) => mapSearchHistory(r as Row))
  }

  async add(entry: Omit<SearchHistory, 'id' | 'createdAt'>): Promise<SearchHistory> {
    const { data: created, error } = await sb()
      .from('search_history')
      .insert({
        user_id: entry.userId,
        label: entry.label,
        filters: entry.filters,
        results_count: entry.resultsCount,
      })
      .select('*')
      .single()
    throwIfError(error)
    return mapSearchHistory(created as Row)
  }

  async remove(id: string): Promise<void> {
    const { error } = await sb().from('search_history').delete().eq('id', id)
    throwIfError(error)
  }

  async clear(userId: string): Promise<void> {
    const { error } = await sb().from('search_history').delete().eq('user_id', userId)
    throwIfError(error)
  }
}

/* ------------------------------------------------------------------ */
/* Auditoria, Notificações, Mensagens Admin e Banners                  */
/* ------------------------------------------------------------------ */

export class SupabaseAuditLogRepository implements AuditLogRepository {
  async list(query: AuditQuery = {}): Promise<PaginatedResult<AuditLog>> {
    let req = sb().from('audit_logs').select('*')
    if (query.entity) req = req.eq('entity', query.entity)
    const { data, error } = await req.order('created_at', { ascending: false }).limit(400)
    throwIfError(error)
    const mapped = (data ?? []).map((r) => mapAuditLog(r as Row))
    const filtered = query.search
      ? mapped.filter((l) => matchSearch(query.search, [l.userName, l.description, l.action, l.entity]))
      : mapped
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async listAll(): Promise<AuditLog[]> {
    const { data, error } = await sb().from('audit_logs').select('*').order('created_at', { ascending: false }).limit(400)
    throwIfError(error)
    return (data ?? []).map((r) => mapAuditLog(r as Row))
  }

  async create(entry: Omit<AuditLog, 'id' | 'createdAt'>): Promise<AuditLog> {
    const { data: created, error } = await sb()
      .from('audit_logs')
      .insert({
        user_id: cleanUuid(entry.userId),
        user_name: entry.userName,
        action: entry.action,
        entity: entry.entity,
        entity_id: entry.entityId ?? null,
        description: entry.description,
        ip: entry.ip,
      })
      .select('*')
      .single()
    throwIfError(error)
    return mapAuditLog(created as Row)
  }
}

export class SupabaseNotificationRepository implements NotificationRepository {
  async listFor(role: User['role'], userId: string): Promise<AppNotification[]> {
    const { data, error } = await sb()
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    throwIfError(error)
    return (data ?? [])
      .map((r) => mapNotification(r as Row))
      .filter((n) => (n.targetUserId ? n.targetUserId === userId : n.role === null || n.role === role))
  }

  async create(entry: Omit<AppNotification, 'id' | 'createdAt' | 'readBy'>): Promise<AppNotification> {
    const { data: created, error } = await sb()
      .from('notifications')
      .insert({
        role: entry.role,
        target_user_id: cleanUuid(entry.targetUserId),
        property_id: cleanUuid(entry.propertyId),
        title: entry.title,
        message: entry.message,
        type: entry.type,
        href: entry.href ?? null,
        read_by: [],
      })
      .select('*')
      .single()
    throwIfError(error)
    return mapNotification(created as Row)
  }

  async markRead(notificationId: string, _userId: string): Promise<void> {
    const { error } = await sb().rpc('mark_notification_read', { p_notification_id: notificationId })
    throwIfError(error)
  }

  async markAllRead(role: User['role'], _userId: string): Promise<void> {
    const { error } = await sb().rpc('mark_all_notifications_read', { p_role: role })
    throwIfError(error)
  }
}

export class SupabaseAdminMessageRepository implements AdminMessageRepository {
  async listAll(): Promise<AdminMessage[]> {
    const { data, error } = await sb().from('admin_messages').select('*').order('created_at', { ascending: false })
    throwIfError(error)
    return (data ?? []).map((r) => mapAdminMessage(r as Row))
  }

  async listForUser(userId: string): Promise<AdminMessage[]> {
    const { data, error } = await sb().from('admin_messages').select('*').order('created_at', { ascending: false })
    throwIfError(error)
    return (data ?? [])
      .map((r) => mapAdminMessage(r as Row))
      .filter((m) => m.scope === 'geral' || m.recipientUserIds.includes(userId))
  }

  async create(entry: Omit<AdminMessage, 'id' | 'createdAt' | 'readBy'>): Promise<AdminMessage> {
    const { data: created, error } = await sb()
      .from('admin_messages')
      .insert({
        title: entry.title,
        body: entry.body,
        category: entry.category,
        scope: entry.scope,
        recipient_user_ids: entry.recipientUserIds,
        sender_id: cleanUuid(entry.senderId),
        sender_name: entry.senderName,
        read_by: [],
      })
      .select('*')
      .single()
    throwIfError(error)
    return mapAdminMessage(created as Row)
  }

  async markRead(messageId: string, _userId: string): Promise<void> {
    const { error } = await sb().rpc('mark_admin_message_read', { p_message_id: messageId })
    throwIfError(error)
  }

  async markAllRead(_userId: string): Promise<void> {
    const { error } = await sb().rpc('mark_all_admin_messages_read')
    throwIfError(error)
  }

  async remove(id: string): Promise<void> {
    const { error } = await sb().from('admin_messages').delete().eq('id', id)
    throwIfError(error)
  }
}

export class SupabaseBannerRepository implements BannerRepository {
  async listAll(): Promise<PromotionalBanner[]> {
    const { data, error } = await sb()
      .from('promotional_banners')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
    throwIfError(error)
    return (data ?? []).map((r) => mapBanner(r as Row))
  }

  async getById(id: string): Promise<PromotionalBanner | null> {
    const { data, error } = await sb().from('promotional_banners').select('*').eq('id', id).maybeSingle()
    throwIfError(error)
    return data ? mapBanner(data as Row) : null
  }

  async create(entry: Omit<PromotionalBanner, 'id' | 'createdAt'>): Promise<PromotionalBanner> {
    const { data: created, error } = await sb().from('promotional_banners').insert(bannerToRow(entry)).select('*').single()
    throwIfError(error)
    return mapBanner(created as Row)
  }

  async update(id: string, data: Partial<PromotionalBanner>): Promise<PromotionalBanner> {
    const { data: updated, error } = await sb().from('promotional_banners').update(bannerToRow(data)).eq('id', id).select('*').single()
    throwIfError(error)
    return mapBanner(updated as Row)
  }

  async remove(id: string): Promise<void> {
    const { error } = await sb().from('promotional_banners').delete().eq('id', id)
    throwIfError(error)
  }
}
