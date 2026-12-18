import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BuildingComplex, Camera, Check, Home, Lock, MessageCircle, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { CardSkeleton, EmptyState } from '@/components/ui/Feedback'
import { APP_NAME } from '@/config/app'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { settingsService } from '@/services/settings/settingsService'
import type { BillingCycle, Plan } from '@/types'
import { cn } from '@/utils/cn'
import { formatCurrency } from '@/utils/format'
import { buildPlansFaqJsonLd } from '@/utils/schema'
import { applySeoMeta } from '@/utils/seo'

function suggestedRoleForPlan(plan: Plan): 'broker' | 'company' {
  return plan.users > 1 || plan.id === 'plan_empresa' || plan.id === 'plan_business' ? 'company' : 'broker'
}

export function PublicPlansPage() {
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  const [settings, setSettings] = useState(() => settingsService.get())
  const { data: plans, loading } = useQuery(() => repositories.plans.list({ status: 'active' }), [])

  useEffect(() => settingsService.subscribe(() => setSettings(settingsService.get())), [])

  useEffect(() => {
    return applySeoMeta({
      title: `Planos para Corretores e Imobiliárias | ${APP_NAME}`,
      description: `Conheça os planos do ${APP_NAME} para corretores autônomos, imobiliárias e construtoras. Comece grátis ou teste os planos profissionais.`,
      canonicalPath: '/planos',
      jsonLd: buildPlansFaqJsonLd(),
    })
  }, [])

  const activePlans = (plans ?? []).filter((p) => p.status === 'active').sort((a, b) => a.order - b.order)
  const whatsappDigits = settings.supportPhone.replace(/\D/g, '')
  const whatsappHref = whatsappDigits
    ? `https://wa.me/55${whatsappDigits}?text=${encodeURIComponent(`Olá! Quero saber mais sobre os planos do ${settings.platformName || APP_NAME}.`)}`
    : null

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line bg-navy-950 py-14 text-white">
        <div className="pointer-events-none absolute -top-28 right-0 h-80 w-80 rounded-full bg-accent-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-10 h-80 w-80 rounded-full bg-navy-500/25 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-[11px] font-bold tracking-[0.14em] text-accent-300 uppercase ring-1 ring-white/10 ring-inset">
            <Sparkles className="h-3.5 w-3.5" />
            Planos e assinaturas
          </span>
          <h1 className="mx-auto mt-4 max-w-3xl font-display text-3xl leading-tight font-extrabold sm:text-4xl lg:text-[42px]">
            Planos sob medida para <span className="text-accent-400">corretores e imobiliárias</span>
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-navy-100/80 sm:text-base">
            Divulgue imóveis em todo o litoral brasileiro, organize sua carteira com privacidade total dos proprietários e feche negócios mais rápido.
          </p>

          {/* Seletor Mensal / Anual */}
          <div className="mt-7 inline-flex items-center gap-1 rounded-2xl bg-white/10 p-1.5 ring-1 ring-white/15">
            <button
              type="button"
              onClick={() => setCycle('monthly')}
              className={cn(
                'rounded-xl px-5 py-2 text-xs font-bold transition sm:text-sm',
                cycle === 'monthly' ? 'bg-white text-navy-950 shadow-sm' : 'text-navy-100 hover:text-white',
              )}
            >
              Mensal
            </button>
            <button
              type="button"
              onClick={() => setCycle('yearly')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold transition sm:text-sm',
                cycle === 'yearly' ? 'bg-white text-navy-950 shadow-sm' : 'text-navy-100 hover:text-white',
              )}
            >
              Anual
              <span className="rounded-full bg-accent-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                Economize 2 meses
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Grade de Planos */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {loading ? (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        ) : activePlans.length === 0 ? (
          <EmptyState
            title="Nenhum plano disponível no momento"
            description="Entre em contato com nossa equipe comercial para ativar seu acesso."
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {activePlans.map((plan) => {
              const role = suggestedRoleForPlan(plan)
              const isFree = plan.priceMonthly === 0
              const yearlyMonthlyEq = plan.priceYearly > 0 ? plan.priceYearly / 12 : 0
              const displayedPrice = isFree ? 0 : cycle === 'yearly' ? yearlyMonthlyEq : plan.priceMonthly
              const signupHref = `/login?modo=cadastro&perfil=${role}&plano=${encodeURIComponent(plan.id)}`

              return (
                <article
                  key={plan.id}
                  className={cn(
                    'relative flex flex-col justify-between rounded-3xl border bg-white p-6 shadow-card transition hover:-translate-y-0.5 hover:shadow-pop',
                    plan.highlighted ? 'border-accent-400 ring-2 ring-accent-500/20' : 'border-line',
                  )}
                >
                  {plan.highlighted && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-accent-500 px-3.5 py-1 text-[11px] font-extrabold tracking-wide text-white uppercase shadow-sm">
                      Mais escolhido
                    </span>
                  )}

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-xl font-extrabold text-navy-900">{plan.name}</h2>
                      <Badge tone={role === 'company' ? 'navy' : 'orange'}>
                        {role === 'company' ? 'Imobiliária' : 'Corretor'}
                      </Badge>
                    </div>
                    <p className="mt-2 min-h-[40px] text-xs leading-relaxed text-slate-500">{plan.description}</p>

                    <div className="mt-5 border-y border-line py-4">
                      {isFree ? (
                        <div>
                          <p className="font-display text-3xl font-extrabold text-navy-900">Grátis</p>
                          <p className="mt-1 text-xs text-slate-500">Sem cartão de crédito para começar</p>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-baseline gap-1">
                            <span className="font-display text-3xl font-extrabold text-navy-900">
                              {formatCurrency(displayedPrice, true)}
                            </span>
                            <span className="text-xs font-semibold text-slate-500">/mês</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {cycle === 'yearly'
                              ? `Cobrado anualmente (${formatCurrency(plan.priceYearly, true)}/ano)`
                              : plan.priceYearly > 0
                                ? `Ou ${formatCurrency(plan.priceYearly, true)}/ano no plano anual`
                                : 'Cobrança mensal sem fidelidade'}
                          </p>
                          {plan.trialDays > 0 && (
                            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                              <Sparkles className="h-3 w-3" />
                              {plan.trialDays} dias grátis para testar
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Resumo de limites */}
                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-center">
                      <div>
                        <Home className="mx-auto h-3.5 w-3.5 text-navy-700" />
                        <p className="mt-1 text-xs font-extrabold text-navy-900">{plan.propertyLimit.toLocaleString('pt-BR')}</p>
                        <p className="text-[10px] text-slate-500">imóveis</p>
                      </div>
                      <div>
                        <Camera className="mx-auto h-3.5 w-3.5 text-navy-700" />
                        <p className="mt-1 text-xs font-extrabold text-navy-900">{plan.photoLimit}</p>
                        <p className="text-[10px] text-slate-500">fotos/imóvel</p>
                      </div>
                      <div>
                        <Users className="mx-auto h-3.5 w-3.5 text-navy-700" />
                        <p className="mt-1 text-xs font-extrabold text-navy-900">{plan.users}</p>
                        <p className="text-[10px] text-slate-500">{plan.users === 1 ? 'usuário' : 'corretores'}</p>
                      </div>
                    </div>

                    {/* Lista de recursos */}
                    <ul className="mt-5 space-y-2.5">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-xs leading-snug text-slate-600">
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                            <Check className="h-3 w-3" />
                          </span>
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-4">
                    <Link
                      to={signupHref}
                      className={cn(
                        'inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition active:scale-[0.99]',
                        plan.highlighted
                          ? 'bg-accent-500 text-white shadow-sm hover:bg-accent-600'
                          : 'bg-navy-900 text-white hover:bg-navy-800',
                      )}
                    >
                      {isFree ? 'Criar conta grátis' : plan.trialDays > 0 ? `Testar ${plan.trialDays} dias grátis` : 'Escolher plano'}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* Diferenciais de segurança e operação */}
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {[
            {
              icon: Lock,
              title: 'Privacidade do proprietário',
              text: 'Endereço completo, nome e contato do proprietário ficam protegidos e visíveis apenas para quem cadastrou o imóvel.',
            },
            {
              icon: ShieldCheck,
              title: 'Infraestrutura segura na nuvem',
              text: 'Banco de dados PostgreSQL com controle de acesso por linha (RLS) e mídia otimizada em CDN de alta velocidade.',
            },
            {
              icon: BuildingComplex,
              title: 'Upgrade sem burocracia',
              text: 'Comece no plano gratuito ou no período de teste e mude de plano a qualquer momento direto pelo seu painel.',
            },
          ].map((item) => (
            <div key={item.title} className="card p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy-800">
                <item.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-navy-900">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{item.text}</p>
            </div>
          ))}
        </div>

        {/* CTA comercial / dúvidas */}
        <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-3xl bg-navy-900 p-6 text-white sm:flex-row sm:items-center sm:p-8">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-accent-400 uppercase">Atendimento comercial</p>
            <h2 className="mt-1 font-display text-xl font-extrabold sm:text-2xl">
              Precisa de um plano sob medida ou quer anunciar um banner?
            </h2>
            <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-navy-100/80 sm:text-sm">
              Fale com a equipe do {settings.platformName || APP_NAME} para redes de imobiliárias, construtoras ou campanhas em destaque.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-600"
              >
                <MessageCircle className="h-4 w-4" />
                Falar no WhatsApp
              </a>
            )}
            <Link
              to="/contato"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-white/10 px-5 text-sm font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20"
            >
              Ir para Contato
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
