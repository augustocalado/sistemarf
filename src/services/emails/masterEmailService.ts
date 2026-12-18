import { env, isSupabaseActive } from '@/config/env'
import { getSupabaseClient } from '@/lib/supabase'
import { repositories } from '@/repositories'
import { auditService } from '@/services/audit/auditService'
import { settingsService } from '@/services/settings/settingsService'
import type { EmailPropertySnapshot, MasterEmail, Session } from '@/types'
import { uid } from '@/utils/id'
import { buildPublicPropertyPath } from '@/utils/slug'

const DEMO_STORAGE_KEY = `${env.storagePrefix}:master_emails:v1`

export interface MasterEmailStatusInfo {
  configured: boolean
  defaultFrom: string
  defaultReplyTo: string
  webhookUrl: string
  webhookSecretConfigured: boolean
}

export interface SendMasterEmailInput {
  to: string
  subject: string
  message: string
  fromEmail?: string
  replyTo?: string
  propertyIds?: string[]
  inReplyToId?: string | null
}

type Row = Record<string, unknown>

function mapRow(r: Row): MasterEmail {
  const rawSnaps = Array.isArray(r.property_snapshots) ? (r.property_snapshots as EmailPropertySnapshot[]) : []
  return {
    id: String(r.id),
    direction: (r.direction as MasterEmail['direction']) ?? 'outbound',
    status: (r.status as MasterEmail['status']) ?? 'sent',
    resendEmailId: r.resend_email_id ? String(r.resend_email_id) : null,
    fromEmail: String(r.from_email ?? ''),
    toEmails: Array.isArray(r.to_emails) ? r.to_emails.map(String) : [],
    replyTo: r.reply_to ? String(r.reply_to) : null,
    subject: String(r.subject ?? ''),
    bodyText: String(r.body_text ?? ''),
    bodyHtml: String(r.body_html ?? ''),
    propertyIds: Array.isArray(r.property_ids) ? r.property_ids.map(String) : [],
    propertySnapshots: rawSnaps,
    inReplyToId: r.in_reply_to_id ? String(r.in_reply_to_id) : null,
    messageId: r.message_id ? String(r.message_id) : null,
    isRead: Boolean(r.is_read),
    errorMessage: r.error_message ? String(r.error_message) : null,
    createdByUserId: r.created_by_user_id ? String(r.created_by_user_id) : null,
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

function loadDemoEmails(): MasterEmail[] {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as MasterEmail[]) : []
  } catch {
    return []
  }
}

function saveDemoEmails(items: MasterEmail[]): void {
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(items))
  } catch {
    // ignore storage errors
  }
}

