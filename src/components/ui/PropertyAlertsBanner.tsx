import { Link } from 'react-router-dom'
import { AlertTriangle, Check, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/contexts/AuthContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'

export function PropertyAlertsBanner() {
  const { session } = useAuth()
  const userId = session?.userId ?? ''
  const role = session?.role

  const { data: notifications, reload } = useQuery(
    () => (session && role ? repositories.notifications.listFor(role, userId) : Promise.resolve([])),
    [userId, role],
  )

  if (!session || session.role === 'master' || session.role === 'admin') return null

  const targetedUnread = (notifications ?? []).filter(
    (n) => n.targetUserId === session.userId && !n.readBy.includes(session.userId),
  )

  if (targetedUnread.length === 0) return null

  const markRead = async (id: string) => {
    await repositories.notifications.markRead(id, session.userId)
    reload()
  }

  return (
    <section className="mb-5 space-y-2.5" aria-label="Avisos da administração">
      {targetedUnread.map((item) => (
        <div
          key={item.id}
          className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50/85 p-4 text-navy-900 shadow-card sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-navy-900">{item.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-700">{item.message}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
            {item.propertyId && (
              <Link
                to={`/imovel/${item.propertyId}`}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-navy-900 px-3 text-xs font-semibold text-white transition hover:bg-navy-800"
              >
                Ver / Atualizar imóvel
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            )}
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={() => void markRead(item.id)}
            >
              Marcar como lida
            </Button>
          </div>
        </div>
      ))}
    </section>
  )
}
