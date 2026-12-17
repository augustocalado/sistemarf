import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BuildingComplex, CircleCheckBig, Pencil, Receipt, Search, UserRound, Wallet, X } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Feedback'
import { Select } from '@/components/ui/Field'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { PageHeader, StatCard } from '@/components/ui/Misc'
import { SubscriptionStatusBadge } from '@/components/ui/StatusBadges'
import { BILLING_CYCLE_LABELS, SUBSCRIPTION_STATUS_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { subscriptionService, type SubscriptionView } from '@/services/subscriptions/subscriptionService'
import type { BillingCycle, SubscriptionStatus } from '@/types'
import { formatCurrency, formatDate } from '@/utils/format'

export function SubscriptionsPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [status, setStatus] = useState<SubscriptionStatus | ''>('')
  const [planId, setPlanId] = useState('')
  const [holderType, setHolderType] = useState<'' | 'user' | 'company'>('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [changing, setChanging] = useState<SubscriptionView | null>(null)
  const [nextPlanId, setNextPlanId] = useState('')
  const [nextCycle, setNextCycle] = useState<BillingCycle>('monthly')
  const [busy, setBusy] = useState(false)
  const [canceling, setCanceling] = useState<SubscriptionView | null>(null)

  const { data: plans } = useQuery(() => repositories.plans.list(), [])
  const { data: allSubs } = useQuery(() => subscriptionService.listAllSubscriptions(), [])

  const { data: result, loading, reload } = useQuery(
    () =>
      subscriptionService.listSubscriptions({
        search: debouncedSearch || undefined,
        status: status || undefined,
        planId: planId || undefined,
        holderType: holderType || undefined,
        page,
        pageSize,
        sortBy: 'createdAt',
        sortDir: 'desc',
      }),
    [debouncedSearch, status, planId, holderType, page, pageSize],
  )

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, status, planId, holderType])

  const stats = useMemo(() => {
    const subs = allSubs ?? []
    const mrr = subs
      .filter((s) => s.status === 'active')
      .reduce((sum, s) => sum + (s.cycle === 'yearly' ? s.amount / 12 : s.amount), 0)
    return {
      active: subs.filter((s) => s.status === 'active').length,
      trial: subs.filter((s) => s.status === 'trial').length,
      pastDue: subs.filter((s) => s.status === 'past_due').length,
      canceled: subs.filter((s) => s.status === 'canceled').length,
      mrr: Math.round(mrr),
    }
  }, [allSubs])

  const planOptions = useMemo(() => (plans ?? []).map((p) => ({ value: p.id, label: p.name })), [plans])

  const openChange = (row: SubscriptionView) => {
    setChanging(row)
    setNextPlanId(row.planId)
    setNextCycle(row.cycle)
  }

  const estimatedAmount = useMemo(() => {
    const plan = (plans ?? []).find((p) => p.id === nextPlanId)
    if (!plan) return 0
    return nextCycle === 'yearly' ? plan.priceYearly : plan.priceMonthly
  }, [plans, nextPlanId, nextCycle])

  const confirmChange = async () => {
    if (!session || !changing) return
    setBusy(true)
    try {
      await subscriptionService.changePlan(changing.id, nextPlanId, nextCycle, session)
      toast.success(`Assinatura de ${changing.holderName} alterada para o plano ${plans?.find((p) => p.id === nextPlanId)?.name ?? ''}.`)
      setChanging(null)
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível alterar a assinatura.')
    } finally {
      setBusy(false)
    }
  }

  const changeStatus = async (row: SubscriptionView, next: SubscriptionStatus) => {
    if (!session) return
    try {
      await subscriptionService.setStatus(row.id, next, session)
      toast.success(`Assinatura de ${row.holderName} marcada como ${SUBSCRIPTION_STATUS_LABELS[next].toLowerCase()}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível alterar o status.')
    }
  }

  const confirmCancel = async () => {
    if (!session || !canceling) return
    setBusy(true)
    try {
      await subscriptionService.cancel(canceling.id, session)
      toast.success(`Assinatura de ${canceling.holderName} cancelada.`)
      setCanceling(null)
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível cancelar a assinatura.')
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<SubscriptionView>[] = [
    {
      key: 'holderName',
      header: 'Titular',
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${row.holderType === 'company' ? 'bg-emerald-50 text-emerald-600' : 'bg-accent-50 text-accent-600'}`}>
            {row.holderType === 'company' ? <BuildingComplex className="h-5 w-5" /> : <UserRound className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-navy-900">{row.holderName}</p>
            <p className="truncate text-xs text-slate-500">{row.holderEmail}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'planName',
      header: 'Plano',
      render: (row) => (
        <div className="space-y-1">
          <Badge tone="navy">{row.planName}</Badge>
          <p className="text-[11px] text-slate-400">{row.holderType === 'company' ? 'Imobiliária' : 'Corretor'}</p>
        </div>
      ),
    },
    { key: 'cycle', header: 'Ciclo', hideOnMobile: true, render: (row) => <span className="text-xs text-slate-600">{BILLING_CYCLE_LABELS[row.cycle]}</span> },
    { key: 'amount', header: 'Valor', render: (row) => <span className="text-[13px] font-semibold whitespace-nowrap text-navy-900">{formatCurrency(row.amount)}</span> },
    { key: 'status', header: 'Status', render: (row) => <SubscriptionStatusBadge status={row.status} /> },
    {
      key: 'renewsAt',
      header: 'Renovação',
      hideOnMobile: true,
      render: (row) => {
        const overdue = row.status !== 'canceled' && row.daysToRenew < 0
        const soon = row.status !== 'canceled' && row.daysToRenew >= 0 && row.daysToRenew <= 7
        return (
          <div>
            <p className="text-xs whitespace-nowrap text-slate-600">{formatDate(row.renewsAt)}</p>
            {row.status !== 'canceled' && (
              <p className={`text-[11px] font-medium ${overdue ? 'text-red-600' : soon ? 'text-amber-600' : 'text-slate-400'}`}>
                {overdue ? `Vencida há ${Math.abs(row.daysToRenew)} dias` : row.daysToRenew === 0 ? 'Renova hoje' : `Em ${row.daysToRenew} dias`}
              </p>
            )}
          </div>
        )
      },
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          {row.status !== 'active' && row.status !== 'canceled' && (
            <button
              type="button"
              onClick={() => void changeStatus(row, 'active')}
              title="Ativar assinatura"
              aria-label={`Ativar assinatura de ${row.holderName}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-emerald-50 hover:text-emerald-600"
            >
              <CircleCheckBig className="h-4 w-4" />
            </button>
          )}
          {row.status === 'active' && (
            <button
              type="button"
              onClick={() => void changeStatus(row, 'past_due')}
              title="Marcar como vencida"
              aria-label={`Marcar assinatura de ${row.holderName} como vencida`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-amber-50 hover:text-amber-600"
            >
              <Wallet className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => openChange(row)}
            title="Alterar plano ou ciclo"
            aria-label={`Alterar plano de ${row.holderName}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
          >
            <Pencil className="h-4 w-4" />
          </button>
          {row.status !== 'canceled' && (
            <button
              type="button"
              onClick={() => setCanceling(row)}
              title="Cancelar assinatura"
              aria-label={`Cancelar assinatura de ${row.holderName}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ]

  const hasFilters = Boolean(debouncedSearch || status || planId || holderType)

  return (
    <div>
      <PageHeader
        eyebrow="Financeiro"
        title="Assinaturas"
        subtitle="Acompanhe as assinaturas de corretores e imobiliárias, renovações, status e alterações de plano."
        actions={
          <Button variant="outline" leftIcon={<Receipt className="h-4 w-4" />} onClick={() => navigate('/master/pagamentos')}>
            Ver pagamentos
          </Button>
        }
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Assinaturas ativas" value={stats.active} icon={<CircleCheckBig className="h-5 w-5" />} tone="green" hint="Em dia e gerando receita" />
        <StatCard label="Em período de teste" value={stats.trial} icon={<Wallet className="h-5 w-5" />} tone="blue" hint="Convertem ao final do trial" />
        <StatCard label="Vencidas" value={stats.pastDue} icon={<Wallet className="h-5 w-5" />} tone="red" hint="Precisam de cobrança" />
        <StatCard label="Receita mensal recorrente" value={formatCurrency(stats.mrr)} icon={<Wallet className="h-5 w-5" />} tone="navy" hint="Anuais rateadas por mês" />
      </div>

      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative sm:col-span-2 lg:col-span-4">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por titular, e-mail ou plano..." className="field-input pl-10" aria-label="Buscar assinaturas" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as SubscriptionStatus | '')} className="field-input lg:col-span-2" aria-label="Filtrar por status">
          <option value="">Todos os status</option>
          {Object.entries(SUBSCRIPTION_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select value={planId} onChange={(e) => setPlanId(e.target.value)} className="field-input lg:col-span-3" aria-label="Filtrar por plano">
          <option value="">Todos os planos</option>
          {planOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select value={holderType} onChange={(e) => setHolderType(e.target.value as '' | 'user' | 'company')} className="field-input lg:col-span-2" aria-label="Filtrar por tipo de titular">
          <option value="">Todos os titulares</option>
          <option value="user">Corretores</option>
          <option value="company">Imobiliárias</option>
        </select>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="lg:col-span-1"
            onClick={() => {
              setSearch('')
              setStatus('')
              setPlanId('')
              setHolderType('')
            }}
          >
            Limpar
          </Button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={result?.data ?? []}
        rowKey={(row) => row.id}
        loading={loading}
        empty={
          <EmptyState
            icon={<Wallet className="h-7 w-7" />}
            title="Nenhuma assinatura encontrada"
            description={hasFilters ? 'Ajuste os filtros para localizar a assinatura desejada.' : 'As assinaturas aparecerão aqui quando corretores e imobiliárias forem cadastrados.'}
            action={
              hasFilters ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('')
                    setStatus('')
                    setPlanId('')
                    setHolderType('')
                  }}
                >
                  Limpar filtros
                </Button>
              ) : undefined
            }
          />
        }
        footer={
          result && result.total > 0 ? (
            <Pagination
              page={page}
              totalPages={Math.max(1, result.totalPages)}
              total={result.total}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setPage(1)
              }}
              itemLabel="assinaturas"
            />
          ) : undefined
        }
      />

      <Modal
        open={Boolean(changing)}
        onClose={() => setChanging(null)}
        size="md"
        title="Alterar plano da assinatura"
        description={changing ? `${changing.holderName} · atualmente no plano ${changing.planName}` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setChanging(null)} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="accent" loading={busy} onClick={() => void confirmChange()} disabled={!nextPlanId}>
              Confirmar alteração
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Novo plano"
            required
            value={nextPlanId}
            onChange={(e) => setNextPlanId(e.target.value)}
            options={(plans ?? []).map((p) => ({ value: p.id, label: `${p.name} — ${formatCurrency(nextCycle === 'yearly' ? p.priceYearly : p.priceMonthly)}${nextCycle === 'yearly' ? '/ano' : '/mês'}` }))}
          />
          <div>
            <span className="field-label">Ciclo de cobrança</span>
            <div className="grid grid-cols-2 gap-2.5">
              {(['monthly', 'yearly'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNextCycle(c)}
                  className={`rounded-xl border px-3.5 py-3 text-sm font-semibold transition ${
                    nextCycle === c ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-navy-800 hover:border-navy-300'
                  }`}
                >
                  {BILLING_CYCLE_LABELS[c]}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl bg-navy-50/70 px-4 py-3.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Novo valor da cobrança</span>
              <span className="font-display text-xl font-extrabold text-navy-900">{formatCurrency(estimatedAmount)}</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs">
              <span className="text-slate-500">Próxima renovação</span>
              <span className="font-semibold text-navy-800">{formatDate(new Date(Date.now() + (nextCycle === 'yearly' ? 365 : 30) * 86400000).toISOString())}</span>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            A alteração atualiza o plano do titular e o valor das próximas cobranças. Nenhum pagamento é processado nesta demonstração.
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(canceling)}
        onClose={() => setCanceling(null)}
        onConfirm={confirmCancel}
        loading={busy}
        title="Cancelar assinatura"
        message={`Tem certeza que deseja cancelar a assinatura de ${canceling?.holderName ?? ''}? O titular continuará com acesso, mas a assinatura ficará marcada como cancelada.`}
        confirmLabel="Cancelar assinatura"
        cancelLabel="Voltar"
      />
    </div>
  )
}
