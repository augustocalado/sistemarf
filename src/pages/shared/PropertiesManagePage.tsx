import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRightLeft, BellRing, Clock, Eye, FileSpreadsheet, FileText, House, ImageOff, Link2, Pencil, Plus, RefreshCw, Search, Trash } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button, buttonStyles } from '@/components/ui/Button'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Feedback'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader, SmartImage } from '@/components/ui/Misc'
import { PropertyAlertsBanner } from '@/components/ui/PropertyAlertsBanner'
import { PropertyStatusBadge } from '@/components/ui/StatusBadges'
import { PdfLinkModal } from '@/components/imports/PdfLinkModal'
import { PropertyFormModal } from '@/components/property/PropertyFormModal'
import { PropertyNotifyModal } from '@/components/property/PropertyNotifyModal'
import { TransferPropertyModal } from '@/components/property/TransferPropertyModal'
import { PlanQuotaBanner } from '@/components/subscription/PlanQuotaBanner'
import { PROPERTY_PURPOSE_LABELS, PROPERTY_STATUS_LABELS, PROPERTY_TYPE_LABELS } from '@/config/app'
import { canManageProperty } from '@/config/permissions'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { propertyService, toProperty, type PropertyView } from '@/services/properties/propertyService'
import type { Property, PropertyPurpose, PropertyStatus } from '@/types'
import { daysSince, formatCurrency, formatDate } from '@/utils/format'

interface PropertiesManagePageProps {
  scope: 'master' | 'company' | 'broker'
}

type AlertFilter = '' | 'no_photo' | 'stale_15' | 'attention'

function parseAlertParam(raw: string | null): AlertFilter {
  if (raw === 'no_photo' || raw === 'stale_15' || raw === 'attention') return raw
  return ''
}

