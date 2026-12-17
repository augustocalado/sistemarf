import { useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { DEFAULT_LOGO_URL, DEFAULT_PWA_ICON_URL, settingsService } from '@/services/settings/settingsService'
import { cn } from '@/utils/cn'

function usePlatformBranding() {
  return useSyncExternalStore(settingsService.subscribe, settingsService.get, settingsService.get)
}

export function LogoMark({ size = 40, onDark = false, className }: { size?: number; onDark?: boolean; className?: string }) {
  const settings = usePlatformBranding()
  const iconSrc = settings.pwaIconUrl || DEFAULT_PWA_ICON_URL

  return (
    <span
      style={{ width: size, height: size }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl',
        onDark ? 'bg-white/95 p-0.5 ring-1 ring-white/25' : 'bg-white p-0.5 shadow-sm ring-1 ring-navy-100',
        className,
      )}
    >
      <img src={iconSrc} alt={settings.platformName} className="h-full w-full object-contain" />
    </span>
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
  const settings = usePlatformBranding()
  const logoSrc = settings.logoUrl || DEFAULT_LOGO_URL
  const markSize = size === 'lg' ? 52 : size === 'sm' ? 38 : 44
  const sizeClass =
    size === 'lg'
      ? 'h-20 max-w-[300px] sm:h-24 sm:max-w-[380px]'
      : size === 'sm'
        ? 'h-14 max-w-[210px]'
        : 'h-16 max-w-[260px] sm:h-20 sm:max-w-[330px]'

  return (
    <Link
      to={to}
      className={cn('inline-flex items-center gap-2.5', className)}
      aria-label={`${settings.platformName} — página inicial`}
    >
      {compact ? (
        <LogoMark size={markSize} onDark={onDark} />
      ) : (
        <span
          className={cn(
            'inline-flex items-center overflow-hidden rounded-2xl transition',
            onDark ? 'bg-white px-3 py-1.5 shadow-sm' : '',
          )}
        >
          <img
            src={logoSrc}
            alt={settings.platformName}
            className={cn('w-auto object-contain', sizeClass)}
          />
        </span>
      )}
    </Link>
  )
}
