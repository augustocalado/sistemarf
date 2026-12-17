import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CircleCheckBig, CircleX, Info, TriangleExclamationPoint, X } from 'lucide-react'
import { cn } from '@/utils/cn'

type ToastType = 'success' | 'error' | 'info' | 'warning'

interface ToastItem {
  id: number
  type: ToastType
  title: string
  message?: string
}

interface ToastApi {
  success: (message: string, title?: string) => void
  error: (message: string, title?: string) => void
  info: (message: string, title?: string) => void
  warning: (message: string, title?: string) => void
}

interface ToastContextValue {
  toast: ToastApi
}

const ToastContext = createContext<ToastContextValue | null>(null)

const STYLES: Record<ToastType, { icon: typeof Info; bar: string; iconColor: string; defaultTitle: string }> = {
  success: { icon: CircleCheckBig, bar: 'bg-emerald-500', iconColor: 'text-emerald-500', defaultTitle: 'Tudo certo' },
  error: { icon: CircleX, bar: 'bg-red-500', iconColor: 'text-red-500', defaultTitle: 'Não foi possível concluir' },
  info: { icon: Info, bar: 'bg-navy-600', iconColor: 'text-navy-600', defaultTitle: 'Informação' },
  warning: { icon: TriangleExclamationPoint, bar: 'bg-accent-500', iconColor: 'text-accent-500', defaultTitle: 'Atenção' },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const counter = useRef(0)

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const push = useCallback(
    (type: ToastType, message: string, title?: string) => {
      counter.current += 1
      const id = counter.current
      setItems((prev) => [...prev.slice(-3), { id, type, title: title ?? STYLES[type].defaultTitle, message }])
      window.setTimeout(() => dismiss(id), type === 'error' ? 6000 : 4200)
    },
    [dismiss],
  )

  const api = useMemo<ToastApi>(
    () => ({
      success: (message, title) => push('success', message, title),
      error: (message, title) => push('error', message, title),
      info: (message, title) => push('info', message, title),
      warning: (message, title) => push('warning', message, title),
    }),
    [push],
  )

  return (
    <ToastContext.Provider value={{ toast: api }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-4 z-[100] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-5 sm:items-end" aria-live="polite">
        {items.map((item) => {
          const style = STYLES[item.type]
          const Icon = style.icon
          return (
            <div
              key={item.id}
              role="status"
              className="pointer-events-auto flex w-full max-w-sm animate-slide-up items-start gap-3 overflow-hidden rounded-xl border border-line bg-white p-4 pl-0 shadow-pop"
            >
              <div className={cn('h-full w-1.5 self-stretch rounded-r', style.bar)} />
              <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', style.iconColor)} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-navy-900">{item.title}</p>
                {item.message && <p className="mt-0.5 text-[13px] leading-snug text-slate-600">{item.message}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-navy-900"
                aria-label="Fechar notificação"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast deve ser usado dentro de <ToastProvider>.')
  return ctx
}
