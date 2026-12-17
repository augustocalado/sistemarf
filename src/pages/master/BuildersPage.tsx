import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Building, HardHat, Landmark, Pencil, Plus, Search, Trash } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Feedback'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { PageHeader, Tabs } from '@/components/ui/Misc'
import { EntityStatusBadge } from '@/components/ui/StatusBadges'
import { BRAZILIAN_STATES } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { builderService, developerService, type BuilderView, type DeveloperView } from '@/services/developments/developmentService'
import type { EntityStatus } from '@/types'
import { formatDate } from '@/utils/format'

const schema = z.object({
  name: z.string().trim().min(3, 'Informe o nome da empresa'),
  cnpj: z.string().refine((v) => v.replace(/\D/g, '').length === 14, 'CNPJ deve ter 14 dígitos'),
  email: z.string().min(1, 'Informe o e-mail').email('E-mail inválido'),
  phone: z.string().trim().min(10, 'Informe um telefone com DDD'),
  city: z.string().trim().min(2, 'Informe a cidade'),
  state: z.string().length(2, 'Selecione o estado'),
  website: z.string(),
  description: z.string(),
  status: z.enum(['active', 'pending', 'suspended']),
})

type FormValues = z.infer<typeof schema>

const emptyValues: FormValues = {
  name: '',
  cnpj: '',
  email: '',
  phone: '',
  city: '',
  state: 'SC',
  website: '',
  description: '',
  status: 'active',
}

type TabId = 'builders' | 'developers'

interface EntityRow {
  id: string
  name: string
  cnpj: string
  email: string
  phone: string
  city: string
  state: string
  website?: string
  description?: string
  status: EntityStatus
  createdAt: string
  count: number
  origin: TabId
}

