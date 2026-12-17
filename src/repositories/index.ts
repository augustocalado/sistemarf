/**
 * Fábrica de repositórios.
 * Todo o restante da aplicação consome `repositories` — nunca o mock ou o Supabase diretamente.
 * Para migrar para o Supabase basta definir VITE_DATA_PROVIDER=supabase (etapa 2).
 */
import { env } from '@/config/env'
import type {
  AuditLogRepository,
  BuilderRepository,
  CompanyRepository,
  DevelopmentRepository,
  DeveloperRepository,
  FavoriteRepository,
  ImportRepository,
  NotificationRepository,
  PaymentRepository,
  PlanRepository,
  PropertyRepository,
  SearchHistoryRepository,
  SubscriptionRepository,
  UserRepository,
} from './interfaces'
import {
  MockAuditLogRepository,
  MockBuilderRepository,
  MockCompanyRepository,
  MockDevelopmentRepository,
  MockDeveloperRepository,
  MockFavoriteRepository,
  MockImportRepository,
  MockNotificationRepository,
  MockPaymentRepository,
  MockPlanRepository,
  MockPropertyRepository,
  MockSearchHistoryRepository,
  MockSubscriptionRepository,
  MockUserRepository,
} from './mock/repositories'
import {
  SupabaseAuditLogRepository,
  SupabaseBuilderRepository,
  SupabaseCompanyRepository,
  SupabaseDevelopmentRepository,
  SupabaseDeveloperRepository,
  SupabaseFavoriteRepository,
  SupabaseImportRepository,
  SupabaseNotificationRepository,
  SupabasePaymentRepository,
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
  favorites: FavoriteRepository
  searchHistory: SearchHistoryRepository
  auditLogs: AuditLogRepository
  notifications: NotificationRepository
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
      favorites: new SupabaseFavoriteRepository(),
      searchHistory: new SupabaseSearchHistoryRepository(),
      auditLogs: new SupabaseAuditLogRepository(),
      notifications: new SupabaseNotificationRepository(),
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
      favorites: new MockFavoriteRepository(),
      searchHistory: new MockSearchHistoryRepository(),
      auditLogs: new MockAuditLogRepository(),
      notifications: new MockNotificationRepository(),
    }

export * from './interfaces'
