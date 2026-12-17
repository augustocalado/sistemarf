/**
 * Implementações Supabase — preparadas para a etapa 2.
 *
 * Nenhuma conexão é aberta nesta versão. Os métodos abaixo documentam o
 * contrato que será implementado com o client `@supabase/supabase-js`,
 * respeitando as políticas de RLS descritas em `docs/SUPABASE.md`.
 *
 * Exemplo de implementação futura:
 *
 *   async list(query: PropertyQuery = {}) {
 *     const { data, range, count } = await supabase
 *       .from('properties')
 *       .select('*, property_images(*), developments(name)', { count: 'exact' })
 *       .eq('company_id', query.companyId ?? ...)
 *       .range(range.from, range.to)
 *     return toPage(data, count, query)
 *   }
 */
import type {
  AdminMessage,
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
  AppNotification,
} from '@/types'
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

export class SupabaseNotConfiguredError extends Error {
  constructor(method: string) {
    super(
      `[Supabase] "${method}" ainda não está disponível no modo demonstração. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY e ative VITE_DATA_PROVIDER=supabase na etapa 2.`,
    )
    this.name = 'SupabaseNotConfiguredError'
  }
}

function notConfigured(method: string): never {
  throw new SupabaseNotConfiguredError(method)
}

export class SupabaseUserRepository implements UserRepository {
  async list(_query?: UserQuery): Promise<PaginatedResult<User>> { return notConfigured('UserRepository.list') }
  async getById(_id: string): Promise<User | null> { return notConfigured('UserRepository.getById') }
  async findByEmail(_email: string): Promise<User | null> { return notConfigured('UserRepository.findByEmail') }
  async create(_data: Omit<User, 'id' | 'createdAt'>): Promise<User> { return notConfigured('UserRepository.create') }
  async update(_id: string, _data: Partial<User>): Promise<User> { return notConfigured('UserRepository.update') }
  async remove(_id: string): Promise<void> { return notConfigured('UserRepository.remove') }
  async countByRole(_role: User['role']): Promise<number> { return notConfigured('UserRepository.countByRole') }
}

export class SupabaseCompanyRepository implements CompanyRepository {
  async list(_query?: CompanyQuery): Promise<PaginatedResult<Company>> { return notConfigured('CompanyRepository.list') }
  async listAll(): Promise<Company[]> { return notConfigured('CompanyRepository.listAll') }
  async getById(_id: string): Promise<Company | null> { return notConfigured('CompanyRepository.getById') }
  async create(_data: Omit<Company, 'id' | 'createdAt'>): Promise<Company> { return notConfigured('CompanyRepository.create') }
  async update(_id: string, _data: Partial<Company>): Promise<Company> { return notConfigured('CompanyRepository.update') }
  async remove(_id: string): Promise<void> { return notConfigured('CompanyRepository.remove') }
  async listMembers(_companyId: string): Promise<CompanyMember[]> { return notConfigured('CompanyRepository.listMembers') }
  async listAllMembers(): Promise<CompanyMember[]> { return notConfigured('CompanyRepository.listAllMembers') }
  async addMember(_member: Omit<CompanyMember, 'id' | 'joinedAt'>): Promise<CompanyMember> { return notConfigured('CompanyRepository.addMember') }
  async removeMember(_memberId: string): Promise<void> { return notConfigured('CompanyRepository.removeMember') }
}

export class SupabasePropertyRepository implements PropertyRepository {
  async list(_query?: PropertyQuery): Promise<PaginatedResult<Property>> { return notConfigured('PropertyRepository.list') }
  async listAll(): Promise<Property[]> { return notConfigured('PropertyRepository.listAll') }
  async getById(_id: string): Promise<Property | null> { return notConfigured('PropertyRepository.getById') }
  async create(_data: Omit<Property, 'id' | 'createdAt' | 'updatedAt'>): Promise<Property> { return notConfigured('PropertyRepository.create') }
  async update(_id: string, _data: Partial<Property>): Promise<Property> { return notConfigured('PropertyRepository.update') }
  async remove(_id: string): Promise<void> { return notConfigured('PropertyRepository.remove') }
  async getPriceHistory(_propertyId: string): Promise<PriceHistory[]> { return notConfigured('PropertyRepository.getPriceHistory') }
  async addPriceHistory(_entry: Omit<PriceHistory, 'id'>): Promise<PriceHistory> { return notConfigured('PropertyRepository.addPriceHistory') }
}

