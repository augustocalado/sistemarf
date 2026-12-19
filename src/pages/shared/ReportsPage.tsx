import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { BuildingComplex, ChartColumn, CircleDollarSign, Download, FileSpreadsheet, House, Target, TrendingUp, UserPlus, UsersRound } from 'lucide-react'
import { HorizontalBarChart, ReportTrendChart, UsersRolePie } from '@/components/charts/Charts'
import { MasterMonthlyContactsSection } from '@/components/contacts/MasterMonthlyContactsSection'
import { MonthlyContactsCard } from '@/components/contacts/MonthlyContactsCard'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { PageHeader, ProgressBar, StatCard, Tabs } from '@/components/ui/Misc'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { companyService, type TeamMemberView } from '@/services/companies/companyService'
import { reportService } from '@/services/reports/reportService'
import type { ReportPeriod } from '@/types'
import { downloadCsv } from '@/utils/export'
import { formatCurrency, formatCurrencyCompact, formatNumber } from '@/utils/format'

const PERIOD_OPTIONS: { id: ReportPeriod; label: string }[] = [
  { id: '30d', label: 'Últimos 30 dias' },
  { id: '90d', label: 'Últimos 90 dias' },
  { id: '12m', label: 'Últimos 12 meses' },
]

/* ------------------------------------------------------------------ */
/* Relatórios — Master                                                 */
/* ------------------------------------------------------------------ */

