import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  ImagePlus,
  Megaphone,
  MessageCircle,
  Paintbrush,
  Send,
  Sparkles,
} from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Spinner } from '@/components/ui/Feedback'
import { Checkbox, Input, Select, Textarea } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/Misc'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import {
  BANNER_SLOT_LABELS,
  bannerService,
  getBannerStatus,
} from '@/services/banners/bannerService'
import { propertyService } from '@/services/properties/propertyService'
import { settingsService } from '@/services/settings/settingsService'
import type { BannerPaymentStatus, BannerSlot, PromotionalBanner } from '@/types'
import { formatCurrency, formatDate } from '@/utils/format'
import { storageService } from '@/services/storage/storageService'
import { formatFileSize } from '@/utils/images'
import { openWhatsApp } from '@/utils/share'

const PAYMENT_STATUS_META: Record<BannerPaymentStatus, { label: string; tone: BadgeTone }> = {
  aguardando_pagamento: { label: 'Aguardando pagamento', tone: 'orange' },
  aguardando_confirmacao: { label: 'Pagamento informado (em análise)', tone: 'blue' },
  pago: { label: 'Pago e liberado', tone: 'green' },
}

export function ClientBannersPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [settings, setSettings] = useState(() => settingsService.get())

  useEffect(() => settingsService.subscribe(() => setSettings(settingsService.get())), [])

  const availablePackages = useMemo(() => {
    const active = settings.bannerPackages.filter((p) => p.active && p.days > 0)
    return active.length > 0 ? active : [{ id: 'pkg_30', days: 30, label: '30 dias', price: 0, active: true }]
  }, [settings.bannerPackages])

  const [slot, setSlot] = useState<BannerSlot>('hero_bottom')
  const [durationDays, setDurationDays] = useState<number>(() => availablePackages[0]?.days ?? 30)
  const [propertyId, setPropertyId] = useState('')
  const [title, setTitle] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [targetUrl, setTargetUrl] = useState('')
  const [needsDesign, setNeedsDesign] = useState(true)
  const [designNotes, setDesignNotes] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const {
    data: myRequests,
    loading,
    error,
    reload,
  } = useQuery(
    () => (session ? bannerService.listByRequester(session.userId) : Promise.resolve([])),
    [session?.userId],
  )

  const { data: myPropsResult } = useQuery(
    () =>
      session
        ? propertyService.search({ createdByUserId: session.userId, pageSize: 200, sortBy: 'createdAt', sortDir: 'desc' })
        : Promise.resolve({ data: [], total: 0, page: 1, pageSize: 200, totalPages: 1 }),
    [session?.userId],
  )

  const myProperties = useMemo(() => myPropsResult?.data ?? [], [myPropsResult?.data])
  const propertyMap = useMemo(() => new Map(myProperties.map((p) => [p.id, p])), [myProperties])
  const selectedPackage = availablePackages.find((p) => p.days === durationDays) ?? availablePackages[0]

  if (error) return <ErrorState message={error} onRetry={reload} />

  const handlePropertyPick = (nextId: string) => {
    setPropertyId(nextId)
    const prop = propertyMap.get(nextId)
    if (prop) {
      if (!title.trim()) setTitle(prop.title)
      if (!imageUrl && prop.images[0]) setImageUrl(prop.images[0])
    }
  }

  const handleUploadArt = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try {
      const res = await storageService.uploadImage(file, {
        folder: 'banners',
        maxDimension: 1280,
        maxBytes: storageService.isCloudflareEnabled() ? 300_000 : 110_000,
        ownerId: session?.userId,
      })
      setImageUrl(res.url)
      setNeedsDesign(false)
      toast.success(
        `Arte ${res.provider === 'cloudflare_r2' ? 'enviada ao Cloudflare R2' : 'carregada'} (${formatFileSize(res.compressedBytes)}).`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível carregar a imagem.')
    } finally {
      setUploading(false)
    }
  }

  const openSupportWhatsApp = (banner?: PromotionalBanner) => {
    const locationLabel = BANNER_SLOT_LABELS[banner?.slot ?? slot]
    const message = banner
      ? [
          `Olá, equipe ${settings.platformName}!`,
          `Sou ${session?.name ?? banner.clientName} e fiz uma solicitação de banner:`,
          `• Título: ${banner.title}`,
          `• Local escolhido: ${locationLabel}`,
          banner.amountPaid ? `• Valor informado: ${formatCurrency(banner.amountPaid)}` : '• Valor: a combinar com o Admin',
          banner.needsDesign ? '• Preciso que a equipe crie a arte do banner para mim.' : '• Já enviei a arte do banner.',
          'Segue o contato/comprovante para ativação no portal.',
        ].join('\n')
      : [
          `Olá, equipe ${settings.platformName}!`,
          `Sou ${session?.name ?? 'parceiro'} e gostaria de solicitar a criação de um banner patrocinado.`,
          `• Espaço de interesse: ${locationLabel}`,
          `• Período: ${selectedPackage.label}`,
          'Não sei criar a arte e gostaria de falar com vocês para produzirmos o banner.',
        ].join('\n')
    openWhatsApp(message, settings.supportPhone)
  }

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) return
    if (title.trim().length < 3) {
      toast.warning('Informe o título ou chamada principal do banner.')
      return
    }

    setSaving(true)
    try {
      await bannerService.requestFromClient(
        {
          title,
          subtitle,
          imageUrl,
          slot,
          propertyId: propertyId || null,
          targetUrl,
          durationDays: selectedPackage.days,
          needsDesign,
          designNotes,
        },
        session,
      )
      toast.success('Solicitação registrada! Faça o pagamento e clique em "Informar pagamento" para ativarmos no portal.')
      setTitle('')
      setSubtitle('')
      setTargetUrl('')
      setDesignNotes('')
      setImageUrl('')
      setPropertyId('')
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar a solicitação.')
    } finally {
      setSaving(false)
    }
  }

  const handleNotifyPayment = async (banner: PromotionalBanner) => {
    if (!session) return
    setBusyId(banner.id)
    try {
      await bannerService.confirmClientPaymentSubmitted(banner.id, session)
      toast.success('Pagamento informado! Assim que o Admin confirmar, seu banner será ativado no espaço escolhido.')
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível registrar o aviso de pagamento.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Divulgação e Patrocínio"
        title="Solicitar Banner no Portal"
        subtitle="Escolha onde seu anúncio deve aparecer nas páginas do portal, peça para nossa equipe criar a arte se precisar e libere após a confirmação do pagamento."
      />

      {/* Callout para quem não sabe criar a arte */}
      <section className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-accent-200 bg-gradient-to-r from-navy-900 to-navy-950 p-6 text-white shadow-card sm:flex-row sm:items-center">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-500 text-white shadow-sm">
            <Paintbrush className="h-6 w-6" />
          </span>
          <div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-accent-300 uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              Criação Profissional de Banner
            </span>
            <h2 className="mt-1 font-display text-lg font-extrabold sm:text-xl">
              Não sabe criar a arte do seu banner? Nós criamos para você!
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-navy-100/85 sm:text-sm">
              Basta preencher o pedido abaixo marcando a opção de criação pela equipe ou clicar ao lado para falar direto conosco e enviar suas fotos/texto.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="success" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={() => openSupportWhatsApp()}>
            Pedir banner pelo WhatsApp
          </Button>
          <Link
            to="/contato?assunto=banner"
            className="inline-flex h-10 items-center justify-center rounded-xl border border-white/25 bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20"
          >
            Formulário de contato
          </Link>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Formulário de pedido */}
        <form onSubmit={handleSubmitRequest} className="card space-y-4 p-6 xl:col-span-7">
          <div>
            <h2 className="section-title">1. Monte sua solicitação de banner</h2>
            <p className="text-xs text-slate-500">
              Escolha o espaço nas páginas do site, o período de exibição e se deseja que nossa equipe produza a arte.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Onde o banner vai aparecer *"
              value={slot}
              onChange={(e) => setSlot(e.target.value as BannerSlot)}
              options={Object.entries(BANNER_SLOT_LABELS).map(([value, label]) => ({ value, label }))}
            />
            <Select
              label="Período contratado *"
              value={String(selectedPackage.days)}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              options={availablePackages.map((p) => ({
                value: String(p.days),
                label: p.price > 0 ? `${p.label} — ${formatCurrency(p.price)}` : `${p.label} — Valor definido pelo Admin`,
              }))}
            />
          </div>

          <Select
            label="Vincular a um dos seus imóveis (opcional)"
            value={propertyId}
            onChange={(e) => handlePropertyPick(e.target.value)}
            placeholder="Nenhum imóvel vinculado (opcional)"
            options={myProperties.map((p) => ({
              value: p.id,
              label: `${p.code} — ${p.title} (${p.city})`,
            }))}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Título do anúncio *"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Cobertura Frente Mar em Santos"
            />
            <Input
              label="Subtítulo / Chamada (opcional)"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ex.: Condição especial de lançamento"
            />
          </div>

          {!propertyId && (
            <Input
              label="Link ao clicar no banner (opcional)"
              type="url"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://seu-site-ou-whatsapp..."
            />
          )}

          <div className="rounded-2xl border border-line bg-surface/65 p-4 space-y-3">
            <Checkbox
              id="needsDesign"
              label="Não tenho a arte pronta — quero que a equipe crie o banner para mim"
              description="Se você já tiver uma arte horizontal pronta, pode enviar abaixo; caso contrário, nós criamos após seu pedido."
              checked={needsDesign}
              onChange={(e) => setNeedsDesign(e.target.checked)}
            />

            {needsDesign ? (
              <Textarea
                label="Instruções para criarmos sua arte (cores, telefone, texto)"
                rows={3}
                value={designNotes}
                onChange={(e) => setDesignNotes(e.target.value)}
                placeholder="Ex.: Usar a foto do apartamento, colocar logo da imobiliária e chamada 'Parcelamento direto'..."
              />
            ) : (
              <div className="rounded-xl border border-dashed border-navy-200 bg-white p-4 text-center">
                {imageUrl ? (
                  <div className="space-y-3">
                    <img src={imageUrl} alt="Prévia da arte enviada" className="mx-auto max-h-36 w-full rounded-lg object-cover" />
                    <div className="flex justify-center gap-2">
                      <Button type="button" variant="outline" size="sm" loading={uploading} onClick={() => fileInputRef.current?.click()}>
                        Trocar imagem
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setImageUrl('')}>
                        Remover
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="py-2">
                    <span className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-accent-600">
                      {uploading ? <Spinner /> : <ImagePlus className="h-5 w-5" />}
                    </span>
                    <p className="text-xs font-semibold text-navy-900">Envie sua arte horizontal (opcional)</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Selecionar imagem
                    </Button>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadArt(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-navy-50/70 px-4 py-3">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase">Valor do espaço selecionado</p>
              <p className="font-display text-xl font-extrabold text-navy-900">
                {selectedPackage.price > 0 ? (
                  <>
                    {formatCurrency(selectedPackage.price)} <span className="text-xs font-semibold text-slate-500">/ {selectedPackage.days} dias</span>
                  </>
                ) : (
                  <span className="text-base">Definido pelo administrador ({selectedPackage.days} dias)</span>
                )}
              </p>
            </div>
            <Button type="submit" variant="accent" size="lg" loading={saving} leftIcon={<Send className="h-4 w-4" />}>
              Solicitar banner
            </Button>
          </div>
        </form>

        {/* Meus pedidos e pagamento */}
        <div className="space-y-4 xl:col-span-5">
          <div className="card p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <CreditCard className="h-4.5 w-4.5" />
              </span>
              <div>
                <h2 className="section-title">2. Como funciona o pagamento e ativação</h2>
                <p className="text-xs text-slate-500">Ativação imediata após confirmação no Admin</p>
              </div>
            </div>
            <ol className="space-y-2 text-xs leading-relaxed text-slate-600">
              <li>
                <strong>1. Faça o pedido</strong> escolhendo o espaço nas páginas e se precisa de criação de arte.
              </li>
              <li>
                <strong>2. Realize o Pix</strong> para a chave <strong className="text-navy-900">{settings.supportEmail}</strong> (ou solicite o link de pagamento pelo WhatsApp) e clique em <strong>Informar pagamento</strong>.
              </li>
              <li>
                <strong>3. Ativação pelo Admin:</strong> assim que confirmarmos o pagamento no painel master, ativamos seu banner exatamente no local selecionado!
              </li>
            </ol>
          </div>

          <div className="card p-5">
            <h2 className="section-title mb-3">Meus pedidos de banner ({myRequests?.length ?? 0})</h2>
            {loading && !myRequests ? (
              <div className="py-8 text-center">
                <Spinner />
              </div>
            ) : !myRequests || myRequests.length === 0 ? (
              <EmptyState
                icon={<Megaphone className="h-6 w-6" />}
                title="Nenhuma solicitação enviada"
                description="Use o formulário ao lado para pedir seu primeiro banner patrocinado."
              />
            ) : (
              <div className="space-y-3">
                {myRequests.map((banner) => {
                  const payStatus: BannerPaymentStatus = banner.paymentStatus ?? (banner.active ? 'pago' : 'aguardando_pagamento')
                  const payMeta = PAYMENT_STATUS_META[payStatus]
                  const runtime = getBannerStatus(banner)
                  return (
                    <div key={banner.id} className="rounded-2xl border border-line bg-surface/60 p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-display text-sm font-extrabold text-navy-900">{banner.title}</p>
                          <p className="text-[11px] text-slate-500">{BANNER_SLOT_LABELS[banner.slot]}</p>
                        </div>
                        <Badge tone={payMeta.tone} dot>
                          {payMeta.label}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-accent-500" />
                          {formatDate(banner.startsAt)} até {formatDate(banner.endsAt)}
                        </span>
                        {banner.amountPaid && <strong className="text-navy-900">{formatCurrency(banner.amountPaid)}</strong>}
                        {banner.needsDesign && <Badge tone="purple">Criação pela equipe</Badge>}
                        {runtime === 'no_ar' && (
                          <Badge tone="green">
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            No ar agora
                          </Badge>
                        )}
                      </div>

                      {payStatus === 'aguardando_pagamento' && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button
                            size="sm"
                            variant="accent"
                            loading={busyId === banner.id}
                            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            onClick={() => void handleNotifyPayment(banner)}
                          >
                            Já paguei — avisar Admin
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            leftIcon={<MessageCircle className="h-3.5 w-3.5" />}
                            onClick={() => openSupportWhatsApp(banner)}
                          >
                            Enviar comprovante / arte
                          </Button>
                        </div>
                      )}

                      {payStatus === 'aguardando_confirmacao' && (
                        <p className="flex items-center gap-1.5 text-[11px] font-medium text-blue-700">
                          <Clock className="h-3.5 w-3.5" />
                          Aguardando o administrador confirmar o pagamento e ativar o banner.
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