export class SupabaseDevelopmentRepository implements DevelopmentRepository {
  async list(_query?: DevelopmentQuery): Promise<PaginatedResult<Development>> { return notConfigured('DevelopmentRepository.list') }
  async listAll(): Promise<Development[]> { return notConfigured('DevelopmentRepository.listAll') }
  async getById(_id: string): Promise<Development | null> { return notConfigured('DevelopmentRepository.getById') }
  async create(_data: Omit<Development, 'id' | 'createdAt'>): Promise<Development> { return notConfigured('DevelopmentRepository.create') }
  async update(_id: string, _data: Partial<Development>): Promise<Development> { return notConfigured('DevelopmentRepository.update') }
  async remove(_id: string): Promise<void> { return notConfigured('DevelopmentRepository.remove') }
}

export class SupabaseBuilderRepository implements BuilderRepository {
  async list(_query?: BuilderQuery): Promise<PaginatedResult<Builder>> { return notConfigured('BuilderRepository.list') }
  async listAll(): Promise<Builder[]> { return notConfigured('BuilderRepository.listAll') }
  async getById(_id: string): Promise<Builder | null> { return notConfigured('BuilderRepository.getById') }
  async create(_data: Omit<Builder, 'id' | 'createdAt'>): Promise<Builder> { return notConfigured('BuilderRepository.create') }
  async update(_id: string, _data: Partial<Builder>): Promise<Builder> { return notConfigured('BuilderRepository.update') }
  async remove(_id: string): Promise<void> { return notConfigured('BuilderRepository.remove') }
}

export class SupabaseDeveloperRepository implements DeveloperRepository {
  async listAll(): Promise<Developer[]> { return notConfigured('DeveloperRepository.listAll') }
  async create(_data: Omit<Developer, 'id' | 'createdAt'>): Promise<Developer> { return notConfigured('DeveloperRepository.create') }
  async update(_id: string, _data: Partial<Developer>): Promise<Developer> { return notConfigured('DeveloperRepository.update') }
  async remove(_id: string): Promise<void> { return notConfigured('DeveloperRepository.remove') }
}

export class SupabasePlanRepository implements PlanRepository {
  async list(_query?: PlanQuery): Promise<Plan[]> { return notConfigured('PlanRepository.list') }
  async getById(_id: string): Promise<Plan | null> { return notConfigured('PlanRepository.getById') }
  async create(_data: Omit<Plan, 'id'>): Promise<Plan> { return notConfigured('PlanRepository.create') }
  async update(_id: string, _data: Partial<Plan>): Promise<Plan> { return notConfigured('PlanRepository.update') }
  async remove(_id: string): Promise<void> { return notConfigured('PlanRepository.remove') }
}

export class SupabaseSubscriptionRepository implements SubscriptionRepository {
  async list(_query?: SubscriptionQuery): Promise<PaginatedResult<Subscription>> { return notConfigured('SubscriptionRepository.list') }
  async listAll(): Promise<Subscription[]> { return notConfigured('SubscriptionRepository.listAll') }
  async getById(_id: string): Promise<Subscription | null> { return notConfigured('SubscriptionRepository.getById') }
  async getByHolder(_holderType: 'user' | 'company', _holderId: string): Promise<Subscription | null> { return notConfigured('SubscriptionRepository.getByHolder') }
  async create(_data: Omit<Subscription, 'id' | 'createdAt'>): Promise<Subscription> { return notConfigured('SubscriptionRepository.create') }
  async update(_id: string, _data: Partial<Subscription>): Promise<Subscription> { return notConfigured('SubscriptionRepository.update') }
  async changePlan(_id: string, _planId: string, _cycle: Subscription['cycle'], _amount: number): Promise<Subscription> { return notConfigured('SubscriptionRepository.changePlan') }
  async remove(_id: string): Promise<void> { return notConfigured('SubscriptionRepository.remove') }
}

export class SupabasePaymentRepository implements PaymentRepository {
  async list(_query?: PaymentQuery): Promise<PaginatedResult<Payment>> { return notConfigured('PaymentRepository.list') }
  async listAll(): Promise<Payment[]> { return notConfigured('PaymentRepository.listAll') }
  async create(_data: Omit<Payment, 'id'>): Promise<Payment> { return notConfigured('PaymentRepository.create') }
  async update(_id: string, _data: Partial<Payment>): Promise<Payment> { return notConfigured('PaymentRepository.update') }
}

export class SupabaseImportRepository implements ImportRepository {
  async list(_query?: ImportQuery): Promise<PaginatedResult<PropertyImport>> { return notConfigured('ImportRepository.list') }
  async create(_data: Omit<PropertyImport, 'id' | 'createdAt'>): Promise<PropertyImport> { return notConfigured('ImportRepository.create') }
}

