import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, House, LocateFixed, MapPin, Search, SlidersHorizontal } from 'lucide-react'
import { PublicBannerSlot } from '@/components/public/PublicBannerSlot'
import { PublicPropertyCard } from '@/components/public/PublicPropertyCard'
import { Button } from '@/components/ui/Button'
import { CardSkeleton, EmptyState } from '@/components/ui/Feedback'
import { APP_NAME, PROPERTY_PURPOSE_LABELS, PROPERTY_TYPE_LABELS } from '@/config/app'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { bannerService } from '@/services/banners/bannerService'
import { geoService, matchCatalogCity } from '@/services/geo/geoService'
import { propertyService } from '@/services/properties/propertyService'
import type { PropertyPurpose, PropertyType } from '@/types'
import { cn } from '@/utils/cn'
import { applySeoMeta } from '@/utils/seo'

export function PublicPropertiesPage() {
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [locatingGps, setLocatingGps] = useState(false)
  const [geoAutoCity, setGeoAutoCity] = useState<string | null>(null)
  const urlTerm = searchParams.get('term') ?? ''
  const [termInput, setTermInput] = useState(urlTerm)
  const [lastUrlTerm, setLastUrlTerm] = useState(urlTerm)
  if (urlTerm !== lastUrlTerm) {
    setLastUrlTerm(urlTerm)
    setTermInput(urlTerm)
  }
  const debouncedTerm = useDebounce(termInput, 250)
  const [limit, setLimit] = useState(12)

  const purpose = (searchParams.get('finalidade') ?? '') as PropertyPurpose | ''
  const type = (searchParams.get('tipo') ?? '') as PropertyType | ''
  const city = searchParams.get('cidade') ?? ''
  const neighborhood = searchParams.get('bairro') ?? ''
  const bedrooms = searchParams.get('dormitorios') ?? ''
  const priceMin = searchParams.get('precoMin') ?? ''
  const priceMax = searchParams.get('precoMax') ?? ''
  const maxDownPayment = searchParams.get('entradaMax') ?? ''
  const directFinancing = searchParams.get('finDireto') === '1'
  const bankFinancing = searchParams.get('finBancario') === '1'
  const mcmv = searchParams.get('mcmv') === '1'
  const excludeMultipropriedade = searchParams.get('semMultipropriedade') === '1'
  const belowAppraisal = searchParams.get('abaixoLaudo') === '1'
  const acceptsExchange = searchParams.get('permuta') === '1'
  const sort = (searchParams.get('ordem') ?? 'recent') as 'recent' | 'price_asc' | 'price_desc'

  const { data: activeBanners } = useQuery(() => bannerService.listActiveForHome(), [])

  const { data: meta } = useQuery(async () => {
    const [filterOptions, allProps] = await Promise.all([
      propertyService.getFilterOptions(),
      propertyService.search({ pageSize: 500 }),
    ])
    const nbByCity = new Map<string, Set<string>>()
    for (const p of allProps.data) {
      if (!p.city || !p.neighborhood) continue
      const set = nbByCity.get(p.city) ?? new Set<string>()
      set.add(p.neighborhood)
      nbByCity.set(p.city, set)
    }
    return {
      cities: filterOptions.cities,
      neighborhoods: filterOptions.neighborhoods,
      nbByCity,
    }
  }, [])

  const availableNeighborhoods = useMemo(() => {
    if (!meta) return []
    if (city) {
      return [...(meta.nbByCity.get(city) ?? [])].sort((a, b) => a.localeCompare(b, 'pt-BR'))
    }
    return meta.neighborhoods
  }, [meta, city])

  const sortConfig = useMemo(() => {
    if (sort === 'price_asc') return { sortBy: 'price', sortDir: 'asc' as const }
    if (sort === 'price_desc') return { sortBy: 'price', sortDir: 'desc' as const }
    return { sortBy: 'createdAt', sortDir: 'desc' as const }
  }, [sort])

  const { data: propertiesResult, loading } = useQuery(
    () =>
      propertyService.search({
        term: debouncedTerm.trim() || undefined,
        purpose: purpose || undefined,
        type: type || undefined,
        city: city || undefined,
        neighborhood: neighborhood || undefined,
        bedrooms: bedrooms ? Number(bedrooms) : undefined,
        priceMin: priceMin ? Number(priceMin) : undefined,
        priceMax: priceMax ? Number(priceMax) : undefined,
        directFinancing: directFinancing || undefined,
        bankFinancing: bankFinancing || undefined,
        mcmv: mcmv || undefined,
        maxDownPayment: maxDownPayment ? Number(maxDownPayment) : undefined,
        excludeMultipropriedade: excludeMultipropriedade || undefined,
        belowAppraisal: belowAppraisal || undefined,
        acceptsExchange: acceptsExchange || undefined,
        page: 1,
        pageSize: limit,
        sortBy: sortConfig.sortBy,
        sortDir: sortConfig.sortDir,
      }),
    [
      debouncedTerm,
      purpose,
      type,
      city,
      neighborhood,
      bedrooms,
      priceMin,
      priceMax,
      directFinancing,
      bankFinancing,
      mcmv,
      maxDownPayment,
      excludeMultipropriedade,
      belowAppraisal,
      acceptsExchange,
      limit,
      sortConfig.sortBy,
      sortConfig.sortDir,
    ],
  )

  const updateParam = (updates: Record<string, string>) => {
    const next = new URLSearchParams(searchParams)
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if ('cidade' in updates) {
      setGeoAutoCity(null)
      geoService.setAllCitiesPreferred(!updates.cidade)
    }
    setSearchParams(next, { replace: true })
    setLimit(12)
  }

  const clearFilters = () => {
    setTermInput('')
    setGeoAutoCity(null)
    geoService.setAllCitiesPreferred(true)
    setSearchParams(new URLSearchParams(), { replace: true })
    setLimit(12)
  }

  useEffect(() => {
    if (!meta?.cities.length) return
    if (searchParams.toString() !== '' || geoService.isAllCitiesPreferred()) return
    let active = true
    void geoService.detectByIp().then((loc) => {
      if (!active || !loc) return
      const matched = matchCatalogCity(loc.city, meta.cities)
      if (matched) {
        const next = new URLSearchParams()
        next.set('cidade', matched)
        setGeoAutoCity(matched)
        setSearchParams(next, { replace: true })
      }
    })
    return () => {
      active = false
    }
  }, [meta?.cities, searchParams, setSearchParams])

  const handleUseMyLocation = async () => {
    setLocatingGps(true)
    try {
      const loc = await geoService.detectByGps()
      const matched = matchCatalogCity(loc.city, meta?.cities ?? [])
      if (matched) {
        const next = new URLSearchParams(searchParams)
        next.set('cidade', matched)
        next.delete('bairro')
        setGeoAutoCity(matched)
        setSearchParams(next, { replace: true })
        toast.success(`Filtrando imóveis em ${matched}.`)
      } else {
        toast.info(`Detectamos ${loc.city}${loc.state ? `/${loc.state}` : ''}. Ainda não há imóveis cadastrados nessa cidade.`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível detectar sua localização.')
    } finally {
      setLocatingGps(false)
    }
  }

  const hasFilters = Boolean(
    termInput ||
      purpose ||
      type ||
      city ||
      neighborhood ||
      bedrooms ||
      priceMin ||
      priceMax ||
      maxDownPayment ||
      directFinancing ||
      bankFinancing ||
      mcmv ||
      excludeMultipropriedade ||
      belowAppraisal ||
      acceptsExchange,
  )
  const properties = propertiesResult?.data ?? []
  const total = propertiesResult?.total ?? 0
  const hasMore = properties.length < total

  useEffect(() => {
    const title =
      neighborhood && city
        ? `Imóveis em ${neighborhood}, ${city} | ${APP_NAME}`
        : city
          ? `Imóveis em ${city} | ${APP_NAME}`
          : `Imóveis disponíveis | ${APP_NAME}`
    const description =
      neighborhood && city
        ? `Confira imóveis disponíveis em ${neighborhood}, ${city} no ${APP_NAME}.`
        : city
          ? `Veja apartamentos, casas e terrenos disponíveis em ${city} no ${APP_NAME}.`
          : `Explore todos os imóveis cadastrados no ${APP_NAME} com busca específica por cidade, bairro, quartos e faixa de preço.`
    return applySeoMeta({ title, description })
  }, [city, neighborhood])

  return (
    <div>
      {/* Cabeçalho da página */}
      <section className="border-b border-line bg-navy-950 py-10 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold tracking-[0.14em] text-accent-400 uppercase">Catálogo de Imóveis</p>
              <h1 className="mt-1.5 font-display text-3xl font-extrabold sm:text-4xl">
                {neighborhood && city
                  ? `Imóveis em ${neighborhood}, ${city}`
                  : city
                    ? `Imóveis em ${city}`
                    : 'Todos os imóveis disponíveis'}
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-navy-100/80">
                Use os filtros específicos para encontrar exatamente o imóvel ideal por finalidade, tipo, cidade, bairro, dormitórios e valor.
              </p>
            </div>
            <Link to="/cidades" className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-300 hover:text-accent-200">
              Navegar por cidades e bairros
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Barra completa de busca específica */}
        <section className="card mb-7 p-4 sm:p-5" aria-label="Filtros específicos de imóveis">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-2 text-xs font-bold tracking-wider text-navy-800 uppercase">
              <SlidersHorizontal className="h-4 w-4 text-accent-500" />
              Busca específica
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              {geoAutoCity && city === geoAutoCity && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-50 px-2.5 py-1 text-[11px] font-semibold text-accent-700">
                  <MapPin className="h-3 w-3" />
                  Sua cidade ({geoAutoCity})
                </span>
              )}
              <button
                type="button"
                onClick={() => void handleUseMyLocation()}
                disabled={locatingGps}
                className="inline-flex items-center gap-1.5 rounded-lg border border-navy-200 bg-navy-50/70 px-2.5 py-1 text-xs font-semibold text-navy-800 transition hover:border-accent-400 hover:text-accent-600 disabled:opacity-60"
              >
                <LocateFixed className="h-3.5 w-3.5 text-accent-500" />
                {locatingGps ? 'Localizando...' : 'Minha cidade'}
              </button>
              <span className="text-xs font-semibold text-slate-500">
                {total} oportunidade{total === 1 ? '' : 's'}
              </span>
              {hasFilters && (
                <button type="button" onClick={clearFilters} className="text-xs font-bold text-accent-600 hover:underline">
                  Ver todas as cidades
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={termInput}
                onChange={(e) => {
                  setTermInput(e.target.value)
                  setLimit(12)
                }}
                placeholder="Buscar por código, título, bairro ou cidade..."
                className="field-input pl-10"
                aria-label="Buscar imóveis por texto"
              />
            </div>

            <select
              value={purpose}
              onChange={(e) => updateParam({ finalidade: e.target.value })}
              aria-label="Filtrar por finalidade"
              className="field-input"
            >
              <option value="">Todas as finalidades</option>
              {Object.entries(PROPERTY_PURPOSE_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={type}
              onChange={(e) => updateParam({ tipo: e.target.value })}
              aria-label="Filtrar por tipo de imóvel"
              className="field-input"
            >
              <option value="">Todos os tipos</option>
              {Object.entries(PROPERTY_TYPE_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={city}
              onChange={(e) => updateParam({ cidade: e.target.value, bairro: '' })}
              aria-label="Filtrar por cidade"
              className="field-input"
            >
              <option value="">Todas as cidades</option>
              {(meta?.cities ?? []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={neighborhood}
              onChange={(e) => updateParam({ bairro: e.target.value })}
              aria-label="Filtrar por bairro"
              className="field-input"
            >
              <option value="">Todos os bairros</option>
              {availableNeighborhoods.map((nb) => (
                <option key={nb} value={nb}>
                  {nb}
                </option>
              ))}
            </select>

            <select
              value={bedrooms}
              onChange={(e) => updateParam({ dormitorios: e.target.value })}
              aria-label="Filtrar por dormitórios"
              className="field-input"
            >
              <option value="">Dormitórios (qualquer)</option>
              <option value="1">1+ dormitório</option>
              <option value="2">2+ dormitórios</option>
              <option value="3">3+ dormitórios</option>
              <option value="4">4+ dormitórios</option>
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={priceMax}
                onChange={(e) => updateParam({ precoMax: e.target.value })}
                aria-label="Filtrar por valor máximo"
                className="field-input"
              >
                <option value="">Valor máx.</option>
                <option value="500000">Até R$ 500 mil</option>
                <option value="1000000">Até R$ 1 mi</option>
                <option value="2000000">Até R$ 2 mi</option>
                <option value="3500000">Até R$ 3,5 mi</option>
                <option value="5000000">Até R$ 5 mi</option>
              </select>

              <select
                value={sort}
                onChange={(e) => updateParam({ ordem: e.target.value === 'recent' ? '' : e.target.value })}
                aria-label="Ordenar imóveis"
                className="field-input"
              >
                <option value="recent">Mais recentes</option>
                <option value="price_asc">Menor valor</option>
                <option value="price_desc">Maior valor</option>
              </select>
            </div>
          </div>

          {/* Condições de Pagamento */}
          <div className="mt-4 border-t border-line pt-4">
            <p className="mb-2.5 text-[11px] font-bold tracking-wider text-navy-800 uppercase">Condições de Pagamento</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-slate-50/70 px-3 py-2 text-xs font-semibold text-navy-900 hover:border-navy-300">
                <input
                  type="checkbox"
                  checked={directFinancing}
                  onChange={(e) => updateParam({ finDireto: e.target.checked ? '1' : '' })}
                  className="h-4 w-4 rounded border-slate-300 accent-accent-500"
                />
                Financiamento Direto
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-slate-50/70 px-3 py-2 text-xs font-semibold text-navy-900 hover:border-navy-300">
                <input
                  type="checkbox"
                  checked={bankFinancing}
                  onChange={(e) => updateParam({ finBancario: e.target.checked ? '1' : '' })}
                  className="h-4 w-4 rounded border-slate-300 accent-accent-500"
                />
                Financiamento Bancário
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-slate-50/70 px-3 py-2 text-xs font-semibold text-navy-900 hover:border-navy-300">
                <input
                  type="checkbox"
                  checked={mcmv}
                  onChange={(e) => updateParam({ mcmv: e.target.checked ? '1' : '' })}
                  className="h-4 w-4 rounded border-slate-300 accent-accent-500"
                />
                Minha Casa Minha Vida
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-slate-50/70 px-3 py-2 text-xs font-semibold text-navy-900 hover:border-navy-300">
                <input
                  type="checkbox"
                  checked={excludeMultipropriedade}
                  onChange={(e) => updateParam({ semMultipropriedade: e.target.checked ? '1' : '' })}
                  className="h-4 w-4 rounded border-slate-300 accent-accent-500"
                />
                Desabilitar Multipropriedade
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-slate-50/70 px-3 py-2 text-xs font-semibold text-navy-900 hover:border-navy-300">
                <input
                  type="checkbox"
                  checked={belowAppraisal}
                  onChange={(e) => updateParam({ abaixoLaudo: e.target.checked ? '1' : '' })}
                  className="h-4 w-4 rounded border-slate-300 accent-accent-500"
                />
                Preço abaixo do laudo
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-slate-50/70 px-3 py-2 text-xs font-semibold text-navy-900 hover:border-navy-300">
                <input
                  type="checkbox"
                  checked={acceptsExchange}
                  onChange={(e) => updateParam({ permuta: e.target.checked ? '1' : '' })}
                  className="h-4 w-4 rounded border-slate-300 accent-accent-500"
                />
                Aceita Permuta
              </label>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <input
                  type="number"
                  min={0}
                  value={maxDownPayment}
                  onChange={(e) => updateParam({ entradaMax: e.target.value })}
                  placeholder="Valor Máx. de Entrada (R$)"
                  aria-label="Valor máximo de entrada para financiamento direto"
                  className="field-input text-xs"
                />
                <p className="mt-1 text-[10px] text-slate-400">*Valor máximo de entrada para financiamento direto</p>
              </div>
              <input
                type="number"
                min={0}
                value={priceMin}
                onChange={(e) => updateParam({ precoMin: e.target.value })}
                placeholder="Valor Mínimo (R$)"
                aria-label="Valor mínimo"
                className="field-input h-10 text-xs"
              />
              <input
                type="number"
                min={0}
                value={priceMax}
                onChange={(e) => updateParam({ precoMax: e.target.value })}
                placeholder="Valor Máximo (R$)"
                aria-label="Valor máximo"
                className="field-input h-10 text-xs"
              />
            </div>
          </div>

          {/* Atalhos de finalidade */}
          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
            {(
              [
                { value: '', label: 'Todos' },
                { value: 'venda', label: 'Venda' },
                { value: 'lancamento', label: 'Lançamento' },
                { value: 'locacao', label: 'Locação' },
              ] as { value: PropertyPurpose | ''; label: string }[]
            ).map((pill) => (
              <button
                key={pill.label}
                type="button"
                onClick={() => updateParam({ finalidade: pill.value })}
                className={cn(
                  'rounded-full px-4 py-1.5 text-xs font-bold transition',
                  purpose === pill.value
                    ? 'bg-navy-900 text-white shadow-sm'
                    : 'border border-line bg-white text-navy-800 hover:border-navy-300',
                )}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </section>

        <PublicBannerSlot slot="between_sections" banners={activeBanners ?? []} includeGlobal showAdvertiseFallback className="px-0 pt-0" />

        {loading && properties.length === 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <CardSkeleton key={idx} />
            ))}
          </div>
        ) : properties.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<House className="h-7 w-7" />}
              title="Nenhum imóvel encontrado"
              description="Tente ajustar os filtros acima para visualizar outras oportunidades cadastradas."
              action={
                hasFilters ? (
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {properties.map((property) => (
                <PublicPropertyCard key={property.id} property={property} />
              ))}
            </div>

            {hasMore && (
              <div className="mt-8 flex justify-center">
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => setLimit((n) => n + 12)}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Carregar mais imóveis ({total - properties.length} restantes)
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
