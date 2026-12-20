import { getReferenceDate } from '@/config/app'
import { can, canManageCompany } from '@/config/permissions'
import { repositories } from '@/repositories'
import type { CompanyQuery } from '@/repositories'
import type { Company, EntityStatus, PaginatedResult, Session, SubscriptionStatus, User } from '@/types'
import { auditService } from '@/services/audit/auditService'
import { subscriptionService } from '@/services/subscriptions/subscriptionService'

export interface CompanyView extends Company {
  planName: string
  subscriptionStatus: SubscriptionStatus | null
  membersCount: number
  propertiesCount: number
  mrr: number
}

export interface TeamMemberView {
  memberId: string
  user: User
  role: 'admin' | 'broker'
  joinedAt: string
  favoritesCount: number
  searchesCount: number
  propertiesCount: number
}

export interface CompanyInput {
  name: string
  cnpj: string
  email: string
  phone: string
  city: string
  state: string
  address: string
  description?: string
  logoUrl?: string
  instagramUrl?: string
  facebookUrl?: string
  tiktokUrl?: string
  planId: string | null
  status?: EntityStatus
  adminName?: string
  adminPassword?: string
}

async function enrichCompanies(companies: Company[]): Promise<CompanyView[]> {
  const [plans, members, properties, subs] = await Promise.all([
    repositories.plans.list(),
    Promise.all(companies.map((c) => repositories.companies.listMembers(c.id))),
    repositories.properties.listAll(),
    repositories.subscriptions.listAll(),
  ])
  const planMap = new Map(plans.map((p) => [p.id, p]))
  return companies.map((c, i) => {
    const sub = subs.find((s) => s.holderType === 'company' && s.holderId === c.id && s.status !== 'canceled')
    const plan = c.planId ? planMap.get(c.planId) : undefined
    return {
      ...c,
      planName: plan?.name ?? 'Sem plano',
      subscriptionStatus: sub?.status ?? null,
      membersCount: members[i].length,
      propertiesCount: properties.filter((p) => p.companyId === c.id).length,
      mrr: sub && sub.status === 'active' ? (sub.cycle === 'yearly' ? Math.round(sub.amount / 12) : sub.amount) : 0,
    }
  })
}

function addDaysDate(days: number): string {
  const d = getReferenceDate()
  d.setDate(d.getDate() + days)
  return d.toISOString()
}

