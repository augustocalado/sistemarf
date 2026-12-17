import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { ImportRow } from '@/types'
import { normalizeHeader, type DemoDataset } from './importService'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

const STANDARD_HEADERS = [
  'codigo',
  'titulo',
  'tipo',
  'finalidade',
  'preco',
  'cidade',
  'bairro',
  'estado',
  'endereco',
  'proprietario',
  'contato_proprietario',
  'metragem',
  'dormitorios',
  'suites',
  'vagas',
  'construtora',
  'empreendimento',
  'status',
  'foto',
]

const HEADER_KEYWORDS = new Set([
  'codigo',
  'cod',
  'ref',
  'titulo',
  'imovel',
  'nome',
  'tipo',
  'finalidade',
  'preco',
  'valor',
  'cidade',
  'bairro',
  'uf',
  'estado',
  'endereco',
  'proprietario',
  'dono',
  'contato',
  'telefone',
  'metragem',
  'area',
  'dormitorios',
  'quartos',
  'suites',
  'vagas',
  'construtora',
  'empreendimento',
  'status',
])

interface PdfImageLike {
  width?: number
  height?: number
  data?: Uint8ClampedArray | Uint8Array
  kind?: number
  bitmap?: ImageBitmap
}

interface TextToken {
  str: string
  x: number
  y: number
  width: number
}

interface PageExtracted {
  pageNumber: number
  lines: string[]
  rawText: string
  images: string[]
}

const MAX_PHOTO_WIDTH = 720
const MIN_PHOTO_DIMENSION = 90
const JPEG_QUALITY = 0.72

function scaleCanvasToJpeg(source: HTMLCanvasElement, maxWidth = MAX_PHOTO_WIDTH, quality = JPEG_QUALITY): string {
  const w = source.width
  const h = source.height
  if (w === 0 || h === 0) return ''
  const scale = w > maxWidth ? maxWidth / w : 1
  const targetW = Math.max(1, Math.round(w * scale))
  const targetH = Math.max(1, Math.round(h * scale))
  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, targetW, targetH)
  ctx.drawImage(source, 0, 0, targetW, targetH)
  return canvas.toDataURL('image/jpeg', quality)
}

function pdfImageToDataUrl(img: unknown): string | null {
  if (!img || typeof img !== 'object') return null
  const candidate = img as PdfImageLike
  if (candidate.bitmap instanceof ImageBitmap) {
    if (candidate.bitmap.width < MIN_PHOTO_DIMENSION || candidate.bitmap.height < MIN_PHOTO_DIMENSION) return null
    const canvas = document.createElement('canvas')
    canvas.width = candidate.bitmap.width
    canvas.height = candidate.bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(candidate.bitmap, 0, 0)
    return scaleCanvasToJpeg(canvas)
  }

  if (img instanceof HTMLImageElement || img instanceof HTMLCanvasElement) {
    const w = img instanceof HTMLImageElement ? img.naturalWidth : img.width
    const h = img instanceof HTMLImageElement ? img.naturalHeight : img.height
    if (w < MIN_PHOTO_DIMENSION || h < MIN_PHOTO_DIMENSION) return null
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0)
    return scaleCanvasToJpeg(canvas)
  }

  const width = candidate.width ?? 0
  const height = candidate.height ?? 0
  const raw = candidate.data
  if (!raw || width < MIN_PHOTO_DIMENSION || height < MIN_PHOTO_DIMENSION) return null

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const rgba = new Uint8ClampedArray(width * height * 4)
  const expectedRgba = width * height * 4
  const expectedRgb = width * height * 3
  const expectedGray = width * height

  if (raw.length === expectedRgba) {
    rgba.set(raw)
  } else if (raw.length === expectedRgb) {
    for (let i = 0, j = 0; i < expectedRgb; i += 3, j += 4) {
      rgba[j] = raw[i]
      rgba[j + 1] = raw[i + 1]
      rgba[j + 2] = raw[i + 2]
      rgba[j + 3] = 255
    }
  } else if (raw.length === expectedGray) {
    for (let i = 0, j = 0; i < expectedGray; i += 1, j += 4) {
      const v = raw[i]
      rgba[j] = v
      rgba[j + 1] = v
      rgba[j + 2] = v
      rgba[j + 3] = 255
    }
  } else {
    return null
  }

  ctx.putImageData(new ImageData(rgba, width, height), 0, 0)
  return scaleCanvasToJpeg(canvas)
}

