import { env } from '@/config/env'
import { canManageProperty, canViewPropertyPrivateInfo } from '@/config/permissions'
import { getSupabaseAccessToken } from '@/lib/supabase'
import { repositories } from '@/repositories'
import type { PropertyQuery } from '@/repositories'
import type {
  Company,
  Development,
  PaginatedResult,
  PriceHistory,
  Property,
  Role,
  SearchFilters,
  SearchHistory,
  Session,
  User,
} from '@/types'
import { auditService } from '@/services/audit/auditService'
import { subscriptionService } from '@/services/subscriptions/subscriptionService'
import { formatCurrency } from '@/utils/format'
import { isPropertyHiddenBySubscription } from '@/utils/subscriptionVisibility'

export interface PropertyView extends Property {
  builderName: string
  developerName: string
  companyName: string
  developmentName: string | null
  /** Indica se o visualizador pode ver endereço, nome e contato do proprietário */
  canViewPrivate: boolean
  /** Contato de quem cadastrou o imóvel (corretor ou imobiliária) */
  contactName: string
  contactRole: Role | 'unknown'
  contactPhone: string
  contactEmail: string
  contactCreci: string
  contactInstagram: string
  contactFacebook: string
  contactTiktok: string
  /** Imobiliária à qual o corretor que cadastrou está vinculado */
  contactCompanyName: string | null
  /** Indica se o imóvel está oculto no sistema porque o plano do anunciante venceu ou foi cancelado */
  subscriptionBlocked?: boolean
}

export type PropertyInput = Omit<Property, 'id' | 'createdAt' | 'updatedAt' | 'createdByUserId'>

export interface PropertyDetail {
  property: PropertyView
  development: Development | null
  similar: PropertyView[]
  priceHistory: PriceHistory[]
}

export interface FilterOptions {
  cities: string[]
  neighborhoods: string[]
  builders: { id: string; name: string }[]
  developers: { id: string; name: string }[]
  developments: { id: string; name: string; city: string }[]
  priceMax: number
  areaMax: number
}

/** Remove os campos derivados/calculados de um PropertyView, devolvendo o Property puro. */
export function toProperty(view: PropertyView): Property {
  const {
    builderName: _b,
    developerName: _d,
    companyName: _c,
    developmentName: _dn,
    canViewPrivate: _cv,
    contactName: _cn,
    contactRole: _cr,
    contactPhone: _cp,
    contactEmail: _ce,
    contactCreci: _cc,
    contactInstagram: _ci,
    contactFacebook: _cf,
    contactTiktok: _ct,
    contactCompanyName: _ccn,
    ...property
  } = view
  void _b
  void _d
  void _c
  void _dn
  void _cv
  void _cn
  void _cr
  void _cp
  void _ce
  void _cc
  void _ci
  void _cf
  void _ct
  void _ccn
  return property
}

async function lookupMaps() {
  const [builders, developers, companies, developments, usersPage, subscriptions] = await Promise.all([
    repositories.builders.listAll(),
    repositories.developers.listAll(),
    repositories.companies.listAll(),
    repositories.developments.listAll(),
    repositories.users.list({ pageSize: 5000 }),
    repositories.subscriptions.listAll(),
  ])
  return {
    builders: new Map(builders.map((b) => [b.id, b.name])),
    developers: new Map(developers.map((d) => [d.id, d.name])),
    companies: new Map<string, Company>(companies.map((c) => [c.id, c])),
    developments: new Map(developments.map((d) => [d.id, d.name])),
    users: new Map<string, User>(usersPage.data.map((u) => [u.id, u])),
    subscriptions,
    developmentsList: developments,
    buildersList: builders,
    developersList: developers,
  }
}

/**
 * Enriquece os imóveis com dados de exibição e aplica a regra de privacidade:
 * endereço completo, nome e contato do proprietário só existem no payload para o
 * usuário que cadastrou o imóvel (`viewerId`).
 */
