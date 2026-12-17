import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env, isSupabaseConfigured } from '@/config/env'

let client: SupabaseClient | null = null

/**
 * Retorna a instância singleton do client Supabase quando configurado.
 * Em modo demonstração (`VITE_DATA_PROVIDER=mock`) nenhuma conexão é aberta.
 */
export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error(
      '[Supabase] Variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY não configuradas. Preencha o arquivo .env.local.',
    )
  }

  if (!client) {
    client = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: `${env.storagePrefix}:supabase-auth`,
      },
    })
  }

  return client
}

/**
 * Retorna o client Supabase ou `null` se o projeto não estiver configurado.
 */
export function tryGetSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null
  return getSupabaseClient()
}

/**
 * Obtém o JWT da sessão atual no Supabase Auth (usado para autenticar uploads no Worker do Cloudflare R2).
 */
export async function getSupabaseAccessToken(): Promise<string | null> {
  const sb = tryGetSupabaseClient()
  if (!sb) return null
  const { data } = await sb.auth.getSession()
  return data.session?.access_token ?? null
}
