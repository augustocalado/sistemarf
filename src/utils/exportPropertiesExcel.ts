import { PROPERTY_PURPOSE_LABELS, PROPERTY_STATUS_LABELS, PROPERTY_TYPE_LABELS } from '@/config/app'
import { propertyService, type PropertyView } from '@/services/properties/propertyService'
import { formatCurrency } from '@/utils/format'

function sanitizeFilename(raw: string): string {
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'imoveis'
  )
}

async function imageSrcToJpegBase64(src: string): Promise<{ base64: string; width: number; height: number } | null> {
  if (!src) return null
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      if (!src.startsWith('data:')) {
        el.crossOrigin = 'anonymous'
      }
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Falha ao carregar imagem'))
      el.src = src
    })

    const naturalW = img.naturalWidth || img.width
    const naturalH = img.naturalHeight || img.height
    if (!naturalW || !naturalH) return null

    const maxW = 320
    const ratio = Math.min(1, maxW / naturalW)
    const width = Math.max(1, Math.round(naturalW * ratio))
    const height = Math.max(1, Math.round(naturalH * ratio))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)

    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.82)
    const commaIdx = jpegDataUrl.indexOf(',')
    if (commaIdx < 0) return null
    return {
      base64: jpegDataUrl.slice(commaIdx + 1),
      width,
      height,
    }
  } catch {
    return null
  }
}

