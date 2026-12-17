import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Database, LifeBuoy, RotateCcw, Save, Settings, ShieldCheck, TriangleExclamationPoint } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Checkbox, Input, Select } from '@/components/ui/Field'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/Misc'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { resetDb } from '@/repositories/mock/db'
import { auditService } from '@/services/audit/auditService'
import { settingsService, type PlatformSettings } from '@/services/settings/settingsService'
import { parseNumberInput } from '@/utils/format'

const schema = z.object({
  platformName: z.string().trim().min(2, 'Informe o nome da plataforma'),
  slogan: z.string().trim().min(3, 'Informe o slogan'),
  supportEmail: z.string().email('E-mail inválido'),
  supportPhone: z.string().trim().min(8, 'Informe o telefone'),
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

  const onSubmit = handleSubmit(async (values) => {
    const next: PlatformSettings = {
      platformName: values.platformName.trim(),
      slogan: values.slogan.trim(),
      supportEmail: values.supportEmail.trim(),
      supportPhone: values.supportPhone.trim(),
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
      await auditService.log(session, 'settings.update', 'settings', 'Atualizou as configurações gerais da plataforma')
    }
    toast.success('Configurações salvas. As alterações já estão ativas neste navegador.')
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
