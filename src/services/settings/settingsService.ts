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
  headquarters: string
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
  welcomeMessageEnabled: boolean
  welcomeMessageTitle: string
  welcomeMessageBody: string
  resendFromEmail?: string
  resendReplyTo?: string
  defaultCycle: 'monthly' | 'yearly'
  timezone: string
}

export const DEFAULT_WELCOME_MESSAGE_TITLE = 'Bem-vindo(a) ao Portal Litorâneo!'
export const DEFAULT_WELCOME_MESSAGE_BODY =
  'Olá, {nome}! Seja muito bem-vindo(a) ao {plataforma}.\n\nSua conta já está ativa e pronta para uso. Agora você pode cadastrar e divulgar seus imóveis, explorar oportunidades no litoral brasileiro e acompanhar tudo pelo seu painel.\n\nQualquer dúvida, nossa equipe está à disposição. Bons negócios!'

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
  headquarters: 'Praia Grande · SP',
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
  allowPublicSignup: true,
  maintenanceMode: false,
  notifyNewSubscriptions: true,
  notifyOverdueInvoices: true,
  welcomeMessageEnabled: true,
  welcomeMessageTitle: DEFAULT_WELCOME_MESSAGE_TITLE,
  welcomeMessageBody: DEFAULT_WELCOME_MESSAGE_BODY,
  resendFromEmail: 'Portal Litorâneo <contato@portallitoraneo.com.br>',
  resendReplyTo: 'contato@portallitoraneo.com.br',
  defaultCycle: 'monthly',
  timezone: 'America/Sao_Paulo',
}

export function buildWelcomeMessageContent(
  userName: string,
  settings: Pick<PlatformSettings, 'platformName' | 'welcomeMessageTitle' | 'welcomeMessageBody'>,
): { title: string; body: string; senderName: string } {
  const first = userName.trim().split(/\s+/)[0] || userName.trim() || 'corretor(a)'
  const fullName = userName.trim() || first
  const platform = settings.platformName?.trim() || 'Portal Litorâneo'
  const rawTitle = settings.welcomeMessageTitle?.trim() || DEFAULT_WELCOME_MESSAGE_TITLE
  const rawBody = settings.welcomeMessageBody?.trim() || DEFAULT_WELCOME_MESSAGE_BODY
  const replaceTokens = (text: string) =>
    text
      .replace(/\{nome_completo\}/gi, fullName)
      .replace(/\{nome\}/gi, first)
      .replace(/\{plataforma\}/gi, platform)
  return {
    title: replaceTokens(rawTitle),
    body: replaceTokens(rawBody),
    senderName: `Equipe ${platform}`,
  }
}

let cachedSettings: PlatformSettings | null = null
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

export function applyBrandingToDocument(settings: PlatformSettings): void {
  if (typeof document === 'undefined') return

  const iconHref = settings.pwaIconUrl || DEFAULT_PWA_ICON_URL
  const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (iconEl) iconEl.href = iconHref

  const appleEl = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
  if (appleEl) {
    appleEl.href = iconHref === DEFAULT_PWA_ICON_URL ? '/apple-touch-icon.png' : iconHref
  }

  const themeEl = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (themeEl) themeEl.content = settings.pwaThemeColor || '#0b1f3c'

  // Mantém o /manifest.webmanifest estático (start_url: "/") intacto, pois o Chrome/Edge
  // exige URL HTTP/HTTPS real (nunca blob:) para liberar o prompt nativo de instalação do PWA.
  const manifestEl = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
  if (manifestEl && manifestEl.getAttribute('href') !== '/manifest.webmanifest') {
    manifestEl.href = '/manifest.webmanifest'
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

  async save(settings: PlatformSettings): Promise<PlatformSettings> {
    const next: PlatformSettings = { ...DEFAULTS, ...settings }
    if (isSupabaseActive()) {
      const sb = tryGetSupabaseClient()
      if (!sb) {
        throw new Error('Cliente Supabase indisponível. Recarregue a página e tente novamente.')
      }
      const { error } = await sb.from('platform_settings').upsert({ id: 'default', data: next }, { onConflict: 'id' })
      if (error) {
        throw new Error(error.message || 'Não foi possível salvar as configurações no banco de dados.')
      }
    }
    cachedSettings = next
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

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      cachedSettings = loadSettingsFromStorage()
      applyBrandingToDocument(cachedSettings)
      listeners.forEach((listener) => listener())
    }
  })
}
