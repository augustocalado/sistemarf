import { useEffect, useState } from 'react'
import {
  Check,
  CircleCheckBig,
  Clock,
  Copy,
  CreditCard,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { Spinner } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { BILLING_CYCLE_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import {
  buildMercadoPagoPixCode,
  detectCardBrand,
  generatePixQrDataUrl,
  isValidCardNumber,
  isValidDocument,
  isValidExpiry,
  maskCardNumber,
  maskDocument,
  maskExpiry,
  mercadoPagoService,
} from '@/services/payments/mercadoPagoService'
import { subscriptionService } from '@/services/subscriptions/subscriptionService'
import type { BillingCycle, Payment } from '@/types'
import { cn } from '@/utils/cn'
import { formatCurrency } from '@/utils/format'

interface MercadoPagoCheckoutModalProps {
  open: boolean
  onClose: () => void
  subscriptionId: string
  planId: string
  planName: string
  cycle: BillingCycle
  amount: number
  defaultPayerName?: string
  defaultPayerEmail?: string
  defaultPayerDocument?: string
  existingPixPayment?: Payment | null
  onPaid?: () => void
}

export function MercadoPagoCheckoutModal({
  open,
  onClose,
  subscriptionId,
  planId,
  planName,
  cycle,
  amount,
  defaultPayerName = '',
  defaultPayerEmail = '',
  defaultPayerDocument = '',
  existingPixPayment = null,
  onPaid,
}: MercadoPagoCheckoutModalProps) {
  const { session } = useAuth()
  const { toast } = useToast()

  const [method, setMethod] = useState<'pix' | 'credit_card'>('pix')
  const [payerName, setPayerName] = useState(defaultPayerName)
  const [payerEmail, setPayerEmail] = useState(defaultPayerEmail)
  const [payerDocument, setPayerDocument] = useState(defaultPayerDocument)

  // Estado PIX
  const [pixGenerating, setPixGenerating] = useState(false)
  const [pixData, setPixData] = useState<{
    paymentId: string
    invoiceNumber: string
    pixCode: string
    qrDataUrl: string
  } | null>(null)
  const [pixConfirming, setPixConfirming] = useState(false)
  const [copiedPix, setCopiedPix] = useState(false)

  // Estado Cartão à vista (1x)
  const [cardNumber, setCardNumber] = useState('')
  const [cardHolder, setCardHolder] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvv, setCardCvv] = useState('')
  const [cardPaying, setCardPaying] = useState(false)
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({})

  // Resultado aprovado
  const [approvedPayment, setApprovedPayment] = useState<Payment | null>(null)

  useEffect(() => {
    if (!open) return
    setMethod('pix')
    setPayerName(defaultPayerName)
    setPayerEmail(defaultPayerEmail)
    setPayerDocument(defaultPayerDocument ? maskDocument(defaultPayerDocument) : '')
    setPixGenerating(false)
    setPixConfirming(false)
    setCopiedPix(false)
    setCardNumber('')
    setCardHolder(defaultPayerName.toUpperCase())
    setCardExpiry('')
    setCardCvv('')
    setCardPaying(false)
    setCardErrors({})
    setApprovedPayment(null)

    if (existingPixPayment) {
      const code =
        existingPixPayment.pixCode ||
        buildMercadoPagoPixCode({ amount: existingPixPayment.amount, txId: existingPixPayment.invoiceNumber })
      void generatePixQrDataUrl(code).then((qrDataUrl) => {
        setPixData({
          paymentId: existingPixPayment.id,
          invoiceNumber: existingPixPayment.invoiceNumber,
          pixCode: code,
          qrDataUrl,
        })
      })
    } else {
      setPixData(null)
    }
  }, [open, defaultPayerName, defaultPayerEmail, defaultPayerDocument, existingPixPayment])

  const isLive = mercadoPagoService.isLiveConfigured()
  const cardBrand = detectCardBrand(cardNumber)
  const effectiveAmount = existingPixPayment ? existingPixPayment.amount : amount

  const handleGeneratePix = async () => {
    if (!session) return
    if (!payerName.trim() || !payerEmail.trim() || !isValidDocument(payerDocument)) {
      toast.warning('Preencha nome, e-mail e CPF/CNPJ válido do pagador para gerar o PIX.')
      return
    }
    if (effectiveAmount <= 0) {
      toast.warning('Planos gratuitos não exigem pagamento.')
      return
    }

    setPixGenerating(true)
    try {
      const invoiceNumber = `MP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`
      const charge = await mercadoPagoService.createPixCharge({
        amount: effectiveAmount,
        description: `Assinatura Portal Litorâneo — ${planName} (${BILLING_CYCLE_LABELS[cycle]})`,
        invoiceNumber,
        payerName: payerName.trim(),
        payerEmail: payerEmail.trim(),
        payerDocument: payerDocument.replace(/\D/g, ''),
      })

      const saved = await subscriptionService.recordMercadoPagoPayment({
        subscriptionId,
        planId,
        cycle,
        method: 'pix',
        amount: effectiveAmount,
        invoiceNumber,
        externalId: charge.externalId,
        status: 'pending',
        pixCode: charge.pixCode,
        actor: session,
      })

      setPixData({
        paymentId: saved.id,
        invoiceNumber: saved.invoiceNumber,
        pixCode: charge.pixCode,
        qrDataUrl: charge.qrDataUrl,
      })
      onPaid?.()
      toast.success('QR Code PIX gerado pelo Mercado Pago. Escaneie ou copie o código para pagar.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível gerar o PIX.')
    } finally {
      setPixGenerating(false)
    }
  }

  const handleCopyPix = async () => {
    if (!pixData) return
    try {
      await navigator.clipboard.writeText(pixData.pixCode)
      setCopiedPix(true)
      toast.success('Código PIX Copia e Cola copiado!')
      window.setTimeout(() => setCopiedPix(false), 2500)
    } catch {
      toast.error('Não foi possível copiar automaticamente. Selecione e copie o código manualmente.')
    }
  }

  const handleConfirmPix = async () => {
    if (!session || !pixData) return
    setPixConfirming(true)
    try {
      const paid = await subscriptionService.confirmMercadoPagoPix(pixData.paymentId, session)
      setApprovedPayment(paid)
      onPaid?.()
      toast.success('Pagamento PIX confirmado! Sua assinatura está ativa.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível confirmar o PIX.')
    } finally {
      setPixConfirming(false)
    }
  }

  const validateCardForm = (): boolean => {
    const next: Record<string, string> = {}
    if (!isValidCardNumber(cardNumber)) next.cardNumber = 'Número do cartão inválido'
    if (cardHolder.trim().length < 4) next.cardHolder = 'Informe o nome impresso no cartão'
    if (!isValidExpiry(cardExpiry)) next.cardExpiry = 'Validade inválida ou vencida (MM/AA)'
    if (!/^\d{3,4}$/.test(cardCvv.trim())) next.cardCvv = 'CVV deve ter 3 ou 4 dígitos'
    if (!payerEmail.trim() || !payerEmail.includes('@')) next.payerEmail = 'Informe um e-mail válido'
    if (!isValidDocument(payerDocument)) next.payerDocument = 'Informe um CPF ou CNPJ válido'
    setCardErrors(next)
    return Object.keys(next).length === 0
  }

  const handlePayCreditCard = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) return
    if (effectiveAmount <= 0) {
      toast.warning('Planos gratuitos não exigem pagamento.')
      return
    }
    if (!validateCardForm()) return

    setCardPaying(true)
    try {
      const invoiceNumber = `MP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`
      const charge = await mercadoPagoService.chargeCreditCardSight({
        amount: effectiveAmount,
        description: `Assinatura Portal Litorâneo — ${planName} (${BILLING_CYCLE_LABELS[cycle]})`,
        invoiceNumber,
        cardNumber,
        cardHolder: cardHolder.trim().toUpperCase(),
        expiry: cardExpiry,
        cvv: cardCvv,
        payerEmail: payerEmail.trim(),
        payerDocument,
      })

      const saved = await subscriptionService.recordMercadoPagoPayment({
        subscriptionId,
        planId,
        cycle,
        method: 'credit_card',
        amount: effectiveAmount,
        invoiceNumber,
        externalId: charge.externalId,
        status: 'paid',
        cardBrand: charge.brand,
        cardLast4: charge.last4,
        actor: session,
      })

      setApprovedPayment(saved)
      onPaid?.()
      toast.success('Pagamento à vista no cartão aprovado pelo Mercado Pago!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível processar o pagamento no cartão.')
    } finally {
      setCardPaying(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Checkout Mercado Pago"
      description="Pague sua assinatura com aprovação rápida via PIX ou Cartão de Crédito à vista (1x)."
      footer={
        approvedPayment ? (
          <Button variant="primary" onClick={onClose}>
            Concluir
          </Button>
        ) : (
          <Button variant="outline" onClick={onClose} disabled={pixGenerating || pixConfirming || cardPaying}>
            Fechar
          </Button>
        )
      }
    >
      {approvedPayment ? (
        <div className="space-y-5 py-2">
          <div className="flex flex-col items-center rounded-2xl bg-emerald-50 px-6 py-7 text-center">
            <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30">
              <CircleCheckBig className="h-7 w-7" />
            </span>
            <h4 className="font-display text-xl font-extrabold text-navy-900">Pagamento aprovado!</h4>
            <p className="mt-1 text-sm text-emerald-800">
              Sua assinatura do plano <strong>{planName}</strong> foi confirmada pelo Mercado Pago e já está ativa.
            </p>
          </div>
          <dl className="grid gap-3 rounded-2xl border border-line bg-white p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Fatura</dt>
              <dd className="font-mono font-bold text-navy-900">{approvedPayment.invoiceNumber}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Valor pago</dt>
              <dd className="font-bold text-navy-900">{formatCurrency(approvedPayment.amount, true)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Forma de pagamento</dt>
              <dd className="font-semibold text-navy-900">
                {approvedPayment.method === 'pix'
                  ? 'PIX Mercado Pago'
                  : `Cartão de Crédito à vista (1x${approvedPayment.cardBrand ? ` · ${approvedPayment.cardBrand}` : ''}${approvedPayment.cardLast4 ? ` **** ${approvedPayment.cardLast4}` : ''})`}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Transação Mercado Pago</dt>
              <dd className="font-mono text-xs font-semibold text-slate-600">{approvedPayment.externalId ?? '—'}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Cabeçalho Mercado Pago + Resumo */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#009ee3]/25 bg-gradient-to-r from-[#009ee3]/10 via-sky-50 to-white p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#009ee3] text-white shadow-sm">
                <ShieldCheck className="h-6 w-6" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-extrabold text-navy-900">Mercado Pago</span>
                  <Badge tone={isLive ? 'green' : 'blue'}>
                    {isLive ? 'Produção' : 'Sandbox / Demonstração'}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Plano <strong>{planName}</strong> · Ciclo {BILLING_CYCLE_LABELS[cycle].toLowerCase()}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">Total a pagar</p>
              <p className="font-display text-2xl font-extrabold text-navy-900">{formatCurrency(effectiveAmount, true)}</p>
            </div>
          </div>

          {/* Seletor: PIX vs Cartão de Crédito à vista */}
          {!existingPixPayment && (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMethod('pix')}
                className={cn(
                  'flex items-center gap-3 rounded-xl border p-3.5 text-left transition',
                  method === 'pix'
                    ? 'border-[#009ee3] bg-[#009ee3]/8 ring-2 ring-[#009ee3]/20'
                    : 'border-line bg-white hover:border-navy-300',
                )}
              >
                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', method === 'pix' ? 'bg-[#009ee3] text-white' : 'bg-slate-100 text-slate-600')}>
                  <QrCode className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-navy-900">PIX</p>
                  <p className="text-[11px] text-slate-500">Aprovação imediata</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMethod('credit_card')}
                className={cn(
                  'flex items-center gap-3 rounded-xl border p-3.5 text-left transition',
                  method === 'credit_card'
                    ? 'border-[#009ee3] bg-[#009ee3]/8 ring-2 ring-[#009ee3]/20'
                    : 'border-line bg-white hover:border-navy-300',
                )}
              >
                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', method === 'credit_card' ? 'bg-[#009ee3] text-white' : 'bg-slate-100 text-slate-600')}>
                  <CreditCard className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-navy-900">Cartão de Crédito</p>
                  <p className="text-[11px] text-slate-500">Somente à vista (1x)</p>
                </div>
              </button>
            </div>
          )}

          {/* Fluxo PIX */}
          {method === 'pix' && (
            <div className="space-y-4">
              {!pixData ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Nome completo / Razão social"
                      required
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      placeholder="Nome do pagador"
                    />
                    <Input
                      label="CPF ou CNPJ"
                      required
                      value={payerDocument}
                      onChange={(e) => setPayerDocument(maskDocument(e.target.value))}
                      placeholder="000.000.000-00"
                    />
                    <div className="sm:col-span-2">
                      <Input
                        label="E-mail para recibo"
                        type="email"
                        required
                        value={payerEmail}
                        onChange={(e) => setPayerEmail(e.target.value)}
                        placeholder="seu@email.com.br"
                      />
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 rounded-xl bg-sky-50 px-4 py-3 text-xs text-sky-900">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#009ee3]" />
                    <p>
                      Ao gerar o PIX no Mercado Pago, você receberá o QR Code e o código Copia e Cola para pagar pelo aplicativo do seu banco com liberação imediata.
                    </p>
                  </div>
                  <Button
                    variant="accent"
                    size="lg"
                    className="w-full bg-[#009ee3] hover:bg-[#0089c7]"
                    loading={pixGenerating}
                    leftIcon={<QrCode className="h-4.5 w-4.5" />}
                    onClick={() => void handleGeneratePix()}
                  >
                    Gerar PIX Mercado Pago ({formatCurrency(effectiveAmount, true)})
                  </Button>
                </>
              ) : (
                <div className="space-y-4 rounded-2xl border border-line bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                    <div>
                      <p className="text-xs text-slate-500">Fatura {pixData.invoiceNumber}</p>
                      <p className="text-sm font-bold text-navy-900">Escaneie o QR Code no app do seu banco</p>
                    </div>
                    <Badge tone="amber">
                      <Clock className="h-3 w-3" /> Aguardando pagamento
                    </Badge>
                  </div>

                  <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                    <div className="shrink-0 rounded-2xl border border-line bg-white p-2 shadow-card">
                      {pixData.qrDataUrl ? (
                        <img src={pixData.qrDataUrl} alt="QR Code PIX Mercado Pago" className="h-44 w-44" />
                      ) : (
                        <div className="flex h-44 w-44 items-center justify-center">
                          <Spinner />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-3">
                      <div>
                        <label className="field-label">PIX Copia e Cola</label>
                        <textarea
                          readOnly
                          rows={3}
                          value={pixData.pixCode}
                          className="field-input font-mono text-[11px] text-slate-600"
                          aria-label="Código PIX Copia e Cola"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={copiedPix ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                          onClick={() => void handleCopyPix()}
                        >
                          {copiedPix ? 'Código copiado!' : 'Copiar código PIX'}
                        </Button>
                        <Button
                          variant="success"
                          size="sm"
                          loading={pixConfirming}
                          leftIcon={<CircleCheckBig className="h-4 w-4" />}
                          onClick={() => void handleConfirmPix()}
                        >
                          {isLive ? 'Verificar pagamento' : 'Confirmar pagamento PIX'}
                        </Button>
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-400">
                        {isLive
                          ? 'Após pagar no aplicativo do seu banco, clique em Verificar pagamento para liberar a assinatura.'
                          : 'Modo demonstração: após copiar/escanear, clique em "Confirmar pagamento PIX" para simular a compensação instantânea.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Fluxo Cartão de Crédito à vista (1x) */}
          {method === 'credit_card' && (
            <form onSubmit={handlePayCreditCard} className="space-y-4" noValidate>
              <div className="grid gap-3 sm:grid-cols-6">
                <div className="sm:col-span-6">
                  <Input
                    label="Número do cartão"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(maskCardNumber(e.target.value))}
                    placeholder="0000 0000 0000 0000"
                    leftIcon={<CreditCard className="h-4 w-4" />}
                    rightSlot={<span className="pr-1 text-[11px] font-bold text-navy-700">{cardBrand}</span>}
                    className="pr-20"
                    error={cardErrors.cardNumber}
                  />
                </div>
                <div className="sm:col-span-6">
                  <Input
                    label="Nome impresso no cartão"
                    required
                    className="uppercase"
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                    placeholder="COMO ESTÁ NO CARTÃO"
                    error={cardErrors.cardHolder}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Validade"
                    required
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(maskExpiry(e.target.value))}
                    placeholder="MM/AA"
                    maxLength={5}
                    error={cardErrors.cardExpiry}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="CVV"
                    required
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="123"
                    maxLength={4}
                    error={cardErrors.cardCvv}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="CPF/CNPJ do titular"
                    required
                    value={payerDocument}
                    onChange={(e) => setPayerDocument(maskDocument(e.target.value))}
                    placeholder="000.000.000-00"
                    error={cardErrors.payerDocument}
                  />
                </div>
                <div className="sm:col-span-6">
                  <Input
                    label="E-mail para comprovante"
                    type="email"
                    required
                    value={payerEmail}
                    onChange={(e) => setPayerEmail(e.target.value)}
                    placeholder="seu@email.com.br"
                    error={cardErrors.payerEmail}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#009ee3]/30 bg-[#009ee3]/5 px-4 py-3 text-xs">
                <span className="font-semibold text-navy-900">Condição de pagamento</span>
                <span className="font-bold text-[#007eb5]">
                  1x à vista de {formatCurrency(effectiveAmount, true)} (sem parcelamento)
                </span>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full bg-[#009ee3] text-white hover:bg-[#0089c7]"
                loading={cardPaying}
                leftIcon={<Lock className="h-4 w-4" />}
              >
                Pagar {formatCurrency(effectiveAmount, true)} à vista
              </Button>
            </form>
          )}
        </div>
      )}
    </Modal>
  )
}