async function extractPageContent(page: pdfjsLib.PDFPageProxy, pageNumber: number): Promise<PageExtracted> {
  // 1. Extrai textos preservando posição (x, y) para reconstruir linhas e colunas
  const textContent = await page.getTextContent()
  const tokens: TextToken[] = []
  for (const item of textContent.items) {
    if (!('str' in item) || !item.str.trim()) continue
    const transform = item.transform as number[]
    tokens.push({
      str: item.str,
      x: transform[4] ?? 0,
      y: transform[5] ?? 0,
      width: item.width ?? 0,
    })
  }

  tokens.sort((a, b) => b.y - a.y || a.x - b.x)

  const groupedLines: TextToken[][] = []
  for (const token of tokens) {
    const lastLine = groupedLines[groupedLines.length - 1]
    if (!lastLine || Math.abs(lastLine[0].y - token.y) > 4.5) {
      groupedLines.push([token])
    } else {
      lastLine.push(token)
    }
  }

  const lines = groupedLines
    .map((lineTokens) => {
      lineTokens.sort((a, b) => a.x - b.x)
      let out = ''
      let prevEnd = 0
      lineTokens.forEach((tok, idx) => {
        if (idx > 0) {
          const gap = tok.x - prevEnd
          out += gap > 14 ? '\t' : gap > 2 ? ' ' : ''
        }
        out += tok.str.trim()
        prevEnd = tok.x + tok.width
      })
      return out.trim()
    })
    .filter(Boolean)

  // 2. Renderiza a página em canvas oculto para decodificar os objetos de imagem e ter fallback visual
  const viewport = page.getViewport({ scale: 0.9 })
  const pageCanvas = document.createElement('canvas')
  pageCanvas.width = Math.max(1, Math.round(viewport.width))
  pageCanvas.height = Math.max(1, Math.round(viewport.height))
  const pageCtx = pageCanvas.getContext('2d')
  if (pageCtx) {
    await page.render({ canvasContext: pageCtx, viewport, canvas: pageCanvas }).promise
  }

  // 3. Extrai fotos embutidas na página
  const opList = await page.getOperatorList()
  const images: string[] = []
  const seenImages = new Set<string>()

  const pushUnique = (dataUrl: string | null) => {
    if (!dataUrl || seenImages.has(dataUrl)) return
    seenImages.add(dataUrl)
    images.push(dataUrl)
  }

  for (let i = 0; i < opList.fnArray.length; i += 1) {
    const fn = opList.fnArray[i]
    const args = opList.argsArray[i]
    if (fn === pdfjsLib.OPS.paintImageXObject && typeof args?.[0] === 'string') {
      const name = args[0]
      const obj = page.objs.has(name) ? page.objs.get(name) : page.commonObjs.has(name) ? page.commonObjs.get(name) : null
      pushUnique(pdfImageToDataUrl(obj))
    } else if (fn === pdfjsLib.OPS.paintInlineImageXObject && args?.[0]) {
      pushUnique(pdfImageToDataUrl(args[0]))
    }
    if (images.length >= 6) break
  }

  // Caso o PDF não exponha imagens separadas (ex.: página escaneada ou composta), usa miniatura da página
  if (images.length === 0 && pageCanvas.width >= MIN_PHOTO_DIMENSION && pageCanvas.height >= MIN_PHOTO_DIMENSION) {
    const snapshot = scaleCanvasToJpeg(pageCanvas, 640, 0.7)
    if (snapshot) images.push(snapshot)
  }

  return {
    pageNumber,
    lines,
    rawText: lines.join('\n'),
    images,
  }
}

