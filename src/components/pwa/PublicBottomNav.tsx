import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BuildingComplex, House, Search } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { PROPERTY_PURPOSE_LABELS, PROPERTY_TYPE_LABELS } from '@/config/app'
import { useQuery } from '@/hooks/useQuery'
import { propertyService } from '@/services/properties/propertyService'
import type { PropertyPurpose, PropertyType } from '@/types'
import { cn } from '@/utils/cn'

export function PublicBottomNav() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [searchOpen, setSearchOpen] = useState(false)
  const [term, setTerm] = useState('')
  const [purpose, setPurpose] = useState<PropertyPurpose | ''>('')
  const [type, setType] = useState<PropertyType | ''>('')
  const [city, setCity] = useState('')

  const { data: filterOptions } = useQuery(
    () => (searchOpen ? propertyService.getFilterOptions() : Promise.resolve({ cities: [] as string[], neighborhoods: [] as string[] })),
    [searchOpen],
  )

  const isHome = pathname === '/' && !searchOpen
  const isProperties = (pathname.startsWith('/imoveis') || pathname.startsWith('/imovel')) && !searchOpen

  const handleSearch = (e: FormEvent) => {
    e.preventDefault()
    const params = new URLSearchParams()
    if (term.trim()) params.set('term', term.trim())
    if (purpose) params.set('finalidade', purpose)
    if (type) params.set('tipo', type)
    if (city) params.set('cidade', city)
    const qs = params.toString()
    setSearchOpen(false)
    navigate(qs ? `/imoveis?${qs}` : '/imoveis')
  }

  return (
    <>
      <nav
        aria-label="Navegação rápida do aplicativo"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line/90 bg-white/95 shadow-[0_-4px_20px_rgba(11,31,60,0.08)] backdrop-blur-md lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-3">
          <Link
            to="/"
            onClick={() => setSearchOpen(false)}
            className={cn(
              'relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition',
              isHome ? 'text-accent-600' : 'text-navy-700 hover:text-navy-900',
            )}
          >
            {isHome && <span className="absolute top-0 h-0.5 w-10 rounded-b-full bg-accent-500" />}
            <House className={cn('h-5 w-5', isHome && 'stroke-[2.4]')} />
            <span>Home</span>
          </Link>

          <Link
            to="/imoveis"
            onClick={() => setSearchOpen(false)}
            className={cn(
              'relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition',
              isProperties ? 'text-accent-600' : 'text-navy-700 hover:text-navy-900',
            )}
          >
            {isProperties && <span className="absolute top-0 h-0.5 w-10 rounded-b-full bg-accent-500" />}
            <BuildingComplex className={cn('h-5 w-5', isProperties && 'stroke-[2.4]')} />
            <span>Imóveis</span>
          </Link>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className={cn(
              'relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition',
              searchOpen ? 'text-accent-600' : 'text-navy-700 hover:text-navy-900',
            )}
          >
            {searchOpen && <span className="absolute top-0 h-0.5 w-10 rounded-b-full bg-accent-500" />}
            <Search className={cn('h-5 w-5', searchOpen && 'stroke-[2.4]')} />
            <span>Busca</span>
          </button>
        </div>
      </nav>

      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        size="sm"
        title="Buscar imóveis"
        description="Filtre por cidade, tipo, finalidade ou digite bairro e código."
      >
        <form onSubmit={handleSearch} className="space-y-4">
          <div>
            <label htmlFor="pwa-search-term" className="field-label">
              O que você procura?
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="pwa-search-term"
                type="search"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Bairro, empreendimento, código ou palavra-chave..."
                className="field-input pl-10"
                autoFocus
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pwa-search-purpose" className="field-label">
                Finalidade
              </label>
              <select
                id="pwa-search-purpose"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value as PropertyPurpose | '')}
                className="field-input"
              >
                <option value="">Todas</option>
                {(Object.entries(PROPERTY_PURPOSE_LABELS) as [PropertyPurpose, string][]).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pwa-search-type" className="field-label">
                Tipo
              </label>
              <select
                id="pwa-search-type"
                value={type}
                onChange={(e) => setType(e.target.value as PropertyType | '')}
                className="field-input"
              >
                <option value="">Todos</option>
                {(Object.entries(PROPERTY_TYPE_LABELS) as [PropertyType, string][]).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="pwa-search-city" className="field-label">
              Cidade
            </label>
            <select
              id="pwa-search-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="field-input"
            >
              <option value="">Todas as cidades</option>
              {(filterOptions?.cities ?? []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => {
                setTerm('')
                setPurpose('')
                setType('')
                setCity('')
              }}
            >
              Limpar
            </Button>
            <Button type="submit" variant="accent" className="flex-1" leftIcon={<Search className="h-4 w-4" />}>
              Buscar imóveis
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}