async function enrich(properties: Property[], viewerId?: string): Promise<PropertyView[]> {
  const maps = await lookupMaps()
  const viewer = viewerId ? maps.users.get(viewerId) : undefined
  const viewerIsMaster = viewer?.role === 'master'
  return properties.map((p) => {
    const canViewPrivate = Boolean(viewerId && (viewerIsMaster || p.createdByUserId === viewerId))
    const propertyCompany = p.companyId ? maps.companies.get(p.companyId) : undefined
    const companyName = p.companyId ? (propertyCompany?.name ?? 'Imobiliária não informada') : 'Corretor autônomo'

    const creator = maps.users.get(p.createdByUserId)
    let contactName = 'Não informado'
    let contactRole: Role | 'unknown' = 'unknown'
    let contactPhone = ''
    let contactEmail = ''
    let contactCreci = ''
    let contactInstagram = ''
    let contactFacebook = ''
    let contactTiktok = ''
    let contactCompanyName: string | null = null

    if (creator) {
      contactRole = creator.role
      if (creator.role === 'company') {
        const company = (creator.companyId ? maps.companies.get(creator.companyId) : undefined) ?? propertyCompany
        contactName = company?.name ?? creator.name
        contactPhone = company?.phone || creator.phone || ''
        contactEmail = company?.email || creator.email || ''
        contactInstagram = company?.instagramUrl || creator.instagramUrl || ''
        contactFacebook = company?.facebookUrl || creator.facebookUrl || ''
        contactTiktok = company?.tiktokUrl || creator.tiktokUrl || ''
      } else {
        contactName = creator.name
        contactPhone = creator.phone || ''
        contactEmail = creator.email || ''
        contactCreci = creator.creci ?? ''
        contactInstagram = creator.instagramUrl || propertyCompany?.instagramUrl || ''
        contactFacebook = creator.facebookUrl || propertyCompany?.facebookUrl || ''
        contactTiktok = creator.tiktokUrl || propertyCompany?.tiktokUrl || ''
        if (creator.role === 'broker' && propertyCompany) contactCompanyName = propertyCompany.name
      }
    } else if (propertyCompany) {
      contactRole = 'company'
      contactName = propertyCompany.name
      contactPhone = propertyCompany.phone ?? ''
      contactEmail = propertyCompany.email ?? ''
      contactInstagram = propertyCompany.instagramUrl ?? ''
      contactFacebook = propertyCompany.facebookUrl ?? ''
      contactTiktok = propertyCompany.tiktokUrl ?? ''
    }

    const explicitWhatsapp = p.advertiserWhatsapp?.trim() || ''
    const resolvedContactPhone = explicitWhatsapp || contactPhone
    const resolvedInstagram = p.instagramUrl?.trim() || contactInstagram
    const resolvedFacebook = p.facebookUrl?.trim() || contactFacebook
    const resolvedTiktok = p.tiktokUrl?.trim() || contactTiktok

    return {
      ...p,
      address: canViewPrivate ? p.address : '',
      ownerName: canViewPrivate ? p.ownerName : '',
      ownerContact: canViewPrivate ? (p.ownerContact ?? '') : '',
      salesCommission: viewerId ? (p.salesCommission ?? '') : '',
      builderName: maps.builders.get(p.builderId) ?? 'Construtora não informada',
      developerName: p.developerId ? (maps.developers.get(p.developerId) ?? '—') : '—',
      companyName,
      developmentName: p.developmentId ? (maps.developments.get(p.developmentId) ?? null) : null,
      canViewPrivate,
      contactName,
      contactRole,
      contactPhone: resolvedContactPhone,
      contactEmail,
      contactCreci,
      contactInstagram: resolvedInstagram,
      contactFacebook: resolvedFacebook,
      contactTiktok: resolvedTiktok,
      contactCompanyName,
      subscriptionBlocked: isPropertyHiddenBySubscription(p, maps),
    }
  })
}

