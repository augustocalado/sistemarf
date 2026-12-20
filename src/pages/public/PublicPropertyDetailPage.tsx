import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bath,
  BedDouble,
  Building,
  Car,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  House,
  Layers,
  Lock,
  MapPin,
  Maximize,
  MessageCircle,
  Tag,
} from 'lucide-react'
import { PropertyFeaturesDisplay } from '@/components/property/PropertyFeaturesDisplay'
import { PublicBannerSlot } from '@/components/public/PublicBannerSlot'
import { PublicPropertyCard } from '@/components/public/PublicPropertyCard'
import { SocialLinksButtons } from '@/components/social/SocialLinksBar'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button, buttonStyles } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { SmartImage } from '@/components/ui/Misc'
import { PropertyStatusBadge } from '@/components/ui/StatusBadges'
import { APP_NAME, PROPERTY_PURPOSE_LABELS, PROPERTY_TYPE_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useQuery } from '@/hooks/useQuery'
import { bannerService } from '@/services/banners/bannerService'
import { propertyContactService } from '@/services/contacts/propertyContactService'
import { propertyService } from '@/services/properties/propertyService'
import { settingsService } from '@/services/settings/settingsService'
import { formatArea, formatCurrency } from '@/utils/format'
import { buildPropertyJsonLd } from '@/utils/schema'
import { applySeoMeta } from '@/utils/seo'
import { buildPropertyShareText, openWhatsApp } from '@/utils/share'
import { buildPublicPropertyPath, extractPropertyIdFromParam } from '@/utils/slug'

const PURPOSE_TONES: Record<string, BadgeTone> = {
  venda: 'navy',
  lancamento: 'orange',
  locacao: 'purple',
}

