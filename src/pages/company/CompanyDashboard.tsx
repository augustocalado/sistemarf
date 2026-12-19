import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CircleCheckBig,
  Clock,
  FileSpreadsheet,
  House,
  Layers,
  Plus,
  Sparkles,
  Tag,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { HorizontalBarChart } from '@/components/charts/Charts'
import { Badge } from '@/components/ui/Badge'
import { Button, buttonStyles } from '@/components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { PageHeader, StatCard } from '@/components/ui/Misc'
import { PropertyAlertsBanner } from '@/components/ui/PropertyAlertsBanner'
import { EntityStatusBadge, SubscriptionStatusBadge } from '@/components/ui/StatusBadges'
import { PropertyCard } from '@/components/property/PropertyCard'
import { PropertyFormModal } from '@/components/property/PropertyFormModal'
import { MonthlyContactsCard } from '@/components/contacts/MonthlyContactsCard'
import { useAuth } from '@/contexts/AuthContext'
import { useQuery } from '@/hooks/useQuery'
import { companyService } from '@/services/companies/companyService'
import { propertyService } from '@/services/properties/propertyService'
import { reportService } from '@/services/reports/reportService'
import type { Property } from '@/types'
import { firstName, formatCurrency, formatCurrencyCompact, pluralize } from '@/utils/format'

