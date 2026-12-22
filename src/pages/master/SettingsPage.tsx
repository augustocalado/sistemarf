import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Cloud, Database, ExternalLink, Globe, HardDrive, ImagePlus, LifeBuoy, Mail, RefreshCw, RotateCcw, Save, Settings, ShieldCheck, Smartphone, TriangleExclamationPoint } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button, buttonStyles } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Feedback'
import { Checkbox, Input, Select, Textarea } from '@/components/ui/Field'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader, ProgressBar } from '@/components/ui/Misc'
import { env, isR2Active, isSupabaseActive } from '@/config/env'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { resetDb } from '@/repositories/mock/db'
import { auditService } from '@/services/audit/auditService'
import {
  DEFAULT_LOGO_URL,
  DEFAULT_PWA_ICON_URL,
  settingsService,
  type PlatformSettings,
} from '@/services/settings/settingsService'
import { parseNumberInput } from '@/utils/format'
import { storageService } from '@/services/storage/storageService'
import { formatFileSize } from '@/utils/images'

const schema = z.object({
  platformName: z.string().trim().min(2, 'Informe o nome da plataforma'),
  slogan: z.string().trim().min(3, 'Informe o slogan'),
  supportEmail: z.string().email('E-mail inválido'),
  supportPhone: z.string().trim().min(8, 'Informe o telefone'),
  headquarters: z.string().trim().min(2, 'Informe a cidade e o estado da sede'),
  logoUrl: z.string(),
  pwaIconUrl: z.string(),
  pwaThemeColor: z.string().trim().min(4, 'Informe uma cor hexadecimal'),
  canonicalBaseUrl: z.string().trim().url('Informe uma URL válida (ex.: https://www.portallitoraneo.com.br)'),
  googleSiteVerification: z.string().trim(),
  googleTagId: z.string().trim(),
  metaPixelId: z.string().trim(),
  defaultTrialDays: z.string().refine((v) => {
    const n = parseNumberInput(v)
    return n !== undefined && Number.isInteger(n) && n >= 0 && n <= 90
  }, 'Informe um número inteiro entre 0 e 90'),
  defaultCycle: z.enum(['monthly', 'yearly']),
  timezone: z.string().min(1),
  allowPublicSignup: z.boolean(),
  maintenanceMode: z.boolean(),
  notifyNewSubscriptions: z.boolean(),
  notifyOverdueInvoices: z.boolean(),
  welcomeMessageEnabled: z.boolean(),
  welcomeMessageTitle: z.string().trim().min(3, 'Informe o título da mensagem de boas-vindas'),
  welcomeMessageBody: z.string().trim().min(10, 'Escreva o texto da mensagem de boas-vindas (mín. 10 caracteres)'),
})

type FormValues = z.infer<typeof schema>

function toFormValues(s: PlatformSettings): FormValues {
  return {
    platformName: s.platformName,
    slogan: s.slogan,
    supportEmail: s.supportEmail,
    supportPhone: s.supportPhone,
    headquarters: s.headquarters || 'Praia Grande · SP',
    logoUrl: s.logoUrl || DEFAULT_LOGO_URL,
    pwaIconUrl: s.pwaIconUrl || DEFAULT_PWA_ICON_URL,
    pwaThemeColor: s.pwaThemeColor || '#0b1f3c',
    canonicalBaseUrl: s.canonicalBaseUrl || 'https://www.portallitoraneo.com.br',
    googleSiteVerification: s.googleSiteVerification || '',
    googleTagId: s.googleTagId || '',
    metaPixelId: s.metaPixelId || '',
    defaultTrialDays: String(s.defaultTrialDays),
    defaultCycle: s.defaultCycle,
    timezone: s.timezone,
    allowPublicSignup: s.allowPublicSignup,
    maintenanceMode: s.maintenanceMode,
    notifyNewSubscriptions: s.notifyNewSubscriptions,
    notifyOverdueInvoices: s.notifyOverdueInvoices,
    welcomeMessageEnabled: s.welcomeMessageEnabled,
    welcomeMessageTitle: s.welcomeMessageTitle,
    welcomeMessageBody: s.welcomeMessageBody,
  }
}