export function PublicPropertyDetailPage() {
  const { id: rawParam = '' } = useParams<{ id: string }>()
  const id = extractPropertyIdFromParam(rawParam)
  const { session } = useAuth()
  const [imageIndex, setImageIndex] = useState(0)

  // Nunca passamos viewerId na página pública: endereço exato, proprietário e contato do dono permanecem protegidos.
  const { data, loading } = useQuery(() => propertyService.getDetail(id), [id])
  const { data: activeBanners } = useQuery(() => bannerService.listActiveForHome(), [])

  useEffect(() => {
    if (!data?.property) return
    const p = data.property
    const base = (settingsService.get().canonicalBaseUrl || window.location.origin).replace(/\/+$/, '')
    const canonicalPath = buildPublicPropertyPath(p)
    const featuresPreview = p.features.slice(0, 5).join(', ')
    const desc = [
      `${PROPERTY_PURPOSE_LABELS[p.purpose]} · ${PROPERTY_TYPE_LABELS[p.type]} em ${p.neighborhood}, ${p.city}/${p.state}.`,
      `${formatCurrency(p.price)}${p.purpose === 'locacao' ? '/mês' : ''}, ${formatArea(p.area)}${p.bedrooms > 0 ? `, ${p.bedrooms} dormitório(s)` : ''}${p.parking > 0 ? `, ${p.parking} vaga(s)` : ''}.`,
      featuresPreview ? `Diferenciais: ${featuresPreview}.` : '',
    ]
      .filter(Boolean)
      .join(' ')

    return applySeoMeta({
      title: `${p.title} em ${p.neighborhood}, ${p.city}/${p.state} | ${APP_NAME}`,
      description: desc,
      canonicalPath,
      image: p.images.find((u) => u.startsWith('http://') || u.startsWith('https://')),
      jsonLd: buildPropertyJsonLd(p, base),
    })
  }, [data])

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-10 sm:px-6 lg:px-8">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="aspect-[16/8] w-full rounded-2xl" />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="card">
          <EmptyState
            icon={<House className="h-7 w-7" />}
            title="Imóvel não disponível"
            description="Este imóvel pode ter sido removido ou está temporariamente indisponível."
            action={
              <Link to="/imoveis" className={buttonStyles({ variant: 'accent' })}>
                Ver outros imóveis
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  const { property, development, similar } = data
  const images = property.images.length > 0 ? property.images : ['']
  const safeIndex = Math.min(imageIndex, images.length - 1)
  const shareText = buildPropertyShareText(property)

  const handlePublicWhatsApp = () => {
    void propertyContactService.recordContact({
      property,
      channel: 'whatsapp_public',
      viewerUserId: session?.userId ?? null,
    })
    openWhatsApp(shareText, property.contactPhone)
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
        <Link to="/" className="hover:text-accent-600 hover:underline">
          Início
        </Link>
        <span>/</span>
        <Link to="/imoveis" className="hover:text-accent-600 hover:underline">
          Imóveis
        </Link>
        <span>/</span>
        <Link to={`/imoveis?cidade=${encodeURIComponent(property.city)}`} className="hover:text-accent-600 hover:underline">
          {property.city}
        </Link>
        {property.neighborhood && (
          <>
            <span>/</span>
            <Link
              to={`/imoveis?cidade=${encodeURIComponent(property.city)}&bairro=${encodeURIComponent(property.neighborhood)}`}
              className="hover:text-accent-600 hover:underline"
            >
              {property.neighborhood}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="truncate font-semibold text-navy-900">{property.code}</span>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/imoveis"
          className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-navy-700 transition hover:bg-navy-50 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para imóveis
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {session && (
            <Link to={`/imovel/${property.id}`} className={buttonStyles({ variant: 'outline', size: 'sm' })}>
              Abrir no painel admin
            </Link>
          )}
          <Button variant="success" size="sm" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={handlePublicWhatsApp}>
            Falar pelo WhatsApp
          </Button>
          <SocialLinksButtons
            instagramUrl={property.contactInstagram}
            facebookUrl={property.contactFacebook}
            tiktokUrl={property.contactTiktok}
            advertiserName={property.contactName}
            size="sm"
          />
        </div>
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          <section className="card min-w-0 overflow-hidden">
            <div className="relative aspect-[16/9] overflow-hidden bg-navy-100">
              <SmartImage src={images[safeIndex]} alt={property.title} className="h-full w-full object-cover" />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setImageIndex((i) => (i - 1 + images.length) % images.length)}
                    aria-label="Foto anterior"
                    className="absolute top-1/2 left-3 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow transition hover:bg-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageIndex((i) => (i + 1) % images.length)}
                    aria-label="Próxima foto"
                    className="absolute top-1/2 right-3 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow transition hover:bg-white"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <span className="absolute right-3 bottom-3 rounded-full bg-navy-950/75 px-3 py-1 text-xs font-semibold text-white">
                    {safeIndex + 1} / {images.length}
                  </span>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto border-t border-line p-3">
                {images.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setImageIndex(idx)}
                    className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                      idx === safeIndex ? 'border-accent-500' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <SmartImage src={img} alt={`Miniatura ${idx + 1}`} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card min-w-0 p-4 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={PURPOSE_TONES[property.purpose] ?? 'navy'}>{PROPERTY_PURPOSE_LABELS[property.purpose]}</Badge>
              <Badge tone="slate">{PROPERTY_TYPE_LABELS[property.type]}</Badge>
              <PropertyStatusBadge status={property.status} />
              <span className="ml-auto font-mono text-xs font-bold text-slate-400">{property.code}</span>
            </div>

            <h1 className="mt-3 break-words font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">{property.title}</h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
              <MapPin className="h-4 w-4 text-accent-500" />
              {property.neighborhood}, {property.city}/{property.state}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'Área privativa', value: formatArea(property.area), icon: Maximize },
                { label: 'Dormitórios', value: String(property.bedrooms), icon: BedDouble },
                { label: 'Suítes', value: String(property.suites), icon: Bath },
                { label: 'Banheiros', value: String(property.bathrooms), icon: Bath },
                { label: 'Vagas', value: String(property.parking), icon: Car },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-line bg-surface/60 px-3.5 py-3">
                  <item.icon className="h-4 w-4 text-navy-600" />
                  <p className="mt-1 font-display text-lg font-extrabold text-navy-900">{item.value}</p>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">{item.label}</p>
                </div>
              ))}
            </div>

            {(property.paymentDirectFinancing ||
              property.paymentBankFinancing ||
              property.paymentMcmv ||
              property.belowAppraisal ||
              property.acceptsExchange) && (
              <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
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
              </div>
            )}

            <div className="mt-6">
              <h2 className="section-title mb-2">Descrição</h2>
              <p className="text-sm leading-relaxed whitespace-pre-line text-slate-600">{property.description}</p>
            </div>

            {property.features.length > 0 && (
              <div className="mt-6 border-t border-line pt-6">
                <h2 className="section-title mb-4">Comodidades e diferenciais</h2>
                <PropertyFeaturesDisplay features={property.features} />
              </div>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-5">
          <section className="card min-w-0 p-4 sm:p-5">
            <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              {property.purpose === 'locacao' ? 'Aluguel mensal' : 'Valor'}
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold text-navy-900">
              {formatCurrency(property.price)}
              {property.purpose === 'locacao' && <span className="text-base font-semibold text-slate-500">/mês</span>}
            </p>
            {property.condoFee !== undefined && property.condoFee > 0 && (
              <p className="mt-1 text-xs text-slate-500">Condomínio estimado: {formatCurrency(property.condoFee)}/mês</p>
            )}

            <div className="mt-5 space-y-2.5 border-t border-line pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="success" className="min-w-[180px] flex-1" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={handlePublicWhatsApp}>
                  Solicitar atendimento no WhatsApp
                </Button>
                <SocialLinksButtons
                  instagramUrl={property.contactInstagram}
                  facebookUrl={property.contactFacebook}
                  tiktokUrl={property.contactTiktok}
                  advertiserName={property.contactName}
                />
              </div>
              {property.pdfUrl && (
                <a
                  href={property.pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonStyles({ variant: 'outline', className: 'w-full' })}
                >
                  <ExternalLink className="h-4 w-4" />
                  Abrir tabela / PDF
                </a>
              )}
            </div>

            <div className="mt-5 space-y-2.5 rounded-2xl border border-line bg-surface/70 p-4 text-xs">
              <p className="flex items-center gap-2 text-navy-900">
                <Tag className="h-3.5 w-3.5 text-accent-500" />
                <span>
                  Anunciante: <strong>{property.contactName}</strong>
                </span>
              </p>
              {property.contactPhone && <p className="text-slate-600">WhatsApp: {property.contactPhone}</p>}
              {property.builderId && (
                <p className="flex items-center gap-2 text-navy-800">
                  <Building className="h-3.5 w-3.5 text-slate-400" />
                  <span>Construtora: {property.builderName}</span>
                </p>
              )}
              {development && (
                <p className="flex items-center gap-2 text-navy-800">
                  <Layers className="h-3.5 w-3.5 text-slate-400" />
                  <span>Empreendimento: {development.name}</span>
                </p>
              )}
            </div>

            <p className="mt-4 flex items-start gap-2 rounded-xl bg-navy-50/70 px-3.5 py-3 text-[11px] leading-relaxed text-slate-600">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-navy-600" />
              Endereço exato e dados do proprietário são protegidos e acessíveis apenas para quem cadastrou o imóvel.
            </p>
          </section>
        </aside>
      </div>

      <PublicBannerSlot slot="between_sections" banners={activeBanners ?? []} includeGlobal showAdvertiseFallback className="px-0" />

      {similar.length > 0 && (
        <section className="pt-4">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-extrabold text-navy-900">Imóveis semelhantes</h2>
            <Link to={`/imoveis?cidade=${encodeURIComponent(property.city)}`} className="text-xs font-bold text-accent-600 hover:underline">
              Ver mais em {property.city}
            </Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((item) => (
              <PublicPropertyCard key={item.id} property={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
