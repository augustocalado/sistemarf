export interface Env {
  MEDIA_BUCKET: R2Bucket
  BUCKET_NAME?: string
  ALLOWED_ORIGINS?: string
  PUBLIC_BASE_URL?: string
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
}

const ALLOWED_FOLDERS = new Set([
  'properties',
  'avatars',
  'companies',
  'banners',
  'branding',
  'developments',
  'pdfs',
])

const MASTER_ONLY_FOLDERS = new Set(['branding'])

const ALLOWED_IMAGE_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png'])
const ALLOWED_PDF_TYPES = new Set(['application/pdf'])

const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB
const MAX_PDF_BYTES = 20 * 1024 * 1024 // 20 MB

interface AuthUser {
  id: string
  email?: string
  token: string
}

function getAllowedOrigins(env: Env): string[] {
  const raw = (env.ALLOWED_ORIGINS ?? '').trim()
  if (!raw || raw === '*') return ['*']
  return raw
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

function isOriginAllowed(request: Request, env: Env): boolean {
  const origin = (request.headers.get('Origin') ?? '').trim().replace(/\/+$/, '')
  if (!origin) return true // Requests server-to-server ou navegação direta (GET /health, GET /files/*)
  const allowed = getAllowedOrigins(env)
  if (allowed.includes('*')) return true
  return allowed.includes(origin)
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = (request.headers.get('Origin') ?? '').trim().replace(/\/+$/, '')
  const allowed = getAllowedOrigins(env)
  let allowOrigin = ''
  if (allowed.includes('*')) {
    allowOrigin = origin || '*'
  } else if (origin && allowed.includes(origin)) {
    allowOrigin = origin
  } else if (allowed[0]) {
    allowOrigin = allowed[0]
  }

  return {
    ...(allowOrigin ? { 'Access-Control-Allow-Origin': allowOrigin } : {}),
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

function jsonResponse(body: unknown, status: number, request: Request, env: Env): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      ...corsHeaders(request, env),
    },
  })
}

function logEvent(event: string, data: Record<string, unknown>): void {
  console.log(JSON.stringify({ event, ts: new Date().toISOString(), ...data }))
}

/**
 * Valida a assinatura real (magic bytes) do arquivo para impedir upload disfarçado
 * (ex.: HTML/JS/SVG renomeado para .jpg ou .pdf).
 */
function detectMimeFromMagicBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png'
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  // PDF: %PDF-
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf'
  }

  return null
}

async function verifySupabaseJwt(request: Request, env: Env): Promise<AuthUser | null> {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) return null
  const token = authHeader.slice(7).trim()
  if (!token) return null

  const supabaseUrl = (env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '')
  const supabaseAnonKey = (env.SUPABASE_ANON_KEY ?? '').trim()
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('SUPABASE_URL e SUPABASE_ANON_KEY precisam estar configurados no Worker.')
  }

  const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) return null
  const user = (await res.json()) as { id?: string; email?: string }
  if (!user?.id) return null

  return {
    id: user.id,
    email: user.email,
    token,
  }
}

