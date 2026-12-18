import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bath,
  BedDouble,
  Building,
  Calendar,
  Car,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  House,
  Layers,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Ruler,
  Trash,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { PageHeader, SmartImage } from '@/components/ui/Misc'
import { DevelopmentStatusBadge } from '@/components/ui/StatusBadges'
import { PropertyCard } from '@/components/property/PropertyCard'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { developmentService } from '@/services/developments/developmentService'
import { propertyService, type PropertyView } from '@/services/properties/propertyService'
import type { Typology } from '@/types'
import { cn } from '@/utils/cn'
import { formatArea, formatCurrency, formatDate, formatMonthYear } from '@/utils/format'

export function DevelopmentDetailPage() {
  const { id = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const { toast } = useToast()
  const isBroker = session?.role === 'broker'
  const isMaster = session?.role === 'master' || session?.role === 'admin'
  const [imageIndex, setImageIndex] = useState(0)
  const [planUrl, setPlanUrl] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const { data, loading, error, reload } = useQuery(async () => {
    const dev = await developmentService.getById(id)
    if (!dev) return null
    const [properties, builder, developers, favoriteIds] = await Promise.all([
      propertyService.search({ developmentId: id, pageSize: 50, sortBy: 'price', sortDir: 'asc', viewerId: session?.userId }),
      repositories.builders.getById(dev.builderId),
      dev.developerId ? repositories.developers.listAll() : Promise.resolve([]),
      isBroker && session ? propertyService.listFavoriteIds(session.userId) : Promise.resolve<string[]>([]),
    ])
    const developer = dev.developerId ? (developers.find((d) => d.id === dev.developerId) ?? null) : null
    return { development: dev, properties: properties.data, builder, developer, favoriteIds }
  }, [id, isBroker, session?.userId])

  useEffect(() => {
    setImageIndex(0)
  }, [id])

  if (error) return <ErrorState message={error} onRetry={reload} />

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="aspect-[21/9] w-full rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <Skeleton className="h-72 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="card">
        <EmptyState
          icon={<Layers className="h-7 w-7" />}
          title="Empreendimento não encontrado"
          description="O empreendimento pode ter sido removido do catálogo ou o endereço está incorreto."
          action={
            <Button leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate(-1)}>
              Voltar
            </Button>
          }
        />
      </div>
    )
  }

  const { development, properties, builder, developer, favoriteIds } = data
  const images = development.images.length > 0 ? development.images : ['']
  const currentImage = images[Math.min(imageIndex, images.length - 1)]
  const priceFrom = development.priceFrom > 0 ? development.priceFrom : null
  const priceTo = development.priceTo > 0 ? development.priceTo : null
  const totalParking = development.typologies.reduce((min, t) => Math.min(min, t.parking), Number.POSITIVE_INFINITY)

  const handleDelete = async () => {
    if (!session) return
    setDeleting(true)
    try {
      await developmentService.remove(development.id, session)
      toast.success(`Empreendimento ${development.name} excluído.`)
      setDeleteOpen(false)
      navigate('/master/empreendimentos')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível excluir o empreendimento.')
    } finally {
      setDeleting(false)
    }
  }

  const toggleFavorite = async (target: PropertyView) => {
    if (!session || !isBroker) return
    try {
      const active = await propertyService.toggleFavorite(session.userId, target.id)
      toast.success(active ? `${target.code} adicionado aos favoritos.` : `${target.code} removido dos favoritos.`)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível atualizar os favoritos.')
    }
  }

  const typologyColumns: Column<Typology>[] = [
    {
      key: 'name',
      header: 'Tipologia',
      render: (row) => (
        <div>
          <p className="font-semibold text-navy-900">{row.name}</p>
          <p className="text-xs text-slate-500">{formatArea(row.area)} de área privativa</p>
        </div>
      ),
    },
    {
      key: 'bedrooms',
      header: 'Dormitórios',
      align: 'center',
      render: (row) => (
        <span className="inline-flex items-center gap-1.5">
          <BedDouble className="h-4 w-4 text-slate-400" />
          {row.bedrooms}
        </span>
      ),
    },
    {
      key: 'suites',
      header: 'Suítes',
      align: 'center',
      hideOnMobile: true,
      render: (row) => (
        <span className="inline-flex items-center gap-1.5">
          <Bath className="h-4 w-4 text-slate-400" />
          {row.suites}
        </span>
      ),
    },
    {
      key: 'parking',
      header: 'Vagas',
      align: 'center',
      hideOnMobile: true,
      render: (row) => (
        <span className="inline-flex items-center gap-1.5">
          <Car className="h-4 w-4 text-slate-400" />
          {row.parking}
        </span>
      ),
    },
    {
      key: 'price',
      header: 'A partir de',
      align: 'right',
      render: (row) => <span className="font-display text-base font-extrabold text-navy-900">{formatCurrency(row.price)}</span>,
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-navy-700 transition hover:bg-navy-50 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </button>
        <div className="flex flex-wrap items-center gap-2">
          {isBroker && (
            <Link
              to="/corretor/busca"
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[13px] font-semibold text-navy-900 transition hover:border-navy-300 hover:bg-navy-50/60"
            >
              <House className="h-4 w-4" />
              Buscar imóveis
            </Link>
          )}
          {isMaster && (
            <>
              <Link
                to="/master/empreendimentos"
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[13px] font-semibold text-navy-900 transition hover:border-navy-300 hover:bg-navy-50/60"
              >
                <Pencil className="h-4 w-4" />
                Gerenciar empreendimentos
              </Link>
              <Button variant="danger" size="sm" leftIcon={<Trash className="h-4 w-4" />} onClick={() => setDeleteOpen(true)}>
                Excluir
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Galeria */}
      <section className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-navy-100 sm:aspect-[21/9]">
        <SmartImage src={currentImage} alt={development.name} className="h-full w-full object-cover" />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-navy-950/70 to-transparent p-4 pb-10">
          <div className="flex flex-wrap gap-1.5">
            <DevelopmentStatusBadge status={development.status} />
            {development.typologies.length > 0 && (
              <Badge tone="slate" className="bg-white/95 shadow-sm ring-0">
                {development.typologies.length} tipologia{development.typologies.length === 1 ? '' : 's'}
              </Badge>
            )}
          </div>
          {images.length > 1 && (
            <span className="rounded-md bg-navy-950/70 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur">
              {Math.min(imageIndex, images.length - 1) + 1} / {images.length}
            </span>
          )}
        </div>
        {images.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Foto anterior"
              onClick={() => setImageIndex((i) => (i - 1 + images.length) % images.length)}
              className="absolute top-1/2 left-3 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow-sm backdrop-blur transition hover:bg-white"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Próxima foto"
              onClick={() => setImageIndex((i) => (i + 1) % images.length)}
              className="absolute top-1/2 right-3 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow-sm backdrop-blur transition hover:bg-white"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </section>

      {images.length > 1 && (
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {images.map((img, idx) => (
            <button
              key={`${img}-${idx}`}
              type="button"
              onClick={() => setImageIndex(idx)}
              aria-label={`Ver foto ${idx + 1}`}
              aria-current={imageIndex === idx}
              className={cn(
                'h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition',
                imageIndex === idx ? 'border-accent-500 ring-2 ring-accent-500/20' : 'border-transparent opacity-80 hover:opacity-100',
              )}
            >
              <SmartImage src={img} alt={`${development.name} — foto ${idx + 1}`} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <section className="card p-5 sm:p-6">
            <PageHeader eyebrow="Empreendimento" title={development.name} subtitle={`${development.address} — ${development.neighborhood}, ${development.city}/${development.state}`} />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-line bg-slate-50/60 px-3.5 py-3">
                <Calendar className="h-4.5 w-4.5 text-navy-600" />
                <p className="mt-2 font-display text-lg leading-none font-extrabold text-navy-900">
                  {development.deliveryDate ? formatMonthYear(development.deliveryDate) : '—'}
                </p>
                <p className="mt-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Entrega prevista</p>
              </div>
              <div className="rounded-xl border border-line bg-slate-50/60 px-3.5 py-3">
                <Layers className="h-4.5 w-4.5 text-navy-600" />
                <p className="mt-2 font-display text-lg leading-none font-extrabold text-navy-900">{development.typologies.length}</p>
                <p className="mt-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Tipologias</p>
              </div>
              <div className="rounded-xl border border-line bg-slate-50/60 px-3.5 py-3">
                <House className="h-4.5 w-4.5 text-navy-600" />
                <p className="mt-2 font-display text-lg leading-none font-extrabold text-navy-900">{properties.length}</p>
                <p className="mt-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Imóveis vinculados</p>
              </div>
              <div className="rounded-xl border border-line bg-slate-50/60 px-3.5 py-3">
                <Car className="h-4.5 w-4.5 text-navy-600" />
                <p className="mt-2 font-display text-lg leading-none font-extrabold text-navy-900">
                  {Number.isFinite(totalParking) ? `${totalParking}+` : '—'}
                </p>
                <p className="mt-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Vagas por unidade</p>
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="section-title mb-3">Sobre o empreendimento</h2>
            <p className="text-sm leading-relaxed whitespace-pre-line text-slate-600">{development.description}</p>
          </section>

          <section>
            <h2 className="section-title mb-1">Tipologias disponíveis</h2>
            <p className="mb-4 text-xs text-slate-500">Plantas, metragens e valores de referência por unidade.</p>
            <DataTable
              columns={typologyColumns}
              data={development.typologies}
              rowKey={(t) => t.id}
              dense
              empty={
                <EmptyState
                  icon={<Ruler className="h-7 w-7" />}
                  title="Nenhuma tipologia cadastrada"
                  description="As tipologias deste empreendimento ainda não foram detalhadas."
                />
              }
            />
          </section>

          {development.floorPlans.length > 0 && (
            <section>
              <h2 className="section-title mb-1">Plantas e implantação</h2>
              <p className="mb-4 text-xs text-slate-500">Clique em uma planta para ampliar.</p>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {development.floorPlans.map((plan, idx) => (
                  <button
                    key={`${plan}-${idx}`}
                    type="button"
                    onClick={() => setPlanUrl(plan)}
                    className="group overflow-hidden rounded-2xl border border-line bg-white text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-pop"
                  >
                    <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                      <SmartImage src={plan} alt={`Planta ${idx + 1} — ${development.name}`} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                    </div>
                    <p className="px-3.5 py-2.5 text-[13px] font-semibold text-navy-900">Planta {idx + 1}</p>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="section-title">Imóveis vinculados</h2>
                <p className="mt-1 text-xs text-slate-500">Unidades e imóveis deste empreendimento disponíveis na plataforma.</p>
              </div>
              {isBroker && properties.length > 0 && (
                <Link
                  to="/corretor/busca"
                  state={{ filters: { developmentId: development.id } }}
                  className="text-[13px] font-semibold text-navy-700 hover:text-accent-600"
                >
                  Buscar com filtros deste empreendimento
                </Link>
              )}
            </div>
            {properties.length === 0 ? (
              <div className="card">
                <EmptyState
                  icon={<House className="h-7 w-7" />}
                  title="Nenhum imóvel vinculado"
                  description="Ainda não há imóveis cadastrados para este empreendimento. Em breve novas unidades estarão disponíveis."
                />
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {properties.map((item) => (
                  <PropertyCard
                    key={item.id}
                    property={item}
                    showFavorite={isBroker}
                    isFavorite={favoriteIds.includes(item.id)}
                    onToggleFavorite={(p) => void toggleFavorite(p)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Lateral */}
        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <section className="card p-5 sm:p-6">
            <p className="text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">Faixa de preço</p>
            {priceFrom ? (
              <>
                <p className="mt-1 font-display text-[28px] leading-none font-extrabold tracking-tight text-navy-900">{formatCurrency(priceFrom)}</p>
                <p className="mt-1.5 text-[13px] text-slate-500">
                  a partir de{priceTo && priceTo > priceFrom ? ` · até ${formatCurrency(priceTo)}` : ''}
                </p>
              </>
            ) : (
              <p className="mt-1 text-lg font-bold text-navy-900">Sob consulta</p>
            )}
            <div className="mt-4 space-y-2 border-t border-line pt-4 text-[13px] text-slate-600">
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-slate-400" />
                {development.neighborhood}, {development.city}/{development.state}
              </p>
              <p className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-slate-400" />
                Entrega em {development.deliveryDate ? formatDate(development.deliveryDate, 'MM/yyyy') : '—'}
              </p>
              <p className="flex items-start gap-2">
                <Building className="h-4 w-4 shrink-0 text-slate-400" />
                <span>
                  Construtora: <strong className="font-semibold text-navy-900">{development.builderName}</strong>
                </span>
              </p>
            </div>
          </section>

          {builder && (
            <section className="card p-5">
              <h3 className="section-title mb-3">Construtora</h3>
              <p className="text-sm font-bold text-navy-900">{builder.name}</p>
              {builder.description && <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">{builder.description}</p>}
              <dl className="mt-3 space-y-2 text-[13px] text-slate-600">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  {builder.city}/{builder.state}
                </div>
                {builder.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-slate-400" />
                    {builder.phone}
                  </div>
                )}
                {builder.email && (
                  <div className="flex items-center gap-2 break-all">
                    <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                    {builder.email}
                  </div>
                )}
                {builder.website && (
                  <div className="flex items-center gap-2">
                    <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                    {builder.website}
                  </div>
                )}
              </dl>
            </section>
          )}

          {developer && (
            <section className="card p-5">
              <h3 className="section-title mb-3">Incorporadora</h3>
              <p className="text-sm font-bold text-navy-900">{developer.name}</p>
              {developer.description && <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">{developer.description}</p>}
              <p className="mt-3 flex items-center gap-2 text-[13px] text-slate-600">
                <MapPin className="h-4 w-4 text-slate-400" />
                {developer.city}/{developer.state}
              </p>
            </section>
          )}
        </aside>
      </div>

      {/* Modal de planta ampliada */}
      <Modal open={planUrl !== null} onClose={() => setPlanUrl(null)} title="Planta ampliada" description={development.name} size="xl">
        {planUrl && (
          <div className="overflow-hidden rounded-xl border border-line bg-slate-50">
            <SmartImage src={planUrl} alt={`Planta ampliada — ${development.name}`} className="max-h-[70vh] w-full object-contain" />
          </div>
        )}
      </Modal>

      {isMaster && (
        <ConfirmDialog
          open={deleteOpen}
          onClose={() => setDeleteOpen(false)}
          onConfirm={handleDelete}
          loading={deleting}
          title="Excluir empreendimento"
          message={`Tem certeza que deseja excluir "${development.name}"? Os imóveis vinculados serão mantidos, mas ficarão sem empreendimento associado. Esta ação não pode ser desfeita.`}
          confirmLabel="Excluir empreendimento"
          cancelLabel="Manter"
        />
      )}
    </div>
  )
}