function splitTableLine(line: string): string[] {
  if (line.includes('\t')) return line.split(/\t+/).map((c) => c.trim())
  if (line.includes(';')) return line.split(';').map((c) => c.trim())
  if (line.includes('|')) return line.split('|').map((c) => c.trim()).filter(Boolean)
  return line.split(/\s{2,}/).map((c) => c.trim())
}

function isHeaderRow(cells: string[]): boolean {
  if (cells.length < 3) return false
  let matches = 0
  for (const cell of cells) {
    const norm = normalizeHeader(cell)
    if (norm && [...HEADER_KEYWORDS].some((kw) => norm === kw || norm.includes(kw))) {
      matches += 1
    }
  }
  return matches >= 3
}

function tryParseTabularPages(pages: PageExtracted[]): { headers: string[]; rows: ImportRow[] } | null {
  const allLines: { line: string; pageImages: string[] }[] = []
  for (const p of pages) {
    for (const line of p.lines) {
      allLines.push({ line, pageImages: p.images })
    }
  }

  let headers: string[] | null = null
  const rows: ImportRow[] = []
  let rowNumber = 1

  for (const entry of allLines) {
    const cells = splitTableLine(entry.line)
    if (!headers) {
      if (isHeaderRow(cells)) {
        headers = cells.map((c, idx) => c || `coluna_${idx + 1}`)
      }
      continue
    }
    if (isHeaderRow(cells)) continue
    if (cells.length < 2) continue
    // Ignora linhas de rodapé/numeração de página
    if (cells.length === 1 || /^p[aá]gina\s+\d+/i.test(cells[0])) continue

    const data: Record<string, string> = {}
    headers.forEach((h, idx) => {
      data[h] = cells[idx] ?? ''
    })

    const hasPhotoCol = headers.some((h) => ['foto', 'fotos', 'imagem', 'imagens'].includes(normalizeHeader(h)))
    if (!hasPhotoCol && entry.pageImages.length > 0) {
      data.foto = entry.pageImages.slice(0, 3).join(' | ')
    }

    rows.push({ rowNumber, data })
    rowNumber += 1
  }

  if (!headers || rows.length === 0) return null
  const finalHeaders = headers.some((h) => ['foto', 'fotos', 'imagem', 'imagens'].includes(normalizeHeader(h)))
    ? headers
    : [...headers, 'foto']
  return { headers: finalHeaders, rows }
}

function matchLabelValue(lines: string[], patterns: RegExp[]): string {
  for (const line of lines) {
    for (const rx of patterns) {
      const m = line.match(rx)
      if (m?.[1]?.trim()) return m[1].trim()
    }
  }
  return ''
}

function inferType(text: string): string {
  const norm = normalizeHeader(text)
  if (norm.includes('cobertura')) return 'cobertura'
  if (norm.includes('sobrado')) return 'sobrado'
  if (norm.includes('terreno') || norm.includes('lote')) return 'terreno'
  if (norm.includes('studio') || norm.includes('loft') || norm.includes('kitnet')) return 'studio'
  if (norm.includes('sala comercial') || norm.includes('comercial') || norm.includes('loja')) return 'sala_comercial'
  if (norm.includes('galpao')) return 'galpao'
  if (norm.includes('casa')) return 'casa'
  return 'apartamento'
}

function inferPurpose(text: string): string {
  const norm = normalizeHeader(text)
  if (norm.includes('locacao') || norm.includes('aluguel') || norm.includes('alugar')) return 'locacao'
  if (norm.includes('lancamento') || norm.includes('na planta')) return 'lancamento'
  return 'venda'
}

