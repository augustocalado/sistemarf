/**
 * Configuração de ambiente.
 * No modo demonstração nenhuma variável do Supabase é necessária.
 */
export type DataProvider = 'mock' | 'supabase'

const rawProvider = (import.meta.env.VITE_DATA_PROVIDER as string | undefined) ?? 'mock'

export const env = {
  appName: 'Portal Litorâneo',
  slogan: 'Seu novo imóvel, pertinho de você!',
  dataProvider: (rawProvider === 'supabase' ? 'supabase' : 'mock') as DataProvider,
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '',
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '',
  mercadoPagoPublicKey: (import.meta.env.VITE_MERCADOPAGO_PUBLIC_KEY as string | undefined) ?? '',
  mercadoPagoCheckoutEndpoint: (import.meta.env.VITE_MERCADOPAGO_CHECKOUT_ENDPOINT as string | undefined) ?? '',
  isDemo: true,
  storagePrefix: 'sistemafr',
} as const

export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey)
}

export function isMercadoPagoConfigured(): boolean {
  return Boolean(env.mercadoPagoPublicKey && env.mercadoPagoCheckoutEndpoint)
}
