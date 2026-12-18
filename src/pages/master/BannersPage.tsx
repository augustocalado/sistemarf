import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, CheckCircle2, Clock, ExternalLink, House, ImagePlus, Megaphone, Pencil, Plus, Search, Trash, Wallet } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button, buttonStyles } from '@/components/ui/Button'
import { EmptyState, ErrorState, Spinner } from '@/components/ui/Feedback'
import { Checkbox, Input, Select } from '@/components/ui/Field'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { PageHeader, StatCard, Switch } from '@/components/ui/Misc'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { auditService } from '@/services/audit/auditService'
import { propertyService } from '@/services/properties/propertyService'
import {
  BANNER_SLOT_LABELS,
  bannerService,
  getBannerStatus,
  getLocalDateString,
  type BannerRuntimeStatus,
} from '@/services/banners/bannerService'
import { settingsService, type BannerPackageSetting } from '@/services/settings/settingsService'
import type { BannerSlot, PromotionalBanner } from '@/types'
import { formatCurrency, formatDate, parseNumberInput } from '@/utils/format'
import { storageService } from '@/services/storage/storageService'
import { formatFileSize } from '@/utils/images'

const STATUS_BADGE: Record<BannerRuntimeStatus, { label: string; tone: BadgeTone }> = {
  no_ar: { label: 'No ar', tone: 'green' },
  agendado: { label: 'Agendado', tone: 'blue' },
  expirado: { label: 'Expirado', tone: 'red' },
  pausado: { label: 'Pausado', tone: 'slate' },
}

interface BannerFormState {
  title: string
  subtitle: string
  imageUrl: string
  slot: BannerSlot
  propertyId: string
  targetUrl: string
  clientName: string
  selectedPackageId: string
  amountPaid: string
  startsAt: string
  endsAt: string
  active: boolean
  order: string
}

