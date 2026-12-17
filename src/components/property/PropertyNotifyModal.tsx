import { useEffect, useState } from 'react'
import { BellRing, Clock, ImageOff, MessageCircle, Send } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { propertyService, type PropertyView } from '@/services/properties/propertyService'
import { cn } from '@/utils/cn'
import { daysSince } from '@/utils/format'
import { openWhatsApp } from '@/utils/share'

type NoticeKind = 'no_photo' | 'stale_15' | 'both'

function defaultTitle(kind: NoticeKind): string {
  if (kind === 'no_photo') return 'Imóvel sem foto cadastrada'
  if (kind === 'stale_15') return 'Imóvel há mais de 15 dias sem atualizar'
  return 'Pendência no cadastro do imóvel'
}

function defaultMessage(kind: NoticeKind, property: PropertyView): string {
  const itemLabel = `${property.code} — ${property.title}`
  if (kind === 'no_photo') {
    return `Olá, acho que você esqueceu de cadastrar a foto do item ${itemLabel}.`
  }
  if (kind === 'stale_15') {
    return `Olá, esse item (${itemLabel}) está há mais de 15 dias sem atualizar.`
  }
  return `Olá, acho que você esqueceu de cadastrar a foto do item ${itemLabel} e ele também está há mais de 15 dias sem atualizar.`
}

interface PropertyNotifyModalProps {
  open: boolean
  onClose: () => void
  property: PropertyView | null
}

export function PropertyNotifyModal({ open, onClose, property }: PropertyNotifyModalProps) {
  const { session } = useAuth()
  const { toast } = useToast()
  const [kind, setKind] = useState<NoticeKind>('no_photo')
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!open || !property) return
    const missingPhoto = property.images.length === 0
    const isStale = daysSince(property.updatedAt) > 15
    const initialKind: NoticeKind =
      missingPhoto && isStale ? 'both' : missingPhoto ? 'no_photo' : 'stale_15'
    setKind(initialKind)
    setTitle(defaultTitle(initialKind))
    setMessage(defaultMessage(initialKind, property))
  }, [open, property])

  if (!property) return null

  const selectKind = (next: NoticeKind) => {
    setKind(next)
    setTitle(defaultTitle(next))
    setMessage(defaultMessage(next, property))
  }

  const sendToPanel = async (andWhatsApp: boolean) => {
    if (!session) return
    if (!message.trim()) {
      toast.warning('Escreva a mensagem de aviso antes de enviar.')
      return
    }
    setSending(true)
    try {
      await propertyService.notifyPropertyCreator({
        propertyId: property.id,
        title: title || defaultTitle(kind),
        message,
        actor: session,
      })
      if (andWhatsApp) {
        openWhatsApp(message, property.contactPhone)
      }
      toast.success(`Aviso enviado para a área de ${property.contactName}${andWhatsApp ? ' e WhatsApp aberto' : ''}.`)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar o aviso.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Avisar corretor ou imobiliária"
      description={`${property.code} — ${property.title} · Cadastrado por ${property.contactName}`}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button variant="outline" onClick={onClose} disabled={sending}>
            Cancelar
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              leftIcon={<Send className="h-4 w-4" />}
              loading={sending}
              onClick={() => void sendToPanel(false)}
            >
              Enviar só no painel
            </Button>
            <Button
              variant="success"
              leftIcon={<MessageCircle className="h-4 w-4" />}
              disabled={sending}
              onClick={() => openWhatsApp(message, property.contactPhone)}
            >
              Só WhatsApp
            </Button>
            <Button
              variant="accent"
              leftIcon={<BellRing className="h-4 w-4" />}
              loading={sending}
              onClick={() => void sendToPanel(true)}
            >
              Avisar no painel + WhatsApp
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-line bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
          Responsável pelo cadastro: <strong className="text-navy-900">{property.contactName}</strong>
          {property.contactPhone ? ` · WhatsApp/Tel: ${property.contactPhone}` : ' · Sem telefone cadastrado (WhatsApp abrirá para escolher o contato)'}
        </div>

        <div>
          <p className="field-label">Tipo de aviso</p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {[
              { id: 'no_photo' as const, label: 'Sem foto', icon: ImageOff },
              { id: 'stale_15' as const, label: '+15 dias sem atualizar', icon: Clock },
              { id: 'both' as const, label: 'Sem foto + 15 dias', icon: BellRing },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => selectKind(opt.id)}
                className={cn(
                  'flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition',
                  kind === opt.id
                    ? 'border-accent-500 bg-accent-50 text-navy-900 ring-2 ring-accent-500/15'
                    : 'border-line bg-white text-slate-600 hover:border-navy-300',
                )}
              >
                <opt.icon className={cn('h-4 w-4 shrink-0', kind === opt.id ? 'text-accent-600' : 'text-slate-400')} />
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <Input label="Título do aviso no painel" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Textarea
          label="Mensagem do aviso (Painel e WhatsApp)"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          hint="Esta mensagem aparecerá na área do corretor/imobiliária e será preenchida automaticamente no WhatsApp."
        />
      </div>
    </Modal>
  )
}