function extractPrice(lines: string[], fullText: string): string {
  const labeled = matchLabelValue(lines, [
    /(?:pre[çc]o|valor(?:\s+de\s+(?:venda|loca[çc][ãa]o|aluguel))?)\s*[:\-–]\s*(.+)/i,
  ])
  const candidate = labeled || fullText
  const moneyMatch = candidate.match(/R\$\s*([\d.,]+(?:\s*(?:mil|milh[õo]es|mi))?)/i)
  if (moneyMatch) {
    const raw = moneyMatch[1].toLowerCase()
    const numPart = moneyMatch[1].replace(/[^\d.,]/g, '')
    if (raw.includes('milh') || /\bmi\b/.test(raw)) {
      const n = Number(numPart.replace(/\./g, '').replace(',', '.'))
      if (Number.isFinite(n)) return String(Math.round(n * 1_000_000))
    }
    if (raw.includes('mil')) {
      const n = Number(numPart.replace(/\./g, '').replace(',', '.'))
      if (Number.isFinite(n)) return String(Math.round(n * 1_000))
    }
    return numPart
  }
  return labeled.replace(/[^\d.,]/g, '')
}

function extractNumberPattern(lines: string[], fullText: string, labelRx: RegExp[], inlineRx: RegExp): string {
  const labeled = matchLabelValue(lines, labelRx)
  if (labeled) {
    const m = labeled.match(/[\d.,]+/)
    if (m) return m[0]
  }
  const inline = fullText.match(inlineRx)
  return inline?.[1] ?? ''
}

function splitPageIntoBlocks(page: PageExtracted): string[][] {
  const lines = page.lines
  if (lines.length === 0) return []
  const markerIndices: number[] = []
  lines.forEach((line, idx) => {
    if (/^(?:c[óo]digo|cod\.?|ref\.?|refer[êe]ncia)\s*[:\-–]/i.test(line)) {
      markerIndices.push(idx)
    }
  })

  if (markerIndices.length >= 2) {
    const blocks: string[][] = []
    for (let i = 0; i < markerIndices.length; i += 1) {
      const start = Math.max(0, markerIndices[i] - 1)
      const end = i + 1 < markerIndices.length ? Math.max(start + 1, markerIndices[i + 1] - 1) : lines.length
      const slice = lines.slice(start, end)
      if (slice.length > 0) blocks.push(slice)
    }
    return blocks
  }

  return [lines]
}

