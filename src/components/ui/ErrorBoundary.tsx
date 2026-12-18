import { Component, type ErrorInfo, type ReactNode } from 'react'
import { LogoMark } from '@/components/brand/Logo'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro inesperado na interface:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-surface px-4 text-center">
          <LogoMark size={52} />
          <h1 className="mt-4 font-display text-xl font-extrabold text-navy-900">Ops, algo saiu do esperado</h1>
          <p className="mt-2 max-w-md text-sm text-slate-600">
            Recarregue a página para continuar usando o Portal Litorâneo normalmente.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800"
          >
            Recarregar página
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
