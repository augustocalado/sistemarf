import { can } from '@/config/permissions'
import { repositories } from '@/repositories'
import { auditService } from '@/services/audit/auditService'
import { normalizeExternalUrl } from '@/services/imports/pdfTableService'
import { settingsService, type BannerPackageSetting } from '@/services/settings/settingsService'
import type { BannerPageKey, BannerSlot, PromotionalBanner, Session } from '@/types'

export const BANNER_PAGE_OPTIONS: { key: BannerPageKey; label: string }[] = [
  { key: 'home', label: 'Início (Home)' },
  { key: 'imoveis', label: 'Imóveis' },
  { key: 'anuncio', label: 'Detalhes do imóvel' },
  { key: 'lancamentos', label: 'Lançamentos' },
  { key: 'parceiros', label: 'Parceiros' },
  { key: 'cidades', label: 'Cidades e bairros' },
  { key: 'sobre', label: 'Sobre' },
  { key: 'contato', label: 'Contato' },
]

export const ALL_BANNER_PAGES: BannerPageKey[] = BANNER_PAGE_OPTIONS.map((o) => o.key)

export function getBannerEffectivePages(banner: Pick<PromotionalBanner, 'pages' | 'slot'>): BannerPageKey[] {
  if (banner.pages && banner.pages.length > 0) return banner.pages
  switch (banner.slot) {
    case 'all_pages':
      return ALL_BANNER_PAGES
    case 'between_sections':
      return ['home', 'imoveis', 'lancamentos', 'anuncio', 'sobre']
    case 'mid_showcase':
      return ['home', 'parceiros', 'cidades', 'contato']
    default:
      return ['home']
  }
}

export const BANNER_SLOT_LABELS: Record<BannerSlot, string> = {
  hero_bottom: 'Destaque Principal da Home (logo abaixo do topo/busca)',
  hero_top: 'Destaque Secundário abaixo do topo da Home',
  between_sections: 'Páginas de Imóveis, Lançamentos, Anúncio e Sobre',
  mid_showcase: 'Páginas de Parceiros, Cidades e Contato',
  all_pages: 'Todas as páginas do portal (máxima exibição e receita)',
}

export function getConfiguredBannerPackages(): BannerPackageSetting[] {
  const pkgs = settingsService.get().bannerPackages
  return pkgs.filter((p) => p.active && p.days > 0)
}

export const DEFAULT_BANNER_ART_FALLBACK = '/logo-portal-litoraneo.jpg'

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

  async listByRequester(userId: string): Promise<PromotionalBanner[]> {
    const all = await repositories.banners.listAll()
    return all.filter((b) => b.requestedByUserId === userId)
  },

  async listActiveForHome(nowMs = Date.now()): Promise<PromotionalBanner[]> {
    const all = await repositories.banners.listAll()
    return all.filter((b) => getBannerStatus(b, nowMs) === 'no_ar')
  },

  async requestFromClient(
    input: {
      title: string
      subtitle?: string
      imageUrl?: string
      slot: BannerSlot
      propertyId?: string | null
      targetUrl?: string
      durationDays: number
      needsDesign: boolean
      designNotes?: string
    },
    actor: Session,
  ): Promise<PromotionalBanner> {
    if (!can(actor.role, 'broker.banners') && !can(actor.role, 'company.banners') && !can(actor.role, 'master.banners')) {
      throw new Error('Sem permissão para solicitar banners.')
    }
    const activePackages = getConfiguredBannerPackages()
    const matched = activePackages.find((p) => p.days === input.durationDays)
    const days = matched?.days ?? Math.max(1, input.durationDays || 30)
    const configuredPrice = matched && matched.price > 0 ? matched.price : undefined
    const startsAt = getLocalDateString(0)
    const endsAt = getLocalDateString(days)

    const created = await repositories.banners.create({
      title: input.title.trim(),
      subtitle: input.subtitle?.trim() || undefined,
      imageUrl: input.imageUrl?.trim() || DEFAULT_BANNER_ART_FALLBACK,
      slot: input.slot,
      propertyId: input.propertyId || null,
      targetUrl: input.targetUrl?.trim() ? normalizeExternalUrl(input.targetUrl) : undefined,
      clientName: actor.name,
      amountPaid: configuredPrice,
      startsAt,
      endsAt,
      active: false,
      order: 1,
      requestedByUserId: actor.userId,
      needsDesign: input.needsDesign,
      designNotes: input.designNotes?.trim() || undefined,
      paymentStatus: 'aguardando_pagamento',
    })

    await auditService.log(
      actor,
      'banner.request',
      'banners',
      `Solicitou banner "${created.title}" (${BANNER_SLOT_LABELS[created.slot]}) — ${days} dias`,
      created.id,
    )
    return created
  },

  async confirmClientPaymentSubmitted(id: string, actor: Session): Promise<PromotionalBanner> {
    const current = await repositories.banners.getById(id)
    if (!current) throw new Error('Solicitação de banner não encontrada.')
    if (current.requestedByUserId !== actor.userId && actor.role !== 'master') {
      throw new Error('Você não pode alterar esta solicitação de banner.')
    }
    const updated = await repositories.banners.update(id, {
      paymentStatus: 'aguardando_confirmacao',
    })
    await auditService.log(
      actor,
      'banner.payment_notice',
      'banners',
      `Informou pagamento do banner "${updated.title}" para liberação no Admin`,
      id,
    )
    return updated
  },

  async approveAndActivate(id: string, actor: Session): Promise<PromotionalBanner> {
    if (!can(actor.role, 'master.banners')) {
      throw new Error('Somente o administrador master pode confirmar pagamento e ativar banners.')
    }
    const current = await repositories.banners.getById(id)
    if (!current) throw new Error('Banner não encontrado.')

    const startMs = toBoundaryDate(current.startsAt, false)
    const endMs = toBoundaryDate(current.endsAt, true)
    const days = Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(1, Math.round((endMs - startMs) / 86_400_000))
      : 30

    const updated = await repositories.banners.update(id, {
      paymentStatus: 'pago',
      active: true,
      startsAt: getLocalDateString(0),
      endsAt: getLocalDateString(days),
    })

    await auditService.log(
      actor,
      'banner.approve',
      'banners',
      `Confirmou pagamento e ativou o banner "${updated.title}" (${BANNER_SLOT_LABELS[updated.slot]})`,
      id,
    )
    return updated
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

    const pages = input.pages && input.pages.length > 0 ? input.pages : undefined
    const derivedSlot: BannerSlot =
      pages && pages.length === ALL_BANNER_PAGES.length
        ? 'all_pages'
        : pages?.includes('home')
          ? 'hero_bottom'
          : input.slot || 'hero_bottom'

    const clean: BannerInput = {
      ...input,
      slot: derivedSlot,
      pages,
      title: input.title.trim(),
      subtitle: input.subtitle?.trim() || undefined,
      clientName: input.clientName.trim(),
      propertyId: input.propertyId || null,
      targetUrl: input.targetUrl?.trim() ? normalizeExternalUrl(input.targetUrl) : undefined,
      amountPaid: input.amountPaid && input.amountPaid > 0 ? input.amountPaid : undefined,
      paymentStatus: input.paymentStatus ?? 'pago',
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
