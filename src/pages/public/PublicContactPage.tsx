import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Compass, Mail, MapPin, Megaphone, MessageCircle, Phone, Send } from 'lucide-react'
import { PublicBannerSlot } from '@/components/public/PublicBannerSlot'
import { TurnstileWidget } from '@/components/security/TurnstileWidget'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { APP_NAME, APP_SLOGAN } from '@/config/app'
import { env, isSupabaseActive, isTurnstileEnabled } from '@/config/env'
import { tryGetSupabaseClient } from '@/lib/supabase'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { bannerService } from '@/services/banners/bannerService'
import { settingsService } from '@/services/settings/settingsService'
import { applySeoMeta } from '@/utils/seo'
import { openWhatsApp } from '@/utils/share'

const CONTACTS_STORAGE_KEY = 'portallitoraneo:contacts:v1'

const SUBJECT_OPTIONS = [
  { value: 'imovel', label: 'Quero comprar ou alugar um imóvel' },
  { value: 'parceria', label: 'Sou corretor ou imobiliária parceira' },
  { value: 'banner', label: 'Quero anunciar banner patrocinado nas páginas' },
  { value: 'suporte', label: 'Dúvidas ou suporte técnico' },
  { value: 'outro', label: 'Outro assunto' },
]

interface SubmittedContact {
  protocol: string
  name: string
  email: string
  phone: string
  cityState: string
  subject: string
  message: string
  createdAt: string
}

