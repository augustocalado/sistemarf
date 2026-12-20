import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BedDouble, Bath, Car, Download, FileSpreadsheet, FileText, Heart, MapPin, Maximize, MessageCircle, Pencil, UserRound } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { SocialLinksButtons } from '@/components/social/SocialLinksBar'
import { SmartImage } from '@/components/ui/Misc'
import { PROPERTY_PURPOSE_LABELS, PROPERTY_STATUS_LABELS, PROPERTY_TYPE_LABELS } from '@/config/app'
import { canManageProperty } from '@/config/permissions'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { propertyContactService } from '@/services/contacts/propertyContactService'
import type { PropertyView } from '@/services/properties/propertyService'
import { cn } from '@/utils/cn'
import { downloadBrokerPropertiesExcel, downloadSinglePropertyExcel } from '@/utils/exportPropertiesExcel'
import { firstName, formatArea, formatCurrency } from '@/utils/format'
import { buildPropertyShareText, openWhatsApp } from '@/utils/share'

const STATUS_TONES: Record<string, BadgeTone> = {
  disponivel: 'green',
  reservado: 'amber',
  vendido: 'slate',
  lancamento: 'blue',
}

const PURPOSE_TONES: Record<string, BadgeTone> = {
  venda: 'navy',
  lancamento: 'orange',
  locacao: 'purple',
}

interface PropertyCardProps {
  property: PropertyView
  isFavorite?: boolean
  onToggleFavorite?: (property: PropertyView) => void
  onEdit?: (property: PropertyView) => void
  showFavorite?: boolean
  showExcelDownloads?: boolean
}

