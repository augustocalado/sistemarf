import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Ban, Camera, House, KeyRound, Pencil, Plus, Search, Trash, UserCheck, UserRound } from 'lucide-react'
import { ResetPasswordModal, type ResetPasswordTarget } from '@/components/master/ResetPasswordModal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Feedback'
import { Input, Select } from '@/components/ui/Field'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { Avatar, PageHeader } from '@/components/ui/Misc'
import { EntityStatusBadge } from '@/components/ui/StatusBadges'
import { BRAZILIAN_STATES } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { storageService } from '@/services/storage/storageService'
import { userService, type UserView } from '@/services/users/userService'
import type { EntityStatus } from '@/types'
import { formatCurrency, formatDate } from '@/utils/format'
import { formatFileSize } from '@/utils/images'

const brokerSchema = z.object({
  name: z.string().trim().min(3, 'Informe o nome completo'),
  email: z.string().min(1, 'Informe o e-mail').email('E-mail inválido'),
  phone: z.string().trim().min(10, 'Informe um telefone com DDD'),
  creci: z.string(),
  specialty: z.string(),
  city: z.string().trim().min(2, 'Informe a cidade'),
  state: z.string().length(2, 'Selecione o estado'),
  companyId: z.string(),
  planId: z.string().min(1, 'Selecione o plano'),
  status: z.enum(['active', 'pending', 'suspended']),
  instagramUrl: z.string().trim().max(300, 'Link muito longo'),
  facebookUrl: z.string().trim().max(300, 'Link muito longo'),
  tiktokUrl: z.string().trim().max(300, 'Link muito longo'),
})

type BrokerFormValues = z.infer<typeof brokerSchema>

const emptyValues: BrokerFormValues = {
  name: '',
  email: '',
  phone: '',
  creci: '',
  specialty: '',
  city: '',
  state: 'SC',
  companyId: '',
  planId: 'plan_free',
  status: 'active',
  instagramUrl: '',
  facebookUrl: '',
  tiktokUrl: '',
}

