/**
 * Placeholder local (SVG inline) usado quando uma imagem externa não carrega.
 * Mantém a interface apresentável mesmo sem conexão com a internet.
 */
export const FALLBACK_PROPERTY_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#142b4f"/>
        <stop offset="1" stop-color="#0b1f3c"/>
      </linearGradient>
    </defs>
    <rect width="800" height="520" fill="url(#g)"/>
    <g fill="none" stroke="#5e86bb" stroke-width="6" stroke-linejoin="round" opacity=".7">
      <path d="M250 330V200l150-80 150 80v130"/>
      <path d="M210 330h380"/>
      <rect x="330" y="250" width="50" height="80"/>
      <rect x="410" y="240" width="60" height="45"/>
    </g>
    <circle cx="630" cy="110" r="34" fill="#f97316" opacity=".85"/>
    <text x="400" y="420" text-anchor="middle" fill="#94b0d6" font-family="Arial, sans-serif" font-size="24" font-weight="600" letter-spacing="4">PORTAL LITORÂNEO</text>
  </svg>`,
)}`

export const FALLBACK_AVATAR_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#142b4f"/><circle cx="100" cy="78" r="34" fill="#5e86bb"/><path d="M36 180c8-38 34-56 64-56s56 18 64 56" fill="#5e86bb"/></svg>`,
)}`

export interface CompressedImageResult {
  dataUrl: string
  blob: Blob
  mimeType: 'image/webp' | 'image/jpeg'
  extension: 'webp' | 'jpg'
  originalBytes: number
  compressedBytes: number
  width: number
  height: number
}

const DEFAULT_MAX_DIMENSION = 1280
const TARGET_MAX_BYTES = 95 * 1024

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64 = ''] = dataUrl.split(',')
  const mimeMatch = /data:([^;]+);base64/.exec(header ?? '')
  const mime = mimeMatch?.[1] ?? 'image/jpeg'
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',')
  if (commaIdx < 0) return dataUrl.length
  const base64 = dataUrl.slice(commaIdx + 1)
  return Math.round((base64.length * 3) / 4)
}

function encodeCanvas(canvas: HTMLCanvasElement, quality: number): string {
  const webp = canvas.toDataURL('image/webp', quality)
  if (webp.startsWith('data:image/webp')) return webp
  return canvas.toDataURL('image/jpeg', quality)
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'))
    img.src = src
  })
}

/**
 * Redimensiona e comprime uma imagem no navegador (WebP com fallback JPEG)
 * para reduzir drasticamente o tamanho antes de gravar no servidor/banco.
 */
export async function compressImageFile(
  file: File,
  options: { maxDimension?: number; maxBytes?: number } = {},
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`O arquivo "${file.name}" não é uma imagem válida.`)
  }

  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION
  const maxBytes = options.maxBytes ?? TARGET_MAX_BYTES
  const objectUrl = URL.createObjectURL(file)

  try {
    const img = await loadHtmlImage(objectUrl)
    const naturalW = img.naturalWidth || img.width
    const naturalH = img.naturalHeight || img.height
    if (!naturalW || !naturalH) {
      throw new Error(`Dimensões inválidas para a imagem "${file.name}".`)
    }

    const renderAtScale = (limitDim: number, quality: number): { dataUrl: string; width: number; height: number } => {
      const ratio = Math.min(1, limitDim / Math.max(naturalW, naturalH))
      const width = Math.max(1, Math.round(naturalW * ratio))
      const height = Math.max(1, Math.round(naturalH * ratio))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Contexto gráfico indisponível para comprimir a imagem.')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)
      return { dataUrl: encodeCanvas(canvas, quality), width, height }
    }

    const steps: Array<{ dim: number; quality: number }> = [
      { dim: maxDimension, quality: 0.72 },
      { dim: Math.min(maxDimension, 1120), quality: 0.62 },
      { dim: Math.min(maxDimension, 980), quality: 0.54 },
      { dim: Math.min(maxDimension, 860), quality: 0.46 },
      { dim: Math.min(maxDimension, 760), quality: 0.40 },
    ]

    let attempt = renderAtScale(steps[0].dim, steps[0].quality)
    let bytes = estimateDataUrlBytes(attempt.dataUrl)

    for (let i = 1; i < steps.length && bytes > maxBytes; i += 1) {
      attempt = renderAtScale(steps[i].dim, steps[i].quality)
      bytes = estimateDataUrlBytes(attempt.dataUrl)
    }

    const blob = dataUrlToBlob(attempt.dataUrl)
    const isWebp = attempt.dataUrl.startsWith('data:image/webp')

    return {
      dataUrl: attempt.dataUrl,
      blob,
      mimeType: isWebp ? 'image/webp' : 'image/jpeg',
      extension: isWebp ? 'webp' : 'jpg',
      originalBytes: file.size,
      compressedBytes: blob.size || bytes,
      width: attempt.width,
      height: attempt.height,
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${Math.round(kb)} KB`
  const mb = kb / 1024
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1).replace('.', ',')} MB`
  const gb = mb / 1024
  return `${gb.toFixed(gb >= 10 ? 1 : 2).replace('.', ',')} GB`
}
