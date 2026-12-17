import { useState, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { cn } from '@/utils/cn'
import { initials } from '@/utils/format'
import { resolveMediaUrl } from '@/services/storage/storageService'
import { FALLBACK_PROPERTY_IMAGE } from '@/utils/images'
import { Skeleton } from './Feedback'

/* ----------------------------- PageHeader ----------------------------- */

interface PageHeaderProps {
  title: string
  subtitle?: string
  actions?: ReactNode
  eyebrow?: string
}

export function PageHeader({ title, subtitle, actions, eyebrow }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-[11px] font-bold tracking-[0.14em] text-accent-600 uppercase">{eyebrow}</p>}
        <h1 className="text-2xl font-extrabold text-navy-900 sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/* ------------------------------- StatCard ------------------------------ */

type StatTone = 'navy' | 'orange' | 'green' | 'red' | 'blue' | 'purple'

const STAT_TONES: Record<StatTone, string> = {
  navy: 'bg-navy-50 text-navy-800',
  orange: 'bg-accent-50 text-accent-600',
  green: 'bg-emerald-50 text-emerald-600',
  red: 'bg-red-50 text-red-600',
  blue: 'bg-sky-50 text-sky-600',
  purple: 'bg-violet-50 text-violet-600',
}

interface StatCardProps {
  label: string
  value: ReactNode
  icon: ReactNode
  hint?: string
  trend?: { value: string; positive?: boolean }
  tone?: StatTone
  loading?: boolean
  onClick?: () => void
}

export function StatCard({ label, value, icon, hint, trend, tone = 'navy', loading, onClick }: StatCardProps) {
  return (
    <div
      onClick={onClick}
      className={cn('card relative flex flex-col gap-3 p-5', onClick && 'cursor-pointer transition hover:-translate-y-0.5 hover:shadow-pop')}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-semibold text-slate-500">{label}</p>
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', STAT_TONES[tone])}>{icon}</span>
      </div>
      {loading ? (
        <Skeleton className="h-8 w-28" />
      ) : (
        <p className="font-display text-[26px] leading-none font-extrabold tracking-tight text-navy-900">{value}</p>
      )}
      <div className="flex items-center gap-2 text-xs">
        {trend && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-bold',
              trend.positive === false ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700',
            )}
          >
            {trend.positive === false ? <ArrowDownRight className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
            {trend.value}
          </span>
        )}
        {hint && <span className="text-slate-500">{hint}</span>}
      </div>
    </div>
  )
}

/* -------------------------------- Avatar ------------------------------- */

const AVATAR_COLORS = ['bg-navy-700', 'bg-accent-500', 'bg-emerald-600', 'bg-sky-700', 'bg-violet-600', 'bg-rose-500', 'bg-teal-600']

export function Avatar({
  name,
  src,
  size = 'md',
  className,
}: {
  name: string
  src?: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}) {
  const sizeClass = {
    xs: 'h-6 w-6 text-[10px]',
    sm: 'h-8 w-8 text-[11px]',
    md: 'h-10 w-10 text-xs',
    lg: 'h-12 w-12 text-sm',
    xl: 'h-20 w-20 text-xl',
  }[size]
  if (src) {
    return (
      <img
        src={resolveMediaUrl(src)}
        alt={name}
        className={cn('inline-block shrink-0 rounded-full object-cover ring-2 ring-white', sizeClass, className)}
      />
    )
  }
  const colorIndex = name.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % AVATAR_COLORS.length
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white', sizeClass, AVATAR_COLORS[colorIndex], className)}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  )
}

/* --------------------------------- Tabs -------------------------------- */

export interface TabItem {
  id: string
  label: string
  count?: number
  icon?: ReactNode
}

export function Tabs({ items, value, onChange, className }: { items: TabItem[]; value: string; onChange: (id: string) => void; className?: string }) {
  return (
    <div className={cn('flex gap-1 overflow-x-auto rounded-xl bg-slate-100/80 p-1', className)} role="tablist">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={value === item.id}
          onClick={() => onChange(item.id)}
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition',
            value === item.id ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-navy-800',
          )}
        >
          {item.icon}
          {item.label}
          {item.count !== undefined && (
            <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-bold', value === item.id ? 'bg-navy-900 text-white' : 'bg-slate-200 text-slate-600')}>
              {item.count}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

/* -------------------------------- Switch ------------------------------- */

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50',
        checked ? 'bg-accent-500' : 'bg-slate-300',
      )}
    >
      <span className={cn('inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-[3px]')} />
    </button>
  )
}

/* --------------------------- PropertyImage ----------------------------- */

export function SmartImage({ src, alt, className }: { src: string | undefined; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  const resolved = src ? resolveMediaUrl(src) : ''
  const finalSrc = !resolved || failed ? FALLBACK_PROPERTY_IMAGE : resolved
  return (
    <img
      src={finalSrc}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
      draggable={false}
    />
  )
}

/* ------------------------------ ProgressBar ---------------------------- */

export function ProgressBar({ value, tone = 'navy', className }: { value: number; tone?: 'navy' | 'orange' | 'green'; className?: string }) {
  const bar = tone === 'orange' ? 'bg-accent-500' : tone === 'green' ? 'bg-emerald-500' : 'bg-navy-800'
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-slate-100', className)}>
      <div className={cn('h-full rounded-full transition-all duration-500', bar)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}
