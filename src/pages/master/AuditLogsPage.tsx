import { useEffect, useState } from 'react'
import { Download, ScrollText, Search } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/Misc'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { reportService } from '@/services/reports/reportService'
import type { AuditLog } from '@/types'
import { downloadCsv } from '@/utils/export'
import { formatDateTime } from '@/utils/format'

const ENTITY_LABELS: Record<string, string> = {
  users: 'Usuários',
  sessions: 'Sessões',
  companies: 'Imobiliárias',
  company_members: 'Equipe',
  properties: 'Imóveis',
  developments: 'Empreendimentos',
  builders: 'Construtoras',
  developers: 'Incorporadoras',
  plans: 'Planos',
  subscriptions: 'Assinaturas',
  payments: 'Pagamentos',
  property_imports: 'Importações',
  profiles: 'Perfis',
  settings: 'Configurações',
}

const ENTITY_TONES: Record<string, BadgeTone> = {
  users: 'navy',
  sessions: 'slate',
  companies: 'blue',
  company_members: 'blue',
  properties: 'orange',
  developments: 'orange',
  builders: 'orange',
  developers: 'orange',
  plans: 'purple',
  subscriptions: 'purple',
  payments: 'green',
  property_imports: 'navy',
  profiles: 'slate',
  settings: 'slate',
}

export function AuditLogsPage() {
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [entity, setEntity] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(12)

  const { data: result, loading } = useQuery(
    () =>
      reportService.getAuditLogs({
        search: debouncedSearch || undefined,
        entity: entity || undefined,
        page,
        pageSize,
        sortBy: 'createdAt',
        sortDir: 'desc',
      }),
    [debouncedSearch, entity, page, pageSize],
  )

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, entity])

  const exportCsv = () => {
    const rows = (result?.data ?? []).map((log) => ({
      DataHora: formatDateTime(log.createdAt),
      Usuario: log.userName,
      Acao: log.action,
      Entidade: ENTITY_LABELS[log.entity] ?? log.entity,
      Descricao: log.description,
      IP: log.ip,
    }))
    if (rows.length === 0) {
      toast.warning('Não há registros para exportar com os filtros atuais.')
      return
    }
    downloadCsv('logs_atividades_sistemafr.csv', rows, [
      { key: 'DataHora', label: 'Data / hora' },
      { key: 'Usuario', label: 'Usuário' },
      { key: 'Acao', label: 'Ação' },
      { key: 'Entidade', label: 'Entidade' },
      { key: 'Descricao', label: 'Descrição' },
      { key: 'IP', label: 'IP' },
    ])
    toast.success(`${rows.length} registro(s) exportado(s).`)
  }

  const columns: Column<AuditLog>[] = [
    {
      key: 'createdAt',
      header: 'Data / hora',
      render: (row) => <span className="text-xs font-medium whitespace-nowrap text-slate-600">{formatDateTime(row.createdAt)}</span>,
    },
    {
      key: 'userName',
      header: 'Usuário',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-navy-900">{row.userName}</p>
          <p className="font-mono text-[11px] text-slate-400">{row.ip}</p>
        </div>
      ),
    },
    {
      key: 'entity',
      header: 'Módulo',
      hideOnMobile: true,
      render: (row) => <Badge tone={ENTITY_TONES[row.entity] ?? 'slate'}>{ENTITY_LABELS[row.entity] ?? row.entity}</Badge>,
    },
    {
      key: 'description',
      header: 'Descrição',
      render: (row) => (
        <div className="min-w-0">
          <p className="text-[13px] leading-snug text-navy-800">{row.description}</p>
          <p className="mt-0.5 font-mono text-[10px] text-slate-400">{row.action}</p>
        </div>
      ),
    },
  ]

  const hasFilters = Boolean(debouncedSearch || entity)

  return (
    <div>
      <PageHeader
        eyebrow="Gestão"
        title="Logs de atividades"
        subtitle="Registro de auditoria de todas as ações relevantes realizadas na plataforma: acessos, cadastros, alterações de preço, importações e cobranças."
        actions={
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={exportCsv}>
            Exportar CSV
          </Button>
        }
      />

      <div className="card mb-4 flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por usuário, descrição ou ação..." className="field-input pl-10" aria-label="Buscar logs" />
        </div>
        <select value={entity} onChange={(e) => setEntity(e.target.value)} className="field-input md:w-52" aria-label="Filtrar por módulo">
          <option value="">Todos os módulos</option>
          {Object.entries(ENTITY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch('')
              setEntity('')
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
        dense
        empty={
          <EmptyState
            icon={<ScrollText className="h-7 w-7" />}
            title="Nenhum registro de atividade"
            description={hasFilters ? 'Nenhum log corresponde aos filtros aplicados.' : 'As ações realizadas na plataforma serão registradas aqui automaticamente.'}
            action={
              hasFilters ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('')
                    setEntity('')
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
              itemLabel="registros"
            />
          ) : undefined
        }
      />
    </div>
  )
}
