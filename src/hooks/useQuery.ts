import { useCallback, useEffect, useRef, useState } from 'react'
import { subscribeDb } from '@/repositories/mock/db'

interface QueryState<T> {
  data: T | null
  loading: boolean
  error: string | null
}

/**
 * Executa uma consulta assíncrona (via serviço/repositório) e re-executa
 * automaticamente quando os dados locais mudam ou quando `reload()` é chamado.
 */
export function useQuery<T>(fetcher: () => Promise<T>, deps: unknown[] = []): QueryState<T> & { reload: () => void } {
  const [state, setState] = useState<QueryState<T>>({ data: null, loading: true, error: null })
  const [tick, setTick] = useState(0)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  useEffect(() => subscribeDb(() => setTick((t) => t + 1)), [])

  useEffect(() => {
    let cancelled = false
    setState((prev) => ({ ...prev, loading: true, error: null }))
    fetcherRef
      .current()
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: null })
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : 'Erro inesperado ao carregar os dados.'
          setState({ data: null, loading: false, error: message })
        }
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { ...state, reload }
}
