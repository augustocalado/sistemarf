import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, Eye, FileSpreadsheet, FileText, FileUp, Link2, Pencil, Search, Trash, Upload } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Feedback'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { PageHeader, StatCard, Tabs } from '@/components/ui/Misc'
import { ImportStatusBadge } from '@/components/ui/StatusBadges'
import { ImportWizard } from '@/components/imports/ImportWizard'
import { PdfLinkModal } from '@/components/imports/PdfLinkModal'
import { PlanQuotaBanner } from '@/components/subscription/PlanQuotaBanner'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { importService } from '@/services/imports/importService'
import { isValidHttpUrl, canManagePdfTable, pdfTableService } from '@/services/imports/pdfTableService'
import type { ImportStatus, PdfTableLink, PropertyImport } from '@/types'
import { formatDate, formatDateTime } from '@/utils/format'

const FILE_ICON_TONE: Record<string, string> = {
  xlsx: 'bg-emerald-50 text-emerald-600',
  csv: 'bg-sky-50 text-sky-600',
  xml: 'bg-violet-50 text-violet-600',
}

export function ImportsPage({ scope }: { scope: 'master' | 'company' | 'broker' }) {
  const { session } = useAuth()
  const { toast } = useToast()
  const [tab, setTab] = useState<'pdfs' | 'sheets'>('pdfs')

  // Estado da aba de Links PDF
  const [pdfModalOpen, setPdfModalOpen] = useState(false)
  const [editingPdf, setEditingPdf] = useState<PdfTableLink | null>(null)
  const [pdfSearch, setPdfSearch] = useState('')
  const debouncedPdfSearch = useDebounce(pdfSearch, 300)
  const [pdfPage, setPdfPage] = useState(1)
  const [pdfPageSize, setPdfPageSize] = useState(8)
  const [selectedPdfIds, setSelectedPdfIds] = useState<Set<string>>(() => new Set())
  const [bulkDeletePdfOpen, setBulkDeletePdfOpen] = useState(false)
  const [deletingPdf, setDeletingPdf] = useState<PdfTableLink | null>(null)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [quickPdfTitle, setQuickPdfTitle] = useState('')
  const [quickPdfUrl, setQuickPdfUrl] = useState('')
  const [quickPdfBuilder, setQuickPdfBuilder] = useState('')
  const [quickPdfSaving, setQuickPdfSaving] = useState(false)

  // Estado da aba de Planilhas
  const [wizardOpen, setWizardOpen] = useState(false)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [status, setStatus] = useState<ImportStatus | ''>('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [viewing, setViewing] = useState<PropertyImport | null>(null)

  const companyId = scope === 'company' ? (session?.companyId ?? '__none__') : undefined
  const userId = scope === 'broker' ? (session?.userId ?? '__none__') : undefined

  const {
    data: pdfResult,
    loading: pdfLoading,
    reload: reloadPdfs,
  } = useQuery(
    () =>
      pdfTableService.list({
        search: debouncedPdfSearch || undefined,
        page: pdfPage,
        pageSize: pdfPageSize,
        sortBy: 'createdAt',
        sortDir: 'desc',
      }),
    [debouncedPdfSearch, pdfPage, pdfPageSize],
  )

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

  useEffect(() => {
    setPdfPage(1)
  }, [debouncedPdfSearch])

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

  const pdfRows = useMemo(() => pdfResult?.data ?? [], [pdfResult?.data])
  const selectablePdfRows = useMemo(
    () => pdfRows.filter((row) => session && canManagePdfTable(session, row)),
    [pdfRows, session],
  )
  const allPdfSelected = selectablePdfRows.length > 0 && selectablePdfRows.every((r) => selectedPdfIds.has(r.id))
  const somePdfSelected = selectablePdfRows.some((r) => selectedPdfIds.has(r.id)) && !allPdfSelected

  const togglePdfRow = (id: string) => {
    setSelectedPdfIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAllPdfPage = () => {
    setSelectedPdfIds((prev) => {
      const next = new Set(prev)
      if (allPdfSelected) selectablePdfRows.forEach((r) => next.delete(r.id))
      else selectablePdfRows.forEach((r) => next.add(r.id))
      return next
    })
  }

  const confirmDeleteSinglePdf = async () => {
    if (!session || !deletingPdf) return
    setPdfBusy(true)
    try {
      await pdfTableService.removeMany([deletingPdf.id], session)
      toast.success(`Link "${deletingPdf.title}" removido.`)
      setSelectedPdfIds((prev) => {
        if (!prev.has(deletingPdf.id)) return prev
        const next = new Set(prev)
        next.delete(deletingPdf.id)
        return next
      })
      setDeletingPdf(null)
      reloadPdfs()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível excluir o link de PDF.')
    } finally {
      setPdfBusy(false)
    }
  }

  const handleQuickCreatePdf = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) return
    if (quickPdfTitle.trim().length < 3) {
      toast.warning('Informe o título do PDF (mínimo 3 caracteres).')
      return
    }
    if (!isValidHttpUrl(quickPdfUrl)) {
      toast.warning('Informe um link válido do PDF (ex.: https://...).')
      return
    }
    setQuickPdfSaving(true)
    try {
      await pdfTableService.save(
        {
          title: quickPdfTitle.trim(),
          pdfUrl: quickPdfUrl.trim(),
          builderName: quickPdfBuilder.trim(),
        },
        session,
      )
      toast.success('Link de PDF cadastrado e exibido na lista abaixo.')
      setQuickPdfTitle('')
      setQuickPdfUrl('')
      setQuickPdfBuilder('')
      reloadPdfs()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível cadastrar o link de PDF.')
    } finally {
      setQuickPdfSaving(false)
    }
  }

  const confirmBulkDeletePdfs = async () => {
    if (!session || selectedPdfIds.size === 0) return
    setPdfBusy(true)
    try {
      const { deletedCount } = await pdfTableService.removeMany([...selectedPdfIds], session)
      toast.success(`${deletedCount} link(s) de PDF removido(s).`)
      setSelectedPdfIds(new Set())
      setBulkDeletePdfOpen(false)
      reloadPdfs()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível excluir os links selecionados.')
    } finally {
      setPdfBusy(false)
    }
  }

  const pdfColumns: Column<PdfTableLink>[] = [
    {
      key: 'select',
      header: (
        <input
          type="checkbox"
          checked={allPdfSelected}
          ref={(el) => {
            if (el) el.indeterminate = somePdfSelected
          }}
          disabled={selectablePdfRows.length === 0}
          onChange={toggleAllPdfPage}
          aria-label="Selecionar todos os links de PDF desta página"
          className="h-4 w-4 rounded border-slate-300 text-navy-900 accent-navy-900"
        />
      ),
      render: (row) => {
        const allowed = Boolean(session && canManagePdfTable(session, row))
        return (
          <input
            type="checkbox"
            checked={selectedPdfIds.has(row.id)}
            disabled={!allowed}
            onChange={() => togglePdfRow(row.id)}
            aria-label={`Selecionar ${row.title}`}
            className="h-4 w-4 rounded border-slate-300 text-navy-900 accent-navy-900 disabled:opacity-40"
          />
        )
      },
    },
    {
      key: 'title',
      header: 'Tabela / PDF',
      render: (row) => (
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <FileText className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-navy-900">{row.title}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {[row.builderName, row.developmentName, row.city && row.state ? `${row.city}/${row.state}` : row.city].filter(Boolean).join(' · ') || 'Tabela externa em PDF'}
            </p>
            {row.notes && <p className="mt-1 line-clamp-1 max-w-[360px] text-[11px] text-slate-400">{row.notes}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'createdByName',
      header: 'Cadastrado por',
      hideOnMobile: true,
      render: (row) => <span className="text-xs font-medium text-slate-600">{row.createdByName}</span>,
    },
    {
      key: 'createdAt',
      header: 'Data',
      hideOnMobile: true,
      render: (row) => <span className="text-xs whitespace-nowrap text-slate-500">{formatDate(row.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (row) => {
        const canManage = canManagePdfTable(session, row)
        return (
          <div className="flex items-center justify-end gap-1.5">
            <a
              href={row.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-navy-900 px-3 text-xs font-semibold text-white transition hover:bg-navy-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Abrir PDF
            </a>
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPdf(row)
                    setPdfModalOpen(true)
                  }}
                  title="Editar link de PDF"
                  aria-label={`Editar ${row.title}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingPdf(row)}
                  title="Excluir link de PDF"
                  aria-label={`Excluir ${row.title}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                >
                  <Trash className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        )
      },
    },
  ]

  const columns: Column<PropertyImport>[] = [
    {
      key: 'fileName',
      header: 'Arquivo',
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${FILE_ICON_TONE[row.fileType] ?? 'bg-navy-50 text-navy-700'}`}>
            {row.fileType === 'xml' ? <FileText className="h-5 w-5" /> : <FileSpreadsheet className="h-5 w-5" />}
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
        title="Tabelas e links de PDF"
        subtitle={
          scope === 'broker'
            ? 'Cadastre links externos de PDF (sem sobrecarregar o servidor) para abrir diretamente ou importe planilhas CSV/XLSX/XML com dados completos.'
            : 'Cadastre links externos de tabelas em PDF para abertura direta ou importe imóveis via planilha XLSX, CSV ou XML.'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              leftIcon={<Link2 className="h-4 w-4" />}
              onClick={() => {
                setEditingPdf(null)
                setPdfModalOpen(true)
              }}
            >
              Cadastrar link PDF
            </Button>
            <Button variant="accent" leftIcon={<Upload className="h-4 w-4" />} onClick={() => setWizardOpen(true)}>
              Importar planilha
            </Button>
          </div>
        }
      />

      <div className="mb-5">
        {scope !== 'master' && <PlanQuotaBanner resource="properties" />}
        <Tabs
          value={tab}
          onChange={(v) => setTab(v as 'pdfs' | 'sheets')}
          items={[
            { id: 'pdfs', label: 'Links de PDF', count: pdfResult?.total },
            { id: 'sheets', label: 'Planilhas importadas', count: stats.count },
          ]}
        />
      </div>

      {tab === 'pdfs' ? (
        <>
          <form onSubmit={handleQuickCreatePdf} className="card mb-4 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-navy-900">Cadastrar novo link de PDF</p>
                <p className="text-xs text-slate-500">
                  Cole o link externo do PDF (sem fazer upload de arquivo no servidor) e ele aparecerá na lista abaixo para abrir direto.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingPdf(null)
                  setPdfModalOpen(true)
                }}
                className="text-xs font-semibold text-accent-600 hover:text-accent-700 hover:underline"
              >
                + Cadastro completo (cidade / observações)
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-12">
              <input
                value={quickPdfTitle}
                onChange={(e) => setQuickPdfTitle(e.target.value)}
                placeholder="Título do PDF ou tabela (ex.: Tabela Vista Mar)"
                aria-label="Título do PDF"
                className="field-input md:col-span-4"
              />
              <input
                type="url"
                value={quickPdfUrl}
                onChange={(e) => setQuickPdfUrl(e.target.value)}
                placeholder="Link do PDF (https://drive.google.com/...)"
                aria-label="Link do PDF"
                className="field-input md:col-span-4"
              />
              <input
                value={quickPdfBuilder}
                onChange={(e) => setQuickPdfBuilder(e.target.value)}
                placeholder="Construtora (opcional)"
                aria-label="Construtora do PDF"
                className="field-input md:col-span-2"
              />
              <Button
                type="submit"
                variant="accent"
                loading={quickPdfSaving}
                leftIcon={<Link2 className="h-4 w-4" />}
                className="md:col-span-2"
              >
                Cadastrar link
              </Button>
            </div>
          </form>

          <div className="card mb-4 flex flex-col gap-3 p-4 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={pdfSearch}
                onChange={(e) => setPdfSearch(e.target.value)}
                placeholder="Buscar tabela PDF por título, construtora, cidade ou autor..."
                className="field-input pl-10"
                aria-label="Buscar links de PDF"
              />
            </div>
            {pdfSearch && (
              <Button variant="ghost" size="sm" onClick={() => setPdfSearch('')}>
                Limpar busca
              </Button>
            )}
          </div>

          {selectedPdfIds.size > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-3">
              <p className="text-sm font-semibold text-navy-900">
                {selectedPdfIds.size} link{selectedPdfIds.size === 1 ? '' : 's'} de PDF selecionado{selectedPdfIds.size === 1 ? '' : 's'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setSelectedPdfIds(new Set())}>
                  Limpar seleção
                </Button>
                <Button variant="danger" size="sm" leftIcon={<Trash className="h-4 w-4" />} onClick={() => setBulkDeletePdfOpen(true)}>
                  Apagar selecionados ({selectedPdfIds.size})
                </Button>
              </div>
            </div>
          )}

          <DataTable
            columns={pdfColumns}
            data={pdfRows}
            rowKey={(row) => row.id}
            loading={pdfLoading}
            empty={
              <EmptyState
                icon={<Link2 className="h-7 w-7" />}
                title={pdfSearch ? 'Nenhum link de PDF encontrado' : 'Nenhum link de PDF cadastrado'}
                description="Cadastre o link externo do PDF (Google Drive, site da construtora, etc.) para que ele seja aberto sem carregar arquivos no servidor."
                action={
                  <Button
                    variant="accent"
                    leftIcon={<Link2 className="h-4 w-4" />}
                    onClick={() => {
                      setEditingPdf(null)
                      setPdfModalOpen(true)
                    }}
                  >
                    Cadastrar link PDF
                  </Button>
                }
              />
            }
            footer={
              pdfResult && pdfResult.total > 0 ? (
                <Pagination
                  page={pdfPage}
                  totalPages={Math.max(1, pdfResult.totalPages)}
                  total={pdfResult.total}
                  pageSize={pdfPageSize}
                  onPageChange={setPdfPage}
                  onPageSizeChange={(size) => {
                    setPdfPageSize(size)
                    setPdfPage(1)
                  }}
                  itemLabel="links de PDF"
                />
              ) : undefined
            }
          />
        </>
      ) : (
        <>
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
                    <Button variant="accent" leftIcon={<Upload className="h-4 w-4" />} onClick={() => setWizardOpen(true)}>
                      Importar planilha
                    </Button>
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
        </>
      )}

      <PdfLinkModal
        open={pdfModalOpen}
        onClose={() => {
          setPdfModalOpen(false)
          setEditingPdf(null)
        }}
        item={editingPdf}
        onSaved={() => reloadPdfs()}
      />

      <ImportWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        fixedCompanyId={scope === 'master' ? undefined : (session?.companyId ?? null)}
        onImported={() => reload()}
      />

      <ConfirmDialog
        open={Boolean(deletingPdf)}
        onClose={() => setDeletingPdf(null)}
        onConfirm={confirmDeleteSinglePdf}
        loading={pdfBusy}
        title="Excluir link de PDF"
        message={`Tem certeza que deseja excluir o link "${deletingPdf?.title ?? ''}"?`}
        confirmLabel="Excluir link"
      />

      <ConfirmDialog
        open={bulkDeletePdfOpen}
        onClose={() => setBulkDeletePdfOpen(false)}
        onConfirm={confirmBulkDeletePdfs}
        loading={pdfBusy}
        title="Apagar links de PDF selecionados"
        message={`Tem certeza que deseja apagar ${selectedPdfIds.size} link(s) de PDF selecionado(s)?`}
        confirmLabel={`Apagar ${selectedPdfIds.size} link(s)`}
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
                        <th className="px-3 py-2 font-bold text-slate-500">Campo do Portal Litorâneo</th>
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