export const companyService = {
  async list(query: CompanyQuery = {}): Promise<PaginatedResult<CompanyView>> {
    const page = await repositories.companies.list(query)
    return { ...page, data: await enrichCompanies(page.data) }
  },

  async listAll(): Promise<CompanyView[]> {
    return enrichCompanies(await repositories.companies.listAll())
  },

  async getById(id: string): Promise<CompanyView | null> {
    const company = await repositories.companies.getById(id)
    if (!company) return null
    const [view] = await enrichCompanies([company])
    return view
  },

  /** Cadastra a imobiliária, seu usuário administrador, assinatura e vínculo. */
  async create(input: CompanyInput, actor: Session): Promise<Company> {
    if (!can(actor.role, 'master.companies') && actor.role !== 'company') {
      throw new Error('Você não tem permissão para cadastrar imobiliárias.')
    }
    const company = await repositories.companies.create({
      name: input.name,
      cnpj: input.cnpj,
      email: input.email,
      phone: input.phone,
      city: input.city,
      state: input.state,
      address: input.address,
      description: input.description,
      logoUrl: input.logoUrl,
      instagramUrl: input.instagramUrl,
      facebookUrl: input.facebookUrl,
      tiktokUrl: input.tiktokUrl,
      status: input.status ?? 'active',
      planId: input.planId,
    })

    const adminEmail = input.email.trim().toLowerCase()
    const existing = await repositories.users.findByEmail(adminEmail)
    if (!existing) {
      const admin = await repositories.users.create({
        name: input.adminName || `Administrador ${input.name}`,
        email: adminEmail,
        phone: input.phone,
        role: 'company',
        companyId: company.id,
        city: input.city,
        state: input.state,
        status: 'active',
        password: input.adminPassword || 'demo1234',
      })
      await repositories.companies.addMember({ companyId: company.id, userId: admin.id, role: 'admin' })
    }

    if (input.planId) {
      const plan = await repositories.plans.getById(input.planId)
      if (plan) {
        const isPaid = plan.priceMonthly > 0
        const hasTrial = isPaid && plan.trialDays > 0
        await repositories.subscriptions.create({
          planId: plan.id,
          holderType: 'company',
          holderId: company.id,
          status: hasTrial ? 'trial' : 'active',
          cycle: 'monthly',
          startedAt: new Date().toISOString(),
          renewsAt: addDaysDate(hasTrial ? plan.trialDays : 30),
          amount: plan.priceMonthly,
        })
      }
    }

    await auditService.log(actor, 'company.create', 'companies', `Cadastrou a imobiliária ${company.name}`, company.id)
    return company
  },

  async update(id: string, data: Partial<Company>, actor: Session): Promise<Company> {
    if (!can(actor.role, 'master.companies') && !canManageCompany(actor, id)) {
      throw new Error('Você não tem permissão para editar esta imobiliária.')
    }
    const current = await repositories.companies.getById(id)
    if (!current) throw new Error('Imobiliária não encontrada.')
    const sanitized: Partial<Company> = { ...data }
    if (actor.role !== 'master') {
      delete sanitized.status
      delete sanitized.planId
    }
    const updated = await repositories.companies.update(id, sanitized)
    await auditService.log(actor, 'company.update', 'companies', `Atualizou o cadastro de ${updated.name}`, id)
    return updated
  },

  async setStatus(id: string, status: EntityStatus, actor: Session): Promise<void> {
    if (!can(actor.role, 'master.companies')) throw new Error('Somente o administrador master altera o status de imobiliárias.')
    const company = await repositories.companies.getById(id)
    if (!company) throw new Error('Imobiliária não encontrada.')
    await repositories.companies.update(id, { status })
    const label = status === 'active' ? 'ativou' : status === 'suspended' ? 'suspendeu' : 'marcou como pendente'
    await auditService.log(actor, 'company.status', 'companies', `${label.charAt(0).toUpperCase() + label.slice(1)} a imobiliária ${company.name}`, id)
  },

  async remove(id: string, actor: Session): Promise<void> {
    if (!can(actor.role, 'master.companies')) throw new Error('Somente o administrador master pode excluir imobiliárias.')
    const company = await repositories.companies.getById(id)
    if (!company) throw new Error('Imobiliária não encontrada.')
    await repositories.companies.remove(id)
    await auditService.log(actor, 'company.delete', 'companies', `Excluiu a imobiliária ${company.name}`, id)
  },

  /* ----------------------------- Equipe ----------------------------- */

  async getTeam(companyId: string): Promise<TeamMemberView[]> {
    const [members, allProperties] = await Promise.all([
      repositories.companies.listMembers(companyId),
      repositories.properties.listAll(),
    ])
    const propertyCountMap = new Map<string, number>()
    for (const p of allProperties) {
      if (p.createdByUserId) {
        propertyCountMap.set(p.createdByUserId, (propertyCountMap.get(p.createdByUserId) ?? 0) + 1)
      }
    }
    const detailed = await Promise.all(
      members.map(async (m) => {
        const user = await repositories.users.getById(m.userId)
        if (!user) return null
        const [favs, searches] = await Promise.all([
          repositories.favorites.listByUser(user.id),
          repositories.searchHistory.listByUser(user.id),
        ])
        const view: TeamMemberView = {
          memberId: m.id,
          user,
          role: m.role,
          joinedAt: m.joinedAt,
          favoritesCount: favs.length,
          searchesCount: searches.length,
          propertiesCount: propertyCountMap.get(user.id) ?? 0,
        }
        return view
      }),
    )
    return detailed.filter((m): m is TeamMemberView => m !== null)
  },

  /** Adiciona um corretor à equipe (novo usuário ou vínculo de um existente). */
  async addTeamMember(
    companyId: string,
    input: { name: string; email: string; phone: string; creci?: string; specialty?: string; planId?: string; existingUserId?: string },
    actor: Session,
  ): Promise<User> {
    if (!canManageCompany(actor, companyId)) throw new Error('Você só pode gerenciar a equipe da sua imobiliária.')
    const company = await repositories.companies.getById(companyId)
    if (!company) throw new Error('Imobiliária não encontrada.')

    if (actor.role !== 'master') {
      const quota = await subscriptionService.getUsageQuotaForSession(actor)
      if (quota.isBlockedBySubscription) {
        throw new Error('Sua assinatura está pendente ou cancelada. Regularize em Assinatura para liberar novos membros na equipe.')
      }
      if (!quota.canAddUser) {
        throw new Error(
          `Limite de ${quota.userLimit} usuário(s) do plano ${quota.planName} atingido (${quota.usersUsed}/${quota.userLimit}). Atualize seu plano em Minha conta → Assinatura para liberar mais vagas automaticamente.`,
        )
      }
    }

    if (input.existingUserId) {
      const existing = await repositories.users.getById(input.existingUserId)
      if (!existing) throw new Error('Corretor não encontrado.')
      await repositories.companies.addMember({ companyId, userId: existing.id, role: 'broker' })
      await repositories.users.update(existing.id, { companyId, status: 'active' })
      await auditService.log(actor, 'team.add', 'company_members', `Vinculou o corretor ${existing.name} à equipe`, existing.id)
      return { ...existing, companyId }
    }

    const duplicate = await repositories.users.findByEmail(input.email)
    if (duplicate) throw new Error('Já existe um usuário com este e-mail. Use a opção "Vincular corretor existente".')

    const planId = input.planId ?? 'plan_pro'
    const user = await repositories.users.create({
      name: input.name,
      email: input.email.trim().toLowerCase(),
      phone: input.phone,
      role: 'broker',
      creci: input.creci,
      specialty: input.specialty,
      city: company.city,
      state: company.state,
      companyId,
      planId,
      status: 'active',
      password: 'demo1234',
    })
    await repositories.companies.addMember({ companyId, userId: user.id, role: 'broker' })
    const plan = await repositories.plans.getById(planId)
    if (plan) {
      const hasTrial = plan.priceMonthly > 0 && plan.trialDays > 0
      await repositories.subscriptions.create({
        planId: plan.id,
        holderType: 'user',
        holderId: user.id,
        status: hasTrial ? 'trial' : 'active',
        cycle: 'monthly',
        startedAt: new Date().toISOString(),
        renewsAt: addDaysDate(hasTrial ? plan.trialDays : 30),
        amount: plan.priceMonthly,
      })
    }
    await auditService.log(actor, 'team.add', 'company_members', `Adicionou o corretor ${user.name} à equipe`, user.id)
    return user
  },

  async findMember(memberId: string): Promise<{ member: TeamMemberView; companyId: string } | null> {
    const all = await repositories.companies.listAllMembers()
    const member = all.find((m) => m.id === memberId)
    if (!member) return null
    const team = await companyService.getTeam(member.companyId)
    const view = team.find((t) => t.memberId === memberId)
    return view ? { member: view, companyId: member.companyId } : null
  },

  async removeTeamMember(memberId: string, actor: Session): Promise<void> {
    const found = await companyService.findMember(memberId)
    if (!found) throw new Error('Membro da equipe não encontrado.')
    if (!canManageCompany(actor, found.companyId)) throw new Error('Você só pode gerenciar a equipe da sua imobiliária.')
    if (found.member.role === 'admin') throw new Error('O administrador da imobiliária não pode ser removido da equipe.')
    await repositories.companies.removeMember(memberId)
    await auditService.log(actor, 'team.remove', 'company_members', `Removeu ${found.member.user.name} da equipe`, found.member.user.id)
  },

  /** Aprova um corretor pendente, liberando o acesso dele à plataforma. */
  async approveTeamMember(memberId: string, actor: Session): Promise<void> {
    const found = await companyService.findMember(memberId)
    if (!found) throw new Error('Membro da equipe não encontrado.')
    if (!canManageCompany(actor, found.companyId)) throw new Error('Você só pode gerenciar a equipe da sua imobiliária.')
    await repositories.users.update(found.member.user.id, { status: 'active' })
    await auditService.log(actor, 'team.approve', 'company_members', `Aprovou o acesso de ${found.member.user.name}`, found.member.user.id)
  },
}
