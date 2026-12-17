import type { Role, Session } from '@/types'

/**
 * Permissões centralizadas.
 * Toda a autorização da aplicação (rotas, menus e ações) passa por aqui.
 * Na etapa Supabase, estas mesmas regras devem ser espelhadas nas políticas RLS.
 */
export type Permission =
  // Master
  | 'master.dashboard'
  | 'master.users'
  | 'master.companies'
  | 'master.plans'
  | 'master.subscriptions'
  | 'master.payments'
  | 'master.properties'
  | 'master.developments'
  | 'master.builders'
  | 'master.imports'
  | 'master.reports'
  | 'master.settings'
  | 'master.audit'
  // Corretor
  | 'broker.dashboard'
  | 'broker.search'
  | 'broker.favorites'
  | 'broker.history'
  | 'broker.profile'
  | 'broker.subscription'
  // Imobiliária
  | 'company.dashboard'
  | 'company.team'
  | 'company.properties'
  | 'company.imports'
  | 'company.reports'
  | 'company.profile'
  | 'company.subscription'
  // Compartilhadas
  | 'property.view'
  | 'property.create'
  | 'property.update'
  | 'property.delete'
  | 'development.manage'
  | 'builder.manage'

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  master: [
    'master.dashboard',
    'master.users',
    'master.companies',
    'master.plans',
    'master.subscriptions',
    'master.payments',
    'master.properties',
    'master.developments',
    'master.builders',
    'master.imports',
    'master.reports',
    'master.settings',
    'master.audit',
    'property.view',
    'property.create',
    'property.update',
    'property.delete',
    'development.manage',
    'builder.manage',
  ],
  broker: [
    'broker.dashboard',
    'broker.search',
    'broker.favorites',
    'broker.history',
    'broker.profile',
    'broker.subscription',
    'property.view',
  ],
  company: [
    'company.dashboard',
    'company.team',
    'company.properties',
    'company.imports',
    'company.reports',
    'company.profile',
    'company.subscription',
    'property.view',
    'property.create',
    'property.update',
    'property.delete',
    'development.manage',
    'builder.manage',
  ],
}

export function getPermissions(role: Role): Permission[] {
  return ROLE_PERMISSIONS[role]
}

export function can(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false
  return ROLE_PERMISSIONS[role].includes(permission)
}

/**
 * Verifica se o usuário pode editar/excluir um imóvel específico.
 * - Master: qualquer imóvel
 * - Imobiliária: somente imóveis da própria empresa
 * - Corretor: nunca (somente leitura)
 */
export function canManageProperty(session: Session | null, propertyCompanyId: string): boolean {
  if (!session) return false
  if (session.role === 'master') return true
  if (session.role === 'company') {
    return Boolean(session.companyId) && propertyCompanyId === session.companyId
  }
  return false
}

export function canManageCompany(session: Session | null, companyId: string): boolean {
  if (!session) return false
  if (session.role === 'master') return true
  return session.role === 'company' && Boolean(session.companyId) && session.companyId === companyId
}
