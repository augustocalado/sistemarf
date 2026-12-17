import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Bath,
  BedDouble,
  Building,
  BuildingComplex,
  Car,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  House,
  Layers,
  Lock,
  Mail,
  MapPin,
  Maximize,
  Menu,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState, CardSkeleton } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { SmartImage } from '@/components/ui/Misc'
import { DevelopmentStatusBadge, PropertyStatusBadge } from '@/components/ui/StatusBadges'
import { APP_NAME, APP_SLOGAN, PROPERTY_PURPOSE_LABELS, PROPERTY_STATUS_LABELS, PROPERTY_TYPE_LABELS, ROLE_HOME } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { bannerService } from '@/services/banners/bannerService'
import { developmentService } from '@/services/developments/developmentService'
import { propertyService, type PropertyView } from '@/services/properties/propertyService'
import type { BannerSlot, PromotionalBanner, PropertyPurpose, PropertyType } from '@/types'
import { cn } from '@/utils/cn'
import { formatArea, formatCurrency } from '@/utils/format'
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

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1800&q=75'
const CURRENT_YEAR = new Date().getFullYear()

interface CityNeighborhoodSummary {
  city: string
  state: string
  total: number
  neighborhoods: { name: string; count: number }[]
}

function buildLocationHref(cityName: string, neighborhoodName?: string): string {
  const params = new URLSearchParams()
  if (cityName) params.set('cidade', cityName)
  if (neighborhoodName) params.set('bairro', neighborhoodName)
  const qs = params.toString()
  return qs ? `/?${qs}#imoveis` : '/#imoveis'
}

