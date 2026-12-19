import { env } from '@/config/env'
import { tryGetSupabaseClient } from '@/lib/supabase'
import { repositories } from '@/repositories'
import type { Role } from '@/types'

export type PropertyContactChannel = 'whatsapp_public' | 'whatsapp_internal' | 'phone' | 'email'

export interface PropertyContactEvent {
  id: string
  propertyId: string
  advertiserUserId: string
  companyId: string | null
  channel: PropertyContactChannel
  viewerUserId: string | null
  sourcePath: string
  createdAt: string
}

export interface PropertyContactBreakdownItem {
  propertyId: string
  code: string
  title: string
  count: number
  lastContactAt: string
}

export interface AdvertiserMonthlyContactSummary {
  monthKey: string
  monthLabel: string
  totalContacts: number
  whatsappPublicCount: number
  whatsappInternalCount: number
  phoneCount: number
  emailCount: number
  byProperty: PropertyContactBreakdownItem[]
}

export interface MasterAdvertiserContactRow {
  advertiserUserId: string
  name: string
  email: string
  role: Role
  companyName?: string
  totalContacts: number
  whatsappPublicCount: number
  whatsappInternalCount: number
  propertiesCount: number
  lastContactAt: string
  properties: PropertyContactBreakdownItem[]
}

export interface MasterMonthlyContactsOverview {
  monthKey: string
  monthLabel: string
  totalContacts: number
  uniqueAdvertisersContacted: number
  uniquePropertiesContacted: number
  byChannel: {
    whatsappPublic: number
    whatsappInternal: number
    phone: number
    email: number
  }
  byAdvertiser: MasterAdvertiserContactRow[]
  topProperties: {
    propertyId: string
    code: string
    title: string
    advertiserName: string
    count: number
    lastContactAt: string
  }[]
}

const DEMO_STORAGE_KEY = `${env.storagePrefix}:property-contact-events`
const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

export function getCurrentMonthKey(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function getRecentMonthOptions(count = 6): { key: string; label: string }[] {
  const now = new Date()
  const items: { key: string; label: string }[] = []
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const monthName = MONTH_NAMES[d.getMonth()]
    const label = `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} de ${d.getFullYear()}`
    items.push({ key, label })
  }
  return items
}

export function getMonthRange(monthKey?: string): {
  monthKey: string
  monthLabel: string
  fromIso: string
  toIso: string
} {
  const key = monthKey && /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : getCurrentMonthKey()
  const [yearStr, monthStr] = key.split('-')
  const year = Number(yearStr)
  const monthIdx = Math.max(0, Math.min(11, Number(monthStr) - 1))
  const start = new Date(year, monthIdx, 1, 0, 0, 0, 0)
  const end = new Date(year, monthIdx + 1, 1, 0, 0, 0, 0)
  const monthName = MONTH_NAMES[monthIdx]
  return {
    monthKey: key,
    monthLabel: `${monthName} de ${year}`,
    fromIso: start.toISOString(),
    toIso: end.toISOString(),
  }
}

function readDemoEvents(): PropertyContactEvent[] {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PropertyContactEvent[]) : []
  } catch {
    return []
  }
}

function writeDemoEvents(events: PropertyContactEvent[]): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(events))
  } catch {
    // ignore storage quota errors
  }
}

