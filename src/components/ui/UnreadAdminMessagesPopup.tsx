import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, CheckCheck, Inbox, MailWarning, Sparkles, UserCheck, Wrench } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import type { AdminMessageCategory } from '@/types'
import { formatRelative } from '@/utils/format'

const CATEGORY_META: Record<AdminMessageCategory, { label: string; tone: BadgeTone; icon: typeof Inbox }> = {
  atualizacao_sistema: { label: 'Atualização do sistema', tone: 'blue', icon: Sparkles },
  novidade: { label: 'Novidade', tone: 'green', icon: Sparkles },
  manutencao: { label: 'Manutenção', tone: 'amber', icon: Wrench },
  comunicado: { label: 'Comunicado', tone: 'navy', icon: Inbox },
  outro: { label: 'Outro assunto', tone: 'slate', icon: Inbox },
}

export function UnreadAdminMessagesPopup() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const userId = session?.userId ?? ''
  const [dismissedIds, setDismissedIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const { data: messages, reload } = useQuery(
    () => (session && session.role !== 'master' ? repositories.adminMessages.listForUser(userId) : Promise.resolve([])),
    [userId, session?.role],
  )

  const unreadMessages = useMemo(
    () => (messages ?? []).filter((m) => !m.readBy.includes(userId)),
    [messages, userId],
  )

  const pendingPopup = useMemo(() => {
    const dismissed = new Set(dismissedIds)
    return unreadMessages.filter((m) => !dismissed.has(m.id))
  }, [unreadMessages, dismissedIds])

  if (!session || session.role === 'master' || session.role === 'admin' || pendingPopup.length === 0) return null

  const count = pendingPopup.length
  const title = count === 1 ? 'Você tem 1 mensagem não lida' : `Você tem ${count} mensagens não lidas`

  const dismissCurrent = () => {
    setDismissedIds((prev) => Array.from(new Set([...prev, ...pendingPopup.map((m) => m.id)])))
  }

  const markSingleRead = async (id: string) => {
    setBusy(true)
    try {
      await repositories.adminMessages.markRead(id, userId)
      reload()
    } finally {
      setBusy(false)
    }
  }

  const markAllRead = async () => {
    setBusy(true)
    try {
      await repositories.adminMessages.markAllRead(userId)
      reload()
    } finally {
      setBusy(false)
    }
  }

  const openHomeInbox = () => {
    dismissCurrent()
    navigate(session.role === 'company' ? '/imobiliaria/mensagens' : '/corretor/mensagens')
  }

  return (
    <Modal
      open
      onClose={dismissCurrent}
      size="md"
      title={title}
      description="Mensagem enviada pela administração do Portal Litorâneo."
      footer={
        <>
          <Button variant="ghost" onClick={dismissCurrent} disabled={busy}>
            Ver depois
          </Button>
          <Button variant="outline" onClick={openHomeInbox} disabled={busy}>
            Ir para caixa de mensagens
          </Button>
          <Button variant="accent" loading={busy} leftIcon={<CheckCheck className="h-4 w-4" />} onClick={() => void markAllRead()}>
            {count === 1 ? 'Marcar como lida' : 'Marcar todas como lidas'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-xl border border-accent-200 bg-accent-50/70 px-3.5 py-2.5 text-xs text-navy-900">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-500 text-white">
            <MailWarning className="h-4 w-4" />
          </span>
          <p className="font-semibold">
            {count === 1
              ? 'Você tem 1 mensagem não lida na sua caixa de mensagens.'
              : `Você tem ${count} mensagens não lidas na sua caixa de mensagens.`}
          </p>
        </div>

        <ul className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
          {pendingPopup.map((msg) => {
            const cat = CATEGORY_META[msg.category] ?? CATEGORY_META.comunicado
            const CatIcon = cat.icon
            return (
              <li key={msg.id} className="rounded-xl border border-line bg-surface/60 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={cat.tone}>
                      <CatIcon className="h-3 w-3" />
                      {cat.label}
                    </Badge>
                    <Badge tone={msg.scope === 'geral' ? 'slate' : 'purple'}>
                      {msg.scope === 'geral' ? (
                        'Geral'
                      ) : (
                        <>
                          <UserCheck className="h-3 w-3" />
                          Para você
                        </>
                      )}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-slate-400">{formatRelative(msg.createdAt)}</span>
                </div>
                <p className="mt-2 text-sm font-bold text-navy-900">{msg.title}</p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600">{msg.body}</p>
                {count > 1 && (
                  <div className="mt-2.5 flex justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      leftIcon={<Check className="h-3.5 w-3.5" />}
                      onClick={() => void markSingleRead(msg.id)}
                    >
                      Marcar como lida
                    </Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </Modal>
  )
}