async function callMasterEmailFunction<T>(body: Record<string, unknown>): Promise<T> {
  const sb = getSupabaseClient()
  const { data: sessionData } = await sb.auth.getSession()
  const accessToken = sessionData.session?.access_token
  if (!accessToken) {
    throw new Error('Sessão expirada. Faça login novamente.')
  }

  const response = await fetch(`${env.supabaseUrl}/functions/v1/master-email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.supabaseAnonKey,
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  })

  const parsed = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok) {
    throw new Error(String(parsed.error || parsed.message || `Erro na central de e-mails (HTTP ${response.status}).`))
  }
  return parsed as T
}

export const masterEmailService = {
  async getStatus(): Promise<MasterEmailStatusInfo> {
    const settings = settingsService.get()
    if (!isSupabaseActive()) {
      return {
        configured: false,
        defaultFrom: settings.resendFromEmail || `${settings.platformName} <${settings.supportEmail}>`,
        defaultReplyTo: settings.resendReplyTo || settings.supportEmail,
        webhookUrl: 'Disponível ao ativar o Supabase em produção',
        webhookSecretConfigured: false,
      }
    }
    return callMasterEmailFunction<MasterEmailStatusInfo>({ action: 'status' })
  },

  async list(): Promise<MasterEmail[]> {
    if (!isSupabaseActive()) {
      return loadDemoEmails().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    }
    const sb = getSupabaseClient()
    const { data, error } = await sb
      .from('master_emails')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
    if (error) throw new Error(error.message || 'Não foi possível carregar os e-mails.')
    return (data ?? []).map((r) => mapRow(r as Row))
  },

  async send(input: SendMasterEmailInput, actor: Session): Promise<MasterEmail> {
    if (actor.role !== 'master') {
      throw new Error('Somente o Administrador Master pode enviar e-mails por esta central.')
    }

    if (!isSupabaseActive()) {
      const settings = settingsService.get()
      const baseUrl = (settings.canonicalBaseUrl || window.location.origin).replace(/\/+$/, '')
      const allProps = await repositories.properties.listAll()
      const selected = allProps.filter((p) => (input.propertyIds ?? []).includes(p.id))
      const snapshots: EmailPropertySnapshot[] = selected.map((p) => ({
        id: p.id,
        code: p.code,
        title: p.title,
        price: p.price,
        purpose: p.purpose,
        area: p.area,
        bedrooms: p.bedrooms,
        suites: p.suites,
        parking: p.parking,
        city: p.city,
        neighborhood: p.neighborhood,
        state: p.state,
        imageUrl: p.images[0] ?? null,
        publicUrl: `${baseUrl}${buildPublicPropertyPath(p)}`,
        whatsappPhone: p.advertiserWhatsapp,
      }))
      const toEmails = input.to
        .split(/[,;\n]+/)
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean)
      const created: MasterEmail = {
        id: uid('mail'),
        direction: 'outbound',
        status: 'sent',
        resendEmailId: null,
        fromEmail: input.fromEmail?.trim() || settings.resendFromEmail || `${settings.platformName} <${settings.supportEmail}>`,
        toEmails,
        replyTo: input.replyTo?.trim() || settings.resendReplyTo || settings.supportEmail,
        subject: input.subject.trim(),
        bodyText: input.message.trim(),
        bodyHtml: '',
        propertyIds: snapshots.map((s) => s.id),
        propertySnapshots: snapshots,
        inReplyToId: input.inReplyToId ?? null,
        isRead: true,
        createdByUserId: actor.userId,
        createdAt: new Date().toISOString(),
      }
      saveDemoEmails([created, ...loadDemoEmails()])
      await auditService.log(actor, 'email.send', 'master_emails', `Enviou e-mail (demo) para ${toEmails.join(', ')}: ${created.subject}`, created.id)
      return created
    }

    const res = await callMasterEmailFunction<{ ok: boolean; email?: Row }>({
      action: 'send',
      to: input.to,
      subject: input.subject,
      message: input.message,
      fromEmail: input.fromEmail,
      replyTo: input.replyTo,
      propertyIds: input.propertyIds ?? [],
      inReplyToId: input.inReplyToId ?? null,
    })

    const saved = res.email
      ? mapRow(res.email)
      : ({
          id: uid('mail'),
          direction: 'outbound',
          status: 'sent',
          fromEmail: input.fromEmail || '',
          toEmails: [input.to],
          subject: input.subject,
          bodyText: input.message,
          bodyHtml: '',
          propertyIds: input.propertyIds ?? [],
          propertySnapshots: [],
          isRead: true,
          createdAt: new Date().toISOString(),
        } as MasterEmail)

    await auditService
      .log(
        actor,
        'email.send',
        'master_emails',
        `Enviou e-mail via Resend para ${saved.toEmails.join(', ')}${saved.propertyIds.length > 0 ? ` com ${saved.propertyIds.length} imóvel(is)` : ''}: ${saved.subject}`,
        saved.id,
      )
      .catch(() => undefined)

    return saved
  },

  async syncInbound(): Promise<{ syncedCount: number; totalChecked: number }> {
    if (!isSupabaseActive()) {
      return { syncedCount: 0, totalChecked: 0 }
    }
    return callMasterEmailFunction<{ syncedCount: number; totalChecked: number }>({
      action: 'sync_inbound',
    })
  },

  async setRead(id: string, isRead: boolean): Promise<void> {
    if (!isSupabaseActive()) {
      const next = loadDemoEmails().map((m) => (m.id === id ? { ...m, isRead } : m))
      saveDemoEmails(next)
      return
    }
    const sb = getSupabaseClient()
    const { error } = await sb.from('master_emails').update({ is_read: isRead }).eq('id', id)
    if (error) throw new Error(error.message || 'Não foi possível atualizar o status de leitura.')
  },

  async remove(id: string): Promise<void> {
    if (!isSupabaseActive()) {
      saveDemoEmails(loadDemoEmails().filter((m) => m.id !== id))
      return
    }
    const sb = getSupabaseClient()
    const { error } = await sb.from('master_emails').delete().eq('id', id)
    if (error) throw new Error(error.message || 'Não foi possível excluir o e-mail.')
  },
}
