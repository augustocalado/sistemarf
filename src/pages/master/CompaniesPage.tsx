import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Ban, BuildingComplex, Camera, CircleCheckBig, KeyRound, MapPin, Pencil, Plus, Search, Trash, Users } from 'lucide-react'
import { ResetPasswordModal, type ResetPasswordTarget } from '@/components/master/ResetPasswordModal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Feedback'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/Misc'
import { EntityStatusBadge, SubscriptionStatusBadge } from '@/components/ui/StatusBadges'
import { BRAZILIAN_STATES } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { companyService, type CompanyView } from '@/services/companies/companyService'
import { storageService } from '@/services/storage/storageService'
import type { EntityStatus } from '@/types'
import { formatCurrency, formatDate } from '@/utils/format'
import { formatFileSize } from '@/utils/images'

const companySchema = z.object({
  name: z.string().trim().min(3, 'Informe o nome da imobiliária'),
  cnpj: z.string().refine((v) => v.replace(/\D/g, '').length === 14, 'CNPJ deve ter 14 dígitos'),
  email: z.string().min(1, 'Informe o e-mail').email('E-mail inválido'),
  phone: z.string().trim().min(10, 'Informe um telefone com DDD'),
  city: z.string().trim().min(2, 'Informe a cidade'),
  state: z.string().length(2, 'Selecione o estado'),
  address: z.string().trim().min(5, 'Informe o endereço completo'),
  description: z.string(),
  planId: z.string().min(1, 'Selecione o plano'),
  status: z.enum(['active', 'pending', 'suspended']),
  adminName: z.string(),
  instagramUrl: z.string().trim().max(300, 'Link muito longo'),
  facebookUrl: z.string().trim().max(300, 'Link muito longo'),
  tiktokUrl: z.string().trim().max(300, 'Link muito longo'),
})

type CompanyFormValues = z.infer<typeof companySchema>

const emptyValues: CompanyFormValues = {
  name: '',
  cnpj: '',
  email: '',
  phone: '',
  city: '',
  state: 'SC',
  address: '',
  description: '',
  planId: 'plan_pro',
  status: 'active',
  adminName: '',
  instagramUrl: '',
  facebookUrl: '',
  tiktokUrl: '',
}

