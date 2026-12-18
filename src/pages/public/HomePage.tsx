import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Building, Layers, LocateFixed, MapPin, RefreshCw, Search, ShieldCheck, Sparkles } from 'lucide-react'
import { PublicBannerSlot } from '@/components/public/PublicBannerSlot'
import { PublicPropertyCard } from '@/components/public/PublicPropertyCard'
import { Button, buttonStyles } from '@/components/ui/Button'
import { CardSkeleton } from '@/components/ui/Feedback'
import { SmartImage } from '@/components/ui/Misc'
import { DevelopmentStatusBadge } from '@/components/ui/StatusBadges'
import { APP_NAME, APP_SLOGAN, PROPERTY_PURPOSE_LABELS, PROPERTY_TYPE_LABELS, ROLE_HOME } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { bannerService } from '@/services/banners/bannerService'
import { developmentService } from '@/services/developments/developmentService'
import { geoService, matchCatalogCity, type DetectedLocation } from '@/services/geo/geoService'
import { propertyService } from '@/services/properties/propertyService'
import { settingsService } from '@/services/settings/settingsService'
import type { PropertyPurpose, PropertyType } from '@/types'
import { formatCurrency } from '@/utils/format'
import { buildHomeJsonLd } from '@/utils/schema'
import { applySeoMeta } from '@/utils/seo'

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1800&q=75'

