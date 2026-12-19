import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, Download, House, MessageCircle, UsersRound } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { StatCard } from '@/components/ui/Misc'
import { ROLE_LABELS } from '@/config/app'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import {
  getCurrentMonthKey,
  getRecentMonthOptions,
  propertyContactService,
} from '@/services/contacts/propertyContactService'
import { downloadCsv } from '@/utils/export'
import { formatDateTime, formatNumber, pluralize } from '@/utils/format'

export function MasterMonthlyContactsSection() {
  const { toast } = useToast()
  const [monthKey, setMonthKey] = useState(() => getCurrentMonthKey())
  const monthOptions = useMemo(() => getRecentMonthOptions(12), [])

  const { data, loading } = useQuery(
    () => propertyContactService.getMasterMonthlyOverview(monthKey),
    [monthKey],
  )

  const handleExportCsv = () => {
    if (!data || data.byAdvertiser.length === 0) {
      toast.warning('Não há contatos registrados neste mês para exportar.')
      return
    }
    const rows = data.byAdvertiser.map((row) => ({
      Mes: data.monthLabel,
      Anunciante: row.name,
      Email: row.email,
      Perfil: ROLE_LABELS[row.role] ?? row.role,
      Imobiliaria: row.companyName ?? '',
      ContatosTotal: row.totalContacts,
      WhatsAppSite: row.whatsappPublicCount,
      WhatsAppInterno: row.whatsappInternalCount,
      ImoveisProcurados: row.propertiesCount,
      Codigos: row.properties.map((p) => `${p.code} (${p.count})`).join(', '),
      UltimoContato: formatDateTime(row.lastContactAt),
    }))
    downloadCsv(`contatos_anunciantes_${data.monthKey}.csv`, rows, [
      { key: 'Mes', label: 'Mês' },
      { key: 'Anunciante', label: 'Anunciante' },
      { key: 'Email', label: 'E-mail' },
      { key: 'Perfil', label: 'Perfil' },
      { key: 'Imobiliaria', label: 'Imobiliária' },
      { key: 'ContatosTotal', label: 'Total de contatos' },
      { key: 'WhatsAppSite', label: 'WhatsApp (site)' },
      { key: 'WhatsAppInterno', label: 'WhatsApp (parceiros)' },
      { key: 'ImoveisProcurados', label: 'Imóveis procurados' },
      { key: 'Codigos', label: 'Imóveis (cliques)' },
      { key: 'UltimoContato', label: 'Último contato' },
    ])
    toast.success('Relatório de contatos por anunciante exportado em CSV.')
  }

  return (
    <section id="contatos" className="mt-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-extrabold text-navy-900">
            Contatos recebidos pelos anunciantes
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Acompanhe quantos contatos de clientes (WhatsApp, telefone e e-mail) cada anunciante recebeu no mês selecionado.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-navy-800">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              aria-label="Filtrar mês dos contatos"
              className="bg-transparent text-xs font-semibold text-navy-900 focus:outline-none"
            >
              {monthOptions.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={handleExportCsv}
            disabled={!data || data.byAdvertiser.length === 0}
          >
            Exportar contatos
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Contatos no mês"
          value={data ? formatNumber(data.totalContacts) : '—'}
          icon={<MessageCircle className="h-5 w-5" />}
          tone="green"
          hint={data ? `Referente a ${data.monthLabel}` : undefined}
          loading={loading && !data}
        />
        <StatCard
          label="Anunciantes procurados"
          value={data ? formatNumber(data.uniqueAdvertisersContacted) : '—'}
          icon={<UsersRound className="h-5 w-5" />}
          tone="navy"
          hint="Corretores/imobiliárias com cliques"
          loading={loading && !data}
        />
        <StatCard
          label="Imóveis procurados"
          value={data ? formatNumber(data.uniquePropertiesContacted) : '—'}
          icon={<House className="h-5 w-5" />}
          tone="orange"
          hint="Anúncios que geraram contato"
          loading={loading && !data}
        />
        <StatCard
          label="WhatsApp pelo site"
          value={data ? formatNumber(data.byChannel.whatsappPublic) : '—'}
          icon={<MessageCircle className="h-5 w-5" />}
          tone="blue"
          hint={data ? `${data.byChannel.whatsappInternal} internos · ${data.byChannel.phone + data.byChannel.email} tel/e-mail` : undefined}
          loading={loading && !data}
        />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h3 className="section-title">Contatos por anunciante ({data?.monthLabel ?? monthKey})</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Ranking de anunciantes que mais receberam cliques de interesse no mês.
          </p>
        </div>
        {loading && !data ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : !data || data.byAdvertiser.length === 0 ? (
          <EmptyState
            icon={<MessageCircle className="h-7 w-7" />}
            title="Nenhum contato registrado neste mês"
            description="Assim que clientes ou corretores clicarem no WhatsApp de algum imóvel, a contagem aparecerá automaticamente aqui."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-line bg-slate-50/80 text-left text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  <th className="px-5 py-3">#</th>
                  <th className="px-4 py-3">Anunciante</th>
                  <th className="px-4 py-3">Perfil</th>
                  <th className="px-4 py-3">Imóveis clicados</th>
                  <th className="px-4 py-3 text-right">WhatsApp site</th>
                  <th className="px-4 py-3 text-right">Total no mês</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {data.byAdvertiser.map((row, idx) => (
                  <tr key={row.advertiserUserId} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-bold text-slate-400">{idx + 1}</td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-navy-900">{row.name}</p>
                      <p className="text-xs text-slate-500">
                        {row.email}
                        {row.companyName ? ` · ${row.companyName}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={row.role === 'company' ? 'orange' : row.role === 'broker' ? 'navy' : 'purple'}>
                        {ROLE_LABELS[row.role] ?? row.role}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {row.properties.slice(0, 4).map((p) => (
                          <Link
                            key={p.propertyId}
                            to={`/imovel/${p.propertyId}`}
                            title={p.title}
                            className="inline-flex items-center gap-1 rounded-md border border-line bg-white px-2 py-0.5 text-[11px] font-semibold text-navy-800 transition hover:border-accent-400 hover:text-accent-600"
                          >
                            <span className="font-mono">{p.code}</span>
                            <span className="text-emerald-600">({p.count})</span>
                          </Link>
                        ))}
                        {row.properties.length > 4 && (
                          <span className="text-[11px] font-semibold text-slate-400">
                            +{row.properties.length - 4} {pluralize(row.properties.length - 4, 'imóvel', 'imóveis')}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-600">
                      {row.whatsappPublicCount}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                        <MessageCircle className="h-3.5 w-3.5" />
                        {row.totalContacts}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
