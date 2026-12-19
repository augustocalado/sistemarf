import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, ChevronRight, MessageCircle, PhoneCall, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Feedback'
import { useQuery } from '@/hooks/useQuery'
import {
  getCurrentMonthKey,
  getRecentMonthOptions,
  propertyContactService,
} from '@/services/contacts/propertyContactService'
import { formatRelative, pluralize } from '@/utils/format'

interface MonthlyContactsCardProps {
  mode: 'broker' | 'company'
  userId?: string
  companyId?: string
}

export function MonthlyContactsCard({ mode, userId, companyId }: MonthlyContactsCardProps) {
  const [monthKey, setMonthKey] = useState(() => getCurrentMonthKey())
  const monthOptions = useMemo(() => getRecentMonthOptions(6), [])

  const { data, loading } = useQuery(async () => {
    if (mode === 'company' && companyId) {
      return propertyContactService.getMonthlySummaryForCompany(companyId, userId, monthKey)
    }
    if (userId) {
      return propertyContactService.getMonthlySummaryForUser(userId, monthKey)
    }
    return null
  }, [mode, userId, companyId, monthKey])

  const isCurrentMonth = monthKey === getCurrentMonthKey()
  const total = data?.totalContacts ?? 0
  const periodPhrase = isCurrentMonth ? 'Esse mês' : `Em ${data?.monthLabel ?? monthKey}`
  const subjectPhrase = mode === 'company' ? 'sua imobiliária teve' : 'você teve'

  return (
    <section className="card overflow-hidden border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-sm">
            <MessageCircle className="h-6 w-6" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-emerald-800 uppercase">
                <Sparkles className="h-3 w-3" />
                Contatos nos seus imóveis
              </span>
            </div>
            {loading && !data ? (
              <Skeleton className="mt-2 h-8 w-72" />
            ) : (
              <h2 className="mt-1.5 font-display text-xl font-extrabold text-navy-900 sm:text-2xl">
                {periodPhrase} {subjectPhrase}{' '}
                <span className="text-emerald-600">
                  {total} {pluralize(total, 'contato', 'contatos')}
                </span>
              </h2>
            )}
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Contabiliza cada clique em WhatsApp, telefone ou e-mail recebido nos imóveis anunciados por{' '}
              {mode === 'company' ? 'sua imobiliária' : 'você'}.
            </p>
          </div>
        </div>

        <label className="flex shrink-0 items-center gap-2 self-start rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-navy-800 shadow-xs">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          <select
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            aria-label="Selecionar mês de contatos"
            className="bg-transparent text-xs font-semibold text-navy-900 focus:outline-none"
          >
            {monthOptions.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {data && total > 0 && (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge tone="green">
              <MessageCircle className="h-3 w-3" />
              WhatsApp (site): {data.whatsappPublicCount}
            </Badge>
            {data.whatsappInternalCount > 0 && (
              <Badge tone="blue">
                <MessageCircle className="h-3 w-3" />
                WhatsApp (parceiros): {data.whatsappInternalCount}
              </Badge>
            )}
            {data.phoneCount + data.emailCount > 0 && (
              <Badge tone="slate">
                <PhoneCall className="h-3 w-3" />
                Telefone / E-mail: {data.phoneCount + data.emailCount}
              </Badge>
            )}
          </div>

          {data.byProperty.length > 0 && (
            <div className="mt-4 border-t border-emerald-100 pt-4">
              <p className="mb-2.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                Imóveis com contatos em {data.monthLabel}
              </p>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {data.byProperty.slice(0, 6).map((item) => (
                  <li key={item.propertyId}>
                    <Link
                      to={`/imovel/${item.propertyId}`}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-line bg-white px-3.5 py-2.5 transition hover:border-emerald-300 hover:bg-emerald-50/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-navy-900">
                          <span className="mr-1.5 font-mono text-accent-600">{item.code}</span>
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">Último {formatRelative(item.lastContactAt)}</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-800">
                        {item.count}
                        <ChevronRight className="h-3 w-3" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  )
}
