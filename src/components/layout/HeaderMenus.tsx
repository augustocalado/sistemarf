import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  Camera,
  CheckCheck,
  ChevronDown,
  CircleCheckBig,
  Command,
  House,
  Info,
  Layers,
  LogOut,
  Search,
  Trash2,
  TriangleExclamationPoint,
  User as UserIcon,
  Wallet,
} from 'lucide-react'
import { Avatar, SmartImage } from '@/components/ui/Misc'
import { EmptyState, Spinner } from '@/components/ui/Feedback'
import { NAVIGATION } from '@/config/navigation'
import { ROLE_LABELS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDebounce } from '@/hooks/useDebounce'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { companyService } from '@/services/companies/companyService'
import { developmentService } from '@/services/developments/developmentService'
import { propertyService } from '@/services/properties/propertyService'
import { storageService } from '@/services/storage/storageService'
import { userService } from '@/services/users/userService'
import type { Role } from '@/types'
import { cn } from '@/utils/cn'
import { formatCurrency, formatRelative } from '@/utils/format'
import { formatFileSize } from '@/utils/images'

/* ------------------------------------------------------------------ */
/* Hook: fechar ao clicar fora                                         */
/* ------------------------------------------------------------------ */

function useClickOutside<T extends HTMLElement>(onOutside: () => void) {
  const ref = useRef<T | null>(null)
  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onOutside()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onOutside])
  return ref
}

/* ------------------------------------------------------------------ */
/* Notificações                                                        */
/* ------------------------------------------------------------------ */