export function BuildersPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const [tab, setTab] = useState<TabId>('builders')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [page, setPage] = useState(1)
  const pageSize = 8
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<EntityRow | null>(null)
  const [deleting, setDeleting] = useState<EntityRow | null>(null)
  const [busy, setBusy] = useState(false)

  const { data: buildersResult, loading: loadingBuilders, reload: reloadBuilders } = useQuery(
    () =>
      builderService.list({
        search: tab === 'builders' ? debouncedSearch || undefined : '',
        page: tab === 'builders' ? page : 1,
        pageSize: tab === 'builders' ? pageSize : 100,
      }),
    [tab, debouncedSearch, page],
  )
  const { data: developers, loading: loadingDevelopers, reload: reloadDevelopers } = useQuery(() => developerService.listAll(), [])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, tab])

  const rows: EntityRow[] = useMemo(() => {
    if (tab === 'builders') {
      return (buildersResult?.data ?? []).map((b: BuilderView) => ({
        ...b,
        count: b.developmentsCount,
        propertiesCount: b.propertiesCount,
        origin: 'builders' as const,
      })) as (EntityRow & { propertiesCount?: number })[]
    }
    const term = debouncedSearch.trim().toLowerCase()
    return (developers ?? [])
      .filter((d: DeveloperView) => !term || `${d.name} ${d.city} ${d.state} ${d.cnpj}`.toLowerCase().includes(term))
      .map((d) => ({ ...d, count: d.developmentsCount, origin: 'developers' as const }))
  }, [tab, buildersResult, developers, debouncedSearch])

  const total = tab === 'builders' ? (buildersResult?.total ?? 0) : rows.length
  const totalPages = tab === 'builders' ? Math.max(1, buildersResult?.totalPages ?? 1) : 1
  const loading = tab === 'builders' ? loadingBuilders : loadingDevelopers

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: emptyValues })

  const openCreate = () => {
    setEditing(null)
    reset(emptyValues)
    setFormOpen(true)
  }

  const openEdit = (row: EntityRow) => {
    setEditing(row)
    reset({
      name: row.name,
      cnpj: row.cnpj,
      email: row.email,
      phone: row.phone,
      city: row.city,
      state: row.state,
      website: row.website ?? '',
      description: row.description ?? '',
      status: row.status,
    })
    setFormOpen(true)
  }

  const onSubmit = handleSubmit(async (values) => {
    if (!session) return
    const payload = {
      name: values.name.trim(),
      cnpj: values.cnpj,
      email: values.email.trim().toLowerCase(),
      phone: values.phone.trim(),
      city: values.city.trim(),
      state: values.state,
      website: values.website.trim() || undefined,
      description: values.description.trim() || undefined,
      status: values.status,
    }
    try {
      if (tab === 'builders') {
        await builderService.save(payload, session, editing?.id)
      } else {
        await developerService.save(payload, session, editing?.id)
      }
      toast.success(`${tab === 'builders' ? 'Construtora' : 'Incorporadora'} ${payload.name} ${editing ? 'atualizada' : 'cadastrada'}.`)
      setFormOpen(false)
      reloadBuilders()
      reloadDevelopers()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar o cadastro.')
    }
  })

  const confirmDelete = async () => {
    if (!session || !deleting) return
    setBusy(true)
    try {
      if (deleting.origin === 'builders') await builderService.remove(deleting.id, session)
      else await developerService.remove(deleting.id, session)
      toast.success(`${deleting.origin === 'builders' ? 'Construtora' : 'Incorporadora'} ${deleting.name} excluída.`)
      setDeleting(null)
      reloadBuilders()
      reloadDevelopers()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível excluir o cadastro.')
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<EntityRow>[] = [
    {
      key: 'name',
      header: 'Empresa',
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-800">
            {row.origin === 'builders' ? <HardHat className="h-5 w-5" /> : <Landmark className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-navy-900">{row.name}</p>
            <p className="truncate text-xs text-slate-500">{row.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'cnpj', header: 'CNPJ', hideOnMobile: true, render: (row) => <span className="text-xs whitespace-nowrap text-slate-600">{row.cnpj}</span> },
    {
      key: 'location',
      header: 'Sede',
      hideOnMobile: true,
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-slate-600">
          {row.city}/{row.state}
        </span>
      ),
    },
    {
      key: 'count',
      header: tab === 'builders' ? 'Empreend. / Imóveis' : 'Empreendimentos',
      render: (row) => (
        <Badge tone="navy">
          {row.count} {tab === 'builders' ? `· ${(row as EntityRow & { propertiesCount?: number }).propertiesCount ?? 0} imóveis` : 'empreend.'}
        </Badge>
      ),
    },
    { key: 'status', header: 'Status', render: (row) => <EntityStatusBadge status={row.status} /> },
    { key: 'createdAt', header: 'Cadastro', hideOnMobile: true, render: (row) => <span className="text-xs whitespace-nowrap text-slate-500">{formatDate(row.createdAt)}</span> },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => openEdit(row)}
            title="Editar cadastro"
            aria-label={`Editar ${row.name}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleting(row)}
            title="Excluir cadastro"
            aria-label={`Excluir ${row.name}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
          >
            <Trash className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ]

  const hasFilters = Boolean(debouncedSearch)

  return (
    <div>
      <PageHeader
        eyebrow="Catálogo"
        title="Construtoras e incorporadoras"
        subtitle="Empresas responsáveis pelos lançamentos e imóveis da plataforma. Construtoras e incorporadoras são vinculadas aos empreendimentos e imóveis."
        actions={
          <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            {tab === 'builders' ? 'Nova construtora' : 'Nova incorporadora'}
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={tab}
          onChange={(id) => setTab(id as TabId)}
          items={[
            { id: 'builders', label: 'Construtoras', icon: <Building className="h-4 w-4" />, count: buildersResult?.total },
            { id: 'developers', label: 'Incorporadoras', icon: <Landmark className="h-4 w-4" />, count: developers?.length },
          ]}
        />
        <div className="relative sm:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === 'builders' ? 'Buscar construtora...' : 'Buscar incorporadora...'}
            className="field-input pl-10"
            aria-label="Buscar empresas"
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        data={rows}
        rowKey={(row) => row.id}
        loading={loading}
        empty={
          <EmptyState
            icon={tab === 'builders' ? <HardHat className="h-7 w-7" /> : <Landmark className="h-7 w-7" />}
            title={hasFilters ? 'Nenhuma empresa encontrada' : `Nenhuma ${tab === 'builders' ? 'construtora' : 'incorporadora'} cadastrada`}
            description={
              hasFilters
                ? 'Tente outro termo de busca.'
                : `Cadastre a primeira ${tab === 'builders' ? 'construtora' : 'incorporadora'} para vinculá-la aos empreendimentos e imóveis.`
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={() => setSearch('')}>
                  Limpar busca
                </Button>
              ) : (
                <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                  Cadastrar empresa
                </Button>
              )
            }
          />
        }
        footer={
          tab === 'builders' && total > 0 ? (
            <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} itemLabel="construtoras" />
          ) : undefined
        }
      />

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        size="lg"
        title={`${editing ? 'Editar' : 'Cadastrar'} ${tab === 'builders' ? 'construtora' : 'incorporadora'}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" form="builder-form" variant="accent" loading={isSubmitting}>
              {editing ? 'Salvar alterações' : 'Cadastrar'}
            </Button>
          </>
        }
      >
        <form id="builder-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Nome / Razão social" required className="sm:col-span-2" placeholder="Ex.: Construtora Atlântica" error={errors.name?.message} {...register('name')} />
            <Input label="CNPJ" required placeholder="00.000.000/0000-00" error={errors.cnpj?.message} {...register('cnpj')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="E-mail" type="email" required placeholder="contato@empresa.com.br" error={errors.email?.message} {...register('email')} />
            <Input label="Telefone" required placeholder="(47) 3333-0000" error={errors.phone?.message} {...register('phone')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-6">
            <Select label="Estado" required className="sm:col-span-2" options={BRAZILIAN_STATES.map((uf) => ({ value: uf, label: uf }))} error={errors.state?.message} {...register('state')} />
            <Input label="Cidade" required className="sm:col-span-2" placeholder="Ex.: Itajaí" error={errors.city?.message} {...register('city')} />
            <Select
              label="Status"
              required
              className="sm:col-span-2"
              options={[
                { value: 'active', label: 'Ativa' },
                { value: 'pending', label: 'Em análise' },
                { value: 'suspended', label: 'Inativa' },
              ]}
              error={errors.status?.message}
              {...register('status')}
            />
          </div>
          <Input label="Site" placeholder="https://www.empresa.com.br" error={errors.website?.message} {...register('website')} />
          <Textarea label="Descrição" placeholder="Histórico, segmento de atuação e principais entregas." error={errors.description?.message} {...register('description')} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Excluir cadastro"
        message={`Tem certeza que deseja excluir ${deleting?.name ?? ''}? Empresas com empreendimentos ou imóveis vinculados não podem ser excluídas.`}
        confirmLabel="Excluir"
      />
    </div>
  )
}
