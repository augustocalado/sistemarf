/**
 * Configuração de ambiente.
 * - Banco de dados / Auth: `mock` (localStorage) ou `supabase` (PostgreSQL + Supabase Auth)
 * - Armazenamento de arquivos: `local` (WebP inline) ou `cloudflare_r2` (Worker + Bucket R2)
 * No modo demonstração nenhuma variável externa é necessária.
 */
export type DataProvider = 'mock' | 'supabase'
export type StorageProvider = 'local' | 'cloudflare_r2'

const isProdBuild = Boolean(import.meta.env.PROD)
const rawDataProvider = ((import.meta.env.VITE_DATA_PROVIDER as string | undefined) ?? (isProdBuild ? 'supabase' : 'mock')).trim().toLowerCase()
const rawStorageProvider = ((import.meta.env.VITE_STORAGE_PROVIDER as string | undefined) ?? (isProdBuild ? 'cloudflare_r2' : 'local')).trim().toLowerCase()

// URL e chave pública (publishable) do projeto Supabase do Portal Litorâneo.
// A chave publishable é segura para o navegador; toda a segurança é garantida por Auth JWT + RLS no PostgreSQL.
// Podem ser sobrescritas a qualquer momento por VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na Vercel/.env.local.
const DEFAULT_SUPABASE_URL = 'https://fnvuogpmeibmajvdbgdw.supabase.co'
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_0zg0LMypWorqAYnZOevKSA_-VFpw5E9'
const DEFAULT_R2_UPLOAD_ENDPOINT = 'https://sistemafr-r2-media.portallitoraneo.workers.dev'
const DEFAULT_R2_PUBLIC_URL = 'https://sistemafr-r2-media.portallitoraneo.workers.dev/files'

const supabaseUrl = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) || DEFAULT_SUPABASE_URL).trim().replace(/\/+$/, '')
const supabaseAnonKey = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || DEFAULT_SUPABASE_PUBLISHABLE_KEY).trim()
const r2UploadEndpoint = ((import.meta.env.VITE_R2_UPLOAD_ENDPOINT as string | undefined) || DEFAULT_R2_UPLOAD_ENDPOINT).trim().replace(/\/+$/, '')
const r2PublicUrl = ((import.meta.env.VITE_R2_PUBLIC_URL as string | undefined) || DEFAULT_R2_PUBLIC_URL).trim().replace(/\/+$/, '')

// Em produção o sistema nunca cai automaticamente em modo demonstração (fail-closed)
const resolvedDataProvider: DataProvider = isProdBuild
  ? 'supabase'
  : rawDataProvider === 'supabase'
    ? 'supabase'
    : 'mock'
const resolvedStorageProvider: StorageProvider =
  rawStorageProvider === 'cloudflare_r2' || rawStorageProvider === 'r2' ? 'cloudflare_r2' : 'local'

export const env = {
  appName: 'Portal Litorâneo',
  slogan: 'Seu novo imóvel, pertinho de você!',
  dataProvider: resolvedDataProvider,
  storageProvider: resolvedStorageProvider,
  supabaseUrl,
  supabaseAnonKey,
  r2UploadEndpoint,
  r2PublicUrl,
  mercadoPagoPublicKey: ((import.meta.env.VITE_MERCADOPAGO_PUBLIC_KEY as string | undefined) ?? '').trim(),
  mercadoPagoCheckoutEndpoint: ((import.meta.env.VITE_MERCADOPAGO_CHECKOUT_ENDPOINT as string | undefined) ?? '').trim(),
  turnstileSiteKey: ((import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? '').trim(),
  isDemo: resolvedDataProvider === 'mock',
  storagePrefix: 'sistemafr',
} as const

export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey)
}

export function isSupabaseActive(): boolean {
  return env.dataProvider === 'supabase' && isSupabaseConfigured()
}

export function isR2Configured(): boolean {
  return Boolean(env.r2UploadEndpoint)
}

export function isR2Active(): boolean {
  return env.storageProvider === 'cloudflare_r2' && isR2Configured()
}

export function isMercadoPagoConfigured(): boolean {
  return Boolean(env.mercadoPagoPublicKey && env.mercadoPagoCheckoutEndpoint)
}

export function isTurnstileEnabled(): boolean {
  return Boolean(env.turnstileSiteKey)
}
