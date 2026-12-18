import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Check, CreditCard, Image, Pencil, Plus, Sparkles, Star, Trash, Users, Wallet } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Checkbox, Input, Select, Textarea } from '@/components/ui/Field'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { PageHeader, Switch } from '@/components/ui/Misc'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { subscriptionService } from '@/services/subscriptions/subscriptionService'
import type { Plan } from '@/types'
import { cn } from '@/utils/cn'
import { formatCurrency, formatCurrencyInput, parseCurrencyInput, parseNumberInput, sanitizeCurrencyInput } from '@/utils/format'

const currencyField = (label: string) =>
  z.string().refine((v) => {
    const n = parseCurrencyInput(v.trim())
    return n !== undefined && n >= 0
  }, `${label}: informe um valor em R$ válido (ex.: 97,90)`)

const numeric = (label: string, opts: { min?: number; integer?: boolean } = {}) =>
  z.string().refine(
    (v) => {
      const n = parseNumberInput(v.trim())
      if (n === undefined) return false
      if (opts.min !== undefined && n < opts.min) return false
      if (opts.integer && !Number.isInteger(n)) return false
      return true
    },
    opts.min !== undefined ? `${label}: informe um número maior ou igual a ${opts.min}` : `${label}: informe um número válido`,
  )

const schema = z.object({
  name: z.string().trim().min(3, 'Informe o nome do plano'),
  description: z.string().trim().min(10, 'Descreva o plano com pelo menos 10 caracteres'),
  priceMonthly: currencyField('Valor mensal'),
  priceYearly: currencyField('Valor anual'),
  users: numeric('Usuários', { min: 1, integer: true }),
  propertyLimit: numeric('Limite de imóveis', { min: 0, integer: true }),
  photoLimit: numeric('Limite de fotos por imóvel', { min: 1, integer: true }),
  trialDays: numeric('Dias de teste', { min: 0, integer: true }),
  order: numeric('Ordem', { min: 0, integer: true }),
  features: z.string(),
  status: z.enum(['active', 'inactive']),
  highlighted: z.boolean(),
})

type FormValues = z.infer<typeof schema>

const emptyValues: FormValues = {
  name: '',
  description: '',
  priceMonthly: '',
  priceYearly: '',
  users: '1',
  propertyLimit: '50',
  photoLimit: '6',
  trialDays: '7',
  order: '5',
  features: '',
  status: 'active',
  highlighted: false,
}

function toFormValues(plan: Plan): FormValues {
  return {
    name: plan.name,
    description: plan.description,
    priceMonthly: formatCurrencyInput(plan.priceMonthly),
    priceYearly: formatCurrencyInput(plan.priceYearly),
    users: String(plan.users),
    propertyLimit: String(plan.propertyLimit),
    photoLimit: String(plan.photoLimit || 3),
    trialDays: String(plan.trialDays),
    order: String(plan.order),
    features: plan.features.join('\n'),
    status: plan.status,
    highlighted: Boolean(plan.highlighted),
  }
}

