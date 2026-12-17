import { Badge, type BadgeTone } from './Badge'
import {
  DEVELOPMENT_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PROPERTY_STATUS_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  USER_STATUS_LABELS,
} from '@/config/app'
import type {
  DevelopmentStatus,
  EntityStatus,
  ImportStatus,
  PaymentStatus,
  PropertyStatus,
  SubscriptionStatus,
} from '@/types'

const ENTITY_TONES: Record<EntityStatus, BadgeTone> = {
  active: 'green',
  pending: 'amber',
  suspended: 'red',
}

export function EntityStatusBadge({ status }: { status: EntityStatus }) {
  return (
    <Badge tone={ENTITY_TONES[status]} dot>
      {USER_STATUS_LABELS[status]}
    </Badge>
  )
}

const SUB_TONES: Record<SubscriptionStatus, BadgeTone> = {
  active: 'green',
  trial: 'blue',
  past_due: 'red',
  canceled: 'slate',
}

export function SubscriptionStatusBadge({ status }: { status: SubscriptionStatus }) {
  return (
    <Badge tone={SUB_TONES[status]} dot>
      {SUBSCRIPTION_STATUS_LABELS[status]}
    </Badge>
  )
}

const PAY_TONES: Record<PaymentStatus, BadgeTone> = {
  paid: 'green',
  pending: 'amber',
  failed: 'red',
  refunded: 'slate',
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <Badge tone={PAY_TONES[status]} dot>
      {PAYMENT_STATUS_LABELS[status]}
    </Badge>
  )
}

const PROP_TONES: Record<PropertyStatus, BadgeTone> = {
  disponivel: 'green',
  reservado: 'amber',
  vendido: 'slate',
  lancamento: 'blue',
}

export function PropertyStatusBadge({ status }: { status: PropertyStatus }) {
  return (
    <Badge tone={PROP_TONES[status]} dot>
      {PROPERTY_STATUS_LABELS[status]}
    </Badge>
  )
}

const DEV_TONES: Record<DevelopmentStatus, BadgeTone> = {
  lancamento: 'orange',
  em_obras: 'blue',
  pronto: 'green',
  entregue: 'slate',
}

export function DevelopmentStatusBadge({ status }: { status: DevelopmentStatus }) {
  return <Badge tone={DEV_TONES[status]}>{DEVELOPMENT_STATUS_LABELS[status]}</Badge>
}

export function ImportStatusBadge({ status }: { status: ImportStatus }) {
  const map: Record<ImportStatus, { tone: BadgeTone; label: string }> = {
    completed: { tone: 'green', label: 'Concluída' },
    processing: { tone: 'blue', label: 'Processando' },
    failed: { tone: 'red', label: 'Falhou' },
  }
  return (
    <Badge tone={map[status].tone} dot>
      {map[status].label}
    </Badge>
  )
}
