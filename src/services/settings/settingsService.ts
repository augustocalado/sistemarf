/**
 * Configurações gerais da plataforma (incluindo identidade visual e PWA).
 * Persistidas em localStorage e isoladas neste serviço para que, na etapa 2,
 * passem a ser lidas/gravadas em uma tabela `platform_settings` no Supabase.
 */
export interface PlatformSettings {
  platformName: string
  slogan: string
  supportEmail: string
  supportPhone: string
  logoUrl: string
  pwaIconUrl: string
  pwaThemeColor: string
  defaultTrialDays: number
  allowPublicSignup: boolean
  maintenanceMode: boolean
  notifyNewSubscriptions: boolean
  notifyOverdueInvoices: boolean
  defaultCycle: 'monthly' | 'yearly'
  timezone: string
}

const STORAGE_KEY = 'portallitoraneo:settings:v1'
export const DEFAULT_LOGO_URL = '/logo-portal-litoraneo.jpg'
export const DEFAULT_PWA_ICON_URL = '/pwa-icon.png'

const DEFAULTS: PlatformSettings = {
  platformName: 'Portal Litorâneo',
  slogan: 'Seu novo imóvel, pertinho de você!',
  supportEmail: 'contato@portallitoraneo.com.br',
  supportPhone: '(47) 3366-1200',
  logoUrl: DEFAULT_LOGO_URL,
  pwaIconUrl: DEFAULT_PWA_ICON_URL,
  pwaThemeColor: '#0b1f3c',
  defaultTrialDays: 14,
  allowPublicSignup: true,
  maintenanceMode: false,
  notifyNewSubscriptions: true,
  notifyOverdueInvoices: true,
  defaultCycle: 'monthly',
  timezone: 'America/Sao_Paulo',
}

let cachedSettings: PlatformSettings | null = null
let manifestBlobUrl: string | null = null
const listeners = new Set<() => void>()

function loadSettingsFromStorage(): PlatformSettings {
  if (typeof window === 'undefined') return { ...DEFAULTS }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<PlatformSettings>) } : { ...DEFAULTS }
  } catch {
    return { ...DEFAULTS }
  }
}

function toAbsoluteUrl(url: string): string {
  if (typeof window === 'undefined') return url
  if (!url) return ''
  if (url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://')) return url
  return `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`
}

export function applyBrandingToDocument(settings: PlatformSettings): void {
  if (typeof document === 'undefined') return

  const iconHref = settings.pwaIconUrl || DEFAULT_PWA_ICON_URL
  const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (iconEl) iconEl.href = iconHref

  const appleEl = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
  if (appleEl) appleEl.href = iconHref

  const themeEl = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (themeEl) themeEl.content = settings.pwaThemeColor || '#0b1f3c'

  try {
    const manifestObj = {
      name: `${settings.platformName} — Soluções Imobiliárias`,
      short_name: settings.platformName.slice(0, 24),
      description: settings.slogan,
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait-primary',
      background_color: '#ffffff',
      theme_color: settings.pwaThemeColor || '#0b1f3c',
      lang: 'pt-BR',
      icons: [
        { src: toAbsoluteUrl(iconHref), sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
        { src: toAbsoluteUrl(iconHref), sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    }
    const blob = new Blob([JSON.stringify(manifestObj)], { type: 'application/manifest+json' })
    const nextUrl = URL.createObjectURL(blob)
    if (manifestBlobUrl) URL.revokeObjectURL(manifestBlobUrl)
    manifestBlobUrl = nextUrl

    const manifestEl = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    if (manifestEl) manifestEl.href = nextUrl
  } catch {
    // Fallback automático para /manifest.webmanifest estático
  }
}

export const settingsService = {
  get(): PlatformSettings {
    if (!cachedSettings) {
      cachedSettings = loadSettingsFromStorage()
    }
    return cachedSettings
  },

  save(settings: PlatformSettings): PlatformSettings {
    cachedSettings = { ...DEFAULTS, ...settings }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedSettings))
    } catch {
      // Armazenamento indisponível — alterações válidas apenas em memória.
    }
    applyBrandingToDocument(cachedSettings)
    listeners.forEach((listener) => listener())
    return cachedSettings
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  applyBrandingToDocument(): void {
    applyBrandingToDocument(settingsService.get())
  },

  defaults: DEFAULTS,
}
