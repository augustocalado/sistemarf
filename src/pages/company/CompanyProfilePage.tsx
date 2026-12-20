import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { BuildingComplex, Calendar, Camera, CreditCard, House, Mail, MapPin, Phone, Save, ShieldCheck, Trash, Users } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/Misc'
import { EntityStatusBadge, SubscriptionStatusBadge } from '@/components/ui/StatusBadges'
import { BRAZILIAN_STATES } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { companyService } from '@/services/companies/companyService'
import { userService } from '@/services/users/userService'
import { formatDate, maskCnpj, maskPhone } from '@/utils/format'
import { storageService } from '@/services/storage/storageService'
import { formatFileSize } from '@/utils/images'

const schema = z.object({
  name: z.string().trim().min(3, 'Informe o nome da imobiliária'),
  cnpj: z.string().trim().refine((v) => v.replace(/\D/g, '').length === 14, 'Informe um CNPJ com 14 dígitos'),
  email: z.string().trim().email('Informe um e-mail válido'),
  phone: z.string().trim().refine((v) => v.replace(/\D/g, '').length >= 10, 'Informe um telefone com DDD'),
  city: z.string().trim().min(2, 'Informe a cidade'),
  state: z.string().length(2, 'Selecione o estado'),
  address: z.string().trim().min(5, 'Informe o endereço completo'),
  description: z.string().trim().max(800, 'Use no máximo 800 caracteres'),
  instagramUrl: z.string().trim().max(300, 'Use no máximo 300 caracteres'),
  facebookUrl: z.string().trim().max(300, 'Use no máximo 300 caracteres'),
  tiktokUrl: z.string().trim().max(300, 'Use no máximo 300 caracteres'),
})

type FormValues = z.infer<typeof schema>

const STATE_OPTIONS = BRAZILIAN_STATES.map((s) => ({ value: s, label: s }))