export function PropertiesManagePage({ scope }: PropertiesManagePageProps) {
  const { session } = useAuth()
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [status, setStatus] = useState<PropertyStatus | ''>('')
  const [purpose, setPurpose] = useState<PropertyPurpose | ''>('')
  const [city, setCity] = useState('')
  const [alertFilter, setAlertFilter] = useState<AlertFilter>(() =>
    scope === 'master' ? parseAlertParam(searchParams.get('alert')) : '',
  )
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [sort, setSort] = useState<{ by: string; dir: 'asc' | 'desc' }>({ by: 'createdAt', dir: 'desc' })
  const [formOpen, setFormOpen] = useState(false)
  const [pdfLinkOpen, setPdfLinkOpen] = useState(false)
  const [editing, setEditing] = useState<Property | null>(null)
  const [deleting, setDeleting] = useState<PropertyView | null>(null)
  const [notifying, setNotifying] = useState<PropertyView | null>(null)
  const [transferring, setTransferring] = useState<PropertyView | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [syncingKf, setSyncingKf] = useState(false)

  const companyId = scope === 'company' ? (session?.companyId ?? undefined) : undefined
  const createdByUserId = scope === 'broker' ? (session?.userId ?? undefined) : undefined
  const viewerId = session?.userId

  const { data: filterOptions } = useQuery(() => propertyService.getFilterOptions(), [])
  const { data: result, loading, reload } = useQuery(
    () =>
      propertyService.search({
        companyId,
        createdByUserId,
        viewerId,
        includeUnpaid: true,
        term: debouncedSearch || undefined,
        status: status || undefined,
        purpose: purpose || undefined,
        city: city || undefined,
        alertFilter: alertFilter || undefined,
        page,
        pageSize,
        sortBy: sort.by,
        sortDir: sort.dir,
      }),
    [companyId, createdByUserId, viewerId, debouncedSearch, status, purpose, city, alertFilter, page, pageSize, sort.by, sort.dir],
  )

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, status, purpose, city, alertFilter])

  const updateAlertFilter = (next: AlertFilter) => {
    setAlertFilter(next)
    if (scope === 'master') {
      const nextParams = new URLSearchParams(searchParams)
      if (next) nextParams.set('alert', next)
      else nextParams.delete('alert')
      setSearchParams(nextParams, { replace: true })
    }
  }

  const cities = useMemo(() => filterOptions?.cities ?? [], [filterOptions])

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const handleSyncKf = async () => {
    setSyncingKf(true)
    try {
      const res = await propertyService.syncExternalKf()
      toast.success(
        `KF Imóveis sincronizado: ${res.inserted} novos, ${res.updated} atualizados, ${res.removed} removidos (${res.fetched} disponíveis na origem).`,
      )
      if (res.errors && res.errors.length > 0) {
        toast.warning(`Alguns lotes retornaram avisos: ${res.errors[0]}`)
      }
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível sincronizar os imóveis da KF Imóveis.')
    } finally {
      setSyncingKf(false)
    }
  }

  const openEdit = async (row: PropertyView) => {
    if (!session || !canManageProperty(session, row)) {
      toast.error('Somente quem cadastrou este imóvel pode alterá-lo.')
      return
    }
    const fresh = await propertyService.getDetail(row.id, session.userId).then((d) => d?.property ?? null)
    if (!fresh || !canManageProperty(session, fresh)) {
      toast.error('Não foi possível carregar o imóvel para edição.')
      return
    }
    setEditing(toProperty(fresh))
    setFormOpen(true)
  }

  const handleSort = (key: string) => {
    setSort((prev) => (prev.by === key ? { by: key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { by: key, dir: 'asc' }))
  }

  const changeStatus = async (row: PropertyView, next: PropertyStatus) => {
    if (!session) return
    try {
      await propertyService.updateStatus(row.id, next, session)
      toast.success(`Disponibilidade de ${row.code} alterada para ${PROPERTY_STATUS_LABELS[next]}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível alterar a disponibilidade.')
    }
  }

  const confirmDelete = async () => {
    if (!session || !deleting) return
    setBusy(true)
    try {
      await propertyService.remove(deleting.id, session)
      toast.success(`Imóvel ${deleting.code} excluído.`)
      setSelectedIds((prev) => {
        if (!prev.has(deleting.id)) return prev
        const next = new Set(prev)
        next.delete(deleting.id)
        return next
      })
      setDeleting(null)
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível excluir o imóvel.')
    } finally {
      setBusy(false)
    }
  }

  const confirmBulkDelete = async () => {
    if (!session || selectedIds.size === 0) return
    setBusy(true)
    try {
      const ids = [...selectedIds]
      const { deletedCount } = await propertyService.removeMany(ids, session)
      toast.success(`${deletedCount} imóvel(is) excluído(s) com sucesso.`)
      setSelectedIds(new Set())
      setBulkDeleteOpen(false)
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível excluir os imóveis selecionados.')
    } finally {
      setBusy(false)
    }
  }

  const pageRows = useMemo(() => result?.data ?? [], [result?.data])
  const selectablePageRows = useMemo(
    () => pageRows.filter((row) => session && canManageProperty(session, row)),
    [pageRows, session],
  )
  const allPageSelected = selectablePageRows.length > 0 && selectablePageRows.every((r) => selectedIds.has(r.id))
  const somePageSelected = selectablePageRows.some((r) => selectedIds.has(r.id)) && !allPageSelected

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAllPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allPageSelected) {
        selectablePageRows.forEach((r) => next.delete(r.id))
      } else {
        selectablePageRows.forEach((r) => next.add(r.id))
      }
      return next
    })
  }

  const columns: Column<PropertyView>[] = [
    {
      key: 'select',
      header: (
        <input
          type="checkbox"
          checked={allPageSelected}
          ref={(el) => {
            if (el) el.indeterminate = somePageSelected
          }}
          disabled={selectablePageRows.length === 0}
          onChange={toggleAllPage}
          aria-label="Selecionar todos os imóveis desta página"
          className="h-4 w-4 rounded border-slate-300 text-navy-900 accent-navy-900"
        />
      ),
      render: (row) => {
        const allowed = Boolean(session && canManageProperty(session, row))
        return (
          <input
            type="checkbox"
            checked={selectedIds.has(row.id)}
            disabled={!allowed}
            onChange={() => toggleRow(row.id)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Selecionar imóvel ${row.code}`}
            className="h-4 w-4 rounded border-slate-300 text-navy-900 accent-navy-900 disabled:opacity-40"
          />
        )
      },
    },
    {
      key: 'title',
      header: 'Imóvel',
      render: (row) => {
        const noPhoto = row.images.length === 0
        const staleDays = daysSince(row.updatedAt)
        const isStale = staleDays > 15
        return (
          <div className="flex items-center gap-3">
            <SmartImage src={row.images[0]} alt={row.title} className="h-12 w-16 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0">
              <p className="line-clamp-1 max-w-[260px] font-semibold text-navy-900" title={row.title}>
                {row.title}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                <span className="font-bold text-navy-700">{row.code}</span>
                <span>· {PROPERTY_TYPE_LABELS[row.type]}</span>
                {scope === 'master' && <span className="truncate">· {row.companyName}</span>}
              </p>
              {(noPhoto || isStale || row.subscriptionBlocked) && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {row.subscriptionBlocked && (
                    <Badge tone="red" className="py-0 text-[10px]">
                      Oculto · plano vencido
                    </Badge>
                  )}
                  {noPhoto && (
                    <Badge tone="red" className="py-0 text-[10px]">
                      <ImageOff className="h-2.5 w-2.5" /> Sem foto
                    </Badge>
                  )}
                  {isStale && (
                    <Badge tone="amber" className="py-0 text-[10px]">
                      <Clock className="h-2.5 w-2.5" /> {staleDays}d sem atualizar
                    </Badge>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      },
    },
    {
      key: 'location',
      header: 'Localização',
      hideOnMobile: true,
      render: (row) => (
        <span className="text-[13px] text-slate-600">
          {row.neighborhood}
          <br />
          <span className="text-xs text-slate-400">
            {row.city}/{row.state}
          </span>
        </span>
      ),
    },
    {
      key: 'purpose',
      header: 'Finalidade',
      hideOnMobile: true,
      render: (row) => <Badge tone={row.purpose === 'lancamento' ? 'orange' : row.purpose === 'locacao' ? 'purple' : 'navy'}>{PROPERTY_PURPOSE_LABELS[row.purpose]}</Badge>,
    },
    {
      key: 'price',
      header: 'Valor',
      sortable: true,
      align: 'right',
      render: (row) => (
        <div className="text-right">
          <p className="font-semibold whitespace-nowrap text-navy-900">{formatCurrency(row.price)}</p>
          <p className="text-xs whitespace-nowrap text-slate-400">
            {row.area} m² · {row.bedrooms} dorm.
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Disponibilidade',
      render: (row) =>
        session && canManageProperty(session, row) ? (
          <select
            value={row.status}
            onChange={(e) => void changeStatus(row, e.target.value as PropertyStatus)}
            className="rounded-lg border border-line bg-white px-2 py-1.5 text-xs font-semibold text-navy-800 outline-none focus:border-navy-500"
            aria-label={`Alterar disponibilidade de ${row.code}`}
            onClick={(e) => e.stopPropagation()}
          >
            {Object.entries(PROPERTY_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        ) : (
          <PropertyStatusBadge status={row.status} />
        ),
    },
    { key: 'createdAt', header: 'Cadastro', hideOnMobile: true, render: (row) => <span className="text-xs whitespace-nowrap text-slate-500">{formatDate(row.createdAt)}</span> },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          {scope === 'master' && (
            <button
              type="button"
              onClick={() => setNotifying(row)}
              title="Avisar corretor ou imobiliária no painel e WhatsApp"
              aria-label={`Avisar responsável pelo imóvel ${row.code}`}
              className={
                row.images.length === 0 || daysSince(row.updatedAt) > 15
                  ? 'inline-flex h-8 items-center gap-1 rounded-lg bg-amber-50 px-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-100'
                  : 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-amber-50 hover:text-amber-700'
              }
            >
              <BellRing className="h-3.5 w-3.5" />
              {(row.images.length === 0 || daysSince(row.updatedAt) > 15) && <span>Avisar</span>}
            </button>
          )}
          {row.pdfUrl && (
            <a
              href={row.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir PDF"
              aria-label={`Abrir PDF do imóvel ${row.code}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-accent-600 transition hover:bg-accent-50"
            >
              <FileText className="h-4 w-4" />
            </a>
          )}
          <Link
            to={`/imovel/${row.id}`}
            title="Ver página do imóvel"
            aria-label={`Ver página do imóvel ${row.code}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
          >
            <Eye className="h-4 w-4" />
          </Link>
          {scope === 'master' && session?.role === 'master' && (
            <button
              type="button"
              onClick={() => setTransferring(row)}
              title="Transferir propriedade para corretor ou imobiliária"
              aria-label={`Transferir imóvel ${row.code}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-accent-50 hover:text-accent-600"
            >
              <ArrowRightLeft className="h-4 w-4" />
            </button>
          )}
          {session && canManageProperty(session, row) && (
            <>
              <button
                type="button"
                onClick={() => void openEdit(row)}
                title="Editar imóvel"
                aria-label={`Editar imóvel ${row.code}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setDeleting(row)}
                title="Excluir imóvel"
                aria-label={`Excluir imóvel ${row.code}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
              >
                <Trash className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ]

  const hasFilters = Boolean(debouncedSearch || status || purpose || city || alertFilter)

  return (
    <div>
      <PageHeader
        eyebrow={scope === 'master' ? 'Catálogo' : 'Gestão'}
        title={scope === 'master' ? 'Imóveis' : 'Meus imóveis'}
        subtitle={
          scope === 'master'
            ? 'Carteira completa de imóveis das imobiliárias. Cadastre, edite, altere a disponibilidade e acompanhe cada anúncio.'
            : scope === 'broker'
              ? 'Cadastre e gerencie os imóveis que você cadastrou. O endereço, o nome e o contato do proprietário são visíveis apenas para você.'
              : 'Gerencie a carteira de imóveis da sua imobiliária. Cadastre novos imóveis, atualize valores e disponibilidade.'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {scope === 'master' && (
              <Button
                variant="outline"
                loading={syncingKf}
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={() => void handleSyncKf()}
              >
                Sincronizar KF Imóveis
              </Button>
            )}
            <Button variant="outline" leftIcon={<Link2 className="h-4 w-4" />} onClick={() => setPdfLinkOpen(true)}>
              Cadastrar link PDF
            </Button>
            {scope === 'broker' && (
              <Link to="/corretor/importacao" className={buttonStyles({ variant: 'outline' })}>
                <FileSpreadsheet className="h-4 w-4" />
                Tabelas e PDFs
              </Link>
            )}
            {scope === 'company' && (
              <Link to="/imobiliaria/importacao" className={buttonStyles({ variant: 'outline' })}>
                <FileSpreadsheet className="h-4 w-4" />
                Tabelas e PDFs
              </Link>
            )}
            <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Novo imóvel
            </Button>
          </div>
        }
      />

      {scope !== 'master' && <PropertyAlertsBanner />}
      {scope !== 'master' && <PlanQuotaBanner resource="properties" />}

      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative sm:col-span-2 lg:col-span-4">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por código, título, bairro..."
            className="field-input pl-10"
            aria-label="Buscar imóveis"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as PropertyStatus | '')} className="field-input lg:col-span-2" aria-label="Filtrar por disponibilidade">
          <option value="">Disponibilidade</option>
          {Object.entries(PROPERTY_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select value={purpose} onChange={(e) => setPurpose(e.target.value as PropertyPurpose | '')} className="field-input lg:col-span-2" aria-label="Filtrar por finalidade">
          <option value="">Finalidade</option>
          {Object.entries(PROPERTY_PURPOSE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select value={city} onChange={(e) => setCity(e.target.value)} className="field-input lg:col-span-2" aria-label="Filtrar por cidade">
          <option value="">Todas as cidades</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        {scope === 'master' && (
          <select
            value={alertFilter}
            onChange={(e) => updateAlertFilter(e.target.value as AlertFilter)}
            className="field-input lg:col-span-2"
            aria-label="Filtrar por alertas do administrador"
          >
            <option value="">Todos os alertas</option>
            <option value="no_photo">Sem foto</option>
            <option value="stale_15">+15 dias sem atualizar</option>
            <option value="attention">Sem foto ou +15 dias</option>
          </select>
        )}
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="lg:col-span-2"
            onClick={() => {
              setSearch('')
              setStatus('')
              setPurpose('')
              setCity('')
              updateAlertFilter('')
            }}
          >
            Limpar filtros
          </Button>
        )}
      </div>

      {selectedIds.size > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-3">
          <p className="text-sm font-semibold text-navy-900">
            {selectedIds.size} imóvel{selectedIds.size === 1 ? '' : 'is'} selecionado{selectedIds.size === 1 ? '' : 's'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
              Limpar seleção
            </Button>
            <Button variant="danger" size="sm" leftIcon={<Trash className="h-4 w-4" />} onClick={() => setBulkDeleteOpen(true)}>
              Apagar selecionados ({selectedIds.size})
            </Button>
          </div>
        </div>
      )}

      <DataTable
        columns={columns}
        data={result?.data ?? []}
        rowKey={(row) => row.id}
        loading={loading}
        sort={sort}
        onSortChange={handleSort}
        empty={
          hasFilters ? (
            <EmptyState
              icon={<Search className="h-7 w-7" />}
              title="Nenhum imóvel encontrado"
              description="Nenhum imóvel corresponde aos filtros aplicados. Tente ajustar os critérios de busca."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('')
                    setStatus('')
                    setPurpose('')
                    setCity('')
                    updateAlertFilter('')
                  }}
                >
                  Limpar filtros
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<House className="h-7 w-7" />}
              title="Nenhum imóvel cadastrado"
              description={
                scope === 'broker'
                  ? 'Você ainda não cadastrou nenhum imóvel. Cadastre o primeiro para vê-lo nas buscas da plataforma.'
                  : 'Cadastre o primeiro imóvel da carteira ou importe uma planilha com vários imóveis de uma só vez.'
              }
              action={
                <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                  Cadastrar imóvel
                </Button>
              }
            />
          )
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
              itemLabel="imóveis"
            />
          ) : undefined
        }
      />

      <PropertyFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
        property={editing}
        defaultCompanyId={scope === 'master' ? undefined : (session?.companyId ?? undefined)}
        onSaved={() => reload()}
      />

      <PdfLinkModal
        open={pdfLinkOpen}
        onClose={() => setPdfLinkOpen(false)}
        onSaved={() => {
          toast.info('O link foi adicionado em Tabelas e PDFs.')
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Excluir imóvel"
        message={`Tem certeza que deseja excluir o imóvel ${deleting?.code ?? ''} — ${deleting?.title ?? ''}? O anúncio deixará de aparecer nas buscas e nos favoritos dos corretores.`}
        confirmLabel="Excluir imóvel"
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        onConfirm={confirmBulkDelete}
        loading={busy}
        title="Apagar imóveis selecionados"
        message={`Tem certeza que deseja apagar ${selectedIds.size} imóvel(is) selecionado(s)? Esta ação não pode ser desfeita.`}
        confirmLabel={`Apagar ${selectedIds.size} imóvel(is)`}
      />

      <PropertyNotifyModal
        open={Boolean(notifying)}
        onClose={() => setNotifying(null)}
        property={notifying}
      />

      {scope === 'master' && session?.role === 'master' && (
        <TransferPropertyModal
          open={Boolean(transferring)}
          onClose={() => setTransferring(null)}
          property={transferring}
          onTransferred={() => {
            setTransferring(null)
            reload()
          }}
        />
      )}
    </div>
  )
}
