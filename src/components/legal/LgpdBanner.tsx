import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'

export type LgpdConsentChoice = 'all' | 'essential'

export interface LgpdConsentRecord {
  choice: LgpdConsentChoice
  updatedAt: string
}

const CONSENT_KEY = 'portallitoraneo:lgpd-consent:v1'
const OPEN_EVENT = 'portallitoraneo:open-lgpd-banner'

export function getLgpdConsent(): LgpdConsentRecord | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<LgpdConsentRecord>
    if (parsed.choice === 'all' || parsed.choice === 'essential') {
      return { choice: parsed.choice, updatedAt: parsed.updatedAt || new Date().toISOString() }
    }
    return null
  } catch {
    return null
  }
}

export function saveLgpdConsent(choice: LgpdConsentChoice): LgpdConsentRecord {
  const record: LgpdConsentRecord = { choice, updatedAt: new Date().toISOString() }
  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(record))
  } catch {
    // ignora
  }
  return record
}

export function reopenLgpdBanner(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_EVENT))
  }
}

export function LgpdBanner() {
  const [visible, setVisible] = useState(() => !getLgpdConsent())

  useEffect(() => {
    const onReopen = () => setVisible(true)
    window.addEventListener(OPEN_EVENT, onReopen)
    return () => window.removeEventListener(OPEN_EVENT, onReopen)
  }, [])

  if (!visible) return null

  const choose = (choice: LgpdConsentChoice) => {
    saveLgpdConsent(choice)
    setVisible(false)
  }

  return (
    <aside
      role="dialog"
      aria-label="Aviso de Privacidade e Proteção de Dados (LGPD)"
      className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-4xl rounded-2xl border border-navy-200 bg-white/98 p-4 shadow-pop backdrop-blur-md sm:p-5 lg:bottom-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0 text-xs leading-relaxed text-slate-600">
            <p className="font-bold text-navy-900">Proteção de Dados e Privacidade (LGPD — Lei nº 13.709/2018)</p>
            <p className="mt-1">
              Utilizamos cookies essenciais e geolocalização aproximada por cidade para mostrar imóveis da sua região e
              melhorar sua experiência no Portal Litorâneo. Seus dados nunca são vendidos a terceiros. Leia nossa{' '}
              <Link to="/privacidade" className="font-semibold text-navy-900 underline hover:text-accent-600">
                Política de Privacidade
              </Link>
              .
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <Button type="button" variant="outline" size="sm" onClick={() => choose('essential')}>
            Apenas essenciais
          </Button>
          <Button type="button" variant="accent" size="sm" onClick={() => choose('all')}>
            Aceitar e continuar
          </Button>
        </div>
      </div>
    </aside>
  )
}
