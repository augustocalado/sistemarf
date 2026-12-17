import { DEMO_TODAY } from '@/config/app'
import { can } from '@/config/permissions'
import { repositories } from '@/repositories'
import type { PaymentQuery, PlanQuery, SubscriptionQuery } from '@/repositories'
import type {
  BillingCycle,
  PaginatedResult,
  Payment,
  PaymentMethod,
  Plan,
  Session,
  Subscription,
  SubscriptionStatus,
} from '@/types'
import { auditService } from '@/services/audit/auditService'
import { daysUntil, formatCurrency } from '@/utils/format'

export interface SubscriptionView extends Subscription {
  holderName: string
  holderEmail: string
  planName: string
  daysToRenew: number
}

export type PlanInput = Omit<Plan, 'id'>

async function enrichSubscriptions(subs: Subscription[]): Promise<SubscriptionView[]> {
  const [companies, users, plans] = await Promise.all([
    repositories.companies.listAll(),
    repositories.users.list({ pageSize: 500 }),
    repositories.plans.list(),
  ])
  const companyMap = new Map(companies.map((c) => [c.id, c]))
  const userMap = new Map(users.data.map((u) => [u.id, u]))
  const planMap = new Map(plans.map((p) => [p.id, p]))
  return subs.map((s) => {
    const company = s.holderType === 'company' ? companyMap.get(s.holderId) : undefined
    const user = s.holderType === 'user' ? userMap.get(s.holderId) : undefined
    return {
      ...s,
      holderName: company?.name ?? user?.name ?? 'Titular removido',
      holderEmail: company?.email ?? user?.email ?? '—',
      planName: planMap.get(s.planId)?.name ?? 'Plano removido',
      daysToRenew: daysUntil(s.renewsAt),
    }
  })
}

function addDays(days: number): string {
  const d = new Date(DEMO_TODAY)
  d.setDate(d.getDate() + days)
  return d.toISOString()
}

function nextInvoiceNumber(): string {
  return `FR-2026-${Math.floor(2000 + Math.random() * 7000)}`
}

