import { can, canManageProperty } from '@/config/permissions'
import { repositories } from '@/repositories'
import type { PdfTableQuery } from '@/repositories'
import { auditService } from '@/services/audit/auditService'
import type { PaginatedResult, PdfTableLink, Session } from '@/types'

export interface PdfTableInput {
  title: string
  pdfUrl: string
  builderName?: string
  developmentName?: string
  city?: string
  state?: string
  notes?: string
}

export function normalizeExternalUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(normalizeExternalUrl(raw))
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function canManagePdfTable(session: Session | null, item: { createdByUserId: string; companyId: string | null }): boolean {
  return canManageProperty(session, item)
}

export const pdfTableService = {
  async list(query: PdfTableQuery = {}): Promise<PaginatedResult<PdfTableLink>> {
    return repositories.pdfTables.list(query)
  },

  async save(input: PdfTableInput, actor: Session, id?: string): Promise<PdfTableLink> {
    const hasPerm = can(actor.role, 'master.imports') || can(actor.role, 'company.imports') || can(actor.role, 'broker.imports')
    if (!hasPerm) throw new Error('Você não tem permissão para cadastrar links de PDF.')

    const url = normalizeExternalUrl(input.pdfUrl)
    if (!isValidHttpUrl(url)) {
      throw new Error('Informe um link válido para o PDF (ex.: https://...).')
    }

    const payload = {
      title: input.title.trim(),
      pdfUrl: url,
      builderName: input.builderName?.trim() || undefined,
      developmentName: input.developmentName?.trim() || undefined,
      city: input.city?.trim() || undefined,
      state: input.state?.trim().toUpperCase() || undefined,
      notes: input.notes?.trim() || undefined,
    }

    if (id) {
      const current = await repositories.pdfTables.getById(id)
      if (!current) throw new Error('Link de PDF não encontrado.')
      if (!canManagePdfTable(actor, current)) throw new Error('Você não tem permissão para editar este link de PDF.')
      const updated = await repositories.pdfTables.update(id, payload)
      await auditService.log(actor, 'pdf_table.update', 'pdf_tables', `Atualizou o link de PDF "${updated.title}"`, id)
      return updated
    }

    const created = await repositories.pdfTables.create({
      ...payload,
      companyId: actor.companyId ?? null,
      createdByUserId: actor.userId,
      createdByName: actor.name,
    })
    await auditService.log(actor, 'pdf_table.create', 'pdf_tables', `Cadastrou o link de PDF "${created.title}"`, created.id)
    return created
  },

  async removeMany(ids: string[], actor: Session): Promise<{ deletedCount: number; skippedCount: number }> {
    let deletedCount = 0
    let skippedCount = 0
    const titles: string[] = []

    for (const id of ids) {
      const current = await repositories.pdfTables.getById(id)
      if (!current || !canManagePdfTable(actor, current)) {
        skippedCount += 1
        continue
      }
      await repositories.pdfTables.remove(id)
      deletedCount += 1
      titles.push(current.title)
    }

    if (deletedCount > 0) {
      await auditService.log(
        actor,
        'pdf_table.bulk_delete',
        'pdf_tables',
        `Excluiu ${deletedCount} link(s) de PDF: ${titles.slice(0, 5).join(', ')}${titles.length > 5 ? '...' : ''}`,
      )
    }
    return { deletedCount, skippedCount }
  },
}
