import { useMemo, useState } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'
import { PROPERTY_FEATURE_GROUPS, type PropertyFeatureGroup } from '@/config/propertyFeatures'
import { cn } from '@/utils/cn'

interface PropertyFeaturesSelectorProps {
  selected: string[]
  onChange: (next: string[]) => void
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function PropertyFeaturesSelector({ selected, onChange }: PropertyFeaturesSelectorProps) {
  const [filter, setFilter] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const selectedSet = useMemo(() => new Set(selected), [selected])
  const term = normalize(filter.trim())

  const filteredGroups = useMemo(() => {
    if (!term) return PROPERTY_FEATURE_GROUPS
    return PROPERTY_FEATURE_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((item) => normalize(item).includes(term) || normalize(g.label).includes(term)),
    })).filter((g) => g.items.length > 0)
  }, [term])

  const toggleItem = (item: string) => {
    if (selectedSet.has(item)) {
      onChange(selected.filter((x) => x !== item))
    } else {
      onChange([...selected, item])
    }
  }

  const clearGroup = (group: PropertyFeatureGroup) => {
    const groupItems = new Set(group.items)
    onChange(selected.filter((x) => !groupItems.has(x)))
  }

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="section-title">Comodidades e diferenciais</h4>
          <p className="mt-0.5 text-xs text-slate-500">
            Marque todas as características presentes no imóvel ou condomínio.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-navy-900 px-3 py-1 text-xs font-bold text-white">
            {selected.length} selecionada(s)
          </span>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 transition hover:bg-red-50 hover:text-red-600"
            >
              Limpar tudo
            </button>
          )}
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filtrar características (ex.: piscina, frente mar, portaria 24h)..."
          className="field-input pr-9 pl-10"
        />
        {filter && (
          <button
            type="button"
            onClick={() => setFilter('')}
            aria-label="Limpar busca de características"
            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-navy-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {filteredGroups.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line py-6 text-center text-xs text-slate-500">
          Nenhuma característica encontrada para &ldquo;{filter}&rdquo;.
        </p>
      ) : (
        <div className="space-y-3">
          {filteredGroups.map((group) => {
            const countInGroup = group.items.filter((item) => selectedSet.has(item)).length
            const isOpen = term ? true : !collapsed[group.id]

            return (
              <div key={group.id} className="overflow-hidden rounded-2xl border border-line bg-white">
                <div className="flex items-center justify-between gap-2 border-b border-line/70 bg-slate-50/75 px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleCollapse(group.id)}
                    className="flex flex-1 items-center gap-2 text-left"
                    aria-expanded={isOpen}
                  >
                    <ChevronDown
                      className={cn('h-4 w-4 text-slate-500 transition-transform', !isOpen && '-rotate-90')}
                    />
                    <span className="text-sm font-bold text-navy-900">{group.label}</span>
                    {countInGroup > 0 && (
                      <span className="rounded-full bg-accent-500 px-2 py-0.5 text-[11px] font-bold text-white">
                        {countInGroup}
                      </span>
                    )}
                  </button>
                  {countInGroup > 0 && (
                    <button
                      type="button"
                      onClick={() => clearGroup(group)}
                      className="text-[11px] font-semibold text-slate-500 hover:text-red-600"
                    >
                      Limpar
                    </button>
                  )}
                </div>

                {isOpen && (
                  <div className="grid gap-2 p-3.5 sm:grid-cols-2 lg:grid-cols-3">
                    {group.items.map((item) => {
                      const checked = selectedSet.has(item)
                      return (
                        <label
                          key={item}
                          className={cn(
                            'flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium transition select-none',
                            checked
                              ? 'border-accent-400 bg-accent-50/60 font-semibold text-navy-900 shadow-2xs'
                              : 'border-line/80 bg-white text-slate-700 hover:border-navy-200 hover:bg-navy-50/35',
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleItem(item)}
                            className="h-4 w-4 shrink-0 rounded border-slate-300 text-accent-500 accent-accent-500 focus:ring-accent-500"
                          />
                          <span className="leading-snug">{item}</span>
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
