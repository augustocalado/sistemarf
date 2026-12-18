import { env, isR2Active } from '@/config/env'
import { getSupabaseAccessToken } from '@/lib/supabase'
import { repositories } from '@/repositories'
import { settingsService } from '@/services/settings/settingsService'
import { compressImageFile } from '@/utils/images'

export type StorageFolder = 'properties' | 'avatars' | 'companies' | 'banners' | 'branding' | 'developments' | 'pdfs'

export interface FolderUsageStat {
  bytes: number
  count: number
}

export interface StorageUsageStats {
  provider: 'local' | 'cloudflare_r2'
  bucketName: string
  totalBytes: number
  totalObjects: number
  freeTierBytes: number
  truncated?: boolean
  byFolder: Record<'properties' | 'banners' | 'avatars' | 'companies' | 'branding' | 'developments' | 'pdfs' | 'other', FolderUsageStat>
  updatedAt: string
}

export interface UploadedImageResult {
  /** URL pública (Cloudflare R2) ou dataUrl WebP comprimido (modo local) */
  url: string
  /** Chave do objeto no bucket R2 (null no modo local) */
  key: string | null
  originalBytes: number
  compressedBytes: number
  width: number
  height: number
  provider: 'local' | 'cloudflare_r2'
}

export interface UploadedFileResult {
  url: string
  key: string | null
  bytes: number
  contentType: string
  provider: 'local' | 'cloudflare_r2'
}

interface WorkerUploadResponse {
  key: string
  url: string
  size?: number
  contentType?: string
  error?: string
}

const MAX_PDF_BYTES = 20 * 1024 * 1024 // 20 MB

function sanitizeFilename(name: string, fallbackExt: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  const clean = base.replace(/\.[^.]+$/, '') || 'arquivo'
  return `${clean.slice(0, 60)}.${fallbackExt}`
}

async function buildAuthHeaders(): Promise<HeadersInit> {
  const headers: Record<string, string> = {}
  const token = await getSupabaseAccessToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  return headers
}

/**
 * Converte uma chave relativa do R2 em URL pública completa (quando aplicável).
 */
export function resolveMediaUrl(urlOrKey: string): string {
  if (!urlOrKey) return ''
  if (
    urlOrKey.startsWith('http://') ||
    urlOrKey.startsWith('https://') ||
    urlOrKey.startsWith('data:') ||
    urlOrKey.startsWith('blob:') ||
    urlOrKey.startsWith('/')
  ) {
    return urlOrKey
  }
  if (env.r2PublicUrl) {
    return `${env.r2PublicUrl}/${urlOrKey.replace(/^\/+/, '')}`
  }
  if (env.r2UploadEndpoint) {
    return `${env.r2UploadEndpoint}/files/${urlOrKey.replace(/^\/+/, '')}`
  }
  return urlOrKey
}

/**
 * Extrai a chave de objeto no R2 a partir de uma URL gerada pelo Worker/domínio público.
 */
export function extractR2KeyFromUrl(url: string): string | null {
  if (!url || url.startsWith('data:') || url.startsWith('/')) return null
  if (env.r2PublicUrl && url.startsWith(`${env.r2PublicUrl}/`)) {
    return decodeURIComponent(url.slice(env.r2PublicUrl.length + 1))
  }
  if (env.r2UploadEndpoint && url.startsWith(`${env.r2UploadEndpoint}/files/`)) {
    return decodeURIComponent(url.slice(`${env.r2UploadEndpoint}/files/`.length))
  }
  return null
}

/**
 * Serviço centralizado de mídia.
 * - Com `VITE_STORAGE_PROVIDER=cloudflare_r2` e `VITE_R2_UPLOAD_ENDPOINT`: envia o arquivo otimizado ao Worker Cloudflare R2.
 * - Sem R2 configurado (modo demo/local): mantém a compressão WebP inline sem quebrar o funcionamento offline.
 */
function estimateMediaBytes(url: string | undefined | null): number {
  if (!url) return 0
  if (url.startsWith('data:')) {
    const commaIdx = url.indexOf(',')
    if (commaIdx < 0) return url.length
    const base64 = url.slice(commaIdx + 1)
    return Math.round((base64.length * 3) / 4)
  }
  return 0
}

