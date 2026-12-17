import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, CircleCheckBig, CreditCard, QrCode, Receipt, ShieldCheck, Sparkles, Star, Wallet, X } from 'lucide-react'
import { MercadoPagoCheckoutModal } from '@/components/subscription/MercadoPagoCheckoutModal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { PageHeader, Tabs } from '@/components/ui/Misc'
import { PaymentStatusBadge, SubscriptionStatusBadge } from '@/components/ui/StatusBadges'
import { BILLING_CYCLE_LABELS, PAYMENT_METHOD_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { subscriptionService } from '@/services/subscriptions/subscriptionService'
import type { BillingCycle, Payment, PaymentMethod, Plan } from '@/types'
import { cn } from '@/utils/cn'
import { formatCurrency, formatDate, formatDateTime } from '@/utils/format'

const METHOD_OPTIONS: { value: PaymentMethod; label: string; description: string }[] = [
  { value: 'pix', label: 'PIX', description: 'Cobrança com QR Code simulado e confirmação rápida' },
  { value: 'credit_card', label: 'Cartão de crédito', description: 'Cobrança recorrente no cartão cadastrado' },
  { value: 'boleto', label: 'Boleto bancário', description: 'Boleto com vencimento em 3 dias úteis' },
]

export function SubscriptionPage({ holderType }: { holderType: 'user' | 'company' }) {
  const { session } = useAuth()
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const holderId = holderType === 'user' ? (session?.userId ?? '') : (session?.companyId ?? '')
  const tabParam = searchParams.get('tab')
  const tab: 'overview' | 'plans' | 'payments' =
    tabParam === 'plans' || tabParam === 'payments' ? tabParam : 'overview'
  const setTab = (next: 'overview' | 'plans' | 'payments') => {
    const updated = new URLSearchParams(searchParams)
    if (next === 'overview') updated.delete('tab')
    else updated.set('tab', next)
    setSearchParams(updated, { replace: true })
  }
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null)
  const [confirmPlan, setConfirmPlan] = useState<Plan | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelBusy, setCancelBusy] = useState(false)
  const [invoiceOpen, setInvoiceOpen] = useState(false)
  const [invoiceMethod, setInvoiceMethod] = useState<PaymentMethod>('pix')
  const [invoiceBusy, setInvoiceBusy] = useState(false)
  const [mpCheckoutOpen, setMpCheckoutOpen] = useState(false)
  const [mpTarget, setMpTarget] = useState<{
    planId: string
    planName: string
    cycle: BillingCycle
    amount: number
    existingPixPayment?: Payment | null
  } | null>(null)

  const { data, loading, error, reload } = useQuery(
    () => (holderId ? subscriptionService.getHolderSubscription(holderType, holderId) : Promise.resolve(null)),
    [holderType, holderId],
  )
  const { data: plans } = useQuery(() => repositories.plans.list(), [])
  const { data: company } = useQuery(() => (holderType === 'company' && holderId ? repositories.companies.getById(holderId) : Promise.resolve(null)), [holderType, holderId])
  const { data: quota } = useQuery(() => (session ? subscriptionService.getUsageQuotaForSession(session) : Promise.resolve(null)), [session?.userId, session?.role, session?.companyId])

  const activePlans = useMemo(() => (plans ?? []).filter((p) => p.status === 'active' || p.id === data?.subscription.planId).sort((a, b) => a.order - b.order), [plans, data])

  if (error) return <ErrorState message={error} onRetry={reload} />

  if (loading && !data) {
    return (
      <div>
        <PageHeader eyebrow="Minha conta" title="Assinatura e pagamentos" subtitle="Carregando informações da sua assinatura..." />
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-64 w-full lg:col-span-2" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div>
        <PageHeader eyebrow="Minha conta" title="Assinatura e pagamentos" subtitle="Gerencie seu plano, acompanhe faturas e renove sua assinatura." />
        <div className="card">
          <EmptyState
            icon={<Wallet className="h-7 w-7" />}
            title="Nenhuma assinatura encontrada"
            description={
              holderType === 'company'
                ? 'Sua imobiliária ainda não possui uma assinatura vinculada. Fale com o administrador da plataforma para ativar um plano.'
                : 'Você ainda não possui uma assinatura vinculada. Fale com o administrador da plataforma para ativar um plano.'
            }
          />
        </div>
      </div>
    )
  }

  const { subscription, plan, payments, history } = data
  const trialDaysLeft = subscription.status === 'trial' ? Math.max(0, subscription.daysToRenew) : 0
  const isCanceled = subscription.status === 'canceled'
  const paidTotal = payments.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0)
  const pendingPayments = payments.filter((p) => p.status === 'pending' || p.status === 'failed')

  const openMercadoPagoForCurrent = (existingPixPayment?: Payment | null) => {
    setMpTarget({
      planId: subscription.planId,
      planName: subscription.planName,
      cycle: subscription.cycle,
      amount: existingPixPayment ? existingPixPayment.amount : subscription.amount,
      existingPixPayment: existingPixPayment ?? null,
    })
    setMpCheckoutOpen(true)
  }

  const openMercadoPagoForPlan = (targetPlan: Plan) => {
    const targetAmount = cycle === 'yearly' ? targetPlan.priceYearly : targetPlan.priceMonthly
    setConfirmPlan(null)
    setMpTarget({
      planId: targetPlan.id,
      planName: targetPlan.name,
      cycle,
      amount: targetAmount,
      existingPixPayment: null,
    })
    setMpCheckoutOpen(true)
  }

  const handleChangePlan = async () => {
    if (!session || !confirmPlan) return
    setBusyPlanId(confirmPlan.id)
    try {
      await subscriptionService.changePlan(subscription.id, confirmPlan.id, cycle, session)
      toast.success(`Sua assinatura foi alterada para o plano ${confirmPlan.name} (${BILLING_CYCLE_LABELS[cycle].toLowerCase()}).`)
      setConfirmPlan(null)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível alterar o plano.')
    } finally {
      setBusyPlanId(null)
    }
  }

  const handleCancel = async () => {
    if (!session) return
    setCancelBusy(true)
    try {
      await subscriptionService.cancel(subscription.id, session)
      toast.success('Assinatura cancelada. Você pode reativá-la escolhendo um plano quando quiser.')
      setCancelOpen(false)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível cancelar a assinatura.')
    } finally {
      setCancelBusy(false)
    }
  }

  const handleGenerateInvoice = async () => {
    if (!session) return
    setInvoiceBusy(true)
    try {
      const payment = await subscriptionService.generateInvoice(subscription.id, invoiceMethod, session)
      toast.success(`Cobrança ${payment.invoiceNumber} de ${formatCurrency(payment.amount, true)} gerada via ${PAYMENT_METHOD_LABELS[invoiceMethod]}. Aguarde a confirmação do pagamento.`)
      setInvoiceOpen(false)
      setTab('payments')
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível gerar a cobrança.')
    } finally {
      setInvoiceBusy(false)
    }
  }

  const paymentColumns: Column<Payment>[] = [
    {
      key: 'invoiceNumber',
      header: 'Fatura',
      render: (row) => (
        <div className="min-w-0">
          <p className="font-mono text-[13px] font-bold text-navy-900">{row.invoiceNumber}</p>
          <p className="line-clamp-1 max-w-[280px] text-xs text-slate-500" title={row.description}>
            {row.description}
          </p>
        </div>
      ),
    },
    { key: 'amount', header: 'Valor', align: 'right', render: (row) => <span className="text-[13px] font-bold whitespace-nowrap text-navy-900">{formatCurrency(row.amount, true)}</span> },
    { key: 'method', header: 'Método', hideOnMobile: true, render: (row) => <span className="text-xs text-slate-600">{PAYMENT_METHOD_LABELS[row.method]}</span> },
    {
      key: 'dueDate',
      header: 'Vencimento',
      render: (row) => (
        <div>
          <p className="text-xs whitespace-nowrap text-slate-600">{formatDate(row.dueDate)}</p>
          {row.paidAt && <p className="text-[11px] whitespace-nowrap text-emerald-600">Pago em {formatDate(row.paidAt)}</p>}
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (row) => <PaymentStatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Checkout',
      align: 'right',
      render: (row) =>
        row.status === 'pending' && row.method === 'pix' ? (
          <Button variant="outline" size="sm" leftIcon={<QrCode className="h-3.5 w-3.5 text-[#009ee3]" />} onClick={() => openMercadoPagoForCurrent(row)}>
            Pagar PIX
          </Button>
        ) : row.gateway === 'mercadopago' ? (
          <span className="text-[11px] font-semibold text-[#007eb5]">Mercado Pago</span>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
  ]

  return (
    <div>
      <PageHeader
        eyebrow="Minha conta"
        title="Assinatura e pagamentos"
        subtitle={
          holderType === 'company' && company
            ? `Plano, consumo de limites e histórico financeiro de ${company.name}.`
            : 'Gerencie seu plano, acompanhe suas faturas e escolha a melhor forma de pagamento.'
        }
        actions={
          <>
            {subscription.amount > 0 && !isCanceled && (
              <Button
                variant="primary"
                className="bg-[#009ee3] hover:bg-[#0089c7]"
                leftIcon={<ShieldCheck className="h-4 w-4" />}
                onClick={() => openMercadoPagoForCurrent()}
              >
                Pagar com Mercado Pago
              </Button>
            )}
            <Button variant="outline" leftIcon={<Receipt className="h-4 w-4" />} onClick={() => setInvoiceOpen(true)} disabled={isCanceled}>
              Gerar cobrança
            </Button>
            <Button variant="accent" leftIcon={<Sparkles className="h-4 w-4" />} onClick={() => setTab('plans')}>
              Alterar plano
            </Button>
          </>
        }
      />

      <Tabs
        className="mb-5 w-fit"
        value={tab}
        onChange={(id) => setTab(id as typeof tab)}
        items={[
          { id: 'overview', label: 'Visão geral', icon: <Wallet className="h-4 w-4" /> },
          { id: 'plans', label: 'Planos disponíveis', icon: <CreditCard className="h-4 w-4" /> },
          { id: 'payments', label: 'Pagamentos', icon: <Receipt className="h-4 w-4" />, count: payments.length },
        ]}
      />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-3">
            <section className="card relative overflow-hidden p-5 lg:col-span-2">
              <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-accent-100/60 blur-2xl" />
              <div className="relative flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold tracking-[0.14em] text-slate-400 uppercase">Plano atual</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-2xl font-extrabold text-navy-900">{subscription.planName}</h2>
                    {plan?.highlighted && (
                      <Badge tone="orange">
                        <Star className="h-3 w-3 fill-current" /> Mais popular
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1.5 max-w-lg text-sm text-slate-500">{plan?.description}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <SubscriptionStatusBadge status={subscription.status} />
                    <Badge tone="slate">{BILLING_CYCLE_LABELS[subscription.cycle]}</Badge>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-display text-3xl leading-none font-extrabold text-navy-900">
                    {subscription.amount === 0 ? 'Grátis' : formatCurrency(subscription.amount)}
                    {subscription.amount > 0 && <span className="text-sm font-semibold text-slate-400">/{subscription.cycle === 'yearly' ? 'ano' : 'mês'}</span>}
                  </p>
                  {subscription.status !== 'canceled' && (
                    <p className="mt-1.5 text-xs text-slate-500">
                      {subscription.daysToRenew < 0 ? (
                        <span className="font-semibold text-red-600">Vencida há {Math.abs(subscription.daysToRenew)} dias</span>
                      ) : subscription.status === 'trial' ? (
                        <span className="font-semibold text-sky-600">Teste termina em {trialDaysLeft} dia(s)</span>
                      ) : (
                        <>
                          Renova em <strong className="text-navy-800">{formatDate(subscription.renewsAt)}</strong>
                        </>
                      )}
                    </p>
                  )}
                </div>
              </div>

              {(subscription.status === 'past_due' || subscription.status === 'trial') && (
                <div className={`relative mt-4 flex items-start gap-3 rounded-xl px-4 py-3 text-sm ${subscription.status === 'past_due' ? 'bg-red-50 text-red-800' : 'bg-sky-50 text-sky-800'}`}>
                  <Sparkles className="mt-0.5 h-4.5 w-4.5 shrink-0" />
                  <p>
                    {subscription.status === 'past_due'
                      ? 'Sua assinatura está vencida. Gere uma nova cobrança e regularize o pagamento para manter os recursos premium.'
                      : `Você está no período de teste gratuito. Ao final, a assinatura será cobrada no valor de ${formatCurrency(subscription.amount)} (${BILLING_CYCLE_LABELS[subscription.cycle].toLowerCase()}).`}
                  </p>
                </div>
              )}

              {isCanceled ? (
                <div className="relative mt-5 flex flex-wrap items-center gap-3">
                  <p className="text-sm text-slate-500">Esta assinatura está cancelada. Escolha um plano para reativá-la.</p>
                  <Button variant="accent" size="sm" onClick={() => setTab('plans')}>
                    Ver planos
                  </Button>
                </div>
              ) : (
                <div className="relative mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  {subscription.amount > 0 && (
                    <Button
                      variant="primary"
                      size="sm"
                      className="bg-[#009ee3] hover:bg-[#0089c7]"
                      onClick={() => openMercadoPagoForCurrent()}
                      leftIcon={<ShieldCheck className="h-4 w-4" />}
                    >
                      Pagar com Mercado Pago (PIX / Cartão 1x)
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => setTab('plans')} leftIcon={<CreditCard className="h-4 w-4" />}>
                    Fazer upgrade ou downgrade
                  </Button>
                  <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setCancelOpen(true)} leftIcon={<X className="h-4 w-4" />}>
                    Cancelar assinatura
                  </Button>
                </div>
              )}
            </section>

            <section className="card p-5">
              <h3 className="section-title mb-3">Limites do plano</h3>
              <dl className="space-y-3.5 text-sm">
                <div className="flex items-center justify-between border-b border-dashed border-line pb-3">
                  <dt className="text-slate-500">Usuários incluídos</dt>
                  <dd className="font-bold text-navy-900">
                    {quota && holderType === 'company' ? `${quota.usersUsed} / ${quota.userLimit}` : (plan?.users ?? '—')}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-dashed border-line pb-3">
                  <dt className="text-slate-500">Limite de imóveis</dt>
                  <dd className="font-bold text-navy-900">
                    {plan
                      ? plan.propertyLimit === 0
                        ? `${quota?.propertiesUsed ?? 0} (Ilimitado)`
                        : `${quota?.propertiesUsed ?? 0} / ${plan.propertyLimit}`
                      : '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-dashed border-line pb-3">
                  <dt className="text-slate-500">Limite de fotos por imóvel</dt>
                  <dd className="font-bold text-navy-900">{plan ? `${plan.photoLimit || 3} foto(s)` : '—'}</dd>
                </div>
                <div className="flex items-center justify-between border-b border-dashed border-line pb-3">
                  <dt className="text-slate-500">Início da assinatura</dt>
                  <dd className="font-semibold text-navy-900">{formatDate(subscription.startedAt)}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Total já pago</dt>
                  <dd className="font-bold text-navy-900">{formatCurrency(paidTotal, true)}</dd>
                </div>
              </dl>
              <div className="mt-4 rounded-xl bg-sky-50/80 px-3.5 py-3 text-xs leading-relaxed text-sky-900">
                <strong>Checkout Mercado Pago:</strong> pague sua assinatura com <strong>PIX</strong> ou <strong>Cartão de crédito à vista (1x)</strong> diretamente no painel.
              </div>
            </section>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="card p-5">
              <h3 className="section-title mb-3">Recursos incluídos</h3>
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {(plan?.features ?? []).map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-[13px] text-navy-800">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    {feature}
                  </li>
                ))}
                {(plan?.features ?? []).length === 0 && <li className="text-sm text-slate-500">Nenhum recurso detalhado para este plano.</li>}
              </ul>
            </section>

            <section className="card overflow-hidden">
              <div className="border-b border-line px-5 py-4">
                <h3 className="section-title">Histórico de assinaturas</h3>
                <p className="mt-0.5 text-xs text-slate-500">Planos utilizados anteriormente.</p>
              </div>
              {history.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">Sem histórico registrado.</p>
              ) : (
                <ul className="divide-y divide-line/70">
                  {history.map((h) => (
                    <li key={h.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div>
                        <p className="text-sm font-semibold text-navy-900">{h.planName}</p>
                        <p className="text-xs text-slate-500">
                          {formatDate(h.startedAt)} — {BILLING_CYCLE_LABELS[h.cycle]}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-navy-900">{h.amount === 0 ? 'Grátis' : formatCurrency(h.amount)}</p>
                        <SubscriptionStatusBadge status={h.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {pendingPayments.length > 0 && (
            <section className="card flex flex-col gap-3 border-amber-200 bg-amber-50/50 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <Receipt className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-navy-900">
                    Você possui {pendingPayments.length} cobrança{pendingPayments.length === 1 ? '' : 's'} em aberto
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    {pendingPayments
                      .slice(0, 2)
                      .map((p) => `${p.invoiceNumber} — ${formatCurrency(p.amount, true)} (${formatDate(p.dueDate)})`)
                      .join(' · ')}
                    . A confirmação é feita pelo administrador master na tela de Pagamentos.
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setTab('payments')}>
                Ver pagamentos
              </Button>
            </section>
          )}
        </div>
      )}

      {tab === 'plans' && (
        <div>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500">
              Escolha o plano ideal. A troca é imediata e o novo valor passa a valer para as próximas cobranças. Você está no plano{' '}
              <strong className="text-navy-900">{subscription.planName}</strong>.
            </p>
            <div className="flex w-fit rounded-xl bg-slate-100 p-1">
              {(['monthly', 'yearly'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCycle(c)}
                  className={cn('rounded-lg px-3.5 py-2 text-[13px] font-semibold transition', cycle === c ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-navy-800')}
                >
                  {BILLING_CYCLE_LABELS[c]}
                  {c === 'yearly' && <span className="ml-1.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">2 meses grátis</span>}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {activePlans.map((p) => {
              const isCurrent = p.id === subscription.planId && !isCanceled
              const price = cycle === 'yearly' ? p.priceYearly : p.priceMonthly
              return (
                <article
                  key={p.id}
                  className={cn(
                    'relative flex flex-col rounded-2xl border bg-white p-5 shadow-card transition',
                    isCurrent ? 'border-navy-900 ring-2 ring-navy-900/10' : p.highlighted ? 'border-accent-400 ring-2 ring-accent-500/15' : 'border-line',
                  )}
                >
                  {p.highlighted && !isCurrent && (
                    <span className="absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-accent-500 px-3 py-1 text-[10px] font-bold tracking-wide text-white uppercase shadow-sm">
                      <Star className="h-3 w-3 fill-current" /> Mais popular
                    </span>
                  )}
                  {isCurrent && (
                    <span className="absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-navy-900 px-3 py-1 text-[10px] font-bold tracking-wide text-white uppercase shadow-sm">
                      <CircleCheckBig className="h-3 w-3" /> Plano atual
                    </span>
                  )}
                  <h3 className="font-display text-lg font-extrabold text-navy-900">{p.name}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-slate-500">{p.description}</p>
                  <p className="mt-4 font-display text-3xl leading-none font-extrabold text-navy-900">
                    {price === 0 ? 'Grátis' : formatCurrency(price)}
                    {price > 0 && <span className="text-sm font-semibold text-slate-400">/{cycle === 'yearly' ? 'ano' : 'mês'}</span>}
                  </p>
                  {cycle === 'yearly' && p.priceMonthly > 0 && (
                    <p className="mt-1.5 text-[11px] font-medium text-emerald-600">Equivale a {formatCurrency(Math.round(p.priceYearly / 12))}/mês</p>
                  )}
                  <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl bg-navy-50/70 px-2.5 py-2.5">
                      <dt className="text-slate-500">Usuários</dt>
                      <dd className="mt-0.5 font-bold text-navy-900">{p.users}</dd>
                    </div>
                    <div className="rounded-xl bg-navy-50/70 px-2.5 py-2.5">
                      <dt className="text-slate-500">Imóveis</dt>
                      <dd className="mt-0.5 font-bold text-navy-900">{p.propertyLimit === 0 ? 'Ilimitados' : p.propertyLimit}</dd>
                    </div>
                    <div className="rounded-xl bg-navy-50/70 px-2.5 py-2.5">
                      <dt className="text-slate-500">Fotos/imóvel</dt>
                      <dd className="mt-0.5 font-bold text-navy-900">{p.photoLimit || 3}</dd>
                    </div>
                  </dl>
                  <ul className="mt-4 flex-1 space-y-2">
                    {p.features.slice(0, 5).map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-[13px] text-navy-800">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="mt-5 w-full"
                    variant={isCurrent ? 'outline' : p.highlighted ? 'accent' : 'primary'}
                    disabled={isCurrent}
                    loading={busyPlanId === p.id}
                    onClick={() => setConfirmPlan(p)}
                  >
                    {isCurrent ? 'Plano atual' : p.id === subscription.planId ? 'Reativar plano' : `Escolher ${p.name}`}
                  </Button>
                </article>
              )
            })}
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">Histórico de faturas da sua assinatura. Pagamentos via Mercado Pago são liberados automaticamente após confirmação.</p>
            <div className="flex flex-wrap gap-2">
              {subscription.amount > 0 && !isCanceled && (
                <Button
                  variant="primary"
                  size="sm"
                  className="bg-[#009ee3] hover:bg-[#0089c7]"
                  leftIcon={<ShieldCheck className="h-4 w-4" />}
                  onClick={() => openMercadoPagoForCurrent()}
                >
                  Pagar com Mercado Pago
                </Button>
              )}
              <Button variant="outline" size="sm" leftIcon={<Receipt className="h-4 w-4" />} onClick={() => setInvoiceOpen(true)} disabled={isCanceled}>
                Gerar nova cobrança
              </Button>
            </div>
          </div>
          <DataTable
            columns={paymentColumns}
            data={payments}
            rowKey={(row) => row.id}
            empty={
              <EmptyState
                icon={<Receipt className="h-7 w-7" />}
                title="Nenhuma fatura emitida"
                description="Gere uma cobrança para simular o pagamento da sua assinatura."
                action={
                  <Button variant="accent" leftIcon={<Receipt className="h-4 w-4" />} onClick={() => setInvoiceOpen(true)} disabled={isCanceled}>
                    Gerar cobrança
                  </Button>
                }
              />
            }
          />
        </div>
      )}

      {/* Modal: confirmar troca de plano */}
      <Modal
        open={Boolean(confirmPlan)}
        onClose={() => setConfirmPlan(null)}
        size="md"
        title={confirmPlan ? `${confirmPlan.id === subscription.planId ? 'Reativar' : 'Alterar para'} o plano ${confirmPlan.name}` : 'Alterar plano'}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmPlan(null)} disabled={busyPlanId !== null}>
              Cancelar
            </Button>
            {confirmPlan && (cycle === 'yearly' ? confirmPlan.priceYearly : confirmPlan.priceMonthly) > 0 ? (
              <Button
                variant="primary"
                className="bg-[#009ee3] hover:bg-[#0089c7]"
                leftIcon={<ShieldCheck className="h-4 w-4" />}
                onClick={() => openMercadoPagoForPlan(confirmPlan)}
              >
                Pagar com Mercado Pago
              </Button>
            ) : (
              <Button variant="accent" loading={busyPlanId !== null} onClick={() => void handleChangePlan()}>
                Confirmar alteração
              </Button>
            )}
          </>
        }
      >
        {confirmPlan && (
          <div className="space-y-4 text-sm">
            <p className="leading-relaxed text-slate-600">
              Sua assinatura passará do plano <strong className="text-navy-900">{subscription.planName}</strong> para{' '}
              <strong className="text-navy-900">{confirmPlan.name}</strong> no ciclo <strong className="text-navy-900">{BILLING_CYCLE_LABELS[cycle].toLowerCase()}</strong>.
            </p>
            <div className="rounded-xl bg-navy-50/70 px-4 py-3.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Novo valor</span>
                <span className="font-display text-2xl font-extrabold text-navy-900">
                  {(cycle === 'yearly' ? confirmPlan.priceYearly : confirmPlan.priceMonthly) === 0
                    ? 'Grátis'
                    : formatCurrency(cycle === 'yearly' ? confirmPlan.priceYearly : confirmPlan.priceMonthly)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs">
                <span className="text-slate-500">Renovação prevista</span>
                <span className="font-semibold text-navy-800">{formatDate(new Date(Date.now() + (cycle === 'yearly' ? 365 : 30) * 86400000).toISOString())}</span>
              </div>
            </div>
            {confirmPlan.id === subscription.planId && (
              <p className="rounded-xl bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
                Ao confirmar, sua assinatura cancelada será reativada com os mesmos recursos do plano {confirmPlan.name}.
              </p>
            )}
            <p className="text-xs leading-relaxed text-slate-500">
              {(cycle === 'yearly' ? confirmPlan.priceYearly : confirmPlan.priceMonthly) > 0
                ? 'Na próxima tela você escolherá entre PIX ou Cartão de crédito à vista (1x) no checkout do Mercado Pago.'
                : 'Plano gratuito: a alteração será aplicada imediatamente sem cobrança.'}
            </p>
          </div>
        )}
      </Modal>

      {/* Modal: gerar cobrança */}
      <Modal
        open={invoiceOpen}
        onClose={() => setInvoiceOpen(false)}
        size="md"
        title="Gerar cobrança"
        description="Escolha a forma de pagamento para simular uma nova fatura da assinatura."
        footer={
          <>
            <Button variant="outline" onClick={() => setInvoiceOpen(false)} disabled={invoiceBusy}>
              Cancelar
            </Button>
            <Button variant="accent" loading={invoiceBusy} onClick={() => void handleGenerateInvoice()} leftIcon={<Receipt className="h-4 w-4" />}>
              Gerar cobrança de {formatCurrency(subscription.amount, true)}
            </Button>
          </>
        }
      >
        <div className="space-y-2.5">
          {METHOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setInvoiceMethod(opt.value)}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left transition',
                invoiceMethod === opt.value ? 'border-navy-900 bg-navy-50/70 ring-2 ring-navy-900/10' : 'border-line bg-white hover:border-navy-300',
              )}
            >
              <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', invoiceMethod === opt.value ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-300')}>
                {invoiceMethod === opt.value && <Check className="h-3 w-3" />}
              </span>
              <span>
                <span className="block text-sm font-bold text-navy-900">{opt.label}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{opt.description}</span>
              </span>
            </button>
          ))}
          <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500">
            A cobrança será registrada com vencimento em 3 dias. A confirmação do pagamento é feita pelo administrador master na tela{' '}
            <strong className="text-navy-800">Pagamentos</strong>, ativando ou renovando a assinatura automaticamente.
          </div>
        </div>
      </Modal>

      <MercadoPagoCheckoutModal
        open={mpCheckoutOpen}
        onClose={() => {
          setMpCheckoutOpen(false)
          setMpTarget(null)
        }}
        subscriptionId={subscription.id}
        planId={mpTarget?.planId ?? subscription.planId}
        planName={mpTarget?.planName ?? subscription.planName}
        cycle={mpTarget?.cycle ?? subscription.cycle}
        amount={mpTarget?.amount ?? subscription.amount}
        defaultPayerName={holderType === 'company' && company ? company.name : (session?.name ?? '')}
        defaultPayerEmail={holderType === 'company' && company ? company.email : (session?.email ?? '')}
        defaultPayerDocument={holderType === 'company' && company ? company.cnpj : ''}
        existingPixPayment={mpTarget?.existingPixPayment ?? null}
        onPaid={() => reload()}
      />

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleCancel}
        loading={cancelBusy}
        title="Cancelar assinatura"
        message={`Tem certeza que deseja cancelar a assinatura do plano ${subscription.planName}? Você continuará com acesso à conta, mas poderá reativar o plano quando quiser.`}
        confirmLabel="Cancelar assinatura"
        cancelLabel="Manter assinatura"
      />

      <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
        <Sparkles className="h-3.5 w-3.5" /> Datas de renovação e pagamentos são simuladas com base no período de demonstração ({formatDateTime('2026-12-16T12:00:00')}).
      </p>
    </div>
  )
}
