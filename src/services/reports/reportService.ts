import { addDays, format, isAfter, isBefore, isEqual, parseISO, subDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { getReferenceDate } from '@/config/app'
import { repositories } from '@/repositories'
import type {
  BrokerMetrics,
  CompanyMetrics,
  MasterMetrics,
  Payment,
  Plan,
  ReportPeriod,
  ReportSummary,
  Subscription,
  User,
} from '@/types'
import { companyService } from '@/services/companies/companyService'
import { developmentService } from '@/services/developments/developmentService'
import { propertyService } from '@/services/properties/propertyService'
import { daysSince } from '@/utils/format'

const MONTH_LABELS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function inRange(iso: string, from: Date, to: Date): boolean {
  const d = new Date(iso)
  return (isAfter(d, from) || isEqual(d, from)) && (isBefore(d, to) || isEqual(d, to))
}

function daysAgo(days: number): Date {
  return subDays(getReferenceDate(), days)
}

function startOfDay(date: Date): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

function endOfDay(date: Date): Date {
  const d = new Date(date)
  d.setHours(23, 59, 59, 999)
  return d
}

/** Receita mensal recorrente (assinaturas ativas; anuais rateadas por mês). */
function mrrOf(subs: Subscription[]): number {
  return subs
    .filter((s) => s.status === 'active')
    .reduce((sum, s) => sum + (s.cycle === 'yearly' ? s.amount / 12 : s.amount), 0)
}

function paidInRange(payments: Payment[], from: Date, to: Date): number {
  return payments
    .filter((p) => p.status === 'paid' && inRange(p.paidAt ?? p.dueDate, from, to))
    .reduce((sum, p) => sum + p.amount, 0)
}

function planDistribution(subs: Subscription[], plans: Plan[]): MasterMetrics['planDistribution'] {
  const colors = ['#94b0d6', '#3a66a0', '#f97316', '#0b1f3c', '#5e86bb']
  return plans
    .map((plan, i) => ({
      name: plan.name,
      value: subs.filter((s) => s.planId === plan.id && (s.status === 'active' || s.status === 'trial' || s.status === 'past_due')).length,
      color: colors[i % colors.length],
    }))
    .filter((item) => item.value > 0)
}

export const reportService = {
  async getMasterMetrics(): Promise<MasterMetrics> {
    const [usersPage, companies, properties, developments, subs, payments, plans] = await Promise.all([
      repositories.users.list({ pageSize: 1000 }),
      repositories.companies.listAll(),
      repositories.properties.listAll(),
      repositories.developments.listAll(),
      repositories.subscriptions.listAll(),
      repositories.payments.listAll(),
      repositories.plans.list(),
    ])
    const users = usersPage.data
    const monthStart = startOfDay(daysAgo(30))

    const today = getReferenceDate()
    const revenueByMonth: MasterMetrics['revenueByMonth'] = []
    const metas = [1200, 1300, 1400, 1500, 2100, 2400]
    for (let i = 5; i >= 0; i--) {
      const ref = new Date(today.getFullYear(), today.getMonth() - i, 1)
      const from = startOfDay(new Date(ref.getFullYear(), ref.getMonth(), 1))
      const to = endOfDay(new Date(ref.getFullYear(), ref.getMonth() + 1, 0))
      revenueByMonth.push({
        month: MONTH_LABELS[ref.getMonth()],
        receita: Math.round(paidInRange(payments, from, to)),
        meta: metas[5 - i],
      })
    }

    const recentProperties = await propertyService.search({ sortBy: 'createdAt', sortDir: 'desc', pageSize: 6 })
    const totalProperties = properties.length
    const propertiesWithoutPhoto = properties.filter((p) => p.images.length === 0).length
    const stalePropertiesCount = properties.filter((p) => daysSince(p.updatedAt) > 15).length
    const byState = new Map<string, number>()
    properties.forEach((p) => byState.set(p.state, (byState.get(p.state) ?? 0) + 1))

    const brokerageGrowth: MasterMetrics['brokerageGrowth'] = []
    for (let i = 5; i >= 0; i--) {
      const ref = new Date(today.getFullYear(), today.getMonth() - i, 1)
      const monthEnd = endOfDay(new Date(ref.getFullYear(), ref.getMonth() + 1, 0))
      brokerageGrowth.push({
        month: MONTH_LABELS[ref.getMonth()],
        corretores: users.filter((u) => {
          try {
            return u.role === 'broker' && !isAfter(parseISO(u.createdAt), monthEnd)
          } catch {
            return false
          }
        }).length,
        imobiliarias: companies.filter((c) => {
          try {
            return !isAfter(parseISO(c.createdAt), monthEnd)
          } catch {
            return false
          }
        }).length,
      })
    }

    return {
      totalBrokers: users.filter((u) => u.role === 'broker').length,
      totalCompanies: companies.length,
      totalProperties,
      propertiesWithoutPhoto,
      stalePropertiesCount,
      totalDevelopments: developments.length,
      activeSubscriptions: subs.filter((s) => s.status === 'active').length,
      overdueSubscriptions: subs.filter((s) => s.status === 'past_due').length,
      monthlyRevenue: Math.round(mrrOf(subs)),
      newUsersLast30Days: users.filter((u) => inRange(u.createdAt, monthStart, today)).length,
      recentProperties: recentProperties.data,
      revenueByMonth,
      brokerageGrowth,
      propertiesByState: [...byState.entries()].map(([state, total]) => ({ state, total })).sort((a, b) => b.total - a.total),
      planDistribution: planDistribution(subs, plans),
    }
  },

  async getBrokerMetrics(userId: string): Promise<BrokerMetrics> {
    const [available, favorites, history, allDevelopments, recentProperties] = await Promise.all([
      propertyService.search({ pageSize: 1 }),
      repositories.favorites.listByUser(userId),
      repositories.searchHistory.listByUser(userId),
      developmentService.listAll(),
      propertyService.search({ sortBy: 'createdAt', sortDir: 'desc', pageSize: 4 }),
    ])
    const featured = allDevelopments
      .filter((d) => d.status === 'lancamento' || d.status === 'em_obras')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 3)
    return {
      availableProperties: available.total,
      favoritesCount: favorites.length,
      searchesCount: history.length,
      featuredDevelopments: featured,
      recentProperties: recentProperties.data,
      recentSearches: history.slice(0, 5),
    }
  },

  async getCompanyMetrics(companyId: string): Promise<CompanyMetrics> {
    const [properties, team, imports] = await Promise.all([
      repositories.properties.listAll(),
      companyService.getTeam(companyId),
      repositories.imports.list({ companyId, pageSize: 500 }),
    ])
    const mine = properties.filter((p) => p.companyId === companyId)
    const byCity = new Map<string, number>()
    mine.forEach((p) => byCity.set(p.city, (byCity.get(p.city) ?? 0) + 1))
    return {
      teamCount: team.length,
      activeProperties: mine.filter((p) => p.status === 'disponivel' || p.status === 'lancamento').length,
      reservedProperties: mine.filter((p) => p.status === 'reservado').length,
      soldProperties: mine.filter((p) => p.status === 'vendido').length,
      totalPortfolioValue: mine.filter((p) => p.status !== 'vendido' && p.purpose !== 'locacao').reduce((sum, p) => sum + p.price, 0),
      propertiesByCity: [...byCity.entries()].map(([city, total]) => ({ city, total })).sort((a, b) => b.total - a.total),
      teamPerformance: team
        .filter((m) => m.role === 'broker')
        .map((m) => ({ name: m.user.name.split(' ')[0], favorites: m.favoritesCount, searches: m.searchesCount })),
      importsCount: imports.total,
    }
  },

  async getReportSummary(period: ReportPeriod): Promise<ReportSummary> {
    const days = period === '30d' ? 30 : period === '90d' ? 90 : 365
    const from = startOfDay(daysAgo(days))
    const to = endOfDay(getReferenceDate())
    const [usersPage, properties, subs, payments, companies] = await Promise.all([
      repositories.users.list({ pageSize: 1000 }),
      repositories.properties.listAll(),
      repositories.subscriptions.listAll(),
      repositories.payments.listAll(),
      repositories.companies.listAll(),
    ])
    const users = usersPage.data

    // Série temporal em 6 ou 12 buckets
    const bucketCount = period === '12m' ? 12 : 6
    const bucketDays = period === '30d' ? 5 : period === '90d' ? 15 : 30
    const revenueSeries: ReportSummary['revenueSeries'] = []
    for (let i = bucketCount - 1; i >= 0; i--) {
      const bEnd = endOfDay(daysAgo(i * bucketDays))
      const bStart = startOfDay(addDays(bEnd, -(bucketDays - 1)))
      const label =
        period === '12m'
          ? `${MONTH_LABELS[bEnd.getMonth()]}/${String(bEnd.getFullYear()).slice(2)}`
          : format(bEnd, 'dd/MM', { locale: ptBR })
      revenueSeries.push({
        label,
        receita: Math.round(paidInRange(payments, bStart, bEnd)),
        novasAssinaturas: subs.filter((s) => inRange(s.createdAt, bStart, bEnd)).length,
      })
    }

    const cityMap = new Map<string, { count: number; sum: number }>()
    properties.forEach((p) => {
      const cur = cityMap.get(p.city) ?? { count: 0, sum: 0 }
      cityMap.set(p.city, { count: cur.count + 1, sum: cur.sum + p.price })
    })

    // Taxa de conversão simulada (visitantes → assinantes) por período
    const conversionRate = period === '30d' ? 4.8 : period === '90d' ? 4.1 : 3.6
    const revenue = paidInRange(payments, from, to)

    return {
      period,
      newUsers: users.filter((u) => inRange(u.createdAt, from, to)).length,
      newProperties: properties.filter((p) => inRange(p.createdAt, from, to)).length,
      newSubscriptions: subs.filter((s) => inRange(s.createdAt, from, to) && s.amount > 0).length,
      revenue: Math.round(revenue),
      conversionRate,
      revenueSeries,
      usersByRole: [
        { name: 'Corretores', value: users.filter((u) => u.role === 'broker').length, color: '#0b1f3c' },
        { name: 'Imobiliárias', value: companies.length, color: '#f97316' },
        { name: 'Administradores', value: users.filter((u) => u.role === 'master' || u.role === 'admin').length, color: '#94b0d6' },
      ],
      topCities: [...cityMap.entries()]
        .map(([city, v]) => ({ city, properties: v.count, avgPrice: Math.round(v.sum / Math.max(1, v.count)) }))
        .sort((a, b) => b.properties - a.properties)
        .slice(0, 7),
    }
  },

  async getAuditLogs(query: Parameters<typeof repositories.auditLogs.list>[0] = {}) {
    return repositories.auditLogs.list(query)
  },
}

export type { User }