export const subscriptionService = {
  /** Retorna o limite de fotos por imóvel conforme o plano ativo do usuário/imobiliária. */
  async getPhotoLimitForSession(actor: Session): Promise<{ photoLimit: number; planName: string }> {
    if (actor.role === 'master') {
      return { photoLimit: 15, planName: 'Administrador Master' }
    }

    const resolveFromPlanId = async (planId?: string | null) => {
      if (!planId) return null
      const plan = await repositories.plans.getById(planId)
      if (!plan) return null
      return { photoLimit: Math.max(1, plan.photoLimit || 3), planName: plan.name }
    }

    if (actor.role === 'company' && actor.companyId) {
      const sub = await repositories.subscriptions.getByHolder('company', actor.companyId)
      if (sub && sub.status !== 'canceled') {
        const res = await resolveFromPlanId(sub.planId)
        if (res) return res
      }
      const company = await repositories.companies.getById(actor.companyId)
      const res = await resolveFromPlanId(company?.planId)
      if (res) return res
    }

    if (actor.role === 'broker') {
      const sub = await repositories.subscriptions.getByHolder('user', actor.userId)
      if (sub && sub.status !== 'canceled') {
        const res = await resolveFromPlanId(sub.planId)
        if (res) return res
      }
      const user = await repositories.users.getById(actor.userId)
      const userPlanRes = await resolveFromPlanId(user?.planId)
      if (userPlanRes) return userPlanRes

      if (actor.companyId) {
        const companySub = await repositories.subscriptions.getByHolder('company', actor.companyId)
        if (companySub && companySub.status !== 'canceled') {
          const companyRes = await resolveFromPlanId(companySub.planId)
          if (companyRes) return companyRes
        }
      }
    }

    const freePlan = await resolveFromPlanId('plan_free')
    return freePlan ?? { photoLimit: 3, planName: 'Gratuito' }
  },

  /* --------------------------- Assinaturas --------------------------- */

  async listSubscriptions(query: SubscriptionQuery = {}): Promise<PaginatedResult<SubscriptionView>> {
    const page = await repositories.subscriptions.list(query)
    const data = await enrichSubscriptions(page.data)
    const search = query.search?.trim().toLowerCase()
    if (!search) return { ...page, data }
    const filtered = data.filter((s) => `${s.holderName} ${s.holderEmail} ${s.planName}`.toLowerCase().includes(search))
    return { ...page, data: filtered, total: filtered.length }
  },

  async listAllSubscriptions(): Promise<SubscriptionView[]> {
    return enrichSubscriptions(await repositories.subscriptions.listAll())
  },

  async getHolderSubscription(
    holderType: 'user' | 'company',
    holderId: string,
  ): Promise<{ subscription: SubscriptionView; plan: Plan | null; payments: Payment[]; history: SubscriptionView[] } | null> {
    const current = await repositories.subscriptions.getByHolder(holderType, holderId)
    const all = await subscriptionService.listAllSubscriptions()
    const history = all.filter((s) => s.holderType === holderType && s.holderId === holderId)
    if (!current) return null
    const [view] = await enrichSubscriptions([current])
    const plan = await repositories.plans.getById(current.planId)
    const payments = (await repositories.payments.listAll())
      .filter((p) => history.some((h) => h.id === p.subscriptionId))
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
    return { subscription: view, plan, payments, history }
  },

  async changePlan(subscriptionId: string, planId: string, cycle: BillingCycle, actor: Session): Promise<Subscription> {
    if (!can(actor.role, 'master.subscriptions') && actor.role !== 'company' && actor.role !== 'broker') {
      throw new Error('Você não tem permissão para alterar assinaturas.')
    }
    const [sub, plan] = await Promise.all([repositories.subscriptions.getById(subscriptionId), repositories.plans.getById(planId)])
    if (!sub) throw new Error('Assinatura não encontrada.')
    if (!plan) throw new Error('Plano não encontrado.')
    if (actor.role === 'company' && (sub.holderType !== 'company' || sub.holderId !== actor.companyId)) {
      throw new Error('Você só pode alterar a assinatura da sua imobiliária.')
    }
    if (actor.role === 'broker' && (sub.holderType !== 'user' || sub.holderId !== actor.userId)) {
      throw new Error('Você só pode alterar a sua própria assinatura.')
    }
    const amount = cycle === 'yearly' ? plan.priceYearly : plan.priceMonthly
    const updated = await repositories.subscriptions.changePlan(subscriptionId, planId, cycle, amount)
    if (updated.holderType === 'user') await repositories.users.update(updated.holderId, { planId })
    else await repositories.companies.update(updated.holderId, { planId })
    await auditService.log(actor, 'subscription.change', 'subscriptions', `Alterou a assinatura para o plano ${plan.name} (${cycle === 'yearly' ? 'anual' : 'mensal'})`, subscriptionId)
    return updated
  },

  async setStatus(subscriptionId: string, status: SubscriptionStatus, actor: Session): Promise<Subscription> {
    if (!can(actor.role, 'master.subscriptions')) throw new Error('Somente o administrador master altera o status de assinaturas.')
    const sub = await repositories.subscriptions.getById(subscriptionId)
    if (!sub) throw new Error('Assinatura não encontrada.')
    const patch: Partial<Subscription> = { status }
    if (status === 'active') {
      const plan = await repositories.plans.getById(sub.planId)
      const cycle = sub.cycle
      patch.amount = plan ? (cycle === 'yearly' ? plan.priceYearly : plan.priceMonthly) : sub.amount
      patch.renewsAt = addDays(cycle === 'yearly' ? 365 : 30)
    }
    const updated = await repositories.subscriptions.update(subscriptionId, patch)
    await auditService.log(actor, 'subscription.status', 'subscriptions', `Alterou o status da assinatura para ${status}`, subscriptionId)
    return updated
  },

  async cancel(subscriptionId: string, actor: Session): Promise<Subscription> {
    const sub = await repositories.subscriptions.getById(subscriptionId)
    if (!sub) throw new Error('Assinatura não encontrada.')
    const isOwner = actor.role === 'company' ? sub.holderId === actor.companyId : actor.role === 'broker' ? sub.holderId === actor.userId : false
    if (!can(actor.role, 'master.subscriptions') && !isOwner) throw new Error('Você não tem permissão para cancelar esta assinatura.')
    const updated = await repositories.subscriptions.update(subscriptionId, { status: 'canceled' })
    await auditService.log(actor, 'subscription.cancel', 'subscriptions', 'Cancelou a assinatura', subscriptionId)
    return updated
  },

  /* ------------------------------ Planos ----------------------------- */

  async listPlans(query: PlanQuery = {}): Promise<Plan[]> {
    return repositories.plans.list(query)
  },

  async savePlan(input: PlanInput, actor: Session, id?: string): Promise<Plan> {
    if (!can(actor.role, 'master.plans')) throw new Error('Somente o administrador master gerencia os planos.')
    if (input.priceMonthly < 0 || input.priceYearly < 0) throw new Error('Os valores do plano não podem ser negativos.')
    if (id) {
      const updated = await repositories.plans.update(id, input)
      await auditService.log(actor, 'plan.update', 'plans', `Atualizou o plano ${updated.name}`, id)
      return updated
    }
    const created = await repositories.plans.create(input)
    await auditService.log(actor, 'plan.create', 'plans', `Criou o plano ${created.name}`, created.id)
    return created
  },

  async removePlan(id: string, actor: Session): Promise<void> {
    if (!can(actor.role, 'master.plans')) throw new Error('Somente o administrador master gerencia os planos.')
    const subs = await repositories.subscriptions.listAll()
    const inUse = subs.filter((s) => s.planId === id && s.status !== 'canceled').length
    if (inUse > 0) throw new Error(`Este plano está vinculado a ${inUse} assinatura(s) ativa(s). Desative-o em vez de excluir.`)
    await repositories.plans.remove(id)
    await auditService.log(actor, 'plan.delete', 'plans', 'Excluiu um plano', id)
  },

  async togglePlanStatus(id: string, actor: Session): Promise<Plan> {
    if (!can(actor.role, 'master.plans')) throw new Error('Somente o administrador master gerencia os planos.')
    const plan = await repositories.plans.getById(id)
    if (!plan) throw new Error('Plano não encontrado.')
    const updated = await repositories.plans.update(id, { status: plan.status === 'active' ? 'inactive' : 'active' })
    await auditService.log(actor, 'plan.status', 'plans', `${updated.status === 'active' ? 'Ativou' : 'Desativou'} o plano ${updated.name}`, id)
    return updated
  },

  /* --------------------------- Pagamentos ---------------------------- */

  async listPayments(query: PaymentQuery = {}): Promise<PaginatedResult<Payment>> {
    return repositories.payments.list(query)
  },

  async listAllPayments(): Promise<Payment[]> {
    return repositories.payments.listAll()
  },

  /** Gera uma nova cobrança (simulada) para a assinatura. */
  async generateInvoice(subscriptionId: string, method: PaymentMethod, actor: Session): Promise<Payment> {
    const sub = await repositories.subscriptions.getById(subscriptionId)
    if (!sub) throw new Error('Assinatura não encontrada.')
    if (actor.role === 'broker' && sub.holderId !== actor.userId) throw new Error('Sem permissão para esta assinatura.')
    if (actor.role === 'company' && sub.holderId !== actor.companyId) throw new Error('Sem permissão para esta assinatura.')
    const [view] = await enrichSubscriptions([sub])
    const palette: Record<PaymentMethod, string> = {
      pix: 'Pagamento via PIX',
      credit_card: 'Pagamento no cartão de crédito',
      boleto: 'Boleto bancário',
    }
    const payment = await repositories.payments.create({
      subscriptionId,
      holderId: sub.holderId,
      holderName: view.holderName,
      description: `${palette[method]} — plano ${view.planName} (${sub.cycle === 'yearly' ? 'anual' : 'mensal'})`,
      amount: sub.amount,
      status: 'pending',
      method,
      dueDate: addDays(3),
      invoiceNumber: nextInvoiceNumber(),
    })
    await auditService.log(actor, 'payment.create', 'payments', `Gerou a cobrança ${payment.invoiceNumber} de ${formatCurrency(payment.amount)}`, payment.id)
    return payment
  },

  /** Simula a confirmação de um pagamento pendente (sem gateway real nesta etapa). */
  async confirmPayment(paymentId: string, actor: Session): Promise<Payment> {
    const payment = await repositories.payments.listAll().then((list) => list.find((p) => p.id === paymentId))
    if (!payment) throw new Error('Pagamento não encontrado.')
    if (!can(actor.role, 'master.payments')) throw new Error('Somente o administrador master confirma pagamentos.')
    if (payment.status === 'paid') throw new Error('Este pagamento já foi confirmado.')
    const updated = await repositories.payments.update(paymentId, { status: 'paid', paidAt: new Date().toISOString() })
    const sub = await repositories.subscriptions.getById(payment.subscriptionId)
    if (sub && sub.status !== 'active' && sub.amount > 0) {
      await repositories.subscriptions.update(sub.id, { status: 'active', renewsAt: addDays(sub.cycle === 'yearly' ? 365 : 30) })
    }
    await auditService.log(actor, 'payment.confirm', 'payments', `Confirmou o pagamento ${payment.invoiceNumber} de ${formatCurrency(payment.amount)}`, paymentId)
    return updated
  },

  /** Registra um pagamento iniciado/aprovado via Checkout Mercado Pago (PIX ou Cartão à vista 1x). */
  async recordMercadoPagoPayment(params: {
    subscriptionId: string
    planId?: string
    cycle?: BillingCycle
    method: 'pix' | 'credit_card'
    amount: number
    invoiceNumber: string
    externalId: string
    status: 'pending' | 'paid'
    pixCode?: string
    cardBrand?: string
    cardLast4?: string
    actor: Session
  }): Promise<Payment> {
    const { subscriptionId, planId, cycle, method, amount, invoiceNumber, externalId, status, pixCode, cardBrand, cardLast4, actor } = params
    const sub = await repositories.subscriptions.getById(subscriptionId)
    if (!sub) throw new Error('Assinatura não encontrada.')
    if (actor.role === 'broker' && sub.holderId !== actor.userId) throw new Error('Sem permissão para esta assinatura.')
    if (actor.role === 'company' && sub.holderId !== actor.companyId) throw new Error('Sem permissão para esta assinatura.')

    if (planId && cycle && (planId !== sub.planId || cycle !== sub.cycle)) {
      await subscriptionService.changePlan(subscriptionId, planId, cycle, actor)
    }

    const updatedSub = (await repositories.subscriptions.getById(subscriptionId)) ?? sub
    const [view] = await enrichSubscriptions([updatedSub])
    const methodLabel = method === 'pix' ? 'Mercado Pago PIX' : `Mercado Pago Cartão à vista (1x${cardBrand ? ` · ${cardBrand}` : ''}${cardLast4 ? ` **** ${cardLast4}` : ''})`

    const payment = await repositories.payments.create({
      subscriptionId,
      holderId: updatedSub.holderId,
      holderName: view.holderName,
      description: `${methodLabel} — plano ${view.planName} (${updatedSub.cycle === 'yearly' ? 'anual' : 'mensal'})`,
      amount,
      status,
      method,
      dueDate: status === 'paid' ? new Date().toISOString() : addDays(1),
      paidAt: status === 'paid' ? new Date().toISOString() : undefined,
      invoiceNumber,
      gateway: 'mercadopago',
      externalId,
      pixCode,
      cardBrand,
      cardLast4,
      installments: 1,
    })

    if (status === 'paid') {
      await repositories.subscriptions.update(subscriptionId, {
        status: 'active',
        renewsAt: addDays(updatedSub.cycle === 'yearly' ? 365 : 30),
      })
    }

    await auditService.log(
      actor,
      status === 'paid' ? 'payment.mercadopago_paid' : 'payment.mercadopago_pix',
      'payments',
      `${status === 'paid' ? 'Pagou' : 'Gerou PIX'} ${invoiceNumber} (${formatCurrency(amount)}) via Mercado Pago`,
      payment.id,
    )
    return payment
  },

  /** Confirma um PIX gerado via Mercado Pago para o titular da assinatura. */
  async confirmMercadoPagoPix(paymentId: string, actor: Session): Promise<Payment> {
    const payment = await repositories.payments.listAll().then((list) => list.find((p) => p.id === paymentId))
    if (!payment) throw new Error('Pagamento não encontrado.')
    const sub = await repositories.subscriptions.getById(payment.subscriptionId)
    if (!sub) throw new Error('Assinatura não encontrada.')
    const isOwner =
      actor.role === 'master' ||
      (actor.role === 'broker' && sub.holderId === actor.userId) ||
      (actor.role === 'company' && sub.holderId === actor.companyId)
    if (!isOwner) throw new Error('Sem permissão para confirmar este pagamento.')
    if (payment.status === 'paid') return payment

    const updated = await repositories.payments.update(paymentId, {
      status: 'paid',
      paidAt: new Date().toISOString(),
    })
    await repositories.subscriptions.update(sub.id, {
      status: 'active',
      renewsAt: addDays(sub.cycle === 'yearly' ? 365 : 30),
    })
    await auditService.log(actor, 'payment.mercadopago_paid', 'payments', `Confirmou PIX Mercado Pago ${payment.invoiceNumber} (${formatCurrency(payment.amount)})`, paymentId)
    return updated
  },
}
