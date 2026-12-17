import { env } from '@/config/env'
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
import {
  seedAdminMessages,
  seedAuditLogs,
  seedBanners,
  seedBuilders,
  seedCompanies,
  seedCompanyMembers,
  seedDevelopers,
  seedDevelopments,
  seedFavorites,
  seedImports,
  seedNotifications,
  seedPayments,
  seedPdfTables,
  seedPlans,
  seedPriceHistory,
  seedProperties,
  seedSearchHistory,
  seedSubscriptions,
  seedUsers,
} from './seed'

/**
 * "Banco de dados" local do modo demonstração.
 * Persistido em localStorage e substituído, na etapa 2, pelos repositórios Supabase.
 */
export interface Database {
  users: User[]
  companies: Company[]
  companyMembers: CompanyMember[]
  builders: Builder[]
  developers: Developer[]
  developments: Development[]
  properties: Property[]
  plans: Plan[]
  subscriptions: Subscription[]
  payments: Payment[]
  favorites: Favorite[]
  searchHistory: SearchHistory[]
  imports: PropertyImport[]
  pdfTables: PdfTableLink[]
  auditLogs: AuditLog[]
  priceHistory: PriceHistory[]
  notifications: AppNotification[]
  adminMessages: AdminMessage[]
  banners: PromotionalBanner[]
}

const STORAGE_KEY = `${env.storagePrefix}:db:v1`
const BANNERS_STORAGE_KEY = 'portallitoraneo:banners:v1'
const SCHEMA_VERSION = 8

function createSeedDatabase(): Database {
  return {
    users: structuredClone(seedUsers),
    companies: structuredClone(seedCompanies),
    companyMembers: structuredClone(seedCompanyMembers),
    builders: structuredClone(seedBuilders),
    developers: structuredClone(seedDevelopers),
    developments: structuredClone(seedDevelopments),
    properties: structuredClone(seedProperties),
    plans: structuredClone(seedPlans),
    subscriptions: structuredClone(seedSubscriptions),
    payments: structuredClone(seedPayments),
    favorites: structuredClone(seedFavorites),
    searchHistory: structuredClone(seedSearchHistory),
    imports: structuredClone(seedImports),
    pdfTables: structuredClone(seedPdfTables),
    auditLogs: structuredClone(seedAuditLogs),
    priceHistory: structuredClone(seedPriceHistory),
    notifications: structuredClone(seedNotifications),
    adminMessages: structuredClone(seedAdminMessages),
    banners: structuredClone(seedBanners),
  }
}

interface StoredShape {
  version: number
  db: Database
}

let cache: Database | null = null
const listeners = new Set<() => void>()

function hasStorage(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.localStorage)
  } catch {
    return false
  }
}

function loadDedicatedBanners(): PromotionalBanner[] | null {
  if (!hasStorage()) return null
  try {
    const raw = window.localStorage.getItem(BANNERS_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PromotionalBanner[]) : null
  } catch {
    return null
  }
}

function loadFromStorage(): Database | null {
  if (!hasStorage()) return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredShape
    if (parsed.version !== SCHEMA_VERSION || !parsed.db) return null
    return parsed.db
  } catch {
    return null
  }
}

function loadInitialDatabase(): Database {
  const db = loadFromStorage() ?? createSeedDatabase()
  const dedicatedBanners = loadDedicatedBanners()
  if (dedicatedBanners) {
    db.banners = dedicatedBanners
  }
  return db
}

export function saveDedicatedBannersOrThrow(banners: PromotionalBanner[]): void {
  if (!hasStorage()) return
  try {
    window.localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(banners))
  } catch {
    throw new Error(
      'Não foi possível salvar a imagem do banner no navegador (limite de armazenamento atingido). Tente usar uma imagem mais leve.',
    )
  }
}

function persist(db: Database): void {
  if (!hasStorage()) return
  try {
    window.localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(db.banners ?? []))
  } catch {
    // Mantém tentativa de persistir o restante do banco mesmo se a cota estiver apertada.
  }
  try {
    const payload: StoredShape = { version: SCHEMA_VERSION, db }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Armazenamento indisponível (modo privado, cota etc.) — mantém apenas em memória.
  }
}

function emit(): void {
  listeners.forEach((listener) => listener())
}

export function getDb(): Database {
  if (!cache) {
    cache = loadInitialDatabase()
  }
  return cache
}

/** Executa uma alteração e persiste. Dispara atualização para os hooks inscritos. */
export function mutateDb<T>(mutator: (db: Database) => T): T {
  const db = getDb()
  const result = mutator(db)
  persist(db)
  emit()
  return result
}

export function resetDb(): Database {
  cache = createSeedDatabase()
  persist(cache)
  emit()
  return cache
}

export function subscribeDb(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Simula latência de rede para que estados de carregamento sejam visíveis. */
export function delay(ms = 180): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

if (hasStorage()) {
  // Mantém abas sincronizadas (inclusive banners dedicados)
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === BANNERS_STORAGE_KEY) {
      cache = loadInitialDatabase()
      emit()
    }
  })
}