/** Embaralhamento leve em memória (Fisher-Yates com semente local) — sem consultas extras ao banco. */
function shuffleInMemory<T>(items: T[], seed: number): T[] {
  const arr = [...items]
  let s = (seed || 1) >>> 0
  for (let i = arr.length - 1; i > 0; i -= 1) {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    const j = s % (i + 1)
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

export function HomePage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  // Estado da busca específica ao lado do texto do Hero
  const [term, setTerm] = useState('')
  const [purpose, setPurpose] = useState<PropertyPurpose | ''>('')
  const [type, setType] = useState<PropertyType | ''>('')
  const [city, setCity] = useState('')
  const [neighborhood, setNeighborhood] = useState('')
  const [bedrooms, setBedrooms] = useState('')
  const [priceMax, setPriceMax] = useState('')
  const [shuffleSeed, setShuffleSeed] = useState(() => Math.floor(Math.random() * 2147483647))
  const [detectedLoc, setDetectedLoc] = useState<DetectedLocation | null>(() => geoService.getCached())
  const [geoAppliedCity, setGeoAppliedCity] = useState<string | null>(null)
  const [locatingGps, setLocatingGps] = useState(false)
  const [manualCitySelected, setManualCitySelected] = useState(false)

  const adminHref = session ? ROLE_HOME[session.role] : '/admin'

  const { data: activeBanners } = useQuery(() => bannerService.listActiveForHome(), [])

  const { data: catalogMeta, loading: loadingCatalog } = useQuery(async () => {
    const [filterOptions, allProps, companies, builders, developments] = await Promise.all([
      propertyService.getFilterOptions(),
      propertyService.search({ pageSize: 500 }),
      repositories.companies.listAll(),
      repositories.builders.listAll(),
      developmentService.list({ pageSize: 3, sortBy: 'createdAt', sortDir: 'desc' }),
    ])
    const nbByCity = new Map<string, Set<string>>()
    for (const p of allProps.data) {
      if (!p.city || !p.neighborhood) continue
      const set = nbByCity.get(p.city) ?? new Set<string>()
      set.add(p.neighborhood)
      nbByCity.set(p.city, set)
    }
    return {
      allProperties: allProps.data,
      cities: filterOptions.cities,
      neighborhoods: filterOptions.neighborhoods,
      nbByCity,
      partnersCount: companies.filter((c) => c.status === 'active').length + builders.filter((b) => b.status === 'active').length,
      developments: developments.data,
    }
  }, [])

  const availableNeighborhoods = useMemo(() => {
    if (!catalogMeta) return []
    if (city) {
      return [...(catalogMeta.nbByCity.get(city) ?? [])].sort((a, b) => a.localeCompare(b, 'pt-BR'))
    }
    return catalogMeta.neighborhoods
  }, [catalogMeta, city])

  // Filtra e sorteia os imóveis exclusivamente em memória a partir da carga única inicial
  const filteredProperties = useMemo(() => {
    const all = catalogMeta?.allProperties ?? []
    const q = term.trim().toLowerCase()
    const minBedrooms = bedrooms ? Number(bedrooms) : 0
    const maxPrice = priceMax ? Number(priceMax) : 0

    return all.filter((p) => {
      if (purpose && p.purpose !== purpose) return false
      if (type && p.type !== type) return false
      if (city && p.city !== city) return false
      if (neighborhood && p.neighborhood !== neighborhood) return false
      if (minBedrooms && p.bedrooms < minBedrooms) return false
      if (maxPrice && p.price > maxPrice) return false
      if (q) {
        const hay = `${p.code} ${p.title} ${p.description} ${p.city} ${p.neighborhood} ${p.builderName} ${p.companyName}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [catalogMeta, term, purpose, type, city, neighborhood, bedrooms, priceMax])

  const showcaseProperties = useMemo(
    () => shuffleInMemory(filteredProperties, shuffleSeed).slice(0, 6),
    [filteredProperties, shuffleSeed],
  )

  const hasActiveFilters = Boolean(term || purpose || type || city || neighborhood || bedrooms || priceMax)
  const totalMatches = filteredProperties.length

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const params = new URLSearchParams()
    if (term.trim()) params.set('term', term.trim())
    if (purpose) params.set('finalidade', purpose)
    if (type) params.set('tipo', type)
    if (city) params.set('cidade', city)
    if (neighborhood) params.set('bairro', neighborhood)
    if (bedrooms) params.set('dormitorios', bedrooms)
    if (priceMax) params.set('precoMax', priceMax)
    const qs = params.toString()
    navigate(qs ? `/imoveis?${qs}` : '/imoveis')
  }

  const clearFilters = () => {
    setTerm('')
    setPurpose('')
    setType('')
    setCity('')
    setNeighborhood('')
    setBedrooms('')
    setPriceMax('')
    setGeoAppliedCity(null)
    setManualCitySelected(true)
    geoService.setAllCitiesPreferred(true)
  }

  useEffect(() => {
    let active = true
    void geoService.detectByIp().then((loc) => {
      if (active && loc) setDetectedLoc(loc)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!detectedLoc || !catalogMeta?.cities.length) return
    if (manualCitySelected || geoService.isAllCitiesPreferred()) return
    const matched = matchCatalogCity(detectedLoc.city, catalogMeta.cities)
    if (matched && city !== matched) {
      setCity(matched)
      setNeighborhood('')
      setGeoAppliedCity(matched)
    }
  }, [detectedLoc, catalogMeta?.cities, manualCitySelected, city])

  const handleUseMyLocation = async () => {
    setLocatingGps(true)
    try {
      const loc = await geoService.detectByGps()
      setDetectedLoc(loc)
      setManualCitySelected(false)
      const matched = matchCatalogCity(loc.city, catalogMeta?.cities ?? [])
      if (matched) {
        setCity(matched)
        setNeighborhood('')
        setGeoAppliedCity(matched)
        toast.success(`Mostrando imóveis em ${matched}.`)
      } else {
        setGeoAppliedCity(null)
        toast.info(`Detectamos ${loc.city}${loc.state ? `/${loc.state}` : ''}. Ainda não há imóveis cadastrados nessa cidade — exibindo todo o litoral.`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível detectar sua localização.')
    } finally {
      setLocatingGps(false)
    }
  }

  useEffect(() => {
    const topCities = (catalogMeta?.cities ?? []).slice(0, 8).join(', ')
    const settings = settingsService.get()
    const base = (settings.canonicalBaseUrl || window.location.origin).replace(/\/+$/, '')
    return applySeoMeta({
      title: `${APP_NAME} — ${APP_SLOGAN}`,
      description: topCities
        ? `Imóveis à venda, locação e lançamentos em todas as cidades do litoral brasileiro, incluindo ${topCities}, Santos, Praia Grande e Cubatão no ${APP_NAME}.`
        : `${APP_NAME} — ${APP_SLOGAN} Imóveis em todas as cidades do litoral brasileiro.`,
      canonicalPath: '/',
      jsonLd: buildHomeJsonLd(base, catalogMeta?.cities ?? [], settings),
    })
  }, [catalogMeta?.cities])

  return (
    <div>
      {/* Hero com busca específica ao lado da escrita */}
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <img
          src={HERO_IMAGE}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-navy-950/95 via-navy-900/90 to-navy-800/80" />
        <div className="pointer-events-none absolute -top-32 -right-24 h-96 w-96 rounded-full bg-accent-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-navy-500/30 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-6 xl:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-bold tracking-[0.12em] text-accent-300 uppercase ring-1 ring-white/15 backdrop-blur">
                <Sparkles className="h-3.5 w-3.5" />
                Vitrine Oficial {APP_NAME}
              </span>
              <h1 className="mt-4 font-display text-3xl leading-[1.12] font-extrabold tracking-tight sm:text-5xl">
                Imóveis selecionados e{' '}
                <span className="text-accent-400">parceiros verificados</span> perto de você.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-navy-100/85 sm:text-lg">
                Explore oportunidades de venda, locação e lançamentos das principais imobiliárias e construtoras parceiras, com atendimento direto pelos corretores.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                {[
                  { label: 'Imóveis disponíveis', value: totalMatches > 0 ? `${totalMatches}+` : '—', to: '/imoveis' },
                  { label: 'Parceiros ativos', value: catalogMeta ? `${catalogMeta.partnersCount}+` : '—', to: '/parceiros' },
                  { label: 'Empreendimentos', value: catalogMeta ? `${catalogMeta.developments.length}+` : '—', to: '/lancamentos' },
                ].map((stat) => (
                  <Link
                    key={stat.label}
                    to={stat.to}
                    className="rounded-2xl border border-white/12 bg-white/8 px-4 py-2.5 backdrop-blur-sm transition hover:border-accent-400/50 hover:bg-white/14"
                  >
                    <p className="font-display text-xl font-extrabold text-white">{stat.value}</p>
                    <p className="text-[11px] font-medium text-navy-200">{stat.label}</p>
                  </Link>
                ))}
              </div>
            </div>

            <form
              onSubmit={handleSearchSubmit}
              className="rounded-3xl border border-white/20 bg-white p-5 text-navy-900 shadow-pop sm:p-6 lg:col-span-6 xl:col-span-5"
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold tracking-[0.12em] text-accent-600 uppercase">Busca específica</p>
                  <h2 className="font-display text-lg font-extrabold text-navy-900">Encontre o imóvel ideal</h2>
                </div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-xs font-semibold text-accent-600 hover:text-accent-700 hover:underline"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>

              <div className="space-y-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    placeholder="Código, título, palavra-chave..."
                    className="h-11 w-full rounded-xl border border-line bg-slate-50/70 pr-3.5 pl-10 text-sm text-navy-900 outline-none transition focus:border-navy-500 focus:bg-white"
                    aria-label="Buscar imóveis por palavra-chave"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="home-purpose" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Finalidade
                    </label>
                    <select
                      id="home-purpose"
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value as PropertyPurpose | '')}
                      className="h-10.5 w-full rounded-xl border border-line bg-slate-50/70 px-3 text-sm font-medium text-navy-900 outline-none focus:border-navy-500 focus:bg-white"
                    >
                      <option value="">Todas as finalidades</option>
                      {Object.entries(PROPERTY_PURPOSE_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="home-type" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Tipo de imóvel
                    </label>
                    <select
                      id="home-type"
                      value={type}
                      onChange={(e) => setType(e.target.value as PropertyType | '')}
                      className="h-10.5 w-full rounded-xl border border-line bg-slate-50/70 px-3 text-sm font-medium text-navy-900 outline-none focus:border-navy-500 focus:bg-white"
                    >
                      <option value="">Todos os tipos</option>
                      {Object.entries(PROPERTY_TYPE_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="home-city" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Cidade
                    </label>
                    <select
                      id="home-city"
                      value={city}
                      onChange={(e) => {
                        const nextCity = e.target.value
                        setCity(nextCity)
                        setNeighborhood('')
                        setManualCitySelected(true)
                        setGeoAppliedCity(null)
                        geoService.setAllCitiesPreferred(!nextCity)
                      }}
                      className="h-10.5 w-full rounded-xl border border-line bg-slate-50/70 px-3 text-sm font-medium text-navy-900 outline-none focus:border-navy-500 focus:bg-white"
                    >
                      <option value="">Todas as cidades</option>
                      {(catalogMeta?.cities ?? []).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="home-neighborhood" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Bairro
                    </label>
                    <select
                      id="home-neighborhood"
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      className="h-10.5 w-full rounded-xl border border-line bg-slate-50/70 px-3 text-sm font-medium text-navy-900 outline-none focus:border-navy-500 focus:bg-white"
                    >
                      <option value="">Todos os bairros</option>
                      {availableNeighborhoods.map((nb) => (
                        <option key={nb} value={nb}>
                          {nb}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="home-bedrooms" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Dormitórios
                    </label>
                    <select
                      id="home-bedrooms"
                      value={bedrooms}
                      onChange={(e) => setBedrooms(e.target.value)}
                      className="h-10.5 w-full rounded-xl border border-line bg-slate-50/70 px-3 text-sm font-medium text-navy-900 outline-none focus:border-navy-500 focus:bg-white"
                    >
                      <option value="">Qualquer qtd.</option>
                      <option value="1">1+ dormitório</option>
                      <option value="2">2+ dormitórios</option>
                      <option value="3">3+ dormitórios</option>
                      <option value="4">4+ dormitórios</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="home-price" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Valor máximo
                    </label>
                    <select
                      id="home-price"
                      value={priceMax}
                      onChange={(e) => setPriceMax(e.target.value)}
                      className="h-10.5 w-full rounded-xl border border-line bg-slate-50/70 px-3 text-sm font-medium text-navy-900 outline-none focus:border-navy-500 focus:bg-white"
                    >
                      <option value="">Qualquer valor</option>
                      <option value="500000">Até R$ 500 mil</option>
                      <option value="1000000">Até R$ 1 milhão</option>
                      <option value="2000000">Até R$ 2 milhões</option>
                      <option value="3500000">Até R$ 3,5 milhões</option>
                      <option value="5000000">Até R$ 5 milhões</option>
                    </select>
                  </div>
                </div>

                <Button type="submit" variant="accent" size="lg" className="mt-1 h-11.5 w-full" leftIcon={<Search className="h-4 w-4" />}>
                  Ver {totalMatches} imóvel(is) na página de busca
                </Button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <PublicBannerSlot
        slot="hero_bottom"
        extraSlots={['hero_top']}
        banners={activeBanners ?? []}
        includeGlobal
        showAdvertiseFallback
      />

      {/* Prévia rápida aleatória em memória (sem consultas extras ao banco) */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-100 bg-navy-50/60 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-navy-900">
            <MapPin className="h-4 w-4 shrink-0 text-accent-500" />
            {geoAppliedCity ? (
              <span>
                Localização detectada: <strong>{geoAppliedCity}</strong> — exibindo imóveis da sua cidade.
              </span>
            ) : city ? (
              <span>
                Filtrando imóveis em <strong>{city}</strong>.
              </span>
            ) : detectedLoc ? (
              <span>
                Sua região: <strong>{detectedLoc.city}{detectedLoc.state ? `/${detectedLoc.state}` : ''}</strong> — exibindo imóveis de todo o litoral.
              </span>
            ) : (
              <span>Exibindo imóveis disponíveis em todo o litoral brasileiro.</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {city && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg border border-navy-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-800 transition hover:border-accent-400 hover:text-accent-600"
              >
                Ver todas as cidades
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleUseMyLocation()}
              disabled={locatingGps}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60"
            >
              <LocateFixed className="h-3.5 w-3.5 text-accent-400" />
              {locatingGps ? 'Localizando...' : 'Usar minha localização'}
            </button>
          </div>
        </div>

        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-accent-600 uppercase">Vitrine rotativa</p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
              {city ? `Oportunidades em ${city}` : 'Oportunidades em destaque'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {filteredProperties.length > 6 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => setShuffleSeed(Math.floor(Math.random() * 2147483647))}
              >
                Sortear outros
              </Button>
            )}
            <Link to="/imoveis" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
              Ver todos os imóveis
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {loadingCatalog && !catalogMeta ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <CardSkeleton key={idx} />
            ))}
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {showcaseProperties.map((property) => (
              <PublicPropertyCard key={property.id} property={property} />
            ))}
          </div>
        )}
      </section>

      <PublicBannerSlot slot="between_sections" banners={activeBanners ?? []} showAdvertiseFallback />

      {/* Prévia rápida de Lançamentos */}
      {(catalogMeta?.developments.length ?? 0) > 0 && (
        <section className="border-y border-line bg-white py-12">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold tracking-[0.14em] text-accent-600 uppercase">Empreendimentos</p>
                <h2 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">Lançamentos em destaque</h2>
              </div>
              <Link to="/lancamentos" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
                Ver todos os lançamentos
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {catalogMeta?.developments.map((dev) => {
                const priceFrom = Math.min(...dev.typologies.map((t) => t.price).filter((p) => p > 0), Number.POSITIVE_INFINITY)
                return (
                  <article key={dev.id} className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-pop">
                    <div className="relative aspect-[16/10] overflow-hidden bg-navy-100">
                      <SmartImage src={dev.images[0]} alt={dev.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                      <div className="absolute top-3 left-3">
                        <DevelopmentStatusBadge status={dev.status} />
                      </div>
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <h3 className="font-display text-base font-extrabold text-navy-900">{dev.name}</h3>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-500" />
                        {dev.neighborhood}, {dev.city}/{dev.state}
                      </p>
                      <div className="mt-auto flex items-center justify-between border-t border-line pt-4">
                        <div>
                          <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">A partir de</p>
                          <p className="font-display text-lg font-extrabold text-navy-900">
                            {Number.isFinite(priceFrom) ? formatCurrency(priceFrom) : 'Sob consulta'}
                          </p>
                        </div>
                        <Link to={`/imoveis?term=${encodeURIComponent(dev.name)}`} className="text-xs font-bold text-accent-600 hover:underline">
                          Ver unidades
                        </Link>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </section>
      )}

      <PublicBannerSlot slot="mid_showcase" banners={activeBanners ?? []} showAdvertiseFallback />

      {/* Atalhos para as demais páginas do portal */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              icon: Building,
              title: 'Parceiros credenciados',
              text: 'Conheça as imobiliárias e construtoras integradas à rede.',
              to: '/parceiros',
              cta: 'Ver parceiros',
            },
            {
              icon: MapPin,
              title: 'Cidades e bairros',
              text: 'Navegue pelos municípios e bairros atendidos no portal.',
              to: '/cidades',
              cta: 'Explorar regiões',
            },
            {
              icon: Layers,
              title: 'Sobre a plataforma',
              text: 'Entenda como funciona a privacidade, tabelas PDF e o painel.',
              to: '/sobre',
              cta: 'Conhecer o portal',
            },
          ].map((card) => (
            <Link key={card.to} to={card.to} className="card group flex flex-col justify-between p-6 transition hover:-translate-y-0.5 hover:border-accent-300 hover:shadow-pop">
              <div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
                  <card.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-display text-lg font-extrabold text-navy-900">{card.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{card.text}</p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-accent-600 group-hover:underline">
                {card.cta}
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-6 rounded-3xl bg-navy-900 px-6 py-8 text-white shadow-pop sm:flex-row sm:items-center sm:px-10">
          <div className="max-w-xl">
            <p className="text-xs font-bold tracking-[0.14em] text-accent-400 uppercase">Painel de Gestão</p>
            <h3 className="mt-1.5 font-display text-2xl font-extrabold">Você é corretor, imobiliária ou administrador?</h3>
            <p className="mt-1.5 text-sm text-navy-100/80">
              Acesse o sistema completo para cadastrar imóveis, gerenciar tabelas em PDF, banners e sua carteira privada.
            </p>
          </div>
          <Link to={adminHref} className={buttonStyles({ variant: 'accent', size: 'lg', className: 'shrink-0' })}>
            <ShieldCheck className="h-4.5 w-4.5" />
            {session ? 'Ir para o Painel Admin' : 'Acesso Admin'}
          </Link>
        </div>
      </section>
    </div>
  )
}
