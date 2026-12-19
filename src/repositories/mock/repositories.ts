import { DEMO_TODAY } from '@/config/app'
import { daysSince } from '@/utils/format'
import { isPropertyHiddenBySubscription } from '@/utils/subscriptionVisibility'
import type {
  AdminMessage,
  AppNotification,
  AuditLog,
  Builder,
  Company,
  CompanyMember,
  Development,
  Developer,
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
import { uid } from '@/utils/id'
import type {
  AdminMessageRepository,
  AuditLogRepository,
  AuditQuery,
  BannerRepository,
  BuilderQuery,
  BuilderRepository,
  CompanyQuery,
  CompanyRepository,
  DevelopmentQuery,
  DevelopmentRepository,
  DeveloperRepository,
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
import { delay, getDb, mutateDb, saveDedicatedBannersOrThrow } from './db'

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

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

function notFound(entity: string, id: string): Error {
  return new Error(`${entity} não encontrado(a): ${id}`)
}

function nowIso(): string {
  const d = new Date()
  d.setMilliseconds(0)
  return d.toISOString()
}

/* ------------------------------------------------------------------ */
/* Usuários                                                            */
/* ------------------------------------------------------------------ */

export class MockUserRepository implements UserRepository {
  async list(query: UserQuery = {}): Promise<PaginatedResult<User>> {
    await delay()
    const db = getDb()
    const companyNames = new Map(db.companies.map((c) => [c.id, c.name]))
    const filtered = db.users.filter((u) => {
      if (query.role && u.role !== query.role) return false
      if (query.status && u.status !== query.status) return false
      if (query.companyId !== undefined) {
        if (query.companyId === null ? u.companyId : u.companyId !== query.companyId) return false
      }
      return matchSearch(query.search, [u.name, u.email, u.phone, u.creci, companyNames.get(u.companyId ?? '')])
    })
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async getById(id: string): Promise<User | null> {
    await delay(120)
    return getDb().users.find((u) => u.id === id) ?? null
  }

  async findByEmail(email: string): Promise<User | null> {
    await delay(80)
    const target = email.trim().toLowerCase()
    return getDb().users.find((u) => u.email.toLowerCase() === target) ?? null
  }

  async create(data: Omit<User, 'id' | 'createdAt'>): Promise<User> {
    await delay(250)
    return mutateDb((db) => {
      if (db.users.some((u) => u.email.toLowerCase() === data.email.toLowerCase())) {
        throw new Error('Já existe um usuário cadastrado com este e-mail.')
      }
      const user: User = { ...data, id: uid('usr'), createdAt: nowIso() }
      db.users.unshift(user)
      return user
    })
  }

  async update(id: string, data: Partial<User>): Promise<User> {
    await delay(250)
    return mutateDb((db) => {
      const index = db.users.findIndex((u) => u.id === id)
      if (index < 0) throw notFound('Usuário', id)
      const updated = { ...db.users[index], ...data, id }
      db.users[index] = updated
      return updated
    })
  }

  async remove(id: string): Promise<void> {
    await delay(250)
    mutateDb((db) => {
      db.users = db.users.filter((u) => u.id !== id)
      db.companyMembers = db.companyMembers.filter((m) => m.userId !== id)
      db.favorites = db.favorites.filter((f) => f.userId !== id)
      db.searchHistory = db.searchHistory.filter((s) => s.userId !== id)
      db.subscriptions = db.subscriptions.filter((s) => !(s.holderType === 'user' && s.holderId === id))
    })
  }

  async countByRole(role: User['role']): Promise<number> {
    await delay(60)
    return getDb().users.filter((u) => u.role === role).length
  }
}

/* ------------------------------------------------------------------ */
/* Imobiliárias                                                        */
/* ------------------------------------------------------------------ */

export class MockCompanyRepository implements CompanyRepository {
  async list(query: CompanyQuery = {}): Promise<PaginatedResult<Company>> {
    await delay()
    const filtered = getDb().companies.filter((c) => {
      if (query.status && c.status !== query.status) return false
      return matchSearch(query.search, [c.name, c.cnpj, c.city, c.state, c.email])
    })
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async listAll(): Promise<Company[]> {
    await delay(100)
    return [...getDb().companies]
  }

  async getById(id: string): Promise<Company | null> {
    await delay(120)
    return getDb().companies.find((c) => c.id === id) ?? null
  }

  async create(data: Omit<Company, 'id' | 'createdAt'>): Promise<Company> {
    await delay(250)
    return mutateDb((db) => {
      const company: Company = { ...data, id: uid('cmp'), createdAt: nowIso() }
      db.companies.unshift(company)
      return company
    })
  }

  async update(id: string, data: Partial<Company>): Promise<Company> {
    await delay(250)
    return mutateDb((db) => {
      const index = db.companies.findIndex((c) => c.id === id)
      if (index < 0) throw notFound('Imobiliária', id)
      const updated = { ...db.companies[index], ...data, id }
      db.companies[index] = updated
      return updated
    })
  }

  async remove(id: string): Promise<void> {
    await delay(250)
    mutateDb((db) => {
      db.companies = db.companies.filter((c) => c.id !== id)
      db.companyMembers = db.companyMembers.filter((m) => m.companyId !== id)
      db.users = db.users.map((u) => (u.companyId === id ? { ...u, companyId: null } : u))
      db.subscriptions = db.subscriptions.filter((s) => !(s.holderType === 'company' && s.holderId === id))
    })
  }

  async listMembers(companyId: string): Promise<CompanyMember[]> {
    await delay(100)
    return getDb().companyMembers.filter((m) => m.companyId === companyId)
  }

  async listAllMembers(): Promise<CompanyMember[]> {
    await delay(60)
    return [...getDb().companyMembers]
  }

  async addMember(member: Omit<CompanyMember, 'id' | 'joinedAt'>): Promise<CompanyMember> {
    await delay(200)
    return mutateDb((db) => {
      const exists = db.companyMembers.find((m) => m.companyId === member.companyId && m.userId === member.userId)
      if (exists) return exists
      const created: CompanyMember = { ...member, id: uid('mem'), joinedAt: nowIso() }
      db.companyMembers.push(created)
      const user = db.users.find((u) => u.id === member.userId)
      if (user) user.companyId = member.companyId
      return created
    })
  }

  async removeMember(memberId: string): Promise<void> {
    await delay(200)
    mutateDb((db) => {
      const member = db.companyMembers.find((m) => m.id === memberId)
      if (member) {
        const user = db.users.find((u) => u.id === member.userId)
        if (user) user.companyId = null
      }
      db.companyMembers = db.companyMembers.filter((m) => m.id !== memberId)
    })
  }
}

/* ------------------------------------------------------------------ */
/* Imóveis                                                             */
/* ------------------------------------------------------------------ */

export class MockPropertyRepository implements PropertyRepository {
  async list(query: PropertyQuery = {}): Promise<PaginatedResult<Property>> {
    await delay()
    const db = getDb()
    const builders = new Map(db.builders.map((b) => [b.id, b.name]))
    const developments = new Map(db.developments.map((d) => [d.id, d.name]))
    const filtered = db.properties.filter((p) => {
      if (!query.includeUnpaid && isPropertyHiddenBySubscription(p, db)) return false
      if (query.companyId && p.companyId !== query.companyId) return false
      if (query.createdByUserId && p.createdByUserId !== query.createdByUserId) return false
      if (query.status && p.status !== query.status) return false
      if (query.state && p.state !== query.state) return false
      if (query.city && p.city !== query.city) return false
      if (query.neighborhood && p.neighborhood !== query.neighborhood) return false
      if (query.type && p.type !== query.type) return false
      if (query.purpose && p.purpose !== query.purpose) return false
      if (query.priceMin !== undefined && p.price < query.priceMin) return false
      if (query.priceMax !== undefined && p.price > query.priceMax) return false
      if (query.bedrooms !== undefined && p.bedrooms < query.bedrooms) return false
      if (query.suites !== undefined && p.suites < query.suites) return false
      if (query.parking !== undefined && p.parking < query.parking) return false
      if (query.areaMin !== undefined && p.area < query.areaMin) return false
      if (query.areaMax !== undefined && p.area > query.areaMax) return false
      if (query.builderId && p.builderId !== query.builderId) return false
      if (query.developerId && p.developerId !== query.developerId) return false
      if (query.developmentId && p.developmentId !== query.developmentId) return false
      if (query.directFinancing && !p.paymentDirectFinancing) return false
      if (query.bankFinancing && !p.paymentBankFinancing) return false
      if (query.mcmv && !p.paymentMcmv) return false
      if (query.maxDownPayment !== undefined) {
        if (!p.paymentDirectFinancing) return false
        if (p.directFinancingDownPayment === undefined || p.directFinancingDownPayment > query.maxDownPayment) return false
      }
      if (query.excludeMultipropriedade && p.isMultipropriedade) return false
      if (query.belowAppraisal && !p.belowAppraisal) return false
      if (query.acceptsExchange && !p.acceptsExchange) return false
      if (query.alertFilter === 'no_photo' && p.images.length > 0) return false
      if (query.alertFilter === 'stale_15' && daysSince(p.updatedAt) <= 15) return false
      if (query.alertFilter === 'attention' && p.images.length > 0 && daysSince(p.updatedAt) <= 15) return false
      const search = query.term || query.search
      // Endereço, proprietário e contato do proprietário só podem ser usados na busca pelo próprio autor do cadastro.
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
    await delay(100)
    return [...getDb().properties]
  }

  async getById(id: string): Promise<Property | null> {
    await delay(140)
    return getDb().properties.find((p) => p.id === id) ?? null
  }

  async create(data: Omit<Property, 'id' | 'createdAt' | 'updatedAt'>): Promise<Property> {
    await delay(300)
    return mutateDb((db) => {
      if (db.properties.some((p) => p.code.toLowerCase() === data.code.toLowerCase())) {
        throw new Error(`Já existe um imóvel com o código ${data.code}.`)
      }
      const now = nowIso()
      const property: Property = { ...data, id: uid('prp'), createdAt: now, updatedAt: now }
      db.properties.unshift(property)
      return property
    })
  }

  async update(id: string, data: Partial<Property>): Promise<Property> {
    await delay(300)
    return mutateDb((db) => {
      const index = db.properties.findIndex((p) => p.id === id)
      if (index < 0) throw notFound('Imóvel', id)
      if (data.code && db.properties.some((p) => p.id !== id && p.code.toLowerCase() === data.code!.toLowerCase())) {
        throw new Error(`Já existe um imóvel com o código ${data.code}.`)
      }
      const updated = { ...db.properties[index], ...data, id, updatedAt: nowIso() }
      db.properties[index] = updated
      return updated
    })
  }

  async remove(id: string): Promise<void> {
    await delay(250)
    mutateDb((db) => {
      db.properties = db.properties.filter((p) => p.id !== id)
      db.favorites = db.favorites.filter((f) => f.propertyId !== id)
      db.priceHistory = db.priceHistory.filter((h) => h.propertyId !== id)
    })
  }

  async getPriceHistory(propertyId: string): Promise<PriceHistory[]> {
    await delay(100)
    return getDb()
      .priceHistory.filter((h) => h.propertyId === propertyId)
      .sort((a, b) => b.changedAt.localeCompare(a.changedAt))
  }

  async addPriceHistory(entry: Omit<PriceHistory, 'id'>): Promise<PriceHistory> {
    return mutateDb((db) => {
      const created: PriceHistory = { ...entry, id: uid('ph') }
      db.priceHistory.unshift(created)
      return created
    })
  }
}

/* ------------------------------------------------------------------ */
/* Empreendimentos                                                     */
/* ------------------------------------------------------------------ */

export class MockDevelopmentRepository implements DevelopmentRepository {
  async list(query: DevelopmentQuery = {}): Promise<PaginatedResult<Development>> {
    await delay()
    const db = getDb()
    const builders = new Map(db.builders.map((b) => [b.id, b.name]))
    const filtered = db.developments.filter((d) => {
      if (query.status && d.status !== query.status) return false
      if (query.builderId && d.builderId !== query.builderId) return false
      if (query.city && d.city !== query.city) return false
      return matchSearch(query.search, [d.name, d.city, d.neighborhood, builders.get(d.builderId)])
    })
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async listAll(): Promise<Development[]> {
    await delay(100)
    return [...getDb().developments]
  }

  async getById(id: string): Promise<Development | null> {
    await delay(120)
    return getDb().developments.find((d) => d.id === id) ?? null
  }

  async create(data: Omit<Development, 'id' | 'createdAt'>): Promise<Development> {
    await delay(280)
    return mutateDb((db) => {
      const created: Development = { ...data, id: uid('emp'), createdAt: nowIso() }
      db.developments.unshift(created)
      return created
    })
  }

  async update(id: string, data: Partial<Development>): Promise<Development> {
    await delay(280)
    return mutateDb((db) => {
      const index = db.developments.findIndex((d) => d.id === id)
      if (index < 0) throw notFound('Empreendimento', id)
      const updated = { ...db.developments[index], ...data, id }
      db.developments[index] = updated
      return updated
    })
  }

  async remove(id: string): Promise<void> {
    await delay(250)
    mutateDb((db) => {
      db.developments = db.developments.filter((d) => d.id !== id)
      db.properties = db.properties.map((p) => (p.developmentId === id ? { ...p, developmentId: null } : p))
    })
  }
}

/* ------------------------------------------------------------------ */
/* Construtoras e incorporadoras                                        */
/* ------------------------------------------------------------------ */

export class MockBuilderRepository implements BuilderRepository {
  async list(query: BuilderQuery = {}): Promise<PaginatedResult<Builder>> {
    await delay()
    const filtered = getDb().builders.filter((b) => {
      if (query.status && b.status !== query.status) return false
      return matchSearch(query.search, [b.name, b.cnpj, b.city, b.state, b.email])
    })
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'name', sortDir: 'asc' })
  }

  async listAll(): Promise<Builder[]> {
    await delay(80)
    return [...getDb().builders]
  }

  async getById(id: string): Promise<Builder | null> {
    await delay(100)
    return getDb().builders.find((b) => b.id === id) ?? null
  }

  async create(data: Omit<Builder, 'id' | 'createdAt'>): Promise<Builder> {
    await delay(250)
    return mutateDb((db) => {
      const created: Builder = { ...data, id: uid('bld'), createdAt: nowIso() }
      db.builders.unshift(created)
      return created
    })
  }

  async update(id: string, data: Partial<Builder>): Promise<Builder> {
    await delay(250)
    return mutateDb((db) => {
      const index = db.builders.findIndex((b) => b.id === id)
      if (index < 0) throw notFound('Construtora', id)
      const updated = { ...db.builders[index], ...data, id }
      db.builders[index] = updated
      return updated
    })
  }

  async remove(id: string): Promise<void> {
    await delay(200)
    mutateDb((db) => {
      db.builders = db.builders.filter((b) => b.id !== id)
    })
  }
}

export class MockDeveloperRepository implements DeveloperRepository {
  async listAll(): Promise<Developer[]> {
    await delay(80)
    return [...getDb().developers]
  }

  async create(data: Omit<Developer, 'id' | 'createdAt'>): Promise<Developer> {
    await delay(250)
    return mutateDb((db) => {
      const created: Developer = { ...data, id: uid('dev'), createdAt: nowIso() }
      db.developers.unshift(created)
      return created
    })
  }

  async update(id: string, data: Partial<Developer>): Promise<Developer> {
    await delay(250)
    return mutateDb((db) => {
      const index = db.developers.findIndex((d) => d.id === id)
      if (index < 0) throw notFound('Incorporadora', id)
      const updated = { ...db.developers[index], ...data, id }
      db.developers[index] = updated
      return updated
    })
  }

  async remove(id: string): Promise<void> {
    await delay(200)
    mutateDb((db) => {
      db.developers = db.developers.filter((d) => d.id !== id)
    })
  }
}

/* ------------------------------------------------------------------ */
/* Planos                                                              */
/* ------------------------------------------------------------------ */

export class MockPlanRepository implements PlanRepository {
  async list(query: PlanQuery = {}): Promise<Plan[]> {
    await delay(120)
    const filtered = getDb().plans.filter((p) => {
      if (query.status && p.status !== query.status) return false
      return matchSearch(query.search, [p.name, p.description])
    })
    return [...filtered].sort((a, b) => a.order - b.order)
  }

  async getById(id: string): Promise<Plan | null> {
    await delay(80)
    return getDb().plans.find((p) => p.id === id) ?? null
  }

  async create(data: Omit<Plan, 'id'>): Promise<Plan> {
    await delay(250)
    return mutateDb((db) => {
      const created: Plan = { ...data, id: uid('plan') }
      db.plans.push(created)
      return created
    })
  }

  async update(id: string, data: Partial<Plan>): Promise<Plan> {
    await delay(250)
    return mutateDb((db) => {
      const index = db.plans.findIndex((p) => p.id === id)
      if (index < 0) throw notFound('Plano', id)
      const updated = { ...db.plans[index], ...data, id }
      db.plans[index] = updated
      return updated
    })
  }

  async remove(id: string): Promise<void> {
    await delay(200)
    mutateDb((db) => {
      db.plans = db.plans.filter((p) => p.id !== id)
    })
  }
}

/* ------------------------------------------------------------------ */
/* Assinaturas                                                         */
/* ------------------------------------------------------------------ */

export class MockSubscriptionRepository implements SubscriptionRepository {
  async list(query: SubscriptionQuery = {}): Promise<PaginatedResult<Subscription>> {
    await delay()
    const filtered = getDb().subscriptions.filter((s) => {
      if (query.status && s.status !== query.status) return false
      if (query.planId && s.planId !== query.planId) return false
      if (query.holderType && s.holderType !== query.holderType) return false
      return true
    })
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async listAll(): Promise<Subscription[]> {
    await delay(80)
    return [...getDb().subscriptions]
  }

  async getById(id: string): Promise<Subscription | null> {
    await delay(80)
    return getDb().subscriptions.find((s) => s.id === id) ?? null
  }

  async getByHolder(holderType: 'user' | 'company', holderId: string): Promise<Subscription | null> {
    await delay(100)
    const list = getDb()
      .subscriptions.filter((s) => s.holderType === holderType && s.holderId === holderId)
      .sort((a, b) => (a.status === 'canceled' ? 1 : 0) - (b.status === 'canceled' ? 1 : 0) || b.createdAt.localeCompare(a.createdAt))
    return list[0] ?? null
  }

  async create(data: Omit<Subscription, 'id' | 'createdAt'>): Promise<Subscription> {
    await delay(250)
    return mutateDb((db) => {
      const created: Subscription = { ...data, id: uid('sub'), createdAt: nowIso() }
      db.subscriptions.unshift(created)
      return created
    })
  }

  async update(id: string, data: Partial<Subscription>): Promise<Subscription> {
    await delay(250)
    return mutateDb((db) => {
      const index = db.subscriptions.findIndex((s) => s.id === id)
      if (index < 0) throw notFound('Assinatura', id)
      const updated = { ...db.subscriptions[index], ...data, id }
      db.subscriptions[index] = updated
      return updated
    })
  }

  async changePlan(id: string, planId: string, cycle: Subscription['cycle'], amount: number): Promise<Subscription> {
    await delay(300)
    return mutateDb((db) => {
      const index = db.subscriptions.findIndex((s) => s.id === id)
      if (index < 0) throw notFound('Assinatura', id)
      const renews = new Date(DEMO_TODAY)
      renews.setDate(renews.getDate() + (cycle === 'yearly' ? 365 : 30))
      const updated: Subscription = { ...db.subscriptions[index], planId, cycle, amount, status: 'active', renewsAt: renews.toISOString() }
      db.subscriptions[index] = updated
      return updated
    })
  }

  async remove(id: string): Promise<void> {
    await delay(200)
    mutateDb((db) => {
      db.subscriptions = db.subscriptions.filter((s) => s.id !== id)
    })
  }
}

/* ------------------------------------------------------------------ */
/* Pagamentos                                                          */
/* ------------------------------------------------------------------ */

export class MockPaymentRepository implements PaymentRepository {
  async list(query: PaymentQuery = {}): Promise<PaginatedResult<Payment>> {
    await delay()
    const filtered = getDb().payments.filter((p) => {
      if (query.status && p.status !== query.status) return false
      if (query.method && p.method !== query.method) return false
      if (query.subscriptionId && p.subscriptionId !== query.subscriptionId) return false
      return matchSearch(query.search, [p.holderName, p.description, p.invoiceNumber])
    })
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'dueDate', sortDir: 'desc' })
  }

  async listAll(): Promise<Payment[]> {
    await delay(100)
    return [...getDb().payments]
  }

  async create(data: Omit<Payment, 'id'>): Promise<Payment> {
    await delay(220)
    return mutateDb((db) => {
      const created: Payment = { ...data, id: uid('pay') }
      db.payments.unshift(created)
      return created
    })
  }

  async update(id: string, data: Partial<Payment>): Promise<Payment> {
    await delay(220)
    return mutateDb((db) => {
      const index = db.payments.findIndex((p) => p.id === id)
      if (index < 0) throw notFound('Pagamento', id)
      const updated = { ...db.payments[index], ...data, id }
      db.payments[index] = updated
      return updated
    })
  }
}

/* ------------------------------------------------------------------ */
/* Importações                                                         */
/* ------------------------------------------------------------------ */

export class MockImportRepository implements ImportRepository {
  async list(query: ImportQuery = {}): Promise<PaginatedResult<PropertyImport>> {
    await delay()
    const filtered = getDb().imports.filter((i) => {
      if (query.companyId && i.companyId !== query.companyId) return false
      if (query.userId && i.userId !== query.userId) return false
      if (query.status && i.status !== query.status) return false
      return matchSearch(query.search, [i.fileName, i.userName])
    })
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async create(data: Omit<PropertyImport, 'id' | 'createdAt'>): Promise<PropertyImport> {
    await delay(250)
    return mutateDb((db) => {
      const created: PropertyImport = { ...data, id: uid('imp'), createdAt: nowIso() }
      db.imports.unshift(created)
      return created
    })
  }
}

export class MockPdfTableRepository implements PdfTableRepository {
  async list(query: PdfTableQuery = {}): Promise<PaginatedResult<PdfTableLink>> {
    await delay(140)
    const filtered = getDb().pdfTables.filter((item) => {
      if (query.companyId && item.companyId !== query.companyId) return false
      if (query.createdByUserId && item.createdByUserId !== query.createdByUserId) return false
      return matchSearch(query.search, [
        item.title,
        item.builderName,
        item.developmentName,
        item.city,
        item.state,
        item.createdByName,
      ])
    })
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async getById(id: string): Promise<PdfTableLink | null> {
    await delay(80)
    return getDb().pdfTables.find((item) => item.id === id) ?? null
  }

  async create(data: Omit<PdfTableLink, 'id' | 'createdAt'>): Promise<PdfTableLink> {
    await delay(200)
    return mutateDb((db) => {
      const created: PdfTableLink = { ...data, id: uid('pdf'), createdAt: nowIso() }
      db.pdfTables.unshift(created)
      return created
    })
  }

  async update(id: string, data: Partial<PdfTableLink>): Promise<PdfTableLink> {
    await delay(200)
    return mutateDb((db) => {
      const index = db.pdfTables.findIndex((item) => item.id === id)
      if (index < 0) throw notFound('Tabela PDF', id)
      const updated = { ...db.pdfTables[index], ...data, id }
      db.pdfTables[index] = updated
      return updated
    })
  }

  async remove(id: string): Promise<void> {
    await delay(150)
    mutateDb((db) => {
      db.pdfTables = db.pdfTables.filter((item) => item.id !== id)
    })
  }
}

/* ------------------------------------------------------------------ */
/* Favoritos                                                           */
/* ------------------------------------------------------------------ */

export class MockFavoriteRepository implements FavoriteRepository {
  async listByUser(userId: string): Promise<Favorite[]> {
    await delay(100)
    return getDb()
      .favorites.filter((f) => f.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  async isFavorite(userId: string, propertyId: string): Promise<boolean> {
    return getDb().favorites.some((f) => f.userId === userId && f.propertyId === propertyId)
  }

  async add(userId: string, propertyId: string): Promise<Favorite> {
    return mutateDb((db) => {
      const existing = db.favorites.find((f) => f.userId === userId && f.propertyId === propertyId)
      if (existing) return existing
      const created: Favorite = { id: uid('fav'), userId, propertyId, createdAt: nowIso() }
      db.favorites.unshift(created)
      return created
    })
  }

  async remove(userId: string, propertyId: string): Promise<void> {
    mutateDb((db) => {
      db.favorites = db.favorites.filter((f) => !(f.userId === userId && f.propertyId === propertyId))
    })
  }

  async removeById(id: string): Promise<void> {
    mutateDb((db) => {
      db.favorites = db.favorites.filter((f) => f.id !== id)
    })
  }
}

/* ------------------------------------------------------------------ */
/* Histórico de buscas                                                 */
/* ------------------------------------------------------------------ */

export class MockSearchHistoryRepository implements SearchHistoryRepository {
  async listByUser(userId: string, limit?: number): Promise<SearchHistory[]> {
    await delay(100)
    const list = getDb()
      .searchHistory.filter((s) => s.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return limit ? list.slice(0, limit) : list
  }

  async add(entry: Omit<SearchHistory, 'id' | 'createdAt'>): Promise<SearchHistory> {
    return mutateDb((db) => {
      const created: SearchHistory = { ...entry, id: uid('sh'), createdAt: nowIso() }
      db.searchHistory.unshift(created)
      return created
    })
  }

  async remove(id: string): Promise<void> {
    mutateDb((db) => {
      db.searchHistory = db.searchHistory.filter((s) => s.id !== id)
    })
  }

  async clear(userId: string): Promise<void> {
    mutateDb((db) => {
      db.searchHistory = db.searchHistory.filter((s) => s.userId !== userId)
    })
  }
}

/* ------------------------------------------------------------------ */
/* Auditoria                                                           */
/* ------------------------------------------------------------------ */

export class MockAuditLogRepository implements AuditLogRepository {
  async list(query: AuditQuery = {}): Promise<PaginatedResult<AuditLog>> {
    await delay()
    const filtered = getDb().auditLogs.filter((l) => {
      if (query.entity && l.entity !== query.entity) return false
      return matchSearch(query.search, [l.userName, l.description, l.action, l.entity])
    })
    return paginate(filtered, query.sortBy ? query : { ...query, sortBy: 'createdAt', sortDir: 'desc' })
  }

  async listAll(): Promise<AuditLog[]> {
    await delay(80)
    return [...getDb().auditLogs]
  }

  async create(entry: Omit<AuditLog, 'id' | 'createdAt'>): Promise<AuditLog> {
    return mutateDb((db) => {
      const created: AuditLog = { ...entry, id: uid('log'), createdAt: nowIso() }
      db.auditLogs.unshift(created)
      if (db.auditLogs.length > 400) db.auditLogs.length = 400
      return created
    })
  }
}

/* ------------------------------------------------------------------ */
/* Notificações                                                        */
/* ------------------------------------------------------------------ */

export class MockNotificationRepository implements NotificationRepository {
  async listFor(role: User['role'], userId: string): Promise<AppNotification[]> {
    await delay(60)
    return getDb()
      .notifications.filter((n) => (n.targetUserId ? n.targetUserId === userId : n.role === null || n.role === role))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  async create(entry: Omit<AppNotification, 'id' | 'createdAt' | 'readBy'>): Promise<AppNotification> {
    return mutateDb((db) => {
      const created: AppNotification = {
        ...entry,
        id: uid('ntf'),
        createdAt: nowIso(),
        readBy: [],
      }
      db.notifications.unshift(created)
      return created
    })
  }

  async markRead(notificationId: string, userId: string): Promise<void> {
    mutateDb((db) => {
      const n = db.notifications.find((item) => item.id === notificationId)
      if (n && !n.readBy.includes(userId)) n.readBy.push(userId)
    })
  }

  async markAllRead(role: User['role'], userId: string): Promise<void> {
    mutateDb((db) => {
      db.notifications.forEach((n) => {
        if ((n.targetUserId ? n.targetUserId === userId : n.role === null || n.role === role) && !n.readBy.includes(userId)) {
          n.readBy.push(userId)
        }
      })
    })
  }
}

/* ------------------------------------------------------------------ */
/* Caixa de mensagens da administração                                 */
/* ------------------------------------------------------------------ */

export class MockAdminMessageRepository implements AdminMessageRepository {
  async listAll(): Promise<AdminMessage[]> {
    await delay(60)
    return [...getDb().adminMessages].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  async listForUser(userId: string): Promise<AdminMessage[]> {
    await delay(60)
    return getDb()
      .adminMessages.filter((m) => m.scope === 'geral' || m.recipientUserIds.includes(userId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  async create(entry: Omit<AdminMessage, 'id' | 'createdAt' | 'readBy'>): Promise<AdminMessage> {
    await delay(120)
    return mutateDb((db) => {
      const created: AdminMessage = {
        ...entry,
        id: uid('msg'),
        createdAt: nowIso(),
        readBy: [],
      }
      db.adminMessages.unshift(created)
      return created
    })
  }

  async markRead(messageId: string, userId: string): Promise<void> {
    mutateDb((db) => {
      const msg = db.adminMessages.find((m) => m.id === messageId)
      if (msg && !msg.readBy.includes(userId)) {
        msg.readBy.push(userId)
      }
    })
  }

  async markAllRead(userId: string): Promise<void> {
    mutateDb((db) => {
      db.adminMessages.forEach((msg) => {
        if ((msg.scope === 'geral' || msg.recipientUserIds.includes(userId)) && !msg.readBy.includes(userId)) {
          msg.readBy.push(userId)
        }
      })
    })
  }

  async remove(id: string): Promise<void> {
    await delay(80)
    mutateDb((db) => {
      db.adminMessages = db.adminMessages.filter((m) => m.id !== id)
    })
  }
}

/* ------------------------------------------------------------------ */
/* Banners patrocinados da Home                                        */
/* ------------------------------------------------------------------ */

export class MockBannerRepository implements BannerRepository {
  async listAll(): Promise<PromotionalBanner[]> {
    await delay(40)
    const list = getDb().banners ?? []
    return [...list].sort((a, b) => a.order - b.order || b.createdAt.localeCompare(a.createdAt))
  }

  async getById(id: string): Promise<PromotionalBanner | null> {
    await delay(30)
    return (getDb().banners ?? []).find((b) => b.id === id) ?? null
  }

  async create(entry: Omit<PromotionalBanner, 'id' | 'createdAt'>): Promise<PromotionalBanner> {
    await delay(80)
    const previous = [...(getDb().banners ?? [])]
    return mutateDb((db) => {
      const created: PromotionalBanner = {
        ...entry,
        id: uid('bnr'),
        createdAt: nowIso(),
      }
      const next = [created, ...(db.banners ?? [])]
      try {
        saveDedicatedBannersOrThrow(next)
      } catch (err) {
        db.banners = previous
        throw err
      }
      db.banners = next
      return created
    })
  }

  async update(id: string, data: Partial<PromotionalBanner>): Promise<PromotionalBanner> {
    await delay(80)
    const previous = [...(getDb().banners ?? [])]
    return mutateDb((db) => {
      const banners = [...(db.banners ?? [])]
      const idx = banners.findIndex((b) => b.id === id)
      if (idx < 0) throw notFound('Banner', id)
      const updated = { ...banners[idx], ...data, id }
      banners[idx] = updated
      try {
        saveDedicatedBannersOrThrow(banners)
      } catch (err) {
        db.banners = previous
        throw err
      }
      db.banners = banners
      return updated
    })
  }

  async remove(id: string): Promise<void> {
    await delay(60)
    const previous = [...(getDb().banners ?? [])]
    mutateDb((db) => {
      const next = (db.banners ?? []).filter((b) => b.id !== id)
      try {
        saveDedicatedBannersOrThrow(next)
      } catch (err) {
        db.banners = previous
        throw err
      }
      db.banners = next
    })
  }
}
