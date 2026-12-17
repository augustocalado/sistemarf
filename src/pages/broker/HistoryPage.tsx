import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Clock, RotateCcw, Search, Trash } from 'lucide-react'
import { Button, buttonStyles } from '@/components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/Misc'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { describeFilters, propertyService } from '@/services/properties/propertyService'
import type { SearchHistory } from '@/types'
import { formatDateTime, formatRelative, pluralize } from '@/utils/format'

export function HistoryPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const userId = session?.userId ?? ''
  const [clearing, setClearing] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)

  const { data, loading, error, reload } = useQuery(
    () => (userId ? propertyService.getHistory(userId) : Promise.resolve([])),
    [userId],
  )

  const history = data ?? []

  const searchAgain = (item: SearchHistory) => {
    navigate('/corretor/busca', { state: { filters: item.filters } })
  }

  const handleRemove = async (item: SearchHistory) => {
    setRemovingId(item.id)
    try {
      await propertyService.removeHistory(item.id)
      toast.success('Busca removida do histórico.')
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível remover a busca.')
    } finally {
      setRemovingId(null)
    }
  }

  const handleClear = async () => {
    if (!session) return
    setClearing(true)
    try {
      await propertyService.clearHistory(session.userId)
      toast.success('Histórico de buscas limpo.')
      setClearOpen(false)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível limpar o histórico.')
    } finally {
      setClearing(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Minha conta"
        title="Histórico de buscas"
        subtitle="Retome pesquisas anteriores com os mesmos filtros ou limpe o histórico quando quiser."
        actions={
          <>
            {history.length > 0 && (
              <Button variant="outline" leftIcon={<Trash className="h-4 w-4" />} onClick={() => setClearOpen(true)}>
                Limpar histórico
              </Button>
            )}
            <Link to="/corretor/busca" className={buttonStyles({ variant: 'accent' })}>
              <Search className="h-4 w-4" />
              Nova busca
            </Link>
          </>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && history.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[86px] w-full rounded-2xl" />
          ))}
        </div>
      ) : history.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Clock className="h-7 w-7" />}
            title="Nenhuma busca no histórico"
            description="Na tela de busca avançada, clique em “Salvar busca no histórico” para guardar seus filtros preferidos e reutilizá-los quando quiser."
            action={
              <Link to="/corretor/busca" className={buttonStyles({ variant: 'primary' })}>
                <Search className="h-4 w-4" />
                Ir para a busca avançada
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-slate-500">
            {history.length} {pluralize(history.length, 'busca salva', 'buscas salvas')} no seu histórico.
          </p>
          <ul className="space-y-3">
            {history.map((item) => (
              <li key={item.id} className="card flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
                  <Search className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold text-navy-900">{item.label}</p>
                  <p className="mt-0.5 text-[13px] text-slate-500">{describeFilters(item.filters)}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDateTime(item.createdAt)} ({formatRelative(item.createdAt)})
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {item.resultsCount} {pluralize(item.resultsCount, 'resultado', 'resultados')} na época
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button variant="primary" size="sm" leftIcon={<RotateCcw className="h-4 w-4" />} rightIcon={<ArrowRight className="h-4 w-4" />} onClick={() => searchAgain(item)}>
                    Buscar novamente
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-slate-500 hover:bg-red-50 hover:text-red-600"
                    loading={removingId === item.id}
                    leftIcon={<Trash className="h-4 w-4" />}
                    onClick={() => void handleRemove(item)}
                    aria-label={`Remover busca ${item.label}`}
                  >
                    Remover
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={handleClear}
        loading={clearing}
        title="Limpar histórico de buscas"
        message="Todas as buscas salvas serão removidas do seu histórico. Seus favoritos não serão afetados. Deseja continuar?"
        confirmLabel="Limpar histórico"
        cancelLabel="Cancelar"
      />
    </div>
  )
}
