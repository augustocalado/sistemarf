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
  const markSize = size === 'lg' ? 46 : size === 'sm' ? 32 : 40
  const heightClass = size === 'lg' ? 'h-14' : size === 'sm' ? 'h-9' : 'h-12'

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
            'inline-flex items-center overflow-hidden rounded-xl transition',
            onDark ? 'bg-white px-2.5 py-1 shadow-sm' : '',
          )}
        >
          <img
            src={logoSrc}
            alt={settings.platformName}
            className={cn('w-auto max-w-[210px] object-contain sm:max-w-[240px]', heightClass)}
          />
        </span>
      )}
    </Link>
  )
}
