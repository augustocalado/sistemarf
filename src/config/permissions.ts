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
  | 'master.banners'
  | 'master.imports'
  | 'master.reports'
  | 'master.emails'
  | 'master.settings'
  | 'master.audit'
  // Corretor
  | 'broker.dashboard'
  | 'broker.search'
  | 'broker.properties'
  | 'broker.imports'
  | 'broker.favorites'
  | 'broker.history'
  | 'broker.messages'
  | 'broker.profile'
  | 'broker.subscription'
  | 'broker.banners'
  // Imobiliária
  | 'company.dashboard'
  | 'company.team'
  | 'company.properties'
  | 'company.imports'
  | 'company.reports'
  | 'company.messages'
  | 'company.profile'
  | 'company.subscription'
  | 'company.banners'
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
    'master.banners',
    'master.imports',
    'master.reports',
    'master.emails',
    'master.settings',
    'master.audit',
    'property.view',
    'property.create',
    'property.update',
    'property.delete',
    'development.manage',
    'builder.manage',
  ],
  admin: [
    'master.properties',
    'master.developments',
    'master.builders',
    'master.banners',
    'master.imports',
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
    'broker.properties',
    'broker.imports',
    'broker.favorites',
    'broker.history',
    'broker.messages',
    'broker.profile',
    'broker.subscription',
    'broker.banners',
    'property.view',
    'property.create',
    'property.update',
    'property.delete',
  ],
  company: [
    'company.dashboard',
    'company.team',
    'company.properties',
    'company.imports',
    'company.reports',
    'company.messages',
    'company.profile',
    'company.subscription',
    'company.banners',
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
 * Verifica se o usuário pode editar, alterar status ou excluir um imóvel específico.
 * Regra estrita: o Administrador Master pode tudo; demais usuários somente o que cadastraram.
 */
export function canManageProperty(
  session: Session | null,
  property: { createdByUserId: string },
): boolean {
  if (!session) return false
  if (session.role === 'master') return true
  return property.createdByUserId === session.userId
}

/**
 * Endereço completo, nome do proprietário e contato do proprietário são privados:
 * visíveis para quem cadastrou o imóvel e para o Administrador Master.
 */
export function canViewPropertyPrivateInfo(
  session: Session | null,
  property: { createdByUserId: string },
): boolean {
  if (!session) return false
  if (session.role === 'master') return true
  return property.createdByUserId === session.userId
}

export function canManageCompany(session: Session | null, companyId: string): boolean {
  if (!session) return false
  if (session.role === 'master') return true
  return session.role === 'company' && Boolean(session.companyId) && session.companyId === companyId
}
