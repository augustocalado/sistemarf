import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { UnreadAdminMessagesPopup } from '@/components/ui/UnreadAdminMessagesPopup'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { cn } from '@/utils/cn'
import { applySeoMeta } from '@/utils/seo'

export function AppLayout() {
  const [collapsed, setCollapsed] = useLocalStorage('sistemafr:sidebar-collapsed', false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    setMobileOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [location.pathname])

  useEffect(() => {
    return applySeoMeta({
      title: 'Painel de Gestão | Portal Litorâneo',
      description: 'Área restrita de administração do Portal Litorâneo.',
      robots: 'noindex, nofollow',
    })
  }, [location.pathname])

  return (
    <div className="min-h-screen overflow-x-clip bg-surface">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onToggleCollapse={() => setCollapsed((v) => !v)}
      />
      <div className={cn('flex min-h-screen min-w-0 flex-col transition-[padding] duration-200', collapsed ? 'lg:pl-[78px]' : 'lg:pl-[268px]')}>
        <Header collapsed={collapsed} onOpenMobileNav={() => setMobileOpen(true)} onToggleCollapse={() => setCollapsed((v) => !v)} />
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full min-w-0 max-w-[1440px] animate-fade-in">
            <Outlet />
          </div>
        </main>
        <footer className="border-t border-line px-4 py-4 text-center text-[11px] text-slate-400 sm:px-6">
          © 2026 Portal Litorâneo — Seu novo imóvel, pertinho de você! · Sistema desenvolvido por{' '}
          <a
            href="https://arcdigital.com.br"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-navy-700 transition hover:text-accent-600 hover:underline"
          >
            arcdigital.com.br
          </a>
        </footer>
      </div>
      <UnreadAdminMessagesPopup />
    </div>
  )
}
