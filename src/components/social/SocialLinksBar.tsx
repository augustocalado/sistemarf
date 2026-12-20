import { cn } from '@/utils/cn'
import { normalizeSocialUrl } from '@/utils/social'

export function InstagramIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  )
}

export function FacebookIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.1H7.5v3h2.7V21h3.3z" />
    </svg>
  )
}

export function TikTokIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.86.13V9.4a6.33 6.33 0 0 0-.86-.06A6.34 6.34 0 0 0 3.14 15.7a6.34 6.34 0 0 0 10.86 4.43A6.3 6.3 0 0 0 15.82 15.7V8.76a8.24 8.24 0 0 0 4.8 1.54V6.86c-.36 0-.7-.06-1.03-.17z" />
    </svg>
  )
}

interface SocialLinksButtonsProps {
  instagramUrl?: string
  facebookUrl?: string
  tiktokUrl?: string
  advertiserName?: string
  size?: 'sm' | 'md'
  className?: string
}

export function SocialLinksButtons({
  instagramUrl,
  facebookUrl,
  tiktokUrl,
  advertiserName,
  size = 'md',
  className,
}: SocialLinksButtonsProps) {
  const ig = normalizeSocialUrl(instagramUrl, 'instagram')
  const fb = normalizeSocialUrl(facebookUrl, 'facebook')
  const tt = normalizeSocialUrl(tiktokUrl, 'tiktok')

  if (!ig && !fb && !tt) return null

  const boxSize = size === 'sm' ? 'h-9 w-9 rounded-xl' : 'h-10 w-10 rounded-xl'
  const iconSize = size === 'sm' ? 'h-4 w-4' : 'h-4.5 w-4.5'
  const suffix = advertiserName ? ` de ${advertiserName}` : ' do anunciante'

  return (
    <div className={cn('inline-flex items-center gap-1.5', className)}>
      {ig && (
        <a
          href={ig}
          target="_blank"
          rel="noopener noreferrer"
          title={`Instagram${suffix}`}
          aria-label={`Instagram${suffix}`}
          className={cn(
            'inline-flex items-center justify-center bg-pink-50 text-pink-600 transition hover:bg-gradient-to-tr hover:from-amber-500 hover:via-pink-500 hover:to-purple-600 hover:text-white',
            boxSize,
          )}
        >
          <InstagramIcon className={iconSize} />
        </a>
      )}
      {fb && (
        <a
          href={fb}
          target="_blank"
          rel="noopener noreferrer"
          title={`Facebook${suffix}`}
          aria-label={`Facebook${suffix}`}
          className={cn(
            'inline-flex items-center justify-center bg-blue-50 text-blue-600 transition hover:bg-blue-600 hover:text-white',
            boxSize,
          )}
        >
          <FacebookIcon className={iconSize} />
        </a>
      )}
      {tt && (
        <a
          href={tt}
          target="_blank"
          rel="noopener noreferrer"
          title={`TikTok${suffix}`}
          aria-label={`TikTok${suffix}`}
          className={cn(
            'inline-flex items-center justify-center bg-slate-100 text-slate-800 transition hover:bg-slate-900 hover:text-white',
            boxSize,
          )}
        >
          <TikTokIcon className={iconSize} />
        </a>
      )}
    </div>
  )
}
