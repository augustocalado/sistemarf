import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BuildingComplex,
  Clock,
  House,
  ImageOff,
  Layers,
  Mail,
  MessageCircle,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  TriangleExclamationPoint,
} from 'lucide-react'
import { GrowthLineChart, PlanPieChart, RevenueBarChart, HorizontalBarChart } from '@/components/charts/Charts'
import { AdminMessageComposerModal } from '@/components/master/AdminMessageComposerModal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ErrorState, Skeleton } from '@/components/ui/Feedback'
import { PageHeader, SmartImage, StatCard } from '@/components/ui/Misc'
import { PropertyStatusBadge } from '@/components/ui/StatusBadges'
import { PROPERTY_TYPE_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { propertyContactService } from '@/services/contacts/propertyContactService'
import { reportService } from '@/services/reports/reportService'
import type { AdminMessageCategory } from '@/types'
import { formatCurrency, formatRelative } from '@/utils/format'

const MESSAGE_CATEGORY_LABELS: Record<AdminMessageCategory, string> = {
  atualizacao_sistema: 'Atualização do sistema',
  novidade: 'Novidade',
  manutencao: 'Manutenção',
  comunicado: 'Comunicado',
  outro: 'Outro',
}

export function MasterDashboard() {
  const { session } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [messageModalOpen, setMessageModalOpen] = useState(false)

  const { data: metrics, loading, error, reload } = useQuery(() => reportService.getMasterMetrics(), [])
  const { data: monthlyContacts } = useQuery(() => propertyContactService.getMasterMonthlyOverview(), [])
  const { data: recentLogs } = useQuery(() => repositories.auditLogs.list({ pageSize: 6, sortBy: 'createdAt', sortDir: 'desc' }), [])
  const { data: sentMessages, reload: reloadMessages } = useQuery(() => repositories.adminMessages.listAll(), [])

  const deleteSentMessage = async (id: string) => {
    try {
      await repositories.adminMessages.remove(id)
      toast.info('Mensagem removida da caixa dos usuários.')
      reloadMessages()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível excluir a mensagem.')
    }
  }

  if (error) return <ErrorState message={error} onRetry={reload} />

  return (
    <div>
      <PageHeader
        eyebrow="Administração master"
        title={`Olá, ${session?.name.split(' ')[0] ?? 'administrador'} 👋`}
        subtitle="Acompanhe os principais indicadores da plataforma em tempo real."
        actions={
          <>
            <Button variant="primary" leftIcon={<Send className="h-4 w-4" />} onClick={() => setMessageModalOpen(true)}>
              Enviar mensagem
            </Button>
            <Button variant="outline" leftIcon={<TrendingUp className="h-4 w-4" />} onClick={() => navigate('/master/relatorios')}>
              Ver relatórios
            </Button>
            <Button variant="accent" leftIcon={<Sparkles className="h-4 w-4" />} onClick={() => navigate('/master/planos')}>
              Gerenciar planos
            </Button>
          </>
        }
      />

      {/* Indicadores principais */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicadores principais">
        <StatCard
          label="Corretores cadastrados"
          value={metrics ? metrics.totalBrokers : '—'}
          icon={<UserRound className="h-5 w-5" />}
          hint={metrics ? `+${metrics.newUsersLast30Days} novos usuários em 30 dias` : undefined}
          trend={{ value: '8,4%', positive: true }}
          tone="navy"
          loading={loading && !metrics}
          onClick={() => navigate('/master/corretores')}
        />
        <StatCard
          label="Imobiliárias"
          value={metrics ? metrics.totalCompanies : '—'}
          icon={<BuildingComplex className="h-5 w-5" />}
          hint="Empresas ativas na plataforma"
          trend={{ value: '1 nova no mês', positive: true }}
          tone="orange"
          loading={loading && !metrics}
          onClick={() => navigate('/master/imobiliarias')}
        />
        <StatCard
          label="Imóveis cadastrados"
          value={metrics ? metrics.totalProperties : '—'}
          icon={<House className="h-5 w-5" />}
          hint={metrics ? `${metrics.totalDevelopments} empreendimentos vinculados` : undefined}
          tone="blue"
          loading={loading && !metrics}
          onClick={() => navigate('/master/imoveis')}
        />
        <StatCard
          label="Receita mensal recorrente"
          value={metrics ? formatCurrency(metrics.monthlyRevenue) : '—'}
          icon={<Wallet className="h-5 w-5" />}
          hint="Assinaturas ativas (anuais rateadas)"
          trend={{ value: '11,2%', positive: true }}
          tone="green"
          loading={loading && !metrics}
          onClick={() => navigate('/master/assinaturas')}
        />
      </section>

      <section className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicadores secundários">
        <StatCard
          label="Assinaturas ativas"
          value={metrics ? metrics.activeSubscriptions : '—'}
          icon={<Sparkles className="h-5 w-5" />}
          hint="Planos pagos e gratuitos em dia"
          tone="navy"
          loading={loading && !metrics}
          onClick={() => navigate('/master/assinaturas')}
        />
        <StatCard
          label="Assinaturas vencidas"
          value={metrics ? metrics.overdueSubscriptions : '—'}
          icon={<TriangleExclamationPoint className="h-5 w-5" />}
          hint="Requerem cobrança ou regularização"
          tone="red"
          loading={loading && !metrics}
          onClick={() => navigate('/master/assinaturas')}
        />
        <StatCard
          label="Novos usuários (30 dias)"
          value={metrics ? metrics.newUsersLast30Days : '—'}
          icon={<UserPlus className="h-5 w-5" />}
          hint="Corretores e imobiliárias"
          tone="purple"
          loading={loading && !metrics}
          onClick={() => navigate('/master/usuarios')}
        />
        <StatCard
          label="Empreendimentos"
          value={metrics ? metrics.totalDevelopments : '—'}
          icon={<Layers className="h-5 w-5" />}
          hint="Lançamentos, obras e prontos"
          tone="orange"
          loading={loading && !metrics}
          onClick={() => navigate('/master/empreendimentos')}
        />
      </section>

      {/* Alertas de qualidade da carteira + contatos do mês */}
      <section className="mt-4 grid gap-4 md:grid-cols-3" aria-label="Alertas e contatos de imóveis">
        <button
          type="button"
          onClick={() => navigate('/master/relatorios#contatos')}
          className="card flex items-center justify-between gap-4 border-emerald-200/80 bg-emerald-50/45 p-5 text-left transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-pop"
        >
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <MessageCircle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-bold tracking-wide text-emerald-700 uppercase">Contatos no mês</p>
              <p className="mt-0.5 font-display text-lg font-extrabold text-navy-900">
                {monthlyContacts
                  ? `${monthlyContacts.totalContacts} contato${monthlyContacts.totalContacts === 1 ? '' : 's'}`
                  : 'Carregando...'}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {monthlyContacts
                  ? `${monthlyContacts.uniqueAdvertisersContacted} anunciante(s) em ${monthlyContacts.monthLabel}. Clique para detalhar.`
                  : 'Cliques de clientes no WhatsApp dos imóveis.'}
              </p>
            </div>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-emerald-600" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/master/imoveis?alert=no_photo')}
          className="card flex items-center justify-between gap-4 border-red-200/80 bg-red-50/40 p-5 text-left transition hover:-translate-y-0.5 hover:border-red-300 hover:shadow-pop"
        >
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
              <ImageOff className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-bold tracking-wide text-red-700 uppercase">Alerta de mídia</p>
              <p className="mt-0.5 font-display text-lg font-extrabold text-navy-900">
                {metrics ? `${metrics.propertiesWithoutPhoto} imóvel(is) sem foto` : 'Carregando...'}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Clique para listar apenas os imóveis cadastrados sem nenhuma foto anexada.
              </p>
            </div>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-red-500" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/master/imoveis?alert=stale_15')}
          className="card flex items-center justify-between gap-4 border-amber-200/80 bg-amber-50/45 p-5 text-left transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-pop"
        >
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Clock className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-bold tracking-wide text-amber-700 uppercase">Alerta de atualização</p>
              <p className="mt-0.5 font-display text-lg font-extrabold text-navy-900">
                {metrics ? `${metrics.stalePropertiesCount} imóvel(is) há +15 dias sem atualizar` : 'Carregando...'}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Clique para filtrar imóveis cuja última atualização passou de 15 dias.
              </p>
            </div>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-amber-600" />
        </button>
      </section>

      {/* Comunicados e mensagens aos usuários */}
      <section className="card mt-5 overflow-hidden" aria-label="Mensagens enviadas aos usuários">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
              <Mail className="h-5 w-5" />
            </span>
            <div>
              <h2 className="section-title">Mensagens para caixa dos usuários</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Envie comunicados sobre atualizações do sistema ou avisos individuais escolhendo destinatários por checkbox.
              </p>
            </div>
          </div>
          <Button variant="accent" size="sm" leftIcon={<Send className="h-3.5 w-3.5" />} onClick={() => setMessageModalOpen(true)}>
            Nova mensagem
          </Button>
        </div>

        {(sentMessages ?? []).length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">Nenhuma mensagem enviada ainda.</p>
        ) : (
          <ul className="divide-y divide-line/70">
            {(sentMessages ?? []).slice(0, 5).map((msg) => (
              <li key={msg.id} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="blue">{MESSAGE_CATEGORY_LABELS[msg.category]}</Badge>
                    <Badge tone={msg.scope === 'geral' ? 'navy' : 'purple'}>
                      <Users className="h-3 w-3" />
                      {msg.scope === 'geral' ? 'Geral (todos)' : `Individual (${msg.recipientUserIds.length})`}
                    </Badge>
                    <span className="text-[11px] text-slate-400">
                      {formatRelative(msg.createdAt)} · {msg.readBy.length} leitura(s)
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-navy-900">{msg.title}</p>
                  <p className="line-clamp-2 text-xs text-slate-500">{msg.body}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteSentMessage(msg.id)}
                  title="Remover mensagem"
                  aria-label={`Remover mensagem ${msg.title}`}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center self-end rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 sm:self-center"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Gráficos */}
      <section className="mt-6 grid gap-5 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="section-title">Receita x meta mensal</h2>
              <p className="mt-0.5 text-xs text-slate-500">Pagamentos confirmados nos últimos 6 meses.</p>
            </div>
            <Badge tone="navy">Últimos 6 meses</Badge>
          </div>
          {metrics ? <RevenueBarChart data={metrics.revenueByMonth} /> : <Skeleton className="h-[280px] w-full" />}
        </div>

        <div className="card p-5">
          <div className="mb-2">
            <h2 className="section-title">Assinaturas por plano</h2>
            <p className="mt-0.5 text-xs text-slate-500">Distribuição dos planos em vigor.</p>
          </div>
          {metrics ? (
            metrics.planDistribution.length > 0 ? (
              <PlanPieChart data={metrics.planDistribution} />
            ) : (
              <p className="py-16 text-center text-sm text-slate-500">Nenhuma assinatura ativa.</p>
            )
          ) : (
            <Skeleton className="h-[300px] w-full" />
          )}
        </div>
      </section>

      <section className="mt-5 grid gap-5 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <div className="mb-4">
            <h2 className="section-title">Crescimento da rede</h2>
            <p className="mt-0.5 text-xs text-slate-500">Evolução de corretores e imobiliárias cadastrados.</p>
          </div>
          {metrics ? <GrowthLineChart data={metrics.brokerageGrowth} /> : <Skeleton className="h-[280px] w-full" />}
        </div>
        <div className="card p-5">
          <div className="mb-3">
            <h2 className="section-title">Imóveis por estado</h2>
            <p className="mt-0.5 text-xs text-slate-500">Concentração geográfica da carteira.</p>
          </div>
          {metrics ? (
            <HorizontalBarChart
              data={metrics.propertiesByState.map((item) => ({ name: item.state, value: item.total }))}
              color="#f97316"
              height={200}
            />
          ) : (
            <Skeleton className="h-[240px] w-full" />
          )}
        </div>
      </section>

      {/* Tabelas inferiores */}
      <section className="mt-5 grid gap-5 xl:grid-cols-5">
        <div className="card overflow-hidden xl:col-span-3">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="section-title">Imóveis recentes</h2>
              <p className="mt-0.5 text-xs text-slate-500">Últimos imóveis cadastrados na plataforma.</p>
            </div>
            <Link to="/master/imoveis" className="inline-flex items-center gap-1 text-xs font-bold text-navy-700 hover:text-accent-600">
              Ver todos <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {!metrics ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : metrics.recentProperties.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">Nenhum imóvel cadastrado ainda.</p>
          ) : (
            <ul className="divide-y divide-line/70">
              {metrics.recentProperties.slice(0, 5).map((p) => (
                <li key={p.id}>
                  <Link to={`/imovel/${p.id}`} className="flex items-center gap-3.5 px-5 py-3 transition hover:bg-navy-50/40">
                    <SmartImage src={p.images[0]} alt={p.title} className="h-13 w-18 shrink-0 rounded-lg object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-navy-900">{p.title}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {p.code} · {PROPERTY_TYPE_LABELS[p.type]} · {p.neighborhood}, {p.city}/{p.state}
                      </p>
                    </div>
                    <div className="hidden text-right sm:block">
                      <p className="text-sm font-bold text-navy-900">{formatCurrency(p.price)}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{formatRelative(p.createdAt)}</p>
                    </div>
                    <PropertyStatusBadge status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="section-title">Atividades recentes</h2>
              <p className="mt-0.5 text-xs text-slate-500">Últimos registros de auditoria.</p>
            </div>
            <Link to="/master/logs" className="inline-flex items-center gap-1 text-xs font-bold text-navy-700 hover:text-accent-600">
              Ver logs <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {!recentLogs ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : recentLogs.data.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">Nenhuma atividade registrada.</p>
          ) : (
            <ul className="divide-y divide-line/70">
              {recentLogs.data.map((log) => (
                <li key={log.id} className="flex items-start gap-3 px-5 py-3.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
                    <Clock className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] leading-snug text-navy-800">{log.description}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {log.userName} · {formatRelative(log.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <AdminMessageComposerModal
        open={messageModalOpen}
        onClose={() => setMessageModalOpen(false)}
        onSent={reloadMessages}
      />
    </div>
  )
}
