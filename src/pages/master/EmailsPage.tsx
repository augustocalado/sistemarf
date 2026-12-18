import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  House,
  Inbox,
  Mail,
  MailOpen,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings,
  Trash,
  TriangleExclamationPoint,
  UserRound,
  X,
} from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Input, Textarea } from '@/components/ui/Field'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { PageHeader, SmartImage, Tabs } from '@/components/ui/Misc'
import { PROPERTY_PURPOSE_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { masterEmailService } from '@/services/emails/masterEmailService'
import { settingsService } from '@/services/settings/settingsService'
import type { MasterEmail, MasterEmailStatus } from '@/types'
import { cn } from '@/utils/cn'
import { formatArea, formatCurrency, formatDateTime, formatRelative } from '@/utils/format'

const STATUS_META: Record<MasterEmailStatus, { label: string; tone: BadgeTone }> = {
  sent: { label: 'Enviado', tone: 'blue' },
  delivered: { label: 'Entregue', tone: 'green' },
  received: { label: 'Recebido', tone: 'purple' },
  failed: { label: 'Falhou', tone: 'red' },
}

function extractBareEmail(raw: string): string {
  const match = raw.match(/<([^>]+)>/)
  return (match ? match[1] : raw).trim()
}

export function EmailsPage() {
  const { session } = useAuth()
  const { toast } = useToast()

  const [tab, setTab] = useState<'inbox' | 'sent' | 'all'>('inbox')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [deleting, setDeleting] = useState<MasterEmail | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [configOpen, setConfigOpen] = useState(false)
  const [copiedWebhook, setCopiedWebhook] = useState(false)
  const [savingConfig, setSavingConfig] = useState(false)
  const [configFrom, setConfigFrom] = useState(() => settingsService.get().resendFromEmail || 'Portal Litorâneo <contato@portallitoraneo.com.br>')
  const [configReplyTo, setConfigReplyTo] = useState(() => settingsService.get().resendReplyTo || 'contato@portallitoraneo.com.br')

  // Composer state
  const [composeOpen, setComposeOpen] = useState(false)
  const [toInput, setToInput] = useState('')
  const [subjectInput, setSubjectInput] = useState('')
  const [messageInput, setMessageInput] = useState('')
  const [fromOverride, setFromOverride] = useState('')
  const [replyToOverride, setReplyToOverride] = useState('')
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<string[]>([])
  const [propertySearch, setPropertySearch] = useState('')
  const [inReplyTo, setInReplyTo] = useState<MasterEmail | null>(null)
  const [sending, setSending] = useState(false)
  const [contactPickerOpen, setContactPickerOpen] = useState(false)

  const { data: emails, loading, error, reload } = useQuery(() => masterEmailService.list(), [])
  const { data: statusInfo, reload: reloadStatus } = useQuery(() => masterEmailService.getStatus(), [])
  const { data: allProperties } = useQuery(() => repositories.properties.listAll(), [])
  const { data: usersPage } = useQuery(() => repositories.users.list({ pageSize: 500 }), [])

  const unreadCount = useMemo(
    () => (emails ?? []).filter((m) => m.direction === 'inbound' && !m.isRead).length,
    [emails],
  )
  const inboxCount = useMemo(() => (emails ?? []).filter((m) => m.direction === 'inbound').length, [emails])
  const sentCount = useMemo(() => (emails ?? []).filter((m) => m.direction === 'outbound').length, [emails])

  const filteredEmails = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (emails ?? []).filter((m) => {
      if (tab === 'inbox' && m.direction !== 'inbound') return false
      if (tab === 'sent' && m.direction !== 'outbound') return false
      if (!q) return true
      const propCodes = m.propertySnapshots.map((p) => `${p.code} ${p.title}`).join(' ')
      return `${m.fromEmail} ${m.toEmails.join(' ')} ${m.subject} ${m.bodyText} ${propCodes}`.toLowerCase().includes(q)
    })
  }, [emails, tab, search])

  const selectedEmail = useMemo(
    () => (emails ?? []).find((m) => m.id === selectedId) ?? filteredEmails[0] ?? null,
    [emails, selectedId, filteredEmails],
  )

  const filteredProperties = useMemo(() => {
    const list = allProperties ?? []
    const q = propertySearch.trim().toLowerCase()
    if (!q) return list.slice(0, 30)
    return list
      .filter((p) => `${p.code} ${p.title} ${p.city} ${p.neighborhood} ${p.state}`.toLowerCase().includes(q))
      .slice(0, 30)
  }, [allProperties, propertySearch])

  const selectedProperties = useMemo(() => {
    const map = new Map((allProperties ?? []).map((p) => [p.id, p]))
    return selectedPropertyIds.map((id) => map.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p))
  }, [allProperties, selectedPropertyIds])

  const quickContacts = useMemo(() => {
    return (usersPage?.data ?? [])
      .filter((u) => u.email && u.status === 'active' && u.role !== 'master')
      .slice(0, 40)
  }, [usersPage])

  const handleSelectEmail = async (email: MasterEmail) => {
    setSelectedId(email.id)
    if (email.direction === 'inbound' && !email.isRead) {
      try {
        await masterEmailService.setRead(email.id, true)
        reload()
      } catch {
        // silent
      }
    }
  }

  const toggleRead = async (email: MasterEmail) => {
    try {
      await masterEmailService.setRead(email.id, !email.isRead)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível atualizar a leitura.')
    }
  }

  const handleSyncInbound = async () => {
    setSyncing(true)
    try {
      const res = await masterEmailService.syncInbound()
      reload()
      if (res.syncedCount > 0) {
        toast.success(`${res.syncedCount} novo(s) e-mail(s) recebido(s) sincronizado(s) do Resend!`)
        setTab('inbox')
      } else {
        toast.info('Caixa de entrada já está atualizada (nenhum e-mail novo no Resend).')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível sincronizar e-mails recebidos.')
    } finally {
      setSyncing(false)
    }
  }

  const openNewCompose = () => {
    setInReplyTo(null)
    setToInput('')
    setSubjectInput('')
    setMessageInput('Olá!\n\nSeparei este(s) imóvel(is) no Portal Litorâneo que podem ser do seu interesse. Qualquer dúvida ou para agendar uma visita, basta responder este e-mail ou chamar no WhatsApp.')
    setFromOverride(statusInfo?.defaultFrom || settingsService.get().resendFromEmail || '')
    setReplyToOverride(statusInfo?.defaultReplyTo || settingsService.get().resendReplyTo || '')
    setSelectedPropertyIds([])
    setPropertySearch('')
    setContactPickerOpen(false)
    setComposeOpen(true)
  }

  const openReplyCompose = (email: MasterEmail) => {
    const replyTarget = email.direction === 'inbound' ? extractBareEmail(email.fromEmail) : email.toEmails[0] || ''
    const cleanSubject = email.subject.replace(/^re:\s*/i, '').trim()
    setInReplyTo(email)
    setToInput(replyTarget)
    setSubjectInput(`Re: ${cleanSubject || 'Atendimento Portal Litorâneo'}`)
    setMessageInput('')
    setFromOverride(statusInfo?.defaultFrom || settingsService.get().resendFromEmail || '')
    setReplyToOverride(statusInfo?.defaultReplyTo || settingsService.get().resendReplyTo || '')
    setSelectedPropertyIds([])
    setPropertySearch('')
    setContactPickerOpen(false)
    setComposeOpen(true)
  }

  const togglePropertySelection = (propertyId: string) => {
    setSelectedPropertyIds((prev) => {
      const exists = prev.includes(propertyId)
      const next = exists ? prev.filter((id) => id !== propertyId) : [...prev, propertyId]
      if (!exists && !subjectInput.trim()) {
        const prop = (allProperties ?? []).find((p) => p.id === propertyId)
        if (prop) {
          setSubjectInput(`Imóvel selecionado: ${prop.title} (${prop.code})`)
        }
      }
      return next
    })
  }

  const appendContactEmail = (email: string) => {
    setToInput((prev) => {
      const current = prev
        .split(/[,;\n]+/)
        .map((v) => v.trim())
        .filter(Boolean)
      if (current.some((e) => e.toLowerCase() === email.toLowerCase())) return prev
      return [...current, email].join(', ')
    })
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) return
    if (!toInput.trim()) {
      toast.warning('Informe o e-mail do destinatário.')
      return
    }
    if (!subjectInput.trim()) {
      toast.warning('Informe o assunto do e-mail.')
      return
    }
    if (!messageInput.trim()) {
      toast.warning('Escreva uma mensagem antes de enviar.')
      return
    }

    setSending(true)
    try {
      const sent = await masterEmailService.send(
        {
          to: toInput.trim(),
          subject: subjectInput.trim(),
          message: messageInput.trim(),
          fromEmail: fromOverride.trim() || undefined,
          replyTo: replyToOverride.trim() || undefined,
          propertyIds: selectedPropertyIds,
          inReplyToId: inReplyTo?.id ?? null,
        },
        session,
      )
      toast.success(`E-mail enviado com sucesso para ${sent.toEmails.join(', ')}!`)
      setComposeOpen(false)
      setTab('sent')
      setSelectedId(sent.id)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar o e-mail.')
      reload()
    } finally {
      setSending(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await masterEmailService.remove(deleting.id)
      toast.success('E-mail excluído.')
      if (selectedId === deleting.id) setSelectedId(null)
      setDeleting(null)
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível excluir o e-mail.')
    } finally {
      setDeleteBusy(false)
    }
  }

  const handleSaveResendSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingConfig(true)
    try {
      const current = settingsService.get()
      await settingsService.save({
        ...current,
        resendFromEmail: configFrom.trim(),
        resendReplyTo: configReplyTo.trim(),
      })
      toast.success('Remetente padrão do Resend salvo.')
      reloadStatus()
      setConfigOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar.')
    } finally {
      setSavingConfig(false)
    }
  }

  const copyWebhookUrl = async () => {
    if (!statusInfo?.webhookUrl) return
    try {
      await navigator.clipboard.writeText(statusInfo.webhookUrl)
      setCopiedWebhook(true)
      toast.success('URL do webhook copiada!')
      window.setTimeout(() => setCopiedWebhook(false), 2500)
    } catch {
      toast.error('Não foi possível copiar automaticamente.')
    }
  }

  if (error) return <ErrorState message={error} onRetry={reload} />

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Gestão · Resend"
        title="Central de E-mails"
        subtitle="Envie imóveis selecionados em formato profissional via Resend e acompanhe respostas na sua caixa de entrada."
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Settings className="h-4 w-4" />}
              onClick={() => {
                setConfigFrom(statusInfo?.defaultFrom || settingsService.get().resendFromEmail || '')
                setConfigReplyTo(statusInfo?.defaultReplyTo || settingsService.get().resendReplyTo || '')
                setConfigOpen(true)
              }}
            >
              Configurar Resend
            </Button>
            <Button
              variant="outline"
              loading={syncing}
              leftIcon={<RefreshCw className={cn('h-4 w-4', syncing && 'animate-spin')} />}
              onClick={() => void handleSyncInbound()}
            >
              Sincronizar recebidos
            </Button>
            <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openNewCompose}>
              Novo e-mail
            </Button>
          </>
        }
      />

      {/* Aviso de status do Resend */}
      {statusInfo && !statusInfo.configured && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3.5 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <TriangleExclamationPoint className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Falta conectar sua chave API do Resend (`RESEND_API_KEY`)</p>
              <p className="mt-0.5 text-xs text-amber-900/85">
                Configure o secret <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">RESEND_API_KEY</code> no Supabase Edge Functions para começar a enviar e receber e-mails reais.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setConfigOpen(true)}>
            Ver instruções
          </Button>
        </div>
      )}

      {statusInfo?.configured && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-2.5 text-xs text-emerald-950">
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Resend conectado · Remetente padrão: <span className="font-mono text-emerald-800">{statusInfo.defaultFrom}</span>
          </span>
          <span className="text-[11px] text-emerald-800/80">
            {statusInfo.webhookSecretConfigured
              ? 'Recebimento automático (webhook) ativo'
              : 'Recebimento via botão "Sincronizar recebidos" (ou ative o webhook em Configurar Resend)'}
          </span>
        </div>
      )}

      {/* Abas e busca */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={tab}
          onChange={(id) => setTab(id as typeof tab)}
          items={[
            { id: 'inbox', label: 'Caixa de entrada', icon: <Inbox className="h-4 w-4" />, count: unreadCount > 0 ? unreadCount : inboxCount },
            { id: 'sent', label: 'Enviados', icon: <Send className="h-4 w-4" />, count: sentCount },
            { id: 'all', label: 'Todos', icon: <Mail className="h-4 w-4" />, count: (emails ?? []).length },
          ]}
        />
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por e-mail, assunto ou código..."
            className="field-input pl-10"
            aria-label="Buscar e-mails"
          />
        </div>
      </div>

      {/* Layout principal: lista + visualizador */}
      {loading && !emails ? (
        <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
          <Skeleton className="h-[520px] w-full rounded-2xl" />
          <Skeleton className="h-[520px] w-full rounded-2xl" />
        </div>
      ) : filteredEmails.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Mail className="h-7 w-7" />}
            title={
              tab === 'inbox'
                ? 'Nenhum e-mail recebido ainda'
                : tab === 'sent'
                  ? 'Nenhum e-mail enviado ainda'
                  : 'Nenhum e-mail encontrado'
            }
            description={
              tab === 'inbox'
                ? 'Quando alguém responder ou enviar e-mail para o seu domínio no Resend, a mensagem aparecerá aqui. Você também pode clicar em "Sincronizar recebidos".'
                : 'Clique em "Novo e-mail" para selecionar imóveis e enviar uma ficha completa para seus clientes.'
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {tab === 'inbox' && (
                  <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={() => void handleSyncInbound()} loading={syncing}>
                    Sincronizar recebidos
                  </Button>
                )}
                <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} onClick={openNewCompose}>
                  Novo e-mail com imóveis
                </Button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
          {/* Lista de e-mails */}
          <section className="card flex max-h-[680px] flex-col overflow-hidden">
            <div className="border-b border-line bg-slate-50/70 px-4 py-3 text-xs font-semibold text-slate-500">
              {filteredEmails.length} {filteredEmails.length === 1 ? 'mensagem' : 'mensagens'}
            </div>
            <ul className="divide-y divide-line overflow-y-auto">
              {filteredEmails.map((item) => {
                const isSelected = selectedEmail?.id === item.id
                const isUnread = item.direction === 'inbound' && !item.isRead
                const statusMeta = STATUS_META[item.status] ?? STATUS_META.sent
                const counterparty =
                  item.direction === 'inbound'
                    ? item.fromEmail
                    : `Para: ${item.toEmails.join(', ')}`

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => void handleSelectEmail(item)}
                      className={cn(
                        'w-full px-4 py-3.5 text-left transition',
                        isSelected
                          ? 'bg-navy-50/90 ring-1 ring-inset ring-navy-200'
                          : isUnread
                            ? 'bg-accent-50/40 hover:bg-accent-50/70'
                            : 'bg-white hover:bg-slate-50',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {isUnread && <span className="h-2 w-2 shrink-0 rounded-full bg-accent-500" title="Não lido" />}
                          <span className={cn('truncate text-xs', isUnread ? 'font-bold text-navy-900' : 'font-semibold text-slate-700')}>
                            {counterparty}
                          </span>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-400">{formatRelative(item.createdAt)}</span>
                      </div>
                      <p className={cn('mt-1 truncate text-sm', isUnread ? 'font-bold text-navy-950' : 'font-semibold text-navy-900')}>
                        {item.subject || '(Sem assunto)'}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                        {item.bodyText || 'Clique para visualizar o conteúdo do e-mail.'}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                        {item.propertySnapshots.length > 0 && (
                          <Badge tone="orange">
                            <House className="h-3 w-3" />
                            {item.propertySnapshots.length} {item.propertySnapshots.length === 1 ? 'imóvel' : 'imóveis'}
                          </Badge>
                        )}
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          {/* Leitor de e-mail */}
          <section className="card flex min-h-[520px] flex-col overflow-hidden">
            {selectedEmail ? (
              <>
                <div className="border-b border-line bg-slate-50/60 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={STATUS_META[selectedEmail.status]?.tone ?? 'slate'}>
                          {STATUS_META[selectedEmail.status]?.label ?? selectedEmail.status}
                        </Badge>
                        <Badge tone={selectedEmail.direction === 'inbound' ? 'purple' : 'navy'}>
                          {selectedEmail.direction === 'inbound' ? 'Recebido' : 'Enviado'}
                        </Badge>
                        <span className="text-xs text-slate-500">{formatDateTime(selectedEmail.createdAt)}</span>
                      </div>
                      <h2 className="mt-2 font-display text-lg font-extrabold text-navy-900 sm:text-xl">
                        {selectedEmail.subject || '(Sem assunto)'}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button variant="accent" size="sm" leftIcon={<Reply className="h-3.5 w-3.5" />} onClick={() => openReplyCompose(selectedEmail)}>
                        Responder
                      </Button>
                      {selectedEmail.direction === 'inbound' && (
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={selectedEmail.isRead ? <Mail className="h-3.5 w-3.5" /> : <MailOpen className="h-3.5 w-3.5" />}
                          onClick={() => void toggleRead(selectedEmail)}
                        >
                          {selectedEmail.isRead ? 'Marcar não lido' : 'Marcar lido'}
                        </Button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleting(selectedEmail)}
                        title="Excluir e-mail"
                        aria-label="Excluir e-mail"
                        className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-line bg-white text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <dl className="mt-3 grid gap-1.5 text-xs text-slate-600">
                    <div className="flex flex-wrap gap-1.5">
                      <dt className="font-semibold text-slate-400">De:</dt>
                      <dd className="font-medium text-navy-900">{selectedEmail.fromEmail}</dd>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <dt className="font-semibold text-slate-400">Para:</dt>
                      <dd className="font-medium text-navy-900">{selectedEmail.toEmails.join(', ') || '—'}</dd>
                    </div>
                    {selectedEmail.replyTo && (
                      <div className="flex flex-wrap gap-1.5">
                        <dt className="font-semibold text-slate-400">Responder para:</dt>
                        <dd className="font-medium text-slate-700">{selectedEmail.replyTo}</dd>
                      </div>
                    )}
                  </dl>

                  {selectedEmail.errorMessage && (
                    <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                      Erro no envio: {selectedEmail.errorMessage}
                    </div>
                  )}
                </div>

                {/* Imóveis vinculados */}
                {selectedEmail.propertySnapshots.length > 0 && (
                  <div className="border-b border-line bg-navy-50/40 px-5 py-4">
                    <p className="mb-2.5 text-[11px] font-bold tracking-wide text-navy-700 uppercase">
                      Imóveis anexados neste e-mail ({selectedEmail.propertySnapshots.length})
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {selectedEmail.propertySnapshots.map((prop) => (
                        <div key={prop.id} className="flex items-center gap-3 rounded-xl border border-line bg-white p-2.5 shadow-xs">
                          <SmartImage
                            src={prop.imageUrl ?? ''}
                            alt={prop.title}
                            className="h-16 w-20 shrink-0 rounded-lg object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-bold text-accent-600">{prop.code}</p>
                            <p className="truncate text-xs font-bold text-navy-900">{prop.title}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {prop.neighborhood}, {prop.city}/{prop.state}
                            </p>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-navy-900">
                                {formatCurrency(prop.price)}
                                {prop.purpose === 'locacao' ? '/mês' : ''}
                              </span>
                              <Link
                                to={`/imovel/${prop.id}`}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-600 hover:underline"
                              >
                                Abrir <ExternalLink className="h-3 w-3" />
                              </Link>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Corpo do e-mail */}
                <div className="flex-1 p-5">
                  {selectedEmail.bodyHtml ? (
                    <iframe
                      title={`Conteúdo do e-mail ${selectedEmail.subject}`}
                      sandbox=""
                      srcDoc={selectedEmail.bodyHtml}
                      className="h-[460px] w-full rounded-xl border border-line bg-white"
                    />
                  ) : (
                    <div className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                      {selectedEmail.bodyText || 'Este e-mail não possui conteúdo em texto.'}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-400">
                Selecione um e-mail na lista para ler.
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal: Novo e-mail / Responder com seletor de imóveis */}
      <Modal
        open={composeOpen}
        onClose={() => !sending && setComposeOpen(false)}
        size="xl"
        title={inReplyTo ? `Responder: ${inReplyTo.subject}` : 'Enviar e-mail com imóveis'}
        description="O e-mail é enviado via Resend em HTML profissional com foto, preço, dados e links diretos de cada imóvel selecionado."
        footer={
          <>
            <Button variant="outline" onClick={() => setComposeOpen(false)} disabled={sending}>
              Cancelar
            </Button>
            <Button type="submit" form="master-email-compose-form" variant="accent" loading={sending} leftIcon={<Send className="h-4 w-4" />}>
              Enviar e-mail{selectedPropertyIds.length > 0 ? ` (${selectedPropertyIds.length} ${selectedPropertyIds.length === 1 ? 'imóvel' : 'imóveis'})` : ''}
            </Button>
          </>
        }
      >
        <form id="master-email-compose-form" onSubmit={handleSend} className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Para (e-mail do destinatário)"
                  required
                  value={toInput}
                  onChange={(e) => setToInput(e.target.value)}
                  placeholder="cliente@email.com (separe vários por vírgula)"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mb-0.5 h-10"
                leftIcon={<UserRound className="h-4 w-4" />}
                onClick={() => setContactPickerOpen((v) => !v)}
              >
                Contatos
              </Button>
            </div>

            {contactPickerOpen && (
              <div className="rounded-xl border border-line bg-slate-50 p-3">
                <p className="mb-2 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                  Adicionar corretor ou imobiliária cadastrada
                </p>
                {quickContacts.length === 0 ? (
                  <p className="text-xs text-slate-500">Nenhum contato cadastrado ainda.</p>
                ) : (
                  <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                    {quickContacts.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => appendContactEmail(u.email)}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-medium text-navy-800 transition hover:border-accent-400 hover:bg-accent-50"
                      >
                        <Plus className="h-3 w-3 text-accent-500" />
                        <span>{u.name}</span>
                        <span className="text-[11px] text-slate-400">({u.email})</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Remetente (domínio verificado no Resend)"
              value={fromOverride}
              onChange={(e) => setFromOverride(e.target.value)}
              placeholder="Portal Litorâneo <contato@portallitoraneo.com.br>"
            />
            <Input
              label="Responder para (Reply-To)"
              value={replyToOverride}
              onChange={(e) => setReplyToOverride(e.target.value)}
              placeholder="contato@portallitoraneo.com.br"
            />
          </div>

          <Input
            label="Assunto"
            required
            value={subjectInput}
            onChange={(e) => setSubjectInput(e.target.value)}
            placeholder="Ex.: Oportunidade no litoral — Apartamento frente mar"
          />

          <Textarea
            label="Mensagem"
            required
            rows={4}
            value={messageInput}
            onChange={(e) => setMessageInput(e.target.value)}
            placeholder="Escreva a apresentação para o cliente..."
          />

          {/* Seletor de imóveis */}
          <div className="rounded-2xl border border-line bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-navy-900">Selecionar imóveis para incluir no e-mail</p>
                <p className="text-xs text-slate-500">
                  Os imóveis escolhidos vão com foto, preço, características e botões para abrir o anúncio e WhatsApp (dados privados do proprietário nunca são enviados).
                </p>
              </div>
              {selectedPropertyIds.length > 0 && (
                <Badge tone="orange">
                  {selectedPropertyIds.length} selecionado{selectedPropertyIds.length === 1 ? '' : 's'}
                </Badge>
              )}
            </div>

            {selectedProperties.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {selectedProperties.map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-accent-200 bg-accent-50 px-2.5 py-1 text-xs font-semibold text-navy-900"
                  >
                    <House className="h-3.5 w-3.5 text-accent-600" />
                    <span className="font-mono text-[11px] font-bold text-accent-700">{p.code}</span>
                    <span className="max-w-[180px] truncate">{p.title}</span>
                    <button
                      type="button"
                      onClick={() => togglePropertySelection(p.id)}
                      aria-label={`Remover imóvel ${p.code}`}
                      className="rounded-full p-0.5 text-slate-500 hover:bg-accent-200/60 hover:text-navy-900"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={propertySearch}
                onChange={(e) => setPropertySearch(e.target.value)}
                placeholder="Buscar imóvel por código, título, bairro ou cidade..."
                className="field-input bg-white pl-9 text-xs"
              />
            </div>

            <div className="mt-3 grid max-h-60 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredProperties.length === 0 ? (
                <p className="col-span-2 py-4 text-center text-xs text-slate-500">Nenhum imóvel encontrado para esta busca.</p>
              ) : (
                filteredProperties.map((p) => {
                  const checked = selectedPropertyIds.includes(p.id)
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePropertySelection(p.id)}
                      className={cn(
                        'flex items-center gap-3 rounded-xl border p-2.5 text-left transition',
                        checked
                          ? 'border-accent-500 bg-accent-50/70 ring-2 ring-accent-500/15'
                          : 'border-line bg-white hover:border-navy-300',
                      )}
                    >
                      <SmartImage src={p.images[0] ?? ''} alt={p.title} className="h-14 w-16 shrink-0 rounded-lg object-cover" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[11px] font-bold text-accent-600">{p.code}</span>
                          <span className="text-[10px] font-semibold text-slate-400">{PROPERTY_PURPOSE_LABELS[p.purpose]}</span>
                        </div>
                        <p className="truncate text-xs font-bold text-navy-900">{p.title}</p>
                        <p className="truncate text-[11px] text-slate-500">
                          {p.neighborhood}, {p.city}/{p.state}
                        </p>
                        <p className="mt-0.5 text-xs font-extrabold text-navy-900">
                          {formatCurrency(p.price)}
                          {p.area > 0 && <span className="ml-1.5 font-normal text-slate-400">· {formatArea(p.area)}</span>}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border',
                          checked ? 'border-accent-500 bg-accent-500 text-white' : 'border-slate-300 bg-white',
                        )}
                      >
                        {checked && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal: Configurar Resend */}
      <Modal
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        size="lg"
        title="Configuração do Resend (Envio e Recebimento)"
        description="Configure seu remetente verificado e o webhook do Resend para receber respostas automaticamente aqui."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfigOpen(false)} disabled={savingConfig}>
              Fechar
            </Button>
            <Button type="submit" form="resend-config-form" variant="accent" loading={savingConfig}>
              Salvar remetente padrão
            </Button>
          </>
        }
      >
        <form id="resend-config-form" onSubmit={handleSaveResendSettings} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-slate-50 p-3.5 text-xs">
              <p className="font-bold text-navy-900">Status da API Resend</p>
              <div className="mt-1.5">
                <Badge tone={statusInfo?.configured ? 'green' : 'amber'}>
                  {statusInfo?.configured ? 'RESEND_API_KEY ativa' : 'RESEND_API_KEY pendente'}
                </Badge>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-slate-50 p-3.5 text-xs">
              <p className="font-bold text-navy-900">Webhook de Recebimento</p>
              <div className="mt-1.5">
                <Badge tone={statusInfo?.webhookSecretConfigured ? 'green' : 'slate'}>
                  {statusInfo?.webhookSecretConfigured ? 'RESEND_WEBHOOK_SECRET ativo' : 'Opcional (use Sincronizar ou configure)'}
                </Badge>
              </div>
            </div>
          </div>

          <Input
            label="Remetente padrão (From)"
            required
            value={configFrom}
            onChange={(e) => setConfigFrom(e.target.value)}
            placeholder="Portal Litorâneo <contato@portallitoraneo.com.br>"
            hint="Use um endereço do domínio verificado na sua conta do Resend."
          />

          <Input
            label="Responder para (Reply-To)"
            required
            value={configReplyTo}
            onChange={(e) => setConfigReplyTo(e.target.value)}
            placeholder="contato@portallitoraneo.com.br"
            hint="Endereço que receberá as respostas dos clientes (no domínio com Receiving ativo no Resend)."
          />

          {statusInfo?.webhookUrl && (
            <div className="rounded-xl border border-line bg-navy-50/50 p-4 text-xs">
              <p className="font-bold text-navy-900">URL do Webhook no Resend (Recebimento em tempo real)</p>
              <p className="mt-1 text-slate-600">
                No painel do Resend → <strong>Webhooks → Add Webhook</strong>, cole esta URL, marque o evento{' '}
                <code className="rounded bg-white px-1 py-0.5 font-mono text-navy-900">email.received</code> (e opcionalmente{' '}
                <code className="rounded bg-white px-1 py-0.5 font-mono text-navy-900">email.delivered</code> /{' '}
                <code className="rounded bg-white px-1 py-0.5 font-mono text-navy-900">email.bounced</code>) e salve o Signing Secret como{' '}
                <code className="rounded bg-white px-1 py-0.5 font-mono text-navy-900">RESEND_WEBHOOK_SECRET</code> no Supabase.
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <input readOnly value={statusInfo.webhookUrl} className="field-input bg-white font-mono text-[11px]" />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={copiedWebhook ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  onClick={() => void copyWebhookUrl()}
                >
                  {copiedWebhook ? 'Copiado' : 'Copiar'}
                </Button>
              </div>
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={deleteBusy}
        title="Excluir e-mail"
        message={`Deseja excluir o e-mail "${deleting?.subject ?? ''}" do histórico da central?`}
        confirmLabel="Excluir e-mail"
      />
    </div>
  )
}