export function PlansPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Plan | null>(null)
  const [deleting, setDeleting] = useState<Plan | null>(null)
  const [busy, setBusy] = useState(false)

  const { data: plans, loading, error, reload } = useQuery(() => repositories.plans.list(), [])
  const { data: subscriptions } = useQuery(() => repositories.subscriptions.listAll(), [])

  const subscribersByPlan = useMemo(() => {
    const map = new Map<string, number>()
    ;(subscriptions ?? []).forEach((s) => {
      if (s.status === 'canceled') return
      map.set(s.planId, (map.get(s.planId) ?? 0) + 1)
    })
    return map
  }, [subscriptions])

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: emptyValues })

  const openCreate = () => {
    setEditing(null)
    reset(emptyValues)
    setFormOpen(true)
  }

  const openEdit = (plan: Plan) => {
    setEditing(plan)
    reset(toFormValues(plan))
    setFormOpen(true)
  }

  const onSubmit = handleSubmit(async (values) => {
    if (!session) return
    try {
      const payload = {
        name: values.name.trim(),
        description: values.description.trim(),
        priceMonthly: parseCurrencyInput(values.priceMonthly) ?? 0,
        priceYearly: parseCurrencyInput(values.priceYearly) ?? 0,
        users: parseNumberInput(values.users) ?? 1,
        propertyLimit: parseNumberInput(values.propertyLimit) ?? 0,
        photoLimit: parseNumberInput(values.photoLimit) ?? 3,
        trialDays: parseNumberInput(values.trialDays) ?? 0,
        order: parseNumberInput(values.order) ?? 0,
        features: values.features
          .split('\n')
          .map((f) => f.trim())
          .filter(Boolean),
        status: values.status,
        highlighted: values.highlighted,
      }
      if (editing) {
        await subscriptionService.savePlan(payload, session, editing.id)
        toast.success(`Plano ${payload.name} atualizado.`)
      } else {
        await subscriptionService.savePlan(payload, session)
        toast.success(`Plano ${payload.name} criado.`)
      }
      setFormOpen(false)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar o plano.')
    }
  })

  const toggleStatus = async (plan: Plan) => {
    if (!session) return
    try {
      const updated = await subscriptionService.togglePlanStatus(plan.id, session)
      toast.success(`Plano ${updated.name} ${updated.status === 'active' ? 'ativado' : 'desativado'}.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível alterar o status do plano.')
    }
  }

  const confirmDelete = async () => {
    if (!session || !deleting) return
    setBusy(true)
    try {
      await subscriptionService.removePlan(deleting.id, session)
      toast.success(`Plano ${deleting.name} excluído.`)
      setDeleting(null)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível excluir o plano.')
    } finally {
      setBusy(false)
    }
  }

  if (error) return <ErrorState message={error} onRetry={reload} />

  return (
    <div>
      <PageHeader
        eyebrow="Financeiro"
        title="Planos"
        subtitle="Configure os planos comerciais da plataforma: valores mensal e anual, limites de usuários e imóveis, recursos e período de teste."
        actions={
          <>
            <div className="flex rounded-xl bg-slate-100 p-1">
              {(['monthly', 'yearly'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCycle(c)}
                  className={cn(
                    'rounded-lg px-3.5 py-2 text-[13px] font-semibold transition',
                    cycle === c ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-navy-800',
                  )}
                >
                  {c === 'monthly' ? 'Mensal' : 'Anual'}
                </button>
              ))}
            </div>
            <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Novo plano
            </Button>
          </>
        }
      />

      {loading && !plans ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card space-y-4 p-5">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-9 w-36" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ))}
        </div>
      ) : (plans ?? []).length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<CreditCard className="h-7 w-7" />}
            title="Nenhum plano cadastrado"
            description="Crie o primeiro plano comercial para que corretores e imobiliárias possam assinar."
            action={
              <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                Criar plano
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {(plans ?? []).map((plan) => {
            const price = cycle === 'yearly' ? plan.priceYearly : plan.priceMonthly
            const subsCount = subscribersByPlan.get(plan.id) ?? 0
            return (
              <article
                key={plan.id}
                className={cn(
                  'relative flex flex-col rounded-2xl border bg-white p-5 shadow-card transition',
                  plan.highlighted ? 'border-accent-400 ring-2 ring-accent-500/15' : 'border-line',
                  plan.status === 'inactive' && 'opacity-70',
                )}
              >
                {plan.highlighted && (
                  <span className="absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-accent-500 px-3 py-1 text-[10px] font-bold tracking-wide text-white uppercase shadow-sm">
                    <Star className="h-3 w-3 fill-current" /> Mais popular
                  </span>
                )}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-navy-900">{plan.name}</h3>
                    <div className="mt-1 flex items-center gap-1.5">
                      <Badge tone={plan.status === 'active' ? 'green' : 'slate'} dot>
                        {plan.status === 'active' ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </div>
                  </div>
                  <Switch checked={plan.status === 'active'} onChange={() => void toggleStatus(plan)} label={`Ativar ou desativar plano ${plan.name}`} />
                </div>

                <div className="mt-4">
                  <p className="font-display text-3xl leading-none font-extrabold text-navy-900">
                    {price === 0 ? 'Grátis' : formatCurrency(price, true)}
                    {price > 0 && <span className="text-sm font-semibold text-slate-400">/{cycle === 'yearly' ? 'ano' : 'mês'}</span>}
                  </p>
                  {cycle === 'yearly' && plan.priceMonthly > 0 && (
                    <p className="mt-1.5 text-[11px] font-medium text-emerald-600">
                      Equivale a {formatCurrency(plan.priceYearly / 12, true)}/mês
                    </p>
                  )}
                  {cycle === 'monthly' && plan.priceYearly > 0 && (
                    <p className="mt-1.5 text-[11px] text-slate-400">Anual: {formatCurrency(plan.priceYearly, true)}</p>
                  )}
                </div>

                <p className="mt-3 text-[13px] leading-relaxed text-slate-500">{plan.description}</p>

                <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-navy-50/70 px-2.5 py-2.5">
                    <dt className="flex items-center gap-1 font-medium text-slate-500">
                      <Users className="h-3.5 w-3.5" /> Usuários
                    </dt>
                    <dd className="mt-0.5 font-bold text-navy-900">{plan.users}</dd>
                  </div>
                  <div className="rounded-xl bg-navy-50/70 px-2.5 py-2.5">
                    <dt className="flex items-center gap-1 font-medium text-slate-500">
                      <Wallet className="h-3.5 w-3.5" /> Imóveis
                    </dt>
                    <dd className="mt-0.5 font-bold text-navy-900">{plan.propertyLimit === 0 ? 'Ilimitados' : plan.propertyLimit}</dd>
                  </div>
                  <div className="rounded-xl bg-navy-50/70 px-2.5 py-2.5">
                    <dt className="flex items-center gap-1 font-medium text-slate-500">
                      <Image className="h-3.5 w-3.5" /> Fotos
                    </dt>
                    <dd className="mt-0.5 font-bold text-navy-900">{plan.photoLimit || 3}/imóvel</dd>
                  </div>
                </dl>

                <ul className="mt-4 flex-1 space-y-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-[13px] text-navy-800">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      {feature}
                    </li>
                  ))}
                  {plan.trialDays > 0 && (
                    <li className="flex items-start gap-2 text-[13px] font-medium text-accent-700">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
                      {plan.trialDays} dias de teste gratuito
                    </li>
                  )}
                </ul>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3.5">
                  <span className="text-[11px] font-medium text-slate-500">
                    {subsCount} assinatura{subsCount === 1 ? '' : 's'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(plan)}
                      title="Editar plano"
                      aria-label={`Editar plano ${plan.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(plan)}
                      title="Excluir plano"
                      aria-label={`Excluir plano ${plan.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <p className="mt-5 rounded-xl border border-line bg-white px-4 py-3 text-xs leading-relaxed text-slate-500">
        <strong className="text-navy-800">Sobre os pagamentos:</strong> todas as cobranças e confirmações de assinatura podem ser acompanhadas na tela de Pagamentos.
      </p>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        size="lg"
        title={editing ? `Editar plano — ${editing.name}` : 'Criar novo plano'}
        description="Os valores são exibidos na página de assinatura dos corretores e imobiliárias."
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" form="plan-form" variant="accent" loading={isSubmitting}>
              {editing ? 'Salvar alterações' : 'Criar plano'}
            </Button>
          </>
        }
      >
        <form id="plan-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Nome do plano" required className="sm:col-span-2" placeholder="Ex.: Profissional" error={errors.name?.message} {...register('name')} />
            <Select label="Status" required options={[{ value: 'active', label: 'Ativo' }, { value: 'inactive', label: 'Inativo' }]} error={errors.status?.message} {...register('status')} />
          </div>
          <Textarea label="Descrição curta" required placeholder="Para quem é este plano e qual o principal benefício." error={errors.description?.message} {...register('description')} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Valor mensal (R$)"
              required
              type="text"
              inputMode="decimal"
              leftIcon={<span className="text-xs font-bold text-slate-500">R$</span>}
              placeholder="97,90"
              hint="Aceita vírgula ou ponto (ex.: 97,90)."
              error={errors.priceMonthly?.message}
              {...register('priceMonthly', {
                onChange: (e) => {
                  const sanitized = sanitizeCurrencyInput(e.target.value)
                  if (sanitized !== e.target.value) {
                    setValue('priceMonthly', sanitized, { shouldDirty: true, shouldValidate: Boolean(errors.priceMonthly) })
                  }
                },
                onBlur: (e) => {
                  const parsed = parseCurrencyInput(e.target.value)
                  if (parsed !== undefined && parsed >= 0) {
                    setValue('priceMonthly', formatCurrencyInput(parsed), { shouldDirty: true, shouldValidate: true })
                  }
                },
              })}
            />
            <Input
              label="Valor anual (R$)"
              required
              type="text"
              inputMode="decimal"
              leftIcon={<span className="text-xs font-bold text-slate-500">R$</span>}
              placeholder="970,00"
              hint="Aceita vírgula ou ponto (ex.: 1.190,90)."
              error={errors.priceYearly?.message}
              {...register('priceYearly', {
                onChange: (e) => {
                  const sanitized = sanitizeCurrencyInput(e.target.value)
                  if (sanitized !== e.target.value) {
                    setValue('priceYearly', sanitized, { shouldDirty: true, shouldValidate: Boolean(errors.priceYearly) })
                  }
                },
                onBlur: (e) => {
                  const parsed = parseCurrencyInput(e.target.value)
                  if (parsed !== undefined && parsed >= 0) {
                    setValue('priceYearly', formatCurrencyInput(parsed), { shouldDirty: true, shouldValidate: true })
                  }
                },
              })}
            />
            <Input label="Dias de teste gratuito" required type="number" min={0} step={1} error={errors.trialDays?.message} {...register('trialDays')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <Input label="Limite de usuários" required type="number" min={1} step={1} error={errors.users?.message} {...register('users')} />
            <Input label="Limite de imóveis (0 = ilimitado)" required type="number" min={0} step={1} error={errors.propertyLimit?.message} {...register('propertyLimit')} />
            <Input label="Fotos por imóvel" required type="number" min={1} step={1} error={errors.photoLimit?.message} {...register('photoLimit')} />
            <Input label="Ordem de exibição" required type="number" min={0} step={1} error={errors.order?.message} {...register('order')} />
          </div>
          <Textarea label="Recursos do plano" placeholder={'Um recurso por linha\nEx.: Pesquisa avançada\nFavoritos ilimitados'} hint="Um recurso por linha." error={errors.features?.message} {...register('features')} />
          <Checkbox
            id="plan-highlighted"
            label="Destacar como plano mais popular"
            description="Exibe o selo laranja de destaque nas telas de planos e assinaturas."
            checked={watch('highlighted')}
            onChange={(e) => setValue('highlighted', e.target.checked)}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Excluir plano"
        message={`Tem certeza que deseja excluir o plano ${deleting?.name ?? ''}? Planos com assinaturas ativas não podem ser excluídos — desative-os em vez disso.`}
        confirmLabel="Excluir plano"
      />
    </div>
  )
}
