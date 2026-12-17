import { getReferenceDate } from '@/config/app'
import { isSupabaseActive } from '@/config/env'
import { can } from '@/config/permissions'
import { getSupabaseClient } from '@/lib/supabase'
import { repositories } from '@/repositories'
import type { UserQuery } from '@/repositories'
import type { EntityStatus, PaginatedResult, Session, User } from '@/types'
import { auditService } from '@/services/audit/auditService'

export interface UserView extends User {
  companyName: string | null
  planName: string | null
  propertiesCount: number
}

async function enrichUsers(users: User[]): Promise<UserView[]> {
  const [companies, plans, properties] = await Promise.all([
    repositories.companies.listAll(),
    repositories.plans.list(),
    repositories.properties.listAll(),
  ])
  const companyMap = new Map(companies.map((c) => [c.id, c.name]))
  const planMap = new Map(plans.map((p) => [p.id, p.name]))
  const propertyCountMap = new Map<string, number>()
  for (const p of properties) {
    if (p.createdByUserId) {
      propertyCountMap.set(p.createdByUserId, (propertyCountMap.get(p.createdByUserId) ?? 0) + 1)
    }
  }
  return users.map((u) => ({
    ...u,
    companyName: u.companyId ? (companyMap.get(u.companyId) ?? null) : null,
    planName: u.planId ? (planMap.get(u.planId) ?? null) : null,
    propertiesCount: propertyCountMap.get(u.id) ?? 0,
  }))
}

function addDaysDate(days: number): string {
  const d = getReferenceDate()
  d.setDate(d.getDate() + days)
  return d.toISOString()
}

export interface BrokerInput {
  name: string
  email: string
  phone: string
  creci?: string
  specialty?: string
  city: string
  state: string
  companyId?: string | null
  planId?: string | null
  status?: EntityStatus
  password?: string
}

