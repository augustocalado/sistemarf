import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Building, BuildingComplex, Globe, MapPin, Search } from 'lucide-react'
import { PublicBannerSlot } from '@/components/public/PublicBannerSlot'
import { Badge } from '@/components/ui/Badge'
import { APP_NAME } from '@/config/app'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { bannerService } from '@/services/banners/bannerService'
import { applySeoMeta } from '@/utils/seo'

export function PublicPartnersPage() {
  const [search, setSearch] = useState('')
  const { data: activeBanners } = useQuery(() => bannerService.listActiveForHome(), [])

  const { data } = useQuery(async () => {
    const [companies, builders] = await Promise.all([repositories.companies.listAll(), repositories.builders.listAll()])
    return {
      companies: companies.filter((c) => c.status === 'active'),
      builders: builders.filter((b) => b.status === 'active'),
    }
  }, [])

  useEffect(() => {
    return applySeoMeta({
      title: `Parceiros — Imobiliárias e Construtoras | ${APP_NAME}`,
      description: `Conheça as imobiliárias e construtoras parceiras que publicam imóveis, lançamentos e tabelas no ${APP_NAME}.`,
    })
  }, [])

  const q = search.trim().toLowerCase()
  const companies = useMemo(
    () => (data?.companies ?? []).filter((c) => !q || `${c.name} ${c.city} ${c.state}`.toLowerCase().includes(q)),
    [data, q],
  )
  const builders = useMemo(
    () => (data?.builders ?? []).filter((b) => !q || `${b.name} ${b.city} ${b.state}`.toLowerCase().includes(q)),
    [data, q],
  )

  return (
    <div>
      <section className="border-b border-line bg-navy-950 py-10 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-accent-400 uppercase">Rede credenciada</p>
            <h1 className="mt-1.5 font-display text-3xl font-extrabold sm:text-4xl">Nossos parceiros</h1>
            <p className="mt-2 max-w-2xl text-sm text-navy-100/80">
              Imobiliárias e construtoras que publicam suas carteiras, tabelas e empreendimentos no {APP_NAME}.
            </p>
          </div>
          <Link
            to="/planos"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent-500 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-accent-600"
          >
            Ver planos e ser parceiro
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
        <div className="card p-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar imobiliária ou construtora por nome ou cidade..."
              className="field-input pl-10"
              aria-label="Buscar parceiros"
            />
          </div>
        </div>

        <PublicBannerSlot slot="mid_showcase" banners={activeBanners ?? []} includeGlobal showAdvertiseFallback className="px-0 py-0" />

        <section>
          <div className="mb-4 flex items-center gap-2">
            <BuildingComplex className="h-4.5 w-4.5 text-accent-500" />
            <h2 className="text-sm font-bold tracking-wider text-navy-800 uppercase">Imobiliárias parceiras ({companies.length})</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {companies.map((company) => (
              <div key={company.id} className="card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    {company.logoUrl ? (
                      <img
                        src={company.logoUrl}
                        alt={company.name}
                        className="h-11 w-11 shrink-0 rounded-xl border border-line bg-white object-cover"
                      />
                    ) : (
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-sm font-extrabold text-accent-400">
                        {company.name
                          .split(' ')
                          .slice(0, 2)
                          .map((w) => w[0])
                          .join('')
                          .toUpperCase()}
                      </span>
                    )}
                    <Badge tone="green">Parceiro ativo</Badge>
                  </div>
                  <h3 className="mt-4 text-base font-bold text-navy-900">{company.name}</h3>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 text-accent-500" />
                    {company.city}/{company.state}
                  </p>
                  {company.description && <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-500">{company.description}</p>}
                </div>
                <div className="mt-4 border-t border-line pt-3 text-xs text-slate-500">{company.phone}</div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-4 flex items-center gap-2">
            <Building className="h-4.5 w-4.5 text-accent-500" />
            <h2 className="text-sm font-bold tracking-wider text-navy-800 uppercase">Construtoras integradas ({builders.length})</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {builders.map((builder) => (
              <div key={builder.id} className="card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                      <Building className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-navy-900" title={builder.name}>
                        {builder.name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {builder.city}/{builder.state}
                      </p>
                    </div>
                  </div>
                  {builder.description && <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-500">{builder.description}</p>}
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
        </section>
      </div>
    </div>
  )
}
