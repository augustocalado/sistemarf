import type {
  AuditLog,
  BillingCycle,
  Builder,
  Company,
  CompanyMember,
  Development,
  DevelopmentStatus,
  EntityStatus,
  Favorite,
  ImportStatus,
  PaginatedResult,
  Payment,
  PaymentMethod,
  PaymentStatus,
  PdfTableLink,
  Plan,
  PriceHistory,
  Property,
  PropertyImport,
  PropertyStatus,
  Role,
  SearchFilters,
  SearchHistory,
  Subscription,
  SubscriptionStatus,
  User,
  Developer,
} from '@/types'

export type { PaginatedResult as Page }

export interface PageParams {
  page?: number
  pageSize?: number
  search?: string
  sortBy?: string
  sortDir?: 'asc' | 'desc'
}

export interface UserQuery extends PageParams {
  role?: Role
  status?: EntityStatus
  companyId?: string | null
  onlyDeleted?: boolean
}

export interface PropertyQuery extends PageParams, SearchFilters {
  companyId?: string
  /** Filtra pelos imóveis cadastrados por um usuário específico */
  createdByUserId?: string
  /** Usuário que está consultando — necessário para autorizar busca por dados privados */
  viewerId?: string
  /** Quando true (apenas gestão do próprio usuário ou master), inclui imóveis ocultos por assinatura vencida */
  includeUnpaid?: boolean
  /** Alertas de qualidade no painel admin */
  alertFilter?: 'no_photo' | 'stale_15' | 'attention'
}

export interface CompanyQuery extends PageParams {
  status?: EntityStatus
}

export interface DevelopmentQuery extends PageParams {
  status?: DevelopmentStatus | ''
  builderId?: string
  city?: string
}

export interface SubscriptionQuery extends PageParams {
  status?: SubscriptionStatus | ''
  planId?: string
  holderType?: 'user' | 'company'
}

export interface PaymentQuery extends PageParams {
  status?: PaymentStatus | ''
  method?: PaymentMethod | ''
  subscriptionId?: string
}

export interface ImportQuery extends PageParams {
  companyId?: string
  userId?: string
  status?: ImportStatus | ''
}

export interface PdfTableQuery extends PageParams {
  companyId?: string
  createdByUserId?: string
}

export interface AuditQuery extends PageParams {
  entity?: string
}

export interface PlanQuery extends PageParams {
  status?: 'active' | 'inactive' | ''
}

export interface BuilderQuery extends PageParams {
  status?: EntityStatus | ''
}

/* ------------------------------------------------------------------ */
/* Contratos de repositório                                            */
/* Implementados por MockRepository (demo) e SupabaseRepository (etapa 2) */
/* ------------------------------------------------------------------ */

export interface UserRepository {
  list(query?: UserQuery): Promise<PaginatedResult<User>>
  getById(id: string): Promise<User | null>
  findByEmail(email: string): Promise<User | null>
  create(data: Omit<User, 'id' | 'createdAt'>): Promise<User>
  update(id: string, data: Partial<User>): Promise<User>
  remove(id: string): Promise<void>
  countByRole(role: Role): Promise<number>
}

export interface CompanyRepository {
  list(query?: CompanyQuery): Promise<PaginatedResult<Company>>
  listAll(): Promise<Company[]>
  getById(id: string): Promise<Company | null>
  create(data: Omit<Company, 'id' | 'createdAt'>): Promise<Company>
  update(id: string, data: Partial<Company>): Promise<Company>
  remove(id: string): Promise<void>
  listMembers(companyId: string): Promise<CompanyMember[]>
  listAllMembers(): Promise<CompanyMember[]>
  addMember(member: Omit<CompanyMember, 'id' | 'joinedAt'>): Promise<CompanyMember>
  removeMember(memberId: string): Promise<void>
}

export interface PropertyRepository {
  list(query?: PropertyQuery): Promise<PaginatedResult<Property>>
  listAll(): Promise<Property[]>
  getById(id: string): Promise<Property | null>
  create(data: Omit<Property, 'id' | 'createdAt' | 'updatedAt'>): Promise<Property>
  update(id: string, data: Partial<Property>): Promise<Property>
  remove(id: string): Promise<void>
  getPriceHistory(propertyId: string): Promise<PriceHistory[]>
  addPriceHistory(entry: Omit<PriceHistory, 'id'>): Promise<PriceHistory>
}

export interface DevelopmentRepository {
  list(query?: DevelopmentQuery): Promise<PaginatedResult<Development>>
  listAll(): Promise<Development[]>
  getById(id: string): Promise<Development | null>
  create(data: Omit<Development, 'id' | 'createdAt'>): Promise<Development>
  update(id: string, data: Partial<Development>): Promise<Development>
  remove(id: string): Promise<void>
}