export const userService = {
  async list(query: UserQuery = {}): Promise<PaginatedResult<UserView>> {
    const page = await repositories.users.list(query)
    return { ...page, data: await enrichUsers(page.data) }
  },

  async getById(id: string): Promise<UserView | null> {
    const user = await repositories.users.getById(id)
    if (!user) return null
    const [view] = await enrichUsers([user])
    return view
  },

  async createBroker(input: BrokerInput, actor: Session): Promise<User> {
    if (!can(actor.role, 'master.users')) throw new Error('Você não tem permissão para cadastrar corretores.')
    const user = await repositories.users.create({
      name: input.name,
      email: input.email.trim().toLowerCase(),
      phone: input.phone,
      role: 'broker',
      creci: input.creci,
      specialty: input.specialty,
      city: input.city,
      state: input.state,
      companyId: input.companyId ?? null,
      planId: input.planId ?? 'plan_free',
      status: input.status ?? 'active',
      password: input.password || 'demo1234',
    })

    if (input.companyId) {
      await repositories.companies.addMember({ companyId: input.companyId, userId: user.id, role: 'broker' })
    }

    if (user.planId) {
      const plan = await repositories.plans.getById(user.planId)
      if (plan) {
        const isPaid = plan.priceMonthly > 0
        const hasTrial = isPaid && plan.trialDays > 0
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
    }

    await auditService.log(
      actor,
      'broker.create',
      'users',
      `Cadastrou o corretor ${user.name}${input.companyId ? ' vinculado a uma imobiliária' : ' (autônomo)'}`,
      user.id,
    )
    return user
  },

  async update(id: string, data: Partial<User>, actor: Session): Promise<User> {
    const target = await repositories.users.getById(id)
    if (!target) throw new Error('Usuário não encontrado.')
    const isSelf = actor.userId === id
    if (!isSelf && !can(actor.role, 'master.users')) {
      throw new Error('Você não tem permissão para editar este usuário.')
    }
    const sanitized: Partial<User> = { ...data }
    // Somente o master altera vínculo, papel, plano e status de outros usuários
    if (!can(actor.role, 'master.users') || isSelf) {
      delete sanitized.role
      delete sanitized.companyId
      delete sanitized.planId
      if (isSelf) delete sanitized.status
    }
    if (sanitized.email) {
      const existing = await repositories.users.findByEmail(sanitized.email)
      if (existing && existing.id !== id) throw new Error('Já existe outro usuário com este e-mail.')
    }
    const previousCompany = target.companyId ?? null
    const updated = await repositories.users.update(id, sanitized)

    if (can(actor.role, 'master.users') && sanitized.companyId !== undefined && sanitized.companyId !== previousCompany) {
      const members = await repositories.companies.listMembers(previousCompany ?? '')
      const membership = members.find((m) => m.userId === id)
      if (membership) await repositories.companies.removeMember(membership.id)
      if (sanitized.companyId) {
        await repositories.companies.addMember({ companyId: sanitized.companyId, userId: id, role: 'broker' })
      }
    }
    await auditService.log(actor, 'user.update', 'users', `Atualizou o cadastro de ${updated.name}`, id)
    return updated
  },

  async setStatus(id: string, status: EntityStatus, actor: Session): Promise<void> {
    if (!can(actor.role, 'master.users')) throw new Error('Você não tem permissão para alterar o status de usuários.')
    if (actor.userId === id) throw new Error('Você não pode alterar o status da sua própria conta.')
    const target = await repositories.users.getById(id)
    if (!target) throw new Error('Usuário não encontrado.')
    await repositories.users.update(id, { status })
    const label = status === 'active' ? 'ativou' : status === 'suspended' ? 'suspendeu' : 'marcou como pendente'
    await auditService.log(actor, 'user.status', 'users', `${label.charAt(0).toUpperCase() + label.slice(1)} a conta de ${target.name}`, id)
  },

  async setPasswordByAdmin(id: string, newPassword: string, actor: Session): Promise<void> {
    if (!can(actor.role, 'master.users')) {
      throw new Error('Somente o administrador do sistema pode alterar a senha de outros usuários.')
    }
    const sanitizedPassword = newPassword.trim()
    if (sanitizedPassword.length < 6) {
      throw new Error('A nova senha deve ter pelo menos 6 caracteres.')
    }
    const target = await repositories.users.getById(id)
    if (!target) throw new Error('Usuário não encontrado.')
    if (isSupabaseActive()) {
      const { error } = await getSupabaseClient().auth.resetPasswordForEmail(target.email)
      if (error) {
        throw new Error(`Não foi possível disparar o e-mail de redefinição via Supabase Auth: ${error.message}`)
      }
      await auditService.log(
        actor,
        'user.password_reset',
        'users',
        `Enviou link de redefinição de senha para ${target.name} (${target.email})`,
        id,
      )
      return
    }
    await repositories.users.update(id, { password: sanitizedPassword })
    await auditService.log(
      actor,
      'user.password_reset',
      'users',
      `Redefiniu a senha de acesso de ${target.name} (${target.email})`,
      id,
    )
  },

  async remove(id: string, actor: Session): Promise<void> {
    if (!can(actor.role, 'master.users')) throw new Error('Você não tem permissão para excluir usuários.')
    if (actor.userId === id) throw new Error('Você não pode excluir a sua própria conta.')
    const target = await repositories.users.getById(id)
    if (!target) throw new Error('Usuário não encontrado.')
    await repositories.users.remove(id)
    await auditService.log(actor, 'user.delete', 'users', `Excluiu o usuário ${target.name}`, id)
  },

  async updateProfile(
    id: string,
    data: Partial<Pick<User, 'name' | 'phone' | 'city' | 'state' | 'bio' | 'specialty' | 'creci' | 'avatarUrl'>>,
    actor: Session,
  ): Promise<User> {
    const updated = await repositories.users.update(id, data)
    await auditService.log(actor, 'profile.update', 'profiles', 'Atualizou os dados do perfil', id)
    return updated
  },
}
