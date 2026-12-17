import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  CircleCheckBig,
  Clock,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Trash,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState, ErrorState } from '@/components/ui/Feedback'
import { Input, Select } from '@/components/ui/Field'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { Avatar, PageHeader, StatCard, Tabs } from '@/components/ui/Misc'
import { EntityStatusBadge } from '@/components/ui/StatusBadges'
import { PlanQuotaBanner } from '@/components/subscription/PlanQuotaBanner'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { companyService, type TeamMemberView } from '@/services/companies/companyService'
import { userService } from '@/services/users/userService'
import { cn } from '@/utils/cn'
import { formatDate, maskPhone, pluralize } from '@/utils/format'

const newBrokerSchema = z.object({
  name: z.string().trim().min(3, 'Informe o nome completo do corretor'),
  email: z.string().trim().email('Informe um e-mail válido'),
  phone: z.string().trim().refine((v) => v.replace(/\D/g, '').length >= 10, 'Informe um telefone com DDD'),
  creci: z.string().trim().max(24, 'Use no máximo 24 caracteres'),
  specialty: z.string().trim().max(90, 'Use no máximo 90 caracteres'),
  planId: z.string().min(1, 'Selecione um plano'),
})

type NewBrokerValues = z.infer<typeof newBrokerSchema>

const EMPTY_VALUES: NewBrokerValues = { name: '', email: '', phone: '', creci: '', specialty: '', planId: 'plan_pro' }

