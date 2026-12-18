import { useState } from 'react'
import { Download, Monitor, Plus, Share, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/contexts/ToastContext'
import { usePwaInstall } from '@/hooks/usePwaInstall'
import { cn } from '@/utils/cn'

interface PwaInstallButtonProps {
  variant?: 'button' | 'card' | 'footer-link'
  className?: string
  label?: string
}

export function PwaInstallButton({ variant = 'button', className, label = 'Instalar aplicativo' }: PwaInstallButtonProps) {
  const { isInstalled, canPromptNative, isIos, triggerInstall } = usePwaInstall()
  const { toast } = useToast()
  const [installing, setInstalling] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)

  if (isInstalled) return null

  const handleClick = async () => {
    if (canPromptNative) {
      setInstalling(true)
      try {
        const outcome = await triggerInstall()
        if (outcome === 'accepted') {
          toast.success('Aplicativo instalado! O ícone já está pronto na sua tela inicial.')
        }
      } catch {
        setGuideOpen(true)
      } finally {
        setInstalling(false)
      }
      return
    }
    setGuideOpen(true)
  }

  return (
    <>
      {variant === 'card' ? (
        <div
          className={cn(
            'rounded-2xl border border-navy-100 bg-navy-50/55 p-4 transition hover:border-navy-200',
            className,
          )}
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-accent-400 shadow-sm">
              <Smartphone className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-navy-900">Instale o aplicativo no celular ou PC</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Crie o ícone do Portal Litorâneo na sua tela inicial para navegar imóveis, lançamentos e fazer buscas rápidas.
              </p>
              <div className="mt-3">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={installing}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                  onClick={() => void handleClick()}
                >
                  {label}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : variant === 'footer-link' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className={cn('inline-flex items-center gap-1.5 text-left hover:text-accent-400', className)}
        >
          <Download className="h-3.5 w-3.5 text-accent-400" />
          <span>{label}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          disabled={installing}
          className={cn(
            'inline-flex items-center justify-center gap-2 rounded-xl border border-navy-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 shadow-xs transition hover:border-navy-300 hover:bg-navy-50 active:scale-[0.98] disabled:opacity-60',
            className,
          )}
        >
          <Download className="h-3.5 w-3.5 text-accent-500" />
          <span>{installing ? 'Instalando...' : label}</span>
        </button>
      )}

      <Modal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        size="sm"
        title="Instalar Portal Litorâneo"
        description="Adicione o aplicativo à tela inicial para acesso rápido aos imóveis."
        footer={
          <Button type="button" variant="primary" onClick={() => setGuideOpen(false)}>
            Entendi
          </Button>
        }
      >
        <div className="space-y-4 text-sm text-slate-600">
          {isIos ? (
            <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-4">
              <p className="flex items-center gap-2 font-bold text-navy-900">
                <Smartphone className="h-4 w-4 text-accent-500" />
                No iPhone ou iPad (Safari)
              </p>
              <ol className="mt-2.5 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-700">
                <li>
                  Toque no botão <strong className="inline-flex items-center gap-1 text-navy-900"><Share className="h-3.5 w-3.5" /> Compartilhar</strong> na barra inferior do Safari.
                </li>
                <li>
                  Role a lista e toque em <strong className="inline-flex items-center gap-1 text-navy-900"><Plus className="h-3.5 w-3.5" /> Adicionar à Tela de Início</strong>.
                </li>
                <li>
                  Toque em <strong className="text-navy-900">Adicionar</strong> para concluir a instalação na tela inicial.
                </li>
              </ol>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-4">
                <p className="flex items-center gap-2 font-bold text-navy-900">
                  <Smartphone className="h-4 w-4 text-accent-500" />
                  No celular Android (Chrome / Edge)
                </p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-700">
                  <li>
                    Toque no menu <strong className="text-navy-900">⋮</strong> no canto superior direito do navegador.
                  </li>
                  <li>
                    Selecione <strong className="text-navy-900">Instalar aplicativo</strong> ou <strong className="text-navy-900">Adicionar à tela inicial</strong>.
                  </li>
                </ol>
              </div>
              <div className="rounded-xl border border-line bg-white p-4">
                <p className="flex items-center gap-2 font-bold text-navy-900">
                  <Monitor className="h-4 w-4 text-accent-500" />
                  No computador (Chrome / Edge)
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Clique no ícone de instalação na barra de endereço (canto direito) ou abra o menu do navegador e clique em{' '}
                  <strong className="text-navy-900">Instalar Portal Litorâneo</strong>.
                </p>
              </div>
            </>
          )}
        </div>
      </Modal>
    </>
  )
}
