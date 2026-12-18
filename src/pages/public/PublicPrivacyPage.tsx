import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Cookie, Database, Lock, Mail, MapPin, ShieldCheck, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { getLgpdConsent, reopenLgpdBanner } from '@/components/legal/LgpdBanner'
import { APP_NAME } from '@/config/app'
import { settingsService } from '@/services/settings/settingsService'
import { applySeoMeta } from '@/utils/seo'

export function PublicPrivacyPage() {
  const [siteSettings, setSiteSettings] = useState(() => settingsService.get())
  const consent = getLgpdConsent()

  useEffect(() => settingsService.subscribe(() => setSiteSettings(settingsService.get())), [])

  useEffect(() => {
    return applySeoMeta({
      title: `Política de Privacidade e Proteção de Dados (LGPD) | ${APP_NAME}`,
      description: `Saiba como o ${APP_NAME} coleta, protege e trata dados pessoais em conformidade com a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018).`,
      canonicalPath: '/privacidade',
    })
  }, [])

  return (
    <div>
      <section className="border-b border-line bg-navy-950 py-12 text-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold tracking-wider text-accent-300 uppercase">
            <ShieldCheck className="h-3.5 w-3.5" />
            LGPD · Lei nº 13.709/2018
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">
            Política de Privacidade e Proteção de Dados
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-navy-100/85">
            O {siteSettings.platformName || APP_NAME} respeita a privacidade de visitantes, compradores, proprietários,
            corretores e imobiliárias parceiras. Esta política explica de forma clara como tratamos dados pessoais.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <section className="card space-y-3 p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900">
            <Database className="h-5 w-5 text-accent-500" />
            1. Quais dados coletamos e para quê
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-600">
            <li>
              <strong>Visitantes da vitrine pública:</strong> podemos utilizar geolocalização aproximada por cidade (via
              rede/IP ou GPS quando autorizado por você) para exibir primeiro os imóveis disponíveis na sua cidade,
              além de cookies essenciais para funcionamento da navegação e do aplicativo.
            </li>
            <li>
              <strong>Formulários de contato:</strong> nome, e-mail, telefone e mensagem informados voluntariamente para
              retorno sobre imóveis, parcerias ou anúncios.
            </li>
            <li>
              <strong>Corretores e imobiliárias parceiras:</strong> dados cadastrais (nome, e-mail, telefone/WhatsApp,
              CRECI/CNPJ, cidade) necessários para autenticação, gestão de carteira de imóveis e assinaturas.
            </li>
          </ul>
        </section>

        <section className="card space-y-3 p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900">
            <Lock className="h-5 w-5 text-accent-500" />
            2. Proteção estrita dos dados privados dos proprietários
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Informações sensíveis do imóvel — como <strong>endereço exato, nome e telefone do proprietário</strong> —
            são armazenadas em tabela isolada no banco de dados com segurança em nível de linha (Row Level Security),
            sendo acessíveis <strong>exclusivamente pelo corretor ou imobiliária que cadastrou o imóvel</strong>. Esses
            dados nunca são expostos na vitrine pública, em buscas nem para terceiros.
          </p>
        </section>

        <section className="card space-y-3 p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900">
            <MapPin className="h-5 w-5 text-accent-500" />
            3. Uso da geolocalização
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            A detecção de cidade serve apenas para filtrar automaticamente os imóveis próximos a você (por exemplo, exibir
            imóveis de Praia Grande quando você está em Praia Grande). Você pode alternar para <strong>Todas as cidades</strong> a
            qualquer momento com um clique, e suas coordenadas de GPS nunca são gravadas no nosso banco de dados.
          </p>
        </section>

        <section className="card space-y-3 p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900">
            <Trash2 className="h-5 w-5 text-accent-500" />
            4. Direitos do titular e exclusão definitiva de dados
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Nos termos do art. 18 da LGPD, você tem direito a confirmar a existência de tratamento, acessar, corrigir ou
            solicitar a exclusão dos seus dados pessoais. Quando uma conta é excluída no sistema, o acesso é revogado
            imediatamente e <strong>todos os dados, imóveis, mídias e registros vinculados</strong> passam por exclusão
            definitiva automatizada em até <strong>5 dias</strong>.
          </p>
        </section>

        <section className="card space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900">
            <Cookie className="h-5 w-5 text-accent-500" />
            5. Preferências de cookies e canal do Encarregado (DPO)
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Preferência atual neste navegador:{' '}
            <strong className="text-navy-900">
              {consent?.choice === 'all'
                ? 'Todos os cookies aceitos'
                : consent?.choice === 'essential'
                  ? 'Apenas cookies essenciais'
                  : 'Ainda não definida'}
            </strong>
            .
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" size="sm" onClick={reopenLgpdBanner}>
              Alterar preferências de cookies
            </Button>
            <Link
              to="/contato"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-600 hover:underline"
            >
              <Mail className="h-3.5 w-3.5" />
              Falar com o Encarregado de Dados ({siteSettings.supportEmail})
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
