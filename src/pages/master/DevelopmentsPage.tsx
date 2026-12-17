import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Building, Eye, Layers, MapPin, Pencil, Plus, Search, Trash } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/DataTable'
import { EmptyState, CardSkeleton, ErrorState } from '@/components/ui/Feedback'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { PageHeader, SmartImage } from '@/components/ui/Misc'
import { DevelopmentStatusBadge } from '@/components/ui/StatusBadges'
import { BRAZILIAN_STATES, DEVELOPMENT_STATUS_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { developmentService, type DevelopmentView } from '@/services/developments/developmentService'
import type { DevelopmentStatus, Typology } from '@/types'
import { formatCurrency, formatDate } from '@/utils/format'
import { uid } from '@/utils/id'

const schema = z.object({
  name: z.string().trim().min(3, 'Informe o nome do empreendimento'),
  builderId: z.string().min(1, 'Selecione a construtora'),
  developerId: z.string(),
  status: z.enum(['lancamento', 'em_obras', 'pronto', 'entregue']),
  state: z.string().length(2, 'Selecione o estado'),
  city: z.string().trim().min(2, 'Informe a cidade'),
  neighborhood: z.string().trim().min(2, 'Informe o bairro'),
  address: z.string().trim().min(5, 'Informe o endereço'),
  deliveryDate: z.string(),
  description: z.string().trim().min(20, 'Descreva o empreendimento com pelo menos 20 caracteres'),
  images: z.string(),
  floorPlans: z.string(),
})

type FormValues = z.infer<typeof schema>

const emptyValues: FormValues = {
  name: '',
  builderId: '',
  developerId: '',
  status: 'lancamento',
  state: 'SC',
  city: '',
  neighborhood: '',
  address: '',
  deliveryDate: '',
  description: '',
  images: '',
  floorPlans: '',
}

interface TypologyDraft {
  id: string
  name: string
  area: string
  bedrooms: string
  suites: string
  parking: string
  price: string
}

function toDraft(list: Typology[]): TypologyDraft[] {
  return list.map((t) => ({
    id: t.id || uid('typ'),
    name: t.name,
    area: String(t.area),
    bedrooms: String(t.bedrooms),
    suites: String(t.suites),
    parking: String(t.parking),
    price: String(t.price),
  }))
}

export function DevelopmentsPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [status, setStatus] = useState<DevelopmentStatus | ''>('')
  const [builderId, setBuilderId] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 6
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<DevelopmentView | null>(null)
  const [deleting, setDeleting] = useState<DevelopmentView | null>(null)
  const [busy, setBusy] = useState(false)
  const [typologies, setTypologies] = useState<TypologyDraft[]>([])

  const { data: builders } = useQuery(() => repositories.builders.listAll(), [])
  const { data: developers } = useQuery(() => repositories.developers.listAll(), [])

  const { data: result, loading, error, reload } = useQuery(
    () =>
      developmentService.list({
        search: debouncedSearch || undefined,
        status: status || undefined,
        builderId: builderId || undefined,
        page,
        pageSize,
        sortBy: 'createdAt',
        sortDir: 'desc',
      }),
    [debouncedSearch, status, builderId, page],
  )

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, status, builderId])

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: emptyValues })

  const builderOptions = useMemo(() => (builders ?? []).map((b) => ({ value: b.id, label: b.name })), [builders])
  const developerOptions = useMemo(() => (developers ?? []).map((d) => ({ value: d.id, label: d.name })), [developers])

  const openCreate = () => {
    setEditing(null)
    reset(emptyValues)
    setTypologies([])
    setFormOpen(true)
  }

  const openEdit = (dev: DevelopmentView) => {
    setEditing(dev)
    reset({
      name: dev.name,
      builderId: dev.builderId,
      developerId: dev.developerId ?? '',
      status: dev.status,
      state: dev.state,
      city: dev.city,
      neighborhood: dev.neighborhood,
      address: dev.address,
      deliveryDate: dev.deliveryDate ? dev.deliveryDate.slice(0, 10) : '',
      description: dev.description,
      images: dev.images.join('\n'),
      floorPlans: dev.floorPlans.join('\n'),
    })
    setTypologies(toDraft(dev.typologies))
    setFormOpen(true)
  }

  const addTypology = () => {
    setTypologies((prev) => [...prev, { id: uid('typ'), name: '', area: '', bedrooms: '2', suites: '1', parking: '1', price: '' }])
  }

  const updateTypology = (id: string, field: keyof Omit<TypologyDraft, 'id'>, value: string) => {
    setTypologies((prev) => prev.map((t) => (t.id === id ? { ...t, [field]: value } : t)))
  }

  const onSubmit = handleSubmit(async (values) => {
    if (!session) return
    const validTypologies: Typology[] = typologies
      .filter((t) => t.name.trim() && Number(t.price) > 0 && Number(t.area) > 0)
      .map((t) => ({
        id: t.id,
        name: t.name.trim(),
        area: Number(t.area) || 0,
        bedrooms: Number(t.bedrooms) || 0,
        suites: Number(t.suites) || 0,
        parking: Number(t.parking) || 0,
        price: Number(t.price) || 0,
      }))
    try {
      const payload = {
        name: values.name.trim(),
        builderId: values.builderId,
        developerId: values.developerId || null,
        address: values.address.trim(),
        city: values.city.trim(),
        state: values.state,
        neighborhood: values.neighborhood.trim(),
        description: values.description.trim(),
        images: values.images
          .split(/\n+/)
          .map((s) => s.trim())
          .filter(Boolean),
        floorPlans: values.floorPlans
          .split(/\n+/)
          .map((s) => s.trim())
          .filter(Boolean),
        typologies: validTypologies,
        status: values.status,
        deliveryDate: values.deliveryDate ? new Date(`${values.deliveryDate}T12:00:00`).toISOString() : undefined,
      }
      if (editing) {
        await developmentService.save(payload, session, editing.id)
        toast.success(`Empreendimento ${payload.name} atualizado.`)
      } else {
        await developmentService.save(payload, session)
        toast.success(`Empreendimento ${payload.name} cadastrado.`)
      }
      setFormOpen(false)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar o empreendimento.')
    }
  })

  const confirmDelete = async () => {
    if (!session || !deleting) return
    setBusy(true)
    try {
      await developmentService.remove(deleting.id, session)
      toast.success(`Empreendimento ${deleting.name} excluído.`)
      setDeleting(null)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível excluir o empreendimento.')
    } finally {
      setBusy(false)
    }
  }

  const hasFilters = Boolean(debouncedSearch || status || builderId)

  return (
    <div>
      <PageHeader
        eyebrow="Catálogo"
        title="Empreendimentos"
        subtitle="Gerencie lançamentos, obras e empreendimentos prontos. Cadastre tipologias, plantas e acompanhe os imóveis vinculados."
        actions={
          <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Novo empreendimento
          </Button>
        }
      />

      <div className="card mb-5 flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, bairro ou cidade..."
            className="field-input pl-10"
            aria-label="Buscar empreendimentos"
          />
        </div>
        <select value={builderId} onChange={(e) => setBuilderId(e.target.value)} className="field-input md:w-52" aria-label="Filtrar por construtora">
          <option value="">Todas as construtoras</option>
          {builderOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as DevelopmentStatus | '')} className="field-input md:w-44" aria-label="Filtrar por estágio">
          <option value="">Todos os estágios</option>
          {Object.entries(DEVELOPMENT_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !result ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : (result?.data.length ?? 0) === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Layers className="h-7 w-7" />}
            title={hasFilters ? 'Nenhum empreendimento encontrado' : 'Nenhum empreendimento cadastrado'}
            description={
              hasFilters
                ? 'Ajuste os filtros de busca para encontrar o empreendimento desejado.'
                : 'Cadastre o primeiro lançamento ou empreendimento para vinculá-lo aos imóveis e tipologias.'
            }
            action={
              hasFilters ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('')
                    setStatus('')
                    setBuilderId('')
                  }}
                >
                  Limpar filtros
                </Button>
              ) : (
                <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                  Cadastrar empreendimento
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {result?.data.map((dev) => (
              <article key={dev.id} className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-pop">
                <div className="relative aspect-[16/9] overflow-hidden bg-navy-100">
                  <SmartImage src={dev.images[0]} alt={dev.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                  <div className="absolute top-3 left-3">
                    <DevelopmentStatusBadge status={dev.status} />
                  </div>
                  <div className="absolute right-3 bottom-3 rounded-lg bg-navy-950/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
                    {dev.typologies.length} tipologia{dev.typologies.length === 1 ? '' : 's'} · {dev.propertiesCount} imóve{dev.propertiesCount === 1 ? 'l' : 'is'}
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="text-base leading-snug font-bold text-navy-900">{dev.name}</h3>
                  <p className="mt-1 flex items-center gap-1.5 text-[13px] text-slate-500">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-500" />
                    <span className="truncate">
                      {dev.neighborhood}, {dev.city}/{dev.state}
                    </span>
                  </p>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                    <Building className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{dev.builderName}</span>
                  </p>
                  <div className="mt-3 flex items-end justify-between gap-2 border-t border-line pt-3">
                    <div>
                      <p className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">A partir de</p>
                      <p className="font-display text-lg leading-tight font-extrabold text-navy-900">
                        {dev.priceFrom > 0 ? formatCurrency(dev.priceFrom) : 'Sob consulta'}
                      </p>
                    </div>
                    {dev.deliveryDate && <p className="text-[11px] font-medium text-slate-400">Entrega {formatDate(dev.deliveryDate, 'MM/yyyy')}</p>}
                  </div>
                  <div className="mt-4 flex items-center gap-2">
                    <Link
                      to={`/empreendimento/${dev.id}`}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-navy-900 px-3 text-[13px] font-semibold text-white transition hover:bg-navy-800"
                    >
                      <Eye className="h-4 w-4" /> Ver detalhes
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEdit(dev)}
                      aria-label={`Editar ${dev.name}`}
                      title="Editar empreendimento"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line text-navy-700 transition hover:bg-navy-50"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(dev)}
                      aria-label={`Excluir ${dev.name}`}
                      title="Excluir empreendimento"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line text-navy-700 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {result && result.total > pageSize && (
            <div className="card mt-5">
              <Pagination page={page} totalPages={Math.max(1, result.totalPages)} total={result.total} pageSize={pageSize} onPageChange={setPage} itemLabel="empreendimentos" />
            </div>
          )}
        </>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        size="xl"
        title={editing ? `Editar empreendimento — ${editing.name}` : 'Cadastrar novo empreendimento'}
        description="Informe localização, construtora, tipologias, plantas e fotos do empreendimento."
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" form="development-form" variant="accent" loading={isSubmitting}>
              {editing ? 'Salvar alterações' : 'Cadastrar empreendimento'}
            </Button>
          </>
        }
      >
        <form id="development-form" onSubmit={onSubmit} className="space-y-6" noValidate>
          <section>
            <h4 className="section-title mb-3">Identificação</h4>
            <div className="grid gap-4 sm:grid-cols-6">
              <Input label="Nome do empreendimento" required className="sm:col-span-4" placeholder="Ex.: Residencial Vista Mar" error={errors.name?.message} {...register('name')} />
              <Select label="Estágio" required className="sm:col-span-2" options={Object.entries(DEVELOPMENT_STATUS_LABELS).map(([value, label]) => ({ value, label }))} error={errors.status?.message} {...register('status')} />
              <Select label="Construtora" required className="sm:col-span-3" options={builderOptions} placeholder="Selecione..." error={errors.builderId?.message} {...register('builderId')} />
              <Select label="Incorporadora" className="sm:col-span-2" options={developerOptions} placeholder="Nenhuma" error={errors.developerId?.message} {...register('developerId')} />
              <Input label="Previsão de entrega" type="date" className="sm:col-span-1" error={errors.deliveryDate?.message} {...register('deliveryDate')} />
            </div>
          </section>

          <section>
            <h4 className="section-title mb-3">Localização</h4>
            <div className="grid gap-4 sm:grid-cols-6">
              <Select label="Estado" required className="sm:col-span-1" options={BRAZILIAN_STATES.map((uf) => ({ value: uf, label: uf }))} error={errors.state?.message} {...register('state')} />
              <Input label="Cidade" required className="sm:col-span-2" placeholder="Ex.: Balneário Camboriú" error={errors.city?.message} {...register('city')} />
              <Input label="Bairro" required className="sm:col-span-1" placeholder="Ex.: Barra Sul" error={errors.neighborhood?.message} {...register('neighborhood')} />
              <Input label="Endereço" required className="sm:col-span-2" placeholder="Rua, número" error={errors.address?.message} {...register('address')} />
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h4 className="section-title">Tipologias</h4>
                <p className="mt-0.5 text-xs text-slate-500">Cadastre as plantas disponíveis com metragem, dormitórios e valor. Linhas sem nome ou valor são ignoradas.</p>
              </div>
              <Button variant="subtle" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={addTypology}>
                Adicionar tipologia
              </Button>
            </div>
            {typologies.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-slate-50/60 px-4 py-6 text-center text-xs text-slate-500">
                Nenhuma tipologia cadastrada. Clique em <strong>Adicionar tipologia</strong> para incluir as plantas do empreendimento.
              </div>
            ) : (
              <div className="space-y-2.5">
                {typologies.map((t, index) => (
                  <div key={t.id} className="grid gap-2.5 rounded-xl border border-line bg-white p-3 sm:grid-cols-12">
                    <Input label={index === 0 ? 'Nome da tipologia' : undefined} className="sm:col-span-3" placeholder="Ex.: 3 dorm. com suíte" value={t.name} onChange={(e) => updateTypology(t.id, 'name', e.target.value)} aria-label={`Nome da tipologia ${index + 1}`} />
                    <Input label={index === 0 ? 'Área (m²)' : undefined} type="number" min={0} className="sm:col-span-1" placeholder="92" value={t.area} onChange={(e) => updateTypology(t.id, 'area', e.target.value)} aria-label={`Área da tipologia ${index + 1}`} />
                    <Input label={index === 0 ? 'Dorm.' : undefined} type="number" min={0} className="sm:col-span-1" value={t.bedrooms} onChange={(e) => updateTypology(t.id, 'bedrooms', e.target.value)} aria-label={`Dormitórios da tipologia ${index + 1}`} />
                    <Input label={index === 0 ? 'Suítes' : undefined} type="number" min={0} className="sm:col-span-1" value={t.suites} onChange={(e) => updateTypology(t.id, 'suites', e.target.value)} aria-label={`Suítes da tipologia ${index + 1}`} />
                    <Input label={index === 0 ? 'Vagas' : undefined} type="number" min={0} className="sm:col-span-1" value={t.parking} onChange={(e) => updateTypology(t.id, 'parking', e.target.value)} aria-label={`Vagas da tipologia ${index + 1}`} />
                    <Input label={index === 0 ? 'Valor (R$)' : undefined} type="number" min={0} className="sm:col-span-3" placeholder="1290000" value={t.price} onChange={(e) => updateTypology(t.id, 'price', e.target.value)} aria-label={`Valor da tipologia ${index + 1}`} />
                    <div className={`flex items-end ${index === 0 ? 'sm:pt-6' : ''}`}>
                      <button
                        type="button"
                        onClick={() => setTypologies((prev) => prev.filter((item) => item.id !== t.id))}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                        aria-label={`Remover tipologia ${index + 1}`}
                        title="Remover tipologia"
                      >
                        <Trash className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h4 className="section-title mb-3">Descrição, fotos e plantas</h4>
            <div className="grid gap-4">
              <Textarea label="Descrição" required placeholder="Diferenciais do empreendimento, lazer, localização..." error={errors.description?.message} {...register('description')} />
              <Textarea label="Fotos (URLs)" placeholder={'https://.../fachada.jpg\nhttps://.../lazer.jpg'} hint="Uma URL por linha. A primeira imagem será a capa." error={errors.images?.message} {...register('images')} />
              <Textarea label="Plantas (URLs)" placeholder={'https://.../planta-92m2.jpg'} hint="Uma URL por linha. As plantas aparecem na página do empreendimento." error={errors.floorPlans?.message} {...register('floorPlans')} />
            </div>
          </section>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Excluir empreendimento"
        message={`Tem certeza que deseja excluir o empreendimento ${deleting?.name ?? ''}? Os imóveis vinculados permanecerão cadastrados, mas sem vínculo com este empreendimento.`}
        confirmLabel="Excluir empreendimento"
      />
    </div>
  )
}