export function BrokersPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [status, setStatus] = useState<EntityStatus | ''>('')
  const [companyId, setCompanyId] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<UserView | null>(null)
  const [resetTarget, setResetTarget] = useState<ResetPasswordTarget | null>(null)
  const [deleting, setDeleting] = useState<UserView | null>(null)
  const [busy, setBusy] = useState(false)
  const [avatarUrl, setAvatarUrl] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const photoInputRef = useRef<HTMLInputElement | null>(null)

  const { data: companies } = useQuery(() => repositories.companies.listAll(), [])
  const { data: plans } = useQuery(() => repositories.plans.list(), [])

  const { data: result, loading, reload } = useQuery(
    () =>
      userService.list({
        role: 'broker',
        search: debouncedSearch || undefined,
        status: status || undefined,
        companyId: companyId || undefined,
        page,
        pageSize,
        sortBy: 'name',
        sortDir: 'asc',
      }),
    [debouncedSearch, status, companyId, page, pageSize],
  )

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, status, companyId])

  const companyOptions = useMemo(() => (companies ?? []).map((c) => ({ value: c.id, label: c.name })), [companies])
  const companyMap = useMemo(() => new Map((companies ?? []).map((c) => [c.id, c.name])), [companies])

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<BrokerFormValues>({ resolver: zodResolver(brokerSchema), defaultValues: emptyValues })

  const openCreate = () => {
    setEditing(null)
    setAvatarUrl('')
    reset(emptyValues)
    setFormOpen(true)
  }

  const openEdit = (broker: UserView) => {
    setEditing(broker)
    setAvatarUrl(broker.avatarUrl ?? '')
    reset({
      name: broker.name,
      email: broker.email,
      phone: broker.phone,
      creci: broker.creci ?? '',
      specialty: broker.specialty ?? '',
      city: broker.city,
      state: broker.state,
      companyId: broker.companyId ?? '',
      planId: broker.planId ?? 'plan_free',
      status: broker.status,
      instagramUrl: broker.instagramUrl ?? '',
      facebookUrl: broker.facebookUrl ?? '',
      tiktokUrl: broker.tiktokUrl ?? '',
    })
    setFormOpen(true)
  }

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file || !session) return
    setUploadingPhoto(true)
    try {
      const res = await storageService.uploadImage(file, {
        folder: 'avatars',
        maxDimension: 400,
        maxBytes: 45_000,
        ownerId: editing?.id ?? session.userId,
      })
      setAvatarUrl(res.url)
      toast.success(`Foto carregada (${formatFileSize(res.compressedBytes)}). Clique em salvar para aplicar.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar a foto.')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    if (!session) return
    try {
      if (editing) {
        await userService.update(
          editing.id,
          {
            name: values.name.trim(),
            email: values.email.trim().toLowerCase(),
            phone: values.phone.trim(),
            creci: values.creci.trim() || undefined,
            specialty: values.specialty.trim() || undefined,
            city: values.city.trim(),
            state: values.state,
            companyId: values.companyId || null,
            planId: values.planId,
            status: values.status,
            avatarUrl: avatarUrl || '',
            instagramUrl: values.instagramUrl.trim(),
            facebookUrl: values.facebookUrl.trim(),
            tiktokUrl: values.tiktokUrl.trim(),
          },
          session,
        )
        toast.success(`Cadastro de ${values.name} atualizado.`)
      } else {
        await userService.createBroker(
          {
            name: values.name.trim(),
            email: values.email,
            phone: values.phone,
            creci: values.creci.trim() || undefined,
            specialty: values.specialty.trim() || undefined,
            city: values.city.trim(),
            state: values.state,
            companyId: values.companyId || null,
            planId: values.planId,
            status: values.status,
            avatarUrl: avatarUrl || undefined,
            instagramUrl: values.instagramUrl.trim() || undefined,
            facebookUrl: values.facebookUrl.trim() || undefined,
            tiktokUrl: values.tiktokUrl.trim() || undefined,
          },
          session,
        )
        toast.success(`Corretor ${values.name} cadastrado com sucesso.`)
      }
      setFormOpen(false)
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar o corretor.')
    }
  })

  const toggleStatus = async (broker: UserView) => {
    if (!session) return
    const next: EntityStatus = broker.status === 'active' ? 'suspended' : 'active'
    try {
      await userService.setStatus(broker.id, next, session)
      toast.success(next === 'active' ? `${broker.name} foi reativado.` : `${broker.name} foi suspenso.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível alterar o status.')
    }
  }

  const confirmDelete = async () => {
    if (!session || !deleting) return
    setBusy(true)
    try {
      await userService.remove(deleting.id, session)
      toast.success(`Corretor ${deleting.name} excluído.`)
      setDeleting(null)
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível excluir o corretor.')
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<UserView>[] = [
    {
      key: 'name',
      header: 'Corretor',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={row.name} src={row.avatarUrl} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-navy-900">{row.name}</p>
            <p className="truncate text-xs text-slate-500">{row.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'company',
      header: 'Imobiliária',
      render: (row) =>
        row.companyId ? (
          <span className="text-[13px] font-medium text-navy-800">{companyMap.get(row.companyId) ?? row.companyName ?? '—'}</span>
        ) : (
          <Badge tone="slate">Autônomo</Badge>
        ),
    },
    { key: 'creci', header: 'CRECI', hideOnMobile: true, render: (row) => <span className="text-xs text-slate-600">{row.creci || '—'}</span> },
    { key: 'plan', header: 'Plano', hideOnMobile: true, render: (row) => <Badge tone={row.planId === 'plan_free' ? 'slate' : 'navy'}>{row.planName ?? 'Gratuito'}</Badge> },
    {
      key: 'propertiesCount',
      header: 'Imóveis',
      align: 'center',
      render: (row) => (
        <Badge tone={row.propertiesCount > 0 ? 'navy' : 'slate'}>
          <House className="h-3 w-3" />
          {row.propertiesCount}
        </Badge>
      ),
    },
    { key: 'status', header: 'Status', render: (row) => <EntityStatusBadge status={row.status} /> },
    { key: 'createdAt', header: 'Cadastro', sortable: true, hideOnMobile: true, render: (row) => <span className="text-xs whitespace-nowrap text-slate-500">{formatDate(row.createdAt)}</span> },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => toggleStatus(row)}
            title={row.status === 'active' ? 'Suspender acesso' : 'Reativar acesso'}
            aria-label={row.status === 'active' ? 'Suspender acesso' : 'Reativar acesso'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-amber-50 hover:text-amber-600"
          >
            {row.status === 'active' ? <Ban className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setResetTarget({ userId: row.id, name: row.name, email: row.email })}
            title="Alterar senha do corretor"
            aria-label={`Alterar senha de ${row.name}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-sky-50 hover:text-sky-700"
          >
            <KeyRound className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => openEdit(row)}
            title="Editar corretor"
            aria-label="Editar corretor"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleting(row)}
            title="Excluir corretor"
            aria-label="Excluir corretor"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
          >
            <Trash className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        eyebrow="Plataforma"
        title="Corretores"
        subtitle="Gerencie os corretores autônomos e vinculados às imobiliárias cadastradas na plataforma."
        actions={
          <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Novo corretor
          </Button>
        }
      />

      <div className="card mb-4 flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, e-mail, CRECI ou cidade..."
            className="field-input pl-10"
            aria-label="Buscar corretores"
          />
        </div>
        <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className="field-input md:w-52" aria-label="Filtrar por imobiliária">
          <option value="">Todas as imobiliárias</option>
          {companyOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as EntityStatus | '')} className="field-input md:w-40" aria-label="Filtrar por status">
          <option value="">Todos os status</option>
          <option value="active">Ativos</option>
          <option value="pending">Pendentes</option>
          <option value="suspended">Suspensos</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        data={result?.data ?? []}
        rowKey={(row) => row.id}
        loading={loading}
        sort={null}
        empty={
          <EmptyState
            icon={<UserRound className="h-7 w-7" />}
            title="Nenhum corretor encontrado"
            description="Ajuste os filtros de busca ou cadastre um novo corretor na plataforma."
            action={
              <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                Cadastrar corretor
              </Button>
            }
          />
        }
        footer={
          result && result.total > 0 ? (
            <Pagination
              page={page}
              totalPages={Math.max(1, result.totalPages)}
              total={result.total}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setPage(1)
              }}
              itemLabel="corretores"
            />
          ) : undefined
        }
      />

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        size="lg"
        title={editing ? `Editar corretor — ${editing.name}` : 'Cadastrar novo corretor'}
        description={editing ? 'Atualize os dados cadastrais, vínculo e status do corretor.' : 'Cadastre o perfil do corretor, vínculo e plano ativo.'}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" form="broker-form" variant="accent" loading={isSubmitting}>
              {editing ? 'Salvar alterações' : 'Cadastrar corretor'}
            </Button>
          </>
        }
      >
        <form id="broker-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="flex items-center gap-4 rounded-xl border border-line bg-slate-50/70 p-3.5">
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
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => photoInputRef.current?.click()}
              title="Clique para enviar ou trocar a foto do corretor"
              className="group relative shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-accent-500"
            >
              <Avatar name={editing?.name || 'Corretor'} src={avatarUrl || undefined} size="lg" />
              <span className="absolute right-0 bottom-0 flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-white ring-2 ring-white transition group-hover:bg-accent-500">
                <Camera className="h-3 w-3" />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-navy-900">Foto do corretor (opcional)</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Clique no ícone ou no botão ao lado para enviar a foto.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" loading={uploadingPhoto} leftIcon={<Camera className="h-3.5 w-3.5" />} onClick={() => photoInputRef.current?.click()}>
                  {avatarUrl ? 'Trocar foto' : 'Enviar foto'}
                </Button>
                {avatarUrl && (
                  <Button type="button" variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" onClick={() => setAvatarUrl('')}>
                    Remover
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Nome completo" required placeholder="Ex.: Ana Beatriz Souza" error={errors.name?.message} {...register('name')} />
            <Input label="E-mail de acesso" type="email" required placeholder="corretor@email.com" error={errors.email?.message} {...register('email')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Telefone / WhatsApp" required placeholder="(47) 99999-0000" error={errors.phone?.message} {...register('phone')} />
            <Input label="CRECI" placeholder="CRECI/12345-F" error={errors.creci?.message} {...register('creci')} />
            <Input label="Especialidade" placeholder="Ex.: Alto padrão" error={errors.specialty?.message} {...register('specialty')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Cidade" required placeholder="Ex.: Balneário Camboriú" error={errors.city?.message} {...register('city')} />
            <Select label="Estado" required options={BRAZILIAN_STATES.map((uf) => ({ value: uf, label: uf }))} error={errors.state?.message} {...register('state')} />
            <Select label="Status" required options={[{ value: 'active', label: 'Ativo' }, { value: 'pending', label: 'Pendente' }, { value: 'suspended', label: 'Suspenso' }]} error={errors.status?.message} {...register('status')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Imobiliária"
              options={companyOptions}
              placeholder="Autônomo (sem vínculo)"
              hint="Ao vincular, o corretor passa a fazer parte da equipe da imobiliária."
              error={errors.companyId?.message}
              {...register('companyId')}
            />
            <Select
              label="Plano"
              required
              options={(plans ?? []).map((p) => ({ value: p.id, label: `${p.name} — ${p.priceMonthly === 0 ? 'grátis' : `${formatCurrency(p.priceMonthly, true)}/mês`}` }))}
              error={errors.planId?.message}
              {...register('planId')}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Instagram (opcional)" placeholder="@corretor" error={errors.instagramUrl?.message} {...register('instagramUrl')} />
            <Input label="Facebook (opcional)" placeholder="facebook.com/..." error={errors.facebookUrl?.message} {...register('facebookUrl')} />
            <Input label="TikTok (opcional)" placeholder="@corretor" error={errors.tiktokUrl?.message} {...register('tiktokUrl')} />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Excluir corretor"
        message={`Tem certeza que deseja excluir ${deleting?.name ?? ''}? O acesso e os favoritos vinculados a este corretor serão removidos. Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir corretor"
      />

      <ResetPasswordModal target={resetTarget} onClose={() => setResetTarget(null)} onSuccess={reload} />
    </div>
  )
}
