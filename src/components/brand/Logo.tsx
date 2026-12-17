import { Link } from 'react-router-dom'
import { cn } from '@/utils/cn'

export function LogoMark({ size = 40, onDark = false, className }: { size?: number; onDark?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" className={cn('shrink-0', className)} aria-hidden="true">
      <rect width="44" height="44" rx="12" fill={onDark ? '#ffffff' : '#0b1f3c'} fillOpacity={onDark ? 0.08 : 1} />
      {onDark && <rect x="0.5" y="0.5" width="43" height="43" rx="11.5" fill="none" stroke="#ffffff" strokeOpacity="0.18" />}
      <path d="M9.5 19.2 22 8.8l12.5 10.4" fill="none" stroke="#f97316" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <text
        x="22"
        y="33.5"
        textAnchor="middle"
        fontFamily="'Plus Jakarta Sans', Inter, Arial, sans-serif"
        fontWeight="800"
        fontSize="15.5"
        letterSpacing="-0.5"
        fill={onDark ? '#ffffff' : '#ffffff'}
      >
        FR
      </text>
    </svg>
  )
}

interface LogoProps {
  onDark?: boolean
  compact?: boolean
  to?: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export function Logo({ onDark = false, compact = false, to = '/', size = 'md', className }: LogoProps) {
  const markSize = size === 'lg' ? 46 : size === 'sm' ? 32 : 40
  const titleSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg'
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2.5', className)} aria-label="Sistema FR — página inicial">
      <LogoMark size={markSize} onDark={onDark} />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className={cn('font-display font-extrabold tracking-tight', titleSize, onDark ? 'text-white' : 'text-navy-900')}>
            Sistema <span className="text-accent-500">FR</span>
          </span>
          {size !== 'sm' && (
            <span className={cn('mt-1 text-[10px] font-semibold tracking-[0.08em] uppercase', onDark ? 'text-navy-200' : 'text-slate-500')}>
              Imóveis na palma da sua mão
            </span>
          )}
        </span>
      )}
    </Link>
  )
}