function MasterReport() {
  const { toast } = useToast()
  const [period, setPeriod] = useState<ReportPeriod>('90d')
  const { data: summary, loading, error, reload } = useQuery(() => reportService.getReportSummary(period), [period])

  const exportCsv = () => {
    if (!summary) return
    const rows = summary.revenueSeries.map((s) => ({
      Periodo: s.label,
      Receita: s.receita,
      NovasAssinaturas: s.novasAssinaturas,
    }))
    downloadCsv(`relatorio_master_${period}.csv`, rows, [
      { key: 'Periodo', label: 'Período' },
      { key: 'Receita', label: 'Receita (R$)' },
      { key: 'NovasAssinaturas', label: 'Novas assinaturas' },
    ])
    toast.success('Relatório exportado em CSV.')
  }

  if (error) return <ErrorState message={error} onRetry={reload} />

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={period} onChange={(id) => setPeriod(id as ReportPeriod)} items={PERIOD_OPTIONS.map((p) => ({ id: p.id, label: p.label }))} />
        <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={exportCsv} disabled={!summary}>
          Exportar CSV
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Novos usuários" value={summary ? formatNumber(summary.newUsers) : '—'} icon={<UserPlus className="h-5 w-5" />} tone="navy" hint="No período selecionado" loading={loading && !summary} />
        <StatCard label="Novos imóveis" value={summary ? formatNumber(summary.newProperties) : '—'} icon={<House className="h-5 w-5" />} tone="orange" hint="Cadastros no período" loading={loading && !summary} />
        <StatCard label="Novas assinaturas" value={summary ? formatNumber(summary.newSubscriptions) : '—'} icon={<UsersRound className="h-5 w-5" />} tone="purple" hint="Planos pagos iniciados" loading={loading && !summary} />
        <StatCard label="Receita confirmada" value={summary ? formatCurrencyCompact(summary.revenue) : '—'} icon={<CircleDollarSign className="h-5 w-5" />} tone="green" hint="Pagamentos recebidos" loading={loading && !summary} />
        <StatCard label="Conversão de visitantes" value={summary ? `${summary.conversionRate.toLocaleString('pt-BR')}%` : '—'} icon={<Target className="h-5 w-5" />} tone="blue" hint="Visitantes que assinaram" loading={loading && !summary} />
      </div>

      <MasterMonthlyContactsSection />

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <div className="mb-4">
            <h2 className="section-title">Receita e novas assinaturas</h2>
            <p className="mt-0.5 text-xs text-slate-500">Evolução no período selecionado ({PERIOD_OPTIONS.find((p) => p.id === period)?.label.toLowerCase()}).</p>
          </div>
          {summary ? <ReportTrendChart data={summary.revenueSeries} /> : <Skeleton className="h-[300px] w-full" />}
        </div>
        <div className="card p-5">
          <div className="mb-3">
            <h2 className="section-title">Usuários por perfil</h2>
            <p className="mt-0.5 text-xs text-slate-500">Distribuição atual da base.</p>
          </div>
          {summary ? <UsersRolePie data={summary.usersByRole} /> : <Skeleton className="h-[260px] w-full" />}
        </div>
      </div>

      <div className="mt-5 card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="section-title">Cidades com mais imóveis</h2>
          <p className="mt-0.5 text-xs text-slate-500">Ranking por volume de imóveis e valor médio anunciado.</p>
        </div>
        {!summary ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : summary.topCities.length === 0 ? (
          <EmptyState icon={<ChartColumn className="h-7 w-7" />} title="Sem dados no período" description="Cadastre imóveis para visualizar o ranking de cidades." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line bg-slate-50/80 text-left text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  <th className="px-5 py-3">#</th>
                  <th className="px-4 py-3">Cidade</th>
                  <th className="px-4 py-3">Imóveis</th>
                  <th className="px-4 py-3">Participação</th>
                  <th className="px-4 py-3 text-right">Valor médio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {summary.topCities.map((city, index) => {
                  const max = summary.topCities[0]?.properties ?? 1
                  return (
                    <tr key={city.city} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3 font-bold text-slate-400">{index + 1}</td>
                      <td className="px-4 py-3 font-semibold text-navy-900">{city.city}</td>
                      <td className="px-4 py-3 text-navy-800">{city.properties}</td>
                      <td className="w-48 px-4 py-3">
                        <div className="flex items-center gap-2">
                          <ProgressBar value={(city.properties / max) * 100} tone={index === 0 ? 'orange' : 'navy'} className="flex-1" />
                          <span className="w-10 text-right text-[11px] font-semibold text-slate-500">{Math.round((city.properties / max) * 100)}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-navy-900">{formatCurrency(city.avgPrice)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Relatórios — Imobiliária                                            */
/* ------------------------------------------------------------------ */

function CompanyReport({ companyId, userId }: { companyId: string; userId?: string }) {
  const { toast } = useToast()
  const { data: metrics, loading, error, reload } = useQuery(() => reportService.getCompanyMetrics(companyId), [companyId])
  const { data: team } = useQuery(() => companyService.getTeam(companyId), [companyId])

  const maxTeamFavorites = useMemo(() => Math.max(1, ...(metrics?.teamPerformance.map((t) => t.favorites) ?? [1])), [metrics])

  const exportCsv = () => {
    if (!team || team.length === 0) {
      toast.warning('Não há dados de equipe para exportar.')
      return
    }
    const rows = team.map((m) => ({
      Nome: m.user.name,
      Email: m.user.email,
      Papel: m.role === 'admin' ? 'Administrador' : 'Corretor',
      Status: m.user.status,
      Favoritos: m.favoritesCount,
      Buscas: m.searchesCount,
      EntrouEm: m.joinedAt,
    }))
    downloadCsv('relatorio_utilizacao_equipe.csv', rows, [
      { key: 'Nome', label: 'Nome' },
      { key: 'Email', label: 'E-mail' },
      { key: 'Papel', label: 'Papel' },
      { key: 'Status', label: 'Status' },
      { key: 'Favoritos', label: 'Favoritos' },
      { key: 'Buscas', label: 'Buscas realizadas' },
      { key: 'EntrouEm', label: 'Membro desde' },
    ])
    toast.success('Relatório de utilização exportado em CSV.')
  }

  if (error) return <ErrorState message={error} onRetry={reload} />

  const columns: Column<TeamMemberView>[] = [
    {
      key: 'name',
      header: 'Membro da equipe',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-navy-900">{row.user.name}</p>
          <p className="truncate text-xs text-slate-500">{row.user.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Papel',
      hideOnMobile: true,
      render: (row) => <Badge tone={row.role === 'admin' ? 'navy' : 'orange'}>{row.role === 'admin' ? 'Administrador' : 'Corretor'}</Badge>,
    },
    { key: 'searches', header: 'Buscas realizadas', align: 'right', render: (row) => <span className="font-semibold text-navy-900">{row.searchesCount}</span> },
    { key: 'favorites', header: 'Favoritos salvos', align: 'right', render: (row) => <span className="font-semibold text-navy-900">{row.favoritesCount}</span> },
  ]

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Resumo de utilização da equipe e da carteira da imobiliária.</p>
        <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={exportCsv} disabled={!team}>
          Exportar CSV
        </Button>
      </div>

      <div className="mb-5">
        <MonthlyContactsCard mode="company" companyId={companyId} userId={userId} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Equipe" value={metrics ? formatNumber(metrics.teamCount) : '—'} icon={<UsersRound className="h-5 w-5" />} tone="navy" hint="Usuários vinculados" loading={loading && !metrics} />
        <StatCard
          label="Imóveis disponíveis"
          value={metrics ? formatNumber(metrics.activeProperties) : '—'}
          icon={<House className="h-5 w-5" />}
          tone="orange"
          hint={metrics ? `${metrics.reservedProperties} reservados · ${metrics.soldProperties} vendidos` : undefined}
          loading={loading && !metrics}
        />
        <StatCard label="Valor da carteira" value={metrics ? formatCurrencyCompact(metrics.totalPortfolioValue) : '—'} icon={<CircleDollarSign className="h-5 w-5" />} tone="green" hint="Imóveis à venda disponíveis/reservados" loading={loading && !metrics} />
        <StatCard label="Importações realizadas" value={metrics ? formatNumber(metrics.importsCount) : '—'} icon={<FileSpreadsheet className="h-5 w-5" />} tone="purple" hint="Planilhas processadas" loading={loading && !metrics} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <div className="card p-5">
          <div className="mb-3">
            <h2 className="section-title">Carteira por cidade</h2>
            <p className="mt-0.5 text-xs text-slate-500">Quantidade de imóveis cadastrados por cidade.</p>
          </div>
          {metrics ? (
            metrics.propertiesByCity.length > 0 ? (
              <HorizontalBarChart data={metrics.propertiesByCity.map((c) => ({ name: c.city, value: c.total }))} color="#0b1f3c" height={200} />
            ) : (
              <EmptyState icon={<House className="h-7 w-7" />} title="Nenhum imóvel cadastrado" description="Cadastre ou importe imóveis para visualizar a distribuição por cidade." className="py-8" />
            )
          ) : (
            <Skeleton className="h-[260px] w-full" />
          )}
        </div>

        <div className="card p-5">
          <div className="mb-3">
            <h2 className="section-title">Engajamento da equipe</h2>
            <p className="mt-0.5 text-xs text-slate-500">Favoritos salvos por corretor — indica interesse na carteira.</p>
          </div>
          {metrics ? (
            metrics.teamPerformance.length > 0 ? (
              <ul className="space-y-3.5 pt-1">
                {metrics.teamPerformance.map((member) => (
                  <li key={member.name}>
                    <div className="mb-1 flex items-center justify-between text-[13px]">
                      <span className="font-semibold text-navy-900">{member.name}</span>
                      <span className="text-xs text-slate-500">
                        {member.favorites} favorito{member.favorites === 1 ? '' : 's'} · {member.searches} busca{member.searches === 1 ? '' : 's'}
                      </span>
                    </div>
                    <ProgressBar value={(member.favorites / maxTeamFavorites) * 100} tone="orange" />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={<UsersRound className="h-7 w-7" />} title="Sem corretores na equipe" description="Convide corretores para acompanhar o engajamento." className="py-8" />
            )
          ) : (
            <div className="space-y-4">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          )}
          <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-navy-50/70 px-3.5 py-3 text-xs leading-relaxed text-navy-800">
            <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-accent-500" />
            <span>Os indicadores de utilização consideram buscas e favoritos registrados pelos corretores vinculados à sua imobiliária.</span>
          </div>
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-3 flex items-center gap-2">
          <BuildingComplex className="h-4.5 w-4.5 text-navy-700" />
          <h2 className="section-title">Utilização por membro da equipe</h2>
        </div>
        <DataTable
          columns={columns}
          data={team ?? []}
          rowKey={(row) => row.memberId}
          loading={!team}
          dense
          empty={<EmptyState icon={<UsersRound className="h-7 w-7" />} title="Nenhum membro na equipe" description="Adicione corretores à sua equipe para acompanhar a utilização da plataforma." />}
        />
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */

export function ReportsPage({ mode }: { mode: 'master' | 'company' }) {
  const { session } = useAuth()
  const { hash } = useLocation()

  useEffect(() => {
    if (hash === '#contatos') {
      const el = document.getElementById('contatos')
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [hash])

  return (
    <div>
      <PageHeader
        eyebrow={mode === 'master' ? 'Gestão' : 'Gestão'}
        title="Relatórios"
        subtitle={
          mode === 'master'
            ? 'Indicadores consolidados de crescimento, receita, contatos de anunciantes e distribuição geográfica da base de imóveis.'
            : 'Relatórios de utilização da plataforma, contatos recebidos e carteira de imóveis da imobiliária.'
        }
      />
      {mode === 'master' ? <MasterReport /> : session?.companyId ? <CompanyReport companyId={session.companyId} userId={session.userId} /> : <ErrorState message="Seu usuário não está vinculado a uma imobiliária." />}
    </div>
  )
}
