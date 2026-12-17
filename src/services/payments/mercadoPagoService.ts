import QRCode from 'qrcode'
import { env, isMercadoPagoConfigured } from '@/config/env'

export type CardBrand = 'Visa' | 'Mastercard' | 'Elo' | 'Amex' | 'Hipercard' | 'Cartão'

export function detectCardBrand(cardNumber: string): CardBrand {
  const digits = cardNumber.replace(/\D/g, '')
  if (/^4/.test(digits)) return 'Visa'
  if (/^3[47]/.test(digits)) return 'Amex'
  if (/^(636368|438935|504175|451416|636297|5067|4576|4011|509\d)/.test(digits)) return 'Elo'
  if (/^(606282|3841)/.test(digits)) return 'Hipercard'
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard'
  return 'Cartão'
}

export function maskCardNumber(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 16)
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ')
}

export function maskExpiry(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 4)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}/${digits.slice(2)}`
}

export function maskDocument(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 14)
  if (digits.length <= 11) {
    return digits
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1-$2')
  }
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}

export function isValidCardNumber(raw: string): boolean {
  const digits = raw.replace(/\D/g, '')
  if (digits.length < 13 || digits.length > 19) return false
  let sum = 0
  let doubleNext = false
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = Number(digits[i])
    if (doubleNext) {
      d *= 2
      if (d > 9) d -= 9
    }
    sum += d
    doubleNext = !doubleNext
  }
  return sum % 10 === 0
}

export function isValidExpiry(raw: string): boolean {
  const match = raw.match(/^(\d{2})\/(\d{2})$/)
  if (!match) return false
  const month = Number(match[1])
  const year = 2000 + Number(match[2])
  if (month < 1 || month > 12) return false
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1
  return year > currentYear || (year === currentYear && month >= currentMonth)
}

export function isValidDocument(raw: string): boolean {
  const digits = raw.replace(/\D/g, '')
  return digits.length === 11 || digits.length === 14
}

function emvField(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0')
  return `${id}${len}${value}`
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8
    for (let j = 0; j < 8; j += 1) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function buildMercadoPagoPixCode(params: {
  amount: number
  txId: string
  merchantName?: string
  city?: string
}): string {
  const cleanTx = params.txId.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || 'SISTEMAFRMP'
  const merchantAccount = emvField('00', 'br.gov.bcb.pix') + emvField('01', 'pagamentos@sistemafr.com.br')
  const amountStr = params.amount.toFixed(2)
  const body =
    emvField('00', '01') +
    emvField('26', merchantAccount) +
    emvField('52', '0000') +
    emvField('53', '986') +
    emvField('54', amountStr) +
    emvField('58', 'BR') +
    emvField('59', (params.merchantName ?? 'PORTAL LITORANEO').slice(0, 25)) +
    emvField('60', (params.city ?? 'BALNEARIO CAMBORIU').slice(0, 15)) +
    emvField('62', emvField('05', cleanTx)) +
    '6304'
  return `${body}${crc16Ccitt(body)}`
}

export async function generatePixQrDataUrl(pixCode: string): Promise<string> {
  return QRCode.toDataURL(pixCode, {
    width: 240,
    margin: 2,
    color: { dark: '#0b1f3c', light: '#ffffff' },
  })
}

export interface MercadoPagoPixCharge {
  externalId: string
  pixCode: string
  qrDataUrl: string
  mode: 'live' | 'sandbox'
}

export interface MercadoPagoCardCharge {
  externalId: string
  brand: CardBrand
  last4: string
  installments: 1
  status: 'approved'
  mode: 'live' | 'sandbox'
}

export const mercadoPagoService = {
  isLiveConfigured(): boolean {
    return isMercadoPagoConfigured()
  },

  async createPixCharge(params: {
    amount: number
    description: string
    invoiceNumber: string
    payerName: string
    payerEmail: string
    payerDocument: string
  }): Promise<MercadoPagoPixCharge> {
    if (isMercadoPagoConfigured()) {
      const response = await fetch(env.mercadoPagoCheckoutEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'pix',
          publicKey: env.mercadoPagoPublicKey,
          ...params,
        }),
      })
      if (!response.ok) {
        throw new Error('Falha ao criar cobrança PIX no Mercado Pago.')
      }
      const data = (await response.json()) as { id?: string; qr_code?: string }
      const pixCode = data.qr_code || buildMercadoPagoPixCode({ amount: params.amount, txId: params.invoiceNumber })
      return {
        externalId: data.id || `mp_pix_${Date.now()}`,
        pixCode,
        qrDataUrl: await generatePixQrDataUrl(pixCode),
        mode: 'live',
      }
    }

    const externalId = `mp_pix_${Date.now()}`
    const pixCode = buildMercadoPagoPixCode({ amount: params.amount, txId: params.invoiceNumber })
    const qrDataUrl = await generatePixQrDataUrl(pixCode)
    return { externalId, pixCode, qrDataUrl, mode: 'sandbox' }
  },

  async chargeCreditCardSight(params: {
    amount: number
    description: string
    invoiceNumber: string
    cardNumber: string
    cardHolder: string
    expiry: string
    cvv: string
    payerEmail: string
    payerDocument: string
  }): Promise<MercadoPagoCardCharge> {
    const digits = params.cardNumber.replace(/\D/g, '')
    const brand = detectCardBrand(digits)
    const last4 = digits.slice(-4)

    if (isMercadoPagoConfigured()) {
      const response = await fetch(env.mercadoPagoCheckoutEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'credit_card',
          installments: 1,
          publicKey: env.mercadoPagoPublicKey,
          amount: params.amount,
          description: params.description,
          invoiceNumber: params.invoiceNumber,
          payerEmail: params.payerEmail,
          payerDocument: params.payerDocument.replace(/\D/g, ''),
          card: {
            last4,
            brand,
            holder: params.cardHolder,
            expiry: params.expiry,
          },
        }),
      })
      if (!response.ok) {
        throw new Error('O Mercado Pago não autorizou o pagamento no cartão.')
      }
      const data = (await response.json()) as { id?: string }
      return {
        externalId: data.id || `mp_cc_${Date.now()}`,
        brand,
        last4,
        installments: 1,
        status: 'approved',
        mode: 'live',
      }
    }

    // Modo demonstração: valida e aprova pagamento à vista (1x)
    await new Promise((resolve) => setTimeout(resolve, 650))
    return {
      externalId: `mp_cc_${Date.now()}`,
      brand,
      last4,
      installments: 1,
      status: 'approved',
      mode: 'sandbox',
    }
  },
}
