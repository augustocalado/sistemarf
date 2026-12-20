import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRightLeft,
  Bath,
  BedDouble,
  Building,
  BuildingComplex,
  Calendar,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Heart,
  House,
  Layers,
  Lock,
  Mail,
  MapPin,
  Maximize,
  MessageCircle,
  Pencil,
  Phone,
  Search,
  Tag,
  TrendingDown,
  TrendingUp,
  UserRound,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { PageHeader, SmartImage } from '@/components/ui/Misc'
import { DevelopmentStatusBadge, PropertyStatusBadge } from '@/components/ui/StatusBadges'
import { PropertyCard } from '@/components/property/PropertyCard'
import { PropertyFormModal } from '@/components/property/PropertyFormModal'
import { PropertyFeaturesDisplay } from '@/components/property/PropertyFeaturesDisplay'
import { SocialLinksButtons } from '@/components/social/SocialLinksBar'
import { TransferPropertyModal } from '@/components/property/TransferPropertyModal'
import { PROPERTY_PURPOSE_LABELS, PROPERTY_TYPE_LABELS } from '@/config/app'
import { canManageProperty } from '@/config/permissions'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { propertyContactService } from '@/services/contacts/propertyContactService'
import { propertyService, toProperty, type PropertyView } from '@/services/properties/propertyService'
import { cn } from '@/utils/cn'
import { formatArea, formatCurrency, formatDateTime, formatRelative } from '@/utils/format'
import { downloadBrokerPropertiesExcel, downloadSinglePropertyExcel } from '@/utils/exportPropertiesExcel'
import { buildPropertyShareText, openWhatsApp } from '@/utils/share'