export async function exportPropertiesToExcel(properties: PropertyView[], baseFilename: string): Promise<{ embeddedPhotos: number }> {
  if (properties.length === 0) {
    throw new Error('Nenhum imóvel disponível para exportar.')
  }

  const ExcelJSModule = await import('exceljs')
  const ExcelJS = ExcelJSModule.default ?? (ExcelJSModule as unknown as typeof import('exceljs'))
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Portal Litorâneo'
  workbook.created = new Date()

  const sheet = workbook.addWorksheet('Imóveis', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })

  sheet.columns = [
    { header: 'Foto 1', key: 'photo1', width: 20 },
    { header: 'Foto 2', key: 'photo2', width: 20 },
    { header: 'Foto 3', key: 'photo3', width: 20 },
    { header: 'Código', key: 'code', width: 14 },
    { header: 'Título', key: 'title', width: 38 },
    { header: 'Tipo', key: 'type', width: 16 },
    { header: 'Finalidade', key: 'purpose', width: 14 },
    { header: 'Disponibilidade', key: 'status', width: 16 },
    { header: 'Valor', key: 'price', width: 18 },
    { header: 'Condomínio', key: 'condoFee', width: 15 },
    { header: 'Área (m²)', key: 'area', width: 12 },
    { header: 'Dormitórios', key: 'bedrooms', width: 13 },
    { header: 'Suítes', key: 'suites', width: 10 },
    { header: 'Banheiros', key: 'bathrooms', width: 12 },
    { header: 'Vagas', key: 'parking', width: 10 },
    { header: 'Bairro', key: 'neighborhood', width: 22 },
    { header: 'Cidade', key: 'city', width: 22 },
    { header: 'UF', key: 'state', width: 6 },
    { header: 'Endereço', key: 'address', width: 32 },
    { header: 'Proprietário', key: 'ownerName', width: 24 },
    { header: 'Contato do Proprietário', key: 'ownerContact', width: 24 },
    { header: 'Construtora', key: 'builderName', width: 24 },
    { header: 'Empreendimento', key: 'developmentName', width: 24 },
    { header: 'Corretor / Anunciante', key: 'contactName', width: 26 },
    { header: 'Contato Anunciante', key: 'contactInfo', width: 28 },
    { header: 'CRECI', key: 'contactCreci', width: 14 },
    { header: 'Link PDF', key: 'pdfUrl', width: 30 },
    { header: 'Diferenciais', key: 'features', width: 34 },
    { header: 'Descrição', key: 'description', width: 48 },
  ]

  const headerRow = sheet.getRow(1)
  headerRow.height = 28
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B1F3C' } }
    cell.alignment = { vertical: 'middle', horizontal: 'left' }
  })

  const photosSheet = workbook.addWorksheet('Fotos Anexadas', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })
  photosSheet.columns = [
    { header: 'Código', key: 'code', width: 14 },
    { header: 'Imóvel', key: 'title', width: 36 },
    { header: 'Foto', key: 'order', width: 10 },
    { header: 'Imagem Anexada', key: 'image', width: 36 },
  ]
  const photoHeader = photosSheet.getRow(1)
  photoHeader.height = 26
  photoHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B1F3C' } }
    cell.alignment = { vertical: 'middle', horizontal: 'left' }
  })

  let embeddedPhotos = 0
  let photoSheetRowIdx = 2

  for (let i = 0; i < properties.length; i += 1) {
    const p = properties[i]
    const rowIdx = i + 2
    const row = sheet.addRow({
      photo1: p.images[0] ? '' : 'Sem foto',
      photo2: p.images[1] ? '' : '—',
      photo3: p.images[2] ? '' : '—',
      code: p.code,
      title: p.title,
      type: PROPERTY_TYPE_LABELS[p.type] ?? p.type,
      purpose: PROPERTY_PURPOSE_LABELS[p.purpose] ?? p.purpose,
      status: PROPERTY_STATUS_LABELS[p.status] ?? p.status,
      price: `${formatCurrency(p.price)}${p.purpose === 'locacao' ? '/mês' : ''}`,
      condoFee: p.condoFee ? formatCurrency(p.condoFee) : '—',
      area: p.area,
      bedrooms: p.bedrooms,
      suites: p.suites,
      bathrooms: p.bathrooms,
      parking: p.parking,
      neighborhood: p.neighborhood,
      city: p.city,
      state: p.state,
      address: p.canViewPrivate && p.address ? p.address : 'Privado',
      ownerName: p.canViewPrivate && p.ownerName ? p.ownerName : 'Privado',
      ownerContact: p.canViewPrivate && p.ownerContact ? p.ownerContact : 'Privado',
      builderName: p.builderName,
      developmentName: p.developmentName ?? '—',
      contactName: p.contactName,
      contactInfo: [p.contactPhone, p.contactEmail].filter(Boolean).join(' · ') || '—',
      contactCreci: p.contactCreci || '—',
      pdfUrl: p.pdfUrl ?? '—',
      features: p.features.join(', '),
      description: p.description,
    })

    row.alignment = { vertical: 'middle', wrapText: true }

    const topImages = p.images.slice(0, 3)
    if (topImages.length > 0) {
      row.height = 86
      for (let imgCol = 0; imgCol < topImages.length; imgCol += 1) {
        const converted = await imageSrcToJpegBase64(topImages[imgCol])
        if (converted) {
          const imageId = workbook.addImage({
            base64: converted.base64,
            extension: 'jpeg',
          })
          sheet.addImage(imageId, {
            tl: { col: imgCol + 0.08, row: rowIdx - 1 + 0.08 },
            ext: { width: 124, height: 84 },
            editAs: 'oneCell',
          })
          embeddedPhotos += 1
        } else {
          row.getCell(imgCol + 1).value = topImages[imgCol].startsWith('http') ? topImages[imgCol] : 'Foto anexada'
        }
      }
    }

    // Aba dedicada com todas as fotos do imóvel em tamanho maior
    for (let imgIdx = 0; imgIdx < p.images.length; imgIdx += 1) {
      const pRow = photosSheet.addRow({
        code: p.code,
        title: p.title,
        order: `Foto ${imgIdx + 1}`,
        image: '',
      })
      pRow.alignment = { vertical: 'middle', wrapText: true }
      const converted = await imageSrcToJpegBase64(p.images[imgIdx])
      if (converted) {
        pRow.height = 136
        const imageId = workbook.addImage({
          base64: converted.base64,
          extension: 'jpeg',
        })
        photosSheet.addImage(imageId, {
          tl: { col: 3.08, row: photoSheetRowIdx - 1 + 0.08 },
          ext: { width: 220, height: 148 },
          editAs: 'oneCell',
        })
      } else {
        pRow.getCell(4).value = p.images[imgIdx].startsWith('http') ? p.images[imgIdx] : 'Imagem indisponível'
      }
      photoSheetRowIdx += 1
    }
  }

  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${sanitizeFilename(baseFilename)}.xlsx`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)

  return { embeddedPhotos }
}

export async function downloadSinglePropertyExcel(property: PropertyView): Promise<{ embeddedPhotos: number }> {
  return exportPropertiesToExcel([property], `imovel_${property.code}`)
}

export async function downloadBrokerPropertiesExcel(params: {
  createdByUserId: string
  contactName: string
  viewerId?: string
}): Promise<{ count: number; embeddedPhotos: number }> {
  const res = await propertyService.search({
    createdByUserId: params.createdByUserId,
    viewerId: params.viewerId,
    pageSize: 500,
    sortBy: 'createdAt',
    sortDir: 'desc',
  })
  if (res.data.length === 0) {
    throw new Error('Nenhum imóvel encontrado para este corretor.')
  }
  const { embeddedPhotos } = await exportPropertiesToExcel(res.data, `imoveis_${params.contactName}`)
  return { count: res.data.length, embeddedPhotos }
}