function emptyByFolder(): StorageUsageStats['byFolder'] {
  return {
    properties: { bytes: 0, count: 0 },
    banners: { bytes: 0, count: 0 },
    avatars: { bytes: 0, count: 0 },
    companies: { bytes: 0, count: 0 },
    branding: { bytes: 0, count: 0 },
    developments: { bytes: 0, count: 0 },
    pdfs: { bytes: 0, count: 0 },
    other: { bytes: 0, count: 0 },
  }
}

  /**
   * Consulta o uso de disco atual:
   * - Com Cloudflare R2 ativo: consulta `GET /stats` autenticado no Worker (apenas Master).
   * - Sem R2 (modo local): calcula o espaço ocupado pelas mídias armazenadas localmente/no banco.
   */
async function computeLocalMediaStats(): Promise<StorageUsageStats> {
  const byFolder = emptyByFolder()
  const [properties, banners, companies, usersPage, developments, pdfsPage] = await Promise.all([
    repositories.properties.listAll().catch(() => []),
    repositories.banners.listAll().catch(() => []),
    repositories.companies.listAll().catch(() => []),
    repositories.users.list({ pageSize: 5000 }).catch(() => ({ data: [] })),
    repositories.developments.listAll().catch(() => []),
    repositories.pdfTables.list({ pageSize: 500 }).catch(() => ({ data: [] })),
  ])

  const track = (folder: keyof StorageUsageStats['byFolder'], url: string | undefined | null) => {
    if (!url) return
    const bytes = estimateMediaBytes(url)
    if (bytes > 0 || url.startsWith('http://') || url.startsWith('https://')) {
      byFolder[folder].count += 1
      byFolder[folder].bytes += bytes
    }
  }

  for (const p of properties) {
    for (const img of p.images) track('properties', img)
    if (p.pdfUrl) track('pdfs', p.pdfUrl)
  }
  for (const b of banners) track('banners', b.imageUrl)
  for (const u of usersPage.data) track('avatars', u.avatarUrl)
  for (const c of companies) track('companies', c.logoUrl)
  for (const d of developments) {
    for (const img of d.images) track('developments', img)
    for (const fp of d.floorPlans) track('developments', fp)
  }
  for (const pdf of pdfsPage.data) track('pdfs', pdf.pdfUrl)

  const settings = settingsService.get()
  if (settings.logoUrl.startsWith('data:')) track('branding', settings.logoUrl)
  if (settings.pwaIconUrl.startsWith('data:')) track('branding', settings.pwaIconUrl)

  const totalBytes = Object.values(byFolder).reduce((acc, item) => acc + item.bytes, 0)
  const totalObjects = Object.values(byFolder).reduce((acc, item) => acc + item.count, 0)

  return {
    provider: 'local',
    bucketName: 'Armazenamento local (Cloudflare R2 pendente)',
    totalBytes,
    totalObjects,
    freeTierBytes: 5 * 1024 * 1024, // Cota típica de 5 MB do navegador
    byFolder,
    updatedAt: new Date().toISOString(),
  }
}