export const propertyService = {
  async search(query: PropertyQuery = {}): Promise<PaginatedResult<PropertyView>> {
    const page = await repositories.properties.list(query)
    return { ...page, data: await enrich(page.data, query.viewerId) }
  },

  async listByIds(ids: string[], viewerId?: string): Promise<PropertyView[]> {
    const [all, maps] = await Promise.all([repositories.properties.listAll(), lookupMaps()])
    const set = new Set(ids)
    return enrich(
      all.filter((p) => set.has(p.id) && !isPropertyHiddenBySubscription(p, maps)),
      viewerId,
    )
  },

  async getDetail(id: string, viewerId?: string): Promise<PropertyDetail | null> {
    const property = await repositories.properties.getById(id)
    if (!property) return null
    const maps = await lookupMaps()
    const hidden = isPropertyHiddenBySubscription(property, maps)
    const viewer = viewerId ? maps.users.get(viewerId) : undefined
    const canBypass = viewer?.role === 'master' || viewer?.role === 'admin' || (viewerId && property.createdByUserId === viewerId)
    if (hidden && !canBypass) return null
    const [view] = await enrich([property], viewerId)
    const development = property.developmentId ? (maps.developmentsList.find((d) => d.id === property.developmentId) ?? null) : null
    const all = await repositories.properties.listAll()
    const similarRaw = all
      .filter((p) => p.id !== id && !isPropertyHiddenBySubscription(p, maps) && (p.city === property.city || p.type === property.type) && p.status !== 'vendido')
      .sort((a, b) => {
        const scoreA = (a.city === property.city ? 2 : 0) + (a.type === property.type ? 1 : 0) + (a.developmentId === property.developmentId ? 3 : 0)
        const scoreB = (b.city === property.city ? 2 : 0) + (b.type === property.type ? 1 : 0) + (b.developmentId === property.developmentId ? 3 : 0)
        return scoreB - scoreA
      })
      .slice(0, 3)
    const priceHistory = await repositories.properties.getPriceHistory(id)
    return { property: view, development, similar: await enrich(similarRaw, viewerId), priceHistory }
  },

  async getFilterOptions(): Promise<FilterOptions> {
    const [rawAll, maps] = await Promise.all([repositories.properties.listAll(), lookupMaps()])
    const all = rawAll.filter((p) => !isPropertyHiddenBySubscription(p, maps))
    return {
      cities: [...new Set(all.map((p) => p.city))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
      neighborhoods: [...new Set(all.map((p) => p.neighborhood))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
      builders: maps.buildersList.map((b) => ({ id: b.id, name: b.name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
      developers: maps.developersList.map((d) => ({ id: d.id, name: d.name })),
      developments: maps.developmentsList.map((d) => ({ id: d.id, name: d.name, city: d.city })),
      priceMax: Math.max(1_000_000, ...all.map((p) => p.price)),
      areaMax: Math.max(100, ...all.map((p) => p.area)),
    }
  },

  /**
   * Cria ou atualiza um imóvel aplicando as regras de autorização:
   * - master: qualquer imobiliária
   * - imobiliária: somente a própria carteira
   * - corretor: cadastra e gerencia os próprios imóveis (vinculados à sua imobiliária, se houver)
   *
   * Endereço e proprietário só podem ser alterados por quem cadastrou o imóvel;
   * ao editar um imóvel de terceiros, esses dados são preservados.
   */
  async save(input: PropertyInput, actor: Session, id?: string): Promise<Property> {
    const payload: PropertyInput = { ...input }
    const quota = await subscriptionService.getUsageQuotaForSession(actor)
    const { photoLimit, planName } = quota

    if (id) {
      const current = await repositories.properties.getById(id)
      if (!current) throw new Error('Imóvel não encontrado.')
      if (!canManageProperty(actor, current)) throw new Error('Somente quem cadastrou este imóvel pode alterá-lo.')

      const maxAllowed = actor.role === 'master' || actor.role === 'admin' ? photoLimit : Math.max(photoLimit, current.images.length)
      if (payload.images.length > maxAllowed) {
        throw new Error(`Seu plano (${planName}) permite até ${photoLimit} foto(s) por imóvel.`)
      }

      if (actor.role === 'company') {
        if (!actor.companyId) throw new Error('Seu usuário não está vinculado a uma imobiliária.')
        if (current.companyId !== actor.companyId) throw new Error('Você só pode editar imóveis da sua imobiliária.')
        payload.companyId = actor.companyId
      } else if (actor.role === 'broker') {
        payload.companyId = current.companyId
      } else {
        payload.companyId = payload.companyId || null
      }

      if (!canViewPropertyPrivateInfo(actor, current)) {
        payload.address = current.address
        payload.ownerName = current.ownerName
        payload.ownerContact = current.ownerContact
      }

      const updated = await repositories.properties.update(id, payload)
      if (current.price !== updated.price) {
        await repositories.properties.addPriceHistory({
          propertyId: id,
          oldPrice: current.price,
          newPrice: updated.price,
          changedAt: new Date().toISOString(),
          userId: actor.userId,
          userName: actor.name,
        })
      }
      await auditService.log(
        actor,
        'property.update',
        'properties',
        `Atualizou o imóvel ${updated.code} — ${updated.title}${current.price !== updated.price ? ` (preço: ${formatCurrency(current.price)} → ${formatCurrency(updated.price)})` : ''}`,
        id,
      )
      return updated
    }

    if (actor.role === 'company') {
      if (!actor.companyId) throw new Error('Seu usuário não está vinculado a uma imobiliária.')
      payload.companyId = actor.companyId
    } else if (actor.role === 'broker') {
      payload.companyId = actor.companyId ?? null
    } else {
      payload.companyId = payload.companyId || null
    }

    if (actor.role !== 'master' && actor.role !== 'admin') {
      if (quota.isBlockedBySubscription) {
        throw new Error(
          `Sua assinatura do plano ${planName} está pendente ou cancelada. Atualize ou regularize seu plano em Minha assinatura para liberar novos cadastros.`,
        )
      }
      if (!quota.canCreateProperty) {
        throw new Error(
          `Limite do plano ${planName} atingido (${quota.propertiesUsed}/${quota.propertyLimit} imóveis). Faça upgrade do plano em Minha assinatura para liberar mais cadastros automaticamente.`,
        )
      }
      if (payload.images.length > photoLimit) {
        throw new Error(`Seu plano (${planName}) permite até ${photoLimit} foto(s) por imóvel.`)
      }
    }

    const created = await repositories.properties.create({ ...payload, createdByUserId: actor.userId })
    await auditService.log(actor, 'property.create', 'properties', `Cadastrou o imóvel ${created.code} — ${created.title}`, created.id)
    return created
  },

  async remove(id: string, actor: Session): Promise<void> {
    const current = await repositories.properties.getById(id)
    if (!current) throw new Error('Imóvel não encontrado.')
    if (!canManageProperty(actor, current)) throw new Error('Somente quem cadastrou este imóvel pode excluí-lo.')
    await repositories.properties.remove(id)
    await auditService.log(actor, 'property.delete', 'properties', `Excluiu o imóvel ${current.code} — ${current.title}`, id)
  },

  async removeMany(ids: string[], actor: Session): Promise<{ deletedCount: number; skippedCount: number }> {
    let deletedCount = 0
    let skippedCount = 0
    const deletedCodes: string[] = []

    for (const id of ids) {
      const current = await repositories.properties.getById(id)
      if (!current || !canManageProperty(actor, current)) {
        skippedCount += 1
        continue
      }
      await repositories.properties.remove(id)
      deletedCount += 1
      deletedCodes.push(current.code)
    }

    if (deletedCount > 0) {
      await auditService.log(
        actor,
        'property.bulk_delete',
        'properties',
        `Excluiu ${deletedCount} imóvel(is) em lote: ${deletedCodes.slice(0, 8).join(', ')}${deletedCodes.length > 8 ? '...' : ''}`,
      )
    }
    return { deletedCount, skippedCount }
  },

  async updateStatus(id: string, status: Property['status'], actor: Session): Promise<void> {
    const current = await repositories.properties.getById(id)
    if (!current) throw new Error('Imóvel não encontrado.')
    if (!canManageProperty(actor, current)) throw new Error('Somente quem cadastrou este imóvel pode alterá-lo.')
    await repositories.properties.update(id, { status })
    await auditService.log(actor, 'property.status', 'properties', `Alterou a disponibilidade do imóvel ${current.code} para ${status}`, id)
  },

  async transferOwnership(params: {
    propertyId: string
    targetType: 'broker' | 'company'
    targetUserId?: string
    targetCompanyId?: string
    syncWhatsApp?: boolean
    actor: Session
  }): Promise<Property> {
    const { propertyId, targetType, targetUserId, targetCompanyId, syncWhatsApp = true, actor } = params
    if (actor.role !== 'master') {
      throw new Error('Somente o Administrador Master pode transferir a titularidade de um imóvel.')
    }

    const current = await repositories.properties.getById(propertyId)
    if (!current) throw new Error('Imóvel não encontrado.')

    const previousUser = await repositories.users.getById(current.createdByUserId)

    let nextCreatedByUserId = ''
    let nextCompanyId: string | null = null
    let nextPhone = ''
    let targetLabel = ''
    let targetRole: 'broker' | 'company' = 'broker'

    if (targetType === 'broker') {
      if (!targetUserId) throw new Error('Selecione o corretor que receberá o imóvel.')
      const targetUser = await repositories.users.getById(targetUserId)
      if (!targetUser || targetUser.deletedAt) throw new Error('Corretor selecionado não encontrado.')
      nextCreatedByUserId = targetUser.id
      nextCompanyId = targetUser.companyId ?? null
      nextPhone = targetUser.phone ?? ''
      targetLabel = `${targetUser.name} (Corretor)`
      targetRole = 'broker'
    } else {
      if (!targetCompanyId) throw new Error('Selecione a imobiliária que receberá o imóvel.')
      const company = await repositories.companies.getById(targetCompanyId)
      if (!company) throw new Error('Imobiliária selecionada não encontrada.')

      const [usersPage, members] = await Promise.all([
        repositories.users.list({ pageSize: 2000 }),
        repositories.companies.listMembers(company.id),
      ])
      const activeUsers = usersPage.data.filter((u) => !u.deletedAt)
      const companyAdminUser =
        activeUsers.find((u) => u.companyId === company.id && u.role === 'company') ??
        activeUsers.find((u) => members.some((m) => m.userId === u.id && m.role === 'admin')) ??
        activeUsers.find((u) => u.companyId === company.id) ??
        activeUsers.find((u) => members.some((m) => m.userId === u.id))

      if (!companyAdminUser) {
        throw new Error(`A imobiliária ${company.name} não possui um usuário ativo vinculado para receber a titularidade do imóvel.`)
      }

      nextCreatedByUserId = companyAdminUser.id
      nextCompanyId = company.id
      nextPhone = company.phone || companyAdminUser.phone || ''
      targetLabel = `${company.name} (Imobiliária)`
      targetRole = 'company'
    }

    const patch: Partial<Property> = {
      createdByUserId: nextCreatedByUserId,
      companyId: nextCompanyId,
    }
    if (syncWhatsApp && nextPhone.trim()) {
      patch.advertiserWhatsapp = nextPhone.trim()
    }

    const updated = await repositories.properties.update(current.id, patch)

    try {
      await repositories.notifications.create({
        role: targetRole,
        targetUserId: nextCreatedByUserId,
        propertyId: current.id,
        title: 'Imóvel transferido para sua carteira',
        message: `O imóvel ${current.code} — ${current.title} foi transferido para sua responsabilidade pela administração.`,
        type: 'info',
        href: `/imovel/${current.id}`,
      })
    } catch {
      // Notificação não impede a transferência
    }

    await auditService.log(
      actor,
      'property.transfer',
      'properties',
      `Transferiu a titularidade do imóvel ${current.code} de ${previousUser?.name ?? 'anunciante anterior'} para ${targetLabel}`,
      current.id,
    )

    return updated
  },

  async notifyPropertyCreator(params: {
    propertyId: string
    title: string
    message: string
    actor: Session
  }): Promise<void> {
    const { propertyId, title, message, actor } = params
    if (actor.role !== 'master') {
      throw new Error('Somente o administrador master pode enviar avisos de pendência.')
    }
    const current = await repositories.properties.getById(propertyId)
    if (!current) throw new Error('Imóvel não encontrado.')
    const creator = await repositories.users.getById(current.createdByUserId)
    const targetRole = creator?.role ?? (current.companyId ? 'company' : 'broker')
    const manageHref = targetRole === 'company' ? '/imobiliaria/imoveis' : targetRole === 'broker' ? '/corretor/imoveis' : `/imovel/${current.id}`

    await repositories.notifications.create({
      role: targetRole,
      targetUserId: current.createdByUserId,
      propertyId: current.id,
      title: title.trim(),
      message: message.trim(),
      type: 'warning',
      href: manageHref,
    })

    await auditService.log(
      actor,
      'property.notify',
      'properties',
      `Enviou aviso para ${creator?.name ?? 'responsável'} sobre o imóvel ${current.code}: "${message.trim()}"`,
      current.id,
    )
  },

  /* ------------------------- Favoritos ------------------------- */

  async listFavoriteIds(userId: string): Promise<string[]> {
    const favorites = await repositories.favorites.listByUser(userId)
    return favorites.map((f) => f.propertyId)
  },

  async listFavorites(userId: string): Promise<{ property: PropertyView; favoritedAt: string }[]> {
    const favorites = await repositories.favorites.listByUser(userId)
    // O próprio usuário é o visualizador: se ele cadastrou algum favorito, vê os dados privados.
    const views = await propertyService.listByIds(
      favorites.map((f) => f.propertyId),
      userId,
    )
    const byId = new Map(views.map((v) => [v.id, v]))
    return favorites
      .filter((f) => byId.has(f.propertyId))
      .map((f) => ({ property: byId.get(f.propertyId) as PropertyView, favoritedAt: f.createdAt }))
  },

  async toggleFavorite(userId: string, propertyId: string): Promise<boolean> {
    const isFav = await repositories.favorites.isFavorite(userId, propertyId)
    if (isFav) {
      await repositories.favorites.remove(userId, propertyId)
      return false
    }
    await repositories.favorites.add(userId, propertyId)
    return true
  },

  /* --------------------- Histórico de buscas -------------------- */

  async getHistory(userId: string, limit?: number): Promise<SearchHistory[]> {
    return repositories.searchHistory.listByUser(userId, limit)
  },

  async recordSearch(userId: string, label: string, filters: SearchFilters, resultsCount: number): Promise<void> {
    await repositories.searchHistory.add({ userId, label, filters, resultsCount })
  },

  async removeHistory(id: string): Promise<void> {
    await repositories.searchHistory.remove(id)
  },

  async clearHistory(userId: string): Promise<void> {
    await repositories.searchHistory.clear(userId)
  },

  async syncExternalKf(): Promise<{
    ok: boolean
    fetched: number
    inserted: number
    updated: number
    removed: number
    skipped: number
    errors?: string[]
  }> {
    if (env.dataProvider !== 'supabase' || !env.supabaseUrl || !env.supabaseAnonKey) {
      throw new Error('Sincronização externa disponível apenas com Supabase ativo.')
    }
    const token = await getSupabaseAccessToken()
    if (!token) throw new Error('Sessão expirada. Faça login novamente.')

    const res = await fetch(`${env.supabaseUrl.replace(/\/+$/, '')}/functions/v1/sync-kf-properties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: env.supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    })

    const data = (await res.json().catch(() => null)) as
      | {
          ok?: boolean
          error?: string
          fetched?: number
          inserted?: number
          updated?: number
          removed?: number
          skipped?: number
          errors?: string[]
        }
      | null

    if (!res.ok || !data) {
      throw new Error(data?.error || 'Não foi possível sincronizar os imóveis externos.')
    }

    return {
      ok: Boolean(data.ok),
      fetched: Number(data.fetched ?? 0),
      inserted: Number(data.inserted ?? 0),
      updated: Number(data.updated ?? 0),
      removed: Number(data.removed ?? 0),
      skipped: Number(data.skipped ?? 0),
      errors: Array.isArray(data.errors) ? data.errors : undefined,
    }
  },
}

/** Monta um rótulo legível para uma busca salva no histórico. */
export function describeFilters(filters: SearchFilters): string {
  const parts: string[] = []
  if (filters.term) parts.push(`"${filters.term}"`)
  if (filters.type) parts.push(filters.type.replace('_', ' '))
  if (filters.purpose) parts.push(filters.purpose === 'lancamento' ? 'lançamentos' : filters.purpose === 'locacao' ? 'locação' : 'venda')
  parts.push(filters.neighborhood ? `em ${filters.neighborhood}` : filters.city ? `em ${filters.city}` : filters.state ? `em ${filters.state}` : '')
  if (filters.bedrooms) parts.push(`${filters.bedrooms}+ dormitórios`)
  if (filters.priceMax) parts.push(`até ${formatCurrency(filters.priceMax)}`)
  if (filters.priceMin && !filters.priceMax) parts.push(`a partir de ${formatCurrency(filters.priceMin)}`)
  if (filters.directFinancing) parts.push('financiamento direto')
  if (filters.bankFinancing) parts.push('financiamento bancário')
  if (filters.mcmv) parts.push('MCMV')
  if (filters.maxDownPayment !== undefined) parts.push(`entrada até ${formatCurrency(filters.maxDownPayment)}`)
  if (filters.belowAppraisal) parts.push('abaixo do laudo')
  if (filters.acceptsExchange) parts.push('aceita permuta')
  if (filters.excludeMultipropriedade) parts.push('sem multipropriedade')
  const label = parts.filter(Boolean).join(' ').trim()
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : 'Todos os imóveis'
}
