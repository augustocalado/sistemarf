import { useMemo, useState } from 'react'
import { CheckSquare, Megaphone, Search, Send, Users } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Checkbox, Input, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { ROLE_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { auditService } from '@/services/audit/auditService'
import type { AdminMessageCategory, User } from '@/types'

const CATEGORY_OPTIONS: { value: AdminMessageCategory; label: string; description: string; defaultTitle: string }[] = [
  {
    value: 'atualizacao_sistema',
    label: 'Atualização do sistema',
    description: 'Novos recursos, melhorias técnicas ou correções na plataforma.',
    defaultTitle: 'Atualização do sistema disponível',
  },
  {
    value: 'novidade',
    label: 'Novidade / Recurso',
    description: 'Lançamento de funcionalidades e benefícios para os assinantes.',
    defaultTitle: 'Novidade no Portal Litorâneo',
  },
  {
    value: 'manutencao',
    label: 'Manutenção programada',
    description: 'Avisos preventivos sobre janelas de manutenção ou instabilidades.',
    defaultTitle: 'Aviso de manutenção programada',
  },
  {
    value: 'comunicado',
    label: 'Comunicado geral',
    description: 'Informações administrativas, regras ou orientações operacionais.',
    defaultTitle: 'Comunicado da administração',
  },
  {
    value: 'outro',
    label: 'Outro assunto',
    description: 'Mensagens personalizadas ou avisos específicos.',
    defaultTitle: 'Mensagem da administração',
  },
]

interface AdminMessageComposerModalProps {
  open: boolean
  onClose: () => void
  onSent?: () => void
}

export function AdminMessageComposerModal({ open, onClose, onSent }: AdminMessageComposerModalProps) {
  const { session } = useAuth()
  const { toast } = useToast()

  const [category, setCategory] = useState<AdminMessageCategory>('atualizacao_sistema')
  const [sendToAll, setSendToAll] = useState(true)
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([])
  const [userSearch, setUserSearch] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)

  const { data: usersData } = useQuery(
    () => (open ? repositories.users.list({ pageSize: 500 }) : Promise.resolve(null)),
    [open],
  )

  const targetableUsers = useMemo<User[]>(() => {
    return (usersData?.data ?? [])
      .filter((u) => u.role !== 'master' && u.status !== 'suspended')
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [usersData])

  const filteredUsers = useMemo(() => {
    const term = userSearch.trim().toLowerCase()
    if (!term) return targetableUsers
    return targetableUsers.filter((u) => `${u.name} ${u.email} ${u.city}`.toLowerCase().includes(term))
  }, [targetableUsers, userSearch])

  const selectedSet = useMemo(() => new Set(selectedUserIds), [selectedUserIds])

  const toggleUser = (userId: string) => {
    setSelectedUserIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]))
  }

  const selectAllByRole = (role?: 'broker' | 'company') => {
    const matching = targetableUsers.filter((u) => (!role ? true : u.role === role)).map((u) => u.id)
    setSelectedUserIds(matching)
  }

  const resetForm = () => {
    setCategory('atualizacao_sistema')
    setSendToAll(true)
    setSelectedUserIds([])
    setUserSearch('')
    setTitle('')
    setBody('')
  }

  const handleClose = () => {
    if (sending) return
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) return

    const finalTitle = title.trim() || CATEGORY_OPTIONS.find((c) => c.value === category)?.defaultTitle || 'Comunicado'
    const finalBody = body.trim()

    if (!finalBody) {
      toast.warning('Escreva o conteúdo da mensagem antes de enviar.')
      return
    }
    if (!sendToAll && selectedUserIds.length === 0) {
      toast.warning('Marque pelo menos um usuário nos checkboxes ou selecione envio Geral.')
      return
    }

    setSending(true)
    try {
      await repositories.adminMessages.create({
        title: finalTitle,
        body: finalBody,
        category,
        scope: sendToAll ? 'geral' : 'individual',
        recipientUserIds: sendToAll ? [] : selectedUserIds,
        senderId: session.userId,
        senderName: session.name,
      })

      await auditService.log(
        session,
        'admin_message.send',
        'adminMessages',
        sendToAll
          ? `Enviou comunicado geral: "${finalTitle}"`
          : `Enviou mensagem individual (${selectedUserIds.length} destinatário(s)): "${finalTitle}"`,
      )

      toast.success(
        sendToAll
          ? 'Mensagem enviada para a caixa de mensagens de todos os usuários.'
          : `Mensagem enviada para ${selectedUserIds.length} usuário(s) selecionado(s).`,
      )
      resetForm()
      onSent?.()
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar a mensagem.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size="lg"
      title="Enviar mensagem aos usuários"
      description="Escolha nos checkboxes se a mensagem é sobre atualização do sistema ou outro assunto, e se será enviada para geral ou usuários individuais."
      footer={
        <>
          <Button variant="outline" onClick={handleClose} disabled={sending}>
            Cancelar
          </Button>
          <Button type="submit" form="admin-message-form" variant="accent" loading={sending} leftIcon={<Send className="h-4 w-4" />}>
            {sendToAll ? 'Enviar para geral' : `Enviar para ${selectedUserIds.length} usuário(s)`}
          </Button>
        </>
      }
    >
      <form id="admin-message-form" onSubmit={handleSubmit} className="space-y-5">
        {/* Checkboxes de assunto / categoria */}
        <div>
          <p className="field-label mb-2 flex items-center gap-1.5">
            <Megaphone className="h-4 w-4 text-accent-500" />
            Assunto da mensagem (selecione no checkbox)
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {CATEGORY_OPTIONS.map((opt) => (
              <Checkbox
                key={opt.value}
                id={`msg-cat-${opt.value}`}
                checked={category === opt.value}
                onChange={() => setCategory(opt.value)}
                label={opt.label}
                description={opt.description}
              />
            ))}
          </div>
        </div>

        {/* Seleção de destinatários: Geral ou Individual via Checkboxes */}
        <div className="rounded-2xl border border-line bg-surface/60 p-4">
          <p className="field-label mb-2.5 flex items-center gap-1.5">
            <Users className="h-4 w-4 text-navy-700" />
            Destinatários (Geral ou Individual)
          </p>

          <div className="grid gap-2 sm:grid-cols-2">
            <Checkbox
              id="msg-scope-geral"
              checked={sendToAll}
              onChange={() => setSendToAll(true)}
              label="Geral — todos os usuários"
              description={`Exibe na caixa de mensagem de todos os ${targetableUsers.length} corretores e imobiliárias.`}
            />
            <Checkbox
              id="msg-scope-individual"
              checked={!sendToAll}
              onChange={() => setSendToAll(false)}
              label="Individual — escolher no checkbox"
              description="Selecione exatamente quais corretores ou imobiliárias receberão esta mensagem."
            />
          </div>

          {!sendToAll && (
            <div className="mt-4 space-y-3 border-t border-line pt-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <Input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Buscar corretor ou imobiliária..."
                  leftIcon={<Search className="h-4 w-4" />}
                  className="sm:max-w-xs"
                />
                <div className="flex flex-wrap gap-1.5">
                  <Button type="button" variant="outline" size="sm" onClick={() => selectAllByRole()}>
                    Todos
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => selectAllByRole('company')}>
                    Imobiliárias
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => selectAllByRole('broker')}>
                    Corretores
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedUserIds([])}>
                    Limpar
                  </Button>
                </div>
              </div>

              <div className="max-h-52 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-white">
                {filteredUsers.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">Nenhum usuário encontrado.</p>
                ) : (
                  filteredUsers.map((u) => {
                    const checked = selectedSet.has(u.id)
                    return (
                      <label
                        key={u.id}
                        className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-sm transition hover:bg-navy-50/50"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleUser(u.id)}
                            className="h-4 w-4 rounded border-slate-300 text-navy-900 focus:ring-navy-500"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-navy-900">{u.name}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {u.email} · {u.city}/{u.state}
                            </p>
                          </div>
                        </div>
                        <Badge tone={u.role === 'company' ? 'orange' : 'blue'}>{ROLE_LABELS[u.role]}</Badge>
                      </label>
                    )
                  })
                )}
              </div>

              <p className="flex items-center gap-1.5 text-xs font-semibold text-navy-700">
                <CheckSquare className="h-3.5 w-3.5 text-accent-500" />
                {selectedUserIds.length} destinatário(s) marcado(s)
              </p>
            </div>
          )}
        </div>

        <Input
          label="Título da mensagem"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={CATEGORY_OPTIONS.find((c) => c.value === category)?.defaultTitle}
        />

        <Textarea
          label="Mensagem"
          required
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Escreva os detalhes da atualização do sistema, comunicado ou aviso para os usuários..."
        />
      </form>
    </Modal>
  )
}
