import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  ArrowRight,
  BuildingComplex,
  Camera,
  ChartColumn,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react'
import { Logo, LogoMark } from '@/components/brand/Logo'
import { PwaInstallButton } from '@/components/pwa/PwaInstallButton'
import { TurnstileWidget } from '@/components/security/TurnstileWidget'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Field'
import { PasswordRequirements } from '@/components/ui/PasswordRequirements'
import { ROLE_HOME, ROLE_LABELS, BRAZILIAN_STATES } from '@/config/app'
import { env, isTurnstileEnabled } from '@/config/env'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { companyService } from '@/services/companies/companyService'
import { settingsService } from '@/services/settings/settingsService'
import { storageService } from '@/services/storage/storageService'
import { userService } from '@/services/users/userService'
import { cn } from '@/utils/cn'
import { formatCurrency } from '@/utils/format'
import { strongPasswordSchema } from '@/utils/password'
import { applySeoMeta } from '@/utils/seo'

const DEMO_ACCOUNTS = [
  {
    id: 'usr_master',
    role: 'master' as const,
    name: 'Rafael Moura',
    email: 'admin@sistemafr.com.br',
    description: 'Acesso total à administração da plataforma',
    icon: ShieldCheck,
    tone: 'bg-navy-900 text-white',
  },
  {
    id: 'usr_b1',
    role: 'broker' as const,
    name: 'Ana Beatriz Souza',
    email: 'ana.souza@litoralprime.com.br',
    description: 'Busca avançada, favoritos e assinatura',
    icon: UserCheck,
    tone: 'bg-accent-500 text-white',
  },
  {
    id: 'usr_c1',
    role: 'company' as const,
    name: 'Patrícia Nogueira',
    email: 'patricia@litoralprime.com.br',
    description: 'Equipe, carteira de imóveis e importação',
    icon: BuildingComplex,
    tone: 'bg-emerald-600 text-white',
  },
]

const FEATURES = [
  { icon: Search, title: 'Pesquisa avançada', text: 'Filtre por cidade, bairro, preço, metragem, construtora e empreendimento.' },
  { icon: Heart, title: 'Favoritos e histórico', text: 'Organize oportunidades e retome buscas anteriores em um clique.' },
  { icon: MessageCircle, title: 'Compartilhamento no WhatsApp', text: 'Envie a ficha completa do imóvel para o cliente na hora.' },
  { icon: ChartColumn, title: 'Gestão completa', text: 'Equipe, carteira, importação de planilhas, assinaturas e relatórios.' },
]

const loginSchema = z.object({
  email: z.string().min(1, 'Informe seu e-mail').email('E-mail inválido'),
  password: z.string().min(1, 'Informe sua senha'),
})

const signupSchema = z
  .object({
    role: z.enum(['broker', 'company']),
    name: z.string().trim().min(3, 'Informe seu nome completo'),
    email: z.string().min(1, 'Informe seu e-mail').email('E-mail inválido'),
    phone: z.string().trim().min(10, 'Informe um telefone com DDD'),
    city: z.string().trim().min(2, 'Informe a cidade'),
    state: z.string().length(2, 'Selecione o estado'),
    password: strongPasswordSchema,
    companyName: z.string(),
    cnpj: z.string(),
    planId: z.string().min(1, 'Selecione um plano'),
    instagramUrl: z.string().trim().max(300, 'Link muito longo'),
    facebookUrl: z.string().trim().max(300, 'Link muito longo'),
    tiktokUrl: z.string().trim().max(300, 'Link muito longo'),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'company') {
      if (data.companyName.trim().length < 3) ctx.addIssue({ code: 'custom', path: ['companyName'], message: 'Informe o nome da imobiliária' })
      if (data.cnpj.replace(/\D/g, '').length !== 14) ctx.addIssue({ code: 'custom', path: ['cnpj'], message: 'Informe um CNPJ válido com 14 dígitos' })
    }
  })

type LoginValues = z.infer<typeof loginSchema>
type SignupValues = z.infer<typeof signupSchema>

