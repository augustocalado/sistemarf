export type SocialNetwork = 'instagram' | 'facebook' | 'tiktok'

/**
 * Normaliza um link ou @usuário de rede social para uma URL HTTPS segura.
 * Retorna string vazia se vazio ou se contiver esquema inseguro (ex.: javascript:).
 */
export function normalizeSocialUrl(raw: string | undefined | null, network: SocialNetwork): string {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return ''

  // Rejeita esquemas perigosos
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return ''

  // Se já tem http:// ou https://, valida via URL
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed)
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return ''
      return u.toString()
    } catch {
      return ''
    }
  }

  // Se já contém domínio (ex.: instagram.com/perfil, www.tiktok.com/@perfil)
  if (/^(www\.)?(instagram\.com|instagr\.am|facebook\.com|fb\.com|fb\.me|tiktok\.com)\//i.test(trimmed)) {
    return `https://${trimmed.replace(/^\/+/, '')}`
  }

  // Trata @usuario ou apenas nome de usuário
  const handle = trimmed.replace(/^@+/, '').replace(/^\/+/, '').trim()
  if (!handle) return ''
  if (network === 'instagram') return `https://www.instagram.com/${handle}`
  if (network === 'facebook') return `https://www.facebook.com/${handle}`
  return `https://www.tiktok.com/@${handle}`
}
