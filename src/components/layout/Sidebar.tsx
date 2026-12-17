import { NavLink } from 'react-router-dom'
import { PanelLeftClose, PanelLeftOpen, Sparkles, X } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { NAVIGATION } from '@/config/navigation'
import { can } from '@/config/permissions'
import { useAuth } from '@/contexts/AuthContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { cn } from '@/utils/cn'
import { env, isR2Active, isSupabaseActive } from '@/config/env'

interface SidebarProps {
  collapsed: boolean
  mobileOpen: boolean
  onCloseMobile: () => void
  onToggleCollapse: () => void
}

function SidebarContent({ collapsed, onToggleCollapse, onNavigate }: { collapsed: boolean; onToggleCollapse?: () => void; onNavigate?: () => void }) {
  const { session } = useAuth()
  const { data: adminMessages } = useQuery(
    () => (session && session.role !== 'master' ? repositories.adminMessages.listForUser(session.userId) : Promise.resolve([])),
    [session?.userId, session?.role],
  )
  if (!session) return null
  const unreadMessagesCount = (adminMessages ?? []).filter((m) => !m.readBy.includes(session.userId)).length
  const sections = NAVIGATION[session.role]
    .map((section) => ({ ...section, items: section.items.filter((item) => can(session.role, item.permission)) }))
    .filter((section) => section.items.length > 0)

  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-20 shrink-0 items-center border-b border-white/10 px-4 py-2', collapsed ? 'justify-center' : 'justify-between')}>
        <Logo onDark compact={collapsed} size="sm" to="/" />
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden rounded-lg p-2 text-navy-200 transition hover:bg-white/10 hover:text-white lg:inline-flex"
            aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            title={collapsed ? 'Expandir menu' : 'Recolher menu'}
          >
            {collapsed ? <PanelLeftOpen className="h-4.5 w-4.5" /> : <PanelLeftClose className="h-4.5 w-4.5" />}
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5" aria-label="Menu principal">
        {sections.map((section) => (
          <div key={section.title}>
            {!collapsed && <p className="mb-1.5 px-3 text-[10px] font-bold tracking-[0.16em] text-navy-300/80 uppercase">{section.title}</p>}
            {collapsed && <div className="mx-auto mb-2 h-px w-6 bg-white/10" />}
            <ul className="space-y-0.5">
              {section.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                        collapsed && 'justify-center px-0',
                        isActive ? 'bg-white/10 text-white' : 'text-navy-100/80 hover:bg-white/[0.06] hover:text-white',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute top-1/2 left-0 h-5 w-1 -translate-y-1/2 rounded-r-full bg-accent-500" />}
                        <item.icon className={cn('h-[18px] w-[18px] shrink-0', isActive ? 'text-accent-400' : 'text-navy-200/80 group-hover:text-white')} />
                        {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
                        {!collapsed && item.to.endsWith('/mensagens') && unreadMessagesCount > 0 && (
                          <span className="rounded-full bg-accent-500 px-1.5 py-0.5 text-[10px] leading-none font-bold text-white">
                            {unreadMessagesCount}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-white/10 p-3">
        {env.isDemo ? (
          collapsed ? (
            <div className="flex justify-center py-1" title="Modo demonstração local">
              <Sparkles className="h-4.5 w-4.5 text-accent-400" />
            </div>
          ) : (
            <div className="rounded-xl bg-white/[0.06] p-3.5">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-500" />
                </span>
                <p className="text-xs font-bold text-white">Ambiente local</p>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-navy-200/80">
                Executando em modo de desenvolvimento local.
              </p>
            </div>
          )
        ) : collapsed ? (
          <div className="flex justify-center py-1" title="Conectado na nuvem (Supabase)">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </div>
        ) : (
          <div className="rounded-xl bg-white/[0.06] p-3.5">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <p className="text-xs font-bold text-white">
                {isSupabaseActive() ? 'Sistema conectado' : 'Ambiente de produção'}
              </p>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-navy-200/80">
              {isR2Active()
                ? 'Banco Supabase (RLS) e arquivos Cloudflare R2 ativos.'
                : 'Banco de dados Supabase conectado com segurança RLS.'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export function Sidebar({ collapsed, mobileOpen, onCloseMobile, onToggleCollapse }: SidebarProps) {
  return (
    <>
      {/* Desktop */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden flex-col bg-navy-900 transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[78px]' : 'w-[268px]',
        )}
      >
        <SidebarContent collapsed={collapsed} onToggleCollapse={onToggleCollapse} />
      </aside>

      {/* Mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 animate-fade-in bg-navy-950/60 backdrop-blur-[2px]" onClick={onCloseMobile} />
          <aside className="absolute inset-y-0 left-0 flex w-[280px] animate-slide-right flex-col bg-navy-900 shadow-pop">
            <button
              type="button"
              onClick={onCloseMobile}
              className="absolute top-4 right-3 z-10 rounded-lg p-1.5 text-navy-200 transition hover:bg-white/10 hover:text-white"
              aria-label="Fechar menu"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent collapsed={false} onNavigate={onCloseMobile} />
          </aside>
        </div>
      )}
    </>
  )
}
