import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, FileText, Lock, Search, ShieldCheck } from 'lucide-react'
import { APP_NAME, APP_SLOGAN, ROLE_HOME } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { applySeoMeta } from '@/utils/seo'

export function PublicAboutPage() {
  const { session } = useAuth()
  const adminHref = session ? ROLE_HOME[session.role] : '/admin'

  useEffect(() => {
    return applySeoMeta({
      title: `Sobre | ${APP_NAME}`,
      description: `${APP_NAME} — ${APP_SLOGAN} Conheça os diferenciais da plataforma imobiliária para corretores, imobiliárias e construtoras.`,
    })
  }, [])

  return (
    <div>
      <section className="border-b border-line bg-navy-950 py-12 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-[11px] font-bold tracking-[0.14em] text-accent-400 uppercase">Sobre a plataforma</p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold sm:text-4xl">
            {APP_NAME} — {APP_SLOGAN}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-navy-100/80 sm:text-base">
            Conectamos imobiliárias, corretores autônomos e construtoras em um ambiente seguro para divulgação de carteiras, lançamentos e tabelas comerciais com privacidade garantida.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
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

        <div className="mt-12 flex flex-col items-start justify-between gap-6 rounded-3xl bg-navy-900 px-6 py-8 text-white shadow-pop sm:flex-row sm:items-center sm:px-10">
          <div className="max-w-xl">
            <p className="text-xs font-bold tracking-[0.14em] text-accent-400 uppercase">Painel de Gestão</p>
            <h2 className="mt-1.5 font-display text-2xl font-extrabold">
              Você é corretor, imobiliária ou administrador?
            </h2>
            <p className="mt-1.5 text-sm text-navy-100/80">
              Acesse o painel completo para cadastrar seus imóveis, gerenciar links de tabelas em PDF, acompanhar equipe e contratar planos pelo Mercado Pago.
            </p>
          </div>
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
  )
}
