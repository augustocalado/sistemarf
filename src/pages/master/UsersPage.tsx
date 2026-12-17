import { useEffect, useMemo, useState } from 'react'
import { Ban, Eye, House, KeyRound, Search, ShieldCheck, Trash, UserCheck, UserRound, Users as UsersIcon, BuildingComplex } from 'lucide-react'
import { ResetPasswordModal, type ResetPasswordTarget } from '@/components/master/ResetPasswordModal'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Feedback'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { Avatar, PageHeader } from '@/components/ui/Misc'
import { EntityStatusBadge } from '@/components/ui/StatusBadges'
import { ROLE_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { userService, type UserView } from '@/services/users/userService'
import type { EntityStatus, Role } from '@/types'
import { formatDate, formatDateTime } from '@/utils/format'

const ROLE_TONES: Record<Role, BadgeTone> = {
  master: 'navy',
  broker: 'orange',
  company: 'green',
}

const ROLE_ICONS: Record<Role, typeof UserRound> = {
  master: ShieldCheck,
  broker: UserRound,
  company: BuildingComplex,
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
  const [busy, setBusy] = useState(false)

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

  const { data: summary } = useQuery(
    async () => {
      const [all, subs] = await Promise.all([repositories.users.list({ pageSize: 1000 }), repositories.subscriptions.listAll()])
      const byRole = { master: 0, broker: 0, company: 0 }
      all.data.forEach((u) => {
        byRole[u.role] += 1
      })
      return { total: all.total, byRole, activeSubs: subs.filter((s) => s.status === 'active').length }
    },
    [],
  )

  const viewers = useMemo(() => result?.data ?? [], [result])

  const toggleStatus = async (user: UserView) => {
    if (!session) return
    const next: EntityStatus = user.status === 'active' ? 'suspended' : 'active'
    try {
      await userService.setStatus(user.id, next, session)
      toast.success(next === 'active' ? `Acesso de ${user.name} reativado.` : `Acesso de ${user.name} suspenso.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível alterar o status.')
    }
  }

  const confirmDelete = async () => {
    if (!session || !deleting) return
    setBusy(true)
    try {
      await userService.remove(deleting.id, session)
      toast.success(`Usuário ${deleting.name} excluído.`)
      setDeleting(null)
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível excluir o usuário.')
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<UserView>[] = [
    {
      key: 'name',
      header: 'Usuário',
      render: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={row.name} size="sm" />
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
      render: (row) => <span className="text-xs text-slate-600">{row.companyName ?? (row.role === 'master' ? 'Plataforma' : 'Autônomo')}</span>,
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
        subtitle="Todos os acessos da plataforma: administradores, corretores e administradores de imobiliárias."
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        {[
          { label: 'Total de contas', value: summary?.total, icon: UsersIcon, tone: 'bg-navy-50 text-navy-800' },
          { label: 'Corretores', value: summary?.byRole.broker, icon: UserRound, tone: 'bg-accent-50 text-accent-600' },
          { label: 'Imobiliárias', value: summary?.byRole.company, icon: BuildingComplex, tone: 'bg-emerald-50 text-emerald-600' },
          { label: 'Assinaturas ativas', value: summary?.activeSubs, icon: ShieldCheck, tone: 'bg-sky-50 text-sky-600' },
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
        <select value={role} onChange={(e) => setRole(e.target.value as Role | '')} className="field-input md:w-48" aria-label="Filtrar por perfil">
          <option value="">Todos os perfis</option>
          <option value="master">Administrador Master</option>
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
              <Avatar name={viewing.name} size="lg" />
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
        message={`Tem certeza que deseja excluir a conta de ${deleting?.name ?? ''}? O acesso à plataforma será removido imediatamente.`}
        confirmLabel="Excluir usuário"
      />

      <ResetPasswordModal target={resetTarget} onClose={() => setResetTarget(null)} onSuccess={reload} />
    </div>
  )
}