export function CompaniesPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [status, setStatus] = useState<EntityStatus | ''>('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<CompanyView | null>(null)
  const [resetTarget, setResetTarget] = useState<ResetPasswordTarget | null>(null)
  const [deleting, setDeleting] = useState<CompanyView | null>(null)
  const [busy, setBusy] = useState(false)
  const [logoUrl, setLogoUrl] = useState('')
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const logoInputRef = useRef<HTMLInputElement | null>(null)

  const { data: plans } = useQuery(() => repositories.plans.list(), [])
  const { data: companyUsers } = useQuery(() => repositories.users.list({ role: 'company', pageSize: 500 }), [])
  const adminByCompanyId = useMemo(() => {
    const map = new Map<string, { userId: string; name: string; email: string }>()
    for (const u of companyUsers?.data ?? []) {
      if (u.companyId && !map.has(u.companyId)) {
        map.set(u.companyId, { userId: u.id, name: u.name, email: u.email })
      }
    }
    return map
  }, [companyUsers])
  const { data: result, loading, reload } = useQuery(
    () =>
      companyService.list({
        search: debouncedSearch || undefined,
        status: status || undefined,
        page,
        pageSize,
        sortBy: 'name',
        sortDir: 'asc',
      }),
    [debouncedSearch, status, page, pageSize],
  )

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, status])

  const planOptions = useMemo(
    () => (plans ?? []).map((p) => ({ value: p.id, label: `${p.name} — ${p.priceMonthly === 0 ? 'grátis' : `${formatCurrency(p.priceMonthly, true)}/mês`}` })),
    [plans],
  )

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CompanyFormValues>({ resolver: zodResolver(companySchema), defaultValues: emptyValues })

  const openCreate = () => {
    setEditing(null)
    setLogoUrl('')
    reset(emptyValues)
    setFormOpen(true)
  }

  const openEdit = (company: CompanyView) => {
    setEditing(company)
    setLogoUrl(company.logoUrl ?? '')
    reset({
      name: company.name,
      cnpj: company.cnpj,
      email: company.email,
      phone: company.phone,
      city: company.city,
      state: company.state,
      address: company.address,
      description: company.description ?? '',
      planId: company.planId ?? 'plan_pro',
      status: company.status,
      adminName: '',
      instagramUrl: company.instagramUrl ?? '',
      facebookUrl: company.facebookUrl ?? '',
      tiktokUrl: company.tiktokUrl ?? '',
    })
    setFormOpen(true)
  }

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file || !session) return
    setUploadingLogo(true)
    try {
      const res = await storageService.uploadImage(file, {
        folder: 'companies',
        maxDimension: 400,
        maxBytes: 45_000,
        ownerId: editing?.id ?? session.userId,
      })
      setLogoUrl(res.url)
      toast.success(`Logotipo carregado (${formatFileSize(res.compressedBytes)}). Clique em salvar para aplicar.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar o logotipo.')
    } finally {
      setUploadingLogo(false)
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    if (!session) return
    try {
      if (editing) {
        await companyService.update(
          editing.id,
          {
            name: values.name.trim(),
            cnpj: values.cnpj,
            email: values.email.trim().toLowerCase(),
            phone: values.phone.trim(),
            city: values.city.trim(),
            state: values.state,
            address: values.address.trim(),
            description: values.description.trim() || undefined,
            planId: values.planId,
            status: values.status,
            logoUrl: logoUrl || '',
            instagramUrl: values.instagramUrl.trim(),
            facebookUrl: values.facebookUrl.trim(),
            tiktokUrl: values.tiktokUrl.trim(),
          },
          session,
        )
        toast.success(`Imobiliária ${values.name} atualizada.`)
      } else {
        await companyService.create(
          {
            name: values.name.trim(),
            cnpj: values.cnpj,
            email: values.email.trim().toLowerCase(),
            phone: values.phone.trim(),
            city: values.city.trim(),
            state: values.state,
            address: values.address.trim(),
            description: values.description.trim() || undefined,
            logoUrl: logoUrl || undefined,
            instagramUrl: values.instagramUrl.trim() || undefined,
            facebookUrl: values.facebookUrl.trim() || undefined,
            tiktokUrl: values.tiktokUrl.trim() || undefined,
            planId: values.planId,
            status: values.status,
            adminName: values.adminName.trim() || undefined,
          },
          session,
        )
        toast.success(`Imobiliária ${values.name} cadastrada com sucesso (${values.email}).`)
      }
      setFormOpen(false)
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar a imobiliária.')
    }
  })

  const toggleStatus = async (company: CompanyView) => {
    if (!session) return
    const next: EntityStatus = company.status === 'active' ? 'suspended' : 'active'
    try {
      await companyService.setStatus(company.id, next, session)
      toast.success(next === 'active' ? `${company.name} foi reativada.` : `${company.name} foi suspensa.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível alterar o status.')
    }
  }

  const confirmDelete = async () => {
    if (!session || !deleting) return
    setBusy(true)
    try {
      await companyService.remove(deleting.id, session)
      toast.success(`Imobiliária ${deleting.name} excluída.`)
      setDeleting(null)
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível excluir a imobiliária.')
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<CompanyView>[] = [
    {
      key: 'name',
      header: 'Imobiliária',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-3">
          {row.logoUrl ? (
            <img src={row.logoUrl} alt={row.name} className="h-10 w-10 shrink-0 rounded-xl border border-line bg-white object-cover" />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-800">
              <BuildingComplex className="h-5 w-5" />
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-semibold text-navy-900">{row.name}</p>
            <p className="flex items-center gap-1 truncate text-xs text-slate-500">
              <MapPin className="h-3 w-3" /> {row.city}/{row.state}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plano',
      render: (row) => (
        <div className="space-y-1">
          <Badge tone={row.planId === 'plan_free' ? 'slate' : 'navy'}>{row.planName}</Badge>
          {row.subscriptionStatus && <div><SubscriptionStatusBadge status={row.subscriptionStatus} /></div>}
        </div>
      ),
    },
    {
      key: 'team',
      header: 'Equipe / Imóveis',
      hideOnMobile: true,
      render: (row) => (
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-slate-400" /> {row.membersCount}
          </span>
          <span className="inline-flex items-center gap-1">
            <BuildingComplex className="h-3.5 w-3.5 text-slate-400" /> {row.propertiesCount}
          </span>
        </div>
      ),
    },
    { key: 'mrr', header: 'Receita mensal', hideOnMobile: true, render: (row) => <span className="text-[13px] font-semibold text-navy-900">{formatCurrency(row.mrr)}</span> },
    { key: 'status', header: 'Status', render: (row) => <EntityStatusBadge status={row.status} /> },
    { key: 'createdAt', header: 'Desde', hideOnMobile: true, render: (row) => <span className="text-xs whitespace-nowrap text-slate-500">{formatDate(row.createdAt)}</span> },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (row) => {
        const adminTarget = adminByCompanyId.get(row.id)
        return (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => toggleStatus(row)}
              title={row.status === 'active' ? 'Suspender imobiliária' : 'Reativar imobiliária'}
              aria-label={row.status === 'active' ? 'Suspender imobiliária' : 'Reativar imobiliária'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-amber-50 hover:text-amber-600"
            >
              {row.status === 'active' ? <Ban className="h-4 w-4" /> : <CircleCheckBig className="h-4 w-4" />}
            </button>
            {adminTarget && (
              <button
                type="button"
                onClick={() => setResetTarget(adminTarget)}
                title={`Alterar senha de ${adminTarget.name}`}
                aria-label={`Alterar senha da imobiliária ${row.name}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-sky-50 hover:text-sky-700"
              >
                <KeyRound className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => openEdit(row)}
              title="Editar imobiliária"
              aria-label="Editar imobiliária"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDeleting(row)}
              title="Excluir imobiliária"
              aria-label="Excluir imobiliária"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
            >
              <Trash className="h-4 w-4" />
            </button>
          </div>
        )
      },
    },
  ]

  return (
    <div>
      <PageHeader
        eyebrow="Plataforma"
        title="Imobiliárias"
        subtitle="Cadastre e acompanhe as imobiliárias clientes, seus planos, equipes e carteiras de imóveis."
        actions={
          <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Nova imobiliária
          </Button>
        }
      />

      <div className="card mb-4 flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, CNPJ, e-mail ou cidade..."
            className="field-input pl-10"
            aria-label="Buscar imobiliárias"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as EntityStatus | '')} className="field-input md:w-44" aria-label="Filtrar por status">
          <option value="">Todos os status</option>
          <option value="active">Ativas</option>
          <option value="pending">Pendentes</option>
          <option value="suspended">Suspensas</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        data={result?.data ?? []}
        rowKey={(row) => row.id}
        loading={loading}
        empty={
          <EmptyState
            icon={<BuildingComplex className="h-7 w-7" />}
            title="Nenhuma imobiliária encontrada"
            description="Ajuste os filtros ou cadastre a primeira imobiliária da plataforma."
            action={
              <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                Cadastrar imobiliária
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
              itemLabel="imobiliárias"
            />
          ) : undefined
        }
      />

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        size="lg"
        title={editing ? `Editar imobiliária — ${editing.name}` : 'Cadastrar nova imobiliária'}
        description={
          editing
            ? 'Atualize os dados da empresa, plano e situação cadastral.'
            : 'Ao cadastrar, criamos automaticamente o perfil administrador da imobiliária e a assinatura do plano escolhido.'
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" form="company-form" variant="accent" loading={isSubmitting}>
              {editing ? 'Salvar alterações' : 'Cadastrar imobiliária'}
            </Button>
          </>
        }
      >
        <form id="company-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="flex items-center gap-4 rounded-xl border border-line bg-slate-50/70 p-3.5">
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
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => logoInputRef.current?.click()}
              title="Clique para enviar ou trocar o logotipo da imobiliária"
              className="group relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-navy-900 text-white"
            >
              {logoUrl ? (
                <img src={logoUrl} alt="Logotipo" className="h-full w-full bg-white object-cover" />
              ) : (
                <BuildingComplex className="h-6 w-6" />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-navy-950/45 text-white opacity-0 transition group-hover:opacity-100">
                <Camera className="h-4 w-4" />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-navy-900">Foto / logotipo da imobiliária (opcional)</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Clique no ícone ou no botão abaixo para enviar.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" loading={uploadingLogo} leftIcon={<Camera className="h-3.5 w-3.5" />} onClick={() => logoInputRef.current?.click()}>
                  {logoUrl ? 'Trocar foto' : 'Enviar foto'}
                </Button>
                {logoUrl && (
                  <Button type="button" variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" onClick={() => setLogoUrl('')}>
                    Remover
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Nome da imobiliária" required className="sm:col-span-2" placeholder="Ex.: Litoral Prime Imobiliária" error={errors.name?.message} {...register('name')} />
            <Input label="CNPJ" required placeholder="00.000.000/0000-00" error={errors.cnpj?.message} {...register('cnpj')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="E-mail" type="email" required placeholder="contato@imobiliaria.com.br" hint={editing ? undefined : 'Será o e-mail de acesso do administrador.'} error={errors.email?.message} {...register('email')} />
            <Input label="Telefone" required placeholder="(47) 3333-0000" error={errors.phone?.message} {...register('phone')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-6">
            <Select label="Estado" required className="sm:col-span-2" options={BRAZILIAN_STATES.map((uf) => ({ value: uf, label: uf }))} error={errors.state?.message} {...register('state')} />
            <Input label="Cidade" required className="sm:col-span-2" placeholder="Ex.: Balneário Camboriú" error={errors.city?.message} {...register('city')} />
            <Input label="Endereço" required className="sm:col-span-2" placeholder="Av. Atlântica, 1500 — Centro" error={errors.address?.message} {...register('address')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Plano" required options={planOptions} error={errors.planId?.message} {...register('planId')} />
            <Select
              label="Status"
              required
              options={[
                { value: 'active', label: 'Ativa' },
                { value: 'pending', label: 'Pendente de aprovação' },
                { value: 'suspended', label: 'Suspensa' },
              ]}
              error={errors.status?.message}
              {...register('status')}
            />
          </div>
          {!editing && (
            <Input label="Nome do administrador" placeholder="Opcional — padrão: Administrador + nome da imobiliária" error={errors.adminName?.message} {...register('adminName')} />
          )}
          <Textarea label="Descrição / especialidades" placeholder="Ex.: Especializada em imóveis de alto padrão no litoral catarinense." error={errors.description?.message} {...register('description')} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Instagram (opcional)" placeholder="@imobiliaria" error={errors.instagramUrl?.message} {...register('instagramUrl')} />
            <Input label="Facebook (opcional)" placeholder="facebook.com/..." error={errors.facebookUrl?.message} {...register('facebookUrl')} />
            <Input label="TikTok (opcional)" placeholder="@imobiliaria" error={errors.tiktokUrl?.message} {...register('tiktokUrl')} />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Excluir imobiliária"
        message={`Tem certeza que deseja excluir ${deleting?.name ?? ''}? Os vínculos da equipe serão desfeitos. Os imóveis cadastrados permanecerão na base, mas sem imobiliária ativa.`}
        confirmLabel="Excluir imobiliária"
      />

      <ResetPasswordModal target={resetTarget} onClose={() => setResetTarget(null)} onSuccess={reload} />
    </div>
  )
}
