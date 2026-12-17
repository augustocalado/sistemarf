import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, MapPin } from 'lucide-react'
import { PublicBannerSlot } from '@/components/public/PublicBannerSlot'
import { APP_NAME } from '@/config/app'
import { useQuery } from '@/hooks/useQuery'
import { bannerService } from '@/services/banners/bannerService'
import { propertyService } from '@/services/properties/propertyService'
import { applySeoMeta } from '@/utils/seo'

interface CityNeighborhoodSummary {
  city: string
  state: string
  total: number
  neighborhoods: { name: string; count: number }[]
}

function buildPropertiesLocationUrl(cityName: string, neighborhoodName?: string): string {
  const params = new URLSearchParams()
  if (cityName) params.set('cidade', cityName)
  if (neighborhoodName) params.set('bairro', neighborhoodName)
  return `/imoveis?${params.toString()}`
}

export function PublicCitiesPage() {
  const { data: activeBanners } = useQuery(() => bannerService.listActiveForHome(), [])
  const { data: locations } = useQuery(async () => {
    const allProps = await propertyService.search({ pageSize: 500 })
    const cityMap = new Map<string, { state: string; total: number; neighborhoods: Map<string, number> }>()
    for (const item of allProps.data) {
      const c = item.city.trim()
      if (!c) continue
      const existing = cityMap.get(c) ?? {
        state: item.state.trim(),
        total: 0,
        neighborhoods: new Map<string, number>(),
      }
      existing.total += 1
      if (!existing.state && item.state.trim()) existing.state = item.state.trim()
      const nb = item.neighborhood.trim()
      if (nb) {
        existing.neighborhoods.set(nb, (existing.neighborhoods.get(nb) ?? 0) + 1)
      }
      cityMap.set(c, existing)
    }

    const result: CityNeighborhoodSummary[] = Array.from(cityMap.entries())
      .map(([cityName, info]) => ({
        city: cityName,
        state: info.state,
        total: info.total,
        neighborhoods: Array.from(info.neighborhoods.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
      }))
      .sort((a, b) => a.city.localeCompare(b.city, 'pt-BR'))

    return result
  }, [])

  useEffect(() => {
    const list = locations ?? []
    const topCitiesText = list
      .slice(0, 8)
      .map((l) => (l.state ? `${l.city}/${l.state}` : l.city))
      .join(', ')
    const description = topCitiesText
      ? `Explore cidades e bairros com imóveis disponíveis no ${APP_NAME}: ${topCitiesText}.`
      : `Cidades e bairros com imóveis cadastrados no ${APP_NAME}.`
    const origin = window.location.origin

    return applySeoMeta({
      title: `Cidades e bairros com imóveis | ${APP_NAME}`,
      description,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: `Cidades e bairros atendidos pelo ${APP_NAME}`,
        numberOfItems: list.length,
        itemListElement: list.map((loc, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: loc.state ? `${loc.city} - ${loc.state}` : loc.city,
          url: `${origin}${buildPropertiesLocationUrl(loc.city)}`,
        })),
      },
    })
  }, [locations])

  return (
    <div>
      <section className="border-b border-line bg-navy-950 py-10 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-accent-400 uppercase">Regiões atendidas</p>
            <h1 className="mt-1.5 font-display text-3xl font-extrabold sm:text-4xl">Cidades e bairros com imóveis</h1>
            <p className="mt-2 max-w-2xl text-sm text-navy-100/80">
              Clique em uma cidade ou bairro específico para visualizar imediatamente todos os imóveis disponíveis nessa região.
            </p>
          </div>
          <Link to="/imoveis" className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-300 hover:text-accent-200">
            Ver todos os imóveis <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <PublicBannerSlot slot="mid_showcase" banners={activeBanners ?? []} includeGlobal showAdvertiseFallback className="px-0 py-0" />

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {(locations ?? []).map((loc) => (
            <article key={loc.city} className="rounded-2xl border border-line bg-white p-5 shadow-card transition hover:border-navy-300">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-display text-base font-extrabold text-navy-900">
                  <Link
                    to={buildPropertiesLocationUrl(loc.city)}
                    className="inline-flex items-center gap-1.5 transition hover:text-accent-600"
                  >
                    <MapPin className="h-4 w-4 text-accent-500" />
                    <span>
                      Imóveis em {loc.city}
                      {loc.state ? ` — ${loc.state}` : ''}
                    </span>
                  </Link>
                </h2>
                <span className="shrink-0 rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-bold text-navy-700">
                  {loc.total} {loc.total === 1 ? 'imóvel' : 'imóveis'}
                </span>
              </div>

              {loc.neighborhoods.length > 0 && (
                <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label={`Bairros de ${loc.city}`}>
                  {loc.neighborhoods.map((nb) => (
                    <li key={`${loc.city}-${nb.name}`}>
                      <Link
                        to={buildPropertiesLocationUrl(loc.city, nb.name)}
                        className="inline-flex items-center gap-1 rounded-full border border-line bg-surface/70 px-2.5 py-1 text-xs font-medium text-navy-800 transition hover:border-accent-400 hover:bg-accent-50 hover:text-accent-700"
                      >
                        <span>{nb.name}</span>
                        <span className="text-[10px] text-slate-400">({nb.count})</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </div>
    </div>
  )
}