export function CompanyDashboard() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const companyId = session?.companyId ?? ''
  const [formOpen, setFormOpen] = useState(false)
  const [editingProperty, setEditingProperty] = useState<Property | null>(null)

  const { data, loading, error, reload } = useQuery(async () => {
    if (!companyId) return null
    const [metrics, company, recent, team] = await Promise.all([
      reportService.getCompanyMetrics(companyId),
      companyService.getById(companyId),
      propertyService.search({ companyId, pageSize: 6, sortBy: 'createdAt', sortDir: 'desc', viewerId: session?.userId }),
      companyService.getTeam(companyId),
    ])
    return { metrics, company, recent: recent.data, team }
  }, [companyId, session?.userId])

  if (!companyId) {
    return (
      <div className="card">
        <EmptyState
          icon={<Users className="h-7 w-7" />}
          title="Conta sem imobiliária vinculada"
          description="Seu usuário ainda não está associado a uma imobiliária. Fale com o administrador da plataforma para regularizar o vínculo."
        />
      </div>
    )
  }

  if (error) return <ErrorState message={error} onRetry={reload} />

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-44 w-full rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-80 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  if (!data) return null
  const { metrics, company, recent, team } = data
  const pendingMembers = team.filter((m) => m.user.status === 'pending')
  const brokers = team.filter((m) => m.role === 'broker')
  const activeBrokers = brokers.filter((m) => m.user.status === 'active').length

  return (
    <div className="space-y-6">
      <PropertyAlertsBanner />

      {/* Boas-vindas */}
      <section className="relative overflow-hidden rounded-2xl bg-navy-900 px-6 py-7 text-white shadow-card sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-accent-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-navy-500/40 blur-3xl" />
        <div className="relative flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-accent-300 uppercase ring-1 ring-white/10 ring-inset">
              <Sparkles className="h-3.5 w-3.5" />
              Painel da imobiliária
            </span>
            <h1 className="mt-4 font-display text-2xl leading-tight font-extrabold sm:text-3xl">
              {company?.name ?? 'Sua imobiliária'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-navy-100/80">
              Olá, {firstName(session?.name ?? 'administrador')}! Acompanhe a performance da sua equipe, gerencie a carteira de imóveis e mantenha sua operação em dia.
            </p>
            {company && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <EntityStatusBadge status={company.status} />
                {company.subscriptionStatus && <SubscriptionStatusBadge status={company.subscriptionStatus} />}
                {company.planName && (
                  <Badge tone="slate" className="bg-white/10 text-white ring-white/15">
                    Plano {company.planName}
                  </Badge>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="accent" size="lg" leftIcon={<Plus className="h-4.5 w-4.5" />} onClick={() => setFormOpen(true)}>
              Cadastrar imóvel
            </Button>
            <Link to="/imobiliaria/equipe" className={buttonStyles({ size: 'lg', className: 'bg-white/10 text-white ring-1 ring-white/20 ring-inset hover:bg-white/20' })}>
              <UserPlus className="h-4.5 w-4.5" />
              Gerenciar equipe
            </Link>
          </div>
        </div>
      </section>

      {/* Contatos recebidos no mês */}
      <MonthlyContactsCard mode="company" companyId={companyId} userId={session?.userId} />

      {/* Indicadores */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          label="Equipe"
          value={metrics.teamCount}
          icon={<Users className="h-5 w-5" />}
          hint={`${activeBrokers} corretor${activeBrokers === 1 ? '' : 'es'} ativo${activeBrokers === 1 ? '' : 's'}`}
          tone="navy"
          onClick={() => navigate('/imobiliaria/equipe')}
        />
        <StatCard
          label="Imóveis ativos"
          value={metrics.activeProperties}
          icon={<House className="h-5 w-5" />}
          hint="Disponíveis ou em lançamento"
          tone="green"
          onClick={() => navigate('/imobiliaria/imoveis')}
        />
        <StatCard
          label="Reservados"
          value={metrics.reservedProperties}
          icon={<Clock className="h-5 w-5" />}
          hint="Aguardando fechamento"
          tone="orange"
          onClick={() => navigate('/imobiliaria/imoveis')}
        />
        <StatCard
          label="Vendidos"
          value={metrics.soldProperties}
          icon={<CircleCheckBig className="h-5 w-5" />}
          hint="Negócios concluídos"
          tone="blue"
          onClick={() => navigate('/imobiliaria/imoveis')}
        />
        <StatCard
          label="Valor da carteira"
          value={formatCurrencyCompact(metrics.totalPortfolioValue)}
          icon={<Wallet className="h-5 w-5" />}
          hint="Imóveis à venda não vendidos"
          tone="purple"
          onClick={() => navigate('/imobiliaria/relatorios')}
        />
        <StatCard
          label="Importações"
          value={metrics.importsCount}
          icon={<FileSpreadsheet className="h-5 w-5" />}
          hint="Planilhas processadas"
          tone="navy"
          onClick={() => navigate('/imobiliaria/importacao')}
        />
      </div>

      {/* Pendências de aprovação */}
      {pendingMembers.length > 0 && (
        <section className="card flex flex-col gap-4 border-amber-200 bg-amber-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <UserPlus className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-navy-900">
                {pendingMembers.length} {pluralize(pendingMembers.length, 'corretor aguarda', 'corretores aguardam')} aprovação
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                {pendingMembers.map((m) => m.user.name).join(', ')} — aprove o acesso para que possam entrar na plataforma e começar a usar a carteira.
              </p>
            </div>
          </div>
          <Link to="/imobiliaria/equipe" className={buttonStyles({ variant: 'primary', size: 'sm' })}>
            Aprovar agora
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      )}

      {/* Gráficos */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Imóveis por cidade</h2>
              <p className="mt-1 text-xs text-slate-500">Distribuição geográfica da sua carteira.</p>
            </div>
            <Badge tone="navy">
              <Layers className="h-3.5 w-3.5" />
              {metrics.propertiesByCity.reduce((sum, c) => sum + c.total, 0)} imóveis
            </Badge>
          </div>
          {metrics.propertiesByCity.length === 0 ? (
            <EmptyState
              icon={<House className="h-7 w-7" />}
              title="Nenhum imóvel na carteira"
              description="Cadastre seu primeiro imóvel para visualizar a distribuição por cidade."
              action={
                <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>
                  Cadastrar imóvel
                </Button>
              }
            />
          ) : (
            <HorizontalBarChart data={metrics.propertiesByCity.map((c) => ({ name: c.city, value: c.total }))} color="#0b1f3c" valueFormatter={(v) => `${v} imóve${v === 1 ? 'l' : 'is'}`} />
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Desempenho da equipe</h2>
              <p className="mt-1 text-xs text-slate-500">Buscas realizadas por corretor na plataforma.</p>
            </div>
            <Badge tone="orange">
              <TrendingUp className="h-3.5 w-3.5" />
              Engajamento
            </Badge>
          </div>
          {metrics.teamPerformance.length === 0 ? (
            <EmptyState
              icon={<Users className="h-7 w-7" />}
              title="Equipe sem corretores"
              description="Adicione corretores à sua equipe para acompanhar o uso da plataforma."
              action={
                <Link to="/imobiliaria/equipe" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
                  <UserPlus className="h-4 w-4" />
                  Adicionar corretor
                </Link>
              }
            />
          ) : (
            <>
              <HorizontalBarChart
                data={metrics.teamPerformance.map((t) => ({ name: t.name, value: t.searches }))}
                color="#f97316"
                valueFormatter={(v) => `${v} ${pluralize(v, 'busca', 'buscas')}`}
              />
              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                {metrics.teamPerformance.map((t) => (
                  <span key={t.name} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                    <Tag className="h-3 w-3 text-accent-500" />
                    {t.name}: {t.favorites} favorito{t.favorites === 1 ? '' : 's'}
                  </span>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Imóveis recentes */}
      <section>
        <PageHeader
          title="Imóveis recentes da carteira"
          subtitle="Últimos imóveis cadastrados pela sua imobiliária."
          actions={
            <Link to="/imobiliaria/imoveis" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
              Gerenciar imóveis
              <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        {recent.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<House className="h-7 w-7" />}
              title="Sua carteira ainda está vazia"
              description="Cadastre um imóvel manualmente ou importe sua carteira atual por planilha XLSX, CSV ou XML."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>
                    Cadastrar imóvel
                  </Button>
                  <Link to="/imobiliaria/importacao" className={buttonStyles({ variant: 'outline' })}>
                    <FileSpreadsheet className="h-4 w-4" />
                    Importar planilha
                  </Link>
                </div>
              }
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recent.map((property) => (
              <PropertyCard
                key={property.id}
                property={property}
                showFavorite={false}
                onEdit={(p) => {
                  setEditingProperty(p)
                  setFormOpen(true)
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* Resumo financeiro rápido */}
      <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Wallet className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-navy-900">Valor total da carteira à venda: {formatCurrency(metrics.totalPortfolioValue)}</p>
            <p className="mt-0.5 text-xs text-slate-500">Considera imóveis com finalidade de venda ou lançamento que ainda não foram vendidos.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/imobiliaria/relatorios" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
            Ver relatórios
          </Link>
          <Link to="/imobiliaria/assinatura" className={buttonStyles({ variant: 'subtle', size: 'sm' })}>
            Assinatura
          </Link>
        </div>
      </section>

      <PropertyFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditingProperty(null)
        }}
        property={editingProperty}
        defaultCompanyId={companyId}
        onSaved={() => {
          setFormOpen(false)
          setEditingProperty(null)
          reload()
        }}
      />
    </div>
  )
}