function parseBlockToRow(
  lines: string[],
  blockIndex: number,
  images: string[],
): Record<string, string> {
  const flatLines = lines.map((l) => l.replace(/\t+/g, ' · '))
  const fullText = flatLines.join('\n')

  const code =
    matchLabelValue(flatLines, [/^(?:c[óo]digo|cod\.?|ref\.?|refer[êe]ncia)\s*[:\-–]\s*([A-Za-z0-9._-]+)/i]) ||
    (fullText.match(/\b([A-Z]{2,4}-\d{2,5})\b/)?.[1] ?? '') ||
    `PDF-${String(blockIndex).padStart(3, '0')}`

  const explicitTitle = matchLabelValue(flatLines, [/^(?:t[íi]tulo|im[óo]vel|nome|descri[çc][ãa]o)\s*[:\-–]\s*(.+)/i])
  const headingLine =
    flatLines.find(
      (l) =>
        l.length >= 8 &&
        l.length <= 120 &&
        !/^(?:c[óo]digo|cod\.?|ref\.?|valor|pre[çc]o|cidade|bairro|estado|uf|endere[çc]o|propriet[áa]rio|contato|tel|whatsapp)/i.test(l) &&
        /(?:apartamento|casa|cobertura|studio|sobrado|terreno|sala|galp[ãa]o|residencial|edif[íi]cio|condom[íi]nio|vista|su[íi]te)/i.test(l),
    ) ||
    flatLines.find((l) => l.length >= 6 && !/^(?:c[óo]digo|cod\.?|ref\.?)/i.test(l)) ||
    `Imóvel ${code}`

  const title = (explicitTitle || headingLine).slice(0, 120)

  const typeRaw = matchLabelValue(flatLines, [/^tipo(?:\s+de\s+im[óo]vel)?\s*[:\-–]\s*(.+)/i])
  const type = typeRaw ? inferType(typeRaw) : inferType(`${title} ${fullText}`)

  const purposeRaw = matchLabelValue(flatLines, [/^finalidade\s*[:\-–]\s*(.+)/i])
  const purpose = purposeRaw ? inferPurpose(purposeRaw) : inferPurpose(fullText)

  const price = extractPrice(flatLines, fullText)

  let state = matchLabelValue(flatLines, [/^(?:estado|uf)\s*[:\-–]\s*([A-Za-z]{2})\b/i]).toUpperCase()
  let city = matchLabelValue(flatLines, [/^cidade\s*[:\-–]\s*([^,/\n-]+)/i])
  let neighborhood = matchLabelValue(flatLines, [/^bairro\s*[:\-–]\s*([^,/\n-]+)/i])

  if (!city || !state) {
    const locMatch = fullText.match(/([A-Za-zÀ-ÿ\s]{2,35}),\s*([A-Za-zÀ-ÿ\s]{2,35})\s*[/\-–]\s*([A-Z]{2})\b/)
    if (locMatch) {
      if (!neighborhood) neighborhood = locMatch[1].trim()
      if (!city) city = locMatch[2].trim()
      if (!state) state = locMatch[3].trim().toUpperCase()
    } else {
      const cityUf = fullText.match(/([A-Za-zÀ-ÿ\s]{2,35})\s*[/\-–]\s*([A-Z]{2})\b/)
      if (cityUf) {
        if (!city) city = cityUf[1].trim()
        if (!state) state = cityUf[2].trim().toUpperCase()
      }
    }
  }

  const address =
    matchLabelValue(flatLines, [/^(?:endere[çc]o|logradouro|localiza[çc][ãa]o)\s*[:\-–]\s*(.+)/i]) ||
    (flatLines.find((l) => /^(?:rua|av\.?|avenida|rod\.?|rodovia|servid[ãa]o|travessa|alameda)\s+/i.test(l)) ?? '')

  const ownerName = matchLabelValue(flatLines, [
    /^(?:propriet[áa]rio|nome\s+do\s+propriet[áa]rio|dono(?:\s+do\s+im[óo]vel)?)\s*[:\-–]\s*(.+)/i,
  ])

  const ownerContact =
    matchLabelValue(flatLines, [
      /^(?:contato\s+do\s+propriet[áa]rio|contato\s+propriet[áa]rio|telefone\s+do\s+propriet[áa]rio|contato\s+do\s+dono|whatsapp|telefone|contato)\s*[:\-–]\s*(.+)/i,
    ]) ||
    (fullText.match(/\(?\d{2}\)?\s*9?\d{4}[-\s]?\d{4}/)?.[0] ?? '')

  const area = extractNumberPattern(
    flatLines,
    fullText,
    [/^(?:[áa]rea(?:\s+privativa|\s+[úu]til)?|metragem)\s*[:\-–]\s*(.+)/i],
    /(\d+(?:[.,]\d+)?)\s*m[²2]\b/i,
  )
  const bedrooms = extractNumberPattern(
    flatLines,
    fullText,
    [/^(?:dormit[óo]rios?|quartos?|dorms?)\s*[:\-–]\s*(.+)/i],
    /(\d+)\s*(?:dormit[óo]rios?|quartos?|dorms?)\b/i,
  )
  const suites = extractNumberPattern(
    flatLines,
    fullText,
    [/^su[íi]tes?\s*[:\-–]\s*(.+)/i],
    /(\d+)\s*su[íi]tes?\b/i,
  )
  const parking = extractNumberPattern(
    flatLines,
    fullText,
    [/^(?:vagas?(?:\s+de\s+garagem)?|garagem)\s*[:\-–]\s*(.+)/i],
    /(\d+)\s*vagas?\b/i,
  )
  const builder = matchLabelValue(flatLines, [/^construtora\s*[:\-–]\s*(.+)/i])
  const development = matchLabelValue(flatLines, [/^empreendimento\s*[:\-–]\s*(.+)/i])
  const statusRaw = normalizeHeader(matchLabelValue(flatLines, [/^(?:status|disponibilidade)\s*[:\-–]\s*(.+)/i]))
  const status = ['disponivel', 'reservado', 'vendido', 'lancamento'].includes(statusRaw)
    ? statusRaw
    : purpose === 'lancamento'
      ? 'lancamento'
      : 'disponivel'

  return {
    codigo: code.toUpperCase(),
    titulo: title,
    tipo: type,
    finalidade: purpose,
    preco: price,
    cidade: city,
    bairro: neighborhood,
    estado: state || 'SC',
    endereco: address,
    proprietario: ownerName,
    contato_proprietario: ownerContact,
    metragem: area,
    dormitorios: bedrooms,
    suites,
    vagas: parking,
    construtora: builder,
    empreendimento: development,
    status,
    foto: images.slice(0, 3).join(' | '),
  }
}