export interface BuilderRepository {
  list(query?: BuilderQuery): Promise<PaginatedResult<Builder>>
  listAll(): Promise<Builder[]>
  getById(id: string): Promise<Builder | null>
  create(data: Omit<Builder, 'id' | 'createdAt'>): Promise<Builder>
  update(id: string, data: Partial<Builder>): Promise<Builder>
  remove(id: string): Promise<void>
}

export interface DeveloperRepository {
  listAll(): Promise<Developer[]>
  create(data: Omit<Developer, 'id' | 'createdAt'>): Promise<Developer>
  update(id: string, data: Partial<Developer>): Promise<Developer>
  remove(id: string): Promise<void>
}

export interface PlanRepository {
  list(query?: PlanQuery): Promise<Plan[]>
  getById(id: string): Promise<Plan | null>
  create(data: Omit<Plan, 'id'>): Promise<Plan>
  update(id: string, data: Partial<Plan>): Promise<Plan>
  remove(id: string): Promise<void>
}

export interface SubscriptionRepository {
  list(query?: SubscriptionQuery): Promise<PaginatedResult<Subscription>>
  listAll(): Promise<Subscription[]>
  getById(id: string): Promise<Subscription | null>
  getByHolder(holderType: 'user' | 'company', holderId: string): Promise<Subscription | null>
  create(data: Omit<Subscription, 'id' | 'createdAt'>): Promise<Subscription>
  update(id: string, data: Partial<Subscription>): Promise<Subscription>
  changePlan(id: string, planId: string, cycle: BillingCycle, amount: number): Promise<Subscription>
  remove(id: string): Promise<void>
}

export interface PaymentRepository {
  list(query?: PaymentQuery): Promise<PaginatedResult<Payment>>
  listAll(): Promise<Payment[]>
  create(data: Omit<Payment, 'id'>): Promise<Payment>
  update(id: string, data: Partial<Payment>): Promise<Payment>
}

export interface ImportRepository {
  list(query?: ImportQuery): Promise<PaginatedResult<PropertyImport>>
  create(data: Omit<PropertyImport, 'id' | 'createdAt'>): Promise<PropertyImport>
}

export interface PdfTableRepository {
  list(query?: PdfTableQuery): Promise<PaginatedResult<PdfTableLink>>
  getById(id: string): Promise<PdfTableLink | null>
  create(data: Omit<PdfTableLink, 'id' | 'createdAt'>): Promise<PdfTableLink>
  update(id: string, data: Partial<PdfTableLink>): Promise<PdfTableLink>
  remove(id: string): Promise<void>
}

export interface FavoriteRepository {
  listByUser(userId: string): Promise<Favorite[]>
  isFavorite(userId: string, propertyId: string): Promise<boolean>
  add(userId: string, propertyId: string): Promise<Favorite>
  remove(userId: string, propertyId: string): Promise<void>
  removeById(id: string): Promise<void>
}

export interface SearchHistoryRepository {
  listByUser(userId: string, limit?: number): Promise<SearchHistory[]>
  add(entry: Omit<SearchHistory, 'id' | 'createdAt'>): Promise<SearchHistory>
  remove(id: string): Promise<void>
  clear(userId: string): Promise<void>
}

export interface AuditLogRepository {
  list(query?: AuditQuery): Promise<PaginatedResult<AuditLog>>
  listAll(): Promise<AuditLog[]>
  create(entry: Omit<AuditLog, 'id' | 'createdAt'>): Promise<AuditLog>
}

export interface NotificationRepository {
  listFor(role: Role, userId: string): Promise<import('@/types').AppNotification[]>
  create(entry: Omit<import('@/types').AppNotification, 'id' | 'createdAt' | 'readBy'>): Promise<import('@/types').AppNotification>
  markRead(notificationId: string, userId: string): Promise<void>
  markAllRead(role: Role, userId: string): Promise<void>
}

export interface AdminMessageRepository {
  listAll(): Promise<import('@/types').AdminMessage[]>
  listForUser(userId: string): Promise<import('@/types').AdminMessage[]>
  create(entry: Omit<import('@/types').AdminMessage, 'id' | 'createdAt' | 'readBy'>): Promise<import('@/types').AdminMessage>
  markRead(messageId: string, userId: string): Promise<void>
  markAllRead(userId: string): Promise<void>
  remove(id: string): Promise<void>
}

export interface BannerRepository {
  listAll(): Promise<import('@/types').PromotionalBanner[]>
  getById(id: string): Promise<import('@/types').PromotionalBanner | null>
  create(entry: Omit<import('@/types').PromotionalBanner, 'id' | 'createdAt'>): Promise<import('@/types').PromotionalBanner>
  update(id: string, data: Partial<import('@/types').PromotionalBanner>): Promise<import('@/types').PromotionalBanner>
  remove(id: string): Promise<void>
}

export type { PropertyStatus, SearchFilters }
