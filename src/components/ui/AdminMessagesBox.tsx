import { useMemo, useState } from 'react'
import { Check, CheckCheck, Inbox, Megaphone, Sparkles, UserCheck, Wrench } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/contexts/AuthContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import type { AdminMessageCategory } from '@/types'
import { cn } from '@/utils/cn'
import { formatDateTime, formatRelative } from '@/utils/format'

const CATEGORY_META: Record<AdminMessageCategory, { label: string; tone: BadgeTone; icon: typeof Megaphone }> = {
  atualizacao_sistema: { label: 'Atualização do sistema', tone: 'blue', icon: Sparkles },
  novidade: { label: 'Novidade', tone: 'green', icon: Sparkles },
  manutencao: { label: 'Manutenção', tone: 'amber', icon: Wrench },
  comunicado: { label: 'Comunicado', tone: 'navy', icon: Megaphone },
  outro: { label: 'Outro assunto', tone: 'slate', icon: Inbox },
}

export function AdminMessagesBox() {
  const { session } = useAuth()
  const userId = session?.userId ?? ''
  const [filter, setFilter] = useState<'all' | 'unread'>('all')

  const { data: messages, reload } = useQuery(
    () => (userId ? repositories.adminMessages.listForUser(userId) : Promise.resolve([])),
    [userId],
  )

  const unreadCount = useMemo(
    () => (messages ?? []).filter((m) => !m.readBy.includes(userId)).length,
    [messages, userId],
  )

  const visibleMessages = useMemo(() => {
    const list = messages ?? []
    if (filter === 'unread') return list.filter((m) => !m.readBy.includes(userId))
    return list
  }, [messages, filter, userId])

  if (!session || session.role === 'master' || session.role === 'admin') return null

  const handleMarkRead = async (id: string) => {
    await repositories.adminMessages.markRead(id, userId)
    reload()
  }

  const handleMarkAllRead = async () => {
    await repositories.adminMessages.markAllRead(userId)
    reload()
  }

  return (
    <section className="card overflow-hidden" aria-label="Caixa de mensagens da administração">
      <div className="flex flex-col gap-3 border-b border-line bg-gradient-to-r from-navy-900 to-navy-800 px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/12 text-accent-300">
            <Inbox className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-extrabold text-white">Caixa de mensagens</h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-accent-500 px-2 py-0.5 text-[11px] font-bold text-white">
                  {unreadCount} não lida{unreadCount === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <p className="text-xs text-navy-200/85">
              Comunicados, atualizações do sistema e avisos enviados pela administração.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white/10 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={cn(
                'rounded-lg px-2.5 py-1 font-semibold transition',
                filter === 'all' ? 'bg-white text-navy-900' : 'text-navy-100 hover:text-white',
              )}
            >
              Todas ({messages?.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={cn(
                'rounded-lg px-2.5 py-1 font-semibold transition',
                filter === 'unread' ? 'bg-white text-navy-900' : 'text-navy-100 hover:text-white',
              )}
            >
              Não lidas ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="bg-white/15 text-white hover:bg-white/25 hover:text-white"
              leftIcon={<CheckCheck className="h-3.5 w-3.5" />}
              onClick={() => void handleMarkAllRead()}
            >
              Marcar todas como lidas
            </Button>
          )}
        </div>
      </div>

      {visibleMessages.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-slate-500">
          {filter === 'unread' ? 'Você não possui mensagens não lidas.' : 'Nenhuma mensagem recebida até o momento.'}
        </div>
      ) : (
        <ul className="max-h-[380px] divide-y divide-line overflow-y-auto">
          {visibleMessages.map((msg) => {
            const isUnread = !msg.readBy.includes(userId)
            const cat = CATEGORY_META[msg.category] ?? CATEGORY_META.comunicado
            const CatIcon = cat.icon
            return (
              <li
                key={msg.id}
                className={cn(
                  'flex flex-col gap-2.5 px-5 py-4 transition sm:flex-row sm:items-start sm:justify-between',
                  isUnread ? 'bg-accent-50/45' : 'bg-white',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {isUnread && (
                      <span className="h-2 w-2 rounded-full bg-accent-500" title="Não lida" />
                    )}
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
                          Mensagem direta
                        </>
                      )}
                    </Badge>
                    <span className="text-[11px] text-slate-400" title={formatDateTime(msg.createdAt)}>
                      {formatRelative(msg.createdAt)} · {msg.senderName}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-navy-900">{msg.title}</p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600">{msg.body}</p>
                </div>

                {isUnread && (
                  <div className="shrink-0 self-end sm:self-center">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Check className="h-3.5 w-3.5" />}
                      onClick={() => void handleMarkRead(msg.id)}
                    >
                      Marcar como lida
                    </Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
