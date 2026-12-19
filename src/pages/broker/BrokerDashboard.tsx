import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Calendar,
  Clock,
  FileSpreadsheet,
  Heart,
  House,
  Layers,
  MapPin,
  Repeat2,
  RotateCcw,
  Search,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/DataTable'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { PageHeader, SmartImage, StatCard } from '@/components/ui/Misc'
import { PropertyAlertsBanner } from '@/components/ui/PropertyAlertsBanner'
import { DevelopmentStatusBadge } from '@/components/ui/StatusBadges'
import { PropertyCard } from '@/components/property/PropertyCard'
import { PropertyFormModal } from '@/components/property/PropertyFormModal'
import { MonthlyContactsCard } from '@/components/contacts/MonthlyContactsCard'
import { DEVELOPMENT_STATUS_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { reportService } from '@/services/reports/reportService'
import { propertyService, type PropertyView } from '@/services/properties/propertyService'
import type { Property, SearchHistory } from '@/types'
import { cn } from '@/utils/cn'
import { downloadBrokerPropertiesExcel } from '@/utils/exportPropertiesExcel'
import { firstName, formatCurrency, formatRelative } from '@/utils/format'

export function BrokerDashboard() {
  const { session } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const userId = session?.userId ?? ''

  const [catalogSearch, setCatalogSearch] = useState('')
  const debouncedCatalogSearch = useDebounce(catalogSearch, 300)
  const [selectedCreatorId, setSelectedCreatorId] = useState('')
  const [catalogPage, setCatalogPage] = useState(1)
  const [catalogPageSize, setCatalogPageSize] = useState(6)
  const [downloadingCreator, setDownloadingCreator] = useState(false)
  const [editingProperty, setEditingProperty] = useState<Property | null>(null)

  const { data, loading, error, reload } = useQuery(async () => {
    if (!userId) return null
    const [metrics, favoriteIds, allPropertiesPage] = await Promise.all([
      reportService.getBrokerMetrics(userId),
      propertyService.listFavoriteIds(userId),
      propertyService.search({ sortBy: 'createdAt', sortDir: 'desc', pageSize: 500, viewerId: userId }),
    ])
    return { ...metrics, favoriteIds, allProperties: allPropertiesPage.data }
  }, [userId])

  const { data: catalogResult, loading: loadingCatalog } = useQuery(
    () =>
      userId
        ? propertyService.search({
            term: debouncedCatalogSearch.trim() || undefined,
            createdByUserId: selectedCreatorId || undefined,
            sortBy: 'createdAt',
            sortDir: 'desc',
            page: catalogPage,
            pageSize: catalogPageSize,
            viewerId: userId,
          })
        : Promise.resolve(null),
    [userId, debouncedCatalogSearch, selectedCreatorId, catalogPage, catalogPageSize],
  )

  const creatorOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of data?.allProperties ?? []) {
      if (p.createdByUserId && !map.has(p.createdByUserId)) {
        map.set(p.createdByUserId, p.contactName)
      }
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [data?.allProperties])

  const handleDownloadSelectedCreator = async () => {
    if (!selectedCreatorId) return
    const creatorName = creatorOptions.find((c) => c.id === selectedCreatorId)?.name ?? 'corretor'
    setDownloadingCreator(true)
    try {
      const { count, embeddedPhotos } = await downloadBrokerPropertiesExcel({
        createdByUserId: selectedCreatorId,
        contactName: creatorName,
        viewerId: userId,
      })
      toast.success(
        `Excel com ${count} imóvel(is) de ${creatorName} baixado${embeddedPhotos > 0 ? ` (${embeddedPhotos} foto(s) anexada(s))` : ''}.`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível baixar os imóveis deste corretor.')
    } finally {
      setDownloadingCreator(false)
    }
  }

  if (error) return <ErrorState message={error} onRetry={reload} />

  const openSearchWith = (filters?: SearchHistory['filters']) => {
    navigate('/corretor/busca', filters ? { state: { filters } } : undefined)
  }

  const toggleFavorite = async (property: PropertyView) => {
    if (!session) return
    try {
      const active = await propertyService.toggleFavorite(session.userId, property.id)
      toast.success(active ? `${property.code} adicionado aos favoritos.` : `${property.code} removido dos favoritos.`)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível atualizar os favoritos.')
    }
  }

  return (
    <div className="space-y-6">
      <PropertyAlertsBanner />

      {/* Boas-vindas */}
      <section className="relative overflow-hidden rounded-2xl bg-navy-900 px-6 py-7 text-white shadow-card sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-accent-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-navy-500/40 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-accent-300 uppercase ring-1 ring-white/10 ring-inset">
              <Sparkles className="h-3.5 w-3.5" />
              Painel do corretor
            </span>
            <h1 className="mt-4 font-display text-2xl leading-tight font-extrabold sm:text-3xl">
              Olá, {firstName(session?.name ?? 'corretor')}! Pronto para encontrar o próximo imóvel?
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-navy-100/80">
              Pesquise por código, empreendimento, construtora ou bairro, salve seus favoritos e compartilhe oportunidades com seus clientes pelo WhatsApp.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="accent" size="lg" leftIcon={<Search className="h-4.5 w-4.5" />} onClick={() => openSearchWith()}>
              Buscar imóveis
            </Button>
            <Link
              to="/corretor/favoritos"
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-white/10 px-5 text-[15px] font-semibold text-white ring-1 ring-white/20 ring-inset transition hover:bg-white/20"
            >
              <Heart className="h-4.5 w-4.5" />
              Favoritos
            </Link>
          </div>
        </div>
      </section>

      {/* Contatos recebidos no mês */}
      {userId && <MonthlyContactsCard mode="broker" userId={userId} />}

      {/* Indicadores */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Imóveis disponíveis"
          value={data ? data.availableProperties : '—'}
          icon={<House className="h-5 w-5" />}
          hint="Em toda a plataforma"
          tone="navy"
          loading={loading && !data}
          onClick={() => openSearchWith()}
        />
        <StatCard
          label="Meus favoritos"
          value={data ? data.favoritesCount : '—'}
          icon={<Heart className="h-5 w-5" />}
          hint="Imóveis salvos para acompanhar"
          tone="orange"
          loading={loading && !data}
          onClick={() => navigate('/corretor/favoritos')}
        />
        <StatCard
          label="Buscas no histórico"
          value={data ? data.searchesCount : '—'}
          icon={<Clock className="h-5 w-5" />}
          hint="Pesquisas salvas por você"
          tone="blue"
          loading={loading && !data}
          onClick={() => navigate('/corretor/historico')}
        />
        <StatCard
          label="Empreendimentos em destaque"
          value={data ? data.featuredDevelopments.length : '—'}
          icon={<Layers className="h-5 w-5" />}
          hint="Lançamentos e obras em evidência"
          tone="green"
          loading={loading && !data}
          onClick={() => openSearchWith({ purpose: 'lancamento' })}
        />
      </div>

      {/* Empreendimentos em destaque */}
      <section>
        <PageHeader
          title="Empreendimentos em destaque"
          subtitle="Lançamentos e obras recentes para indicar aos seus clientes."
          actions={
            <Button variant="outline" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />} onClick={() => openSearchWith({ purpose: 'lancamento' })}>
              Ver lançamentos
            </Button>
          }
        />
        {loading && !data ? (
          <div className="grid gap-5 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-72 w-full rounded-2xl" />
            ))}
          </div>
        ) : (data?.featuredDevelopments.length ?? 0) === 0 ? (
          <div className="card">
            <EmptyState
              icon={<Layers className="h-7 w-7" />}
              title="Nenhum empreendimento em destaque"
              description="Quando houver lançamentos ou obras em andamento, eles aparecerão aqui."
            />
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-3">
            {data?.featuredDevelopments.map((dev) => {
              const priceFrom = Math.min(...dev.typologies.map((t) => t.price).filter((p) => p > 0), Number.POSITIVE_INFINITY)
              return (
                <article key={dev.id} className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-pop">
                  <Link to={`/empreendimento/${dev.id}`} className="relative block aspect-[16/10] overflow-hidden bg-navy-100">
                    <SmartImage src={dev.images[0]} alt={dev.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                    <div className="absolute top-3 left-3">
                      <DevelopmentStatusBadge status={dev.status} />
                    </div>
                  </Link>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="line-clamp-1 text-[15px] font-bold text-navy-900">{dev.name}</h3>
                    <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-500" />
                      <span className="truncate">
                        {dev.neighborhood}, {dev.city}/{dev.state}
                      </span>
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <TrendingUp className="h-3.5 w-3.5" />
                        {DEVELOPMENT_STATUS_LABELS[dev.status]}
                      </span>
                      {dev.deliveryDate && (
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5" />
                          Entrega {formatRelative(dev.deliveryDate)}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex items-end justify-between gap-2 border-t border-line pt-3">
                      <div>
                        <p className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">A partir de</p>
                        <p className="font-display text-lg leading-tight font-extrabold text-navy-900">
                          {Number.isFinite(priceFrom) ? formatCurrency(priceFrom) : 'Sob consulta'}
                        </p>
                      </div>
                      <Link
                        to={`/empreendimento/${dev.id}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-navy-900 px-3.5 text-[13px] font-semibold text-white transition hover:bg-navy-800"
                      >
                        Ver
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Todos os imóveis cadastrados (3 por linha no PC) */}
      <section>
          <PageHeader
            title="Imóveis cadastrados no sistema"
            subtitle="Explore todos os imóveis da plataforma e baixe em Excel (.xlsx) com os dados e fotos anexadas."
            actions={
              <Button variant="outline" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />} onClick={() => openSearchWith()}>
                Busca avançada
              </Button>
            }
          />

          <div className="card mb-4 flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={catalogSearch}
                onChange={(e) => {
                  setCatalogSearch(e.target.value)
                  setCatalogPage(1)
                }}
                placeholder="Buscar por código, título, bairro ou cidade..."
                className="field-input pl-9"
                aria-label="Filtrar imóveis no painel"
              />
            </div>
            <select
              value={selectedCreatorId}
              onChange={(e) => {
                setSelectedCreatorId(e.target.value)
                setCatalogPage(1)
              }}
              aria-label="Filtrar por corretor ou anunciante"
              className="field-input sm:w-56"
            >
              <option value="">Todos os corretores</option>
              {creatorOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {selectedCreatorId && (
              <Button
                variant="accent"
                size="sm"
                loading={downloadingCreator}
                leftIcon={<FileSpreadsheet className="h-4 w-4" />}
                onClick={() => void handleDownloadSelectedCreator()}
              >
                Baixar imóveis deste corretor
              </Button>
            )}
          </div>

          {(loading || loadingCatalog) && !catalogResult ? (
            <div className="grid gap-5 sm:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-80 w-full rounded-2xl" />
              ))}
            </div>
          ) : (catalogResult?.data.length ?? 0) === 0 ? (
            <div className="card">
              <EmptyState
                icon={<House className="h-7 w-7" />}
                title="Nenhum imóvel encontrado"
                description="Ajuste a busca ou o filtro de corretor para visualizar outros imóveis cadastrados."
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {catalogResult?.data.map((property) => (
                  <PropertyCard
                    key={property.id}
                    property={property}
                    isFavorite={data?.favoriteIds.includes(property.id) ?? false}
                    onToggleFavorite={(p) => void toggleFavorite(p)}
                    onEdit={(p) => setEditingProperty(p)}
                  />
                ))}
              </div>
              {catalogResult && catalogResult.total > 0 && (
                <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
                  <Pagination
                    page={catalogResult.page}
                    totalPages={catalogResult.totalPages}
                    total={catalogResult.total}
                    pageSize={catalogResult.pageSize}
                    onPageChange={setCatalogPage}
                    onPageSizeChange={(size) => {
                      setCatalogPageSize(size)
                      setCatalogPage(1)
                    }}
                    itemLabel="imóveis"
                  />
                </div>
              )}
            </div>
          )}
        </section>

      {/* Buscas recentes + Atalhos rápidos lado a lado abaixo do catálogo */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="section-title">Buscas recentes</h2>
                <p className="mt-0.5 text-xs text-slate-500">Retome suas últimas pesquisas com um clique.</p>
              </div>
              <Link to="/corretor/historico" className="text-xs font-semibold text-navy-700 hover:text-accent-600">
                Ver histórico
              </Link>
            </div>
            {(data?.recentSearches.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Clock className="h-7 w-7" />}
                title="Nenhuma busca salva"
                description="Use a busca avançada e clique em “Salvar busca no histórico” para retomar depois."
                action={
                  <Button size="sm" variant="outline" leftIcon={<Search className="h-4 w-4" />} onClick={() => openSearchWith()}>
                    Fazer uma busca
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-line/70">
                {data?.recentSearches.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 px-5 py-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
                      <Search className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-[13px] font-semibold text-navy-900" title={item.label}>
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {item.resultsCount} resultado{item.resultsCount === 1 ? '' : 's'} · {formatRelative(item.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openSearchWith(item.filters)}
                      title="Buscar novamente"
                      aria-label={`Buscar novamente: ${item.label}`}
                      className="inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-700 transition hover:bg-navy-900 hover:text-white"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-5">
            <h3 className="section-title mb-3">Atalhos rápidos</h3>
            <div className="grid gap-2">
              {[
                { label: 'Pesquisa avançada', hint: 'Filtre por cidade, bairro, preço e mais', icon: Search, onClick: () => openSearchWith() },
                { label: 'Meus favoritos', hint: 'Imóveis que você salvou', icon: Heart, to: '/corretor/favoritos' },
                { label: 'Histórico de buscas', hint: 'Reveja pesquisas anteriores', icon: Clock, to: '/corretor/historico' },
                { label: 'Minha assinatura', hint: 'Plano, limites e pagamentos', icon: Wallet, to: '/corretor/assinatura' },
              ].map((item) => {
                const content = (
                  <>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                      <item.icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-navy-900">{item.label}</span>
                      <span className="block text-xs text-slate-500">{item.hint}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-300" />
                  </>
                )
                return item.to ? (
                  <Link key={item.label} to={item.to} className={cn('flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 transition hover:border-navy-300 hover:bg-navy-50/50')}>
                    {content}
                  </Link>
                ) : (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-left transition hover:border-navy-300 hover:bg-navy-50/50"
                  >
                    {content}
                  </button>
                )
              })}
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-navy-50/70 px-3.5 py-3 text-xs leading-relaxed text-navy-800">
              <Repeat2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-500" />
              Dica: use o atalho <kbd className="rounded border border-navy-200 bg-white px-1 font-semibold">Ctrl + K</kbd> para pesquisar imóveis, empreendimentos e páginas de qualquer lugar.
            </p>
          </section>
      </div>

      <PropertyFormModal
        open={Boolean(editingProperty)}
        onClose={() => setEditingProperty(null)}
        property={editingProperty}
        onSaved={() => {
          setEditingProperty(null)
          reload()
        }}
      />
    </div>
  )
}
