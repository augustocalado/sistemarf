import type { ReactNode } from 'react'
import { Inbox, LoaderCircle } from 'lucide-react'
import { cn } from '@/utils/cn'

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn('h-5 w-5 animate-spin text-navy-600', className)} />
}

export function LoadingState({ label = 'Carregando dados...', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 py-16 text-center', className)}>
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-navy-50">
        <Spinner className="h-6 w-6" />
      </div>
      <p className="text-sm font-medium text-slate-500">{label}</p>
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-red-100 bg-red-50/50 px-6 py-12 text-center">
      <p className="text-sm font-semibold text-red-700">Não foi possível carregar as informações</p>
      <p className="max-w-md text-sm text-red-600/80">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-1 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-navy-900 ring-1 ring-line transition hover:bg-navy-50">
          Tentar novamente
        </button>
      )}
    </div>
  )
}

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <div className="relative mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-navy-50 text-navy-500">
        {icon ?? <Inbox className="h-7 w-7" />}
        <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-accent-500 ring-4 ring-white" />
      </div>
      <h3 className="text-base font-bold text-navy-900">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-slate-200/70', className)} />
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-line">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-5 py-4">
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className={cn('h-4', c === 0 ? 'w-1/4' : c === cols - 1 ? 'ml-auto w-20' : 'flex-1')} />
          ))}
        </div>
      ))}
    </div>
  )
}

export function CardSkeleton() {
  return (
    <div className="card overflow-hidden">
      <Skeleton className="h-48 w-full rounded-none" />
      <div className="space-y-3 p-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-6 w-2/5" />
      </div>
    </div>
  )
}