export function PropertyDetailPage() {
  const { id = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const { toast } = useToast()
  const isBroker = session?.role === 'broker'
  const isAdmin = session?.role === 'master' || session?.role === 'admin'
  const [imageIndex, setImageIndex] = useState(0)
  const [editOpen, setEditOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [favBusy, setFavBusy] = useState(false)
  const [downloadingSingle, setDownloadingSingle] = useState(false)
  const [downloadingBroker, setDownloadingBroker] = useState(false)

  const { data, loading, error, reload } = useQuery(async () => {
    const detail = await propertyService.getDetail(id, session?.userId)
    if (!detail) return null
    const favoriteIds = isBroker && session ? await propertyService.listFavoriteIds(session.userId) : []
    return { ...detail, favoriteIds }
  }, [id, session?.userId, isBroker])

  useEffect(() => {
    setImageIndex(0)
    setEditOpen(false)
    setTransferOpen(false)
  }, [id])

  if (error) return <ErrorState message={error} onRetry={reload} />

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-40" />
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-5">
            <Skeleton className="aspect-[16/9] w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-[420px] w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="card">
        <EmptyState
          icon={<House className="h-7 w-7" />}
          title="Imóvel não encontrado"
          description="O imóvel que você procura pode ter sido removido da carteira ou o endereço está incorreto."
          action={
            <Button leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate(-1)}>
              Voltar
            </Button>
          }
        />
      </div>
    )
  }

  const { property, development, similar, priceHistory, favoriteIds } = data
  const images = property.images.length > 0 ? property.images : ['']
  const currentImage = images[Math.min(imageIndex, images.length - 1)]
  const isFavorite = favoriteIds.includes(property.id)
  const canEdit = canManageProperty(session, property)
  const isOwner = Boolean(session && property.createdByUserId === session.userId)
  const shareText = buildPropertyShareText(property)
  const isRent = property.purpose === 'locacao'

  const handleContactWhatsApp = () => {
    if (!isOwner) {
      void propertyContactService.recordContact({
        property,
        channel: 'whatsapp_internal',
        viewerUserId: session?.userId ?? null,
      })
    }
    if (!property.contactPhone) {
      toast.info('O anunciante não cadastrou número de WhatsApp. Abrindo WhatsApp para escolher o contato.')
    }
    openWhatsApp(shareText, property.contactPhone)
  }

  const toggleFavorite = async (target: PropertyView) => {
    if (!session || !isBroker) {
      toast.info('Os favoritos estão disponíveis para contas de corretor.')
      return
    }
    setFavBusy(true)
    try {
      const active = await propertyService.toggleFavorite(session.userId, target.id)
      toast.success(
        active ? `${target.code} adicionado aos seus favoritos.` : `${target.code} removido dos seus favoritos.`,
        active ? 'Favorito salvo' : 'Favorito removido',
      )
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível atualizar os favoritos.')
    } finally {
      setFavBusy(false)
    }
  }

  const specs = [
    { label: 'Área privativa', value: formatArea(property.area), icon: Maximize },
    { label: 'Dormitórios', value: `${property.bedrooms}`, icon: BedDouble },
    { label: 'Suítes', value: `${property.suites}`, icon: Bath },
    { label: 'Banheiros', value: `${property.bathrooms}`, icon: Bath },
    { label: 'Vagas', value: `${property.parking}`, icon: Car },
  ]

  const prevImage = () => setImageIndex((i) => (i - 1 + images.length) % images.length)
  const nextImage = () => setImageIndex((i) => (i + 1) % images.length)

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
          {session?.role === 'broker' && (
            <>
              <Link
                to="/corretor/imoveis"
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[13px] font-semibold text-navy-900 transition hover:border-navy-300 hover:bg-navy-50/60"
              >
                <House className="h-4 w-4" />
                Meus imóveis
              </Link>
              <Link
                to="/corretor/busca"
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[13px] font-semibold text-navy-900 transition hover:border-navy-300 hover:bg-navy-50/60"
              >
                <Search className="h-4 w-4" />
                Buscar imóveis
              </Link>
            </>
          )}
          {session?.role === 'company' && (
            <Link
              to="/imobiliaria/imoveis"
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[13px] font-semibold text-navy-900 transition hover:border-navy-300 hover:bg-navy-50/60"
            >
              <House className="h-4 w-4" />
              Meus imóveis
            </Link>
          )}
          {session?.role === 'master' && (
            <Link
              to="/master/imoveis"
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[13px] font-semibold text-navy-900 transition hover:border-navy-300 hover:bg-navy-50/60"
            >
              <House className="h-4 w-4" />
              Todos os imóveis
            </Link>
          )}
        </div>
      </div>

      {/* Galeria */}
      <section className="grid min-w-0 gap-2.5 lg:grid-cols-[1fr_220px]">
        <div className="relative min-w-0 aspect-[16/10] overflow-hidden rounded-2xl bg-navy-100 sm:aspect-[16/9]">
          <SmartImage src={currentImage} alt={property.title} className="h-full w-full object-cover" />
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            <Badge tone={property.purpose === 'lancamento' ? 'orange' : property.purpose === 'locacao' ? 'purple' : 'navy'} className="shadow-sm">
              {PROPERTY_PURPOSE_LABELS[property.purpose]}
            </Badge>
            <Badge tone="slate" className="bg-white/95 shadow-sm ring-0">
              {PROPERTY_TYPE_LABELS[property.type]}
            </Badge>
            <PropertyStatusBadge status={property.status} />
          </div>
          <span className="absolute top-3 right-3 rounded-md bg-navy-950/75 px-2.5 py-1 text-xs font-bold tracking-wide text-white backdrop-blur">
            {property.code}
          </span>
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={prevImage}
                aria-label="Foto anterior"
                className="absolute top-1/2 left-3 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow-sm backdrop-blur transition hover:bg-white"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={nextImage}
                aria-label="Próxima foto"
                className="absolute top-1/2 right-3 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow-sm backdrop-blur transition hover:bg-white"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
              <span className="absolute right-3 bottom-3 rounded-md bg-navy-950/75 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur">
                {Math.min(imageIndex, images.length - 1) + 1} / {images.length}
              </span>
            </>
          )}
        </div>
        <div className="flex min-w-0 gap-2.5 overflow-x-auto lg:grid lg:grid-cols-2 lg:grid-rows-3 lg:overflow-visible">
          {images.slice(0, 6).map((img, idx) => (
            <button
              key={`${img}-${idx}`}
              type="button"
              onClick={() => setImageIndex(idx)}
              aria-label={`Ver foto ${idx + 1}`}
              aria-current={imageIndex === idx}
              className={cn(
                'relative h-20 w-28 shrink-0 overflow-hidden rounded-xl border-2 transition lg:h-full lg:w-full',
                imageIndex === idx ? 'border-accent-500 ring-2 ring-accent-500/20' : 'border-transparent opacity-80 hover:opacity-100',
              )}
            >
              <SmartImage src={img} alt={`${property.title} — foto ${idx + 1}`} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      </section>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          {/* Título e localização */}
          <section className="card min-w-0 p-4 sm:p-6">
            <h1 className="break-words font-display text-2xl leading-tight font-extrabold text-navy-900 sm:text-[28px]">{property.title}</h1>
            <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent-500" />
              <span>
                {property.canViewPrivate && property.address ? `${property.address} — ` : ''}
                {property.neighborhood}, {property.city}/{property.state}
              </span>
            </p>
            {property.canViewPrivate ? (
              property.ownerName || property.ownerContact ? (
                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-600">
                  {property.ownerName && (
                    <p className="flex items-start gap-1.5">
                      <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-accent-500" />
                      <span>
                        Proprietário: <strong className="font-semibold text-navy-900">{property.ownerName}</strong>
                      </span>
                    </p>
                  )}
                  {property.ownerContact && (
                    <p className="flex items-start gap-1.5">
                      <Phone className="mt-0.5 h-4 w-4 shrink-0 text-accent-500" />
                      <span>
                        Contato do proprietário: <strong className="font-semibold text-navy-900">{property.ownerContact}</strong>
                      </span>
                    </p>
                  )}
                </div>
              ) : null
            ) : (
              <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>O endereço completo, o nome e o contato do proprietário são visíveis apenas para quem cadastrou o imóvel.</span>
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                Publicado {formatRelative(property.createdAt)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Atualizado em {formatDateTime(property.updatedAt)}
              </span>
              {property.condoFee ? (
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5" />
                  Condomínio {formatCurrency(property.condoFee)}/mês
                </span>
              ) : null}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {specs.map((s) => (
                <div key={s.label} className="rounded-xl border border-line bg-slate-50/60 px-3.5 py-3">
                  <s.icon className="h-4.5 w-4.5 text-navy-600" />
                  <p className="mt-2 font-display text-lg leading-none font-extrabold text-navy-900">{s.value}</p>
                  <p className="mt-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{s.label}</p>
                </div>
              ))}
            </div>

            {property.salesCommission && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
                <span className="inline-flex items-center gap-2 font-bold">
                  <Lock className="h-4 w-4 text-amber-600" />
                  Comissão da venda (restrito a corretores e imobiliárias)
                </span>
                <span className="rounded-lg bg-white px-3 py-1 font-display text-sm font-extrabold text-navy-900 ring-1 ring-amber-200">
                  {property.salesCommission}
                </span>
              </div>
            )}

            {(property.paymentDirectFinancing ||
              property.paymentBankFinancing ||
              property.paymentMcmv ||
              property.belowAppraisal ||
              property.acceptsExchange ||
              property.isMultipropriedade) && (
              <div className="mt-4 border-t border-line pt-4">
                <p className="mb-2 text-[11px] font-bold tracking-wider text-slate-400 uppercase">Condições de pagamento</p>
                <div className="flex flex-wrap gap-2">
                  {property.paymentDirectFinancing && (
                    <Badge tone="navy">
                      Financiamento Direto
                      {property.directFinancingDownPayment !== undefined && property.directFinancingDownPayment > 0
                        ? ` · Entrada ${formatCurrency(property.directFinancingDownPayment)}`
                        : ''}
                    </Badge>
                  )}
                  {property.paymentBankFinancing && <Badge tone="blue">Financiamento Bancário</Badge>}
                  {property.paymentMcmv && <Badge tone="green">Minha Casa Minha Vida</Badge>}
                  {property.belowAppraisal && <Badge tone="orange">Preço abaixo do laudo</Badge>}
                  {property.acceptsExchange && <Badge tone="purple">Aceita Permuta</Badge>}
                  {property.isMultipropriedade && <Badge tone="slate">Multipropriedade</Badge>}
                </div>
              </div>
            )}
          </section>

          {/* Descrição */}
          <section className="card p-5 sm:p-6">
            <h2 className="section-title mb-3">Sobre o imóvel</h2>
            <p className="text-sm leading-relaxed whitespace-pre-line text-slate-600">{property.description}</p>
          </section>

          {/* Diferenciais */}
          {property.features.length > 0 && (
            <section className="card p-5 sm:p-6">
              <h2 className="section-title mb-4">Comodidades e diferenciais</h2>
              <PropertyFeaturesDisplay features={property.features} />
            </section>
          )}

          {/* Empreendimento vinculado */}
          {development && (
            <section className="card overflow-hidden">
              <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                <SmartImage src={development.images[0]} alt={development.name} className="h-28 w-full shrink-0 rounded-xl object-cover sm:w-44" />
                <div className="min-w-0 flex-1">
                  <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-accent-600 uppercase">
                    <Layers className="h-3.5 w-3.5" />
                    Empreendimento vinculado
                  </p>
                  <h3 className="text-lg font-bold text-navy-900">{development.name}</h3>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {development.neighborhood}, {development.city}/{development.state}
                  </p>
                  <div className="mt-2">
                    <DevelopmentStatusBadge status={development.status} />
                  </div>
                </div>
                <Link
                  to={`/empreendimento/${development.id}`}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white transition hover:bg-navy-800"
                >
                  Ver empreendimento
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
            </section>
          )}

          {/* Histórico de preços */}
          <section className="card p-5 sm:p-6">
            <h2 className="section-title mb-1">Histórico de preços</h2>
            <p className="mb-4 text-xs text-slate-500">Acompanhe as alterações de valor registradas para este imóvel.</p>
            {priceHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-slate-50/60 px-4 py-6 text-center text-sm text-slate-500">
                O valor deste imóvel não sofreu alterações desde o cadastro.
              </div>
            ) : (
              <ol className="space-y-3">
                {priceHistory.map((entry) => {
                  const increased = entry.newPrice >= entry.oldPrice
                  const diff = entry.newPrice - entry.oldPrice
                  return (
                    <li key={entry.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line px-4 py-3">
                      <span
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                          increased ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600',
                        )}
                      >
                        {increased ? <TrendingUp className="h-4.5 w-4.5" /> : <TrendingDown className="h-4.5 w-4.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-navy-900">
                          {formatCurrency(entry.oldPrice)} <span className="text-slate-400">→</span> {formatCurrency(entry.newPrice)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatDateTime(entry.changedAt)} · por {entry.userName}
                        </p>
                      </div>
                      <span className={cn('text-xs font-bold', increased ? 'text-emerald-600' : 'text-red-600')}>
                        {increased ? '+' : '−'}
                        {formatCurrency(Math.abs(diff))}
                      </span>
                    </li>
                  )
                })}
              </ol>
            )}
          </section>
        </div>

        {/* Coluna lateral */}
        <aside className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:self-start">
          <section className="card min-w-0 p-4 sm:p-6">
            <p className="text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">{isRent ? 'Valor do aluguel' : 'Valor de venda'}</p>
            <p className="mt-1 font-display text-[32px] leading-none font-extrabold tracking-tight text-navy-900">
              {formatCurrency(property.price)}
              {isRent && <span className="text-base font-semibold text-slate-500">/mês</span>}
            </p>
            {property.condoFee ? <p className="mt-2 text-xs text-slate-500">Condomínio de {formatCurrency(property.condoFee)}/mês</p> : null}

            <div className="mt-5 space-y-2.5">
              {isOwner ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    className="min-w-[180px] flex-1"
                    size="lg"
                    variant="success"
                    leftIcon={<MessageCircle className="h-4.5 w-4.5" />}
                    onClick={() => openWhatsApp(shareText)}
                  >
                    Compartilhar no WhatsApp
                  </Button>
                  <SocialLinksButtons
                    instagramUrl={property.contactInstagram}
                    facebookUrl={property.contactFacebook}
                    tiktokUrl={property.contactTiktok}
                    advertiserName={property.contactName}
                  />
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      className="min-w-[180px] flex-1"
                      size="lg"
                      variant="success"
                      leftIcon={<MessageCircle className="h-4.5 w-4.5" />}
                      onClick={handleContactWhatsApp}
                    >
                      Falar no WhatsApp
                    </Button>
                    <SocialLinksButtons
                      instagramUrl={property.contactInstagram}
                      facebookUrl={property.contactFacebook}
                      tiktokUrl={property.contactTiktok}
                      advertiserName={property.contactName}
                    />
                  </div>
                  <Button
                    className="w-full"
                    variant="outline"
                    leftIcon={<MessageCircle className="h-4 w-4 text-emerald-600" />}
                    onClick={() => openWhatsApp(shareText)}
                  >
                    Compartilhar com cliente
                  </Button>
                </>
              )}
              <Button
                className="w-full"
                variant="outline"
                loading={downloadingSingle}
                leftIcon={<Download className="h-4.5 w-4.5" />}
                onClick={async () => {
                  setDownloadingSingle(true)
                  try {
                    const { embeddedPhotos } = await downloadSinglePropertyExcel(property)
                    toast.success(`Excel do imóvel ${property.code} baixado${embeddedPhotos > 0 ? ` com ${embeddedPhotos} foto(s) anexada(s)` : ''}.`)
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Não foi possível baixar o Excel.')
                  } finally {
                    setDownloadingSingle(false)
                  }
                }}
              >
                Baixar imóvel (Excel + fotos)
              </Button>
              <Button
                className="w-full"
                variant="outline"
                loading={downloadingBroker}
                leftIcon={<FileSpreadsheet className="h-4.5 w-4.5" />}
                onClick={async () => {
                  setDownloadingBroker(true)
                  try {
                    const { count, embeddedPhotos } = await downloadBrokerPropertiesExcel({
                      createdByUserId: property.createdByUserId,
                      contactName: property.contactName,
                      viewerId: session?.userId,
                    })
                    toast.success(`Excel com ${count} imóvel(is) de ${property.contactName} baixado${embeddedPhotos > 0 ? ` (${embeddedPhotos} foto(s) anexada(s))` : ''}.`)
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Não foi possível baixar os imóveis deste corretor.')
                  } finally {
                    setDownloadingBroker(false)
                  }
                }}
              >
                Baixar imóveis de {property.contactName}
              </Button>
              {property.pdfUrl && (
                <a
                  href={property.pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-navy-200 bg-navy-50/70 px-4 text-sm font-semibold text-navy-900 transition hover:border-accent-400 hover:bg-accent-50 hover:text-accent-700"
                >
                  <FileText className="h-4.5 w-4.5" />
                  Abrir PDF do imóvel
                  <ExternalLink className="h-3.5 w-3.5 opacity-70" />
                </a>
              )}
              {isBroker ? (
                <Button
                  className="w-full"
                  variant="outline"
                  loading={favBusy}
                  leftIcon={<Heart className={cn('h-4.5 w-4.5', isFavorite && 'fill-current text-accent-500')} />}
                  onClick={() => void toggleFavorite(property)}
                >
                  {isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                </Button>
              ) : (
                <div className="flex items-start gap-2 rounded-xl bg-navy-50/70 px-3.5 py-3 text-xs leading-relaxed text-navy-800">
                  <Heart className="mt-0.5 h-4 w-4 shrink-0 text-accent-500" />
                  {isFavorite
                    ? 'Este imóvel está nos seus favoritos.'
                    : 'Apenas corretores podem salvar imóveis nos favoritos.'}
                </div>
              )}
              {canEdit && (
                <Button className="w-full" variant="primary" leftIcon={<Pencil className="h-4 w-4" />} onClick={() => setEditOpen(true)}>
                  Editar imóvel
                </Button>
              )}
              {isAdmin && (
                <Button
                  className="w-full"
                  variant="outline"
                  leftIcon={<ArrowRightLeft className="h-4 w-4 text-accent-600" />}
                  onClick={() => setTransferOpen(true)}
                >
                  Transferir propriedade
                </Button>
              )}
            </div>

            <div className="mt-5 space-y-2 border-t border-line pt-4 text-[13px] text-slate-600">
              <p className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-slate-400" />
                Código <strong className="ml-auto text-navy-900">{property.code}</strong>
              </p>
              <p className="flex items-center gap-2">
                <House className="h-4 w-4 text-slate-400" />
                Finalidade <strong className="ml-auto text-navy-900">{PROPERTY_PURPOSE_LABELS[property.purpose]}</strong>
              </p>
              <p className="flex items-center gap-2">
                <Building className="h-4 w-4 text-slate-400" />
                Tipo <strong className="ml-auto text-navy-900">{PROPERTY_TYPE_LABELS[property.type]}</strong>
              </p>
            </div>
          </section>

          {/* Anunciante */}
          <section className="card p-5">
            <h3 className="section-title mb-4">Anunciado por</h3>
            <dl className="space-y-3 text-[13px]">
              <div>
                <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                  {property.contactRole === 'broker'
                    ? 'Corretor responsável'
                    : property.contactRole === 'company'
                      ? 'Imobiliária responsável'
                      : 'Responsável pelo anúncio'}
                </dt>
                <dd className="mt-0.5 flex items-center gap-2 font-semibold text-navy-900">
                  {property.contactRole === 'broker' ? (
                    <UserRound className="h-4 w-4 text-navy-600" />
                  ) : (
                    <BuildingComplex className="h-4 w-4 text-navy-600" />
                  )}
                  {property.contactName}
                </dd>
                {property.contactCreci && (
                  <dd className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                    <Tag className="h-3.5 w-3.5 text-slate-400" />
                    CRECI {property.contactCreci}
                  </dd>
                )}
                {property.contactCompanyName && (
                  <dd className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                    <BuildingComplex className="h-3.5 w-3.5 text-slate-400" />
                    {property.contactCompanyName}
                  </dd>
                )}
              </div>
              {(property.contactPhone || property.contactEmail) && (
                <div className="space-y-2 border-t border-line pt-3">
                  {property.contactPhone && (
                    <>
                      <button
                        type="button"
                        onClick={handleContactWhatsApp}
                        className="flex w-full items-center gap-2 rounded-xl bg-emerald-50/80 px-3 py-2 text-left font-semibold text-emerald-700 transition hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>WhatsApp: {property.contactPhone}</span>
                      </button>
                      <a
                        href={`tel:${property.contactPhone.replace(/[^\d+]/g, '')}`}
                        onClick={() => {
                          if (!isOwner) {
                            void propertyContactService.recordContact({
                              property,
                              channel: 'phone',
                              viewerUserId: session?.userId ?? null,
                            })
                          }
                        }}
                        className="flex items-center gap-2 text-slate-600 transition hover:text-navy-900"
                      >
                        <Phone className="h-4 w-4 text-slate-400" />
                        {property.contactPhone}
                      </a>
                    </>
                  )}
                  {property.contactEmail && (
                    <a
                      href={`mailto:${property.contactEmail}`}
                      onClick={() => {
                        if (!isOwner) {
                          void propertyContactService.recordContact({
                            property,
                            channel: 'email',
                            viewerUserId: session?.userId ?? null,
                          })
                        }
                      }}
                      className="flex items-center gap-2 break-all text-slate-600 transition hover:text-navy-900"
                    >
                      <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                      {property.contactEmail}
                    </a>
                  )}
                </div>
              )}
              <div className="space-y-2 border-t border-line pt-3">
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Construtora</dt>
                  <dd className="mt-0.5 flex items-center gap-2 font-medium text-navy-800">
                    <Building className="h-4 w-4 text-slate-400" />
                    {property.builderName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Incorporadora</dt>
                  <dd className="mt-0.5 flex items-center gap-2 font-medium text-navy-800">
                    <Layers className="h-4 w-4 text-slate-400" />
                    {property.developerName}
                  </dd>
                </div>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      {/* Imóveis semelhantes */}
      {similar.length > 0 && (
        <section className="pt-2">
          <PageHeader
            eyebrow="Você também pode gostar"
            title="Imóveis semelhantes"
            subtitle={`Selecionados pela localização e tipologia parecidas com ${property.code}.`}
          />
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {similar.map((item) => (
              <PropertyCard
                key={item.id}
                property={item}
                showFavorite={isBroker}
                isFavorite={favoriteIds.includes(item.id)}
                onToggleFavorite={(p) => void toggleFavorite(p)}
              />
            ))}
          </div>
        </section>
      )}

      {canEdit && (
        <PropertyFormModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          property={toProperty(property)}
          onSaved={() => {
            setEditOpen(false)
            reload()
          }}
        />
      )}

      {isAdmin && (
        <TransferPropertyModal
          open={transferOpen}
          onClose={() => setTransferOpen(false)}
          property={property}
          onTransferred={() => {
            setTransferOpen(false)
            reload()
          }}
        />
      )}
    </div>
  )
}