/**
 * Lê um arquivo PDF real enviado pelo usuário, extrai informações e fotos de imóveis
 * e converte tudo em uma planilha estruturada (`DemoDataset` com `fileType: 'pdf'`).
 */
export async function parsePdfFile(file: File): Promise<DemoDataset> {
  const buffer = await file.arrayBuffer()
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) })
  const pdf = await loadingTask.promise

  const pages: PageExtracted[] = []
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p)
    pages.push(await extractPageContent(page, p))
  }

  const totalTextLength = pages.reduce((sum, p) => sum + p.rawText.trim().length, 0)
  const totalImages = pages.reduce((sum, p) => sum + p.images.length, 0)
  if (totalTextLength === 0 && totalImages === 0) {
    throw new Error('Não foi possível extrair texto ou fotos deste arquivo PDF.')
  }

  const tabular = tryParseTabularPages(pages)
  let headers: string[]
  let rows: ImportRow[]

  if (tabular) {
    headers = tabular.headers
    rows = tabular.rows
  } else {
    headers = [...STANDARD_HEADERS]
    rows = []
    let counter = 1
    for (const page of pages) {
      const blocks = splitPageIntoBlocks(page)
      if (blocks.length === 0 && page.images.length > 0) {
        rows.push({
          rowNumber: counter,
          data: parseBlockToRow([`Imóvel página ${page.pageNumber}`], counter, page.images),
        })
        counter += 1
        continue
      }
      blocks.forEach((block, blockIdx) => {
        const assignedImages =
          blocks.length > 1 && page.images.length >= blocks.length
            ? [page.images[blockIdx]].filter(Boolean)
            : page.images
        rows.push({
          rowNumber: counter,
          data: parseBlockToRow(block, counter, assignedImages),
        })
        counter += 1
      })
    }
  }

  if (rows.length === 0) {
    throw new Error('Nenhum imóvel foi identificado no PDF enviado.')
  }

  return {
    fileName: file.name,
    fileType: 'pdf',
    sizeKb: Math.max(0.1, Math.round((file.size / 1024) * 10) / 10),
    headers,
    rows,
    rawPreview: pages.map((p) => `--- Página ${p.pageNumber} (${p.images.length} foto(s)) ---\n${p.rawText}`).join('\n\n'),
  }
}

/** Converte o dataset extraído (incluindo fotos) em CSV separado por ";" compatível com Excel. */
export function datasetToCsv(dataset: DemoDataset): string {
  const escape = (val: string) => `"${(val ?? '').replace(/"/g, '""')}"`
  const headerLine = dataset.headers.map(escape).join(';')
  const dataLines = dataset.rows.map((row) => dataset.headers.map((h) => escape(row.data[h] ?? '')).join(';'))
  return [headerLine, ...dataLines].join('\r\n')
}