export function NotificationsMenu() {
  const { session } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false))

  const { data: notifications, loading } = useQuery(
    () => (session ? repositories.notifications.listFor(session.role, session.userId) : Promise.resolve([])),
    [session?.userId, session?.role],
  )

  if (!session) return null
  const unread = (notifications ?? []).filter((n) => !n.readBy.includes(session.userId)).length

  const handleOpen = async (id: string, href?: string) => {
    await repositories.notifications.markRead(id, session.userId)
    setOpen(false)
    if (href) navigate(href)
  }

  const handleMarkAll = async () => {
    await repositories.notifications.markAllRead(session.role, session.userId)
    toast.success('Todas as notificações foram marcadas como lidas.')
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-navy-700 transition hover:bg-navy-50"
        aria-label={`Notificações${unread ? ` (${unread} não lidas)` : ''}`}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] animate-slide-up overflow-hidden rounded-2xl border border-line bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-bold text-navy-900">Notificações</p>
            <button
              type="button"
              onClick={() => void handleMarkAll()}
              disabled={unread === 0}
              className="inline-flex items-center gap-1 text-xs font-semibold text-navy-600 transition hover:text-navy-900 disabled:opacity-40"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Marcar todas como lidas
            </button>
          </div>
          <div className="max-h-[380px] overflow-y-auto">
            {loading && !notifications ? (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            ) : (notifications ?? []).length === 0 ? (
              <EmptyState title="Tudo em dia" description="Você não tem notificações no momento." className="py-10" />
            ) : (
              <ul className="divide-y divide-line/70">
                {(notifications ?? []).map((n) => {
                  const isUnread = !n.readBy.includes(session.userId)
                  const Icon = n.type === 'success' ? CircleCheckBig : n.type === 'warning' ? TriangleExclamationPoint : Info
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => void handleOpen(n.id, n.href)}
                        className={cn('flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-navy-50/50', isUnread && 'bg-accent-50/40')}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                            n.type === 'success' ? 'bg-emerald-50 text-emerald-600' : n.type === 'warning' ? 'bg-accent-50 text-accent-600' : 'bg-navy-50 text-navy-700',
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-[13px] font-semibold text-navy-900">{n.title}</span>
                            {isUnread && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-500" />}
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{n.message}</span>
                          <span className="mt-1 block text-[11px] font-medium text-slate-400">{formatRelative(n.createdAt)}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Menu do usuário                                                     */
/* ------------------------------------------------------------------ */

const PROFILE_ROUTES: Record<Role, { profile: string; subscription: string }> = {
  master: { profile: '/master/configuracoes', subscription: '/master/assinaturas' },
  admin: { profile: '', subscription: '' },
  broker: { profile: '/corretor/perfil', subscription: '/corretor/assinatura' },
  company: { profile: '/imobiliaria/perfil', subscription: '/imobiliaria/assinatura' },
}

export function UserMenu() {
  const { session, user, logout, refreshUser } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false))

  if (!session) return null
  const routes = PROFILE_ROUTES[session.role]

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return
    setUploadingPhoto(true)
    try {
      const previousAvatar = user?.avatarUrl
      const res = await storageService.uploadImage(file, {
        folder: session.role === 'company' ? 'companies' : 'avatars',
        maxDimension: 400,
        maxBytes: 45_000,
        ownerId: session.userId,
      })
      await userService.updateProfile(session.userId, { avatarUrl: res.url }, session)
      if (session.role === 'company' && session.companyId) {
        await companyService.update(session.companyId, { logoUrl: res.url }, session).catch(() => undefined)
      }
      if (previousAvatar && previousAvatar !== res.url) {
        void storageService.deleteFile(previousAvatar)
      }
      await refreshUser()
      toast.success(`Foto de perfil atualizada (${formatFileSize(res.compressedBytes)}).`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar a foto.')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleRemovePhoto = async () => {
    setUploadingPhoto(true)
    try {
      const previousAvatar = user?.avatarUrl
      await userService.updateProfile(session.userId, { avatarUrl: '' }, session)
      if (session.role === 'company' && session.companyId) {
        await companyService.update(session.companyId, { logoUrl: '' }, session).catch(() => undefined)
      }
      if (previousAvatar) void storageService.deleteFile(previousAvatar)
      await refreshUser()
      toast.info('Foto de perfil removida.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível remover a foto.')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleLogout = async () => {
    setOpen(false)
    await logout()
    toast.info('Você saiu da plataforma. Até breve!')
    navigate('/login')
  }

  return (
    <div className="relative" ref={ref}>
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handlePhotoUpload(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2.5 rounded-xl py-1 pr-2 pl-1 transition hover:bg-navy-50"
        aria-expanded={open}
        aria-label="Menu do usuário"
      >
        <Avatar name={session.name} src={user?.avatarUrl} size="sm" />
        <span className="hidden text-left sm:block">
          <span className="block max-w-[140px] truncate text-[13px] leading-tight font-semibold text-navy-900">{session.name}</span>
          <span className="block text-[11px] leading-tight text-slate-500">{ROLE_LABELS[session.role]}</span>
        </span>
        <ChevronDown className={cn('hidden h-4 w-4 text-slate-400 transition sm:block', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 animate-slide-up overflow-hidden rounded-2xl border border-line bg-white shadow-pop">
          <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => photoInputRef.current?.click()}
              title="Clique para enviar ou trocar sua foto"
              className="group relative shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-accent-500"
            >
              <Avatar name={session.name} src={user?.avatarUrl} size="md" />
              <span className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-navy-900 text-white ring-2 ring-white transition group-hover:bg-accent-500">
                <Camera className="h-3 w-3" />
              </span>
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-navy-900">{session.name}</p>
              <p className="truncate text-xs text-slate-500">{session.email}</p>
            </div>
          </div>
          <div className="p-1.5">
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => photoInputRef.current?.click()}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-navy-800 transition hover:bg-navy-50 disabled:opacity-50"
            >
              <Camera className="h-4 w-4 text-accent-500" />
              {uploadingPhoto ? 'Enviando foto...' : user?.avatarUrl ? 'Trocar foto de perfil' : 'Enviar foto de perfil'}
            </button>
            {user?.avatarUrl && (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => void handleRemovePhoto()}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover foto
              </button>
            )}
            {routes.profile && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  navigate(routes.profile)
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-navy-800 transition hover:bg-navy-50"
              >
                <UserIcon className="h-4 w-4 text-slate-400" />
                Meu perfil
              </button>
            )}
            {routes.subscription && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  navigate(routes.subscription)
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-navy-800 transition hover:bg-navy-50"
              >
                <Wallet className="h-4 w-4 text-slate-400" />
                Assinatura e pagamentos
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                navigate('/')
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-navy-800 transition hover:bg-navy-50"
            >
              <House className="h-4 w-4 text-slate-400" />
              Ver página inicial (Vitrine)
            </button>
          </div>
          <div className="border-t border-line p-1.5">
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              Sair da conta
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Pesquisa rápida (Ctrl + K)                                          */
/* ------------------------------------------------------------------ */

interface QuickResult {
  id: string
  label: string
  hint?: string
  group: 'Páginas' | 'Imóveis' | 'Empreendimentos'
  href: string
  image?: string
}

export function QuickSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const debounced = useDebounce(query, 200)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      window.setTimeout(() => inputRef.current?.focus(), 30)
    }
  }, [open])

  const term = debounced.trim()

  const { data: propertyResults, loading: loadingProperties } = useQuery(
    () =>
      open && term.length >= 2
        ? propertyService.search({ term, pageSize: 5, viewerId: session?.userId }).then((r) => r.data)
        : Promise.resolve([]),
    [open, term, session?.userId],
  )
  const { data: developmentResults } = useQuery(
    () => (open && term.length >= 2 ? developmentService.list({ search: term, pageSize: 3 }).then((r) => r.data) : Promise.resolve([])),
    [open, term],
  )

  const results = useMemo<QuickResult[]>(() => {
    if (!session) return []
    const q = term
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
    const pages: QuickResult[] = NAVIGATION[session.role]
      .flatMap((s) => s.items)
      .filter((item) => !q || `${item.label} ${item.keywords ?? ''}`.toLowerCase().includes(q))
      .slice(0, q ? 4 : 6)
      .map((item) => ({ id: `page-${item.to}`, label: item.label, hint: 'Página', group: 'Páginas', href: item.to }))

    const properties: QuickResult[] = (propertyResults ?? []).map((p) => ({
      id: `prop-${p.id}`,
      label: `${p.code} · ${p.title}`,
      hint: `${p.neighborhood}, ${p.city} — ${formatCurrency(p.price)}`,
      group: 'Imóveis',
      href: `/imovel/${p.id}`,
      image: p.images[0],
    }))
    const developments: QuickResult[] = (developmentResults ?? []).map((d) => ({
      id: `dev-${d.id}`,
      label: d.name,
      hint: `${d.neighborhood}, ${d.city} — ${d.builderName}`,
      group: 'Empreendimentos',
      href: `/empreendimento/${d.id}`,
      image: d.images[0],
    }))
    return [...pages, ...properties, ...developments]
  }, [session, term, propertyResults, developmentResults])

  if (!open) return null

  const go = (href: string) => {
    onClose()
    navigate(href)
  }

  const groups: QuickResult['group'][] = ['Páginas', 'Imóveis', 'Empreendimentos']

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[10vh]" role="dialog" aria-modal="true" aria-label="Pesquisa rápida">
      <button type="button" aria-label="Fechar pesquisa" className="absolute inset-0 animate-fade-in bg-navy-950/55 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-xl animate-slide-up overflow-hidden rounded-2xl border border-line bg-white shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-5 w-5 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) go(results[0].href)
              if (e.key === 'Escape') onClose()
            }}
            placeholder="Buscar imóveis, empreendimentos ou páginas..."
            className="h-14 flex-1 bg-transparent text-[15px] text-navy-900 outline-none placeholder:text-slate-400"
          />
          <kbd className="hidden rounded-md border border-line bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 sm:inline-flex">ESC</kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {term.length === 1 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500">Digite pelo menos 2 caracteres para buscar imóveis.</p>
          ) : results.length === 0 && !loadingProperties ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-semibold text-navy-900">Nenhum resultado para “{term}”</p>
              <p className="mt-1 text-xs text-slate-500">Tente pelo código do imóvel, cidade, bairro ou nome do empreendimento.</p>
            </div>
          ) : (
            groups.map((group) => {
              const items = results.filter((r) => r.group === group)
              if (items.length === 0) return null
              return (
                <div key={group} className="mb-1">
                  <p className="px-3 pt-2 pb-1 text-[10px] font-bold tracking-[0.14em] text-slate-400 uppercase">{group}</p>
                  <ul>
                    {items.map((item, idx) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => go(item.href)}
                          className={cn(
                            'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-navy-50',
                            idx === 0 && group === groups.find((g) => results.some((r) => r.group === g)),
                          )}
                        >
                          {item.image !== undefined ? (
                            <SmartImage src={item.image} alt="" className="h-10 w-14 shrink-0 rounded-lg object-cover" />
                          ) : (
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
                              {group === 'Empreendimentos' ? <Layers className="h-4 w-4" /> : <Search className="h-4 w-4" />}
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-navy-900">{item.label}</span>
                            {item.hint && <span className="block truncate text-xs text-slate-500">{item.hint}</span>}
                          </span>
                          <Command className="hidden h-3.5 w-3.5 text-slate-300 sm:block" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })
          )}
        </div>
        <div className="flex items-center justify-between border-t border-line bg-slate-50/70 px-4 py-2.5 text-[11px] text-slate-500">
          <span>
            Pressione <kbd className="rounded border border-line bg-white px-1 py-0.5 font-semibold">Enter</kbd> para abrir o primeiro resultado
          </span>
          <span>Pesquisa rápida</span>
        </div>
      </div>
    </div>
  )
}
