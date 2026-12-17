import type { Company, Property, Subscription, User } from '@/types'
import { daysUntil } from './format'

/**
 * Verifica se uma assinatura está vencida, cancelada ou com renovação paga em atraso.
 */
export function isSubscriptionUnpaid(sub: Subscription): boolean {
  if (sub.status === 'past_due' || sub.status === 'canceled') return true
  if (sub.amount > 0 && daysUntil(sub.renewsAt) < 0) return true
  return false
}

/**
 * Determina se um imóvel deve ficar oculto nas listagens do sistema por falta de pagamento
 * do plano do corretor responsável ou da imobiliária vinculada.
 */
export function isPropertyHiddenBySubscription(
  property: Pick<Property, 'createdByUserId' | 'companyId'>,
  context: {
    subscriptions: Subscription[]
    users: Map<string, User> | User[]
    companies: Map<string, Company> | Company[]
  },
): boolean {
  const userMap = context.users instanceof Map ? context.users : new Map(context.users.map((u) => [u.id, u]))
  const companyMap = context.companies instanceof Map ? context.companies : new Map(context.companies.map((c) => [c.id, c]))

  const creator = userMap.get(property.createdByUserId)
  if (creator?.status === 'suspended') return true

  const userSub = context.subscriptions.find((s) => s.holderType === 'user' && s.holderId === property.createdByUserId)
  if (userSub) {
    if (isSubscriptionUnpaid(userSub)) return true
    if (userSub.status === 'active' || userSub.status === 'trial') return false
  }

  if (property.companyId) {
    const company = companyMap.get(property.companyId)
    if (company?.status === 'suspended') return true
    const companySub = context.subscriptions.find((s) => s.holderType === 'company' && s.holderId === property.companyId)
    if (companySub && isSubscriptionUnpaid(companySub)) return true
  }

  return false
}
