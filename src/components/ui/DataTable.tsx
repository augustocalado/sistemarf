import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/utils/cn'
import { TableSkeleton } from './Feedback'

export interface Column<T> {
  key: string
  header: ReactNode
  render?: (row: T) => ReactNode
  className?: string
  align?: 'left' | 'center' | 'right'
  sortable?: boolean
  /** Campo usado para ordenação (padrão: key) */
  sortKey?: string
  hideOnMobile?: boolean
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  rowKey: (row: T) => string
  loading?: boolean
  empty?: ReactNode
  onRowClick?: (row: T) => void
  sort?: { by: string; dir: 'asc' | 'desc' } | null
  onSortChange?: (key: string) => void
  footer?: ReactNode
  dense?: boolean
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  loading = false,
  empty,
  onRowClick,
  sort,
  onSortChange,
  footer,
  dense = false,
}: DataTableProps<T>) {
  const alignClass = (align?: Column<T>['align']) => (align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left')

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
      {loading && data.length === 0 ? (
        <TableSkeleton rows={6} cols={Math.min(columns.length, 5)} />
      ) : data.length === 0 ? (
        empty ?? <div className="px-6 py-14 text-center text-sm text-slate-500">Nenhum registro encontrado.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-line bg-slate-50/80">
                {columns.map((col) => {
                  const sortKey = col.sortKey ?? col.key
                  const active = sort?.by === sortKey
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      className={cn(
                        'px-4 py-3 text-[11px] font-bold tracking-wider text-slate-500 uppercase whitespace-nowrap first:pl-5 last:pr-5',
                        alignClass(col.align),
                        col.hideOnMobile && 'hidden lg:table-cell',
                      )}
                    >
                      {col.sortable && onSortChange ? (
                        <button
                          type="button"
                          onClick={() => onSortChange(sortKey)}
                          className={cn('inline-flex items-center gap-1 transition hover:text-navy-900', active && 'text-navy-900')}
                        >
                          {col.header}
                          {active ? (
                            sort?.dir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody className={cn('divide-y divide-line/80', loading && 'opacity-60')}>
              {data.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn('transition-colors', onRowClick ? 'cursor-pointer hover:bg-navy-50/50' : 'hover:bg-slate-50/60')}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        'px-4 align-middle text-navy-800 first:pl-5 last:pr-5',
                        dense ? 'py-2.5' : 'py-3.5',
                        alignClass(col.align),
                        col.hideOnMobile && 'hidden lg:table-cell',
                        col.className,
                      )}
                    >
                      {col.render ? col.render(row) : String((row as Record<string, unknown>)[col.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {footer}
    </div>
  )
}

interface PaginationProps {
  page: number
  totalPages: number
  total: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
  itemLabel?: string
}

export function Pagination({ page, totalPages, total, pageSize, onPageChange, onPageSizeChange, itemLabel = 'registros' }: PaginationProps) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)

  const pages: (number | '…')[] = []
  if (totalPages <= 6) {
    for (let i = 1; i <= totalPages; i++) pages.push(i)
  } else {
    pages.push(1)
    if (page > 3) pages.push('…')
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i)
    if (page < totalPages - 2) pages.push('…')
    pages.push(totalPages)
  }

  return (
    <div className="flex flex-col gap-3 border-t border-line bg-white px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
        <span>
          Mostrando <strong className="text-navy-900">{from}</strong>–<strong className="text-navy-900">{to}</strong> de{' '}
          <strong className="text-navy-900">{total}</strong> {itemLabel}
        </span>
        {onPageSizeChange && (
          <label className="flex items-center gap-2">
            <span>Itens por página</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="rounded-lg border border-line bg-white px-2 py-1 text-xs font-semibold text-navy-800 outline-none focus:border-navy-500"
            >
              {[5, 8, 10, 20, 50].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-navy-800 transition hover:bg-navy-50 disabled:pointer-events-none disabled:opacity-40"
          aria-label="Página anterior"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Anterior</span>
        </button>
        {pages.map((p, idx) =>
          p === '…' ? (
            <span key={`gap-${idx}`} className="px-1.5 text-xs text-slate-400">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              aria-current={p === page ? 'page' : undefined}
              className={cn(
                'h-8 min-w-8 rounded-lg px-2 text-xs font-semibold transition',
                p === page ? 'bg-navy-900 text-white shadow-sm' : 'text-navy-700 hover:bg-navy-50',
              )}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-navy-800 transition hover:bg-navy-50 disabled:pointer-events-none disabled:opacity-40"
          aria-label="Próxima página"
        >
          <span className="hidden sm:inline">Próxima</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
