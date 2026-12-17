/**
 * Configurações gerais da plataforma (modo demonstração).
 * Persistidas em localStorage e isoladas neste serviço para que, na etapa 2,
 * passem a ser lidas/gravadas em uma tabela `platform_settings` no Supabase.
 */
export interface PlatformSettings {
  platformName: string
  slogan: string
  supportEmail: string
  supportPhone: string
  defaultTrialDays: number
  allowPublicSignup: boolean
  maintenanceMode: boolean
  notifyNewSubscriptions: boolean
  notifyOverdueInvoices: boolean
  defaultCycle: 'monthly' | 'yearly'
  timezone: string
}

const STORAGE_KEY = 'sistemafr:settings:v1'

const DEFAULTS: PlatformSettings = {
  platformName: 'Sistema FR',
  slogan: 'Imóveis na palma da sua mão.',
  supportEmail: 'suporte@sistemafr.com.br',
  supportPhone: '(11) 4002-8922',
  defaultTrialDays: 14,
  allowPublicSignup: true,
  maintenanceMode: false,
  notifyNewSubscriptions: true,
  notifyOverdueInvoices: true,
  defaultCycle: 'monthly',
  timezone: 'America/Sao_Paulo',
}

export const settingsService = {
  get(): PlatformSettings {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<PlatformSettings>) } : { ...DEFAULTS }
    } catch {
      return { ...DEFAULTS }
    }
  },

  save(settings: PlatformSettings): PlatformSettings {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // Armazenamento indisponível — alterações válidas apenas em memória.
    }
    return settings
  },

  defaults: DEFAULTS,
}
