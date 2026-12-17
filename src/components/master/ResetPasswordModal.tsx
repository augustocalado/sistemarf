import { useState } from 'react'
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { userService } from '@/services/users/userService'

export interface ResetPasswordTarget {
  userId: string
  name: string
  email: string
}

interface ResetPasswordModalProps {
  target: ResetPasswordTarget | null
  onClose: () => void
  onSuccess?: () => void
}

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  let out = 'Fr@'
  for (let i = 0; i < 6; i += 1) {
    out += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return out
}

function ResetPasswordForm({
  target,
  onClose,
  onSuccess,
}: {
  target: ResetPasswordTarget
  onClose: () => void
  onSuccess?: () => void
}) {
  const { session } = useAuth()
  const { toast } = useToast()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(true)
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)

  const handleGenerate = () => {
    const generated = generateTempPassword()
    setPassword(generated)
    setConfirm(generated)
    setShowPassword(true)
    setCopied(false)
  }

  const handleCopy = async () => {
    if (!password) return
    try {
      await navigator.clipboard.writeText(`E-mail: ${target.email}\nNova senha: ${password}`)
      setCopied(true)
      toast.info('E-mail e nova senha copiados para enviar ao usuário.')
    } catch {
      toast.info(`Nova senha: ${password}`)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) return

    const clean = password.trim()
    if (clean.length < 6) {
      toast.warning('A nova senha deve ter pelo menos 6 caracteres.')
      return
    }
    if (clean !== confirm.trim()) {
      toast.warning('A confirmação da senha não confere.')
      return
    }

    setSaving(true)
    try {
      await userService.setPasswordByAdmin(target.userId, clean, session)
      toast.success(`Senha de ${target.name} alterada com sucesso.`)
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível redefinir a senha.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form id="admin-reset-password-form" onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-xl border border-line bg-surface/70 px-4 py-3 text-xs">
        <p className="font-bold text-navy-900">{target.name}</p>
        <p className="mt-0.5 text-slate-500">{target.email}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={handleGenerate}>
          Gerar senha automática
        </Button>
        {password.length >= 6 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            leftIcon={copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            onClick={() => void handleCopy()}
          >
            {copied ? 'Copiado' : 'Copiar acesso'}
          </Button>
        )}
      </div>

      <Input
        label="Nova senha"
        required
        type={showPassword ? 'text' : 'password'}
        value={password}
        onChange={(e) => {
          setPassword(e.target.value)
          setCopied(false)
        }}
        placeholder="Mínimo de 6 caracteres"
        leftIcon={<KeyRound className="h-4 w-4" />}
        rightSlot={
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="text-slate-400 hover:text-navy-700"
            aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
      />

      <Input
        label="Confirmar nova senha"
        required
        type={showPassword ? 'text' : 'password'}
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        placeholder="Repita a nova senha"
        leftIcon={<KeyRound className="h-4 w-4" />}
      />

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" variant="accent" loading={saving} leftIcon={<KeyRound className="h-4 w-4" />}>
          Salvar nova senha
        </Button>
      </div>
    </form>
  )
}

export function ResetPasswordModal({ target, onClose, onSuccess }: ResetPasswordModalProps) {
  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      size="sm"
      title="Redefinir senha do usuário"
      description="Defina uma nova senha de acesso para o usuário que esqueceu ou não conseguiu recuperar."
    >
      {target && <ResetPasswordForm key={target.userId} target={target} onClose={onClose} onSuccess={onSuccess} />}
    </Modal>
  )
}