export class SupabasePdfTableRepository implements PdfTableRepository {
  async list(_query?: PdfTableQuery): Promise<PaginatedResult<PdfTableLink>> { return notConfigured('PdfTableRepository.list') }
  async getById(_id: string): Promise<PdfTableLink | null> { return notConfigured('PdfTableRepository.getById') }
  async create(_data: Omit<PdfTableLink, 'id' | 'createdAt'>): Promise<PdfTableLink> { return notConfigured('PdfTableRepository.create') }
  async update(_id: string, _data: Partial<PdfTableLink>): Promise<PdfTableLink> { return notConfigured('PdfTableRepository.update') }
  async remove(_id: string): Promise<void> { return notConfigured('PdfTableRepository.remove') }
}

export class SupabaseFavoriteRepository implements FavoriteRepository {
  async listByUser(_userId: string): Promise<Favorite[]> { return notConfigured('FavoriteRepository.listByUser') }
  async isFavorite(_userId: string, _propertyId: string): Promise<boolean> { return notConfigured('FavoriteRepository.isFavorite') }
  async add(_userId: string, _propertyId: string): Promise<Favorite> { return notConfigured('FavoriteRepository.add') }
  async remove(_userId: string, _propertyId: string): Promise<void> { return notConfigured('FavoriteRepository.remove') }
  async removeById(_id: string): Promise<void> { return notConfigured('FavoriteRepository.removeById') }
}

export class SupabaseSearchHistoryRepository implements SearchHistoryRepository {
  async listByUser(_userId: string, _limit?: number): Promise<SearchHistory[]> { return notConfigured('SearchHistoryRepository.listByUser') }
  async add(_entry: Omit<SearchHistory, 'id' | 'createdAt'>): Promise<SearchHistory> { return notConfigured('SearchHistoryRepository.add') }
  async remove(_id: string): Promise<void> { return notConfigured('SearchHistoryRepository.remove') }
  async clear(_userId: string): Promise<void> { return notConfigured('SearchHistoryRepository.clear') }
}

export class SupabaseAuditLogRepository implements AuditLogRepository {
  async list(_query?: AuditQuery): Promise<PaginatedResult<AuditLog>> { return notConfigured('AuditLogRepository.list') }
  async listAll(): Promise<AuditLog[]> { return notConfigured('AuditLogRepository.listAll') }
  async create(_entry: Omit<AuditLog, 'id' | 'createdAt'>): Promise<AuditLog> { return notConfigured('AuditLogRepository.create') }
}

export class SupabaseNotificationRepository implements NotificationRepository {
  async listFor(_role: User['role'], _userId: string): Promise<AppNotification[]> { return notConfigured('NotificationRepository.listFor') }
  async create(_entry: Omit<AppNotification, 'id' | 'createdAt' | 'readBy'>): Promise<AppNotification> { return notConfigured('NotificationRepository.create') }
  async markRead(_notificationId: string, _userId: string): Promise<void> { return notConfigured('NotificationRepository.markRead') }
  async markAllRead(_role: User['role'], _userId: string): Promise<void> { return notConfigured('NotificationRepository.markAllRead') }
}

export class SupabaseAdminMessageRepository implements AdminMessageRepository {
  async listAll(): Promise<AdminMessage[]> { return notConfigured('AdminMessageRepository.listAll') }
  async listForUser(_userId: string): Promise<AdminMessage[]> { return notConfigured('AdminMessageRepository.listForUser') }
  async create(_entry: Omit<AdminMessage, 'id' | 'createdAt' | 'readBy'>): Promise<AdminMessage> { return notConfigured('AdminMessageRepository.create') }
  async markRead(_messageId: string, _userId: string): Promise<void> { return notConfigured('AdminMessageRepository.markRead') }
  async markAllRead(_userId: string): Promise<void> { return notConfigured('AdminMessageRepository.markAllRead') }
  async remove(_id: string): Promise<void> { return notConfigured('AdminMessageRepository.remove') }
}

export class SupabaseBannerRepository implements BannerRepository {
  async listAll(): Promise<PromotionalBanner[]> { return notConfigured('BannerRepository.listAll') }
  async getById(_id: string): Promise<PromotionalBanner | null> { return notConfigured('BannerRepository.getById') }
  async create(_entry: Omit<PromotionalBanner, 'id' | 'createdAt'>): Promise<PromotionalBanner> { return notConfigured('BannerRepository.create') }
  async update(_id: string, _data: Partial<PromotionalBanner>): Promise<PromotionalBanner> { return notConfigured('BannerRepository.update') }
  async remove(_id: string): Promise<void> { return notConfigured('BannerRepository.remove') }
}