export function LoginPage() {
  const { session, user, login, loginAs, signUp, refreshUser } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const wantsSignup = searchParams.get('modo') === 'cadastro' || searchParams.get('cadastro') === '1'
  const queryRole = searchParams.get('perfil') === 'company' ? 'company' : 'broker'
  const queryPlanId = searchParams.get('plano') || ''
  const [allowPublicSignup, setAllowPublicSignup] = useState(() => settingsService.get().allowPublicSignup)
  const [mode, setMode] = useState<'login' | 'signup'>(() => (wantsSignup && settingsService.get().allowPublicSignup ? 'signup' : 'login'))
  const [showPassword, setShowPassword] = useState(false)
  const [pendingDemo, setPendingDemo] = useState<string | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [loginCaptchaToken, setLoginCaptchaToken] = useState('')
  const [loginCaptchaReset, setLoginCaptchaReset] = useState(0)
  const [signupCaptchaToken, setSignupCaptchaToken] = useState('')
  const [signupCaptchaReset, setSignupCaptchaReset] = useState(0)
  const signupPhotoInputRef = useRef<HTMLInputElement | null>(null)
  const turnstileOn = isTurnstileEnabled()

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview)
    }
  }, [avatarPreview])

  const handleSelectSignupPhoto = (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.warning('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).')
      return
    }
    if (avatarPreview) URL.revokeObjectURL(avatarPreview)
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
  }

  const clearSignupPhoto = () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview)
    setAvatarFile(null)
    setAvatarPreview(null)
  }

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next)
    if (next === 'signup') {
      setSearchParams({ modo: 'cadastro' }, { replace: true })
    } else if (searchParams.has('modo') || searchParams.has('cadastro')) {
      setSearchParams({}, { replace: true })
    }
  }

  useEffect(() => {
    const sync = () => {
      const allowed = settingsService.get().allowPublicSignup
      setAllowPublicSignup(allowed)
      if (!allowed) {
        setMode('login')
      } else if (wantsSignup) {
        setMode('signup')
      }
    }
    const unsub = settingsService.subscribe(sync)
    void settingsService.hydrateFromRemote().then(sync)
    return unsub
  }, [wantsSignup])

  const { data: plans } = useQuery(() => repositories.plans.list({ status: 'active' }), [])

  const loginForm = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })
  const signupForm = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      role: queryRole,
      name: '',
      email: '',
      phone: '',
      city: '',
      state: 'SC',
      password: '',
      companyName: '',
      cnpj: '',
      planId: queryPlanId || (queryRole === 'company' ? 'plan_empresa' : 'plan_free'),
      instagramUrl: '',
      facebookUrl: '',
      tiktokUrl: '',
    },
  })

  const signupRole = signupForm.watch('role')
  const selectedPlanId = signupForm.watch('planId')
  const signupPassword = signupForm.watch('password')

  useEffect(() => {
    return applySeoMeta({
      title: mode === 'signup' ? 'Cadastro de Corretores e Imobiliárias | Portal Litorâneo' : 'Acesso | Portal Litorâneo',
      description: 'Acesse sua conta ou cadastre-se como corretor ou imobiliária parceira no Portal Litorâneo.',
      robots: 'noindex, nofollow',
    })
  }, [mode])

  useEffect(() => {
    if (mode === 'signup') {
      const eligible = (plans ?? []).filter((p) =>
        signupRole === 'company' ? p.id !== 'plan_free' : p.id === 'plan_free' || p.id === 'plan_pro',
      )
      const currentPlan = signupForm.getValues('planId')
      const matchesCurrent = eligible.some((p) => p.id === currentPlan)
      if (!matchesCurrent) {
        const companyDefault = eligible.some((p) => p.id === 'plan_empresa') ? 'plan_empresa' : (eligible[0]?.id ?? 'plan_pro')
        const brokerDefault = eligible.some((p) => p.id === 'plan_free') ? 'plan_free' : (eligible[0]?.id ?? 'plan_free')
        signupForm.setValue('planId', signupRole === 'company' ? companyDefault : brokerDefault)
      }
      signupForm.clearErrors('planId')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signupRole, mode, plans])

  const hasValidSession = Boolean(
    session && user && user.status === 'active' && (env.dataProvider !== 'supabase' || session.provider === 'supabase'),
  )
  if (hasValidSession && user) return <Navigate to={ROLE_HOME[user.role]} replace />

  const onLogin = loginForm.handleSubmit(async (values) => {
    if (turnstileOn && !loginCaptchaToken) {
      toast.warning('Complete a verificação de segurança (Cloudflare Turnstile) antes de entrar.')
      return
    }
    try {
      const next = await login({ ...values, captchaToken: loginCaptchaToken || undefined })
      toast.success(`Bem-vindo(a), ${next.name.split(' ')[0]}!`)
      navigate(ROLE_HOME[next.role], { replace: true })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível entrar.')
      if (turnstileOn) setLoginCaptchaReset((n) => n + 1)
    }
  })

  const onDemo = async (userId: string) => {
    setPendingDemo(userId)
    try {
      const next = await loginAs(userId)
      toast.success(`Você entrou como ${ROLE_LABELS[next.role]}: ${next.name}.`)
      navigate(ROLE_HOME[next.role], { replace: true })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível entrar com a conta de demonstração.')
    } finally {
      setPendingDemo(null)
    }
  }

  const onSignup = signupForm.handleSubmit(async (values) => {
    if (turnstileOn && !signupCaptchaToken) {
      toast.warning('Complete a verificação de segurança (Cloudflare Turnstile) antes de criar sua conta.')
      return
    }
    try {
      const next = await signUp({
        name: values.name,
        email: values.email,
        phone: values.phone,
        password: values.password,
        role: values.role,
        city: values.city,
        state: values.state,
        companyName: values.role === 'company' ? values.companyName : undefined,
        cnpj: values.role === 'company' ? values.cnpj : undefined,
        planId: values.planId,
        instagramUrl: values.instagramUrl.trim() || undefined,
        facebookUrl: values.facebookUrl.trim() || undefined,
        tiktokUrl: values.tiktokUrl.trim() || undefined,
        captchaToken: signupCaptchaToken || undefined,
      })

      if (avatarFile) {
        try {
          const uploaded = await storageService.uploadImage(avatarFile, {
            folder: values.role === 'company' ? 'companies' : 'avatars',
            maxDimension: 400,
            maxBytes: 45_000,
            ownerId: next.userId,
          })
          await userService.updateProfile(next.userId, { avatarUrl: uploaded.url }, next)
          if (next.role === 'company' && next.companyId) {
            await companyService.update(next.companyId, { logoUrl: uploaded.url }, next).catch(() => undefined)
          }
          await refreshUser()
        } catch {
          toast.info('Conta criada! Você pode enviar sua foto depois em Meu perfil.')
        }
      }

      toast.success('Conta criada com sucesso! Sua assinatura já está configurada.')
      navigate(ROLE_HOME[next.role], { replace: true })
    } catch (error) {
      if (error instanceof Error && error.message === 'SIGNUP_OK_LOGIN_REQUIRED') {
        toast.success('Conta criada com sucesso! Confirme a verificação abaixo para fazer login.')
        loginForm.setValue('email', values.email.trim().toLowerCase())
        loginForm.setValue('password', '')
        switchMode('login')
        setLoginCaptchaReset((n) => n + 1)
        return
      }
      toast.error(error instanceof Error ? error.message : 'Não foi possível criar a conta.')
      if (turnstileOn) setSignupCaptchaReset((n) => n + 1)
    }
  })

  const eligiblePlans = (plans ?? []).filter((p) =>
    signupRole === 'company' ? p.id !== 'plan_free' : p.id === 'plan_free' || p.id === 'plan_pro',
  )
  const planOptions = eligiblePlans.map((p) => ({
    value: p.id,
    label: `${p.name} — ${p.priceMonthly === 0 ? 'grátis' : `${formatCurrency(p.priceMonthly, true)}/mês`}${p.trialDays > 0 && p.priceMonthly > 0 ? ` · ${p.trialDays} dias grátis` : ''}`,
  }))
  const selectedPlan = eligiblePlans.find((p) => p.id === selectedPlanId) ?? eligiblePlans[0] ?? null

  return (
    <div className="flex min-h-screen bg-white">
      {/* Painel de marca */}
      <aside className="relative hidden w-[46%] max-w-[640px] flex-col justify-between overflow-hidden bg-navy-900 p-10 text-white lg:flex xl:p-14">
        <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full bg-accent-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 h-[420px] w-[420px] rounded-full bg-navy-500/30 blur-3xl" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '22px 22px' }}
        />

        <div className="relative">
          <Logo onDark size="lg" to="/login" />
        </div>

        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold tracking-[0.12em] text-accent-300 uppercase ring-1 ring-white/10 ring-inset">
            <Sparkles className="h-3.5 w-3.5" />
            Plataforma imobiliária SaaS
          </span>
          <h1 className="mt-5 font-display text-4xl leading-[1.12] font-extrabold xl:text-[44px]">
            Imóveis na palma
            <br />
            da <span className="text-accent-400">sua mão.</span>
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-navy-100/80">
            Centralize lançamentos, carteiras de imobiliárias e corretores em um só lugar. Encontre, favorite e compartilhe o imóvel ideal com seus
            clientes em segundos.
          </p>

          <ul className="mt-8 space-y-4">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-accent-400 ring-1 ring-white/10 ring-inset">
                  <f.icon className="h-4.5 w-4.5" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-white">{f.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-navy-100/70">{f.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
          {[
            { value: '3', label: 'Perfis de acesso' },
            { value: '4', label: 'Planos comerciais' },
            { value: '100%', label: env.isDemo ? 'Dados de demonstração' : 'Plataforma em nuvem' },
          ].map((s) => (
            <div key={s.label}>
              <p className="font-display text-2xl font-extrabold text-white">{s.value}</p>
              <p className="mt-0.5 text-[11px] font-medium text-navy-200/80">{s.label}</p>
            </div>
          ))}
        </div>
      </aside>

      {/* Área do formulário */}
      <main className="flex flex-1 flex-col overflow-y-auto">
        <div className="flex items-center justify-between gap-2 px-5 py-5 sm:px-8 lg:justify-end">
          <div className="lg:hidden">
            <Logo size="sm" to="/login" />
          </div>
          <div className="flex items-center gap-2">
            <PwaInstallButton variant="button" label="Instalar app" />
            {env.isDemo && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-50 px-3 py-1.5 text-[11px] font-bold text-accent-700 ring-1 ring-accent-200 ring-inset">
                <Sparkles className="h-3.5 w-3.5" />
                Ambiente de demonstração
              </span>
            )}
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-5 pb-10 sm:px-8">
          {allowPublicSignup ? (
            <div className="mb-6 flex rounded-xl bg-slate-100 p-1">
              {(['login', 'signup'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => switchMode(m)}
                  className={cn(
                    'flex-1 rounded-lg py-2.5 text-sm font-semibold transition',
                    mode === m ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-navy-800',
                  )}
                >
                  {m === 'login' ? 'Entrar' : 'Criar conta'}
                </button>
              ))}
            </div>
          ) : (
            <div className="mb-6 flex items-center gap-2.5 rounded-xl border border-navy-100 bg-navy-50/70 px-3.5 py-2.5 text-xs font-medium text-navy-800">
              <ShieldCheck className="h-4 w-4 shrink-0 text-navy-700" />
              <span>Acesso restrito a administradores e contas autorizadas.</span>
            </div>
          )}

          {mode === 'login' || !allowPublicSignup ? (
            <>
              <div className="mb-6">
                <h2 className="font-display text-[26px] font-extrabold text-navy-900">Acesse sua conta</h2>
                <p className="mt-1.5 text-sm text-slate-500">
                  {env.isDemo
                    ? 'Entre com suas credenciais ou use uma conta de demonstração.'
                    : 'Entre com seu e-mail e senha cadastrados.'}
                </p>
              </div>

              <form onSubmit={onLogin} className="space-y-4" noValidate>
                <Input
                  label="E-mail"
                  type="email"
                  autoComplete="email"
                  placeholder="voce@empresa.com.br"
                  error={loginForm.formState.errors.email?.message}
                  {...loginForm.register('email')}
                />
                <Input
                  label="Senha"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Sua senha"
                  error={loginForm.formState.errors.password?.message}
                  rightSlot={
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:text-navy-800"
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                  {...loginForm.register('password')}
                />
                {turnstileOn && (
                  <TurnstileWidget
                    siteKey={env.turnstileSiteKey}
                    action="login"
                    resetKey={loginCaptchaReset}
                    onTokenChange={setLoginCaptchaToken}
                    className="pt-1"
                  />
                )}
                <Button type="submit" variant="accent" size="lg" className="w-full" loading={loginForm.formState.isSubmitting} rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Entrar na plataforma
                </Button>
                {env.isDemo && (
                  <p className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
                    <KeyRound className="h-3.5 w-3.5" />
                    Senha das contas de demonstração: <strong className="font-semibold text-slate-600">demo1234</strong>
                  </p>
                )}
              </form>

              {allowPublicSignup && (
                <div className="mt-6 rounded-2xl border border-accent-200/80 bg-accent-50/45 p-4">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-500 text-white shadow-sm">
                      <BuildingComplex className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-navy-900">É corretor ou imobiliária?</p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        Cadastre-se agora no Portal Litorâneo, escolha o plano ideal para a sua operação (incluindo plano gratuito para corretores e teste grátis nos planos pagos) e comece a anunciar seus imóveis.
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => switchMode('signup')}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-600 transition hover:text-accent-700 hover:underline"
                        >
                          Cadastre-se aqui
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                        <span className="text-slate-300">·</span>
                        <Link
                          to="/planos"
                          className="text-xs font-semibold text-navy-800 transition hover:text-accent-600 hover:underline"
                        >
                          Ver planos e valores
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <PwaInstallButton variant="card" className="mt-4" />

              {env.isDemo && (
                <>
                  <div className="my-6 flex items-center gap-3">
                    <span className="h-px flex-1 bg-line" />
                    <span className="text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">Acesso rápido de demonstração</span>
                    <span className="h-px flex-1 bg-line" />
                  </div>

                  <div className="space-y-2.5">
                    {DEMO_ACCOUNTS.map((acc) => (
                      <div key={acc.id} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 transition hover:border-navy-200 hover:shadow-card">
                        <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', acc.tone)}>
                          <acc.icon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900">
                            {ROLE_LABELS[acc.role]}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {acc.name} · {acc.description}
                          </p>
                        </div>
                        <Button variant="outline" size="sm" loading={pendingDemo === acc.id} onClick={() => void onDemo(acc.id)}>
                          Entrar
                        </Button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <div className="mb-5">
                <h2 className="font-display text-[26px] font-extrabold text-navy-900">Crie sua conta</h2>
                <p className="mt-1.5 text-sm text-slate-500">Comece agora. Planos pagos incluem período de teste gratuito.</p>
              </div>

              <form onSubmit={onSignup} className="space-y-4" noValidate>
                <div>
                  <span className="field-label">Você é</span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { value: 'broker', label: 'Corretor', icon: UserCheck },
                        { value: 'company', label: 'Imobiliária', icon: Users },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => signupForm.setValue('role', opt.value)}
                        className={cn(
                          'flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-semibold transition',
                          signupRole === opt.value ? 'border-navy-900 bg-navy-900 text-white shadow-sm' : 'border-line bg-white text-navy-800 hover:border-navy-300',
                        )}
                      >
                        <opt.icon className="h-4.5 w-4.5" />
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Foto de perfil / logotipo opcional */}
                <div className="flex items-center gap-3.5 rounded-xl border border-line bg-slate-50/70 p-3">
                  <input
                    ref={signupPhotoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handleSelectSignupPhoto(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => signupPhotoInputRef.current?.click()}
                    title="Clique para enviar sua foto"
                    className="group relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-navy-200 bg-white text-navy-600 transition hover:border-accent-500"
                  >
                    {avatarPreview ? (
                      <img src={avatarPreview} alt="Prévia da foto" className="h-full w-full object-cover" />
                    ) : (
                      <Camera className="h-5 w-5 text-slate-400 transition group-hover:text-accent-500" />
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-navy-950/45 text-white opacity-0 transition group-hover:opacity-100">
                      <Camera className="h-4 w-4" />
                    </span>
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-navy-900">
                      {signupRole === 'company' ? 'Foto ou logotipo (opcional)' : 'Foto de perfil (opcional)'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Clique no ícone ao lado para enviar uma foto agora ou adicione depois no seu perfil.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => signupPhotoInputRef.current?.click()}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-navy-800 transition hover:border-navy-300 hover:bg-navy-50"
                      >
                        <Camera className="h-3 w-3" />
                        {avatarPreview ? 'Trocar foto' : 'Escolher foto'}
                      </button>
                      {avatarPreview && (
                        <button
                          type="button"
                          onClick={clearSignupPhoto}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-600 transition hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          Remover
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <Input label="Nome completo" required placeholder="Seu nome" error={signupForm.formState.errors.name?.message} {...signupForm.register('name')} />
                {signupRole === 'company' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input label="Nome da imobiliária" required placeholder="Ex.: Litoral Prime Imobiliária" error={signupForm.formState.errors.companyName?.message} {...signupForm.register('companyName')} />
                    <Input label="CNPJ" required placeholder="00.000.000/0000-00" error={signupForm.formState.errors.cnpj?.message} {...signupForm.register('cnpj')} />
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="E-mail" type="email" required placeholder="voce@email.com" error={signupForm.formState.errors.email?.message} {...signupForm.register('email')} />
                  <Input label="Telefone / WhatsApp" required placeholder="(47) 99999-0000" error={signupForm.formState.errors.phone?.message} {...signupForm.register('phone')} />
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Input label="Cidade" required className="sm:col-span-2" placeholder="Ex.: Balneário Camboriú" error={signupForm.formState.errors.city?.message} {...signupForm.register('city')} />
                  <Select label="Estado" required options={BRAZILIAN_STATES.map((uf) => ({ value: uf, label: uf }))} error={signupForm.formState.errors.state?.message} {...signupForm.register('state')} />
                </div>

                <div className="rounded-xl border border-line bg-slate-50/70 p-3.5">
                  <p className="text-xs font-bold text-navy-900">Redes sociais (opcional)</p>
                  <p className="mt-0.5 mb-3 text-[11px] text-slate-500">
                    Informe seus links ou @usuário para exibir ao lado do botão de WhatsApp nos seus imóveis.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input label="Instagram" placeholder="@seuinstagram" error={signupForm.formState.errors.instagramUrl?.message} {...signupForm.register('instagramUrl')} />
                    <Input label="Facebook" placeholder="facebook.com/sua..." error={signupForm.formState.errors.facebookUrl?.message} {...signupForm.register('facebookUrl')} />
                    <Input label="TikTok" placeholder="@seutiktok" error={signupForm.formState.errors.tiktokUrl?.message} {...signupForm.register('tiktokUrl')} />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Senha"
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Ex.: Senha@123"
                    error={signupForm.formState.errors.password?.message}
                    rightSlot={
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:text-navy-800"
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    }
                    {...signupForm.register('password')}
                  />
                  <Select label="Plano" required options={planOptions} error={signupForm.formState.errors.planId?.message} {...signupForm.register('planId')} />
                </div>

                <PasswordRequirements password={signupPassword ?? ''} />

                {selectedPlan && (
                  <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-3.5 text-xs text-slate-600">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-navy-900">Plano {selectedPlan.name}</span>
                      <span className="font-bold text-accent-600">
                        {selectedPlan.priceMonthly === 0
                          ? 'Gratuito'
                          : `${formatCurrency(selectedPlan.priceMonthly, true)}/mês`}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Até <strong className="text-navy-800">{selectedPlan.propertyLimit.toLocaleString('pt-BR')} imóveis</strong> ·{' '}
                      <strong className="text-navy-800">{selectedPlan.photoLimit} fotos</strong> por imóvel
                      {selectedPlan.users > 1 ? ` · até ${selectedPlan.users} corretores` : ''}
                      {selectedPlan.trialDays > 0 && selectedPlan.priceMonthly > 0
                        ? ` · ${selectedPlan.trialDays} dias de teste grátis`
                        : ''}
                    </p>
                  </div>
                )}

                {turnstileOn && (
                  <TurnstileWidget
                    siteKey={env.turnstileSiteKey}
                    action="signup"
                    resetKey={signupCaptchaReset}
                    onTokenChange={setSignupCaptchaToken}
                    className="pt-1"
                  />
                )}
                <Button type="submit" variant="accent" size="lg" className="w-full" loading={signupForm.formState.isSubmitting} rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Criar minha conta
                </Button>
                <p className="text-center text-xs text-slate-500">
                  Já tem cadastro?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-navy-900 hover:text-accent-600 hover:underline"
                  >
                    Fazer login
                  </button>
                </p>
                <p className="text-center text-[11px] leading-relaxed text-slate-400">
                  {env.isDemo
                    ? 'Ao criar a conta você concorda com os termos de uso. Nenhum pagamento é processado no modo demonstração.'
                    : 'Ao criar a conta você concorda com os termos de uso da plataforma.'}
                </p>
              </form>
            </>
          )}
        </div>

        <footer className="px-5 pb-6 text-center text-[11px] text-slate-400 sm:px-8">
          <span className="inline-flex items-center gap-1.5">
            <LogoMark size={16} /> © 2026 Portal Litorâneo · Seu novo imóvel, pertinho de você!
          </span>
          <span className="mx-1.5">·</span>
          <span>
            Sistema desenvolvido por{' '}
            <a
              href="https://arcdigital.com.br"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-navy-700 transition hover:text-accent-600 hover:underline"
            >
              arcdigital.com.br
            </a>
          </span>
        </footer>
      </main>
    </div>
  )
}
