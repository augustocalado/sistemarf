import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { BadgeCheck, BuildingComplex, Camera, CreditCard, Mail, MapPin, Phone, Save, ShieldCheck, Trash, UserRound } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { Avatar, PageHeader } from '@/components/ui/Misc'
import { EntityStatusBadge } from '@/components/ui/StatusBadges'
import { BRAZILIAN_STATES, ROLE_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { userService } from '@/services/users/userService'
import { formatDate, maskPhone } from '@/utils/format'
import { storageService } from '@/services/storage/storageService'
import { formatFileSize } from '@/utils/images'

const schema = z.object({
  name: z.string().trim().min(3, 'Informe seu nome completo'),
  phone: z.string().trim().refine((v) => v.replace(/\D/g, '').length >= 10, 'Informe um telefone com DDD'),
  city: z.string().trim().min(2, 'Informe sua cidade'),
  state: z.string().length(2, 'Selecione o estado'),
  specialty: z.string().trim().max(90, 'Use no máximo 90 caracteres'),
  creci: z.string().trim().max(24, 'Use no máximo 24 caracteres'),
  bio: z.string().trim().max(600, 'Use no máximo 600 caracteres'),
  instagramUrl: z.string().trim().max(300, 'Use no máximo 300 caracteres'),
  facebookUrl: z.string().trim().max(300, 'Use no máximo 300 caracteres'),
  tiktokUrl: z.string().trim().max(300, 'Use no máximo 300 caracteres'),
})

type FormValues = z.infer<typeof schema>

const STATE_OPTIONS = BRAZILIAN_STATES.map((s) => ({ value: s, label: s }))

export function ProfilePage() {
  const { session, refreshUser } = useAuth()
  const { toast } = useToast()
  const userId = session?.userId ?? ''
  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  const { data: user, loading, error, reload } = useQuery(
    () => (userId ? userService.getById(userId) : Promise.resolve(null)),
    [userId],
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
    defaultValues: { name: '', phone: '', city: '', state: 'SC', specialty: '', creci: '', bio: '', instagramUrl: '', facebookUrl: '', tiktokUrl: '' },
  })

  useEffect(() => {
    if (!user) return
    reset({
      name: user.name,
      phone: user.phone,
      city: user.city,
      state: user.state,
      specialty: user.specialty ?? '',
      creci: user.creci ?? '',
      bio: user.bio ?? '',
      instagramUrl: user.instagramUrl ?? '',
      facebookUrl: user.facebookUrl ?? '',
      tiktokUrl: user.tiktokUrl ?? '',
    })
  }, [user, reset])

  const onSubmit = handleSubmit(async (values) => {
    if (!session) return
    try {
      await userService.updateProfile(
        session.userId,
        {
          name: values.name.trim(),
          phone: values.phone.trim(),
          city: values.city.trim(),
          state: values.state,
          specialty: values.specialty.trim() || undefined,
          creci: values.creci.trim() || undefined,
          bio: values.bio.trim() || undefined,
          instagramUrl: values.instagramUrl.trim(),
          facebookUrl: values.facebookUrl.trim(),
          tiktokUrl: values.tiktokUrl.trim(),
        },
        session,
      )
      await refreshUser()
      toast.success('Seus dados profissionais foram atualizados.')
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar o perfil.')
    }
  })

  if (error) return <ErrorState message={error} onRetry={reload} />

  if (loading && !user) {
    return (
      <div>
        <PageHeader eyebrow="Minha conta" title="Perfil profissional" subtitle="Carregando seus dados..." />
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <Skeleton className="h-[420px] w-full rounded-2xl" />
          <Skeleton className="h-[300px] w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  if (!user) return null

  const bioLength = (watch('bio') ?? '').length

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file || !session) return
    setUploadingPhoto(true)
    try {
      const previousAvatar = user.avatarUrl
      const res = await storageService.uploadImage(file, {
        folder: 'avatars',
        maxDimension: 400,
        maxBytes: 45_000,
        ownerId: session.userId,
      })
      await userService.updateProfile(session.userId, { avatarUrl: res.url }, session)
      if (previousAvatar && previousAvatar !== res.url) {
        void storageService.deleteFile(previousAvatar)
      }
      await refreshUser()
      reload()
      toast.success(`Foto de perfil atualizada (${formatFileSize(res.compressedBytes)}).`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar a foto.')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleRemovePhoto = async () => {
    if (!session) return
    setUploadingPhoto(true)
    try {
      const previousAvatar = user.avatarUrl
      await userService.updateProfile(session.userId, { avatarUrl: '' }, session)
      if (previousAvatar) void storageService.deleteFile(previousAvatar)
      await refreshUser()
      reload()
      toast.info('Foto de perfil removida.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível remover a foto.')
    } finally {
      setUploadingPhoto(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Minha conta"
        title="Perfil profissional"
        subtitle="Mantenha seus dados atualizados para transmitir confiança aos clientes e imobiliárias parceiras."
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <form onSubmit={onSubmit} className="card p-5 sm:p-6" noValidate>
          <div className="mb-6 flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-center">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                title={user.avatarUrl ? 'Clique para trocar sua foto' : 'Clique para enviar sua foto'}
                aria-label={user.avatarUrl ? 'Trocar foto de perfil' : 'Enviar foto de perfil'}
                className="group relative self-start rounded-full focus:outline-none focus:ring-2 focus:ring-accent-500 focus:ring-offset-2 disabled:opacity-60"
              >
                <Avatar name={user.name} src={user.avatarUrl} size="xl" />
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-navy-950/50 text-white opacity-0 transition group-hover:opacity-100">
                  <Camera className="h-5 w-5" />
                </span>
                <span className="absolute right-0 bottom-0 flex h-7 w-7 items-center justify-center rounded-full bg-navy-900 text-white shadow-sm ring-2 ring-white transition group-hover:bg-accent-500">
                  <Camera className="h-3.5 w-3.5" />
                </span>
              </button>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-navy-900">{user.name}</h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  {user.specialty || 'Corretor de imóveis'} · {user.city}/{user.state}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone="navy">{ROLE_LABELS[user.role]}</Badge>
                  <EntityStatusBadge status={user.status} />
                  {user.creci && (
                    <Badge tone="slate">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      {user.creci}
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handlePhotoUpload(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={uploadingPhoto}
                leftIcon={<Camera className="h-4 w-4" />}
                onClick={() => photoInputRef.current?.click()}
              >
                {user.avatarUrl ? 'Trocar foto' : 'Enviar foto'}
              </Button>
              {user.avatarUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={uploadingPhoto}
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  leftIcon={<Trash className="h-4 w-4" />}
                  onClick={() => void handleRemovePhoto()}
                >
                  Remover
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-5">
            <div>
              <h3 className="section-title mb-3">Dados pessoais</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Nome completo" required error={errors.name?.message} placeholder="Seu nome completo" {...register('name')} />
                <Input
                  label="Telefone / WhatsApp"
                  id="phone"
                  required
                  error={errors.phone?.message}
                  placeholder="(00) 00000-0000"
                  value={watch('phone')}
                  onChange={(e) => setValue('phone', maskPhone(e.target.value), { shouldValidate: true, shouldDirty: true })}
                  onBlur={() => setValue('phone', watch('phone'), { shouldValidate: true })}
                />
                <Input label="E-mail de acesso" value={user.email} disabled readOnly hint="O e-mail de login só pode ser alterado pelo administrador." />
                <div className="grid grid-cols-[1fr_110px] gap-3">
                  <Input label="Cidade" required error={errors.city?.message} placeholder="Ex.: Balneário Camboriú" {...register('city')} />
                  <Select label="UF" required options={STATE_OPTIONS} error={errors.state?.message} {...register('state')} />
                </div>
              </div>
            </div>

            <div className="border-t border-line pt-5">
              <h3 className="section-title mb-3">Atuação profissional</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="CRECI" error={errors.creci?.message} placeholder="Ex.: CRECI/12345-F" {...register('creci')} />
                <Input label="Especialidade" error={errors.specialty?.message} placeholder="Ex.: Alto padrão e lançamentos no litoral" {...register('specialty')} />
              </div>
              <div className="mt-4">
                <Textarea
                  label="Apresentação profissional"
                  rows={5}
                  error={errors.bio?.message}
                  hint={`${bioLength}/600 caracteres — conte sua experiência, regiões de atuação e diferenciais.`}
                  placeholder="Fale um pouco sobre sua trajetória, regiões onde atua e como você atende seus clientes."
                  {...register('bio')}
                />
              </div>
            </div>

            <div className="border-t border-line pt-5">
              <h3 className="section-title mb-1">Redes sociais (opcional)</h3>
              <p className="mb-3 text-xs text-slate-500">
                Os ícones das suas redes aparecem ao lado do botão de WhatsApp nos imóveis que você anunciar.
              </p>
              <div className="grid gap-4 sm:grid-cols-3">
                <Input label="Instagram" placeholder="@seuinstagram ou link" error={errors.instagramUrl?.message} {...register('instagramUrl')} />
                <Input label="Facebook" placeholder="facebook.com/suapagina" error={errors.facebookUrl?.message} {...register('facebookUrl')} />
                <Input label="TikTok" placeholder="@seutiktok ou link" error={errors.tiktokUrl?.message} {...register('tiktokUrl')} />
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
                  name: user.name,
                  phone: user.phone,
                  city: user.city,
                  state: user.state,
                  specialty: user.specialty ?? '',
                  creci: user.creci ?? '',
                  bio: user.bio ?? '',
                  instagramUrl: user.instagramUrl ?? '',
                  facebookUrl: user.facebookUrl ?? '',
                  tiktokUrl: user.tiktokUrl ?? '',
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
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">E-mail</dt>
                  <dd className="break-all font-medium text-navy-900">{user.email}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Telefone</dt>
                  <dd className="font-medium text-navy-900">{user.phone || 'Não informado'}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Localização</dt>
                  <dd className="font-medium text-navy-900">
                    {user.city}/{user.state}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <BuildingComplex className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Imobiliária</dt>
                  <dd className="font-medium text-navy-900">{user.companyName ?? 'Corretor autônomo'}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Plano atual</dt>
                  <dd className="font-medium text-navy-900">{user.planName ?? 'Sem plano'}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Conta criada em</dt>
                  <dd className="font-medium text-navy-900">{formatDate(user.createdAt)}</dd>
                </div>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-navy-100 bg-navy-50/70 p-5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-navy-700 shadow-sm">
              <UserRound className="h-4.5 w-4.5" />
            </span>
            <h3 className="mt-3 text-sm font-bold text-navy-900">Perfil completo, mais oportunidades</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
              Um perfil com CRECI, especialidade e apresentação bem preenchidos passa mais credibilidade no momento de compartilhar um imóvel com o cliente.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