export const storageService = {
  isCloudflareEnabled(): boolean {
    return isR2Active()
  },

  async getUsageStats(): Promise<StorageUsageStats> {
    if (!isR2Active()) {
      return computeLocalMediaStats()
    }

    const response = await fetch(`${env.r2UploadEndpoint}/stats`, {
      method: 'GET',
      headers: await buildAuthHeaders(),
    })

    const payload = (await response.json().catch(() => ({}))) as Partial<StorageUsageStats> & { error?: string }
    if (!response.ok || typeof payload.totalBytes !== 'number') {
      throw new Error(payload.error || `Não foi possível consultar o uso de disco no Cloudflare R2 (HTTP ${response.status}).`)
    }

    return {
      provider: 'cloudflare_r2',
      bucketName: payload.bucketName || 'sistemafr-media',
      totalBytes: payload.totalBytes,
      totalObjects: payload.totalObjects ?? 0,
      freeTierBytes: payload.freeTierBytes ?? 10 * 1024 * 1024 * 1024,
      truncated: payload.truncated,
      byFolder: { ...emptyByFolder(), ...(payload.byFolder ?? {}) },
      updatedAt: payload.updatedAt || new Date().toISOString(),
    }
  },

  async uploadImage(
    file: File,
    options: {
      folder: Exclude<StorageFolder, 'pdfs'>
      maxDimension?: number
      maxBytes?: number
      ownerId?: string
    },
  ): Promise<UploadedImageResult> {
    // Compressão WebP otimizada para escala (muitos clientes no Cloudflare R2 + carregamento rápido / SEO):
    // ~70–95 KB por foto de imóvel em 1280px = mais de 110.000 fotos nos 10 GB gratuitos do R2.
    const r2Enabled = isR2Active()
    const compressed = await compressImageFile(file, {
      maxDimension: options.maxDimension ?? (r2Enabled ? 1280 : 1000),
      maxBytes: options.maxBytes ?? (r2Enabled ? 95 * 1024 : 85 * 1024),
    })

    if (!r2Enabled) {
      return {
        url: compressed.dataUrl,
        key: null,
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        width: compressed.width,
        height: compressed.height,
        provider: 'local',
      }
    }

    const fileName = sanitizeFilename(file.name, compressed.extension)
    const uploadFile = new File([compressed.blob], fileName, { type: compressed.mimeType })
    const formData = new FormData()
    formData.append('file', uploadFile)
    formData.append('folder', options.folder)
    if (options.ownerId) formData.append('ownerId', options.ownerId)

    const response = await fetch(`${env.r2UploadEndpoint}/upload`, {
      method: 'POST',
      headers: await buildAuthHeaders(),
      body: formData,
    })

    const payload = (await response.json().catch(() => ({}))) as Partial<WorkerUploadResponse>
    if (!response.ok || !payload.url) {
      throw new Error(payload.error || `Falha ao enviar arquivo para o Cloudflare R2 (HTTP ${response.status}).`)
    }

    return {
      url: payload.url,
      key: payload.key ?? null,
      originalBytes: compressed.originalBytes,
      compressedBytes: payload.size ?? compressed.compressedBytes,
      width: compressed.width,
      height: compressed.height,
      provider: 'cloudflare_r2',
    }
  },

  async uploadPdf(
    file: File,
    options: { folder?: 'pdfs'; ownerId?: string } = {},
  ): Promise<UploadedFileResult> {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      throw new Error('Selecione um arquivo no formato PDF (.pdf).')
    }
    if (file.size > MAX_PDF_BYTES) {
      throw new Error('O PDF excede o limite de 20 MB.')
    }
    if (!isR2Active()) {
      throw new Error(
        'O upload direto de PDF requer o Cloudflare R2 ativado (VITE_STORAGE_PROVIDER=cloudflare_r2). Você ainda pode informar um link externo.',
      )
    }

    const formData = new FormData()
    formData.append('file', new File([file], sanitizeFilename(file.name, 'pdf'), { type: 'application/pdf' }))
    formData.append('folder', options.folder ?? 'pdfs')
    if (options.ownerId) formData.append('ownerId', options.ownerId)

    const response = await fetch(`${env.r2UploadEndpoint}/upload`, {
      method: 'POST',
      headers: await buildAuthHeaders(),
      body: formData,
    })

    const payload = (await response.json().catch(() => ({}))) as Partial<WorkerUploadResponse>
    if (!response.ok || !payload.url) {
      throw new Error(payload.error || `Falha ao enviar PDF para o Cloudflare R2 (HTTP ${response.status}).`)
    }

    return {
      url: payload.url,
      key: payload.key ?? null,
      bytes: payload.size ?? file.size,
      contentType: payload.contentType ?? 'application/pdf',
      provider: 'cloudflare_r2',
    }
  },

  /**
   * Remove um objeto do Cloudflare R2 (melhor esforço — ignora URLs locais ou externas).
   */
  async deleteFile(urlOrKey: string): Promise<void> {
    if (!isR2Active() || !urlOrKey) return
    const key = urlOrKey.startsWith('http://') || urlOrKey.startsWith('https://') ? extractR2KeyFromUrl(urlOrKey) : urlOrKey
    if (!key) return

    try {
      await fetch(`${env.r2UploadEndpoint}/object`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(await buildAuthHeaders()),
        },
        body: JSON.stringify({ key }),
      })
    } catch {
      // Remoção remota em segundo plano não deve bloquear a ação principal do usuário.
    }
  },
}