export function PropertyCard({
  property,
  isFavorite = false,
  onToggleFavorite,
  onEdit,
  showFavorite = true,
  showExcelDownloads = true,
}: PropertyCardProps) {
  const { session } = useAuth()
  const { toast } = useToast()
  const [downloadingSingle, setDownloadingSingle] = useState(false)
  const [downloadingBroker, setDownloadingBroker] = useState(false)
  const canEdit = canManageProperty(session, property)
  const isOwner = Boolean(session && property.createdByUserId === session.userId)
  const shareText = buildPropertyShareText(property)

  const handleWhatsAppClick = () => {
    if (isOwner) {
      openWhatsApp(shareText)
      return
    }
    void propertyContactService.recordContact({
      property,
      channel: 'whatsapp_internal',
      viewerUserId: session?.userId ?? null,
    })
    if (!property.contactPhone) {
      toast.info('O anunciante não cadastrou número de WhatsApp. Abrindo WhatsApp para escolher o contato.')
    }
    openWhatsApp(shareText, property.contactPhone)
  }

  const handleDownloadSingle = async () => {
    setDownloadingSingle(true)
    try {
      const { embeddedPhotos } = await downloadSinglePropertyExcel(property)
      toast.success(
        `Excel do imóvel ${property.code} baixado${embeddedPhotos > 0 ? ` com ${embeddedPhotos} foto(s) anexada(s)` : ''}.`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível baixar o Excel do imóvel.')
    } finally {
      setDownloadingSingle(false)
    }
  }

  const handleDownloadBroker = async () => {
    setDownloadingBroker(true)
    try {
      const { count, embeddedPhotos } = await downloadBrokerPropertiesExcel({
        createdByUserId: property.createdByUserId,
        contactName: property.contactName,
        viewerId: session?.userId,
      })
      toast.success(
        `Excel com ${count} imóvel(is) de ${property.contactName} baixado${embeddedPhotos > 0 ? ` (${embeddedPhotos} foto(s) anexada(s))` : ''}.`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível baixar os imóveis deste corretor.')
    } finally {
      setDownloadingBroker(false)
    }
  }

  return (
    <article className="card group flex w-full min-w-0 flex-col overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-pop">
      <div className="relative aspect-[16/10] overflow-hidden bg-navy-100">
        <SmartImage
          src={property.images[0]}
          alt={property.title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={PURPOSE_TONES[property.purpose] ?? 'navy'} className="shadow-sm">
              {PROPERTY_PURPOSE_LABELS[property.purpose]}
            </Badge>
            <Badge tone="slate" className="bg-white/95 shadow-sm ring-0">
              {PROPERTY_TYPE_LABELS[property.type]}
            </Badge>
          </div>
          {showFavorite && onToggleFavorite && (
            <button
              type="button"
              onClick={() => onToggleFavorite(property)}
              aria-label={isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
              aria-pressed={isFavorite}
              title={isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
              className={cn(
                'inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/95 shadow-sm backdrop-blur transition hover:scale-105',
                isFavorite ? 'text-accent-500' : 'text-navy-700 hover:text-accent-500',
              )}
            >
              <Heart className={cn('h-4.5 w-4.5', isFavorite && 'fill-current')} />
            </button>
          )}
        </div>
        <div className="absolute bottom-3 left-3">
          <Badge tone={STATUS_TONES[property.status] ?? 'slate'} dot className="bg-white/95 shadow-sm ring-0">
            {PROPERTY_STATUS_LABELS[property.status]}
          </Badge>
        </div>
        <span className="absolute right-3 bottom-3 rounded-md bg-navy-950/75 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white backdrop-blur">
          {property.code}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-4">
        <h3 className="line-clamp-2 text-[15px] leading-snug font-bold text-navy-900" title={property.title}>
          {property.title}
        </h3>
        <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-slate-500">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-500" />
          <span className="truncate">
            {property.neighborhood}, {property.city}/{property.state}
          </span>
        </p>

        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-y border-line/80 py-3 text-[13px] text-navy-800">
          <span className="inline-flex items-center gap-1.5" title="Área privativa">
            <Maximize className="h-4 w-4 text-slate-400" />
            {formatArea(property.area)}
          </span>
          {property.bedrooms > 0 && (
            <span className="inline-flex items-center gap-1.5" title="Dormitórios">
              <BedDouble className="h-4 w-4 text-slate-400" />
              {property.bedrooms}
            </span>
          )}
          {property.suites > 0 && (
            <span className="inline-flex items-center gap-1.5" title="Suítes">
              <Bath className="h-4 w-4 text-slate-400" />
              {property.suites}
            </span>
          )}
          {property.parking > 0 && (
            <span className="inline-flex items-center gap-1.5" title="Vagas de garagem">
              <Car className="h-4 w-4 text-slate-400" />
              {property.parking}
            </span>
          )}
        </div>

        <div className="mt-3.5 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
              {property.purpose === 'locacao' ? 'Aluguel' : 'Valor de venda'}
            </p>
            <p className="font-display text-xl leading-tight font-extrabold text-navy-900">
              {formatCurrency(property.price)}
              {property.purpose === 'locacao' && <span className="text-sm font-semibold text-slate-500">/mês</span>}
            </p>
          </div>
          <p className="max-w-[45%] truncate text-right text-[11px] font-medium text-slate-400" title={property.builderName}>
            {property.builderName}
          </p>
        </div>

        {property.salesCommission && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1 text-[11px] font-bold text-amber-900">
            Comissão: {property.salesCommission}
          </p>
        )}

        {showExcelDownloads && (
          <p className="mt-2.5 flex items-center gap-1.5 truncate text-[11px] text-slate-500" title={`Cadastrado por ${property.contactName}`}>
            <UserRound className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate">
              Anunciado por <strong className="font-semibold text-navy-800">{property.contactName}</strong>
            </span>
          </p>
        )}

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <Link
            to={`/imovel/${property.id}`}
            className="inline-flex h-10 min-w-[116px] flex-1 items-center justify-center rounded-xl bg-navy-900 px-3 text-sm font-semibold text-white transition hover:bg-navy-800 active:scale-[0.98]"
          >
            Ver detalhes
          </Link>
          {canEdit && onEdit && (
            <button
              type="button"
              onClick={() => onEdit(property)}
              title="Editar este imóvel"
              aria-label={`Editar imóvel ${property.code}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-navy-200 bg-navy-50 px-3 text-xs font-bold text-navy-900 transition hover:border-navy-400 hover:bg-navy-100 active:scale-[0.98]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
          )}
          {property.pdfUrl && (
            <a
              href={property.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-line bg-white px-2.5 text-xs font-semibold text-navy-800 transition hover:border-accent-400 hover:text-accent-600"
              aria-label="Abrir PDF do imóvel"
              title="Abrir PDF"
            >
              <FileText className="h-4 w-4" />
              PDF
            </a>
          )}
          <button
            type="button"
            onClick={handleWhatsAppClick}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 transition hover:bg-emerald-500 hover:text-white"
            aria-label={isOwner ? 'Compartilhar no WhatsApp' : `Falar no WhatsApp com ${property.contactName}`}
            title={
              isOwner
                ? 'Compartilhar no WhatsApp'
                : property.contactPhone
                  ? `Falar no WhatsApp com ${property.contactName} (${property.contactPhone})`
                  : `Falar no WhatsApp com ${property.contactName}`
            }
          >
            <MessageCircle className="h-4.5 w-4.5" />
          </button>
          <SocialLinksButtons
            instagramUrl={property.contactInstagram}
            facebookUrl={property.contactFacebook}
            tiktokUrl={property.contactTiktok}
            advertiserName={property.contactName}
          />
        </div>

        {showExcelDownloads && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={downloadingSingle}
              onClick={() => void handleDownloadSingle()}
              title="Baixar este imóvel em Excel com fotos anexadas"
              className="inline-flex h-8.5 items-center justify-center gap-1.5 rounded-lg border border-line bg-slate-50/70 px-2.5 text-[11px] font-semibold text-navy-800 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{downloadingSingle ? 'Gerando...' : 'Baixar imóvel'}</span>
            </button>
            <button
              type="button"
              disabled={downloadingBroker}
              onClick={() => void handleDownloadBroker()}
              title={`Baixar todos os imóveis de ${property.contactName} em Excel com fotos anexadas`}
              className="inline-flex h-8.5 items-center justify-center gap-1.5 rounded-lg border border-line bg-slate-50/70 px-2.5 text-[11px] font-semibold text-navy-800 transition hover:border-accent-400 hover:bg-accent-50 hover:text-accent-700 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {downloadingBroker ? 'Gerando...' : `De ${firstName(property.contactName)}`}
              </span>
            </button>
          </div>
        )}
      </div>
    </article>
  )
}
