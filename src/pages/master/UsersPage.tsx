import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Ban, BuildingComplex, Camera, Clock, Eye, EyeOff, House, KeyRound, Plus, Search, Shield, ShieldCheck, Trash, UserCheck, UserRound, Users as UsersIcon } from 'lucide-react'
import { ResetPasswordModal, type ResetPasswordTarget } from '@/components/master/ResetPasswordModal'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Feedback'
import { Input, Select } from '@/components/ui/Field'
import { PasswordRequirements } from '@/components/ui/PasswordRequirements'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { Avatar, PageHeader } from '@/components/ui/Misc'
import { EntityStatusBadge } from '@/components/ui/StatusBadges'
import { BRAZILIAN_STATES, ROLE_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { storageService } from '@/services/storage/storageService'
import { userService, type UserView } from '@/services/users/userService'
import type { EntityStatus, Role } from '@/types'
import { formatCurrency, formatDate, formatDateTime, maskCnpj, maskPhone } from '@/utils/format'
import { formatFileSize } from '@/utils/images'
import { strongPasswordSchema } from '@/utils/password'

const ROLE_TONES: Record<Role, BadgeTone> = {
  master: 'navy',
  admin: 'blue',
  broker: 'orange',
  company: 'green',
}

const ROLE_ICONS: Record<Role, typeof UserRound> = {
  master: ShieldCheck,
  admin: Shield,
  broker: UserRound,
  company: BuildingComplex,
}

const createUserSchema = z
  .object({
    role: z.enum(['admin', 'broker', 'company']),
    name: z.string().trim().min(3, 'Informe o nome completo (mín. 3 caracteres)'),
    email: z.string().trim().email('Informe um e-mail válido'),
    password: strongPasswordSchema,
    phone: z.string().trim(),
    city: z.string().trim().min(2, 'Informe a cidade'),
    state: z.string().length(2, 'Selecione a UF'),
    creci: z.string().trim(),
    companyName: z.string().trim(),
    cnpj: z.string().trim(),
    planId: z.string(),
    instagramUrl: z.string().trim().max(300, 'Link muito longo'),
    facebookUrl: z.string().trim().max(300, 'Link muito longo'),
    tiktokUrl: z.string().trim().max(300, 'Link muito longo'),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'company') {
      if (data.companyName.length < 3) {
        ctx.addIssue({ code: 'custom', path: ['companyName'], message: 'Informe o nome da imobiliária' })
      }
      if (data.cnpj.replace(/\D/g, '').length !== 14) {
        ctx.addIssue({ code: 'custom', path: ['cnpj'], message: 'Informe um CNPJ válido com 14 dígitos' })
      }
    }
  })

type CreateUserValues = z.infer<typeof createUserSchema>

const EMPTY_CREATE_VALUES: CreateUserValues = {
  role: 'admin',
  name: '',
  email: '',
  password: '',
  phone: '',
  city: 'Santos',
  state: 'SP',
  creci: '',
  companyName: '',
  cnpj: '',
  planId: 'plan_free',
  instagramUrl: '',
  facebookUrl: '',
  tiktokUrl: '',
}