async function isMasterUser(user: AuthUser, env: Env): Promise<boolean> {
  const supabaseUrl = (env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '')
  const supabaseAnonKey = (env.SUPABASE_ANON_KEY ?? '').trim()
  if (!supabaseUrl || !supabaseAnonKey) return false

  const res = await fetch(
    `${supabaseUrl}/rest/v1/users?or=(id.eq.${encodeURIComponent(user.id)},auth_user_id.eq.${encodeURIComponent(user.id)})&select=role,status&limit=1`,
    {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${user.token}`,
      },
    },
  )
  if (!res.ok) return false
  const rows = (await res.json()) as Array<{ role?: string; status?: string }>
  return rows[0]?.role === 'master' && rows[0]?.status !== 'suspended'
}

function sanitizeSegment(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 80)
}

function extensionForMime(mime: string): string {
  switch (mime) {
    case 'image/webp':
      return 'webp'
    case 'image/png':
      return 'png'
    case 'image/jpeg':
      return 'jpg'
    case 'application/pdf':
      return 'pdf'
    default:
      return 'bin'
  }
}

function buildPublicUrl(key: string, request: Request, env: Env): string {
  const publicBase = (env.PUBLIC_BASE_URL ?? '').trim().replace(/\/+$/, '')
  if (publicBase) {
    return `${publicBase}/${key}`
  }
  const origin = new URL(request.url).origin
  return `${origin}/files/${key}`
}

async function handleUpload(request: Request, env: Env): Promise<Response> {
  if (!isOriginAllowed(request, env)) {
    logEvent('upload.blocked_origin', { origin: request.headers.get('Origin') })
    return jsonResponse({ error: 'Origem não autorizada.' }, 403, request, env)
  }

  let user: AuthUser | null
  try {
    user = await verifySupabaseJwt(request, env)
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro na configuração de autenticação.' }, 500, request, env)
  }

  if (!user) {
    logEvent('upload.unauthorized', {})
    return jsonResponse({ error: 'Sessão inválida ou expirada. Faça login novamente.' }, 401, request, env)
  }

  const formData = await request.formData()
  const file = formData.get('file')
  const rawFolder = String(formData.get('folder') ?? 'properties').trim().toLowerCase()
  const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : 'properties'

  if (MASTER_ONLY_FOLDERS.has(folder)) {
    const master = await isMasterUser(user, env)
    if (!master) {
      logEvent('upload.forbidden_folder', { userId: user.id, folder })
      return jsonResponse({ error: 'Apenas administradores podem enviar arquivos de identidade visual.' }, 403, request, env)
    }
  }

  if (!(file instanceof File)) {
    return jsonResponse({ error: 'Campo "file" é obrigatório.' }, 400, request, env)
  }

  if (file.size === 0) {
    return jsonResponse({ error: 'O arquivo enviado está vazio.' }, 400, request, env)
  }

  if (file.size > MAX_PDF_BYTES) {
    return jsonResponse({ error: 'Arquivo excede o limite máximo permitido.' }, 413, request, env)
  }

  const buffer = await file.arrayBuffer()
  const detectedMime = detectMimeFromMagicBytes(new Uint8Array(buffer, 0, Math.min(16, buffer.byteLength)))

  if (!detectedMime || (!ALLOWED_IMAGE_TYPES.has(detectedMime) && !ALLOWED_PDF_TYPES.has(detectedMime))) {
    logEvent('upload.invalid_magic_bytes', { userId: user.id, declaredType: file.type })
    return jsonResponse(
      { error: 'Conteúdo de arquivo inválido ou não permitido. Envie apenas WebP, JPEG, PNG ou PDF autêntico.' },
      415,
      request,
      env,
    )
  }

  const isPdf = detectedMime === 'application/pdf'
  if (folder === 'pdfs' && !isPdf) {
    return jsonResponse({ error: 'A pasta de PDFs aceita apenas arquivos PDF válidos.' }, 415, request, env)
  }
  if (folder !== 'pdfs' && isPdf) {
    return jsonResponse({ error: 'Esta pasta aceita apenas imagens (WebP, JPEG ou PNG).' }, 415, request, env)
  }

  const maxSize = isPdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES
  if (buffer.byteLength > maxSize) {
    return jsonResponse(
      { error: `Arquivo muito grande (${Math.round(buffer.byteLength / 1024)} KB). Limite: ${Math.round(maxSize / (1024 * 1024))} MB.` },
      413,
      request,
      env,
    )
  }

  const now = new Date()
  const year = String(now.getUTCFullYear())
  const month = String(now.getUTCMonth() + 1).padStart(2, '0')
  const baseName = sanitizeSegment((file.name || 'arquivo').replace(/\.[^.]+$/, '')) || 'arquivo'
  const ext = extensionForMime(detectedMime)
  const key = `${folder}/${year}/${month}/${sanitizeSegment(user.id)}/${crypto.randomUUID()}-${baseName}.${ext}`

  await env.MEDIA_BUCKET.put(key, buffer, {
    httpMetadata: {
      contentType: detectedMime,
      cacheControl: 'public, max-age=31536000, immutable',
    },
    customMetadata: {
      uploadedBy: user.id,
      folder,
    },
  })

  logEvent('upload.success', { userId: user.id, folder, bytes: buffer.byteLength, mime: detectedMime })

  return jsonResponse(
    {
      key,
      url: buildPublicUrl(key, request, env),
      size: buffer.byteLength,
      contentType: detectedMime,
    },
    201,
    request,
    env,
  )
}

async function handleDelete(request: Request, env: Env): Promise<Response> {
  if (!isOriginAllowed(request, env)) {
    return jsonResponse({ error: 'Origem não autorizada.' }, 403, request, env)
  }

  const user = await verifySupabaseJwt(request, env)
  if (!user) {
    return jsonResponse({ error: 'Não autorizado.' }, 401, request, env)
  }

  const body = (await request.json().catch(() => null)) as { key?: string } | null
  const key = body?.key?.trim().replace(/^\/+/, '')
  if (!key || key.includes('..')) {
    return jsonResponse({ error: 'Chave de objeto inválida.' }, 400, request, env)
  }

  const head = await env.MEDIA_BUCKET.head(key)
  if (!head) {
    return jsonResponse({ ok: true, deleted: false }, 200, request, env)
  }

  const ownerId = head.customMetadata?.uploadedBy
  if (!ownerId || ownerId !== user.id) {
    const master = await isMasterUser(user, env)
    if (!master) {
      logEvent('delete.forbidden', { userId: user.id, key })
      return jsonResponse({ error: 'Sem permissão para remover este arquivo.' }, 403, request, env)
    }
  }

  await env.MEDIA_BUCKET.delete(key)
  logEvent('delete.success', { userId: user.id, key })
  return jsonResponse({ ok: true, deleted: true, key }, 200, request, env)
}

async function handleGetFile(key: string, request: Request, env: Env): Promise<Response> {
  if (!key || key.includes('..')) {
    return new Response('Not found', { status: 404, headers: corsHeaders(request, env) })
  }
  const object = await env.MEDIA_BUCKET.get(key)
  if (!object) {
    return new Response('Not found', { status: 404, headers: corsHeaders(request, env) })
  }

  const headers = new Headers(corsHeaders(request, env))
  object.writeHttpMetadata(headers)
  headers.set('etag', object.httpEtag)
  headers.set('X-Content-Type-Options', 'nosniff')
  const ct = (headers.get('Content-Type') ?? '').toLowerCase()
  if (!ct.startsWith('application/pdf')) {
    headers.set('Content-Security-Policy', "default-src 'none'; sandbox")
  }
  if (!headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'public, max-age=31536000, immutable')
  }

  return new Response(object.body, { headers })
}

async function handleStats(request: Request, env: Env): Promise<Response> {
  if (!isOriginAllowed(request, env)) {
    return jsonResponse({ error: 'Origem não autorizada.' }, 403, request, env)
  }

  const user = await verifySupabaseJwt(request, env)
  if (!user) {
    return jsonResponse({ error: 'Sessão inválida ou expirada.' }, 401, request, env)
  }

  const master = await isMasterUser(user, env)
  if (!master) {
    logEvent('stats.forbidden', { userId: user.id })
    return jsonResponse({ error: 'Apenas o administrador master pode consultar o uso de disco.' }, 403, request, env)
  }

  const byFolder: Record<string, { bytes: number; count: number }> = {
    properties: { bytes: 0, count: 0 },
    banners: { bytes: 0, count: 0 },
    avatars: { bytes: 0, count: 0 },
    companies: { bytes: 0, count: 0 },
    branding: { bytes: 0, count: 0 },
    developments: { bytes: 0, count: 0 },
    pdfs: { bytes: 0, count: 0 },
    other: { bytes: 0, count: 0 },
  }

  let totalBytes = 0
  let totalObjects = 0
  let cursor: string | undefined
  let truncated = false
  let pages = 0
  const MAX_PAGES = 25

  do {
    const listed = await env.MEDIA_BUCKET.list({ cursor, limit: 1000 })
    for (const obj of listed.objects) {
      const size = obj.size ?? 0
      totalBytes += size
      totalObjects += 1
      const folder = obj.key.split('/')[0] ?? 'other'
      const bucket = byFolder[folder] ?? byFolder.other
      bucket.bytes += size
      bucket.count += 1
    }
    truncated = listed.truncated
    cursor = listed.truncated ? listed.cursor : undefined
    pages += 1
  } while (truncated && cursor && pages < MAX_PAGES)

  const FREE_TIER_BYTES = 10 * 1024 * 1024 * 1024 // 10 GB grátis do Cloudflare R2

  return jsonResponse(
    {
      provider: 'cloudflare_r2',
      bucketName: (env.BUCKET_NAME ?? 'sistemafr-media').trim() || 'sistemafr-media',
      totalBytes,
      totalObjects,
      freeTierBytes: FREE_TIER_BYTES,
      truncated,
      byFolder,
      updatedAt: new Date().toISOString(),
    },
    200,
    request,
    env,
  )
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) })
    }

    const url = new URL(request.url)

    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse({ ok: true, service: 'sistemafr-r2-media' }, 200, request, env)
    }

    if (request.method === 'GET' && url.pathname === '/stats') {
      return handleStats(request, env)
    }

    if (request.method === 'POST' && url.pathname === '/upload') {
      return handleUpload(request, env)
    }

    if (request.method === 'DELETE' && url.pathname === '/object') {
      return handleDelete(request, env)
    }

    if (request.method === 'GET' && url.pathname.startsWith('/files/')) {
      const key = decodeURIComponent(url.pathname.slice('/files/'.length))
      return handleGetFile(key, request, env)
    }

    return jsonResponse({ error: 'Rota não encontrada.' }, 404, request, env)
  },
}
