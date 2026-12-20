import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { FileUp, ImagePlus, Link2, Lock as LockIcon, MessageCircle, Save, Star, Trash2 } from 'lucide-react'
import { PropertyFeaturesSelector } from '@/components/property/PropertyFeaturesSelector'
import { Button } from '@/components/ui/Button'
import { Checkbox, Input, Select, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Feedback'
import { BRAZILIAN_STATES, PROPERTY_PURPOSE_LABELS, PROPERTY_STATUS_LABELS, PROPERTY_TYPE_LABELS } from '@/config/app'
import { canManageProperty } from '@/config/permissions'
import { splitPropertyFeatures } from '@/config/propertyFeatures'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { isValidHttpUrl, normalizeExternalUrl } from '@/services/imports/pdfTableService'
import { propertyService } from '@/services/properties/propertyService'
import { subscriptionService } from '@/services/subscriptions/subscriptionService'
import type { Property, PropertyPurpose, PropertyStatus, PropertyType } from '@/types'
import { maskPhone, parseNumberInput } from '@/utils/format'
import { uid } from '@/utils/id'
import { storageService } from '@/services/storage/storageService'
import { formatFileSize } from '@/utils/images'

const FALLBACK_MAX_PHOTOS = 3

interface PhotoItem {
  id: string
  url: string
  compressedBytes?: number
}

const optionalNumber = z.string().refine((v) => v.trim() === '' || (parseNumberInput(v) !== undefined && (parseNumberInput(v) ?? -1) >= 0), 'Número inválido')

const schema = z.object({
  code: z.string().trim().min(3, 'Informe o código (mín. 3 caracteres)'),
  title: z.string().trim().min(5, 'O título deve ter pelo menos 5 caracteres'),
  companyId: z.string(),
  builderId: z.string(),
  developerId: z.string(),
  developmentId: z.string(),
  type: z.string().min(1, 'Selecione o tipo'),
  purpose: z.string().min(1, 'Selecione a finalidade'),
  status: z.string().min(1, 'Selecione a disponibilidade'),
  price: z
    .string()
    .refine((v) => {
      const n = parseNumberInput(v)
      return n !== undefined && n > 0
    }, 'Informe um valor maior que zero'),
  condoFee: optionalNumber,
  area: z
    .string()
    .refine((v) => {
      const n = parseNumberInput(v)
      return n !== undefined && n > 0
    }, 'Informe a metragem'),
  bedrooms: optionalNumber,
  suites: optionalNumber,
  bathrooms: optionalNumber,
  parking: optionalNumber,
  state: z.string().length(2, 'Selecione o estado'),
  city: z.string().trim().min(2, 'Informe a cidade'),
  neighborhood: z.string().trim().min(2, 'Informe o bairro'),
  address: z.string(),
  ownerName: z.string(),
  ownerContact: z.string(),
  advertiserWhatsapp: z.string().trim(),
  instagramUrl: z.string().trim().max(300, 'Link muito longo'),
  facebookUrl: z.string().trim().max(300, 'Link muito longo'),
  tiktokUrl: z.string().trim().max(300, 'Link muito longo'),
  salesCommission: z.string().trim(),
  paymentDirectFinancing: z.boolean(),
  paymentBankFinancing: z.boolean(),
  paymentMcmv: z.boolean(),
  directFinancingDownPayment: optionalNumber,
  isMultipropriedade: z.boolean(),
  belowAppraisal: z.boolean(),
  acceptsExchange: z.boolean(),
  description: z.string().trim().min(20, 'Descreva o imóvel com pelo menos 20 caracteres'),
  pdfUrl: z
    .string()
    .refine((v) => v.trim() === '' || isValidHttpUrl(v), 'Informe um link válido (ex.: https://...)'),
  features: z.string(),
})

type FormValues = z.infer<typeof schema>

function emptyValues(
  companyId: string,
  defaults?: { whatsapp?: string; instagramUrl?: string; facebookUrl?: string; tiktokUrl?: string },
): FormValues {
  return {
    code: '',
    title: '',
    companyId,
    builderId: '',
    developerId: '',
    developmentId: '',
    type: 'apartamento',
    purpose: 'venda',
    status: 'disponivel',
    price: '',
    condoFee: '',
    area: '',
    bedrooms: '2',
    suites: '1',
    bathrooms: '2',
    parking: '1',
    state: 'SC',
    city: '',
    neighborhood: '',
    address: '',
    ownerName: '',
    ownerContact: '',
    advertiserWhatsapp: defaults?.whatsapp ?? '',
    instagramUrl: defaults?.instagramUrl ?? '',
    facebookUrl: defaults?.facebookUrl ?? '',
    tiktokUrl: defaults?.tiktokUrl ?? '',
    salesCommission: '',
    paymentDirectFinancing: false,
    paymentBankFinancing: false,
    paymentMcmv: false,
    directFinancingDownPayment: '',
    isMultipropriedade: false,
    belowAppraisal: false,
    acceptsExchange: false,
    description: '',
    pdfUrl: '',
    features: '',
  }
}

function toFormValues(p: Property): FormValues {
  const { custom } = splitPropertyFeatures(p.features)
  return {
    code: p.code,
    title: p.title,
    companyId: p.companyId ?? '',
    builderId: p.builderId,
    developerId: p.developerId ?? '',
    developmentId: p.developmentId ?? '',
    type: p.type,
    purpose: p.purpose,
    status: p.status,
    price: String(p.price),
    condoFee: p.condoFee !== undefined ? String(p.condoFee) : '',
    area: String(p.area),
    bedrooms: String(p.bedrooms),
    suites: String(p.suites),
    bathrooms: String(p.bathrooms),
    parking: String(p.parking),
    state: p.state,
    city: p.city,
    neighborhood: p.neighborhood,
    address: p.address,
    ownerName: p.ownerName,
    ownerContact: p.ownerContact ?? '',
    advertiserWhatsapp: p.advertiserWhatsapp ?? '',
    instagramUrl: p.instagramUrl ?? '',
    facebookUrl: p.facebookUrl ?? '',
    tiktokUrl: p.tiktokUrl ?? '',
    salesCommission: p.salesCommission ?? '',
    paymentDirectFinancing: Boolean(p.paymentDirectFinancing),
    paymentBankFinancing: Boolean(p.paymentBankFinancing),
    paymentMcmv: Boolean(p.paymentMcmv),
    directFinancingDownPayment: p.directFinancingDownPayment !== undefined ? String(p.directFinancingDownPayment) : '',
    isMultipropriedade: Boolean(p.isMultipropriedade),
    belowAppraisal: Boolean(p.belowAppraisal),
    acceptsExchange: Boolean(p.acceptsExchange),
    description: p.description,
    pdfUrl: p.pdfUrl ?? '',
    features: custom.join(', '),
  }
}

interface PropertyFormModalProps {
  open: boolean
  onClose: () => void
  property?: Property | null
  defaultCompanyId?: string
  onSaved?: (property: Property) => void
}

export function PropertyFormModal({ open, onClose, property, defaultCompanyId, onSaved }: PropertyFormModalProps) {
  const { session, user } = useAuth()
  const { toast } = useToast()
  const isEdit = Boolean(property)
  const isMaster = session?.role === 'master' || session?.role === 'admin'
  // Endereço e proprietário são editáveis por quem cadastrou o imóvel e pelo Administrador Master.
  const canEditPrivate = !property || session?.role === 'master' || property.createdByUserId === session?.userId
  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const pdfInputRef = useRef<HTMLInputElement | null>(null)
  const [photos, setPhotos] = useState<PhotoItem[]>([])
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([])
  const [compressingPhotos, setCompressingPhotos] = useState(false)
  const [uploadingPdf, setUploadingPdf] = useState(false)
  const r2Enabled = storageService.isCloudflareEnabled()

  const { data: options, loading: loadingOptions } = useQuery(
    () =>
      open
        ? Promise.all([
            repositories.builders.listAll(),
            repositories.developers.listAll(),
            repositories.developments.listAll(),
            repositories.companies.listAll(),
            session ? subscriptionService.getPhotoLimitForSession(session) : Promise.resolve({ photoLimit: FALLBACK_MAX_PHOTOS, planName: 'Gratuito' }),
          ]).then(([builders, developers, developments, companies, photoQuota]) => ({
            builders,
            developers,
            developments,
            companies,
            photoQuota,
          }))
        : Promise.resolve(null),
    [open, session],
  )

  const maxPhotos = options?.photoQuota.photoLimit ?? FALLBACK_MAX_PHOTOS
  const activePlanName = options?.photoQuota.planName ?? 'Gratuito'

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues(defaultCompanyId ?? ''),
  })

  const selectedDevelopment = watch('developmentId')
  const selectedBuilder = watch('builderId')

  useEffect(() => {
    if (!open) return
    if (property) {
      reset(toFormValues(property))
      setSelectedFeatures(splitPropertyFeatures(property.features).selected)
      setPhotos(property.images.map((url) => ({ id: uid('img'), url })))
    } else {
      reset(
        emptyValues(defaultCompanyId ?? (isMaster ? '' : (session?.companyId ?? '')), {
          whatsapp: user?.phone ? maskPhone(user.phone) : '',
          instagramUrl: user?.instagramUrl ?? '',
          facebookUrl: user?.facebookUrl ?? '',
          tiktokUrl: user?.tiktokUrl ?? '',
        }),
      )
      setSelectedFeatures([])
      setPhotos([])
    }
    setCompressingPhotos(false)
  }, [open, property, defaultCompanyId, isMaster, session?.companyId, user?.phone, user?.instagramUrl, user?.facebookUrl, user?.tiktokUrl, reset])

  const handlePhotoFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const remaining = maxPhotos - photos.length
    if (remaining <= 0) {
      toast.warning(`Seu plano (${activePlanName}) permite até ${maxPhotos} foto(s) por imóvel.`)
      return
    }
    const candidates = Array.from(fileList).slice(0, remaining)
    if (fileList.length > remaining) {
      toast.warning(`Apenas as primeiras ${remaining} foto(s) foram adicionadas (limite do plano ${activePlanName}: ${maxPhotos}).`)
    }

    setCompressingPhotos(true)
    try {
      const added: PhotoItem[] = []
      let totalOriginal = 0
      let totalCompressed = 0
      for (const file of candidates) {
        try {
          const res = await storageService.uploadImage(file, {
            folder: 'properties',
            ownerId: session?.userId,
          })
          totalOriginal += res.originalBytes
          totalCompressed += res.compressedBytes
          added.push({ id: uid('img'), url: res.url, compressedBytes: res.compressedBytes })
        } catch (err) {
          toast.error(err instanceof Error ? err.message : `Não foi possível processar "${file.name}".`)
        }
      }
      if (added.length > 0) {
        setPhotos((prev) => [...prev, ...added])
        toast.success(
          `${added.length} foto(s) ${r2Enabled ? 'enviada(s) ao Cloudflare R2' : 'comprimida(s)'}: ${formatFileSize(totalOriginal)} → ${formatFileSize(totalCompressed)}.`,
          'Upload otimizado',
        )
      }
    } finally {
      setCompressingPhotos(false)
    }
  }

  const makePrimaryPhoto = (id: string) => {
    setPhotos((prev) => {
      const idx = prev.findIndex((p) => p.id === id)
      if (idx <= 0) return prev
      const target = prev[idx]
      return [target, ...prev.slice(0, idx), ...prev.slice(idx + 1)]
    })
  }

  const handlePdfUpload = async (file: File | undefined) => {
    if (!file) return
    setUploadingPdf(true)
    try {
      const uploaded = await storageService.uploadPdf(file, { ownerId: session?.userId })
      setValue('pdfUrl', uploaded.url, { shouldDirty: true, shouldValidate: true })
      toast.success(`PDF enviado ao Cloudflare R2 (${formatFileSize(uploaded.bytes)}).`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar o PDF.')
    } finally {
      setUploadingPdf(false)
    }
  }

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id)
      if (target) void storageService.deleteFile(target.url)
      return prev.filter((p) => p.id !== id)
    })
  }

  const companyOptions = useMemo(() => (options?.companies ?? []).map((c) => ({ value: c.id, label: c.name })), [options])
  const builderOptions = useMemo(() => (options?.builders ?? []).map((b) => ({ value: b.id, label: b.name })), [options])
  const developerOptions = useMemo(() => (options?.developers ?? []).map((d) => ({ value: d.id, label: d.name })), [options])
  const developmentOptions = useMemo(
    () =>
      (options?.developments ?? [])
        .filter((d) => !selectedBuilder || d.builderId === selectedBuilder || d.id === selectedDevelopment)
        .map((d) => ({ value: d.id, label: `${d.name} — ${d.city}/${d.state}` })),
    [options, selectedBuilder, selectedDevelopment],
  )

  const onSubmit = handleSubmit(async (values) => {
    if (!session) return
    if (property && !canManageProperty(session, property)) {
      toast.error('Somente quem cadastrou este imóvel ou o Administrador Master pode alterá-lo.')
      return
    }
    if (canEditPrivate && values.address.trim().length < 3) {
      toast.error('Informe o endereço do imóvel.')
      return
    }
    try {
      const num = (v: string) => parseNumberInput(v) ?? 0
      const saved = await propertyService.save(
        {
          code: values.code.trim().toUpperCase(),
          title: values.title.trim(),
          description: values.description.trim(),
          developmentId: values.developmentId || null,
          builderId: values.builderId,
          developerId: values.developerId || null,
          companyId: values.companyId || null,
          ownerName: values.ownerName.trim(),
          ownerContact: values.ownerContact.trim(),
          advertiserWhatsapp: values.advertiserWhatsapp.trim(),
          instagramUrl: values.instagramUrl.trim(),
          facebookUrl: values.facebookUrl.trim(),
          tiktokUrl: values.tiktokUrl.trim(),
          salesCommission: values.salesCommission.trim(),
          paymentDirectFinancing: values.paymentDirectFinancing,
          paymentBankFinancing: values.paymentBankFinancing,
          paymentMcmv: values.paymentMcmv,
          directFinancingDownPayment:
            values.paymentDirectFinancing && values.directFinancingDownPayment.trim()
              ? num(values.directFinancingDownPayment)
              : undefined,
          isMultipropriedade: values.isMultipropriedade,
          belowAppraisal: values.belowAppraisal,
          acceptsExchange: values.acceptsExchange,
          state: values.state,
          city: values.city.trim(),
          neighborhood: values.neighborhood.trim(),
          address: values.address.trim(),
          type: values.type as PropertyType,
          purpose: values.purpose as PropertyPurpose,
          price: num(values.price),
          condoFee: values.condoFee.trim() ? num(values.condoFee) : undefined,
          area: num(values.area),
          bedrooms: num(values.bedrooms),
          suites: num(values.suites),
          bathrooms: num(values.bathrooms),
          parking: num(values.parking),
          status: values.status as PropertyStatus,
          pdfUrl: values.pdfUrl.trim() ? normalizeExternalUrl(values.pdfUrl) : undefined,
          images: photos.map((p) => p.url),
          features: Array.from(
            new Set([
              ...selectedFeatures,
              ...values.features
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            ]),
          ),
        },
        session,
        property?.id,
      )
      toast.success(isEdit ? `Imóvel ${saved.code} atualizado com sucesso.` : `Imóvel ${saved.code} cadastrado com sucesso.`)
      onSaved?.(saved)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar o imóvel.')
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={isEdit ? `Editar imóvel ${property?.code}` : 'Cadastrar novo imóvel'}
      description="Preencha os dados abaixo. Campos com * são obrigatórios."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="property-form" variant="accent" loading={isSubmitting} disabled={compressingPhotos} leftIcon={<Save className="h-4 w-4" />}>
            {isEdit ? 'Salvar alterações' : 'Cadastrar imóvel'}
          </Button>
        </>
      }
    >
      {loadingOptions && !options ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : (
        <form id="property-form" onSubmit={onSubmit} className="space-y-6" noValidate>
          <section>
            <h4 className="section-title mb-3">Identificação</h4>
            <div className="grid gap-4 sm:grid-cols-6">
              <Input label="Código do imóvel" required className="uppercase" placeholder="Ex.: BC-1010" error={errors.code?.message} {...register('code')} />
              <Input label="Título" required className="sm:col-span-5" placeholder="Ex.: Apartamento 3 dormitórios na Barra Sul" error={errors.title?.message} {...register('title')} />
              <Select label="Tipo de imóvel" required className="sm:col-span-2" options={Object.entries(PROPERTY_TYPE_LABELS).map(([value, label]) => ({ value, label }))} error={errors.type?.message} {...register('type')} />
              <Select label="Finalidade" required className="sm:col-span-2" options={Object.entries(PROPERTY_PURPOSE_LABELS).map(([value, label]) => ({ value, label }))} error={errors.purpose?.message} {...register('purpose')} />
              <Select label="Disponibilidade" required className="sm:col-span-2" options={Object.entries(PROPERTY_STATUS_LABELS).map(([value, label]) => ({ value, label }))} error={errors.status?.message} {...register('status')} />
            </div>
          </section>

          <section>
            <h4 className="section-title mb-3">Localização</h4>
            <div className="grid gap-4 sm:grid-cols-6">
              <Select label="Estado" required className="sm:col-span-1" options={BRAZILIAN_STATES.map((uf) => ({ value: uf, label: uf }))} error={errors.state?.message} {...register('state')} />
              <Input label="Cidade" required className="sm:col-span-2" placeholder="Ex.: Balneário Camboriú" error={errors.city?.message} {...register('city')} />
              <Input label="Bairro" required className="sm:col-span-1" placeholder="Ex.: Barra Sul" error={errors.neighborhood?.message} {...register('neighborhood')} />
              {canEditPrivate ? (
                <>
                  <Input label="Endereço" required className="sm:col-span-2" placeholder="Rua, número e complemento" hint="Privado: visível apenas para quem cadastrou o imóvel." error={errors.address?.message} {...register('address')} />
                  <Input label="Nome do proprietário" className="sm:col-span-3" placeholder="Ex.: Maria Silva" hint="Privado: visível apenas para quem cadastrou o imóvel." error={errors.ownerName?.message} {...register('ownerName')} />
                  <Input label="Contato do proprietário" className="sm:col-span-3" placeholder="Ex.: (47) 99999-0000 ou e-mail" hint="Privado: visível apenas para quem cadastrou o imóvel." error={errors.ownerContact?.message} {...register('ownerContact')} />
                </>
              ) : (
                <p className="sm:col-span-6 flex items-start gap-2 rounded-xl bg-navy-50/70 px-3.5 py-3 text-xs leading-relaxed text-navy-800">
                  <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent-500" />
                  O endereço completo, o nome e o contato do proprietário deste imóvel são privados e visíveis apenas para quem o cadastrou. Eles serão preservados ao salvar suas alterações.
                </p>
              )}
            </div>
          </section>

          <section>
            <h4 className="section-title mb-3">Valores e características</h4>
            <div className="grid gap-4 sm:grid-cols-4">
              <Input label={watch('purpose') === 'locacao' ? 'Valor do aluguel (R$)' : 'Valor de venda (R$)'} required type="number" min={0} step="any" placeholder="1450000" error={errors.price?.message} {...register('price')} />
              <Input label="Condomínio (R$/mês)" type="number" min={0} step="any" placeholder="Opcional" error={errors.condoFee?.message} {...register('condoFee')} />
              <Input label="Área privativa (m²)" required type="number" min={0} step="any" placeholder="92" error={errors.area?.message} {...register('area')} />
              <Input label="Vagas de garagem" type="number" min={0} error={errors.parking?.message} {...register('parking')} />
              <Input label="Dormitórios" type="number" min={0} error={errors.bedrooms?.message} {...register('bedrooms')} />
              <Input label="Suítes" type="number" min={0} error={errors.suites?.message} {...register('suites')} />
              <Input label="Banheiros" type="number" min={0} error={errors.bathrooms?.message} {...register('bathrooms')} />
              {isMaster ? (
                <Select label="Imobiliária responsável" options={companyOptions} placeholder="Nenhuma (opcional)" error={errors.companyId?.message} {...register('companyId')} />
              ) : (
                <Input
                  label="Imobiliária"
                  value={
                    companyOptions.find((c) => c.value === watch('companyId'))?.label ??
                    (session?.role === 'broker' ? 'Corretor autônomo' : 'Sua imobiliária')
                  }
                  disabled
                  readOnly
                />
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-amber-200/90 bg-amber-50/50 p-4">
            <h4 className="section-title mb-1.5 flex items-center gap-2 text-amber-950">
              <LockIcon className="h-4 w-4 text-amber-600" />
              Comissão da venda (restrito a corretores e imobiliárias)
            </h4>
            <p className="mb-3 text-xs text-amber-900/80">
              Esta informação fica visível apenas para corretores e imobiliárias logados no painel e nunca aparece no site público.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Comissão da venda"
                placeholder="Ex.: 5% (ou 6% — parceria 50/50)"
                error={errors.salesCommission?.message}
                {...register('salesCommission')}
              />
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-slate-50/70 p-4">
            <h4 className="section-title mb-3">Condições de Pagamento</h4>
            <div className="grid gap-3 sm:grid-cols-3">
              <Checkbox
                id="prop-direct-financing"
                label="Financiamento Direto"
                checked={watch('paymentDirectFinancing')}
                onChange={(e) => setValue('paymentDirectFinancing', e.target.checked, { shouldDirty: true })}
              />
              <Checkbox
                id="prop-bank-financing"
                label="Financiamento Bancário"
                checked={watch('paymentBankFinancing')}
                onChange={(e) => setValue('paymentBankFinancing', e.target.checked, { shouldDirty: true })}
              />
              <Checkbox
                id="prop-mcmv"
                label="Minha Casa Minha Vida"
                checked={watch('paymentMcmv')}
                onChange={(e) => setValue('paymentMcmv', e.target.checked, { shouldDirty: true })}
              />
              <Checkbox
                id="prop-below-appraisal"
                label="Preço abaixo do laudo"
                checked={watch('belowAppraisal')}
                onChange={(e) => setValue('belowAppraisal', e.target.checked, { shouldDirty: true })}
              />
              <Checkbox
                id="prop-accepts-exchange"
                label="Aceita Permuta"
                checked={watch('acceptsExchange')}
                onChange={(e) => setValue('acceptsExchange', e.target.checked, { shouldDirty: true })}
              />
              <Checkbox
                id="prop-multipropriedade"
                label="Imóvel de Multipropriedade"
                description="Marque se este imóvel for cota/multipropriedade."
                checked={watch('isMultipropriedade')}
                onChange={(e) => setValue('isMultipropriedade', e.target.checked, { shouldDirty: true })}
              />
            </div>
            {watch('paymentDirectFinancing') && (
              <div className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                <Input
                  label="Valor de Entrada — Financiamento Direto (R$)"
                  type="number"
                  min={0}
                  step="any"
                  placeholder="Ex.: 80000"
                  hint="Usado no filtro 'Valor Máx. de Entrada' para financiamento direto."
                  error={errors.directFinancingDownPayment?.message}
                  {...register('directFinancingDownPayment')}
                />
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-emerald-200/80 bg-emerald-50/45 p-4">
            <h4 className="section-title mb-2 flex items-center gap-2 text-emerald-950">
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              WhatsApp e Redes Sociais de atendimento
            </h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="WhatsApp com DDD"
                type="tel"
                placeholder="Ex.: (13) 99999-0000"
                hint="Público: ao clicar no botão do WhatsApp no site, o cliente será direcionado diretamente para este número."
                error={errors.advertiserWhatsapp?.message}
                value={watch('advertiserWhatsapp')}
                onChange={(e) => setValue('advertiserWhatsapp', maskPhone(e.target.value), { shouldDirty: true })}
              />
              <Input
                label="Instagram (opcional)"
                placeholder="@seuinstagram ou https://instagram.com/..."
                hint="Aparece como ícone ao lado do WhatsApp."
                error={errors.instagramUrl?.message}
                {...register('instagramUrl')}
              />
              <Input
                label="Facebook (opcional)"
                placeholder="facebook.com/suapagina"
                error={errors.facebookUrl?.message}
                {...register('facebookUrl')}
              />
              <Input
                label="TikTok (opcional)"
                placeholder="@seutiktok ou https://tiktok.com/@..."
                error={errors.tiktokUrl?.message}
                {...register('tiktokUrl')}
              />
            </div>
          </section>

          <section>
            <h4 className="section-title mb-3">Construtora, incorporadora e empreendimento</h4>
            <div className="grid gap-4 sm:grid-cols-3">
              <Select label="Construtora" options={builderOptions} placeholder="Nenhuma (opcional)" error={errors.builderId?.message} {...register('builderId')} />
              <Select label="Incorporadora" options={developerOptions} placeholder="Nenhuma" error={errors.developerId?.message} {...register('developerId')} />
              <Select label="Empreendimento" options={developmentOptions} placeholder="Sem empreendimento vinculado" error={errors.developmentId?.message} {...register('developmentId')} />
            </div>
          </section>

          <section>
            <h4 className="section-title mb-3">Descrição e mídia</h4>
            <div className="grid gap-4">
              <Textarea label="Descrição do imóvel" required placeholder="Destaque os principais diferenciais do imóvel, localização e condições." error={errors.description?.message} {...register('description')} />
              <div>
                <Input
                  label="Link do PDF / Tabela (URL)"
                  type="url"
                  leftIcon={<Link2 className="h-4 w-4" />}
                  placeholder="https://drive.google.com/... ou https://construtora.com.br/tabela.pdf"
                  hint={
                    r2Enabled
                      ? 'Informe um link externo ou envie o PDF diretamente para o Cloudflare R2 abaixo.'
                      : 'Opcional: cadastre o link externo do PDF (ou ative o Cloudflare R2 para enviar arquivos).'
                  }
                  error={errors.pdfUrl?.message}
                  {...register('pdfUrl')}
                />
                {r2Enabled && (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      ref={pdfInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={(e) => {
                        void handlePdfUpload(e.target.files?.[0])
                        e.target.value = ''
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={uploadingPdf}
                      leftIcon={<FileUp className="h-4 w-4" />}
                      onClick={() => pdfInputRef.current?.click()}
                    >
                      Enviar PDF para Cloudflare R2
                    </Button>
                  </div>
                )}
              </div>
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="field-label mb-0">
                    Fotos do imóvel ({photos.length}/{maxPhotos})
                  </label>
                  <span className="rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-semibold text-navy-700">
                    Plano {activePlanName}: até {maxPhotos} foto(s) por imóvel
                  </span>
                </div>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    void handlePhotoFiles(e.dataTransfer.files)
                  }}
                  className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-navy-200 bg-navy-50/35 px-4 py-6 text-center transition hover:border-accent-400 hover:bg-accent-50/25"
                >
                  <span className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-accent-500 shadow-card">
                    {compressingPhotos ? <Spinner /> : <ImagePlus className="h-5 w-5" />}
                  </span>
                  <p className="text-sm font-semibold text-navy-900">
                    {compressingPhotos ? 'Comprimindo fotos para economizar espaço...' : 'Arraste as fotos aqui ou envie do seu dispositivo'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    As imagens são redimensionadas e comprimidas automaticamente (WebP/JPEG leve) antes de salvar.
                  </p>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handlePhotoFiles(e.target.files)
                      e.target.value = ''
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    disabled={compressingPhotos || photos.length >= maxPhotos}
                    leftIcon={<ImagePlus className="h-4 w-4" />}
                    onClick={() => photoInputRef.current?.click()}
                  >
                    Selecionar fotos
                  </Button>
                </div>

                {photos.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {photos.map((photo, index) => (
                      <div key={photo.id} className="group relative overflow-hidden rounded-xl border border-line bg-slate-100">
                        <img src={photo.url} alt={`Foto ${index + 1}`} className="aspect-[4/3] w-full object-cover" />
                        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-1 bg-gradient-to-b from-navy-950/70 to-transparent p-1.5">
                          {index === 0 ? (
                            <span className="rounded-md bg-accent-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              Principal
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => makePrimaryPhoto(photo.id)}
                              title="Definir como foto principal"
                              aria-label="Definir como foto principal"
                              className="inline-flex h-6 items-center gap-1 rounded-md bg-white/90 px-1.5 text-[10px] font-semibold text-navy-900 transition hover:bg-white"
                            >
                              <Star className="h-3 w-3 text-accent-500" />
                              Principal
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removePhoto(photo.id)}
                            title="Remover foto"
                            aria-label="Remover foto"
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white/90 text-red-600 transition hover:bg-red-600 hover:text-white"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {photo.compressedBytes !== undefined && (
                          <span className="absolute right-1.5 bottom-1.5 rounded bg-navy-950/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            {formatFileSize(photo.compressedBytes)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <PropertyFeaturesSelector selected={selectedFeatures} onChange={setSelectedFeatures} />
              <Input
                label="Outros diferenciais (opcional)"
                placeholder="Ex.: Vista panorâmica 360°, Pé-direito duplo"
                hint="Caso queira acrescentar algum diferencial que não esteja nos checkboxes acima, separe por vírgula."
                error={errors.features?.message}
                {...register('features')}
              />
            </div>
          </section>
        </form>
      )}
    </Modal>
  )
}
