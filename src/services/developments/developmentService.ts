import { can } from '@/config/permissions'
import { repositories } from '@/repositories'
import type { BuilderQuery, DevelopmentQuery } from '@/repositories'
import type { Builder, Development, Developer, EntityStatus, PaginatedResult, Session } from '@/types'
import { auditService } from '@/services/audit/auditService'

export interface DevelopmentView extends Development {
  builderName: string
  developerName: string
  propertiesCount: number
  priceFrom: number
  priceTo: number
}

async function enrichDevelopments(developments: Development[]): Promise<DevelopmentView[]> {
  const [builders, developers, properties] = await Promise.all([
    repositories.builders.listAll(),
    repositories.developers.listAll(),
    repositories.properties.listAll(),
  ])
  const builderMap = new Map(builders.map((b) => [b.id, b.name]))
  const developerMap = new Map(developers.map((d) => [d.id, d.name]))
  return developments.map((d) => {
    const linked = properties.filter((p) => p.developmentId === d.id)
    const prices = linked.map((p) => p.price)
    return {
      ...d,
      builderName: builderMap.get(d.builderId) ?? '—',
      developerName: d.developerId ? (developerMap.get(d.developerId) ?? '—') : '—',
      propertiesCount: linked.length,
      priceFrom: prices.length ? Math.min(...prices) : Math.min(...d.typologies.map((t) => t.price), 0),
      priceTo: prices.length ? Math.max(...prices) : Math.max(...d.typologies.map((t) => t.price), 0),
    }
  })
}

export type DevelopmentInput = Omit<Development, 'id' | 'createdAt'>

export const developmentService = {
  async list(query: DevelopmentQuery = {}): Promise<PaginatedResult<DevelopmentView>> {
    const page = await repositories.developments.list(query)
    return { ...page, data: await enrichDevelopments(page.data) }
  },

  async listAll(): Promise<DevelopmentView[]> {
    return enrichDevelopments(await repositories.developments.listAll())
  },

  async getById(id: string): Promise<DevelopmentView | null> {
    const dev = await repositories.developments.getById(id)
    if (!dev) return null
    const [view] = await enrichDevelopments([dev])
    return view
  },

  async save(input: DevelopmentInput, actor: Session, id?: string): Promise<Development> {
    if (!can(actor.role, 'development.manage')) throw new Error('Você não tem permissão para gerenciar empreendimentos.')
    if (id) {
      const existing = await repositories.developments.getById(id)
      if (!existing) throw new Error('Empreendimento não encontrado.')
      const updated = await repositories.developments.update(id, input)
      await auditService.log(actor, 'development.update', 'developments', `Atualizou o empreendimento ${updated.name}`, id)
      return updated
    }
    const created = await repositories.developments.create(input)
    await auditService.log(actor, 'development.create', 'developments', `Cadastrou o empreendimento ${created.name}`, created.id)
    return created
  },

  async remove(id: string, actor: Session): Promise<void> {
    if (!can(actor.role, 'development.manage')) throw new Error('Você não tem permissão para excluir empreendimentos.')
    const existing = await repositories.developments.getById(id)
    if (!existing) throw new Error('Empreendimento não encontrado.')
    await repositories.developments.remove(id)
    await auditService.log(actor, 'development.delete', 'developments', `Excluiu o empreendimento ${existing.name}`, id)
  },
}

/* ------------------------------------------------------------------ */
/* Construtoras                                                        */
/* ------------------------------------------------------------------ */

export interface BuilderView extends Builder {
  developmentsCount: number
  propertiesCount: number
}

export type BuilderInput = Omit<Builder, 'id' | 'createdAt'>

export const builderService = {
  async list(query: BuilderQuery = {}): Promise<PaginatedResult<BuilderView>> {
    const page = await repositories.builders.list(query)
    const [developments, properties] = await Promise.all([repositories.developments.listAll(), repositories.properties.listAll()])
    return {
      ...page,
      data: page.data.map((b) => ({
        ...b,
        developmentsCount: developments.filter((d) => d.builderId === b.id).length,
        propertiesCount: properties.filter((p) => p.builderId === b.id).length,
      })),
    }
  },

  async listAll(): Promise<Builder[]> {
    return repositories.builders.listAll()
  },

  async save(input: BuilderInput, actor: Session, id?: string): Promise<Builder> {
    if (!can(actor.role, 'builder.manage')) throw new Error('Você não tem permissão para gerenciar construtoras.')
    if (id) {
      const updated = await repositories.builders.update(id, input)
      await auditService.log(actor, 'builder.update', 'builders', `Atualizou a construtora ${updated.name}`, id)
      return updated
    }
    const created = await repositories.builders.create(input)
    await auditService.log(actor, 'builder.create', 'builders', `Cadastrou a construtora ${created.name}`, created.id)
    return created
  },

  async remove(id: string, actor: Session): Promise<void> {
    if (!can(actor.role, 'builder.manage')) throw new Error('Você não tem permissão para excluir construtoras.')
    const [developments, properties] = await Promise.all([repositories.developments.listAll(), repositories.properties.listAll()])
    if (developments.some((d) => d.builderId === id) || properties.some((p) => p.builderId === id)) {
      throw new Error('Esta construtora possui empreendimentos ou imóveis vinculados e não pode ser excluída.')
    }
    const existing = await repositories.builders.getById(id)
    await repositories.builders.remove(id)
    await auditService.log(actor, 'builder.delete', 'builders', `Excluiu a construtora ${existing?.name ?? id}`, id)
  },
}

/* ------------------------------------------------------------------ */
/* Incorporadoras                                                      */
/* ------------------------------------------------------------------ */

export interface DeveloperView extends Developer {
  developmentsCount: number
}

export type DeveloperInput = Omit<Developer, 'id' | 'createdAt'>

export const developerService = {
  async listAll(): Promise<DeveloperView[]> {
    const [developers, developments] = await Promise.all([repositories.developers.listAll(), repositories.developments.listAll()])
    return developers.map((d) => ({ ...d, developmentsCount: developments.filter((item) => item.developerId === d.id).length }))
  },

  async save(input: DeveloperInput, actor: Session, id?: string): Promise<Developer> {
    if (!can(actor.role, 'builder.manage')) throw new Error('Você não tem permissão para gerenciar incorporadoras.')
    if (id) {
      const updated = await repositories.developers.update(id, input)
      await auditService.log(actor, 'developer.update', 'developers', `Atualizou a incorporadora ${updated.name}`, id)
      return updated
    }
    const created = await repositories.developers.create(input)
    await auditService.log(actor, 'developer.create', 'developers', `Cadastrou a incorporadora ${created.name}`, created.id)
    return created
  },

  async remove(id: string, actor: Session): Promise<void> {
    if (!can(actor.role, 'builder.manage')) throw new Error('Você não tem permissão para excluir incorporadoras.')
    const developments = await repositories.developments.listAll()
    if (developments.some((d) => d.developerId === id)) {
      throw new Error('Esta incorporadora possui empreendimentos vinculados e não pode ser excluída.')
    }
    const all = await repositories.developers.listAll()
    const existing = all.find((d) => d.id === id)
    await repositories.developers.remove(id)
    await auditService.log(actor, 'developer.delete', 'developers', `Excluiu a incorporadora ${existing?.name ?? id}`, id)
  },
}

export type { EntityStatus }