export function PublicContactPage() {
  const [searchParams] = useSearchParams()
  const { toast } = useToast()
  const [siteSettings, setSiteSettings] = useState(() => settingsService.get())
  useEffect(() => settingsService.subscribe(() => setSiteSettings(settingsService.get())), [])

  const initialSubjectParam = searchParams.get('assunto')
  const defaultSubject = SUBJECT_OPTIONS.some((o) => o.value === initialSubjectParam) ? initialSubjectParam! : 'imovel'

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [cityState, setCityState] = useState('')
  const [subjectOverride, setSubjectOverride] = useState<string | null>(null)
  const subject = subjectOverride ?? defaultSubject
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState<SubmittedContact | null>(null)
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaReset, setCaptchaReset] = useState(0)
  const turnstileOn = isTurnstileEnabled()

  const { data: activeBanners } = useQuery(() => bannerService.listActiveForHome(), [])

  useEffect(() => {
    return applySeoMeta({
      title: `Contato | ${APP_NAME}`,
      description: `Fale com a equipe do ${APP_NAME} para atendimento imobiliário, parcerias ou contratação de banners publicitários em todo o litoral brasileiro.`,
    })
  }, [])

  const subjectLabel = SUBJECT_OPTIONS.find((o) => o.value === subject)?.label ?? subject

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      toast.warning('Informe seu nome completo.')
      return
    }
    if (!email.includes('@') || email.trim().length < 5) {
      toast.warning('Informe um e-mail válido.')
      return
    }
    if (phone.trim().length < 8) {
      toast.warning('Informe um telefone ou WhatsApp para retorno.')
      return
    }
    if (message.trim().length < 10) {
      toast.warning('Escreva uma mensagem com pelo menos 10 caracteres.')
      return
    }
    if (turnstileOn && !captchaToken) {
      toast.warning('Complete a verificação de segurança antes de enviar a mensagem.')
      return
    }

    setSubmitting(true)
    try {
      const entry: SubmittedContact = {
        protocol: `PL-${Date.now().toString().slice(-6)}`,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        cityState: cityState.trim() || 'Não informada',
        subject: subjectLabel,
        message: message.trim(),
        createdAt: new Date().toISOString(),
      }
      if (isSupabaseActive()) {
        const sb = tryGetSupabaseClient()
        if (sb) {
          const { error } = await sb.from('contact_messages').insert({
            protocol: entry.protocol,
            name: entry.name,
            email: entry.email,
            phone: entry.phone,
            city_state: entry.cityState,
            subject: entry.subject,
            message: entry.message,
          })
          if (error) {
            throw new Error(error.message || 'Não foi possível enviar a mensagem.')
          }
        }
      } else {
        try {
          const raw = window.localStorage.getItem(CONTACTS_STORAGE_KEY)
          const existing = raw ? (JSON.parse(raw) as SubmittedContact[]) : []
          window.localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify([entry, ...existing].slice(0, 50)))
        } catch {
          // Ignora erro de quota caso localStorage esteja indisponível
        }
      }
      setSubmitted(entry)
      toast.success('Mensagem enviada com sucesso! Nossa equipe responderá em breve.')
      setName('')
      setEmail('')
      setPhone('')
      setCityState('')
      setMessage('')
      if (turnstileOn) setCaptchaReset((n) => n + 1)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar a mensagem.')
      if (turnstileOn) setCaptchaReset((n) => n + 1)
    } finally {
      setSubmitting(false)
    }
  }

  const sendViaWhatsApp = (entry?: SubmittedContact | null) => {
    const data = entry ?? {
      name: name.trim() || 'Visitante',
      email: email.trim(),
      phone: phone.trim(),
      cityState: cityState.trim(),
      subject: subjectLabel,
      message: message.trim() || 'Olá! Gostaria de falar com a equipe do Portal Litorâneo.',
    }
    const text = [
      `Olá, equipe ${APP_NAME}!`,
      `Assunto: ${data.subject}`,
      `Nome: ${data.name}`,
      data.phone ? `Telefone/WhatsApp: ${data.phone}` : '',
      data.email ? `E-mail: ${data.email}` : '',
      data.cityState ? `Cidade/UF: ${data.cityState}` : '',
      `Mensagem: ${data.message}`,
    ]
      .filter(Boolean)
      .join('\n')
    openWhatsApp(text, siteSettings.supportPhone)
  }

  return (
    <div>
      <section className="border-b border-line bg-navy-950 py-12 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-[11px] font-bold tracking-[0.14em] text-accent-400 uppercase">Atendimento & Comercial</p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold sm:text-4xl">Fale com o {APP_NAME}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-navy-100/80 sm:text-base">
            {APP_SLOGAN} Envie sua solicitação para atendimento de imóveis, credenciamento de imobiliárias e corretores ou reserva de banners patrocinados em todo o litoral brasileiro.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        <PublicBannerSlot slot="mid_showcase" banners={activeBanners ?? []} includeGlobal className="px-0 py-0" />

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="card p-6 sm:p-8">
              {submitted ? (
                <div className="space-y-4 py-4">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                    <CheckCircle2 className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-xs font-bold tracking-wider text-emerald-700 uppercase">Protocolo {submitted.protocol}</p>
                    <h2 className="mt-1 font-display text-2xl font-extrabold text-navy-900">Mensagem registrada com sucesso!</h2>
                    <p className="mt-2 text-sm text-slate-600">
                      Obrigado, <strong>{submitted.name}</strong>. Recebemos seu contato sobre <strong>{submitted.subject}</strong> e retornaremos pelo WhatsApp <strong>{submitted.phone}</strong> ou e-mail <strong>{submitted.email}</strong>.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <Button variant="success" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={() => sendViaWhatsApp(submitted)}>
                      Enviar também no WhatsApp
                    </Button>
                    <Button variant="outline" onClick={() => setSubmitted(null)}>
                      Enviar outra mensagem
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <h2 className="font-display text-xl font-extrabold text-navy-900">Formulário de contato</h2>
                    <p className="mt-1 text-xs text-slate-500">Preencha os campos abaixo e responderemos o mais rápido possível.</p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Nome completo *"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Seu nome ou da imobiliária"
                    />
                    <Input
                      label="E-mail *"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="voce@empresa.com.br"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Telefone / WhatsApp *"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="(47) 99999-0000"
                    />
                    <Input
                      label="Cidade e estado do litoral"
                      value={cityState}
                      onChange={(e) => setCityState(e.target.value)}
                      placeholder="Ex.: Itapema - SC, Guarujá - SP, Maceió - AL"
                    />
                  </div>

                  <Select
                    label="Assunto *"
                    value={subject}
                    onChange={(e) => setSubjectOverride(e.target.value)}
                    options={SUBJECT_OPTIONS}
                  />

                  <Textarea
                    label="Mensagem *"
                    required
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Conte como podemos ajudar (imóvel procurado, parceria ou interesse em banners)..."
                  />

                  {turnstileOn && (
                    <TurnstileWidget
                      siteKey={env.turnstileSiteKey}
                      action="contact"
                      resetKey={captchaReset}
                      onTokenChange={setCaptchaToken}
                    />
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button type="submit" variant="accent" size="lg" loading={submitting} leftIcon={<Send className="h-4 w-4" />}>
                      Enviar mensagem
                    </Button>
                    <Button type="button" variant="outline" size="lg" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={() => sendViaWhatsApp(null)}>
                      Chamar no WhatsApp
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>

          <aside className="space-y-5 lg:col-span-5">
            <div className="card space-y-4 p-6">
              <h2 className="font-display text-lg font-extrabold text-navy-900">Canais diretos</h2>
              <ul className="space-y-3 text-sm text-slate-600">
                <li className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
                    <Mail className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-navy-900 uppercase">E-mail comercial</p>
                    <p>{siteSettings.supportEmail}</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
                    <Phone className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-navy-900 uppercase">Telefone e WhatsApp</p>
                    <p>{siteSettings.supportPhone}</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
                    <Compass className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-navy-900 uppercase">Área de atuação</p>
                    <p>Todas as cidades do litoral brasileiro — do Sul ao Nordeste e Norte.</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
                    <MapPin className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-navy-900 uppercase">Sede operacional</p>
                    <p>{siteSettings.headquarters || 'Praia Grande · SP'}</p>
                  </div>
                </li>
              </ul>
            </div>

            <div className="rounded-3xl bg-navy-900 p-6 text-white shadow-card">
              <div className="flex items-center gap-2.5">
                <Megaphone className="h-5 w-5 text-accent-400" />
                <p className="text-xs font-bold tracking-wider text-accent-400 uppercase">Mídia e Receita</p>
              </div>
              <h3 className="mt-2 font-display text-xl font-extrabold">Anuncie seu banner nas páginas do portal</h3>
              <p className="mt-2 text-xs leading-relaxed text-navy-100/85">
                Construtoras, lançamentos e imobiliárias podem reservar espaços de banner na Home, Imóveis, Lançamentos, Parceiros e Cidades com prazo programado.
              </p>
              <Link
                to="/sobre"
                className="mt-4 inline-flex items-center text-xs font-bold text-accent-300 hover:text-accent-200 hover:underline"
              >
                Conheça nossa atuação no litoral brasileiro →
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
