import { Link } from 'react-router-dom'
import { ArrowRight, Megaphone } from 'lucide-react'
import type { BannerSlot, PromotionalBanner } from '@/types'
import { cn } from '@/utils/cn'

export function PublicBannerSlot({
  slot,
  extraSlots = [],
  banners,
  includeGlobal = false,
  showAdvertiseFallback = false,
  className,
}: {
  slot: BannerSlot
  extraSlots?: BannerSlot[]
  banners: PromotionalBanner[]
  includeGlobal?: boolean
  showAdvertiseFallback?: boolean
  className?: string
}) {
  const allowed = new Set<BannerSlot>([slot, ...extraSlots])
  const seen = new Set<string>()
  const items = banners.filter((b) => {
    const matches = allowed.has(b.slot) || (includeGlobal && b.slot === 'all_pages')
    if (!matches || seen.has(b.id)) return false
    seen.add(b.id)
    return true
  })

  if (items.length === 0) {
    if (!showAdvertiseFallback) return null
    return (
      <section aria-label="Espaço publicitário disponível" className={cn('mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8', className)}>
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-dashed border-navy-300 bg-gradient-to-r from-navy-50 via-white to-accent-50/70 px-5 py-4 shadow-xs sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5 sm:items-center">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
              <Megaphone className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold tracking-[0.12em] text-accent-600 uppercase">Espaço Publicitário</p>
              <p className="text-sm font-bold text-navy-900">
                Anuncie sua imobiliária, construtora ou imóvel em destaque nesta página
              </p>
              <p className="text-xs text-slate-600">Alcance compradores e investidores em todas as cidades do litoral brasileiro.</p>
            </div>
          </div>
          <Link
            to="/contato?assunto=banner"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-accent-500 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-accent-600"
          >
            Quero anunciar aqui
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section aria-label="Destaques patrocinados" className={cn('mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8', className)}>
      <div className={cn('grid gap-5', items.length > 1 ? 'md:grid-cols-2' : 'grid-cols-1')}>
        {items.map((banner) => {
          const content = (
            <div className="relative flex min-h-[210px] flex-col justify-end overflow-hidden rounded-3xl border border-line bg-navy-950 text-white shadow-card transition duration-300 group-hover:-translate-y-0.5 group-hover:shadow-pop sm:min-h-[250px]">
              <img
                src={banner.imageUrl}
                alt={banner.title}
                className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/45 to-transparent" />
              <div className="relative flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-accent-500 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase">
                      Destaque Patrocinado
                    </span>
                    <span className="text-[11px] font-medium text-white/80">
                      Anunciante: <strong className="text-white">{banner.clientName}</strong>
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-xl font-extrabold text-white sm:text-2xl">{banner.title}</h3>
                  {banner.subtitle && <p className="mt-1 text-xs text-navy-100/90 sm:text-sm">{banner.subtitle}</p>}
                </div>
                {(banner.propertyId || banner.targetUrl) && (
                  <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-white px-4 py-2 text-xs font-bold text-navy-900 shadow-sm transition group-hover:bg-accent-500 group-hover:text-white sm:self-end">
                    {banner.propertyId ? 'Ver imóvel' : 'Acessar destaque'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
            </div>
          )

          if (banner.propertyId) {
            return (
              <Link key={banner.id} to={`/anuncio/${banner.propertyId}`} className="group block w-full">
                {content}
              </Link>
            )
          }

          if (banner.targetUrl) {
            return (
              <a
                key={banner.id}
                href={banner.targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group block w-full"
              >
                {content}
              </a>
            )
          }

          return (
            <div key={banner.id} className="group block w-full">
              {content}
            </div>
          )
        })}
      </div>
    </section>
  )
}