function addDaysToDateInput(baseDate: string, days: number): string {
  const match = baseDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date()
  d.setDate(d.getDate() + Math.max(1, days))
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function emptyBannerForm(): BannerFormState {
  const packages = settingsService.get().bannerPackages.filter((p) => p.active && p.days > 0)
  const firstPkg = packages[0]
  const startsAt = getLocalDateString(0)
  return {
    title: '',
    subtitle: '',
    imageUrl: '',
    slot: 'hero_bottom',
    propertyId: '',
    targetUrl: '',
    clientName: '',
    selectedPackageId: firstPkg?.id ?? 'custom',
    amountPaid: firstPkg && firstPkg.price > 0 ? String(firstPkg.price) : '',
    startsAt,
    endsAt: addDaysToDateInput(startsAt, firstPkg?.days ?? 30),
    active: true,
    order: '1',
  }
}

function toBannerForm(banner: PromotionalBanner): BannerFormState {
  return {
    title: banner.title,
    subtitle: banner.subtitle ?? '',
    imageUrl: banner.imageUrl,
    slot: banner.slot,
    propertyId: banner.propertyId ?? '',
    targetUrl: banner.targetUrl ?? '',
    clientName: banner.clientName,
    selectedPackageId: 'custom',
    amountPaid: banner.amountPaid !== undefined ? String(banner.amountPaid) : '',
    startsAt: banner.startsAt.slice(0, 10),
    endsAt: banner.endsAt.slice(0, 10),
    active: banner.active,
    order: String(banner.order),
  }
}

export function BannersPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const [siteSettings, setSiteSettings] = useState(() => settingsService.get())
  useEffect(() => settingsService.subscribe(() => setSiteSettings(settingsService.get())), [])
  const bannerPackages = siteSettings.bannerPackages

  const [search, setSearch] = useState('')
  const [slotFilter, setSlotFilter] = useState<BannerSlot | ''>('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<PromotionalBanner | null>(null)
  const [form, setForm] = useState<BannerFormState>(emptyBannerForm)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<PromotionalBanner | null>(null)
  const [busy, setBusy] = useState(false)
  const [pricingModalOpen, setPricingModalOpen] = useState(false)
  const [pricingDraft, setPricingDraft] = useState<BannerPackageSetting[]>(() => settingsService.get().bannerPackages)

  const { data: banners, loading, error, reload } = useQuery(() => bannerService.listAll(), [])
  const { data: propertiesResult } = useQuery(() => propertyService.search({ pageSize: 300, sortBy: 'createdAt', sortDir: 'desc' }), [])

  const propertyMap = useMemo(
    () => new Map((propertiesResult?.data ?? []).map((p) => [p.id, p])),
    [propertiesResult],
  )

  const filteredBanners = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (banners ?? []).filter((b) => {
      if (slotFilter && b.slot !== slotFilter) return false
      if (!q) return true
      return `${b.title} ${b.subtitle ?? ''} ${b.clientName}`.toLowerCase().includes(q)
    })
  }, [banners, search, slotFilter])

  const stats = useMemo(() => {
    const list = banners ?? []
    const noAr = list.filter((b) => getBannerStatus(b) === 'no_ar').length
    const expirados = list.filter((b) => getBannerStatus(b) === 'expirado').length
    const totalRevenue = list.reduce((sum, b) => sum + (b.amountPaid ?? 0), 0)
    return { total: list.length, noAr, expirados, totalRevenue }
  }, [banners])

  if (error) return <ErrorState message={error} onRetry={reload} />

  const openCreate = () => {
    setEditing(null)
    setForm(emptyBannerForm())
    setModalOpen(true)
  }

  const openEdit = (banner: PromotionalBanner) => {
    setEditing(banner)
    setForm(toBannerForm(banner))
    setModalOpen(true)
  }

  const handlePropertyChange = (propertyId: string) => {
    const prop = propertyMap.get(propertyId)
    setForm((prev) => ({
      ...prev,
      propertyId,
      title: prev.title || (prop ? prop.title : ''),
      clientName: prev.clientName || (prop ? prop.contactName : ''),
      imageUrl: prev.imageUrl || (prop?.images[0] ?? ''),
    }))
  }

  const handleImageFile = async (file: File | undefined) => {
    if (!file) return
    setUploadingImage(true)
    try {
      const res = await storageService.uploadImage(file, {
        folder: 'banners',
        maxDimension: 1280,
        maxBytes: storageService.isCloudflareEnabled() ? 300_000 : 110_000,
        ownerId: session?.userId,
      })
      setForm((prev) => ({ ...prev, imageUrl: res.url }))
      toast.success(
        `Banner ${res.provider === 'cloudflare_r2' ? 'enviado ao Cloudflare R2' : 'carregado e comprimido'} (${formatFileSize(res.compressedBytes)}).`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível processar a imagem do banner.')
    } finally {
      setUploadingImage(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) return
    if (form.title.trim().length < 3) {
      toast.warning('Informe o título do banner.')
      return
    }
    if (form.clientName.trim().length < 2) {
      toast.warning('Informe o nome do cliente anunciante.')
      return
    }
    if (!form.imageUrl) {
      toast.warning('Envie a imagem do banner antes de salvar.')
      return
    }

    setSaving(true)
    try {
      const saved = await bannerService.save(
        {
          title: form.title,
          subtitle: form.subtitle,
          imageUrl: form.imageUrl,
          slot: form.slot,
          propertyId: form.propertyId || null,
          targetUrl: form.targetUrl,
          clientName: form.clientName,
          amountPaid: form.amountPaid ? parseNumberInput(form.amountPaid) : undefined,
          startsAt: form.startsAt,
          endsAt: form.endsAt,
          active: form.active,
          order: parseNumberInput(form.order) ?? 1,
          requestedByUserId: editing?.requestedByUserId,
          needsDesign: editing?.needsDesign,
          designNotes: editing?.designNotes,
          paymentStatus: form.active ? 'pago' : editing?.paymentStatus,
        },
        session,
        editing?.id,
      )
      const status = getBannerStatus(saved)
      if (status === 'no_ar') {
        toast.success(editing ? 'Banner atualizado e ativo na Home.' : 'Banner publicado e já no ar na Home!')
      } else {
        toast.warning(
          editing
            ? 'Banner atualizado, porém não está em exibição agora (verifique datas/ativo).'
            : 'Banner salvo como agendado/pausado — ajuste as datas ou ative para exibir na Home.',
        )
      }
      setModalOpen(false)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar o banner.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (banner: PromotionalBanner) => {
    if (!session) return
    try {
      await bannerService.toggleActive(banner.id, !banner.active, session)
      toast.success(banner.active ? 'Banner pausado.' : 'Banner ativado para exibição.')
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível alterar o status do banner.')
    }
  }

  const handleApproveAndActivate = async (banner: PromotionalBanner) => {
    if (!session) return
    setBusy(true)
    try {
      await bannerService.approveAndActivate(banner.id, session)
      toast.success(`Pagamento confirmado! O banner "${banner.title}" já está ativo no espaço selecionado.`)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível confirmar e ativar o banner.')
    } finally {
      setBusy(false)
    }
  }

  const openPricingModal = () => {
    setPricingDraft(structuredClone(settingsService.get().bannerPackages))
    setPricingModalOpen(true)
  }

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = pricingDraft
      .filter((item) => Number.isFinite(item.days) && item.days > 0)
      .map((item) => ({
        id: item.id,
        days: Math.round(item.days),
        label: item.label.trim() || `${Math.round(item.days)} dias`,
        price: Math.max(0, Number(item.price) || 0),
        active: item.active,
      }))
    if (clean.length === 0) {
      toast.warning('Mantenha pelo menos uma opção de período para os banners.')
      return
    }
    try {
      const current = settingsService.get()
      await settingsService.save({ ...current, bannerPackages: clean })
      if (session) {
        await auditService.log(session, 'settings.banner_pricing', 'banners', 'Atualizou a tabela de valores dos banners').catch(() => undefined)
      }
      toast.success('Valores dos banners atualizados! Corretores e imobiliárias já veem os novos preços.')
      setPricingModalOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar os valores dos banners.')
    }
  }

  const confirmDelete = async () => {
    if (!session || !deleting) return
    setBusy(true)
    try {
      await bannerService.remove(deleting.id, session)
      toast.success(`Banner "${deleting.title}" excluído.`)
      setDeleting(null)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível excluir o banner.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Monetização e Vitrine"
        title="Banners na Home"
        subtitle="Cadastre banners pagos pelos clientes com período de veiculação programado e escolha os espaços estratégicos da página inicial."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" leftIcon={<Wallet className="h-4 w-4" />} onClick={openPricingModal}>
              Definir valores dos banners
            </Button>
            <Link to="/" className={buttonStyles({ variant: 'outline' })}>
              <ExternalLink className="h-4 w-4" />
              Ver na Home
            </Link>
            <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Novo banner
            </Button>
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Banners cadastrados" value={stats.total} icon={<Megaphone className="h-5 w-5" />} tone="navy" loading={loading && !banners} />
        <StatCard label="No ar agora" value={stats.noAr} icon={<House className="h-5 w-5" />} hint="Dentro do prazo e ativos" tone="green" loading={loading && !banners} />
        <StatCard label="Expirados" value={stats.expirados} icon={<Clock className="h-5 w-5" />} hint="Prazo encerrado" tone="orange" loading={loading && !banners} />
        <StatCard label="Receita de banners" value={formatCurrency(stats.totalRevenue)} icon={<Wallet className="h-5 w-5" />} hint="Soma informada nos anúncios" tone="blue" loading={loading && !banners} />
      </div>

      {/* Faixa visível de valores configuráveis para clientes */}
      <div className="card mb-4 flex flex-col justify-between gap-3 border-navy-200 bg-navy-50/40 p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-navy-900 uppercase">
            <Wallet className="h-4 w-4 text-accent-500" />
            Valores exibidos para corretores e imobiliárias:
          </span>
          {bannerPackages
            .filter((p) => p.active)
            .map((pkg) => (
              <span key={pkg.id} className="rounded-full border border-line bg-white px-2.5 py-1 font-semibold text-navy-800">
                {pkg.label}: {pkg.price > 0 ? formatCurrency(pkg.price) : 'Sob consulta'}
              </span>
            ))}
        </div>
        <Button variant="outline" size="sm" leftIcon={<Pencil className="h-3.5 w-3.5" />} onClick={openPricingModal}>
          Alterar valores
        </Button>
      </div>

      <div className="card mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título ou cliente anunciante..."
            className="field-input pl-10"
            aria-label="Buscar banners"
          />
        </div>
        <select
          value={slotFilter}
          onChange={(e) => setSlotFilter(e.target.value as BannerSlot | '')}
          className="field-input sm:w-72"
          aria-label="Filtrar por espaço na Home"
        >
          <option value="">Todos os espaços da Home</option>
          {Object.entries(BANNER_SLOT_LABELS).map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {filteredBanners.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Megaphone className="h-7 w-7" />}
            title="Nenhum banner cadastrado"
            description="Crie banners para clientes que contrataram espaço publicitário por tempo determinado na página inicial."
            action={
              <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                Cadastrar primeiro banner
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredBanners.map((banner) => {
            const statusKey = getBannerStatus(banner)
            const statusMeta = STATUS_BADGE[statusKey]
            const linkedProp = banner.propertyId ? propertyMap.get(banner.propertyId) : undefined
            return (
              <article key={banner.id} className="card overflow-hidden">
                <div className="relative aspect-[16/6] overflow-hidden bg-navy-900">
                  <img src={banner.imageUrl} alt={banner.title} className="h-full w-full object-cover" />
                  <div className="absolute inset-x-0 top-0 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-navy-950/75 to-transparent p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={statusMeta.tone} dot className="bg-white/95 shadow-sm ring-0">
                        {statusMeta.label}
                      </Badge>
                      {banner.paymentStatus && banner.paymentStatus !== 'pago' && (
                        <Badge tone={banner.paymentStatus === 'aguardando_confirmacao' ? 'blue' : 'orange'} className="bg-white/95 shadow-sm ring-0">
                          {banner.paymentStatus === 'aguardando_confirmacao' ? 'Pagamento informado' : 'Aguardando pagamento'}
                        </Badge>
                      )}
                      {banner.needsDesign && (
                        <Badge tone="purple" className="bg-white/95 shadow-sm ring-0">
                          Criar arte p/ cliente
                        </Badge>
                      )}
                    </div>
                    <Badge tone="navy" className="bg-navy-950/80 text-white ring-1 ring-white/20">
                      {BANNER_SLOT_LABELS[banner.slot]}
                    </Badge>
                  </div>
                </div>

                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-display text-base font-extrabold text-navy-900">{banner.title}</h3>
                      {banner.subtitle && <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{banner.subtitle}</p>}
                    </div>
                    <Switch
                      checked={banner.active}
                      onChange={() => void handleToggleActive(banner)}
                      label={`Ativar ou pausar banner ${banner.title}`}
                    />
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-surface/80 p-3 text-xs">
                    <div>
                      <dt className="text-slate-400">Cliente anunciante</dt>
                      <dd className="mt-0.5 font-semibold text-navy-900">{banner.clientName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Valor pago</dt>
                      <dd className="mt-0.5 font-bold text-emerald-700">
                        {banner.amountPaid ? formatCurrency(banner.amountPaid) : 'Não informado'}
                      </dd>
                    </div>
                    <div className="col-span-2 flex flex-wrap items-center gap-3 border-t border-line pt-2 text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-accent-500" />
                        Veiculação: <strong>{formatDate(banner.startsAt)}</strong> até <strong>{formatDate(banner.endsAt)}</strong>
                      </span>
                    </div>
                    {linkedProp && (
                      <div className="col-span-2 text-navy-700">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <House className="h-3.5 w-3.5 text-accent-500" />
                          Imóvel: {linkedProp.code} — {linkedProp.title}
                        </span>
                      </div>
                    )}
                    {!linkedProp && banner.targetUrl && (
                      <div className="col-span-2 truncate text-accent-600">
                        <span className="inline-flex items-center gap-1">
                          <ExternalLink className="h-3.5 w-3.5" />
                          {banner.targetUrl}
                        </span>
                      </div>
                    )}
                  </dl>

                  {banner.designNotes && (
                    <p className="mt-2 rounded-xl border border-purple-200 bg-purple-50/70 px-3 py-2 text-xs text-purple-900">
                      <strong>Observações do cliente para a arte:</strong> {banner.designNotes}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                    {(!banner.active || (banner.paymentStatus && banner.paymentStatus !== 'pago')) && (
                      <Button
                        variant="success"
                        size="sm"
                        disabled={busy}
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        onClick={() => void handleApproveAndActivate(banner)}
                      >
                        Confirmar pagamento e ativar
                      </Button>
                    )}
                    <Button variant="outline" size="sm" leftIcon={<Pencil className="h-3.5 w-3.5" />} onClick={() => openEdit(banner)}>
                      Editar
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      leftIcon={<Trash className="h-3.5 w-3.5" />}
                      onClick={() => setDeleting(banner)}
                    >
                      Excluir
                    </Button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        size="lg"
        title={editing ? `Editar banner — ${editing.title}` : 'Cadastrar banner pago na Home'}
        description="Escolha o espaço na página inicial, envie a arte comprimida, vincule ao imóvel do cliente e defina o período contratado."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="banner-form" variant="accent" loading={saving}>
              {editing ? 'Salvar alterações' : 'Publicar banner'}
            </Button>
          </>
        }
      >
        <form id="banner-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Espaço na Home"
              required
              value={form.slot}
              onChange={(e) => setForm((prev) => ({ ...prev, slot: e.target.value as BannerSlot }))}
              options={Object.entries(BANNER_SLOT_LABELS).map(([value, label]) => ({ value, label }))}
            />
            <Select
              label="Imóvel do cliente (opcional)"
              value={form.propertyId}
              onChange={(e) => handlePropertyChange(e.target.value)}
              placeholder="Vincular a um imóvel cadastrado..."
              options={(propertiesResult?.data ?? []).map((p) => ({
                value: p.id,
                label: `${p.code} — ${p.title} (${p.city})`,
              }))}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Título do banner"
              required
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Ex.: Cobertura Frente Mar em Balneário Camboriú"
            />
            <Input
              label="Subtítulo / Chamada (opcional)"
              value={form.subtitle}
              onChange={(e) => setForm((prev) => ({ ...prev, subtitle: e.target.value }))}
              placeholder="Ex.: Condição especial direto com a construtora"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Cliente / Anunciante"
              required
              value={form.clientName}
              onChange={(e) => setForm((prev) => ({ ...prev, clientName: e.target.value }))}
              placeholder="Nome do cliente ou imobiliária"
            />
            <Select
              label="Quantos dias contratados"
              value={form.selectedPackageId}
              onChange={(e) => {
                const pkgId = e.target.value
                const pkg = bannerPackages.find((p) => p.id === pkgId)
                if (pkg) {
                  setForm((prev) => ({
                    ...prev,
                    selectedPackageId: pkg.id,
                    endsAt: addDaysToDateInput(prev.startsAt, pkg.days),
                    amountPaid: pkg.price > 0 ? String(pkg.price) : prev.amountPaid,
                  }))
                } else {
                  setForm((prev) => ({ ...prev, selectedPackageId: 'custom' }))
                }
              }}
              options={[
                ...bannerPackages.map((pkg) => ({
                  value: pkg.id,
                  label: pkg.price > 0 ? `${pkg.label} — ${formatCurrency(pkg.price)}` : `${pkg.label} — Sob consulta`,
                })),
                { value: 'custom', label: 'Personalizado (informar datas/valor)' },
              ]}
            />
            <Input
              label="Ordem de exibição"
              type="number"
              min={1}
              step={1}
              value={form.order}
              onChange={(e) => setForm((prev) => ({ ...prev, order: e.target.value }))}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Data de início"
              type="date"
              required
              value={form.startsAt}
              onChange={(e) => {
                const nextStart = e.target.value
                const pkg = bannerPackages.find((p) => p.id === form.selectedPackageId)
                setForm((prev) => ({
                  ...prev,
                  startsAt: nextStart,
                  endsAt: pkg ? addDaysToDateInput(nextStart, pkg.days) : prev.endsAt,
                }))
              }}
            />
            <Input
              label="Data de término"
              type="date"
              required
              value={form.endsAt}
              onChange={(e) => setForm((prev) => ({ ...prev, endsAt: e.target.value, selectedPackageId: 'custom' }))}
            />
            <Input
              label="Valor (R$ automático)"
              type="number"
              min={0}
              step="0.01"
              value={form.amountPaid}
              onChange={(e) => setForm((prev) => ({ ...prev, amountPaid: e.target.value }))}
              placeholder="Automático pelo período"
            />
          </div>

          {!form.propertyId && (
            <Input
              label="Link de destino ao clicar (opcional)"
              type="url"
              value={form.targetUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, targetUrl: e.target.value }))}
              placeholder="https://..."
              hint="Se vincular um imóvel acima, o clique abre o próprio imóvel na Home."
            />
          )}

          <div>
            <label className="field-label">Imagem / Arte do banner *</label>
            <div className="rounded-2xl border-2 border-dashed border-navy-200 bg-surface/60 p-4 text-center">
              {form.imageUrl ? (
                <div className="space-y-3">
                  <img src={form.imageUrl} alt="Prévia do banner" className="mx-auto max-h-44 w-full rounded-xl object-cover" />
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button type="button" variant="outline" size="sm" loading={uploadingImage} onClick={() => imageInputRef.current?.click()}>
                      Trocar imagem
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setForm((prev) => ({ ...prev, imageUrl: '' }))}>
                      Remover
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="py-3">
                  <span className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-accent-500 shadow-card">
                    {uploadingImage ? <Spinner /> : <ImagePlus className="h-5 w-5" />}
                  </span>
                  <p className="text-sm font-semibold text-navy-900">Envie a arte do banner horizontal</p>
                  <p className="mt-1 text-xs text-slate-500">A imagem é comprimida automaticamente antes de salvar.</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    disabled={uploadingImage}
                    onClick={() => imageInputRef.current?.click()}
                  >
                    Selecionar imagem
                  </Button>
                </div>
              )}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleImageFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Excluir banner"
        message={`Tem certeza que deseja excluir o banner "${deleting?.title ?? ''}"? Ele sairá imediatamente da página inicial.`}
        confirmLabel="Excluir banner"
      />

      <Modal
        open={pricingModalOpen}
        onClose={() => setPricingModalOpen(false)}
        size="lg"
        title="Definir valores dos banners"
        description="Configure os valores por período exibidos na área de corretores e imobiliárias. Deixe R$ 0 para exibir como 'Sob consulta com o Admin'."
        footer={
          <>
            <Button variant="outline" onClick={() => setPricingModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="banner-pricing-form" variant="accent">
              Salvar tabela de valores
            </Button>
          </>
        }
      >
        <form id="banner-pricing-form" onSubmit={handleSavePricing} className="space-y-3">
          {pricingDraft.map((item, idx) => (
            <div key={item.id} className="rounded-2xl border border-line bg-surface/65 p-3.5 space-y-3">
              <div className="grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <Input
                    label="Duração (dias)"
                    type="number"
                    min={1}
                    required
                    value={String(item.days)}
                    onChange={(e) => {
                      const days = Number(e.target.value) || 0
                      setPricingDraft((prev) => prev.map((p, i) => (i === idx ? { ...p, days } : p)))
                    }}
                  />
                </div>
                <div className="sm:col-span-5">
                  <Input
                    label="Título do pacote"
                    required
                    value={item.label}
                    onChange={(e) => setPricingDraft((prev) => prev.map((p, i) => (i === idx ? { ...p, label: e.target.value } : p)))}
                    placeholder="Ex.: 30 dias"
                  />
                </div>
                <div className="sm:col-span-4">
                  <Input
                    label="Valor (R$) — 0 = sob consulta"
                    type="number"
                    min={0}
                    step="0.01"
                    value={String(item.price)}
                    onChange={(e) => {
                      const price = Number(e.target.value) || 0
                      setPricingDraft((prev) => prev.map((p, i) => (i === idx ? { ...p, price } : p)))
                    }}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Checkbox
                  id={`pkg-active-${item.id}`}
                  label="Exibir este período para corretores e imobiliárias"
                  checked={item.active}
                  onChange={(e) => setPricingDraft((prev) => prev.map((p, i) => (i === idx ? { ...p, active: e.target.checked } : p)))}
                />
                {pricingDraft.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => setPricingDraft((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    Remover
                  </Button>
                )}
              </div>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() =>
              setPricingDraft((prev) => [
                ...prev,
                { id: `pkg_${Date.now()}`, days: 30, label: 'Novo período', price: 0, active: true },
              ])
            }
          >
            Adicionar outro período
          </Button>
        </form>
      </Modal>
    </div>
  )
}
