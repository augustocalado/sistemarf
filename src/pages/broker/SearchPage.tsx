import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Bookmark, Funnel, House, RotateCcw, Search, X } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/DataTable'
import { CardSkeleton, EmptyState, ErrorState } from '@/components/ui/Feedback'
import { Checkbox, Input, Select } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/Misc'
import { PropertyCard } from '@/components/property/PropertyCard'
import {
  PROPERTY_PURPOSE_LABELS,
  PROPERTY_STATUS_LABELS,
  PROPERTY_TYPE_LABELS,
} from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { describeFilters, propertyService, type PropertyView } from '@/services/properties/propertyService'
import type { PropertyPurpose, PropertyStatus, PropertyType, SearchFilters } from '@/types'
import { cn } from '@/utils/cn'
import { formatCurrency, pluralize } from '@/utils/format'

const SORT_OPTIONS = [
  { value: 'createdAt:desc', label: 'Mais recentes' },
  { value: 'price:asc', label: 'Menor preço' },
  { value: 'price:desc', label: 'Maior preço' },
  { value: 'area:desc', label: 'Maior área privativa' },
  { value: 'bedrooms:desc', label: 'Mais dormitórios' },
]

const MIN_OPTIONS = [
  { value: '1', label: '1+' },
  { value: '2', label: '2+' },
  { value: '3', label: '3+' },
  { value: '4', label: '4+' },
]

const TYPE_OPTIONS = Object.entries(PROPERTY_TYPE_LABELS).map(([value, label]) => ({ value, label }))
const PURPOSE_OPTIONS = Object.entries(PROPERTY_PURPOSE_LABELS).map(([value, label]) => ({ value, label }))
const STATUS_OPTIONS = Object.entries(PROPERTY_STATUS_LABELS).map(([value, label]) => ({ value, label }))

/** Remove campos vazios para consulta e histórico. */
function compactFilters(input: SearchFilters): SearchFilters {
  const out: SearchFilters = {}
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null || value === '') continue
    ;(out as Record<string, unknown>)[key] = value
  }
  return out
}

function parseSort(value: string): { sortBy: string; sortDir: 'asc' | 'desc' } {
  const [sortBy, dir] = value.split(':')
  return { sortBy, sortDir: dir === 'asc' ? 'asc' : 'desc' }
}