export function SettingsPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const [resetOpen, setResetOpen] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [uploadingPwa, setUploadingPwa] = useState(false)
  const logoInputRef = useRef<HTMLInputElement | null>(null)
  const pwaInputRef = useRef<HTMLInputElement | null>(null)

  const {
    data: storageStats,
    loading: loadingStorage,
    error: storageError,
    reload: reloadStorage,
  } = useQuery(() => storageService.getUsageStats(), [])

  const supabaseOnline = isSupabaseActive()
  const r2Online = isR2Active()

  const usagePercent = storageStats
    ? Math.min(100, storageStats.freeTierBytes > 0 ? (storageStats.totalBytes / storageStats.freeTierBytes) * 100 : 0)
    : 0
  const usageTone: 'green' | 'navy' | 'orange' = usagePercent >= 80 ? 'orange' : r2Online ? 'green' : 'navy'

  const storageCategories = storageStats
    ? [
        { label: 'Fotos de imóveis', ...storageStats.byFolder.properties },
        { label: 'Banners patrocinados', ...storageStats.byFolder.banners },
        {
          label: 'Perfis e imobiliárias',
          bytes: storageStats.byFolder.avatars.bytes + storageStats.byFolder.companies.bytes,
          count: storageStats.byFolder.avatars.count + storageStats.byFolder.companies.count,
        },
        { label: 'Identidade visual (logo/PWA)', ...storageStats.byFolder.branding },
        { label: 'Tabelas e arquivos PDF', ...storageStats.byFolder.pdfs },
      ]
    : []

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(settingsService.get()),
  })

  useEffect(() => {
    let active = true
    void settingsService.hydrateFromRemote().then((fresh) => {
      if (active && !isDirty) {
        reset(toFormValues(fresh))
      }
    })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const currentLogo = watch('logoUrl') || DEFAULT_LOGO_URL
  const currentPwaIcon = watch('pwaIconUrl') || DEFAULT_PWA_ICON_URL
  const currentThemeColor = watch('pwaThemeColor') || '#0b1f3c'
  const currentPlatformName = watch('platformName') || 'Portal Litorâneo'

  const handleImageUpload = async (file: File | undefined, kind: 'logo' | 'pwa') => {
    if (!file) return
    if (kind === 'logo') setUploadingLogo(true)
    else setUploadingPwa(true)

    try {
      const uploaded = await storageService.uploadImage(file, {
        folder: 'branding',
        maxDimension: kind === 'logo' ? 900 : 512,
        maxBytes: kind === 'logo' ? 90_000 : 60_000,
        ownerId: session?.userId,
      })
      if (kind === 'logo') {
        setValue('logoUrl', uploaded.url, { shouldDirty: true })
      } else {
        setValue('pwaIconUrl', uploaded.url, { shouldDirty: true })
      }
      toast.success(
        `${kind === 'logo' ? 'Logotipo' : 'Ícone do PWA'} ${uploaded.provider === 'cloudflare_r2' ? 'enviado ao Cloudflare R2' : 'carregado e otimizado'} (${formatFileSize(uploaded.compressedBytes)}). Clique em "Salvar configurações" para aplicar.`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível processar a imagem.')
    } finally {
      if (kind === 'logo') setUploadingLogo(false)
      else setUploadingPwa(false)
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    const current = settingsService.get()
    const next: PlatformSettings = {
      ...current,
      platformName: values.platformName.trim(),
      slogan: values.slogan.trim(),
      supportEmail: values.supportEmail.trim(),
      supportPhone: values.supportPhone.trim(),
      headquarters: values.headquarters.trim(),
      logoUrl: values.logoUrl || DEFAULT_LOGO_URL,
      pwaIconUrl: values.pwaIconUrl || DEFAULT_PWA_ICON_URL,
      pwaThemeColor: values.pwaThemeColor.trim() || '#0b1f3c',
      canonicalBaseUrl: values.canonicalBaseUrl.trim().replace(/\/+$/, ''),
      googleSiteVerification: values.googleSiteVerification.trim(),
      googleTagId: values.googleTagId.trim(),
      metaPixelId: values.metaPixelId.trim(),
      defaultTrialDays: parseNumberInput(values.defaultTrialDays) ?? 14,
      defaultCycle: values.defaultCycle,
      timezone: values.timezone,
      allowPublicSignup: values.allowPublicSignup,
      maintenanceMode: values.maintenanceMode,
      notifyNewSubscriptions: values.notifyNewSubscriptions,
      notifyOverdueInvoices: values.notifyOverdueInvoices,
      welcomeMessageEnabled: values.welcomeMessageEnabled,
      welcomeMessageTitle: values.welcomeMessageTitle.trim(),
      welcomeMessageBody: values.welcomeMessageBody.trim(),
    }
    try {
      const saved = await settingsService.save(next)
      reset(toFormValues(saved))
      setSavedAt(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))
      if (session) {
        await auditService.log(session, 'settings.update', 'settings', 'Atualizou identidade visual, logotipo/PWA e configurações da plataforma').catch(() => undefined)
      }
      toast.success('Configurações, telefone, logotipo e ícone do PWA salvos no banco de dados com sucesso.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar as configurações no banco de dados.')
    }
  })

  const handleReset = async () => {
    if (!session) return
    setResetting(true)
    try {
      resetDb()
      await settingsService.save(settingsService.defaults)
      reset(toFormValues(settingsService.defaults))
      toast.success('Configurações restauradas para o estado padrão.')
      setResetOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível restaurar as configurações.')
    } finally {
      setResetting(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Gestão"
        title="Configurações"
        subtitle="Preferências gerais da plataforma, contatos oficiais, identidade visual, regras de cadastro e integrações sincronizadas no banco de dados."
        actions={
          <Button
            variant="outline"
            leftIcon={<RotateCcw className="h-4 w-4" />}
            onClick={() => {
              reset(toFormValues(settingsService.get()))
              toast.info('Alterações não salvas foram descartadas.')
            }}
            disabled={!isDirty || isSubmitting}
          >
            Descartar alterações
          </Button>
        }
      />

      <form onSubmit={onSubmit} className="grid gap-5 xl:grid-cols-3" noValidate>
        <div className="space-y-5 xl:col-span-2">
          <section className="card p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy-800">
                <Settings className="h-5 w-5" />
              </span>
              <div>
                <h2 className="section-title">Identidade e suporte</h2>
                <p className="text-xs text-slate-500">Informações exibidas na plataforma e nos canais de atendimento.</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Nome da plataforma" required error={errors.platformName?.message} {...register('platformName')} />
              <Input label="Slogan" required error={errors.slogan?.message} {...register('slogan')} />
              <Input label="E-mail de suporte" type="email" required error={errors.supportEmail?.message} {...register('supportEmail')} />
              <Input label="Telefone de suporte" required error={errors.supportPhone?.message} {...register('supportPhone')} />
              <Input
                label="Sede operacional (exibida na página Contato)"
                required
                placeholder="Ex.: Praia Grande · SP"
                error={errors.headquarters?.message}
                {...register('headquarters')}
              />
            </div>
          </section>

          <section className="card p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                <Smartphone className="h-5 w-5" />
              </span>
              <div>
                <h2 className="section-title">Logotipo do Portal e Ícone do PWA</h2>
                <p className="text-xs text-slate-500">
                  Troque o logotipo principal (cabeçalho, menu lateral, rodapé e login) e o ícone do aplicativo PWA instalado no celular.
                </p>
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-line bg-surface/60 p-4">
                <p className="text-xs font-bold tracking-wide text-navy-900 uppercase">Logotipo principal</p>
                <p className="mt-0.5 text-[11px] text-slate-500">Exibido na página inicial, menu e rodapé.</p>
                <div className="mt-3 flex h-28 items-center justify-center overflow-hidden rounded-xl border border-line bg-white p-3">
                  <img src={currentLogo} alt="Prévia do logotipo principal" className="max-h-full w-auto object-contain" />
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleImageUpload(e.target.files?.[0], 'logo')
                    e.target.value = ''
                  }}
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={uploadingLogo}
                    leftIcon={<ImagePlus className="h-4 w-4" />}
                    onClick={() => logoInputRef.current?.click()}
                  >
                    Trocar logotipo
                  </Button>
                  {currentLogo !== DEFAULT_LOGO_URL && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setValue('logoUrl', DEFAULT_LOGO_URL, { shouldDirty: true })}
                    >
                      Restaurar padrão
                    </Button>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-line bg-surface/60 p-4">
                <p className="text-xs font-bold tracking-wide text-navy-900 uppercase">Logo do PWA (ícone do app)</p>
                <p className="mt-0.5 text-[11px] text-slate-500">Ícone da tela inicial do celular, favicon e menu recolhido.</p>
                <div className="mt-3 flex items-center gap-4">
                  <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-white p-2 shadow-sm">
                    <img src={currentPwaIcon} alt="Prévia do ícone PWA" className="h-full w-full object-contain" />
                  </div>
                  <div className="flex flex-col items-center rounded-2xl bg-slate-900/90 px-4 py-3 text-white shadow-inner">
                    <span
                      style={{ backgroundColor: currentThemeColor }}
                      className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-white p-1 shadow"
                    >
                      <img src={currentPwaIcon} alt="" className="h-full w-full object-contain" />
                    </span>
                    <span className="mt-1.5 max-w-[90px] truncate text-[10px] font-medium text-white/90">{currentPlatformName}</span>
                  </div>
                </div>
                <input
                  ref={pwaInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleImageUpload(e.target.files?.[0], 'pwa')
                    e.target.value = ''
                  }}
                />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={uploadingPwa}
                    leftIcon={<ImagePlus className="h-4 w-4" />}
                    onClick={() => pwaInputRef.current?.click()}
                  >
                    Trocar logo PWA
                  </Button>
                  {currentPwaIcon !== DEFAULT_PWA_ICON_URL && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setValue('pwaIconUrl', DEFAULT_PWA_ICON_URL, { shouldDirty: true })}
                    >
                      Restaurar padrão
                    </Button>
                  )}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <label htmlFor="pwa-theme-color" className="text-[11px] font-semibold text-slate-600">
                    Cor do app (PWA):
                  </label>
                  <input
                    id="pwa-theme-color"
                    type="color"
                    value={currentThemeColor}
                    onChange={(e) => setValue('pwaThemeColor', e.target.value, { shouldDirty: true })}
                    className="h-7 w-10 cursor-pointer rounded border border-line bg-white p-0.5"
                  />
                  <span className="font-mono text-[11px] text-slate-500">{currentThemeColor}</span>
                </div>
              </div>
            </div>
          </section>

          <section id="seo-remarketing" className="card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                  <Globe className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="section-title">SEO, Google Search Console e Remarketing</h2>
                  <p className="text-xs text-slate-500">
                    Configure a verificação do Google Search Console e suas tags de remarketing (Google Ads / Analytics e Meta Pixel).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
                  <ExternalLink className="h-3.5 w-3.5" />
                  Sitemap XML
                </a>
                <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
                  <ExternalLink className="h-3.5 w-3.5" />
                  Robots.txt
                </a>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Domínio oficial (Canonical URL)"
                required
                placeholder="https://www.portallitoraneo.com.br"
                error={errors.canonicalBaseUrl?.message}
                {...register('canonicalBaseUrl')}
              />
              <Input
                label="Código Google Search Console (meta tag)"
                placeholder="Cole apenas o valor do content=..."
                hint="Use a opção 'Tag HTML' no Google Search Console e cole o código aqui."
                error={errors.googleSiteVerification?.message}
                {...register('googleSiteVerification')}
              />
              <Input
                label="Tag Google Ads / GA4 Remarketing"
                placeholder="Ex.: AW-123456789 ou G-XXXXXXXXXX"
                hint="Carrega automaticamente o gtag.js em todas as visitas do portal."
                error={errors.googleTagId?.message}
                {...register('googleTagId')}
              />
              <Input
                label="ID do Meta Pixel (Facebook / Instagram)"
                placeholder="Ex.: 123456789012345"
                hint="Dispara PageView automático em cada página para campanhas de remarketing."
                error={errors.metaPixelId?.message}
                {...register('metaPixelId')}
              />
            </div>
          </section>

          <section className="card p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <h2 className="section-title">Cadastro e assinaturas</h2>
                <p className="text-xs text-slate-500">Regras padrão aplicadas a novos corretores e imobiliárias.</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Input label="Dias de teste padrão" required type="number" min={0} max={90} step={1} error={errors.defaultTrialDays?.message} {...register('defaultTrialDays')} />
              <Select label="Ciclo padrão" required options={[{ value: 'monthly', label: 'Mensal' }, { value: 'yearly', label: 'Anual' }]} error={errors.defaultCycle?.message} {...register('defaultCycle')} />
              <Select
                label="Fuso horário"
                required
                options={[
                  { value: 'America/Sao_Paulo', label: '(GMT-3) Brasília / São Paulo' },
                  { value: 'America/Manaus', label: '(GMT-4) Manaus' },
                  { value: 'America/Rio_Branco', label: '(GMT-5) Rio Branco' },
                ]}
                error={errors.timezone?.message}
                {...register('timezone')}
              />
            </div>
            <div className="mt-4 space-y-3.5 border-t border-line pt-4">
              <Checkbox
                id="allowPublicSignup"
                label="Permitir cadastro público de corretores e imobiliárias"
                description="Quando desativado, somente o administrador master cria novas contas."
                checked={watch('allowPublicSignup')}
                onChange={(e) => setValue('allowPublicSignup', e.target.checked, { shouldDirty: true })}
              />
              <Checkbox
                id="maintenanceMode"
                label="Modo de manutenção"
                description="Exibe um aviso de manutenção e restringe o acesso aos demais perfis."
                checked={watch('maintenanceMode')}
                onChange={(e) => setValue('maintenanceMode', e.target.checked, { shouldDirty: true })}
              />
            </div>
          </section>

          <section className="card p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <LifeBuoy className="h-5 w-5" />
              </span>
              <div>
                <h2 className="section-title">Notificações administrativas</h2>
                <p className="text-xs text-slate-500">Escolha quais eventos geram notificações para o administrador master.</p>
              </div>
            </div>
            <div className="space-y-3.5">
              <Checkbox
                id="notifyNewSubscriptions"
                label="Novas assinaturas e upgrades de plano"
                description="Notificar quando um corretor ou imobiliária contratar ou mudar de plano."
                checked={watch('notifyNewSubscriptions')}
                onChange={(e) => setValue('notifyNewSubscriptions', e.target.checked, { shouldDirty: true })}
              />
              <Checkbox
                id="notifyOverdueInvoices"
                label="Faturas vencidas e falhas de cobrança"
                description="Notificar quando uma assinatura ficar vencida ou um pagamento falhar."
                checked={watch('notifyOverdueInvoices')}
                onChange={(e) => setValue('notifyOverdueInvoices', e.target.checked, { shouldDirty: true })}
              />
            </div>
          </section>

          <section className="card p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                <Mail className="h-5 w-5" />
              </span>
              <div>
                <h2 className="section-title">Mensagem automática de boas-vindas</h2>
                <p className="text-xs text-slate-500">Enviada automaticamente na caixa de mensagens (e exibida em destaque no primeiro acesso) para todo novo cadastrado.</p>
              </div>
            </div>
            <div className="space-y-4">
              <Checkbox
                id="welcomeMessageEnabled"
                label="Enviar mensagem de boas-vindas automaticamente ao cadastrar"
                description="Todo novo corretor ou imobiliária recebe esta mensagem assim que cria a conta."
                checked={watch('welcomeMessageEnabled')}
                onChange={(e) => setValue('welcomeMessageEnabled', e.target.checked, { shouldDirty: true })}
              />
              <Input
                label="Título da mensagem"
                required
                placeholder="Bem-vindo(a) ao Portal Litorâneo!"
                error={errors.welcomeMessageTitle?.message}
                {...register('welcomeMessageTitle')}
              />
              <Textarea
                label="Texto de boas-vindas"
                required
                rows={5}
                placeholder="Olá, {nome}! Seja bem-vindo(a) ao {plataforma}..."
                hint="Você pode usar {nome}, {nome_completo} e {plataforma} para personalizar automaticamente."
                error={errors.welcomeMessageBody?.message}
                {...register('welcomeMessageBody')}
              />
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-end gap-3">
            {savedAt && !isDirty && <span className="text-xs font-medium text-emerald-600">Configurações salvas às {savedAt}.</span>}
            <Button type="submit" variant="accent" loading={isSubmitting} disabled={!isDirty} leftIcon={<Save className="h-4 w-4" />}>
              Salvar configurações
            </Button>
          </div>
        </div>

        <div className="space-y-5">
          <section className="card p-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                  <HardDrive className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="section-title">Disco usado na nuvem</h2>
                  <p className="text-xs text-slate-500">
                    {r2Online ? 'Consumo real do bucket Cloudflare R2' : 'Estimativa de mídia local (aguardando R2)'}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={reloadStorage}
                disabled={loadingStorage}
                title="Atualizar uso de disco"
                leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loadingStorage ? 'animate-spin' : ''}`} />}
              >
                Atualizar
              </Button>
            </div>

            {loadingStorage && !storageStats ? (
              <div className="space-y-3">
                <Skeleton className="h-8 w-36" />
                <Skeleton className="h-2.5 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : storageError ? (
              <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-xs text-red-700">
                <p className="font-semibold">Não foi possível consultar o uso do Cloudflare R2.</p>
                <p className="mt-1 opacity-90">{storageError}</p>
              </div>
            ) : storageStats ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-line bg-slate-50/80 p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="font-display text-2xl font-extrabold text-navy-900">
                        {formatFileSize(storageStats.totalBytes)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        de {formatFileSize(storageStats.freeTierBytes)} ({r2Online ? 'cota gratuita R2' : 'limite local'})
                      </p>
                    </div>
                    <Badge tone={r2Online ? 'green' : 'amber'}>
                      <Cloud className="h-3 w-3" />
                      {r2Online ? 'Cloudflare R2' : 'Local / Demo'}
                    </Badge>
                  </div>

                  <ProgressBar value={usagePercent} tone={usageTone} className="mt-3 h-2.5" />

                  <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>{usagePercent < 0.1 && storageStats.totalBytes > 0 ? '< 0,1%' : `${usagePercent.toFixed(1).replace('.', ',')}%`} utilizado</span>
                    <span>
                      {storageStats.totalObjects} {storageStats.totalObjects === 1 ? 'arquivo' : 'arquivos'}
                      {storageStats.truncated ? '+' : ''}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">Distribuição por tipo</p>
                  <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                    {storageCategories.map((cat) => (
                      <li key={cat.label} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                        <span className="text-slate-600">
                          {cat.label}
                          <span className="ml-1.5 text-[11px] text-slate-400">({cat.count})</span>
                        </span>
                        <span className="font-semibold text-navy-900">{formatFileSize(cat.bytes)}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-slate-500">
                  <span className="truncate">
                    Origem: <strong className="font-semibold text-navy-900">{storageStats.bucketName}</strong>
                  </span>
                  <span>
                    {new Date(storageStats.updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            ) : null}
          </section>

          <section className="card p-5">
            <div className="mb-3 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <Database className="h-5 w-5" />
              </span>
              <div>
                <h2 className="section-title">Infraestrutura conectada</h2>
                <p className="text-xs text-slate-500">Status atual do banco de dados e mídia.</p>
              </div>
            </div>
            <ul className="mt-3 space-y-2.5 text-xs text-slate-600">
              <li className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <span className="font-medium text-slate-600">Banco de dados</span>
                <Badge tone={supabaseOnline ? 'green' : 'slate'}>
                  {supabaseOnline ? 'Supabase (PostgreSQL)' : 'LocalStorage (Demo)'}
                </Badge>
              </li>
              <li className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <span className="font-medium text-slate-600">Arquivos e fotos</span>
                <Badge tone={r2Online ? 'green' : 'amber'}>
                  {r2Online ? 'Cloudflare R2' : 'Local (WebP inline)'}
                </Badge>
              </li>
              <li className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <span className="font-medium text-slate-600">Autenticação</span>
                <Badge tone={supabaseOnline ? 'green' : 'slate'}>
                  {supabaseOnline ? 'Supabase Auth + RLS' : 'Modo demonstração'}
                </Badge>
              </li>
            </ul>
          </section>

          {env.isDemo && (
            <section className="card border-red-100 p-5">
              <div className="mb-3 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600">
                  <TriangleExclamationPoint className="h-5 w-5" />
                </span>
                <h2 className="section-title">Zona de risco</h2>
              </div>
              <p className="text-sm leading-relaxed text-slate-600">
                Restaure todos os dados de demonstração (imóveis, empresas, usuários, assinaturas, importações e logs) ao estado inicial de fábrica. Todas as
                alterações feitas neste navegador serão descartadas.
              </p>
              <Button variant="danger" className="mt-4 w-full" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => setResetOpen(true)}>
                Restaurar dados de demonstração
              </Button>
            </section>
          )}
        </div>
      </form>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleReset}
        loading={resetting}
        title="Restaurar dados de demonstração"
        message="Todas as alterações feitas neste navegador serão perdidas: novos imóveis, cadastros, importações, favoritos, pagamentos confirmados e logs. Deseja continuar?"
        confirmLabel="Restaurar dados"
      />
    </div>
  )
}
