import { getReferenceDate } from '@/config/app'
import { env, isSupabaseActive } from '@/config/env'
import { can } from '@/config/permissions'
import { getSupabaseAccessToken } from '@/lib/supabase'
import { repositories } from '@/repositories'
import type { UserQuery } from '@/repositories'
import type { EntityStatus, PaginatedResult, Session, User } from '@/types'
import { auditService } from '@/services/audit/auditService'
import { buildWelcomeMessageContent, settingsService } from '@/services/settings/settingsService'
import { validateStrongPassword } from '@/utils/password'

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
  avatarUrl?: string
  instagramUrl?: string
  facebookUrl?: string
  tiktokUrl?: string
}

export interface CreateUserByMasterInput {
  name: string
  email: string
  password: string
  role: 'admin' | 'broker' | 'company'
  phone: string
  city: string
  state: string
  creci?: string
  specialty?: string
  companyName?: string
  cnpj?: string
  planId?: string | null
  status?: EntityStatus
  avatarUrl?: string
  instagramUrl?: string
  facebookUrl?: string
  tiktokUrl?: string
}

async function callAdminUserFunction(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const token = await getSupabaseAccessToken()
  if (!token) {
    throw new Error('Sessão expirada. Faça login novamente.')
  }
  const response = await fetch(`${env.supabaseUrl}/functions/v1/admin-create-user`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.supabaseAnonKey,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown> & { error?: string }
  if (!response.ok) {
    throw new Error(data.error || `Erro ao executar operação administrativa (HTTP ${response.status}).`)
  }
  return data
}

export const userService = {
  async list(query: UserQuery = {}): Promise<PaginatedResult<UserView>> {
    const page = await repositories.users.list(query)
    return { ...page, data: await enrichUsers(page.data) }
  },

  async listScheduledDeletions(): Promise<UserView[]> {
    if (!isSupabaseActive()) return []
    const page = await repositories.users.list({ onlyDeleted: true, pageSize: 200 })
    return enrichUsers(page.data)
  },

  async getById(id: string): Promise<UserView | null> {
    const user = await repositories.users.getById(id)
    if (!user) return null
    const [view] = await enrichUsers([user])
    return view
  },

  async createUserByMaster(input: CreateUserByMasterInput, actor: Session): Promise<User> {
    if (!can(actor.role, 'master.users')) {
      throw new Error('Somente o Administrador Master pode cadastrar novos usuários.')
    }
    if (!['admin', 'broker', 'company'].includes(input.role)) {
      throw new Error('Perfil inválido. Somente Administrador (não master), Corretor ou Imobiliária podem ser criados aqui.')
    }
    const passwordError = validateStrongPassword(input.password)
    if (passwordError) {
      throw new Error(passwordError)
    }

    if (isSupabaseActive()) {
      const res = await callAdminUserFunction({
        action: 'create',
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        password: input.password.trim(),
        role: input.role,
        phone: input.phone.trim(),
        city: input.city.trim(),
        state: input.state.trim().toUpperCase(),
        creci: input.creci?.trim() || undefined,
        specialty: input.specialty?.trim() || undefined,
        companyName: input.companyName?.trim() || undefined,
        cnpj: input.cnpj?.trim() || undefined,
        instagramUrl: input.instagramUrl?.trim() || undefined,
        facebookUrl: input.facebookUrl?.trim() || undefined,
        tiktokUrl: input.tiktokUrl?.trim() || undefined,
        planId: input.planId ?? undefined,
        status: input.status ?? 'active',
      })
      const createdId = String((res.user as { id?: string } | undefined)?.id ?? '')
      let created = createdId ? await repositories.users.getById(createdId) : await repositories.users.findByEmail(input.email)
      if (!created) throw new Error('Usuário criado, mas não foi possível carregar o perfil.')
      if (input.avatarUrl) {
        created = await repositories.users.update(created.id, { avatarUrl: input.avatarUrl })
        if (created.role === 'company' && created.companyId) {
          await repositories.companies.update(created.companyId, { logoUrl: input.avatarUrl }).catch(() => undefined)
        }
      }
      const roleLabel = input.role === 'admin' ? 'administrador (moderação)' : input.role === 'company' ? 'imobiliária' : 'corretor'
      await auditService.log(actor, 'user.create', 'users', `Cadastrou ${roleLabel} ${created.name} (${created.email})`, created.id).catch(() => undefined)
      return created
    }

    let companyId: string | null = null
    if (input.role === 'company' && input.companyName) {
      const comp = await repositories.companies.create({
        name: input.companyName.trim(),
        cnpj: input.cnpj?.trim() || '',
        email: input.email.trim().toLowerCase(),
        phone: input.phone.trim(),
        city: input.city.trim(),
        state: input.state.trim().toUpperCase(),
        address: '',
        status: 'active',
        planId: input.planId ?? 'plan_empresa',
      })
      companyId = comp.id
    }

    const created = await repositories.users.create({
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone.trim(),
      role: input.role,
      creci: input.creci?.trim() || undefined,
      specialty: input.specialty?.trim() || undefined,
      city: input.city.trim(),
      state: input.state.trim().toUpperCase(),
      companyId,
      planId: input.role === 'broker' ? (input.planId ?? 'plan_free') : null,
      status: input.status ?? 'active',
      password: input.password.trim(),
    })

    if (companyId) {
      await repositories.companies.addMember({ companyId, userId: created.id, role: 'admin' })
    }
    const roleLabel = input.role === 'admin' ? 'administrador (moderação)' : input.role === 'company' ? 'imobiliária' : 'corretor'
    await auditService.log(actor, 'user.create', 'users', `Cadastrou ${roleLabel} ${created.name} (${created.email})`, created.id)
    return created
  },

  async createBroker(input: BrokerInput, actor: Session): Promise<User> {
    if (!can(actor.role, 'master.users')) throw new Error('Você não tem permissão para cadastrar corretores.')
    if (isSupabaseActive()) {
      const res = await callAdminUserFunction({
        action: 'create',
        role: 'broker',
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        password: input.password?.trim() || `Portal#${Math.floor(100000 + Math.random() * 900000)}`,
        phone: input.phone.trim(),
        creci: input.creci,
        specialty: input.specialty,
        city: input.city.trim(),
        state: input.state.trim().toUpperCase(),
        companyId: input.companyId ?? null,
        instagramUrl: input.instagramUrl?.trim() || undefined,
        facebookUrl: input.facebookUrl?.trim() || undefined,
        tiktokUrl: input.tiktokUrl?.trim() || undefined,
        planId: input.planId ?? 'plan_free',
        status: input.status ?? 'active',
      })
      const createdId = String((res.user as { id?: string } | undefined)?.id ?? '')
      let user = createdId ? await repositories.users.getById(createdId) : await repositories.users.findByEmail(input.email)
      if (!user) throw new Error('Corretor criado, mas não foi possível carregar o perfil.')
      if (input.avatarUrl) {
        user = await repositories.users.update(user.id, { avatarUrl: input.avatarUrl })
      }
      await auditService
        .log(
          actor,
          'broker.create',
          'users',
          `Cadastrou o corretor ${user.name}${input.companyId ? ' vinculado a uma imobiliária' : ' (autônomo)'}`,
          user.id,
        )
        .catch(() => undefined)
      return user
    }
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
      avatarUrl: input.avatarUrl,
      instagramUrl: input.instagramUrl,
      facebookUrl: input.facebookUrl,
      tiktokUrl: input.tiktokUrl,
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

    const currentSettings = settingsService.get()
    if (currentSettings.welcomeMessageEnabled !== false) {
      const welcome = buildWelcomeMessageContent(user.name, currentSettings)
      await repositories.adminMessages
        .create({
          title: welcome.title,
          body: welcome.body,
          category: 'comunicado',
          scope: 'individual',
          recipientUserIds: [user.id],
          senderId: actor.userId,
          senderName: welcome.senderName,
        })
        .catch(() => undefined)
      await repositories.notifications
        .create({
          role: 'broker',
          targetUserId: user.id,
          title: welcome.title,
          message: welcome.body,
          type: 'success',
          href: '/corretor/mensagens',
        })
        .catch(() => undefined)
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
    const passwordError = validateStrongPassword(sanitizedPassword)
    if (passwordError) {
      throw new Error(passwordError)
    }
    const target = await repositories.users.getById(id)
    if (!target) throw new Error('Usuário não encontrado.')
    if (isSupabaseActive()) {
      await callAdminUserFunction({
        action: 'reset_password',
        userId: id,
        newPassword: sanitizedPassword,
      })
      await auditService
        .log(
          actor,
          'user.password_reset',
          'users',
          `Redefiniu a senha de acesso de ${target.name} (${target.email})`,
          id,
        )
        .catch(() => undefined)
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

  async remove(id: string, actor: Session): Promise<{ purgeAfter?: string }> {
    if (!can(actor.role, 'master.users')) throw new Error('Você não tem permissão para excluir usuários.')
    if (actor.userId === id) throw new Error('Você não pode excluir a sua própria conta.')
    const target = await repositories.users.getById(id)
    if (!target) throw new Error('Usuário não encontrado.')
    let purgeAfter: string | undefined
    if (isSupabaseActive()) {
      const res = await callAdminUserFunction({ action: 'delete_user', userId: id })
      if (typeof res.purgeAfter === 'string') purgeAfter = res.purgeAfter
    } else {
      await repositories.users.remove(id)
    }
    await auditService
      .log(
        actor,
        'user.delete',
        'users',
        `Excluiu o usuário ${target.name} (${target.email}) do Auth e agendou limpeza total de todos os dados em 5 dias`,
        id,
      )
      .catch(() => undefined)
    return { purgeAfter }
  },

  async purgeNow(id: string, actor: Session): Promise<void> {
    if (!can(actor.role, 'master.users')) throw new Error('Você não tem permissão para purgar dados de usuários.')
    if (actor.userId === id) throw new Error('Você não pode excluir a sua própria conta.')
    const target = await repositories.users.getById(id)
    if (isSupabaseActive()) {
      await callAdminUserFunction({ action: 'purge_user_now', userId: id })
    } else if (target) {
      await repositories.users.remove(id)
    }
    if (target) {
      await auditService
        .log(actor, 'user.purge', 'users', `Excluiu definitivamente todos os dados vinculados a ${target.name} (${target.email})`, id)
        .catch(() => undefined)
    }
  },

  async updateProfile(
    id: string,
    data: Partial<
      Pick<
        User,
        'name' | 'phone' | 'city' | 'state' | 'bio' | 'specialty' | 'creci' | 'avatarUrl' | 'instagramUrl' | 'facebookUrl' | 'tiktokUrl'
      >
    >,
    actor: Session,
  ): Promise<User> {
    const updated = await repositories.users.update(id, data)
    await auditService.log(actor, 'profile.update', 'profiles', 'Atualizou os dados do perfil', id)
    return updated
  },
}
