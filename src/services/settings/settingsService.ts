/**
 * Configurações gerais da plataforma (incluindo identidade visual e PWA).
 * Em modo demonstração ficam no localStorage; com Supabase ativo sincronizam
 * automaticamente com a tabela `platform_settings` (id = 'default').
 */
import { isSupabaseActive } from '@/config/env'
import { tryGetSupabaseClient } from '@/lib/supabase'
export interface CoastalRegionItem {
  id: string
  region: string
  states: string
  cities: string
}

export interface BannerPackageSetting {
  id: string
  days: number
  label: string
  price: number
  active: boolean
}

export interface PlatformSettings {
  platformName: string
  slogan: string
  supportEmail: string
  supportPhone: string
  logoUrl: string
  pwaIconUrl: string
  pwaThemeColor: string
  canonicalBaseUrl: string
  googleSiteVerification: string
  googleTagId: string
  metaPixelId: string
  aboutLead: string
  aboutCoverageTitle: string
  aboutCoverageDescription: string
  coastalRegions: CoastalRegionItem[]
  bannerPackages: BannerPackageSetting[]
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

export const DEFAULT_COASTAL_REGIONS: CoastalRegionItem[] = [
  {
    id: 'baixada-santista-sp',
    region: 'Baixada Santista & Litoral de SP',
    states: 'SP',
    cities:
      'Santos, Praia Grande, Cubatão, São Vicente, Guarujá, Bertioga, Mongaguá, Itanhaém, Peruíbe, Ilhabela, Ubatuba, Caraguatatuba e São Sebastião.',
  },
  {
    id: 'litoral-sul',
    region: 'Litoral Sul',
    states: 'SC · PR · RS',
    cities: 'Balneário Camboriú, Itapema, Porto Belo, Itajaí, Florianópolis, Bombinhas, Garopaba, Navegantes, Matinhos, Guaratuba e Torres.',
  },
  {
    id: 'litoral-rj-es',
    region: 'Litoral do Rio e Espírito Santo',
    states: 'RJ · ES',
    cities: 'Rio de Janeiro, Niterói, Búzios, Cabo Frio, Arraial do Cabo, Angra dos Reis, Paraty, Vitória, Vila Velha e Guarapari.',
  },
  {
    id: 'litoral-nordeste-norte',
    region: 'Litoral Nordeste e Norte',
    states: 'BA · SE · AL · PE · PB · RN · CE · PI · MA · PA · AP',
    cities: 'Salvador, Porto Seguro, Aracaju, Maceió, Recife, Porto de Galinhas, João Pessoa, Natal, Fortaleza, Jericoacoara e São Luís.',
  },
]

const DEFAULTS: PlatformSettings = {
  platformName: 'Portal Litorâneo',
  slogan: 'Seu novo imóvel, pertinho de você!',
  supportEmail: 'contato@portallitoraneo.com.br',
  supportPhone: '(47) 3366-1200',
  logoUrl: DEFAULT_LOGO_URL,
  pwaIconUrl: DEFAULT_PWA_ICON_URL,
  pwaThemeColor: '#0b1f3c',
  canonicalBaseUrl: 'https://www.portallitoraneo.com.br',
  googleSiteVerification: '6i0TbYiG0JjsWnjB-1elu1qaIXCOx3crKOnpc0rZr_k',
  googleTagId: '',
  metaPixelId: '',
  aboutLead:
    'Trabalhamos com todas as cidades do litoral brasileiro, conectando compradores, investidores, corretores autônomos, imobiliárias e construtoras do Sul ao Norte do Brasil com privacidade e agilidade comercial.',
  aboutCoverageTitle: 'Presentes em todas as cidades do litoral brasileiro',
  aboutCoverageDescription:
    'Não importa em qual município costeiro você atua ou procura um imóvel: nossa vitrine permite cadastrar empreendimentos, casas, apartamentos e terrenos em toda a faixa litorânea do país, organizando automaticamente cidades e bairros para os buscadores e clientes.',
  coastalRegions: DEFAULT_COASTAL_REGIONS,
  bannerPackages: [
    { id: 'pkg_15', days: 15, label: '15 dias', price: 0, active: true },
    { id: 'pkg_30', days: 30, label: '30 dias', price: 0, active: true },
    { id: 'pkg_60', days: 60, label: '60 dias', price: 0, active: true },
    { id: 'pkg_90', days: 90, label: '90 dias', price: 0, active: true },
  ],
  defaultTrialDays: 14,
  allowPublicSignup: false,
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
  if (typeof window === 'undefined') {
    return {
      ...DEFAULTS,
      coastalRegions: structuredClone(DEFAULT_COASTAL_REGIONS),
      bannerPackages: structuredClone(DEFAULTS.bannerPackages),
    }
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return {
        ...DEFAULTS,
        coastalRegions: structuredClone(DEFAULT_COASTAL_REGIONS),
        bannerPackages: structuredClone(DEFAULTS.bannerPackages),
      }
    }
    const parsed = JSON.parse(raw) as Partial<PlatformSettings>
    if (parsed.canonicalBaseUrl && /(vercel\.app|portalitoraneo\.com\.br)/i.test(parsed.canonicalBaseUrl)) {
      parsed.canonicalBaseUrl = DEFAULTS.canonicalBaseUrl
    }
    const regions = Array.isArray(parsed.coastalRegions) && parsed.coastalRegions.length > 0
      ? parsed.coastalRegions
      : structuredClone(DEFAULT_COASTAL_REGIONS)
    const bannerPackages = Array.isArray(parsed.bannerPackages) && parsed.bannerPackages.length > 0
      ? parsed.bannerPackages
      : structuredClone(DEFAULTS.bannerPackages)
    return { ...DEFAULTS, ...parsed, coastalRegions: regions, bannerPackages }
  } catch {
    return {
      ...DEFAULTS,
      coastalRegions: structuredClone(DEFAULT_COASTAL_REGIONS),
      bannerPackages: structuredClone(DEFAULTS.bannerPackages),
    }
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

  // Google Search Console verification tag (preserva a meta tag estática do index.html se o campo estiver vazio)
  const verificationToken = settings.googleSiteVerification.trim()
  let verifyMeta = document.querySelector<HTMLMetaElement>('meta[name="google-site-verification"]')
  if (verificationToken) {
    if (!verifyMeta) {
      verifyMeta = document.createElement('meta')
      verifyMeta.name = 'google-site-verification'
      document.head.appendChild(verifyMeta)
    }
    verifyMeta.content = verificationToken
  }

  // Google Analytics 4 / Google Ads Remarketing (gtag.js)
  const gtagId = settings.googleTagId.trim()
  if (gtagId && !document.getElementById('portallitoraneo-gtag-script')) {
    const win = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }
    win.dataLayer = win.dataLayer ?? []
    win.gtag = function gtag(...args: unknown[]) {
      win.dataLayer?.push(args)
    }
    win.gtag('js', new Date())
    win.gtag('config', gtagId)

    const gtagScript = document.createElement('script')
    gtagScript.id = 'portallitoraneo-gtag-script'
    gtagScript.async = true
    gtagScript.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gtagId)}`
    document.head.appendChild(gtagScript)
  }

  // Meta Pixel (Facebook / Instagram Remarketing)
  const pixelId = settings.metaPixelId.trim()
  if (pixelId && !document.getElementById('portallitoraneo-fbq-script')) {
    const win = window as unknown as { fbq?: (...args: unknown[]) => void; _fbq?: unknown }
    if (!win.fbq) {
      const n = function fbq(...args: unknown[]) {
        if ((n as unknown as { callMethod?: (...a: unknown[]) => void }).callMethod) {
          ;(n as unknown as { callMethod: (...a: unknown[]) => void }).callMethod(...args)
        } else {
          ;(n as unknown as { queue: unknown[] }).queue.push(args)
        }
      } as ((...args: unknown[]) => void) & { queue: unknown[]; push: unknown; loaded: boolean; version: string }
      n.push = n
      n.loaded = true
      n.version = '2.0'
      n.queue = []
      win.fbq = n
      win._fbq = n
    }
    win.fbq('init', pixelId)
    win.fbq('track', 'PageView')

    const fbScript = document.createElement('script')
    fbScript.id = 'portallitoraneo-fbq-script'
    fbScript.async = true
    fbScript.src = 'https://connect.facebook.net/en_US/fbevents.js'
    document.head.appendChild(fbScript)
  }
}

export const settingsService = {
  get(): PlatformSettings {
    if (!cachedSettings) {
      cachedSettings = loadSettingsFromStorage()
    }
    return cachedSettings
  },

  async hydrateFromRemote(): Promise<PlatformSettings> {
    const current = settingsService.get()
    if (!isSupabaseActive()) return current
    const sb = tryGetSupabaseClient()
    if (!sb) return current

    try {
      const { data, error } = await sb.from('platform_settings').select('data').eq('id', 'default').maybeSingle()
      if (error || !data?.data || typeof data.data !== 'object') return current
      const parsed = data.data as Partial<PlatformSettings>
      const regions =
        Array.isArray(parsed.coastalRegions) && parsed.coastalRegions.length > 0
          ? parsed.coastalRegions
          : current.coastalRegions
      const bannerPackages =
        Array.isArray(parsed.bannerPackages) && parsed.bannerPackages.length > 0
          ? parsed.bannerPackages
          : current.bannerPackages
      cachedSettings = { ...DEFAULTS, ...current, ...parsed, coastalRegions: regions, bannerPackages }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedSettings))
      } catch {
        // Ignora erro de quota local
      }
      applyBrandingToDocument(cachedSettings)
      listeners.forEach((listener) => listener())
      return cachedSettings
    } catch {
      return current
    }
  },

  save(settings: PlatformSettings): PlatformSettings {
    cachedSettings = { ...DEFAULTS, ...settings }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedSettings))
    } catch {
      // Armazenamento indisponível — alterações válidas apenas em memória.
    }
    if (isSupabaseActive()) {
      const sb = tryGetSupabaseClient()
      if (sb) {
        void sb.from('platform_settings').upsert({ id: 'default', data: cachedSettings }, { onConflict: 'id' })
      }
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

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      cachedSettings = loadSettingsFromStorage()
      applyBrandingToDocument(cachedSettings)
      listeners.forEach((listener) => listener())
    }
  })
}
