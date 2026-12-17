import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Building, Layers, MapPin, Search } from 'lucide-react'
import { PublicBannerSlot } from '@/components/public/PublicBannerSlot'
import { buttonStyles } from '@/components/ui/Button'
import { CardSkeleton, EmptyState } from '@/components/ui/Feedback'
import { SmartImage } from '@/components/ui/Misc'
import { DevelopmentStatusBadge } from '@/components/ui/StatusBadges'
import { APP_NAME, DEVELOPMENT_STATUS_LABELS, ROLE_HOME } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { bannerService } from '@/services/banners/bannerService'
import { developmentService } from '@/services/developments/developmentService'
import { formatCurrency } from '@/utils/format'
import { applySeoMeta } from '@/utils/seo'

export function PublicDevelopmentsPage() {
  const { session } = useAuth()
  const [search, setSearch] = useState('')
  const [cityFilter, setCityFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const adminHref = session ? ROLE_HOME[session.role] : '/admin'

  const { data: activeBanners } = useQuery(() => bannerService.listActiveForHome(), [])
  const { data, loading } = useQuery(async () => {
    const [devsPage, builders] = await Promise.all([
      developmentService.list({ pageSize: 100, sortBy: 'createdAt', sortDir: 'desc' }),
      repositories.builders.listAll(),
    ])
    return {
      developments: devsPage.data,
      builderMap: new Map(builders.map((b) => [b.id, b.name])),
    }
  }, [])

  useEffect(() => {
    return applySeoMeta({
      title: `Lançamentos e Empreendimentos | ${APP_NAME}`,
      description: `Conheça os lançamentos imobiliários, empreendimentos em obras e prontos para morar publicados no ${APP_NAME}.`,
    })
  }, [])

  const cities = useMemo(
    () => [...new Set((data?.developments ?? []).map((d) => d.city))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [data],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (data?.developments ?? []).filter((d) => {
      if (cityFilter && d.city !== cityFilter) return false
      if (statusFilter && d.status !== statusFilter) return false
      if (!q) return true
      return `${d.name} ${d.city} ${d.neighborhood} ${d.description}`.toLowerCase().includes(q)
    })
  }, [data, search, cityFilter, statusFilter])

  return (
    <div>
      <section className="border-b border-line bg-navy-950 py-10 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-accent-400 uppercase">Empreendimentos</p>
            <h1 className="mt-1.5 font-display text-3xl font-extrabold sm:text-4xl">Lançamentos e obras em destaque</h1>
            <p className="mt-2 max-w-2xl text-sm text-navy-100/80">
              Projetos das construtoras e incorporadoras parceiras integrados à plataforma.
            </p>
          </div>
          <Link to={adminHref} className={buttonStyles({ variant: 'accent', size: 'sm' })}>
            Gerenciar empreendimentos
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="card mb-7 grid gap-3 p-4 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar empreendimento, bairro ou cidade..."
              className="field-input pl-10"
              aria-label="Buscar lançamentos"
            />
          </div>
          <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="field-input" aria-label="Filtrar por cidade">
            <option value="">Todas as cidades</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="field-input" aria-label="Filtrar por estágio">
            <option value="">Todos os estágios</option>
            {Object.entries(DEVELOPMENT_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <PublicBannerSlot slot="between_sections" banners={activeBanners ?? []} includeGlobal showAdvertiseFallback className="px-0 pt-0" />

        {loading && !data ? (
          <div className="grid gap-6 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<Layers className="h-7 w-7" />}
              title="Nenhum lançamento encontrado"
              description="Tente ajustar os filtros de busca ou estágio para visualizar outros empreendimentos."
            />
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {filtered.map((dev) => {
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
                    <h2 className="font-display text-lg font-extrabold text-navy-900">{dev.name}</h2>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-500" />
                      {dev.neighborhood}, {dev.city}/{dev.state}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <Building className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      {data?.builderMap.get(dev.builderId) ?? 'Construtora parceira'}
                    </p>
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600">{dev.description}</p>
                    <div className="mt-auto flex items-center justify-between border-t border-line pt-4">
                      <div>
                        <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">A partir de</p>
                        <p className="font-display text-lg font-extrabold text-navy-900">
                          {Number.isFinite(priceFrom) ? formatCurrency(priceFrom) : 'Sob consulta'}
                        </p>
                      </div>
                      <Link
                        to={`/imoveis?term=${encodeURIComponent(dev.name)}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-accent-600 hover:text-accent-700"
                      >
                        Ver unidades <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