export function TeamPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const companyId = session?.companyId ?? ''

  const [search, setSearch] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [tab, setTab] = useState<'new' | 'link'>('new')
  const [linkingId, setLinkingId] = useState('')
  const [linking, setLinking] = useState(false)
  const [approvingId, setApprovingId] = useState<string | null>(null)
  const [removing, setRemoving] = useState<TeamMemberView | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)

  const { data, loading, error, reload } = useQuery(async () => {
    if (!companyId) return null
    const [team, users, plans] = await Promise.all([
      companyService.getTeam(companyId),
      userService.list({ role: 'broker', pageSize: 200 }),
      repositories.plans.list(),
    ])
    return {
      team,
      availableBrokers: users.data.filter((u) => !u.companyId && u.status !== 'suspended'),
      plans: plans.filter((p) => p.status === 'active').sort((a, b) => a.order - b.order),
    }
  }, [companyId])

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<NewBrokerValues>({
    resolver: zodResolver(newBrokerSchema),
    defaultValues: EMPTY_VALUES,
  })

  useEffect(() => {
    if (!addOpen) return
    setTab('new')
    setLinkingId('')
    reset(EMPTY_VALUES)
  }, [addOpen, reset])

  // Quando o plano padrão não existir, usa o primeiro plano ativo disponível.
  useEffect(() => {
    if (!addOpen || !data?.plans.length) return
    const current = watch('planId')
    if (!data.plans.some((p) => p.id === current)) {
      setValue('planId', data.plans[0].id)
    }
  }, [addOpen, data, watch, setValue])

  const team = data?.team ?? []
  const filteredTeam = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return team
    return team.filter((m) => `${m.user.name} ${m.user.email} ${m.user.creci ?? ''} ${m.user.phone}`.toLowerCase().includes(q))
  }, [team, search])

  const stats = useMemo(() => {
    const brokers = team.filter((m) => m.role === 'broker')
    return {
      total: team.length,
      brokers: brokers.length,
      active: brokers.filter((m) => m.user.status === 'active').length,
      pending: team.filter((m) => m.user.status === 'pending').length,
      admins: team.filter((m) => m.role === 'admin').length,
    }
  }, [team])

  if (!companyId) {
    return (
      <div className="card">
        <EmptyState
          icon={<Users className="h-7 w-7" />}
          title="Conta sem imobiliária vinculada"
          description="Seu usuário ainda não está associado a uma imobiliária, por isso não é possível gerenciar uma equipe."
        />
      </div>
    )
  }

  if (error) return <ErrorState message={error} onRetry={reload} />

  const closeAdd = () => {
    if (isSubmitting || linking) return
    setAddOpen(false)
  }

  const onSubmitNew = handleSubmit(async (values) => {
    if (!session || !companyId) return
    try {
      const created = await companyService.addTeamMember(
        companyId,
        {
          name: values.name.trim(),
          email: values.email.trim(),
          phone: values.phone.trim(),
          creci: values.creci.trim() || undefined,
          specialty: values.specialty.trim() || undefined,
          planId: values.planId,
        },
        session,
      )
      toast.success(`${created.name} foi adicionado à equipe. A senha inicial de acesso é demo1234.`, 'Corretor cadastrado')
      setAddOpen(false)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível cadastrar o corretor.')
    }
  })

  const handleLink = async () => {
    if (!session || !companyId) return
    if (!linkingId) {
      toast.warning('Selecione um corretor autônomo para vincular à equipe.')
      return
    }
    setLinking(true)
    try {
      const linked = await companyService.addTeamMember(companyId, { name: '', email: '', phone: '', existingUserId: linkingId }, session)
      toast.success(`${linked.name} agora faz parte da sua equipe.`, 'Corretor vinculado')
      setAddOpen(false)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível vincular o corretor.')
    } finally {
      setLinking(false)
    }
  }

  const handleApprove = async (member: TeamMemberView) => {
    if (!session) return
    setApprovingId(member.memberId)
    try {
      await companyService.approveTeamMember(member.memberId, session)
      toast.success(`Acesso de ${member.user.name} aprovado. O corretor já pode entrar na plataforma.`)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível aprovar o acesso.')
    } finally {
      setApprovingId(null)
    }
  }

  const handleRemove = async () => {
    if (!session || !removing) return
    setRemoveBusy(true)
    try {
      await companyService.removeTeamMember(removing.memberId, session)
      toast.success(`${removing.user.name} foi removido da equipe.`)
      setRemoving(null)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível remover o membro.')
    } finally {
      setRemoveBusy(false)
    }
  }

  const columns: Column<TeamMemberView>[] = [
    {
      key: 'member',
      header: 'Membro',
      render: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={row.user.name} size="md" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-navy-900">{row.user.name}</p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
              <Mail className="h-3 w-3 shrink-0" />
              {row.user.email}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Papel',
      render: (row) =>
        row.role === 'admin' ? (
          <Badge tone="navy">
            <ShieldCheck className="h-3.5 w-3.5" />
            Administrador
          </Badge>
        ) : (
          <Badge tone="slate">Corretor</Badge>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <EntityStatusBadge status={row.user.status} />,
    },
    {
      key: 'creci',
      header: 'CRECI / Contato',
      hideOnMobile: true,
      render: (row) => (
        <div className="text-[13px]">
          <p className="font-medium text-navy-800">{row.user.creci || '—'}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
            <Phone className="h-3 w-3" />
            {row.user.phone}
          </p>
        </div>
      ),
    },
    {
      key: 'activity',
      header: 'Atividade',
      hideOnMobile: true,
      render: (row) => (
        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
            {row.propertiesCount} imóve{row.propertiesCount === 1 ? 'l' : 'is'}
          </span>
          <span className="rounded-full bg-accent-50 px-2 py-0.5 text-accent-700">{row.favoritesCount} favorito{row.favoritesCount === 1 ? '' : 's'}</span>
          <span className="rounded-full bg-navy-50 px-2 py-0.5 text-navy-700">{row.searchesCount} busca{row.searchesCount === 1 ? '' : 's'}</span>
        </div>
      ),
    },
    {
      key: 'joinedAt',
      header: 'Na equipe desde',
      hideOnMobile: true,
      render: (row) => <span className="text-[13px] text-slate-600">{formatDate(row.joinedAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          {row.user.status === 'pending' && (
            <Button
              size="sm"
              variant="success"
              loading={approvingId === row.memberId}
              leftIcon={<CircleCheckBig className="h-4 w-4" />}
              onClick={() => void handleApprove(row)}
            >
              Aprovar
            </Button>
          )}
          {row.role !== 'admin' ? (
            <button
              type="button"
              onClick={() => setRemoving(row)}
              title="Remover da equipe"
              aria-label={`Remover ${row.user.name} da equipe`}
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600"
            >
              <Trash className="h-4 w-4" />
            </button>
          ) : (
            <span className="text-[11px] font-medium text-slate-400">Protegido</span>
          )}
        </div>
      ),
    },
  ]

  const availableBrokers = data?.availableBrokers ?? []
  const planOptions = (data?.plans ?? []).map((p) => ({
    value: p.id,
    label: `${p.name} — ${p.priceMonthly === 0 ? 'grátis' : `R$ ${p.priceMonthly.toLocaleString('pt-BR')}/mês`}`,
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestão"
        title="Equipe de corretores"
        subtitle="Cadastre novos corretores, vincule profissionais autônomos, aprove acessos pendentes e acompanhe o uso da plataforma."
        actions={
          <Button variant="accent" leftIcon={<UserPlus className="h-4 w-4" />} onClick={() => setAddOpen(true)}>
            Adicionar corretor
          </Button>
        }
      />

      <PlanQuotaBanner resource="team" className="mb-0" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total de membros" value={stats.total} icon={<Users className="h-5 w-5" />} hint={`${stats.admins} administrador${stats.admins === 1 ? '' : 'es'}`} tone="navy" loading={loading && !data} />
        <StatCard label="Corretores" value={stats.brokers} icon={<UserRound className="h-5 w-5" />} hint={`${stats.active} com acesso ativo`} tone="blue" loading={loading && !data} />
        <StatCard label="Aguardando aprovação" value={stats.pending} icon={<Clock className="h-5 w-5" />} hint="Libere o acesso para entrarem" tone="orange" loading={loading && !data} />
        <StatCard label="Corretores ativos" value={stats.active} icon={<CircleCheckBig className="h-5 w-5" />} hint="Já podem buscar e favoritar" tone="green" loading={loading && !data} />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="section-title">Membros da equipe</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {team.length} {pluralize(team.length, 'pessoa vinculada', 'pessoas vinculadas')} à imobiliária.
            </p>
          </div>
          <Input
            placeholder="Buscar por nome, e-mail ou CRECI..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="sm:w-72"
            aria-label="Buscar membro da equipe"
          />
        </div>
        <div className="p-0 [&>div]:rounded-none [&>div]:border-0 [&>div]:shadow-none">
          <DataTable
            columns={columns}
            data={filteredTeam}
            rowKey={(row) => row.memberId}
            loading={loading && !data}
            empty={
              <EmptyState
                icon={<Users className="h-7 w-7" />}
                title={search ? 'Nenhum membro encontrado' : 'Sua equipe ainda está vazia'}
                description={
                  search
                    ? 'Tente outro termo de busca ou limpe o filtro para ver todos os membros.'
                    : 'Adicione corretores à sua equipe para que eles tenham acesso à carteira de imóveis da imobiliária.'
                }
                action={
                  search ? (
                    <Button variant="outline" size="sm" onClick={() => setSearch('')}>
                      Limpar busca
                    </Button>
                  ) : (
                    <Button size="sm" leftIcon={<UserPlus className="h-4 w-4" />} onClick={() => setAddOpen(true)}>
                      Adicionar corretor
                    </Button>
                  )
                }
              />
            }
          />
        </div>
      </div>

      {/* Modal de cadastro / vínculo */}
      <Modal
        open={addOpen}
        onClose={closeAdd}
        title="Adicionar corretor à equipe"
        description="Cadastre um novo profissional ou vincule um corretor autônomo já cadastrado na plataforma."
        size="lg"
        footer={
          tab === 'new' ? (
            <>
              <Button variant="outline" onClick={closeAdd} disabled={isSubmitting}>
                Cancelar
              </Button>
              <Button type="submit" form="team-member-form" variant="accent" loading={isSubmitting} leftIcon={<Plus className="h-4 w-4" />}>
                Cadastrar corretor
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={closeAdd} disabled={linking}>
                Cancelar
              </Button>
              <Button variant="accent" loading={linking} disabled={!linkingId} leftIcon={<UserPlus className="h-4 w-4" />} onClick={() => void handleLink()}>
                Vincular à equipe
              </Button>
            </>
          )
        }
      >
        <Tabs
          className="mb-5"
          value={tab}
          onChange={(id) => setTab(id as 'new' | 'link')}
          items={[
            { id: 'new', label: 'Novo corretor' },
            { id: 'link', label: 'Vincular existente', count: availableBrokers.length },
          ]}
        />

        {tab === 'new' ? (
          <form id="team-member-form" onSubmit={onSubmitNew} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Nome completo" required placeholder="Ex.: Mariana Duarte" error={errors.name?.message} {...register('name')} />
              <Input label="E-mail de acesso" required type="email" placeholder="nome@imobiliaria.com.br" error={errors.email?.message} {...register('email')} />
              <Input
                label="Telefone / WhatsApp"
                id="phone"
                required
                placeholder="(00) 00000-0000"
                error={errors.phone?.message}
                value={watch('phone')}
                onChange={(e) => setValue('phone', maskPhone(e.target.value), { shouldValidate: true, shouldDirty: true })}
              />
              <Input label="CRECI" placeholder="Ex.: CRECI/12345-F" error={errors.creci?.message} {...register('creci')} />
              <Input label="Especialidade" className="sm:col-span-2" placeholder="Ex.: Lançamentos e alto padrão" error={errors.specialty?.message} {...register('specialty')} />
              <Select label="Plano do corretor" required options={planOptions} error={errors.planId?.message} {...register('planId')} />
            </div>
            <p className="flex items-start gap-2 rounded-xl bg-navy-50/70 px-3.5 py-3 text-xs leading-relaxed text-navy-800">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-navy-600" />
              O corretor será criado com acesso ativo e senha inicial <strong>demo1234</strong> (padrão do ambiente de demonstração). Ele já entra vinculado à sua imobiliária e pode buscar, favoritar e compartilhar imóveis.
            </p>
          </form>
        ) : (
          <div>
            {availableBrokers.length === 0 ? (
              <EmptyState
                icon={<UserRound className="h-7 w-7" />}
                title="Nenhum corretor autônomo disponível"
                description="Todos os corretores cadastrados já estão vinculados a uma imobiliária ou estão suspensos. Cadastre um novo corretor na aba “Novo corretor”."
              />
            ) : (
              <>
                <p className="mb-3 text-[13px] text-slate-500">
                  Selecione um corretor autônomo para vinculá-lo à sua equipe. Ele passará a ver sua carteira de imóveis e aparecerá nos seus relatórios de utilização.
                </p>
                <ul className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
                  {availableBrokers.map((broker) => {
                    const selected = linkingId === broker.id
                    return (
                      <li key={broker.id}>
                        <button
                          type="button"
                          onClick={() => setLinkingId(broker.id)}
                          aria-pressed={selected}
                          className={cn(
                            'flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition',
                            selected ? 'border-accent-500 bg-accent-50/50 ring-2 ring-accent-500/15' : 'border-line hover:border-navy-300 hover:bg-navy-50/40',
                          )}
                        >
                          <Avatar name={broker.name} size="md" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-navy-900">{broker.name}</span>
                            <span className="mt-0.5 block truncate text-xs text-slate-500">{broker.email}</span>
                            <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" />
                                {broker.city}/{broker.state}
                              </span>
                              {broker.creci && <span>{broker.creci}</span>}
                              {broker.planName && <span>Plano {broker.planName}</span>}
                            </span>
                          </span>
                          <span
                            className={cn(
                              'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition',
                              selected ? 'border-accent-500 bg-accent-500 text-white' : 'border-slate-300 bg-white',
                            )}
                          >
                            {selected && <CircleCheckBig className="h-3.5 w-3.5" />}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        onClose={() => {
          if (!removeBusy) setRemoving(null)
        }}
        onConfirm={handleRemove}
        loading={removeBusy}
        title="Remover membro da equipe"
        message={
          removing
            ? `Tem certeza que deseja remover ${removing.user.name} da equipe? O corretor continuará cadastrado na plataforma, mas perderá o vínculo com a imobiliária e o acesso à sua carteira.`
            : ''
        }
        confirmLabel="Remover da equipe"
        cancelLabel="Manter"
      />
    </div>
  )
}
