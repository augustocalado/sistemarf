/**
 * Fábrica de repositórios.
 * Todo o restante da aplicação consome `repositories` — nunca o mock ou o Supabase diretamente.
 * Para migrar para o Supabase basta definir VITE_DATA_PROVIDER=supabase (etapa 2).
 */
import { env } from '@/config/env'
import type {
  AdminMessageRepository,
  AuditLogRepository,
  BannerRepository,
  BuilderRepository,
  CompanyRepository,
  DevelopmentRepository,
  DeveloperRepository,
  FavoriteRepository,
  ImportRepository,
  NotificationRepository,
  PaymentRepository,
  PdfTableRepository,
  PlanRepository,
  PropertyRepository,
  SearchHistoryRepository,
  SubscriptionRepository,
  UserRepository,
} from './interfaces'
import {
  MockAdminMessageRepository,
  MockAuditLogRepository,
  MockBannerRepository,
  MockBuilderRepository,
  MockCompanyRepository,
  MockDevelopmentRepository,
  MockDeveloperRepository,
  MockFavoriteRepository,
  MockImportRepository,
  MockNotificationRepository,
  MockPaymentRepository,
  MockPdfTableRepository,
  MockPlanRepository,
  MockPropertyRepository,
  MockSearchHistoryRepository,
  MockSubscriptionRepository,
  MockUserRepository,
} from './mock/repositories'
import {
  SupabaseAdminMessageRepository,
  SupabaseAuditLogRepository,
  SupabaseBannerRepository,
  SupabaseBuilderRepository,
  SupabaseCompanyRepository,
  SupabaseDevelopmentRepository,
  SupabaseDeveloperRepository,
  SupabaseFavoriteRepository,
  SupabaseImportRepository,
  SupabaseNotificationRepository,
  SupabasePaymentRepository,
  SupabasePdfTableRepository,
  SupabasePlanRepository,
  SupabasePropertyRepository,
  SupabaseSearchHistoryRepository,
  SupabaseSubscriptionRepository,
  SupabaseUserRepository,
} from './supabase'

export interface Repositories {
  users: UserRepository
  companies: CompanyRepository
  properties: PropertyRepository
  developments: DevelopmentRepository
  builders: BuilderRepository
  developers: DeveloperRepository
  plans: PlanRepository
  subscriptions: SubscriptionRepository
  payments: PaymentRepository
  imports: ImportRepository
  pdfTables: PdfTableRepository
  favorites: FavoriteRepository
  searchHistory: SearchHistoryRepository
  auditLogs: AuditLogRepository
  notifications: NotificationRepository
  adminMessages: AdminMessageRepository
  banners: BannerRepository
}

const useSupabase = env.dataProvider === 'supabase'

export const repositories: Repositories = useSupabase
  ? {
      users: new SupabaseUserRepository(),
      companies: new SupabaseCompanyRepository(),
      properties: new SupabasePropertyRepository(),
      developments: new SupabaseDevelopmentRepository(),
      builders: new SupabaseBuilderRepository(),
      developers: new SupabaseDeveloperRepository(),
      plans: new SupabasePlanRepository(),
      subscriptions: new SupabaseSubscriptionRepository(),
      payments: new SupabasePaymentRepository(),
      imports: new SupabaseImportRepository(),
      pdfTables: new SupabasePdfTableRepository(),
      favorites: new SupabaseFavoriteRepository(),
      searchHistory: new SupabaseSearchHistoryRepository(),
      auditLogs: new SupabaseAuditLogRepository(),
      notifications: new SupabaseNotificationRepository(),
      adminMessages: new SupabaseAdminMessageRepository(),
      banners: new SupabaseBannerRepository(),
    }
  : {
      users: new MockUserRepository(),
      companies: new MockCompanyRepository(),
      properties: new MockPropertyRepository(),
      developments: new MockDevelopmentRepository(),
      builders: new MockBuilderRepository(),
      developers: new MockDeveloperRepository(),
      plans: new MockPlanRepository(),
      subscriptions: new MockSubscriptionRepository(),
      payments: new MockPaymentRepository(),
      imports: new MockImportRepository(),
      pdfTables: new MockPdfTableRepository(),
      favorites: new MockFavoriteRepository(),
      searchHistory: new MockSearchHistoryRepository(),
      auditLogs: new MockAuditLogRepository(),
      notifications: new MockNotificationRepository(),
      adminMessages: new MockAdminMessageRepository(),
      banners: new MockBannerRepository(),
    }

export * from './interfaces'