function toOptionalNumber(value: string): number | undefined {
  if (value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
}

export function SearchPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const location = useLocation()
  const incoming = (location.state as { filters?: SearchFilters } | null)?.filters

  const [filters, setFilters] = useState<SearchFilters>(incoming ?? {})
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [sort, setSort] = useState('createdAt:desc')
  const [showFilters, setShowFilters] = useState(false)
  const [saving, setSaving] = useState(false)

  // Ao chegar de "buscar novamente" (histórico / painel), reaplica os filtros recebidos.
  useEffect(() => {
    const state = location.state as { filters?: SearchFilters } | null
    if (state?.filters) {
      setFilters(state.filters)
      setPage(1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])

  const { data: options, loading: optionsLoading } = useQuery(async () => {
    const [opts, all] = await Promise.all([
      propertyService.getFilterOptions(),
      propertyService.search({ pageSize: 500, viewerId: session?.userId }),
    ])
    return { ...opts, properties: all.data }
  }, [session?.userId])

  const { data: favoriteIds, reload: reloadFavorites } = useQuery(
    () => (session ? propertyService.listFavoriteIds(session.userId) : Promise.resolve([])),
    [session?.userId],
  )

  const debouncedFilters = useDebounce(filters, 320)
  const compactDebounced = useMemo(() => compactFilters(debouncedFilters), [debouncedFilters])
  const debouncedKey = JSON.stringify(compactDebounced)
  const { sortBy, sortDir } = parseSort(sort)

  const {
    data: result,
    loading,
    error,
    reload,
  } = useQuery(
    () => propertyService.search({ ...compactDebounced, page, pageSize, sortBy, sortDir, viewerId: session?.userId }),
    [debouncedKey, page, pageSize, sortBy, sortDir, session?.userId],
  )

  const stateOptions = useMemo(() => {
    const states = new Set((options?.properties ?? []).map((p) => p.state))
    return [...states].sort().map((s) => ({ value: s, label: s }))
  }, [options])

  const cityOptions = useMemo(() => {
    const list = options?.properties ?? []
    const filtered = filters.state ? list.filter((p) => p.state === filters.state) : list
    return [...new Set(filtered.map((p) => p.city))]
      .sort((a, b) => a.localeCompare(b, 'pt-BR'))
      .map((c) => ({ value: c, label: c }))
  }, [options, filters.state])

  const neighborhoodOptions = useMemo(() => {
    const list = options?.properties ?? []
    const filtered = filters.city
      ? list.filter((p) => p.city === filters.city)
      : filters.state
        ? list.filter((p) => p.state === filters.state)
        : list
    return [...new Set(filtered.map((p) => p.neighborhood))]
      .sort((a, b) => a.localeCompare(b, 'pt-BR'))
      .map((n) => ({ value: n, label: n }))
  }, [options, filters.city, filters.state])

  const builderOptions = useMemo(() => (options?.builders ?? []).map((b) => ({ value: b.id, label: b.name })), [options])
  const developerOptions = useMemo(() => (options?.developers ?? []).map((d) => ({ value: d.id, label: d.name })), [options])
  const developmentOptions = useMemo(
    () => (options?.developments ?? []).map((d) => ({ value: d.id, label: `${d.name} — ${d.city}` })),
    [options],
  )

  const update = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value === '' ? undefined : value }))
    setPage(1)
  }

  const handleState = (value: string) => {
    setFilters((prev) => ({ ...prev, state: value || undefined, city: undefined, neighborhood: undefined }))
    setPage(1)
  }

  const handleCity = (value: string) => {
    setFilters((prev) => ({ ...prev, city: value || undefined, neighborhood: undefined }))
    setPage(1)
  }

  const clearFilters = () => {
    setFilters({})
    setPage(1)
  }

  interface Chip {
    key: string
    label: string
    remove: () => void
  }

  const chips = useMemo<Chip[]>(() => {
    const list: Chip[] = []
    const add = (key: keyof SearchFilters, label: string, clear?: Partial<SearchFilters>) => {
      list.push({
        key,
        label,
        remove: () => {
          setFilters((prev) => ({ ...prev, [key]: undefined, ...clear }))
          setPage(1)
        },
      })
    }
    if (filters.term) add('term', `Busca: "${filters.term}"`)
    if (filters.purpose) add('purpose', `Finalidade: ${PROPERTY_PURPOSE_LABELS[filters.purpose]}`)
    if (filters.type) add('type', `Tipo: ${PROPERTY_TYPE_LABELS[filters.type]}`)
    if (filters.status) add('status', `Disponibilidade: ${PROPERTY_STATUS_LABELS[filters.status]}`)
    if (filters.state) add('state', `Estado: ${filters.state}`)
    if (filters.city) add('city', `Cidade: ${filters.city}`)
    if (filters.neighborhood) add('neighborhood', `Bairro: ${filters.neighborhood}`)
    if (filters.priceMin !== undefined) add('priceMin', `A partir de ${formatCurrency(filters.priceMin)}`)
    if (filters.priceMax !== undefined) add('priceMax', `Até ${formatCurrency(filters.priceMax)}`)
    if (filters.bedrooms) add('bedrooms', `${filters.bedrooms}+ dormitório${filters.bedrooms === 1 ? '' : 's'}`)
    if (filters.suites) add('suites', `${filters.suites}+ suíte${filters.suites === 1 ? '' : 's'}`)
    if (filters.parking) add('parking', `${filters.parking}+ vaga${filters.parking === 1 ? '' : 's'}`)
    if (filters.areaMin !== undefined) add('areaMin', `Área mín. ${filters.areaMin} m²`)
    if (filters.areaMax !== undefined) add('areaMax', `Área máx. ${filters.areaMax} m²`)
    if (filters.builderId) {
      const name = builderOptions.find((b) => b.value === filters.builderId)?.label ?? 'selecionada'
      add('builderId', `Construtora: ${name}`)
    }
    if (filters.developerId) {
      const name = developerOptions.find((d) => d.value === filters.developerId)?.label ?? 'selecionada'
      add('developerId', `Incorporadora: ${name}`)
    }
    if (filters.developmentId) {
      const name = developmentOptions.find((d) => d.value === filters.developmentId)?.label ?? 'selecionado'
      add('developmentId', `Empreendimento: ${name}`)
    }
    if (filters.directFinancing) add('directFinancing', 'Financiamento Direto')
    if (filters.bankFinancing) add('bankFinancing', 'Financiamento Bancário')
    if (filters.mcmv) add('mcmv', 'Minha Casa Minha Vida')
    if (filters.maxDownPayment !== undefined) add('maxDownPayment', `Entrada máx. ${formatCurrency(filters.maxDownPayment)}`)
    if (filters.excludeMultipropriedade) add('excludeMultipropriedade', 'Sem Multipropriedade')
    if (filters.belowAppraisal) add('belowAppraisal', 'Preço abaixo do laudo')
    if (filters.acceptsExchange) add('acceptsExchange', 'Aceita Permuta')
    return list
  }, [filters, builderOptions, developerOptions, developmentOptions])

  const handleSaveSearch = async () => {
    if (!session) return
    setSaving(true)
    try {
      const clean = compactFilters(filters)
      await propertyService.recordSearch(session.userId, describeFilters(clean), clean, result?.total ?? 0)
      toast.success('Busca salva no seu histórico. Você pode retomá-la quando quiser.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar a busca.')
    } finally {
      setSaving(false)
    }
  }

  const toggleFavorite = async (property: PropertyView) => {
    if (!session) return
    try {
      const active = await propertyService.toggleFavorite(session.userId, property.id)
      toast.success(
        active ? `${property.code} adicionado aos seus favoritos.` : `${property.code} removido dos seus favoritos.`,
        active ? 'Favorito salvo' : 'Favorito removido',
      )
      reloadFavorites()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível atualizar os favoritos.')
    }
  }

  const total = result?.total ?? 0
  const favorites = favoriteIds ?? []
  const activeFilterCount = chips.length

  return (
    <div>
      <PageHeader
        eyebrow="Pesquisa avançada"
        title="Buscar imóveis"
        subtitle="Encontre oportunidades por código, empreendimento, construtora, incorporadora, bairro, tipo, finalidade, preço, dormitórios, suítes, vagas e metragem. Endereço, proprietário e contato do proprietário são privados de quem cadastrou."
        actions={
          <>
            <Button
              variant="outline"
              className="lg:hidden"
              leftIcon={<Funnel className="h-4 w-4" />}
              onClick={() => setShowFilters((v) => !v)}
            >
              Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </Button>
            <Button variant="accent" loading={saving} leftIcon={<Bookmark className="h-4 w-4" />} onClick={() => void handleSaveSearch()}>
              Salvar busca no histórico
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[310px_1fr]">
        {/* Painel de filtros */}
        <aside className={cn('lg:sticky lg:top-24 lg:block', showFilters ? 'block' : 'hidden')}>
          <form
            className="card max-h-[calc(100vh-7.5rem)] overflow-y-auto p-5"
            onSubmit={(e) => e.preventDefault()}
            aria-label="Filtros de pesquisa"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-navy-900">
                <Funnel className="h-4 w-4 text-accent-500" />
                Filtros
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-navy-900 px-1.5 py-0.5 text-[10px] font-bold text-white">{activeFilterCount}</span>
                )}
              </h2>
              <div className="flex items-center gap-1">
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-navy-700 transition hover:bg-navy-50 hover:text-accent-600"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Limpar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowFilters(false)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-navy-900 lg:hidden"
                  aria-label="Fechar filtros"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <Input
                label="Busca por código, título ou bairro"
                placeholder="Ex.: BC-1001, Barra Sul..."
                leftIcon={<Search className="h-4 w-4" />}
                value={filters.term ?? ''}
                onChange={(e) => update('term', e.target.value)}
              />

              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Finalidade"
                  placeholder="Todas"
                  options={PURPOSE_OPTIONS}
                  value={filters.purpose ?? ''}
                  onChange={(e) => update('purpose', e.target.value as PropertyPurpose | '')}
                />
                <Select
                  label="Tipo de imóvel"
                  placeholder="Todos"
                  options={TYPE_OPTIONS}
                  value={filters.type ?? ''}
                  onChange={(e) => update('type', e.target.value as PropertyType | '')}
                />
              </div>

              <div className="border-t border-line pt-4">
                <p className="mb-3 text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">Localização</p>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Select label="Estado" placeholder="Todos" options={stateOptions} value={filters.state ?? ''} onChange={(e) => handleState(e.target.value)} />
                    <Select label="Cidade" placeholder="Todas" options={cityOptions} value={filters.city ?? ''} onChange={(e) => handleCity(e.target.value)} />
                  </div>
                  <Select
                    label="Bairro"
                    placeholder="Todos"
                    options={neighborhoodOptions}
                    value={filters.neighborhood ?? ''}
                    onChange={(e) => update('neighborhood', e.target.value)}
                  />
                </div>
              </div>

              <div className="border-t border-line pt-4">
                <p className="mb-3 text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">Características</p>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Select
                      label="Dormitórios"
                      placeholder="Qualquer"
                      options={MIN_OPTIONS}
                      value={filters.bedrooms ? String(filters.bedrooms) : ''}
                      onChange={(e) => update('bedrooms', toOptionalNumber(e.target.value))}
                    />
                    <Select
                      label="Suítes"
                      placeholder="Qualquer"
                      options={MIN_OPTIONS}
                      value={filters.suites ? String(filters.suites) : ''}
                      onChange={(e) => update('suites', toOptionalNumber(e.target.value))}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Select
                      label="Vagas"
                      placeholder="Qualquer"
                      options={MIN_OPTIONS}
                      value={filters.parking ? String(filters.parking) : ''}
                      onChange={(e) => update('parking', toOptionalNumber(e.target.value))}
                    />
                    <Select
                      label="Disponibilidade"
                      placeholder="Todas"
                      options={STATUS_OPTIONS}
                      value={filters.status ?? ''}
                      onChange={(e) => update('status', e.target.value as PropertyStatus | '')}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Área mín. (m²)"
                      type="number"
                      min={0}
                      placeholder="0"
                      value={filters.areaMin ?? ''}
                      onChange={(e) => update('areaMin', toOptionalNumber(e.target.value))}
                    />
                    <Input
                      label="Área máx. (m²)"
                      type="number"
                      min={0}
                      placeholder="Ex.: 150"
                      value={filters.areaMax ?? ''}
                      onChange={(e) => update('areaMax', toOptionalNumber(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-line pt-4">
                <p className="mb-3 text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">Condições de Pagamento</p>
                <div className="space-y-2.5">
                  <Checkbox
                    id="filter-direct-financing"
                    label="Financiamento Direto"
                    checked={Boolean(filters.directFinancing)}
                    onChange={(e) => update('directFinancing', e.target.checked ? true : undefined)}
                  />
                  <Checkbox
                    id="filter-bank-financing"
                    label="Financiamento Bancário"
                    checked={Boolean(filters.bankFinancing)}
                    onChange={(e) => update('bankFinancing', e.target.checked ? true : undefined)}
                  />
                  <Checkbox
                    id="filter-mcmv"
                    label="Minha Casa Minha Vida"
                    checked={Boolean(filters.mcmv)}
                    onChange={(e) => update('mcmv', e.target.checked ? true : undefined)}
                  />
                  <div className="pt-1">
                    <Input
                      label="Valor Máx. de Entrada (R$)"
                      type="number"
                      min={0}
                      placeholder="Ex.: 100000"
                      hint="*Valor máximo de entrada para financiamento direto"
                      value={filters.maxDownPayment ?? ''}
                      onChange={(e) => update('maxDownPayment', toOptionalNumber(e.target.value))}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <Input
                      label="Valor Mínimo (R$)"
                      type="number"
                      min={0}
                      placeholder="0"
                      value={filters.priceMin ?? ''}
                      onChange={(e) => update('priceMin', toOptionalNumber(e.target.value))}
                    />
                    <Input
                      label="Valor Máximo (R$)"
                      type="number"
                      min={0}
                      placeholder={options ? String(options.priceMax) : '0'}
                      value={filters.priceMax ?? ''}
                      onChange={(e) => update('priceMax', toOptionalNumber(e.target.value))}
                    />
                  </div>
                  {options && options.properties.length > 0 && (
                    <p className="text-[11px] text-slate-400">
                      Valores cadastrados variam de {formatCurrency(Math.min(...options.properties.map((p) => p.price)))} a {formatCurrency(options.priceMax)}.
                    </p>
                  )}
                  <div className="space-y-2.5 border-t border-line pt-3">
                    <Checkbox
                      id="filter-exclude-multipropriedade"
                      label="Desabilitar Multipropriedade"
                      checked={Boolean(filters.excludeMultipropriedade)}
                      onChange={(e) => update('excludeMultipropriedade', e.target.checked ? true : undefined)}
                    />
                    <Checkbox
                      id="filter-below-appraisal"
                      label="Preço abaixo do laudo"
                      checked={Boolean(filters.belowAppraisal)}
                      onChange={(e) => update('belowAppraisal', e.target.checked ? true : undefined)}
                    />
                    <Checkbox
                      id="filter-accepts-exchange"
                      label="Aceita Permuta"
                      checked={Boolean(filters.acceptsExchange)}
                      onChange={(e) => update('acceptsExchange', e.target.checked ? true : undefined)}
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-line pt-4">
                <p className="mb-3 text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">Construtora e empreendimento</p>
                <div className="space-y-3">
                  <Select
                    label="Construtora"
                    placeholder="Todas"
                    options={builderOptions}
                    value={filters.builderId ?? ''}
                    disabled={optionsLoading && builderOptions.length === 0}
                    onChange={(e) => update('builderId', e.target.value)}
                  />
                  <Select
                    label="Incorporadora"
                    placeholder="Todas"
                    options={developerOptions}
                    value={filters.developerId ?? ''}
                    onChange={(e) => update('developerId', e.target.value)}
                  />
                  <Select
                    label="Empreendimento"
                    placeholder="Todos"
                    options={developmentOptions}
                    value={filters.developmentId ?? ''}
                    onChange={(e) => update('developmentId', e.target.value)}
                  />
                </div>
              </div>
            </div>
          </form>
        </aside>

        {/* Resultados */}
        <div className="min-w-0 space-y-5">
          <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
                <Search className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-navy-900">
                  {loading && !result ? 'Buscando imóveis...' : `${total} ${pluralize(total, 'imóvel', 'imóveis')} ${total === 1 ? 'encontrado' : 'encontrados'}`}
                </p>
                <p className="text-xs text-slate-500">
                  {activeFilterCount > 0 ? `${activeFilterCount} filtro${activeFilterCount === 1 ? '' : 's'} ativo${activeFilterCount === 1 ? '' : 's'}` : 'Sem filtros aplicados — exibindo toda a carteira'}
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              Ordenar por
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value)
                  setPage(1)
                }}
                className="h-9 rounded-lg border border-line bg-white px-2.5 text-[13px] font-semibold text-navy-900 outline-none focus:border-navy-500"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {chips.map((chip) => (
                <Badge key={chip.key} tone="navy" className="gap-1 py-1 pr-1.5 pl-2.5 text-xs">
                  {chip.label}
                  <button
                    type="button"
                    onClick={chip.remove}
                    aria-label={`Remover filtro ${chip.label}`}
                    className="rounded-full p-0.5 transition hover:bg-navy-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-1.5 text-xs font-semibold text-accent-600 transition hover:text-accent-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Limpar filtros
              </button>
            </div>
          )}

          {error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : loading ? (
            <div className="grid gap-5 sm:grid-cols-2 2xl:grid-cols-3">
              {Array.from({ length: pageSize > 6 ? 6 : pageSize }).map((_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : !result || result.data.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<House className="h-7 w-7" />}
                title="Nenhum imóvel encontrado"
                description="Não encontramos imóveis com os filtros selecionados. Tente ampliar a faixa de preço, remover algum filtro ou buscar por outra localização."
                action={
                  activeFilterCount > 0 ? (
                    <Button variant="outline" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={clearFilters}>
                      Limpar filtros
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 2xl:grid-cols-3">
                {result.data.map((property) => (
                  <PropertyCard
                    key={property.id}
                    property={property}
                    isFavorite={favorites.includes(property.id)}
                    onToggleFavorite={(p) => void toggleFavorite(p)}
                  />
                ))}
              </div>
              <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
                <Pagination
                  page={result.page}
                  totalPages={result.totalPages}
                  total={result.total}
                  pageSize={result.pageSize}
                  onPageChange={(p) => {
                    setPage(p)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  onPageSizeChange={(size) => {
                    setPageSize(size)
                    setPage(1)
                  }}
                  itemLabel="imóveis"
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
