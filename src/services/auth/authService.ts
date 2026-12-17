import { DEMO_TODAY } from '@/config/app'
import { env } from '@/config/env'
import { repositories } from '@/repositories'
import type { AuthCredentials, Session, SignUpPayload, Subscription, User } from '@/types'
import { auditService } from '@/services/audit/auditService'

const SESSION_KEY = `${env.storagePrefix}:session:v1`

function persistSession(session: Session | null): void {
  try {
    if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else window.localStorage.removeItem(SESSION_KEY)
  } catch {
    // Sem armazenamento disponível: sessão válida apenas em memória.
  }
}

function buildSession(user: User): Session {
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    companyId: user.companyId ?? null,
    loggedAt: new Date().toISOString(),
    provider: 'demo',
  }
}

function addDays(date: Date, days: number): string {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d.toISOString()
}

export const authService = {
  getSession(): Session | null {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY)
      return raw ? (JSON.parse(raw) as Session) : null
    } catch {
      return null
    }
  },

  /** Autenticação demonstrativa: valida e-mail e senha contra os usuários fictícios. */
  async login(credentials: AuthCredentials): Promise<Session> {
    const email = credentials.email.trim().toLowerCase()
    const user = await repositories.users.findByEmail(email)
    if (!user) throw new Error('E-mail não encontrado. Use uma das contas de demonstração.')
    if (user.password !== credentials.password) throw new Error('Senha incorreta. No modo demonstração use: demo1234')
    if (user.status === 'suspended') {
      throw new Error('Esta conta está suspensa. Fale com o administrador da plataforma.')
    }
    const session = buildSession(user)
    persistSession(session)
    await repositories.users.update(user.id, { lastAccessAt: new Date().toISOString() }).catch(() => undefined)
    await auditService.log(session, 'auth.login', 'sessions', 'Acesso realizado com sucesso')
    return session
  },

  /** Acesso rápido pelos cartões de demonstração da tela de login. */
  async loginAs(userId: string): Promise<Session> {
    const user = await repositories.users.getById(userId)
    if (!user) throw new Error('Conta de demonstração não encontrada.')
    if (user.status === 'suspended') throw new Error('Conta suspensa não pode acessar a plataforma.')
    const session = buildSession(user)
    persistSession(session)
    await repositories.users.update(user.id, { lastAccessAt: new Date().toISOString() }).catch(() => undefined)
    await auditService.log(session, 'auth.login', 'sessions', 'Acesso realizado via conta de demonstração')
    return session
  },

  /**
   * Cadastro público (corretor ou imobiliária).
   * Cria o usuário, a empresa (quando imobiliária), a assinatura em teste e já autentica.
   */
  async signUp(payload: SignUpPayload): Promise<Session> {
    const email = payload.email.trim().toLowerCase()
    const existing = await repositories.users.findByEmail(email)
    if (existing) throw new Error('Já existe uma conta com este e-mail.')

    let companyId: string | null = null
    if (payload.role === 'company') {
      if (!payload.companyName || !payload.cnpj) throw new Error('Informe o nome e o CNPJ da imobiliária.')
      const company = await repositories.companies.create({
        name: payload.companyName,
        cnpj: payload.cnpj,
        email,
        phone: payload.phone,
        city: payload.city,
        state: payload.state,
        address: '',
        status: 'active',
        planId: payload.planId ?? 'plan_pro',
      })
      companyId = company.id
    }

    const user = await repositories.users.create({
      name: payload.name,
      email,
      phone: payload.phone,
      role: payload.role,
      companyId,
      city: payload.city,
      state: payload.state,
      status: 'active',
      planId: payload.role === 'broker' ? (payload.planId ?? 'plan_free') : null,
      password: payload.password,
    })

    if (companyId) {
      await repositories.companies.addMember({ companyId, userId: user.id, role: 'admin' })
    }

    const planId = payload.planId ?? (payload.role === 'company' ? 'plan_pro' : 'plan_free')
    const plan = await repositories.plans.getById(planId)
    if (plan) {
      const now = new Date()
      const isPaid = plan.priceMonthly > 0
      const trialDays = plan.trialDays > 0 ? plan.trialDays : 0
      const status: Subscription['status'] = isPaid && trialDays > 0 ? 'trial' : 'active'
      const holderType = payload.role === 'company' ? 'company' : 'user'
      const holderId = payload.role === 'company' ? (companyId as string) : user.id
      await repositories.subscriptions.create({
        planId: plan.id,
        holderType,
        holderId,
        status,
        cycle: 'monthly',
        startedAt: now.toISOString(),
        renewsAt: addDays(DEMO_TODAY, status === 'trial' ? trialDays : 30),
        amount: plan.priceMonthly,
      })
    }

    const session = buildSession(user)
    persistSession(session)
    await auditService.log(session, 'auth.signup', 'users', `Criou conta como ${payload.role === 'company' ? 'imobiliária' : 'corretor'}`, user.id)
    return session
  },

  async logout(): Promise<void> {
    persistSession(null)
  },
}
