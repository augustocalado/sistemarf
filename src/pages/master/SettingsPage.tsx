import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Database, ExternalLink, Globe, ImagePlus, LifeBuoy, MapPin, Plus, RotateCcw, Save, Settings, ShieldCheck, Smartphone, Trash, TriangleExclamationPoint } from 'lucide-react'
import { Button, buttonStyles } from '@/components/ui/Button'
import { Checkbox, Input, Select, Textarea } from '@/components/ui/Field'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/Misc'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { resetDb } from '@/repositories/mock/db'
import { auditService } from '@/services/audit/auditService'
import {
  DEFAULT_LOGO_URL,
  DEFAULT_PWA_ICON_URL,
  settingsService,
  type PlatformSettings,
} from '@/services/settings/settingsService'
import { parseNumberInput } from '@/utils/format'
import { compressImageFile, formatFileSize } from '@/utils/images'

const coastalRegionSchema = z.object({
  id: z.string().min(1),
  region: z.string().trim().min(2, 'Informe o nome da região'),
  states: z.string().trim().min(2, 'Informe os estados (ex.: SP)'),
  cities: z.string().trim().min(3, 'Informe as cidades atendidas'),
})

const schema = z.object({
  platformName: z.string().trim().min(2, 'Informe o nome da plataforma'),
  slogan: z.string().trim().min(3, 'Informe o slogan'),
  supportEmail: z.string().email('E-mail inválido'),
  supportPhone: z.string().trim().min(8, 'Informe o telefone'),
  logoUrl: z.string(),
  pwaIconUrl: z.string(),
  pwaThemeColor: z.string().trim().min(4, 'Informe uma cor hexadecimal'),
  canonicalBaseUrl: z.string().trim().url('Informe uma URL válida (ex.: https://portallitoraneo.vercel.app)'),
  googleSiteVerification: z.string().trim(),
  googleTagId: z.string().trim(),
  metaPixelId: z.string().trim(),
  aboutLead: z.string().trim().min(10, 'Informe o texto introdutório da página Sobre'),
  aboutCoverageTitle: z.string().trim().min(5, 'Informe o título da cobertura litorânea'),
  aboutCoverageDescription: z.string().trim().min(10, 'Informe a descrição da cobertura litorânea'),
  coastalRegions: z.array(coastalRegionSchema).min(1, 'Cadastre pelo menos uma região do litoral'),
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
})

type FormValues = z.infer<typeof schema>

