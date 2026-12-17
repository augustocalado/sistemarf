import { useEffect, useMemo, useState } from 'react'
import { CircleCheckBig, Clock, Download, Receipt, Search, TriangleExclamationPoint, Wallet } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Feedback'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader, StatCard } from '@/components/ui/Misc'
import { PaymentStatusBadge } from '@/components/ui/StatusBadges'
import { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { subscriptionService } from '@/services/subscriptions/subscriptionService'
import type { Payment, PaymentMethod, PaymentStatus } from '@/types'
import { downloadCsv } from '@/utils/export'
import { formatCurrency, formatDate } from '@/utils/format'

const METHOD_TONE: Record<PaymentMethod, 'green' | 'navy' | 'orange'> = {
  pix: 'green',
  credit_card: 'navy',
  boleto: 'orange',
}

export function PaymentsPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [status, setStatus] = useState<PaymentStatus | ''>('')
  const [method, setMethod] = useState<PaymentMethod | ''>('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [confirming, setConfirming] = useState<Payment | null>(null)
  const [busy, setBusy] = useState(false)

  const { data: allPayments } = useQuery(() => subscriptionService.listAllPayments(), [])
  const { data: result, loading, reload } = useQuery(
    () =>
      subscriptionService.listPayments({
        search: debouncedSearch || undefined,
        status: status || undefined,
        method: method || undefined,
        page,
        pageSize,
        sortBy: 'dueDate',
        sortDir: 'desc',
      }),
    [debouncedSearch, status, method, page, pageSize],
  )

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, status, method])

  const stats = useMemo(() => {
    const list = allPayments ?? []
    const paid = list.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0)
    const pending = list.filter((p) => p.status === 'pending')
    return {
      paid,
      paidCount: list.filter((p) => p.status === 'paid').length,
      pending: pending.reduce((sum, p) => sum + p.amount, 0),
      pendingCount: pending.length,
      failedCount: list.filter((p) => p.status === 'failed').length,
    }
  }, [allPayments])

  const confirmPayment = async () => {
    if (!session || !confirming) return
    setBusy(true)
    try {
      await subscriptionService.confirmPayment(confirming.id, session)
      toast.success(`Pagamento ${confirming.invoiceNumber} confirmado. A assinatura vinculada foi ativada.`)
      setConfirming(null)
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível confirmar o pagamento.')
    } finally {
      setBusy(false)
    }
  }

  const exportCsv = () => {
    const rows = (result?.data ?? []).map((p) => ({
      Fatura: p.invoiceNumber,
      Titular: p.holderName,
      Descricao: p.description,
      Valor: p.amount,
      Metodo: PAYMENT_METHOD_LABELS[p.method],
      Vencimento: formatDate(p.dueDate),
      Pagamento: p.paidAt ? formatDate(p.paidAt) : '',
      Status: PAYMENT_STATUS_LABELS[p.status],
    }))
    if (rows.length === 0) {
      toast.warning('Não há pagamentos para exportar com os filtros atuais.')
      return
    }
    downloadCsv('pagamentos_sistemafr.csv', rows, [
      { key: 'Fatura', label: 'Fatura' },
      { key: 'Titular', label: 'Titular' },
      { key: 'Descricao', label: 'Descrição' },
      { key: 'Valor', label: 'Valor (R$)' },
      { key: 'Metodo', label: 'Método' },
      { key: 'Vencimento', label: 'Vencimento' },
      { key: 'Pagamento', label: 'Pago em' },
      { key: 'Status', label: 'Status' },
    ])
    toast.success(`${rows.length} pagamento(s) exportado(s) para CSV.`)
  }

  const columns: Column<Payment>[] = [
    {
      key: 'invoiceNumber',
      header: 'Fatura',
      render: (row) => (
        <div className="min-w-0">
          <p className="font-mono text-[13px] font-bold text-navy-900">{row.invoiceNumber}</p>
          <p className="line-clamp-1 max-w-[260px] text-xs text-slate-500" title={row.description}>
            {row.description}
          </p>
        </div>
      ),
    },
    {
      key: 'holderName',
      header: 'Titular',
      hideOnMobile: true,
      render: (row) => <span className="text-[13px] font-medium text-navy-800">{row.holderName}</span>,
    },
    { key: 'amount', header: 'Valor', align: 'right', render: (row) => <span className="text-[13px] font-bold whitespace-nowrap text-navy-900">{formatCurrency(row.amount, true)}</span> },
    { key: 'method', header: 'Método', hideOnMobile: true, render: (row) => <Badge tone={METHOD_TONE[row.method]}>{PAYMENT_METHOD_LABELS[row.method]}</Badge> },
    {
      key: 'dueDate',
      header: 'Vencimento',
      hideOnMobile: true,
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
      header: 'Ações',
      align: 'right',
      render: (row) =>
        row.status === 'pending' || row.status === 'failed' ? (
          <Button variant="outline" size="sm" leftIcon={<CircleCheckBig className="h-3.5 w-3.5" />} onClick={() => setConfirming(row)}>
            Confirmar
          </Button>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
  ]

  const hasFilters = Boolean(debouncedSearch || status || method)

  return (
    <div>
      <PageHeader
        eyebrow="Financeiro"
        title="Pagamentos"
        subtitle="Histórico de cobranças simuladas das assinaturas. Nenhum gateway real está conectado: a confirmação é feita manualmente para demonstrar o fluxo."
        actions={
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={exportCsv}>
            Exportar CSV
          </Button>
        }
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total recebido" value={formatCurrency(stats.paid)} icon={<CircleCheckBig className="h-5 w-5" />} tone="green" hint={`${stats.paidCount} pagamentos confirmados`} />
        <StatCard label="A receber (pendentes)" value={formatCurrency(stats.pending)} icon={<Clock className="h-5 w-5" />} tone="orange" hint={`${stats.pendingCount} cobranças em aberto`} />
        <StatCard label="Falhas de cobrança" value={stats.failedCount} icon={<TriangleExclamationPoint className="h-5 w-5" />} tone="red" hint="Pagamentos recusados" />
        <StatCard label="Ticket médio" value={formatCurrency(stats.paidCount ? stats.paid / stats.paidCount : 0)} icon={<Wallet className="h-5 w-5" />} tone="navy" hint="Média dos pagamentos confirmados" />
      </div>

      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative sm:col-span-2 lg:col-span-5">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por fatura, titular ou descrição..." className="field-input pl-10" aria-label="Buscar pagamentos" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as PaymentStatus | '')} className="field-input lg:col-span-3" aria-label="Filtrar por status">
          <option value="">Todos os status</option>
          {Object.entries(PAYMENT_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod | '')} className="field-input lg:col-span-2" aria-label="Filtrar por método">
          <option value="">Todos os métodos</option>
          {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="lg:col-span-2"
            onClick={() => {
              setSearch('')
              setStatus('')
              setMethod('')
            }}
          >
            Limpar filtros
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
            icon={<Receipt className="h-7 w-7" />}
            title="Nenhum pagamento encontrado"
            description={hasFilters ? 'Ajuste os filtros para localizar a cobrança desejada.' : 'As cobranças geradas para as assinaturas aparecerão aqui.'}
            action={
              hasFilters ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('')
                    setStatus('')
                    setMethod('')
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
              itemLabel="pagamentos"
            />
          ) : undefined
        }
      />

      <ConfirmDialog
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        onConfirm={confirmPayment}
        loading={busy}
        tone="primary"
        title="Confirmar pagamento"
        message={
          confirming
            ? `Confirme o recebimento de ${formatCurrency(confirming.amount, true)} referente à fatura ${confirming.invoiceNumber} (${confirming.holderName}). A assinatura vinculada será ativada ou renovada por mais um ciclo.`
            : ''
        }
        confirmLabel="Confirmar pagamento"
      />
      <p className="mt-4 text-center text-[11px] text-slate-400">
        Simulação de cobrança — nenhum valor é efetivamente cobrado. Na etapa Supabase, este fluxo será conectado a um gateway de pagamentos.
      </p>
    </div>
  )
}