export function CompanyProfilePage() {
  const { session, refreshUser } = useAuth()
  const { toast } = useToast()
  const companyId = session?.companyId ?? ''
  const logoInputRef = useRef<HTMLInputElement | null>(null)
  const [uploadingLogo, setUploadingLogo] = useState(false)

  const { data: company, loading, error, reload } = useQuery(
    () => (companyId ? companyService.getById(companyId) : Promise.resolve(null)),
    [companyId],
  )

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', cnpj: '', email: '', phone: '', city: '', state: 'SC', address: '', description: '', instagramUrl: '', facebookUrl: '', tiktokUrl: '' },
  })

  useEffect(() => {
    if (!company) return
    reset({
      name: company.name,
      cnpj: company.cnpj,
      email: company.email,
      phone: company.phone,
      city: company.city,
      state: company.state,
      address: company.address,
      description: company.description ?? '',
      instagramUrl: company.instagramUrl ?? '',
      facebookUrl: company.facebookUrl ?? '',
      tiktokUrl: company.tiktokUrl ?? '',
    })
  }, [company, reset])

  if (!companyId) {
    return (
      <div className="card">
        <EmptyState
          icon={<BuildingComplex className="h-7 w-7" />}
          title="Conta sem imobiliária vinculada"
          description="Seu usuário ainda não está associado a uma imobiliária. Fale com o administrador da plataforma para regularizar o vínculo."
        />
      </div>
    )
  }

  if (error) return <ErrorState message={error} onRetry={reload} />

  if (loading && !company) {
    return (
      <div>
        <PageHeader eyebrow="Conta" title="Perfil empresarial" subtitle="Carregando dados da imobiliária..." />
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <Skeleton className="h-[460px] w-full rounded-2xl" />
          <Skeleton className="h-[340px] w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  if (!company) return null

  const onSubmit = handleSubmit(async (values) => {
    if (!session) return
    try {
      await companyService.update(
        company.id,
        {
          name: values.name.trim(),
          cnpj: values.cnpj.trim(),
          email: values.email.trim().toLowerCase(),
          phone: values.phone.trim(),
          city: values.city.trim(),
          state: values.state,
          address: values.address.trim(),
          description: values.description.trim() || undefined,
          instagramUrl: values.instagramUrl.trim(),
          facebookUrl: values.facebookUrl.trim(),
          tiktokUrl: values.tiktokUrl.trim(),
        },
        session,
      )
      toast.success('Os dados da imobiliária foram atualizados com sucesso.')
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar o perfil empresarial.')
    }
  })

  const descriptionLength = (watch('description') ?? '').length

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file || !session) return
    setUploadingLogo(true)
    try {
      const previousLogo = company.logoUrl
      const res = await storageService.uploadImage(file, {
        folder: 'companies',
        maxDimension: 400,
        maxBytes: 45_000,
        ownerId: session.userId,
      })
      await companyService.update(company.id, { logoUrl: res.url }, session)
      await userService.updateProfile(session.userId, { avatarUrl: res.url }, session)
      if (previousLogo && previousLogo !== res.url) {
        void storageService.deleteFile(previousLogo)
      }
      await refreshUser()
      reload()
      toast.success(`Foto / logotipo da imobiliária atualizado (${formatFileSize(res.compressedBytes)}).`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar a imagem.')
    } finally {
      setUploadingLogo(false)
    }
  }

  const handleRemoveLogo = async () => {
    if (!session) return
    setUploadingLogo(true)
    try {
      const previousLogo = company.logoUrl
      await companyService.update(company.id, { logoUrl: '' }, session)
      await userService.updateProfile(session.userId, { avatarUrl: '' }, session)
      if (previousLogo) void storageService.deleteFile(previousLogo)
      await refreshUser()
      reload()
      toast.info('Foto / logotipo da imobiliária removido.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível remover a imagem.')
    } finally {
      setUploadingLogo(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Conta"
        title="Perfil empresarial"
        subtitle="Esses dados identificam a sua imobiliária na plataforma e aparecem para corretores nos imóveis da sua carteira."
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <form onSubmit={onSubmit} className="card p-5 sm:p-6" noValidate>
          <div className="mb-6 flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-center">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => logoInputRef.current?.click()}
                title={company.logoUrl ? 'Clique para trocar a foto / logotipo' : 'Clique para enviar a foto / logotipo'}
                aria-label={company.logoUrl ? 'Trocar foto ou logotipo da imobiliária' : 'Enviar foto ou logotipo da imobiliária'}
                className="group relative self-start rounded-2xl focus:outline-none focus:ring-2 focus:ring-accent-500 focus:ring-offset-2 disabled:opacity-60"
              >
                {company.logoUrl ? (
                  <img
                    src={company.logoUrl}
                    alt={company.name}
                    className="h-16 w-16 shrink-0 rounded-2xl border border-line bg-white object-cover shadow-sm"
                  />
                ) : (
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-navy-900 text-white shadow-sm">
                    <BuildingComplex className="h-8 w-8" />
                  </span>
                )}
                <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-navy-950/50 text-white opacity-0 transition group-hover:opacity-100">
                  <Camera className="h-5 w-5" />
                </span>
                <span className="absolute -right-1 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full bg-navy-900 text-white shadow-sm ring-2 ring-white transition group-hover:bg-accent-500">
                  <Camera className="h-3.5 w-3.5" />
                </span>
              </button>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-navy-900">{company.name}</h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-500" />
                  {company.city}/{company.state} · CNPJ {company.cnpj}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <EntityStatusBadge status={company.status} />
                  {company.subscriptionStatus && <SubscriptionStatusBadge status={company.subscriptionStatus} />}
                  {company.planName && <Badge tone="slate">Plano {company.planName}</Badge>}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleLogoUpload(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={uploadingLogo}
                leftIcon={<Camera className="h-4 w-4" />}
                onClick={() => logoInputRef.current?.click()}
              >
                {company.logoUrl ? 'Trocar foto' : 'Enviar foto'}
              </Button>
              {company.logoUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={uploadingLogo}
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  leftIcon={<Trash className="h-4 w-4" />}
                  onClick={() => void handleRemoveLogo()}
                >
                  Remover
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-5">
            <div>
              <h3 className="section-title mb-3">Identificação</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Nome da imobiliária" required className="sm:col-span-2" placeholder="Ex.: Litoral Prime Imóveis" error={errors.name?.message} {...register('name')} />
                <Input
                  label="CNPJ"
                  id="cnpj"
                  required
                  placeholder="00.000.000/0000-00"
                  error={errors.cnpj?.message}
                  value={watch('cnpj')}
                  onChange={(e) => setValue('cnpj', maskCnpj(e.target.value), { shouldValidate: true, shouldDirty: true })}
                />
                <Input label="E-mail" required type="email" placeholder="contato@imobiliaria.com.br" error={errors.email?.message} {...register('email')} />
                <Input label="Inscrição estadual / municipal" disabled readOnly value="Isento / Não informado" hint="Campo apenas informativo." />
                <Input
                  label="Telefone comercial"
                  id="phone"
                  required
                  placeholder="(00) 0000-0000"
                  error={errors.phone?.message}
                  value={watch('phone')}
                  onChange={(e) => setValue('phone', maskPhone(e.target.value), { shouldValidate: true, shouldDirty: true })}
                />
              </div>
            </div>

            <div className="border-t border-line pt-5">
              <h3 className="section-title mb-3">Endereço</h3>
              <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                <Input label="Endereço completo" required placeholder="Ex.: Av. Atlântica, 1200 — Sala 402, Centro" error={errors.address?.message} {...register('address')} />
                <Select label="UF" required options={STATE_OPTIONS} error={errors.state?.message} {...register('state')} />
                <Input label="Cidade" required placeholder="Ex.: Balneário Camboriú" error={errors.city?.message} {...register('city')} />
              </div>
            </div>

            <div className="border-t border-line pt-5">
              <h3 className="section-title mb-3">Sobre a imobiliária</h3>
              <Textarea
                label="Descrição"
                rows={5}
                error={errors.description?.message}
                hint={`${descriptionLength}/800 caracteres — apresente a história, região de atuação e diferenciais da empresa.`}
                placeholder="Conte aos corretores e clientes o que sua imobiliária faz de melhor."
                {...register('description')}
              />
            </div>

            <div className="border-t border-line pt-5">
              <h3 className="section-title mb-1">Redes sociais (opcional)</h3>
              <p className="mb-3 text-xs text-slate-500">
                Os ícones das redes da imobiliária aparecem ao lado do botão de WhatsApp nos imóveis da sua carteira.
              </p>
              <div className="grid gap-4 sm:grid-cols-3">
                <Input label="Instagram" placeholder="@suaimobiliaria ou link" error={errors.instagramUrl?.message} {...register('instagramUrl')} />
                <Input label="Facebook" placeholder="facebook.com/suaimobiliaria" error={errors.facebookUrl?.message} {...register('facebookUrl')} />
                <Input label="TikTok" placeholder="@suaimobiliaria ou link" error={errors.tiktokUrl?.message} {...register('tiktokUrl')} />
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-5">
            <Button
              type="button"
              variant="outline"
              disabled={!isDirty || isSubmitting}
              onClick={() =>
                reset({
                  name: company.name,
                  cnpj: company.cnpj,
                  email: company.email,
                  phone: company.phone,
                  city: company.city,
                  state: company.state,
                  address: company.address,
                  description: company.description ?? '',
                  instagramUrl: company.instagramUrl ?? '',
                  facebookUrl: company.facebookUrl ?? '',
                  tiktokUrl: company.tiktokUrl ?? '',
                })
              }
            >
              Descartar alterações
            </Button>
            <Button type="submit" variant="accent" loading={isSubmitting} leftIcon={<Save className="h-4 w-4" />}>
              Salvar alterações
            </Button>
          </div>
        </form>

        <aside className="space-y-5">
          <section className="card p-5">
            <h3 className="section-title mb-4">Resumo da conta</h3>
            <dl className="space-y-3.5 text-[13px]">
              <div className="flex items-start gap-2.5">
                <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Plano atual</dt>
                  <dd className="font-medium text-navy-900">{company.planName}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Situação</dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">
                    <EntityStatusBadge status={company.status} />
                    {company.subscriptionStatus && <SubscriptionStatusBadge status={company.subscriptionStatus} />}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Equipe</dt>
                  <dd className="font-medium text-navy-900">
                    {company.membersCount} {company.membersCount === 1 ? 'pessoa vinculada' : 'pessoas vinculadas'}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <House className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Carteira</dt>
                  <dd className="font-medium text-navy-900">
                    {company.propertiesCount} {company.propertiesCount === 1 ? 'imóvel cadastrado' : 'imóveis cadastrados'}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Cliente desde</dt>
                  <dd className="font-medium text-navy-900">{formatDate(company.createdAt)}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">E-mail</dt>
                  <dd className="break-all font-medium text-navy-900">{company.email}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Telefone</dt>
                  <dd className="font-medium text-navy-900">{company.phone || 'Não informado'}</dd>
                </div>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-navy-100 bg-navy-50/70 p-5">
            <h3 className="text-sm font-bold text-navy-900">Plano, situação e carteira</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
              O plano, o status da conta e os limites de uso são administrados pelo master da plataforma. Para alterar seu plano, acesse a página de assinatura.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