function mapRow(r: Record<string, unknown>): PropertyContactEvent {
  return {
    id: String(r.id),
    propertyId: String(r.property_id),
    advertiserUserId: String(r.advertiser_user_id),
    companyId: r.company_id ? String(r.company_id) : null,
    channel: (r.channel as PropertyContactChannel) ?? 'whatsapp_public',
    viewerUserId: r.viewer_user_id ? String(r.viewer_user_id) : null,
    sourcePath: String(r.source_path ?? ''),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

async function fetchEventsInMonth(params: {
  monthKey?: string
  advertiserUserId?: string
  companyId?: string
}): Promise<{ range: ReturnType<typeof getMonthRange>; events: PropertyContactEvent[] }> {
  const range = getMonthRange(params.monthKey)
  const sb = env.dataProvider === 'supabase' ? tryGetSupabaseClient() : null

  if (!sb) {
    const all = readDemoEvents().filter((e) => e.createdAt >= range.fromIso && e.createdAt < range.toIso)
    const filtered = all.filter((e) => {
      if (params.companyId && params.advertiserUserId) {
        return e.companyId === params.companyId || e.advertiserUserId === params.advertiserUserId
      }
      if (params.companyId) return e.companyId === params.companyId
      if (params.advertiserUserId) return e.advertiserUserId === params.advertiserUserId
      return true
    })
    return { range, events: filtered }
  }

  let query = sb
    .from('property_contact_events')
    .select('id, property_id, advertiser_user_id, company_id, channel, viewer_user_id, source_path, created_at')
    .gte('created_at', range.fromIso)
    .lt('created_at', range.toIso)
    .order('created_at', { ascending: false })
    .limit(10000)

  if (params.companyId && params.advertiserUserId) {
    query = query.or(`company_id.eq.${params.companyId},advertiser_user_id.eq.${params.advertiserUserId}`)
  } else if (params.companyId) {
    query = query.eq('company_id', params.companyId)
  } else if (params.advertiserUserId) {
    query = query.eq('advertiser_user_id', params.advertiserUserId)
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)
  return { range, events: ((data ?? []) as Record<string, unknown>[]).map(mapRow) }
}

function summarizeEvents(
  range: ReturnType<typeof getMonthRange>,
  events: PropertyContactEvent[],
  propertyMap: Map<string, { code: string; title: string }>,
): AdvertiserMonthlyContactSummary {
  let whatsappPublicCount = 0
  let whatsappInternalCount = 0
  let phoneCount = 0
  let emailCount = 0

  const propAgg = new Map<string, { count: number; lastContactAt: string }>()
  for (const ev of events) {
    if (ev.channel === 'whatsapp_public') whatsappPublicCount += 1
    else if (ev.channel === 'whatsapp_internal') whatsappInternalCount += 1
    else if (ev.channel === 'phone') phoneCount += 1
    else if (ev.channel === 'email') emailCount += 1

    const existing = propAgg.get(ev.propertyId)
    if (!existing) {
      propAgg.set(ev.propertyId, { count: 1, lastContactAt: ev.createdAt })
    } else {
      existing.count += 1
      if (ev.createdAt > existing.lastContactAt) existing.lastContactAt = ev.createdAt
    }
  }

  const byProperty: PropertyContactBreakdownItem[] = [...propAgg.entries()]
    .map(([propertyId, agg]) => {
      const meta = propertyMap.get(propertyId)
      return {
        propertyId,
        code: meta?.code ?? 'Imóvel',
        title: meta?.title ?? 'Imóvel removido',
        count: agg.count,
        lastContactAt: agg.lastContactAt,
      }
    })
    .sort((a, b) => b.count - a.count || b.lastContactAt.localeCompare(a.lastContactAt))

  return {
    monthKey: range.monthKey,
    monthLabel: range.monthLabel,
    totalContacts: events.length,
    whatsappPublicCount,
    whatsappInternalCount,
    phoneCount,
    emailCount,
    byProperty,
  }
}

export const propertyContactService = {
  /**
   * Registra um clique de contato em um imóvel sem bloquear a abertura do WhatsApp/telefone.
   * Ignora cliques do próprio anunciante no próprio imóvel.
   */
  async recordContact(params: {
    property: { id: string; createdByUserId: string; companyId?: string | null }
    channel: PropertyContactChannel
    viewerUserId?: string | null
    sourcePath?: string
  }): Promise<void> {
    const { property, channel, viewerUserId = null, sourcePath } = params
    if (!property.id || !property.createdByUserId) return
    if (viewerUserId && viewerUserId === property.createdByUserId) return

    const path = sourcePath ?? (typeof window !== 'undefined' ? window.location.pathname : '')

    try {
      const sb = env.dataProvider === 'supabase' ? tryGetSupabaseClient() : null
      if (!sb) {
        const events = readDemoEvents()
        events.unshift({
          id: `cnt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          propertyId: property.id,
          advertiserUserId: property.createdByUserId,
          companyId: property.companyId ?? null,
          channel,
          viewerUserId,
          sourcePath: path,
          createdAt: new Date().toISOString(),
        })
        writeDemoEvents(events)
        return
      }

      await sb.from('property_contact_events').insert({
        property_id: property.id,
        advertiser_user_id: property.createdByUserId,
        company_id: property.companyId || null,
        channel,
        viewer_user_id: viewerUserId || null,
        source_path: path.slice(0, 240),
      })
    } catch {
      // Nunca impede o cliente de abrir o WhatsApp ou telefone
    }
  },

  async getMonthlySummaryForUser(userId: string, monthKey?: string): Promise<AdvertiserMonthlyContactSummary> {
    const [{ range, events }, properties] = await Promise.all([
      fetchEventsInMonth({ monthKey, advertiserUserId: userId }),
      repositories.properties.listAll(),
    ])
    const propertyMap = new Map(properties.map((p) => [p.id, { code: p.code, title: p.title }]))
    return summarizeEvents(range, events, propertyMap)
  },

  async getMonthlySummaryForCompany(companyId: string, userId?: string, monthKey?: string): Promise<AdvertiserMonthlyContactSummary> {
    const [{ range, events }, properties] = await Promise.all([
      fetchEventsInMonth({ monthKey, companyId, advertiserUserId: userId }),
      repositories.properties.listAll(),
    ])
    const propertyMap = new Map(properties.map((p) => [p.id, { code: p.code, title: p.title }]))
    return summarizeEvents(range, events, propertyMap)
  },

  async getMasterMonthlyOverview(monthKey?: string): Promise<MasterMonthlyContactsOverview> {
    const [{ range, events }, usersPage, companies, properties] = await Promise.all([
      fetchEventsInMonth({ monthKey }),
      repositories.users.list({ pageSize: 2000 }),
      repositories.companies.listAll(),
      repositories.properties.listAll(),
    ])

    const userMap = new Map(usersPage.data.map((u) => [u.id, u]))
    const companyMap = new Map(companies.map((c) => [c.id, c]))
    const propertyMap = new Map(properties.map((p) => [p.id, p]))

    const byChannel = {
      whatsappPublic: 0,
      whatsappInternal: 0,
      phone: 0,
      email: 0,
    }

    const advMap = new Map<
      string,
      {
        total: number
        whatsappPublic: number
        whatsappInternal: number
        lastContactAt: string
        propCounts: Map<string, { count: number; lastContactAt: string }>
      }
    >()

    const globalPropMap = new Map<string, { count: number; lastContactAt: string; advertiserUserId: string }>()

    for (const ev of events) {
      if (ev.channel === 'whatsapp_public') byChannel.whatsappPublic += 1
      else if (ev.channel === 'whatsapp_internal') byChannel.whatsappInternal += 1
      else if (ev.channel === 'phone') byChannel.phone += 1
      else if (ev.channel === 'email') byChannel.email += 1

      let adv = advMap.get(ev.advertiserUserId)
      if (!adv) {
        adv = {
          total: 0,
          whatsappPublic: 0,
          whatsappInternal: 0,
          lastContactAt: ev.createdAt,
          propCounts: new Map(),
        }
        advMap.set(ev.advertiserUserId, adv)
      }
      adv.total += 1
      if (ev.channel === 'whatsapp_public') adv.whatsappPublic += 1
      if (ev.channel === 'whatsapp_internal') adv.whatsappInternal += 1
      if (ev.createdAt > adv.lastContactAt) adv.lastContactAt = ev.createdAt

      const pAgg = adv.propCounts.get(ev.propertyId)
      if (!pAgg) adv.propCounts.set(ev.propertyId, { count: 1, lastContactAt: ev.createdAt })
      else {
        pAgg.count += 1
        if (ev.createdAt > pAgg.lastContactAt) pAgg.lastContactAt = ev.createdAt
      }

      const gp = globalPropMap.get(ev.propertyId)
      if (!gp) {
        globalPropMap.set(ev.propertyId, {
          count: 1,
          lastContactAt: ev.createdAt,
          advertiserUserId: ev.advertiserUserId,
        })
      } else {
        gp.count += 1
        if (ev.createdAt > gp.lastContactAt) gp.lastContactAt = ev.createdAt
      }
    }

    const byAdvertiser: MasterAdvertiserContactRow[] = [...advMap.entries()]
      .map(([advertiserUserId, agg]) => {
        const user = userMap.get(advertiserUserId)
        const company = user?.companyId ? companyMap.get(user.companyId) : undefined
        const propsList: PropertyContactBreakdownItem[] = [...agg.propCounts.entries()]
          .map(([propertyId, p]) => {
            const prop = propertyMap.get(propertyId)
            return {
              propertyId,
              code: prop?.code ?? 'Imóvel',
              title: prop?.title ?? 'Imóvel removido',
              count: p.count,
              lastContactAt: p.lastContactAt,
            }
          })
          .sort((a, b) => b.count - a.count)

        return {
          advertiserUserId,
          name: user?.name ?? company?.name ?? 'Anunciante',
          email: user?.email ?? company?.email ?? '',
          role: user?.role ?? 'broker',
          companyName: company?.name,
          totalContacts: agg.total,
          whatsappPublicCount: agg.whatsappPublic,
          whatsappInternalCount: agg.whatsappInternal,
          propertiesCount: agg.propCounts.size,
          lastContactAt: agg.lastContactAt,
          properties: propsList,
        }
      })
      .sort((a, b) => b.totalContacts - a.totalContacts || b.lastContactAt.localeCompare(a.lastContactAt))

    const topProperties = [...globalPropMap.entries()]
      .map(([propertyId, gp]) => {
        const prop = propertyMap.get(propertyId)
        const user = userMap.get(gp.advertiserUserId)
        const company = prop?.companyId ? companyMap.get(prop.companyId) : undefined
        return {
          propertyId,
          code: prop?.code ?? 'Imóvel',
          title: prop?.title ?? 'Imóvel removido',
          advertiserName: user?.name ?? company?.name ?? 'Anunciante',
          count: gp.count,
          lastContactAt: gp.lastContactAt,
        }
      })
      .sort((a, b) => b.count - a.count || b.lastContactAt.localeCompare(a.lastContactAt))
      .slice(0, 15)

    return {
      monthKey: range.monthKey,
      monthLabel: range.monthLabel,
      totalContacts: events.length,
      uniqueAdvertisersContacted: byAdvertiser.length,
      uniquePropertiesContacted: globalPropMap.size,
      byChannel,
      byAdvertiser,
      topProperties,
    }
  },
}