function toFormValues(s: PlatformSettings): FormValues {
  return {
    platformName: s.platformName,
    slogan: s.slogan,
    supportEmail: s.supportEmail,
    supportPhone: s.supportPhone,
    logoUrl: s.logoUrl || DEFAULT_LOGO_URL,
    pwaIconUrl: s.pwaIconUrl || DEFAULT_PWA_ICON_URL,
    pwaThemeColor: s.pwaThemeColor || '#0b1f3c',
    canonicalBaseUrl: s.canonicalBaseUrl || 'https://portallitoraneo.vercel.app',
    googleSiteVerification: s.googleSiteVerification || '',
    googleTagId: s.googleTagId || '',
    metaPixelId: s.metaPixelId || '',
    aboutLead: s.aboutLead,
    aboutCoverageTitle: s.aboutCoverageTitle,
    aboutCoverageDescription: s.aboutCoverageDescription,
    coastalRegions: s.coastalRegions,
    defaultTrialDays: String(s.defaultTrialDays),
    defaultCycle: s.defaultCycle,
    timezone: s.timezone,
    allowPublicSignup: s.allowPublicSignup,
    maintenanceMode: s.maintenanceMode,
    notifyNewSubscriptions: s.notifyNewSubscriptions,
    notifyOverdueInvoices: s.notifyOverdueInvoices,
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
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(settingsService.get()),
  })

  const { fields: regionFields, append: appendRegion, remove: removeRegion } = useFieldArray({
    control,
    name: 'coastalRegions',
  })

  useEffect(() => {
    if (window.location.hash === '#sobre-litoral') {
      document.getElementById('sobre-litoral')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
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
      const compressed = await compressImageFile(file, {
        maxDimension: kind === 'logo' ? 1200 : 512,
        maxBytes: kind === 'logo' ? 120_000 : 90_000,
      })
      if (kind === 'logo') {
        setValue('logoUrl', compressed.dataUrl, { shouldDirty: true })
      } else {
        setValue('pwaIconUrl', compressed.dataUrl, { shouldDirty: true })
      }
      toast.success(
        `${kind === 'logo' ? 'Logotipo' : 'Ícone do PWA'} carregado e otimizado (${formatFileSize(compressed.compressedBytes)}). Clique em "Salvar configurações" para aplicar.`,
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
      logoUrl: values.logoUrl || DEFAULT_LOGO_URL,
      pwaIconUrl: values.pwaIconUrl || DEFAULT_PWA_ICON_URL,
      pwaThemeColor: values.pwaThemeColor.trim() || '#0b1f3c',
      canonicalBaseUrl: values.canonicalBaseUrl.trim().replace(/\/+$/, ''),
      googleSiteVerification: values.googleSiteVerification.trim(),
      googleTagId: values.googleTagId.trim(),
      metaPixelId: values.metaPixelId.trim(),
      aboutLead: values.aboutLead.trim(),
      aboutCoverageTitle: values.aboutCoverageTitle.trim(),
      aboutCoverageDescription: values.aboutCoverageDescription.trim(),
      coastalRegions: values.coastalRegions.map((item) => ({
        id: item.id,
        region: item.region.trim(),
        states: item.states.trim(),
        cities: item.cities.trim(),
      })),
      defaultTrialDays: parseNumberInput(values.defaultTrialDays) ?? 14,
      defaultCycle: values.defaultCycle,
      timezone: values.timezone,
      allowPublicSignup: values.allowPublicSignup,
      maintenanceMode: values.maintenanceMode,
      notifyNewSubscriptions: values.notifyNewSubscriptions,
      notifyOverdueInvoices: values.notifyOverdueInvoices,
    }
    settingsService.save(next)
    reset(toFormValues(next))
    setSavedAt(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))
    if (session) {
      await auditService.log(session, 'settings.update', 'settings', 'Atualizou identidade visual, logotipo/PWA e configurações da plataforma')
    }
    toast.success('Configurações, logotipo e ícone do PWA atualizados com sucesso.')
  })

  const handleReset = async () => {
    if (!session) return
    setResetting(true)
    try {
      resetDb()
      settingsService.save(settingsService.defaults)
      reset(toFormValues(settingsService.defaults))
      toast.success('Dados de demonstração restaurados para o estado inicial.')
      setResetOpen(false)
    } catch {
      toast.error('Não foi possível restaurar os dados de demonstração.')
    } finally {
      setResetting(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Gestão"
        title="Configurações"
        subtitle="Preferências gerais da plataforma, regras de cadastro e notificações. No modo demonstração, ficam salvas apenas neste navegador."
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

          <section id="sobre-litoral" className="card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
                  <MapPin className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="section-title">Página Sobre e Cidades do Litoral</h2>
                  <p className="text-xs text-slate-500">
                    Edite os textos e todas as cidades litorâneas exibidas na página Sobre (ex.: Santos, Cubatão, Praia Grande e região).
                  </p>
                </div>
              </div>
              <Link to="/sobre" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
                <ExternalLink className="h-3.5 w-3.5" />
                Ver página Sobre
              </Link>
            </div>

            <div className="space-y-4">
              <Textarea
                label="Texto introdutório da página Sobre"
                rows={2}
                required
                error={errors.aboutLead?.message}
                {...register('aboutLead')}
              />
              <Input
                label="Título do bloco de cobertura nacional"
                required
                error={errors.aboutCoverageTitle?.message}
                {...register('aboutCoverageTitle')}
              />
              <Textarea
                label="Descrição do bloco de cobertura nacional"
                rows={3}
                required
                error={errors.aboutCoverageDescription?.message}
                {...register('aboutCoverageDescription')}
              />

              <div className="border-t border-line pt-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold tracking-wider text-navy-900 uppercase">Regiões e cidades em destaque</p>
                    <p className="text-[11px] text-slate-500">Adicione, altere ou remova regiões e municípios mostrados ao público.</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() =>
                      appendRegion({
                        id: `reg-${Date.now()}`,
                        region: '',
                        states: '',
                        cities: '',
                      })
                    }
                  >
                    Adicionar região
                  </Button>
                </div>

                <div className="space-y-3">
                  {regionFields.map((field, index) => (
                    <div key={field.id} className="rounded-2xl border border-line bg-surface/70 p-4">
                      <div className="grid gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-6">
                          <Input
                            label="Região / Litoral"
                            required
                            placeholder="Ex.: Baixada Santista & Litoral de SP"
                            error={errors.coastalRegions?.[index]?.region?.message}
                            {...register(`coastalRegions.${index}.region`)}
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <Input
                            label="Estados (UF)"
                            required
                            placeholder="Ex.: SP"
                            error={errors.coastalRegions?.[index]?.states?.message}
                            {...register(`coastalRegions.${index}.states`)}
                          />
                        </div>
                        <div className="flex items-end sm:col-span-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={regionFields.length <= 1}
                            onClick={() => removeRegion(index)}
                            className="w-full text-red-600 hover:bg-red-50 hover:text-red-700"
                            leftIcon={<Trash className="h-3.5 w-3.5" />}
                          >
                            Remover
                          </Button>
                        </div>
                      </div>
                      <div className="mt-3">
                        <Textarea
                          label="Cidades exibidas"
                          rows={2}
                          required
                          placeholder="Ex.: Santos, Praia Grande, Cubatão, São Vicente, Guarujá..."
                          error={errors.coastalRegions?.[index]?.cities?.message}
                          {...register(`coastalRegions.${index}.cities`)}
                        />
                      </div>
                    </div>
                  ))}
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
                placeholder="https://portallitoraneo.vercel.app"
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
                description="Exibe um aviso de manutenção para os demais perfis (simulado nesta demonstração)."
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

          <div className="flex flex-wrap items-center justify-end gap-3">
            {savedAt && !isDirty && <span className="text-xs font-medium text-emerald-600">Configurações salvas às {savedAt}.</span>}
            <Button type="submit" variant="accent" loading={isSubmitting} disabled={!isDirty} leftIcon={<Save className="h-4 w-4" />}>
              Salvar configurações
            </Button>
          </div>
        </div>

        <div className="space-y-5">
          <section className="card p-5">
            <div className="mb-3 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <Database className="h-5 w-5" />
              </span>
              <h2 className="section-title">Armazenamento local</h2>
            </div>
            <p className="text-sm leading-relaxed text-slate-600">
              Esta demonstração funciona 100% no navegador. Os dados ficam salvos no <strong className="text-navy-900">localStorage</strong> e nenhuma
              informação é enviada para servidores externos.
            </p>
            <ul className="mt-3 space-y-2 text-xs text-slate-500">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" /> Dados fictícios de imóveis, empresas, usuários e assinaturas.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" /> Persistência entre recarregamentos e abas do mesmo navegador.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" /> Pronto para trocar pelos repositórios Supabase sem alterar as telas.
              </li>
            </ul>
          </section>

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
