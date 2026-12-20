import { getReferenceDate } from '@/config/app'
import { env, isSupabaseActive, isSupabaseConfigured } from '@/config/env'
import { getSupabaseClient } from '@/lib/supabase'
import { repositories } from '@/repositories'
import type { AuthCredentials, Session, SignUpPayload, Subscription, User } from '@/types'
import { auditService } from '@/services/audit/auditService'
import { buildWelcomeMessageContent, settingsService } from '@/services/settings/settingsService'
import { validateStrongPassword } from '@/utils/password'

const SESSION_KEY = `${env.storagePrefix}:session:v1`

function persistSession(session: Session | null): void {
  try {
    if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else window.localStorage.removeItem(SESSION_KEY)
  } catch {
    // Sem armazenamento disponível: sessão válida apenas em memória.
  }
}

function buildSession(user: User, provider: Session['provider'] = isSupabaseActive() ? 'supabase' : 'demo'): Session {
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    companyId: user.companyId ?? null,
    loggedAt: new Date().toISOString(),
    provider,
  }
}

function addDays(date: Date, days: number): string {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d.toISOString()
}

async function resolveSupabaseProfile(authUserId: string, email?: string | null): Promise<User | null> {
  const byId = await repositories.users.getById(authUserId)
  if (byId) return byId
  if (email) {
    const byEmail = await repositories.users.findByEmail(email)
    if (byEmail) {
      // Vincula perfil pré-cadastrado pelo administrador ao auth_user_id do Supabase Auth
      await getSupabaseClient()
        .from('users')
        .update({ auth_user_id: authUserId })
        .eq('id', byEmail.id)
        .then(() => undefined)
      return byEmail
    }
  }
  return null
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

  /**
   * Restaura a sessão atual (Supabase Auth em produção ou localStorage no modo demo).
   */
  async restoreSession(): Promise<{ session: Session; user: User } | null> {
    if (env.dataProvider === 'supabase') {
      if (!isSupabaseConfigured()) {
        persistSession(null)
        return null
      }
      const sb = getSupabaseClient()
      // Valida o JWT diretamente nos servidores do Supabase Auth (impede forjar sessão no localStorage)
      const { data, error } = await sb.auth.getUser()
      if (error || !data.user) {
        persistSession(null)
        return null
      }
      const profile = await resolveSupabaseProfile(data.user.id, data.user.email)
      if (!profile || profile.status !== 'active') {
        await sb.auth.signOut().catch(() => undefined)
        persistSession(null)
        return null
      }
      const session = buildSession(profile, 'supabase')
      persistSession(session)
      return { session, user: profile }
    }

    const stored = this.getSession()
    if (!stored) return null
    const found = await repositories.users.getById(stored.userId)
    if (!found || found.status === 'suspended') {
      persistSession(null)
      return null
    }
    return { session: stored, user: found }
  },

  /** Autenticação via Supabase Auth (produção) ou contas fictícias (apenas modo demo local). */
  async login(credentials: AuthCredentials): Promise<Session> {
    const email = credentials.email.trim().toLowerCase()

    if (env.dataProvider === 'supabase') {
      if (!isSupabaseConfigured()) {
        throw new Error('Autenticação temporariamente indisponível. Configure as variáveis do Supabase no servidor.')
      }
      const sb = getSupabaseClient()
      const { data, error } = await sb.auth.signInWithPassword({
        email,
        password: credentials.password,
        options: credentials.captchaToken ? { captchaToken: credentials.captchaToken } : undefined,
      })
      if (error || !data.user) {
        throw new Error(error?.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : (error?.message || 'Não foi possível entrar.'))
      }

      const user = await resolveSupabaseProfile(data.user.id, data.user.email)
      if (!user) {
        await sb.auth.signOut().catch(() => undefined)
        throw new Error('Acesso negado: conta não autorizada no sistema.')
      }
      if (user.status !== 'active') {
        await sb.auth.signOut().catch(() => undefined)
        throw new Error('Esta conta está suspensa ou pendente. Fale com o administrador da plataforma.')
      }

      const session = buildSession(user, 'supabase')
      persistSession(session)
      await repositories.users.update(user.id, { lastAccessAt: new Date().toISOString() }).catch(() => undefined)
      await auditService.log(session, 'auth.login', 'sessions', 'Acesso realizado com sucesso').catch(() => undefined)
      return session
    }

    const user = await repositories.users.findByEmail(email)
    if (!user) throw new Error('E-mail não encontrado. Use uma das contas de demonstração.')
    if (user.password !== credentials.password) throw new Error('Senha incorreta. No modo demonstração use: demo1234')
    if (user.status === 'suspended') {
      throw new Error('Esta conta está suspensa. Fale com o administrador da plataforma.')
    }
    const session = buildSession(user, 'demo')
    persistSession(session)
    await repositories.users.update(user.id, { lastAccessAt: new Date().toISOString() }).catch(() => undefined)
    await auditService.log(session, 'auth.login', 'sessions', 'Acesso realizado com sucesso')
    return session
  },

  /** Acesso rápido pelos cartões de demonstração da tela de login (apenas modo demo local). */
  async loginAs(userId: string): Promise<Session> {
    if (!env.isDemo || env.dataProvider === 'supabase') {
      throw new Error('O acesso rápido de demonstração está desativado neste ambiente.')
    }
    const user = await repositories.users.getById(userId)
    if (!user) throw new Error('Conta de demonstração não encontrada.')
    if (user.status === 'suspended') throw new Error('Conta suspensa não pode acessar a plataforma.')
    const session = buildSession(user, 'demo')
    persistSession(session)
    await repositories.users.update(user.id, { lastAccessAt: new Date().toISOString() }).catch(() => undefined)
    await auditService.log(session, 'auth.login', 'sessions', 'Acesso realizado via conta de demonstração')
    return session
  },

  /**
   * Cadastro público (corretor ou imobiliária).
   * Respeita `platform_settings.allowPublicSignup` (bloqueado quando desativado pelo Master).
   */
  async signUp(payload: SignUpPayload): Promise<Session> {
    const email = payload.email.trim().toLowerCase()
    const passwordError = validateStrongPassword(payload.password)
    if (passwordError) {
      throw new Error(passwordError)
    }
    const currentSettings = env.dataProvider === 'supabase' && isSupabaseConfigured()
      ? await settingsService.hydrateFromRemote()
      : settingsService.get()
    if (!currentSettings.allowPublicSignup) {
      throw new Error('O cadastro público está desativado. Solicite acesso ao administrador.')
    }

    if (env.dataProvider === 'supabase') {
      if (!isSupabaseConfigured()) {
        throw new Error('Cadastro indisponível no momento.')
      }

      // Usa a Edge Function `public-signup` para criar o usuário já confirmado (sem erro de limite de e-mail SMTP)
      const response = await fetch(`${env.supabaseUrl}/functions/v1/public-signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: env.supabaseAnonKey,
        },
        body: JSON.stringify({
          name: payload.name,
          email,
          phone: payload.phone,
          password: payload.password,
          role: payload.role,
          city: payload.city,
          state: payload.state,
          companyName: payload.companyName,
          cnpj: payload.cnpj,
          planId: payload.planId,
          instagramUrl: payload.instagramUrl,
          facebookUrl: payload.facebookUrl,
          tiktokUrl: payload.tiktokUrl,
          captchaToken: payload.captchaToken,
          'cf-turnstile-response': payload.captchaToken,
        }),
      })

      const result = (await response.json().catch(() => ({}))) as { ok?: boolean; userId?: string; error?: string }
      if (!response.ok || !result.ok) {
        throw new Error(result.error || 'Não foi possível concluir o cadastro.')
      }

      // Autentica imediatamente o novo usuário recém-criado.
      // Se o Supabase Auth estiver com CAPTCHA obrigatório no login (token de uso único já consumido no cadastro),
      // sinaliza para a tela de login permitir a entrada imediata com um novo token Turnstile.
      try {
        const session = await this.login({ email, password: payload.password })
        await auditService
          .log(session, 'auth.signup', 'users', `Criou conta como ${payload.role === 'company' ? 'imobiliária' : 'corretor'}`, session.userId)
          .catch(() => undefined)
        return session
      } catch (loginErr) {
        const msg = loginErr instanceof Error ? loginErr.message.toLowerCase() : ''
        if (msg.includes('captcha')) {
          throw new Error('SIGNUP_OK_LOGIN_REQUIRED')
        }
        throw loginErr
      }
    }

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
        instagramUrl: payload.instagramUrl,
        facebookUrl: payload.facebookUrl,
        tiktokUrl: payload.tiktokUrl,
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
      instagramUrl: payload.instagramUrl,
      facebookUrl: payload.facebookUrl,
      tiktokUrl: payload.tiktokUrl,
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
        renewsAt: addDays(getReferenceDate(), status === 'trial' ? trialDays : 30),
        amount: plan.priceMonthly,
      })
    }

    if (currentSettings.welcomeMessageEnabled !== false) {
      const welcome = buildWelcomeMessageContent(user.name, currentSettings)
      await repositories.adminMessages
        .create({
          title: welcome.title,
          body: welcome.body,
          category: 'comunicado',
          scope: 'individual',
          recipientUserIds: [user.id],
          senderId: 'system',
          senderName: welcome.senderName,
        })
        .catch(() => undefined)
      await repositories.notifications
        .create({
          role: payload.role,
          targetUserId: user.id,
          title: welcome.title,
          message: welcome.body,
          type: 'success',
          href: payload.role === 'company' ? '/imobiliaria/mensagens' : '/corretor/mensagens',
        })
        .catch(() => undefined)
    }

    const session = buildSession(user, 'demo')
    persistSession(session)
    await auditService.log(session, 'auth.signup', 'users', `Criou conta como ${payload.role === 'company' ? 'imobiliária' : 'corretor'}`, user.id)
    return session
  },

  async logout(): Promise<void> {
    if (isSupabaseActive()) {
      await getSupabaseClient().auth.signOut().catch(() => undefined)
    }
    persistSession(null)
  },
}
