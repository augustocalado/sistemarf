import { can } from '@/config/permissions'
import { repositories } from '@/repositories'
import { auditService } from '@/services/audit/auditService'
import { normalizeExternalUrl } from '@/services/imports/pdfTableService'
import type { BannerSlot, PromotionalBanner, Session } from '@/types'

export const BANNER_SLOT_LABELS: Record<BannerSlot, string> = {
  hero_bottom: 'Destaque Principal da Home (logo abaixo do topo/busca)',
  hero_top: 'Destaque Secundário abaixo do topo da Home',
  between_sections: 'Páginas de Imóveis, Lançamentos, Anúncio e Sobre',
  mid_showcase: 'Páginas de Parceiros, Cidades e Contato',
  all_pages: 'Todas as páginas do portal (máxima exibição e receita)',
}

export type BannerRuntimeStatus = 'no_ar' | 'agendado' | 'expirado' | 'pausado'

export function getLocalDateString(offsetDays = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function toBoundaryDate(dateStr: string, endOfDay: boolean): number {
  if (!dateStr) return Number.NaN
  // Suporta formato YYYY-MM-DD no fuso horário local ou ISO completo
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (match) {
    const [, y, m, d] = match
    return endOfDay
      ? new Date(Number(y), Number(m) - 1, Number(d), 23, 59, 59, 999).getTime()
      : new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0, 0).getTime()
  }
  return new Date(dateStr).getTime()
}

export function getBannerStatus(banner: PromotionalBanner, nowMs = Date.now()): BannerRuntimeStatus {
  if (!banner.active) return 'pausado'
  const start = toBoundaryDate(banner.startsAt, false)
  const end = toBoundaryDate(banner.endsAt, true)
  if (Number.isFinite(start) && nowMs < start) return 'agendado'
  if (Number.isFinite(end) && nowMs > end) return 'expirado'
  return 'no_ar'
}

export type BannerInput = Omit<PromotionalBanner, 'id' | 'createdAt'>

export const bannerService = {
  async listAll(): Promise<PromotionalBanner[]> {
    return repositories.banners.listAll()
  },

  async listActiveForHome(nowMs = Date.now()): Promise<PromotionalBanner[]> {
    const all = await repositories.banners.listAll()
    return all.filter((b) => getBannerStatus(b, nowMs) === 'no_ar')
  },

  async save(input: BannerInput, actor: Session, id?: string): Promise<PromotionalBanner> {
    if (!can(actor.role, 'master.banners')) {
      throw new Error('Somente o administrador master pode gerenciar banners da Home.')
    }
    if (!input.imageUrl.trim()) {
      throw new Error('Envie a imagem do banner antes de salvar.')
    }
    if (toBoundaryDate(input.endsAt, true) < toBoundaryDate(input.startsAt, false)) {
      throw new Error('A data de término do banner deve ser igual ou posterior à data de início.')
    }

    const clean: BannerInput = {
      ...input,
      title: input.title.trim(),
      subtitle: input.subtitle?.trim() || undefined,
      clientName: input.clientName.trim(),
      propertyId: input.propertyId || null,
      targetUrl: input.targetUrl?.trim() ? normalizeExternalUrl(input.targetUrl) : undefined,
      amountPaid: input.amountPaid && input.amountPaid > 0 ? input.amountPaid : undefined,
    }

    if (id) {
      const updated = await repositories.banners.update(id, clean)
      await auditService.log(actor, 'banner.update', 'banners', `Atualizou o banner "${updated.title}" (${updated.clientName})`, id)
      return updated
    }

    const created = await repositories.banners.create(clean)
    await auditService.log(actor, 'banner.create', 'banners', `Cadastrou o banner "${created.title}" para ${created.clientName}`, created.id)
    return created
  },

  async toggleActive(id: string, active: boolean, actor: Session): Promise<PromotionalBanner> {
    if (!can(actor.role, 'master.banners')) {
      throw new Error('Somente o administrador master pode alterar banners.')
    }
    const updated = await repositories.banners.update(id, { active })
    await auditService.log(actor, 'banner.toggle', 'banners', `${active ? 'Ativou' : 'Pausou'} o banner "${updated.title}"`, id)
    return updated
  },

  async remove(id: string, actor: Session): Promise<void> {
    if (!can(actor.role, 'master.banners')) {
      throw new Error('Somente o administrador master pode excluir banners.')
    }
    const current = await repositories.banners.getById(id)
    if (!current) throw new Error('Banner não encontrado.')
    await repositories.banners.remove(id)
    await auditService.log(actor, 'banner.delete', 'banners', `Excluiu o banner "${current.title}"`, id)
  },
}