function HomeBannerSlot({
  slot,
  banners,
  onOpenProperty,
}: {
  slot: BannerSlot
  banners: PromotionalBanner[]
  onOpenProperty: (propertyId: string) => void
}) {
  const items = banners.filter((b) => b.slot === slot)
  if (items.length === 0) return null

  return (
    <section aria-label="Destaques patrocinados" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className={cn('grid gap-5', items.length > 1 ? 'md:grid-cols-2' : 'grid-cols-1')}>
        {items.map((banner) => {
          const actionContent = (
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
              <button
                key={banner.id}
                type="button"
                onClick={() => onOpenProperty(banner.propertyId as string)}
                className="group block w-full text-left"
              >
                {actionContent}
              </button>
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
                {actionContent}
              </a>
            )
          }

          return (
            <div key={banner.id} className="group">
              {actionContent}
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function HomePage() {
  const { session } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Filtros da busca pública (cidade e bairro sincronizados na URL para indexação no Google)
  const [term, setTerm] = useState('')
  const debouncedTerm = useDebounce(term, 250)
  const [purpose, setPurpose] = useState<PropertyPurpose | ''>('')
  const [type, setType] = useState<PropertyType | ''>('')
  const [bedrooms, setBedrooms] = useState('')
  const [priceMax, setPriceMax] = useState('')
  const city = searchParams.get('cidade') ?? ''
  const neighborhood = searchParams.get('bairro') ?? ''
  const [limit, setLimit] = useState(9)

  // Modal de detalhes públicos do imóvel
  const [selectedProperty, setSelectedProperty] = useState<PropertyView | null>(null)

  const adminHref = session ? ROLE_HOME[session.role] : '/admin'

  const { data: activeBanners } = useQuery(() => bannerService.listActiveForHome(), [])

  const { data: catalogMeta } = useQuery(async () => {
    const [filterOptions, allProps, companies, builders, developers, developments] = await Promise.all([
      propertyService.getFilterOptions(),
      propertyService.search({ pageSize: 500 }),
      repositories.companies.listAll(),
      repositories.builders.listAll(),
      repositories.developers.listAll(),
      developmentService.list({ pageSize: 6, sortBy: 'createdAt', sortDir: 'desc' }),
    ])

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

    const locationsByCity: CityNeighborhoodSummary[] = Array.from(cityMap.entries())
      .map(([cityName, info]) => ({
        city: cityName,
        state: info.state,
        total: info.total,
        neighborhoods: Array.from(info.neighborhoods.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
      }))
      .sort((a, b) => a.city.localeCompare(b.city, 'pt-BR'))

    return {
      cities: filterOptions.cities,
      neighborhoods: filterOptions.neighborhoods,
      locationsByCity,
      companies: companies.filter((c) => c.status === 'active'),
      builders: builders.filter((b) => b.status === 'active'),
      developers,
      developments: developments.data,
    }
  }, [])

  const openBannerProperty = async (propertyId: string) => {
    const detail = await propertyService.getDetail(propertyId)
    if (detail?.property) {
      setSelectedProperty(detail.property)
    }
  }

  // Nunca passamos viewerId na Home pública: dados privados (endereço, proprietário e contato do dono) ficam sempre ocultos.
  const { data: propertiesResult, loading: loadingProperties } = useQuery(
    () =>
      propertyService.search({
        term: debouncedTerm.trim() || undefined,
        purpose: purpose || undefined,
        type: type || undefined,
        bedrooms: bedrooms ? Number(bedrooms) : undefined,
        priceMax: priceMax ? Number(priceMax) : undefined,
        city: city || undefined,
        neighborhood: neighborhood || undefined,
        page: 1,
        pageSize: limit,
        sortBy: 'createdAt',
        sortDir: 'desc',
      }),
    [debouncedTerm, purpose, type, bedrooms, priceMax, city, neighborhood, limit],
  )

  const properties = propertiesResult?.data ?? []
  const totalProperties = propertiesResult?.total ?? 0
  const hasMore = properties.length < totalProperties

  const partnersCount = useMemo(
    () => (catalogMeta?.companies.length ?? 0) + (catalogMeta?.builders.length ?? 0),
    [catalogMeta],
  )

  const availableNeighborhoods = useMemo(() => {
    if (!catalogMeta) return []
    if (city) {
      const match = catalogMeta.locationsByCity.find((l) => l.city === city)
      return match ? match.neighborhoods.map((n) => n.name) : []
    }
    return catalogMeta.neighborhoods
  }, [catalogMeta, city])

  const updateLocationFilter = (nextCity: string, nextNeighborhood = '') => {
    const next = new URLSearchParams(searchParams)
    if (nextCity) next.set('cidade', nextCity)
    else next.delete('cidade')
    if (nextNeighborhood) next.set('bairro', nextNeighborhood)
    else next.delete('bairro')
    setSearchParams(next)
    setLimit(9)
  }

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }

  const clearFilters = () => {
    setTerm('')
    setPurpose('')
    setType('')
    setBedrooms('')
    setPriceMax('')
    updateLocationFilter('', '')
  }

  const hasActiveFilters = Boolean(term || purpose || type || bedrooms || priceMax || city || neighborhood)

  // Atualiza título, meta description e JSON-LD estruturado para indexação de cidades e bairros no Google
  useEffect(() => {
    const locations = catalogMeta?.locationsByCity ?? []
    const topCitiesText = locations
      .slice(0, 8)
      .map((l) => (l.state ? `${l.city}/${l.state}` : l.city))
      .join(', ')

    const pageTitle =
      neighborhood && city
        ? `Imóveis em ${neighborhood}, ${city} | ${APP_NAME}`
        : city
          ? `Imóveis em ${city} | ${APP_NAME}`
          : `${APP_NAME} — Imóveis à venda e locação por cidade e bairro`

    document.title = pageTitle

    const descriptionText =
      neighborhood && city
        ? `Encontre imóveis em ${neighborhood}, ${city} no ${APP_NAME}. Apartamentos, casas e lançamentos com contato direto com corretores e imobiliárias.`
        : city
          ? `Explore imóveis disponíveis em ${city} no ${APP_NAME}, filtrando por bairro, tipo e finalidade.`
          : topCitiesText
            ? `Imóveis à venda, locação e lançamentos em ${topCitiesText} e principais bairros no ${APP_NAME}.`
            : `${APP_NAME} — ${APP_SLOGAN} Plataforma imobiliária para corretores, imobiliárias e construtoras.`

    let metaDesc = document.querySelector('meta[name="description"]')
    if (!metaDesc) {
      metaDesc = document.createElement('meta')
      metaDesc.setAttribute('name', 'description')
      document.head.appendChild(metaDesc)
    }
    metaDesc.setAttribute('content', descriptionText)

    const scriptId = 'sistemafr-seo-jsonld'
    let ldScript = document.getElementById(scriptId) as HTMLScriptElement | null
    if (!ldScript) {
      ldScript = document.createElement('script')
      ldScript.id = scriptId
      ldScript.type = 'application/ld+json'
      document.head.appendChild(ldScript)
    }

    const origin = window.location.origin
    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'RealEstateAgent',
          name: APP_NAME,
          url: origin,
          description: descriptionText,
          areaServed: locations.flatMap((loc) => [
            {
              '@type': 'City',
              name: loc.state ? `${loc.city}, ${loc.state}` : loc.city,
              url: `${origin}${buildLocationHref(loc.city)}`,
            },
            ...loc.neighborhoods.map((nb) => ({
              '@type': 'Place',
              name: `${nb.name}, ${loc.city}${loc.state ? ` - ${loc.state}` : ''}`,
              url: `${origin}${buildLocationHref(loc.city, nb.name)}`,
            })),
          ]),
        },
        {
          '@type': 'ItemList',
          name: `Cidades e bairros atendidos pelo ${APP_NAME}`,
          numberOfItems: locations.length,
          itemListElement: locations.map((loc, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: loc.state ? `${loc.city} - ${loc.state}` : loc.city,
            url: `${origin}${buildLocationHref(loc.city)}`,
          })),
        },
      ],
    }

    ldScript.text = JSON.stringify(jsonLd)

    return () => {
      document.getElementById(scriptId)?.remove()
    }
  }, [catalogMeta, city, neighborhood])

  return (
    <div className="min-h-screen bg-surface text-navy-900">
      {/* ============================================================ */}
      {/* HEADER                                                        */}
      {/* ============================================================ */}
      <header className="sticky top-0 z-40 border-b border-line/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-22 max-w-7xl items-center justify-between gap-4 px-4 py-2 sm:min-h-24 sm:px-6 lg:px-8">
          <Logo size="md" to="/" />

          <nav className="hidden items-center gap-7 text-sm font-semibold text-navy-800 md:flex" aria-label="Navegação principal">
            <button type="button" onClick={() => scrollToSection('imoveis')} className="transition hover:text-accent-600">
              Imóveis
            </button>
            <button type="button" onClick={() => scrollToSection('lancamentos')} className="transition hover:text-accent-600">
              Lançamentos
            </button>
            <button type="button" onClick={() => scrollToSection('parceiros')} className="transition hover:text-accent-600">
              Parceiros
            </button>
            <button type="button" onClick={() => scrollToSection('localizacoes')} className="transition hover:text-accent-600">
              Cidades e bairros
            </button>
            <button type="button" onClick={() => scrollToSection('diferenciais')} className="transition hover:text-accent-600">
              Sobre
            </button>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <Link
              to={adminHref}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-800 active:scale-[0.98]"
            >
              <ShieldCheck className="h-4 w-4 text-accent-400" />
              {session ? 'Acessar Painel Admin' : 'Acesso Admin'}
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-navy-800 md:hidden"
            aria-label="Abrir menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-line bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col gap-2 text-sm font-semibold text-navy-800">
              <button type="button" onClick={() => scrollToSection('imoveis')} className="rounded-xl px-3 py-2 text-left hover:bg-navy-50">
                Imóveis
              </button>
              <button type="button" onClick={() => scrollToSection('lancamentos')} className="rounded-xl px-3 py-2 text-left hover:bg-navy-50">
                Lançamentos
              </button>
              <button type="button" onClick={() => scrollToSection('parceiros')} className="rounded-xl px-3 py-2 text-left hover:bg-navy-50">
                Parceiros
              </button>
              <button type="button" onClick={() => scrollToSection('localizacoes')} className="rounded-xl px-3 py-2 text-left hover:bg-navy-50">
                Cidades e bairros
              </button>
              <button type="button" onClick={() => scrollToSection('diferenciais')} className="rounded-xl px-3 py-2 text-left hover:bg-navy-50">
                Sobre
              </button>
              <div className="mt-2 flex flex-col gap-2 border-t border-line pt-3">
                <Link
                  to={adminHref}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white"
                >
                  <ShieldCheck className="h-4 w-4 text-accent-400" />
                  {session ? 'Acessar Painel Admin' : 'Acesso Admin'}
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* ============================================================ */}
      {/* BANNER HERO                                                   */}
      {/* ============================================================ */}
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

        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Texto principal à esquerda */}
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
                Explore oportunidades de venda, locação e lançamentos das principais imobiliárias e construtoras parceiras, com acesso direto aos corretores e tabelas atualizadas.
              </p>

              {/* Indicadores no banner */}
              <div className="mt-7 flex flex-wrap gap-3">
                {[
                  { label: 'Imóveis no catálogo', value: totalProperties > 0 ? `${totalProperties}+` : '—' },
                  { label: 'Parceiros ativos', value: partnersCount > 0 ? `${partnersCount}+` : '—' },
                  { label: 'Empreendimentos', value: catalogMeta ? `${catalogMeta.developments.length}+` : '—' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-white/12 bg-white/8 px-4 py-2.5 backdrop-blur-sm"
                  >
                    <p className="font-display text-xl font-extrabold text-white">{stat.value}</p>
                    <p className="text-[11px] font-medium text-navy-200">{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Busca específica ao lado da escrita */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                scrollToSection('imoveis')
              }}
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
                    <label htmlFor="hero-purpose" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Finalidade
                    </label>
                    <select
                      id="hero-purpose"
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
                    <label htmlFor="hero-type" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Tipo de imóvel
                    </label>
                    <select
                      id="hero-type"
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
                    <label htmlFor="hero-city" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Cidade
                    </label>
                    <select
                      id="hero-city"
                      value={city}
                      onChange={(e) => updateLocationFilter(e.target.value, '')}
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
                    <label htmlFor="hero-neighborhood" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Bairro
                    </label>
                    <select
                      id="hero-neighborhood"
                      value={neighborhood}
                      onChange={(e) => updateLocationFilter(city, e.target.value)}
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
                    <label htmlFor="hero-bedrooms" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Dormitórios
                    </label>
                    <select
                      id="hero-bedrooms"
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
                    <label htmlFor="hero-price" className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Valor máximo
                    </label>
                    <select
                      id="hero-price"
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
                  Ver {totalProperties} imóvel(is) encontrado(s)
                </Button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <HomeBannerSlot
        slot="hero_bottom"
        banners={activeBanners ?? []}
        onOpenProperty={(propId) => void openBannerProperty(propId)}
      />

      {/* ============================================================ */}
      {/* IMÓVEIS CADASTRADOS                                           */}
      {/* ============================================================ */}
      <section id="imoveis" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-7 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-accent-600 uppercase">Vitrine de imóveis</p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
              {neighborhood && city
                ? `Imóveis em ${neighborhood}, ${city}`
                : city
                  ? `Imóveis em ${city}`
                  : 'Imóveis cadastrados no sistema'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              {totalProperties} oportunidade{totalProperties === 1 ? '' : 's'} disponíve{totalProperties === 1 ? 'l' : 'is'} para consulta e contato com o anunciante.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                onClick={() => setPurpose(pill.value)}
                className={cn(
                  'rounded-full px-4 py-2 text-xs font-bold transition',
                  purpose === pill.value
                    ? 'bg-navy-900 text-white shadow-sm'
                    : 'border border-line bg-white text-navy-800 hover:border-navy-300',
                )}
              >
                {pill.label}
              </button>
            ))}

            <select
              value={city}
              onChange={(e) => updateLocationFilter(e.target.value, '')}
              aria-label="Filtrar por cidade"
              className="h-9 rounded-full border border-line bg-white px-3.5 text-xs font-semibold text-navy-800 outline-none focus:border-navy-500"
            >
              <option value="">Todas as cidades</option>
              {(catalogMeta?.cities ?? []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={neighborhood}
              onChange={(e) => updateLocationFilter(city, e.target.value)}
              aria-label="Filtrar por bairro"
              className="h-9 rounded-full border border-line bg-white px-3.5 text-xs font-semibold text-navy-800 outline-none focus:border-navy-500"
            >
              <option value="">Todos os bairros</option>
              {availableNeighborhoods.map((nb) => (
                <option key={nb} value={nb}>
                  {nb}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-full px-3 py-2 text-xs font-semibold text-accent-600 transition hover:bg-accent-50"
              >
                Limpar
              </button>
            )}
          </div>
        </div>

        {loadingProperties && properties.length === 0 ? (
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
              description="Tente ajustar os termos ou filtros selecionados para visualizar outros imóveis da plataforma."
              action={
                hasActiveFilters ? (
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
                <article
                  key={property.id}
                  className="card group flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-pop"
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-navy-100">
                    <SmartImage
                      src={property.images[0]}
                      alt={property.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                    <div className="absolute inset-x-0 top-0 flex flex-wrap gap-1.5 p-3">
                      <Badge tone={PURPOSE_TONES[property.purpose] ?? 'navy'} className="shadow-sm">
                        {PROPERTY_PURPOSE_LABELS[property.purpose]}
                      </Badge>
                      <Badge tone="slate" className="bg-white/95 shadow-sm ring-0">
                        {PROPERTY_TYPE_LABELS[property.type]}
                      </Badge>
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

                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="line-clamp-2 text-base leading-snug font-bold text-navy-900" title={property.title}>
                      {property.title}
                    </h3>
                    <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-500" />
                      <span className="truncate">
                        {property.neighborhood}, {property.city}/{property.state}
                      </span>
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-y border-line/80 py-3 text-[13px] text-navy-800">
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
                        <span className="inline-flex items-center gap-1.5" title="Vagas">
                          <Car className="h-4 w-4 text-slate-400" />
                          {property.parking}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                          {property.purpose === 'locacao' ? 'Aluguel' : 'Valor de venda'}
                        </p>
                        <p className="font-display text-2xl leading-tight font-extrabold text-navy-900">
                          {formatCurrency(property.price)}
                          {property.purpose === 'locacao' && <span className="text-sm font-semibold text-slate-500">/mês</span>}
                        </p>
                      </div>
                      <p className="max-w-[44%] truncate text-right text-[11px] font-medium text-slate-400" title={property.builderName}>
                        {property.builderName}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedProperty(property)}
                        className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white transition hover:bg-navy-800 active:scale-[0.98]"
                      >
                        Ver detalhes
                      </button>
                      {property.pdfUrl && (
                        <a
                          href={property.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-line bg-white px-2.5 text-xs font-semibold text-navy-800 transition hover:border-accent-400 hover:text-accent-600"
                          title="Abrir PDF"
                        >
                          <FileText className="h-4 w-4" />
                          PDF
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => openWhatsApp(buildPropertyShareText(property))}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 transition hover:bg-emerald-500 hover:text-white"
                        aria-label="Compartilhar no WhatsApp"
                        title="Compartilhar no WhatsApp"
                      >
                        <MessageCircle className="h-4.5 w-4.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {hasMore && (
              <div className="mt-8 flex justify-center">
                <Button variant="outline" size="lg" onClick={() => setLimit((n) => n + 9)} rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Carregar mais imóveis ({totalProperties - properties.length} restantes)
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      <HomeBannerSlot
        slot="between_sections"
        banners={activeBanners ?? []}
        onOpenProperty={(propId) => void openBannerProperty(propId)}
      />

      {/* ============================================================ */}
      {/* EMPREENDIMENTOS / LANÇAMENTOS                                 */}
      {/* ============================================================ */}
      {(catalogMeta?.developments.length ?? 0) > 0 && (
        <section id="lancamentos" className="border-y border-line bg-white py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold tracking-[0.14em] text-accent-600 uppercase">Empreendimentos</p>
                <h2 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
                  Lançamentos e obras em destaque
                </h2>
                <p className="mt-1.5 text-sm text-slate-500">
                  Projetos das construtoras e incorporadoras parceiras integrados à plataforma.
                </p>
              </div>
              <Link
                to={adminHref}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-navy-800 transition hover:text-accent-600"
              >
                Gerenciar no painel
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {catalogMeta?.developments.slice(0, 3).map((dev) => (
                <article key={dev.id} className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-pop">
                  <div className="relative aspect-[16/10] overflow-hidden bg-navy-100">
                    <SmartImage
                      src={dev.images[0]}
                      alt={dev.name}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                    />
                    <div className="absolute top-3 left-3">
                      <DevelopmentStatusBadge status={dev.status} />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="text-base font-bold text-navy-900">{dev.name}</h3>
                    <p className="mt-1 flex items-center gap-1.5 text-[13px] text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-500" />
                      {dev.neighborhood}, {dev.city}/{dev.state}
                    </p>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">{dev.description}</p>
                    <div className="mt-auto flex items-end justify-between gap-2 border-t border-line pt-4">
                      <div>
                        <p className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">A partir de</p>
                        <p className="font-display text-lg font-extrabold text-navy-900">
                          {dev.priceFrom > 0 ? formatCurrency(dev.priceFrom) : 'Sob consulta'}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700">
                        <Building className="h-3.5 w-3.5 text-slate-400" />
                        {dev.builderName}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ============================================================ */}
      {/* PARCEIROS (IMOBILIÁRIAS E CONSTRUTORAS)                       */}
      {/* ============================================================ */}
      <section id="parceiros" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-accent-600 uppercase">Rede credenciada</p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
              Nossos parceiros
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-500">
              Imobiliárias e construtoras que publicam suas carteiras, tabelas e empreendimentos no {APP_NAME}.
            </p>
          </div>
          <Link
            to="/login"
            className="inline-flex h-10 items-center gap-2 self-start rounded-xl border border-navy-200 bg-white px-4 text-sm font-semibold text-navy-900 transition hover:border-accent-400 hover:text-accent-600"
          >
            Quero ser parceiro
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Imobiliárias parceiras */}
        {(catalogMeta?.companies.length ?? 0) > 0 && (
          <div className="mb-10">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-bold tracking-wide text-navy-800 uppercase">
              <BuildingComplex className="h-4 w-4 text-accent-500" />
              Imobiliárias parceiras
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {catalogMeta?.companies.map((company) => (
                <div key={company.id} className="card flex flex-col justify-between p-5 transition hover:border-navy-200 hover:shadow-pop">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-900 font-display text-sm font-extrabold text-white">
                        {company.name.slice(0, 2).toUpperCase()}
                      </span>
                      <Badge tone="green">Parceiro ativo</Badge>
                    </div>
                    <h4 className="mt-4 text-base font-bold text-navy-900">{company.name}</h4>
                    <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-accent-500" />
                      {company.city}/{company.state}
                    </p>
                    {company.description && (
                      <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-500">{company.description}</p>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-3 text-xs text-slate-600">
                    {company.phone && (
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {company.phone}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Construtoras parceiras */}
        {(catalogMeta?.builders.length ?? 0) > 0 && (
          <div>
            <h3 className="mb-4 flex items-center gap-2 text-sm font-bold tracking-wide text-navy-800 uppercase">
              <Building className="h-4 w-4 text-accent-500" />
              Construtoras & Incorporadoras parceiras
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {catalogMeta?.builders.map((builder) => (
                <div key={builder.id} className="card flex flex-col justify-between p-4 transition hover:border-navy-200 hover:shadow-card">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                        <Layers className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h4 className="truncate text-sm font-bold text-navy-900" title={builder.name}>
                          {builder.name}
                        </h4>
                        <p className="text-xs text-slate-500">
                          {builder.city}/{builder.state}
                        </p>
                      </div>
                    </div>
                    {builder.description && (
                      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-500">{builder.description}</p>
                    )}
                  </div>
                  {builder.website && (
                    <a
                      href={builder.website.startsWith('http') ? builder.website : `https://${builder.website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 hover:text-accent-600"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Visitar site
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <HomeBannerSlot
        slot="mid_showcase"
        banners={activeBanners ?? []}
        onOpenProperty={(propId) => void openBannerProperty(propId)}
      />

      {/* ============================================================ */}
      {/* CIDADES E BAIRROS (SEO / INDEXAÇÃO GOOGLE)                    */}
      {/* ============================================================ */}
      <section id="localizacoes" aria-labelledby="seo-cidades-bairros" className="border-t border-line bg-surface/70 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-[0.14em] text-accent-600 uppercase">
                Regiões atendidas
              </p>
              <h2 id="seo-cidades-bairros" className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
                Cidades e bairros com imóveis disponíveis
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
                Navegue diretamente pelos municípios e bairros cadastrados no {APP_NAME} para encontrar apartamentos, casas, terrenos e lançamentos na sua região.
              </p>
            </div>
            {(city || neighborhood) && (
              <Link
                to="/#imoveis"
                onClick={() => scrollToSection('imoveis')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-600 hover:text-accent-700"
              >
                Ver todas as cidades
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {(catalogMeta?.locationsByCity ?? []).map((loc) => {
              const isCitySelected = city === loc.city
              return (
                <article
                  key={loc.city}
                  className={cn(
                    'rounded-2xl border bg-white p-5 transition',
                    isCitySelected ? 'border-accent-500 ring-2 ring-accent-500/15' : 'border-line hover:border-navy-300',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-base font-extrabold text-navy-900">
                      <Link
                        to={buildLocationHref(loc.city)}
                        onClick={() => {
                          setLimit(9)
                          scrollToSection('imoveis')
                        }}
                        className="inline-flex items-center gap-1.5 transition hover:text-accent-600"
                      >
                        <MapPin className="h-4 w-4 text-accent-500" />
                        <span>
                          Imóveis em {loc.city}
                          {loc.state ? ` — ${loc.state}` : ''}
                        </span>
                      </Link>
                    </h3>
                    <span className="shrink-0 rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-bold text-navy-700">
                      {loc.total} {loc.total === 1 ? 'imóvel' : 'imóveis'}
                    </span>
                  </div>

                  {loc.neighborhoods.length > 0 && (
                    <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label={`Bairros de ${loc.city}`}>
                      {loc.neighborhoods.map((nb) => {
                        const active = isCitySelected && neighborhood === nb.name
                        return (
                          <li key={`${loc.city}-${nb.name}`}>
                            <Link
                              to={buildLocationHref(loc.city, nb.name)}
                              onClick={() => {
                                setLimit(9)
                                scrollToSection('imoveis')
                              }}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition',
                                active
                                  ? 'border-navy-900 bg-navy-900 text-white'
                                  : 'border-line bg-surface/70 text-navy-800 hover:border-accent-400 hover:bg-accent-50 hover:text-accent-700',
                              )}
                            >
                              <span>{nb.name}</span>
                              <span className={cn('text-[10px]', active ? 'text-navy-200' : 'text-slate-400')}>
                                ({nb.count})
                              </span>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/* DIFERENCIAIS + CTA ADMIN                                      */}
      {/* ============================================================ */}
      <section id="diferenciais" className="border-t border-line bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-4">
            {[
              {
                icon: Search,
                title: 'Busca unificada',
                text: 'Filtre imóveis de múltiplas imobiliárias e construtoras por cidade, bairro, tipo e faixa de valor.',
              },
              {
                icon: Lock,
                title: 'Privacidade garantida',
                text: 'Endereço exato, nome e contato do proprietário permanecem protegidos e visíveis apenas para quem cadastrou.',
              },
              {
                icon: FileText,
                title: 'Tabelas em PDF e planilhas',
                text: 'Corretores e imobiliárias cadastram links de tabelas PDF e importam planilhas com agilidade.',
              },
              {
                icon: CheckCircle2,
                title: 'Parcerias verificadas',
                text: 'Conecte-se diretamente com o anunciante responsável para fechar parcerias com segurança.',
              },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-line bg-surface/60 p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
                  <item.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-bold text-navy-900">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.text}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-6 rounded-3xl bg-navy-900 px-6 py-8 text-white shadow-pop sm:flex-row sm:items-center sm:px-10">
            <div className="max-w-xl">
              <p className="text-xs font-bold tracking-[0.14em] text-accent-400 uppercase">Painel de Gestão</p>
              <h3 className="mt-1.5 font-display text-2xl font-extrabold">
                Você é corretor, imobiliária ou administrador?
              </h3>
              <p className="mt-1.5 text-sm text-navy-100/80">
                Acesse o sistema completo para cadastrar imóveis, gerenciar tabelas em PDF, acompanhar equipe e acessar seus dados privados.
              </p>
            </div>
            <Link
              to={adminHref}
              className="inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-accent-500 px-6 text-sm font-bold text-white shadow-lg shadow-accent-500/25 transition hover:bg-accent-600"
            >
              <ShieldCheck className="h-4.5 w-4.5" />
              {session ? 'Ir para o Painel Admin' : 'Acesso Admin'}
            </Link>
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/* FOOTER                                                        */}
      {/* ============================================================ */}
      <footer className="bg-navy-950 text-navy-100">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-4">
            <div className="md:col-span-2">
              <Logo onDark size="lg" to="/" />
              <p className="mt-3 max-w-md text-xs leading-relaxed text-navy-200/80">
                {APP_SLOGAN} Plataforma completa para divulgação de imóveis, lançamentos, tabelas em PDF e gestão de carteiras para corretores e imobiliárias.
              </p>
            </div>
            <div>
              <p className="text-xs font-bold tracking-wider text-white uppercase">Navegação</p>
              <ul className="mt-3 space-y-2 text-xs text-navy-200/85">
                <li>
                  <button type="button" onClick={() => scrollToSection('imoveis')} className="hover:text-accent-400">
                    Imóveis cadastrados
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => scrollToSection('lancamentos')} className="hover:text-accent-400">
                    Lançamentos
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => scrollToSection('parceiros')} className="hover:text-accent-400">
                    Parceiros
                  </button>
                </li>
                <li>
                  <Link to={adminHref} className="hover:text-accent-400">
                    Acesso Admin
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold tracking-wider text-white uppercase">Atendimento</p>
              <ul className="mt-3 space-y-2 text-xs text-navy-200/85">
                <li className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-accent-400" />
                  contato@portallitoraneo.com.br
                </li>
                <li className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-accent-400" />
                  (47) 3366-1200
                </li>
                <li className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-accent-400" />
                  Balneário Camboriú · SC
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-navy-300/80 sm:flex-row">
            <p>© {CURRENT_YEAR} {APP_NAME}. Todos os direitos reservados.</p>
            <p>
              Sistema desenvolvido por{' '}
              <a
                href="https://arcdigital.com.br"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-accent-400 transition hover:text-accent-300 hover:underline"
              >
                arcdigital.com.br
              </a>
            </p>
          </div>
        </div>
      </footer>

      {/* ============================================================ */}
      {/* MODAL DE DETALHES PÚBLICOS DO IMÓVEL                          */}
      {/* ============================================================ */}
      <Modal
        open={Boolean(selectedProperty)}
        onClose={() => setSelectedProperty(null)}
        size="xl"
        title={selectedProperty?.title ?? 'Detalhes do imóvel'}
        description={
          selectedProperty
            ? `${selectedProperty.code} · ${selectedProperty.neighborhood}, ${selectedProperty.city}/${selectedProperty.state}`
            : undefined
        }
        footer={
          selectedProperty && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {selectedProperty.pdfUrl && (
                  <a
                    href={selectedProperty.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-navy-900 transition hover:border-accent-400 hover:text-accent-600"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Abrir PDF
                  </a>
                )}
                <Button
                  variant="success"
                  leftIcon={<MessageCircle className="h-4 w-4" />}
                  onClick={() => openWhatsApp(buildPropertyShareText(selectedProperty))}
                >
                  Compartilhar no WhatsApp
                </Button>
              </div>
              <div className="flex items-center gap-2">
                {session && (
                  <Link
                    to={`/imovel/${selectedProperty.id}`}
                    className="inline-flex h-10 items-center rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white transition hover:bg-navy-800"
                  >
                    Abrir no painel
                  </Link>
                )}
                <Button variant="outline" onClick={() => setSelectedProperty(null)}>
                  Fechar
                </Button>
              </div>
            </div>
          )
        }
      >
        {selectedProperty && (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl bg-navy-100">
              <SmartImage
                src={selectedProperty.images[0]}
                alt={selectedProperty.title}
                className="aspect-[16/9] w-full object-cover"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-slate-50/70 p-4">
              <div>
                <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  {selectedProperty.purpose === 'locacao' ? 'Aluguel mensal' : 'Valor'}
                </p>
                <p className="font-display text-2xl font-extrabold text-navy-900">
                  {formatCurrency(selectedProperty.price)}
                  {selectedProperty.purpose === 'locacao' && <span className="text-sm font-semibold text-slate-500">/mês</span>}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone={PURPOSE_TONES[selectedProperty.purpose] ?? 'navy'}>
                  {PROPERTY_PURPOSE_LABELS[selectedProperty.purpose]}
                </Badge>
                <Badge tone="slate">{PROPERTY_TYPE_LABELS[selectedProperty.type]}</Badge>
                <PropertyStatusBadge status={selectedProperty.status} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Área privativa', value: formatArea(selectedProperty.area), icon: Maximize },
                { label: 'Dormitórios', value: String(selectedProperty.bedrooms), icon: BedDouble },
                { label: 'Suítes', value: String(selectedProperty.suites), icon: Bath },
                { label: 'Vagas', value: String(selectedProperty.parking), icon: Car },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border border-line bg-white px-3.5 py-3">
                  <s.icon className="h-4 w-4 text-navy-600" />
                  <p className="mt-1.5 font-display text-lg font-extrabold text-navy-900">{s.value}</p>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">{s.label}</p>
                </div>
              ))}
            </div>

            <div>
              <h4 className="section-title mb-2">Descrição</h4>
              <p className="text-sm leading-relaxed whitespace-pre-line text-slate-600">{selectedProperty.description}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-navy-50/50 px-4 py-3 text-xs text-navy-800">
              <span className="inline-flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5 text-accent-500" />
                Anunciante: <strong>{selectedProperty.contactName}</strong>
                {selectedProperty.contactPhone ? ` · ${selectedProperty.contactPhone}` : ''}
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <Lock className="h-3.5 w-3.5" />
                Endereço exato e dados do proprietário são privados.
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
