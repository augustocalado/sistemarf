import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Compass, FileText, Lock, MapPin, Pencil, Search, ShieldCheck, Waves } from 'lucide-react'
import { PublicBannerSlot } from '@/components/public/PublicBannerSlot'
import { APP_NAME, APP_SLOGAN, ROLE_HOME } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useQuery } from '@/hooks/useQuery'
import { bannerService } from '@/services/banners/bannerService'
import { settingsService } from '@/services/settings/settingsService'
import { buildAboutFaqJsonLd } from '@/utils/schema'
import { applySeoMeta } from '@/utils/seo'

export function PublicAboutPage() {
  const { session } = useAuth()
  const adminHref = session ? ROLE_HOME[session.role] : '/admin'
  const { data: activeBanners } = useQuery(() => bannerService.listActiveForHome(), [])
  const [siteSettings, setSiteSettings] = useState(() => settingsService.get())

  useEffect(() => settingsService.subscribe(() => setSiteSettings(settingsService.get())), [])

  useEffect(() => {
    return applySeoMeta({
      title: `Sobre | ${APP_NAME}`,
      description: `${APP_NAME} — ${APP_SLOGAN} ${siteSettings.aboutLead}`,
      canonicalPath: '/sobre',
      jsonLd: buildAboutFaqJsonLd(),
    })
  }, [siteSettings.aboutLead])

  return (
    <div>
      <section className="border-b border-line bg-navy-950 py-12 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold tracking-[0.14em] text-accent-400 uppercase">Sobre a plataforma</p>
              <h1 className="mt-1.5 font-display text-3xl font-extrabold sm:text-4xl">
                {APP_NAME} — {APP_SLOGAN}
              </h1>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-navy-100/85 sm:text-base">{siteSettings.aboutLead}</p>
            </div>
            {session?.role === 'master' && (
              <Link
                to="/master/sobre"
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20"
              >
                <Pencil className="h-3.5 w-3.5 text-accent-400" />
                Editar cidades no Admin
              </Link>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6 lg:px-8">
        <PublicBannerSlot slot="between_sections" banners={activeBanners ?? []} includeGlobal showAdvertiseFallback className="px-0 py-0" />

        {/* Destaque de cobertura nacional em todo o litoral brasileiro (editável no Admin) */}
        <section className="overflow-hidden rounded-3xl border border-line bg-white shadow-card">
          <div className="grid lg:grid-cols-12">
            <div className="bg-gradient-to-br from-navy-900 to-navy-950 p-7 text-white sm:p-9 lg:col-span-5">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold tracking-wider text-accent-300 uppercase">
                <Waves className="h-3.5 w-3.5" />
                Cobertura Litorânea Nacional
              </span>
              <h2 className="mt-4 font-display text-2xl font-extrabold sm:text-3xl">{siteSettings.aboutCoverageTitle}</h2>
              <p className="mt-3 text-sm leading-relaxed text-navy-100/85">{siteSettings.aboutCoverageDescription}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/cidades"
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent-500 px-4 text-xs font-bold text-white transition hover:bg-accent-600"
                >
                  <MapPin className="h-4 w-4" />
                  Ver cidades cadastradas
                </Link>
                <Link
                  to="/contato"
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20"
                >
                  Falar com a equipe
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="flex flex-col gap-4 p-6 sm:p-8 lg:col-span-7">
              {siteSettings.coastalRegions.map((item) => {
                const cityList = item.cities
                  .split(',')
                  .map((city) => city.trim())
                  .filter(Boolean)
                return (
                  <div key={item.id} className="rounded-2xl border border-line bg-surface/65 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-extrabold text-navy-900">
                        <Compass className="h-4 w-4 text-accent-500" />
                        {item.region}
                      </h3>
                      <span className="rounded-full bg-navy-900 px-2.5 py-0.5 text-[10px] font-bold text-white">{item.states}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {cityList.map((city) => (
                        <span
                          key={city}
                          className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-navy-800"
                        >
                          <MapPin className="h-3 w-3 text-accent-500" />
                          {city}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              })}
              {siteSettings.coastalRegions.length === 1 && (
                <div className="flex flex-1 flex-col justify-center gap-4 rounded-2xl border border-accent-100 bg-accent-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-extrabold text-navy-900">Atendimento focado no Litoral Sul de São Paulo</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Encontre imóveis à venda, para locação e lançamentos em Praia Grande e nas demais cidades da região.
                    </p>
                  </div>
                  <Link
                    to="/imoveis?cidade=Praia%20Grande"
                    className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-accent-500 px-4 text-xs font-bold text-white transition hover:bg-accent-600"
                  >
                    Ver imóveis em Praia Grande
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-4">
          {[
            {
              icon: Search,
              title: 'Busca unificada',
              text: 'Filtre imóveis de múltiplas imobiliárias e construtoras por cidade, bairro, dormitórios, tipo e faixa de valor.',
            },
            {
              icon: Lock,
              title: 'Privacidade garantida',
              text: 'Endereço exato, nome e contato do proprietário permanecem protegidos e visíveis apenas para quem cadastrou.',
            },
            {
              icon: FileText,
              title: 'Tabelas em PDF e planilhas',
              text: 'Corretores e imobiliárias cadastram links externos de tabelas PDF e exportam carteiras completas em Excel com fotos.',
            },
            {
              icon: CheckCircle2,
              title: 'Parcerias verificadas',
              text: 'Conecte-se diretamente com o anunciante responsável para fechar negócios e parcerias com agilidade.',
            },
          ].map((item) => (
            <div key={item.title} className="card p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
                <item.icon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-base font-bold text-navy-900">{item.title}</h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.text}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-navy-900 px-6 py-8 text-white shadow-pop sm:flex-row sm:items-center sm:px-10">
          <div className="max-w-xl">
            <p className="text-xs font-bold tracking-[0.14em] text-accent-400 uppercase">Painel de Gestão</p>
            <h2 className="mt-1.5 font-display text-2xl font-extrabold">
              Você é corretor, imobiliária ou construtora do litoral?
            </h2>
            <p className="mt-1.5 text-sm text-navy-100/80">
              Acesse o painel completo para cadastrar seus imóveis em qualquer cidade litorânea, gerenciar links de tabelas em PDF, acompanhar equipe e contratar planos pelo Mercado Pago.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/contato"
              className="inline-flex h-12 shrink-0 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-bold text-white transition hover:bg-white/20"
            >
              Entrar em contato
            </Link>
            <Link
              to={adminHref}
              className="inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-accent-500 px-6 text-sm font-bold text-white shadow-lg shadow-accent-500/25 transition hover:bg-accent-600"
            >
              <ShieldCheck className="h-4.5 w-4.5" />
              {session ? 'Ir para o Painel Admin' : 'Acesso Admin'}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