export function UsersPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [role, setRole] = useState<Role | ''>('')
  const [status, setStatus] = useState<EntityStatus | ''>('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [viewing, setViewing] = useState<UserView | null>(null)
  const [resetTarget, setResetTarget] = useState<ResetPasswordTarget | null>(null)
  const [deleting, setDeleting] = useState<UserView | null>(null)
  const [purging, setPurging] = useState<UserView | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [createAvatarUrl, setCreateAvatarUrl] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const createPhotoInputRef = useRef<HTMLInputElement | null>(null)
  const viewPhotoInputRef = useRef<HTMLInputElement | null>(null)

  const { data: plans } = useQuery(() => repositories.plans.list({ status: 'active' }), [])

  const { data: result, loading, reload } = useQuery(
    () =>
      userService.list({
        search: debouncedSearch || undefined,
        role: role || undefined,
        status: status || undefined,
        page,
        pageSize,
        sortBy: 'createdAt',
        sortDir: 'desc',
      }),
    [debouncedSearch, role, status, page, pageSize],
  )

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, role, status])

  const { data: summary, reload: reloadSummary } = useQuery(
    async () => {
      const [all, subs] = await Promise.all([repositories.users.list({ pageSize: 1000 }), repositories.subscriptions.listAll()])
      const byRole: Record<Role, number> = { master: 0, admin: 0, broker: 0, company: 0 }
      all.data.forEach((u) => {
        byRole[u.role] += 1
      })
      return { total: all.total, byRole, activeSubs: subs.filter((s) => s.status === 'active').length }
    },
    [],
  )

  const { data: scheduledDeletions, reload: reloadScheduled } = useQuery(() => userService.listScheduledDeletions(), [])

  const createForm = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: EMPTY_CREATE_VALUES,
  })
  const createRole = createForm.watch('role')
  const createPassword = createForm.watch('password')

  const refreshAll = () => {
    reload()
    reloadSummary()
    reloadScheduled()
  }

  const openCreateModal = () => {
    createForm.reset(EMPTY_CREATE_VALUES)
    setCreateAvatarUrl('')
    setShowPassword(false)
    setCreateOpen(true)
  }

  const handleCreatePhotoUpload = async (file: File | undefined) => {
    if (!file || !session) return
    setUploadingPhoto(true)
    try {
      const res = await storageService.uploadImage(file, {
        folder: createRole === 'company' ? 'companies' : 'avatars',
        maxDimension: 400,
        maxBytes: 45_000,
        ownerId: session.userId,
      })
      setCreateAvatarUrl(res.url)
      toast.success(`Foto carregada (${formatFileSize(res.compressedBytes)}).`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar a foto.')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleViewingPhotoUpload = async (file: File | undefined) => {
    if (!file || !session || !viewing) return
    setUploadingPhoto(true)
    try {
      const res = await storageService.uploadImage(file, {
        folder: viewing.role === 'company' ? 'companies' : 'avatars',
        maxDimension: 400,
        maxBytes: 45_000,
        ownerId: viewing.id,
      })
      await userService.update(viewing.id, { avatarUrl: res.url }, session)
      setViewing({ ...viewing, avatarUrl: res.url })
      refreshAll()
      toast.success(`Foto de ${viewing.name} atualizada!`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível atualizar a foto.')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const onCreateSubmit = createForm.handleSubmit(async (values) => {
    if (!session) return
    try {
      const created = await userService.createUserByMaster(
        {
          name: values.name,
          email: values.email,
          password: values.password,
          role: values.role,
          phone: values.phone,
          city: values.city,
          state: values.state,
          creci: values.role === 'broker' ? values.creci || undefined : undefined,
          companyName: values.role === 'company' ? values.companyName : undefined,
          cnpj: values.role === 'company' ? values.cnpj : undefined,
          planId: values.role === 'admin' ? null : values.planId || (values.role === 'company' ? 'plan_empresa' : 'plan_free'),
          avatarUrl: createAvatarUrl || undefined,
          instagramUrl: values.instagramUrl.trim() || undefined,
          facebookUrl: values.facebookUrl.trim() || undefined,
          tiktokUrl: values.tiktokUrl.trim() || undefined,
        },
        session,
      )
      toast.success(`Usuário ${created.name} (${ROLE_LABELS[created.role]}) criado e liberado para login.`)
      setCreateOpen(false)
      refreshAll()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível cadastrar o usuário.')
    }
  })

  const viewers = useMemo(() => result?.data ?? [], [result])

  const toggleStatus = async (user: UserView) => {
    if (!session) return
    const next: EntityStatus = user.status === 'active' ? 'suspended' : 'active'
    try {
      await userService.setStatus(user.id, next, session)
      toast.success(next === 'active' ? `Acesso de ${user.name} reativado.` : `Acesso de ${user.name} suspenso.`)
      refreshAll()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível alterar o status.')
    }
  }

  const confirmDelete = async () => {
    if (!session || !deleting) return
    setBusy(true)
    try {
      await userService.remove(deleting.id, session)
      toast.success(
        `Acesso de ${deleting.name} removido imediatamente do Supabase Auth. Todos os dados vinculados serão excluídos automaticamente em 5 dias.`,
      )
      setDeleting(null)
      refreshAll()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível excluir o usuário.')
    } finally {
      setBusy(false)
    }
  }

  const confirmPurgeNow = async () => {
    if (!session || !purging) return
    setBusy(true)
    try {
      await userService.purgeNow(purging.id, session)
      toast.success(`Todos os registros vinculados a ${purging.name} foram excluídos definitivamente do banco de dados.`)
      setPurging(null)
      refreshAll()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível concluir a limpeza definitiva.')
    } finally {
      setBusy(false)
    }
  }

  const planOptions = (plans ?? [])
    .filter((p) => (createRole === 'company' ? p.id !== 'plan_free' : true))
    .map((p) => ({
      value: p.id,
      label: `${p.name} — ${p.priceMonthly === 0 ? 'grátis' : `${formatCurrency(p.priceMonthly, true)}/mês`}`,
    }))

  const columns: Column<UserView>[] = [
    {
      key: 'name',
      header: 'Usuário',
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
    { key: 'role', header: 'Perfil', render: (row) => <Badge tone={ROLE_TONES[row.role]}>{ROLE_LABELS[row.role]}</Badge> },
    {
      key: 'company',
      header: 'Vínculo',
      hideOnMobile: true,
      render: (row) => (
        <span className="text-xs text-slate-600">
          {row.companyName ?? (row.role === 'master' ? 'Plataforma (Master)' : row.role === 'admin' ? 'Moderação e Cadastros' : 'Autônomo')}
        </span>
      ),
    },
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
    { key: 'lastAccessAt', header: 'Último acesso', hideOnMobile: true, render: (row) => <span className="text-xs whitespace-nowrap text-slate-500">{row.lastAccessAt ? formatDateTime(row.lastAccessAt) : 'Nunca acessou'}</span> },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (row) => {
        const isSelf = row.id === session?.userId
        return (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => setViewing(row)}
              title="Ver detalhes"
              aria-label="Ver detalhes do usuário"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
            >
              <Eye className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setResetTarget({ userId: row.id, name: row.name, email: row.email })}
              title="Alterar senha do usuário"
              aria-label={`Alterar senha de ${row.name}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-sky-50 hover:text-sky-700"
            >
              <KeyRound className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => toggleStatus(row)}
              disabled={isSelf}
              title={isSelf ? 'Você não pode alterar sua própria conta' : row.status === 'active' ? 'Suspender acesso' : 'Reativar acesso'}
              aria-label={row.status === 'active' ? 'Suspender acesso' : 'Reativar acesso'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-amber-50 hover:text-amber-600 disabled:cursor-not-allowed disabled:opacity-30"
            >
              {row.status === 'active' ? <Ban className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setDeleting(row)}
              disabled={isSelf}
              title={isSelf ? 'Você não pode excluir sua própria conta' : 'Excluir usuário'}
              aria-label="Excluir usuário"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <Trash className="h-4 w-4" />
            </button>
          </div>
        )
      },
    },
  ]

  const ViewIcon = viewing ? ROLE_ICONS[viewing.role] : UserRound

  return (
    <div>
      <PageHeader
        eyebrow="Plataforma"
        title="Usuários"
        subtitle="Gerencie todos os acessos da plataforma: administradores de moderação, corretores e imobiliárias."
        actions={
          <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateModal}>
            Novo usuário
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total de contas', value: summary?.total, icon: UsersIcon, tone: 'bg-navy-50 text-navy-800' },
          { label: 'Administradores', value: summary ? summary.byRole.master + summary.byRole.admin : undefined, icon: Shield, tone: 'bg-sky-50 text-sky-600' },
          { label: 'Corretores', value: summary?.byRole.broker, icon: UserRound, tone: 'bg-accent-50 text-accent-600' },
          { label: 'Imobiliárias', value: summary?.byRole.company, icon: BuildingComplex, tone: 'bg-emerald-50 text-emerald-600' },
        ].map((item) => (
          <div key={item.label} className="card flex items-center gap-3 p-4">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.tone}`}>
              <item.icon className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">{item.label}</p>
              <p className="font-display text-xl leading-tight font-extrabold text-navy-900">{item.value ?? '—'}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card mb-4 flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, e-mail ou cidade..."
            className="field-input pl-10"
            aria-label="Buscar usuários"
          />
        </div>
        <select value={role} onChange={(e) => setRole(e.target.value as Role | '')} className="field-input md:w-52" aria-label="Filtrar por perfil">
          <option value="">Todos os perfis</option>
          <option value="master">Administrador Master</option>
          <option value="admin">Administrador (moderação)</option>
          <option value="broker">Corretor</option>
          <option value="company">Imobiliária</option>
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
        data={viewers}
        rowKey={(row) => row.id}
        loading={loading}
        empty={<EmptyState icon={<UsersIcon className="h-7 w-7" />} title="Nenhum usuário encontrado" description="Tente ajustar a busca ou os filtros de perfil e status." />}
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
              itemLabel="usuários"
            />
          ) : undefined
        }
      />

      {scheduledDeletions && scheduledDeletions.length > 0 && (
        <section className="card mt-6 border-amber-200/90 bg-amber-50/40 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <Clock className="h-4.5 w-4.5" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-navy-900">
                  Exclusões agendadas — limpeza automática em 5 dias ({scheduledDeletions.length})
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  Estes usuários já foram removidos do Supabase Auth e ocultados do site. Imóveis, banners, assinaturas, pagamentos, PDFs e demais registros ligados a eles serão apagados definitivamente na data indicada.
                </p>
              </div>
            </div>
          </div>
          <div className="mt-4 divide-y divide-amber-200/70 rounded-xl border border-amber-200/80 bg-white">
            {scheduledDeletions.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-navy-900">
                    {u.name} <span className="font-normal text-slate-500">({u.email})</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {ROLE_LABELS[u.role]} · {u.propertiesCount} imóvel(is) · Limpeza definitiva prevista:{' '}
                    <strong className="text-amber-800">{u.purgeAfter ? formatDateTime(u.purgeAfter) : 'em até 5 dias'}</strong>
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<Trash className="h-3.5 w-3.5 text-red-600" />}
                  onClick={() => setPurging(u)}
                >
                  Excluir tudo agora
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Modal de criação de usuário (Admin não master / Corretor / Imobiliária) */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        size="lg"
        title="Cadastrar novo usuário"
        description="A conta é criada diretamente no Supabase Auth já confirmada e pronta para login."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={createForm.formState.isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" form="create-user-form" variant="accent" loading={createForm.formState.isSubmitting} leftIcon={<Plus className="h-4 w-4" />}>
              Criar usuário
            </Button>
          </>
        }
      >
        <form id="create-user-form" onSubmit={onCreateSubmit} className="space-y-4" noValidate>
          <Select
            label="Perfil de acesso"
            required
            options={[
              { value: 'admin', label: 'Administrador (não master — apenas cadastros e moderação)' },
              { value: 'broker', label: 'Corretor' },
              { value: 'company', label: 'Imobiliária' },
            ]}
            error={createForm.formState.errors.role?.message}
            {...createForm.register('role')}
          />

          {createRole === 'admin' && (
            <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-3 text-xs leading-relaxed text-sky-900">
              <Shield className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <span>
                <strong>Escopo restrito (não master):</strong> este administrador poderá gerenciar apenas{' '}
                <strong>Imóveis, Empreendimentos, Construtoras, Banners e Importações/PDFs</strong>. Não terá acesso a
                Usuários, Corretores, Imobiliárias, Planos, Financeiro, Relatórios, Logs ou Configurações.
              </span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Nome completo"
              required
              placeholder="Ex.: Mariana Alves"
              error={createForm.formState.errors.name?.message}
              {...createForm.register('name')}
            />
            <Input
              label="E-mail de login"
              type="email"
              required
              placeholder="usuario@portallitoraneo.com.br"
              error={createForm.formState.errors.email?.message}
              {...createForm.register('email')}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Senha inicial"
              type={showPassword ? 'text' : 'password'}
              required
              placeholder="Ex.: Senha@123"
              error={createForm.formState.errors.password?.message}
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
              {...createForm.register('password')}
            />
            <Input
              label="Telefone / WhatsApp"
              placeholder="(13) 99999-0000"
              error={createForm.formState.errors.phone?.message}
              value={createForm.watch('phone')}
              onChange={(e) => createForm.setValue('phone', maskPhone(e.target.value), { shouldValidate: true })}
            />
          </div>

          <PasswordRequirements password={createPassword ?? ''} />

          {createRole === 'company' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Nome da imobiliária"
                required
                placeholder="Ex.: Litoral Prime Imóveis"
                error={createForm.formState.errors.companyName?.message}
                {...createForm.register('companyName')}
              />
              <Input
                label="CNPJ"
                required
                placeholder="00.000.000/0000-00"
                error={createForm.formState.errors.cnpj?.message}
                value={createForm.watch('cnpj')}
                onChange={(e) => createForm.setValue('cnpj', maskCnpj(e.target.value), { shouldValidate: true })}
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Cidade"
              required
              className="sm:col-span-2"
              placeholder="Ex.: Santos"
              error={createForm.formState.errors.city?.message}
              {...createForm.register('city')}
            />
            <Select
              label="UF"
              required
              options={BRAZILIAN_STATES.map((uf) => ({ value: uf, label: uf }))}
              error={createForm.formState.errors.state?.message}
              {...createForm.register('state')}
            />
          </div>

          {createRole === 'broker' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="CRECI (opcional)" placeholder="Ex.: CRECI/SP 123456-F" {...createForm.register('creci')} />
              <Select label="Plano inicial" options={planOptions} {...createForm.register('planId')} />
            </div>
          )}

          {createRole === 'company' && (
            <Select label="Plano da imobiliária" options={planOptions} {...createForm.register('planId')} />
          )}

          <div className="flex items-center gap-4 rounded-xl border border-line bg-slate-50/70 p-3.5">
            <input
              ref={createPhotoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleCreatePhotoUpload(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => createPhotoInputRef.current?.click()}
              title="Clique para enviar foto"
              className="group relative shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-accent-500"
            >
              <Avatar name={createForm.watch('name') || 'Usuário'} src={createAvatarUrl || undefined} size="md" />
              <span className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-navy-900 text-white ring-2 ring-white transition group-hover:bg-accent-500">
                <Camera className="h-3 w-3" />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-navy-900">Foto de perfil (opcional)</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" loading={uploadingPhoto} leftIcon={<Camera className="h-3.5 w-3.5" />} onClick={() => createPhotoInputRef.current?.click()}>
                  {createAvatarUrl ? 'Trocar foto' : 'Enviar foto'}
                </Button>
                {createAvatarUrl && (
                  <Button type="button" variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" onClick={() => setCreateAvatarUrl('')}>
                    Remover
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Instagram (opcional)" placeholder="@usuario" {...createForm.register('instagramUrl')} />
            <Input label="Facebook (opcional)" placeholder="facebook.com/..." {...createForm.register('facebookUrl')} />
            <Input label="TikTok (opcional)" placeholder="@usuario" {...createForm.register('tiktokUrl')} />
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        size="md"
        title="Detalhes do usuário"
        footer={
          <>
            {viewing && (
              <Button
                variant="primary"
                leftIcon={<KeyRound className="h-4 w-4" />}
                onClick={() => {
                  const target = { userId: viewing.id, name: viewing.name, email: viewing.email }
                  setViewing(null)
                  setResetTarget(target)
                }}
              >
                Redefinir senha
              </Button>
            )}
            <Button variant="outline" onClick={() => setViewing(null)}>
              Fechar
            </Button>
          </>
        }
      >
        {viewing && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <input
                ref={viewPhotoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleViewingPhotoUpload(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => viewPhotoInputRef.current?.click()}
                title="Clique para enviar ou trocar a foto deste usuário"
                className="group relative shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-accent-500"
              >
                <Avatar name={viewing.name} src={viewing.avatarUrl} size="lg" />
                <span className="absolute right-0 bottom-0 flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-white ring-2 ring-white transition group-hover:bg-accent-500">
                  <Camera className="h-3 w-3" />
                </span>
              </button>
              <div className="min-w-0">
                <p className="text-lg font-bold text-navy-900">{viewing.name}</p>
                <p className="truncate text-sm text-slate-500">{viewing.email}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone={ROLE_TONES[viewing.role]}>
                    <ViewIcon className="h-3 w-3" /> {ROLE_LABELS[viewing.role]}
                  </Badge>
                  <EntityStatusBadge status={viewing.status} />
                </div>
              </div>
            </div>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {[
                ['Telefone', viewing.phone || '—'],
                ['Cidade / UF', `${viewing.city}/${viewing.state}`],
                ['Imobiliária', viewing.companyName ?? '—'],
                ['Plano', viewing.planName ?? '—'],
                ['Imóveis cadastrados', String(viewing.propertiesCount)],
                ['CRECI', viewing.creci ?? '—'],
                ['Especialidade', viewing.specialty ?? '—'],
                ['Cadastro', formatDate(viewing.createdAt)],
                ['Último acesso', viewing.lastAccessAt ? formatDateTime(viewing.lastAccessAt) : 'Nunca acessou'],
              ].map(([label, value]) => (
                <div key={label} className="border-b border-dashed border-line pb-2">
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{label}</dt>
                  <dd className="mt-0.5 font-medium text-navy-900">{value}</dd>
                </div>
              ))}
            </dl>
            {viewing.role === 'broker' && (
              <div className="rounded-xl bg-accent-50/70 px-4 py-3 text-xs leading-relaxed text-accent-800">
                Para editar dados profissionais, vínculo com imobiliária ou plano deste corretor, use a tela <strong>Corretores</strong>.
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Excluir usuário"
        message={`Tem certeza que deseja excluir a conta de ${deleting?.name ?? ''}? O acesso será removido imediatamente do sistema e do Supabase Auth. Todos os imóveis, banners, assinaturas, PDFs e demais registros ligados a este usuário ficarão ocultos agora e serão excluídos definitivamente do banco de dados após 5 dias.`}
        confirmLabel="Excluir usuário"
      />

      <ConfirmDialog
        open={Boolean(purging)}
        onClose={() => setPurging(null)}
        onConfirm={confirmPurgeNow}
        loading={busy}
        title="Excluir todos os dados agora"
        message={`Deseja antecipar a exclusão definitiva de ${purging?.name ?? ''}? Esta ação remove imediatamente e sem possibilidade de recuperação todos os imóveis, banners, PDFs, assinaturas, pagamentos, logs e empresa exclusiva ligados a este usuário.`}
        confirmLabel="Excluir definitivamente"
      />

      <ResetPasswordModal target={resetTarget} onClose={() => setResetTarget(null)} onSuccess={refreshAll} />
    </div>
  )
}
