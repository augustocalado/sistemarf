import { useEffect, useMemo, useState } from 'react'
import { Eye, FileSpreadsheet, FileText, FileUp, Search, Upload } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { PageHeader, StatCard } from '@/components/ui/Misc'
import { ImportStatusBadge } from '@/components/ui/StatusBadges'
import { ImportWizard } from '@/components/imports/ImportWizard'
import { useAuth } from '@/contexts/AuthContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { importService } from '@/services/imports/importService'
import type { ImportStatus, PropertyImport } from '@/types'
import { formatDateTime } from '@/utils/format'

const FILE_ICON_TONE: Record<string, string> = {
  xlsx: 'bg-emerald-50 text-emerald-600',
  csv: 'bg-sky-50 text-sky-600',
  xml: 'bg-violet-50 text-violet-600',
  pdf: 'bg-red-50 text-red-600',
}

export function ImportsPage({ scope }: { scope: 'master' | 'company' | 'broker' }) {
  const { session } = useAuth()
  const [wizardOpen, setWizardOpen] = useState(false)
  const [wizardMode, setWizardMode] = useState<'default' | 'pdf'>('default')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [status, setStatus] = useState<ImportStatus | ''>('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [viewing, setViewing] = useState<PropertyImport | null>(null)

  const companyId = scope === 'company' ? (session?.companyId ?? '__none__') : undefined
  const userId = scope === 'broker' ? (session?.userId ?? '__none__') : undefined

  const { data: result, loading, reload } = useQuery(
    () =>
      importService.listImports({
        companyId,
        userId,
        search: debouncedSearch || undefined,
        status: status || undefined,
        page,
        pageSize,
        sortBy: 'createdAt',
        sortDir: 'desc',
      }),
    [companyId, userId, debouncedSearch, status, page, pageSize],
  )

  const { data: allImports } = useQuery(() => importService.listImports({ companyId, userId, pageSize: 500 }), [companyId, userId])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, status])

  const stats = useMemo(() => {
    const list = allImports?.data ?? []
    const completed = list.filter((i) => i.status === 'completed')
    return {
      count: list.length,
      importedRows: completed.reduce((sum, i) => sum + i.importedRows, 0),
      duplicateRows: completed.reduce((sum, i) => sum + i.duplicateRows, 0),
      invalidRows: completed.reduce((sum, i) => sum + i.invalidRows, 0),
    }
  }, [allImports])

  const columns: Column<PropertyImport>[] = [
    {
      key: 'fileName',
      header: 'Arquivo',
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${FILE_ICON_TONE[row.fileType] ?? 'bg-navy-50 text-navy-700'}`}>
            {row.fileType === 'xml' || row.fileType === 'pdf' ? <FileText className="h-5 w-5" /> : <FileSpreadsheet className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <p className="max-w-[240px] truncate font-semibold text-navy-900" title={row.fileName}>
              {row.fileName}
            </p>
            <p className="text-xs text-slate-500">
              {row.fileType.toUpperCase()} · {row.rows} linhas · {Object.keys(row.mapping).length} colunas mapeadas
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'importedRows',
      header: 'Resultado',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="green">{row.importedRows} importados</Badge>
          {row.duplicateRows > 0 && <Badge tone="amber">{row.duplicateRows} duplicados</Badge>}
          {row.invalidRows > 0 && <Badge tone="red">{row.invalidRows} inválidos</Badge>}
        </div>
      ),
    },
    { key: 'status', header: 'Status', hideOnMobile: true, render: (row) => <ImportStatusBadge status={row.status} /> },
    { key: 'userName', header: 'Responsável', hideOnMobile: true, render: (row) => <span className="text-xs text-slate-600">{row.userName}</span> },
    { key: 'createdAt', header: 'Data', render: (row) => <span className="text-xs whitespace-nowrap text-slate-500">{formatDateTime(row.createdAt)}</span> },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={() => setViewing(row)}
          title="Ver relatório da importação"
          aria-label={`Ver relatório da importação de ${row.fileName}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
        >
          <Eye className="h-4 w-4" />
        </button>
      ),
    },
  ]

  const hasFilters = Boolean(debouncedSearch || status)

  return (
    <div>
      <PageHeader
        eyebrow={scope === 'master' ? 'Catálogo' : 'Gestão'}
        title={scope === 'master' ? 'Importações de planilhas' : scope === 'broker' ? 'Importar tabelas e planilhas' : 'Importar planilha'}
        subtitle={
          scope === 'master'
            ? 'Histórico de importações realizadas pelas imobiliárias, corretores e pelo administrador. Envie planilhas ou PDFs de imóveis para conversão automática.'
            : scope === 'broker'
              ? 'Cadastre vários imóveis de uma vez enviando um PDF (convertido em planilha com fotos) ou uma tabela XLSX, CSV ou XML. Endereço, proprietário e contato do proprietário ficam visíveis apenas para você.'
              : 'Cadastre vários imóveis de uma vez enviando um PDF (convertido em planilha com fotos) ou uma planilha XLSX, CSV ou XML.'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              leftIcon={<FileText className="h-4 w-4" />}
              onClick={() => {
                setWizardMode('pdf')
                setWizardOpen(true)
              }}
            >
              Importar PDF
            </Button>
            <Button
              variant="accent"
              leftIcon={<Upload className="h-4 w-4" />}
              onClick={() => {
                setWizardMode('default')
                setWizardOpen(true)
              }}
            >
              {scope === 'broker' ? 'Importar tabela' : 'Nova importação'}
            </Button>
          </div>
        }
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Importações realizadas" value={stats.count} icon={<FileUp className="h-5 w-5" />} tone="navy" hint="Arquivos processados" />
        <StatCard label="Imóveis importados" value={stats.importedRows} icon={<FileSpreadsheet className="h-5 w-5" />} tone="green" hint="Total criado via planilha" />
        <StatCard label="Duplicados ignorados" value={stats.duplicateRows} icon={<FileSpreadsheet className="h-5 w-5" />} tone="orange" hint="Códigos já existentes" />
        <StatCard label="Linhas com erro" value={stats.invalidRows} icon={<FileSpreadsheet className="h-5 w-5" />} tone="red" hint="Rejeitadas na validação" />
      </div>

      <div className="card mb-4 flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome do arquivo ou responsável..." className="field-input pl-10" aria-label="Buscar importações" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as ImportStatus | '')} className="field-input md:w-48" aria-label="Filtrar por status">
          <option value="">Todos os status</option>
          <option value="completed">Concluídas</option>
          <option value="processing">Processando</option>
          <option value="failed">Com falha</option>
        </select>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch('')
              setStatus('')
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
            icon={<FileSpreadsheet className="h-7 w-7" />}
            title={hasFilters ? 'Nenhuma importação encontrada' : 'Nenhuma planilha importada ainda'}
            description={
              hasFilters
                ? 'Tente ajustar a busca ou o filtro de status.'
                : 'Use o assistente de importação para cadastrar vários imóveis de uma só vez a partir de um arquivo XLSX, CSV ou XML.'
            }
            action={
              hasFilters ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('')
                    setStatus('')
                  }}
                >
                  Limpar filtros
                </Button>
              ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    variant="outline"
                    leftIcon={<FileText className="h-4 w-4" />}
                    onClick={() => {
                      setWizardMode('pdf')
                      setWizardOpen(true)
                    }}
                  >
                    Importar PDF
                  </Button>
                  <Button
                    variant="accent"
                    leftIcon={<Upload className="h-4 w-4" />}
                    onClick={() => {
                      setWizardMode('default')
                      setWizardOpen(true)
                    }}
                  >
                    Importar planilha
                  </Button>
                </div>
              )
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
              itemLabel="importações"
            />
          ) : undefined
        }
      />

      <ImportWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        fixedCompanyId={scope === 'master' ? undefined : (session?.companyId ?? null)}
        initialMode={wizardMode}
        onImported={() => reload()}
      />

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        size="lg"
        title="Relatório da importação"
        description={viewing ? `${viewing.fileName} · ${formatDateTime(viewing.createdAt)}` : undefined}
        footer={<Button variant="outline" onClick={() => setViewing(null)}>Fechar</Button>}
      >
        {viewing && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'Linhas', value: viewing.rows, color: 'text-navy-900' },
                { label: 'Válidas', value: viewing.validRows, color: 'text-emerald-600' },
                { label: 'Importadas', value: viewing.importedRows, color: 'text-emerald-600' },
                { label: 'Duplicadas', value: viewing.duplicateRows, color: 'text-amber-600' },
                { label: 'Inválidas', value: viewing.invalidRows, color: 'text-red-600' },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-line bg-slate-50/60 px-3 py-3 text-center">
                  <p className={`font-display text-2xl font-extrabold ${item.color}`}>{item.value}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{item.label}</p>
                </div>
              ))}
            </div>
            <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
              {[
                ['Arquivo', viewing.fileName],
                ['Formato', viewing.fileType.toUpperCase()],
                ['Status', viewing.status === 'completed' ? 'Concluída' : viewing.status === 'processing' ? 'Processando' : 'Falhou'],
                ['Responsável', viewing.userName],
                ['Data', formatDateTime(viewing.createdAt)],
                ['Colunas mapeadas', String(Object.keys(viewing.mapping).length)],
              ].map(([label, value]) => (
                <div key={label} className="border-b border-dashed border-line pb-2">
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{label}</dt>
                  <dd className="mt-0.5 font-medium break-words text-navy-900">{value}</dd>
                </div>
              ))}
            </dl>
            <div>
              <h4 className="section-title mb-2">Mapeamento utilizado</h4>
              {Object.keys(viewing.mapping).length === 0 ? (
                <p className="text-sm text-slate-500">Nenhum mapeamento registrado.</p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-line">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-3 py-2 font-bold text-slate-500">Campo do Sistema FR</th>
                        <th className="px-3 py-2 font-bold text-slate-500">Coluna do arquivo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/70">
                      {Object.entries(viewing.mapping).map(([field, column]) => (
                        <tr key={field}>
                          <td className="px-3 py-2 font-semibold text-navy-900">{field}</td>
                          <td className="px-3 py-2 text-slate-600">{column}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
