import { useEffect, useState } from 'react'
import { Menu, PanelLeftClose, PanelLeftOpen, Search, Sparkles } from 'lucide-react'
import { NotificationsMenu, QuickSearch, UserMenu } from './HeaderMenus'
import { env } from '@/config/env'

interface HeaderProps {
  collapsed: boolean
  onOpenMobileNav: () => void
  onToggleCollapse: () => void
}

export function Header({ collapsed, onOpenMobileNav, onToggleCollapse }: HeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false)

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-white/90 px-4 backdrop-blur-md sm:gap-3 sm:px-6">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-navy-800 transition hover:bg-navy-50 lg:hidden"
          aria-label="Abrir menu de navegação"
        >
          <Menu className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden h-10 w-10 items-center justify-center rounded-xl text-navy-700 transition hover:bg-navy-50 lg:inline-flex"
          aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          title={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
        >
          {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
        </button>

        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="group hidden h-10 w-full max-w-sm items-center gap-2.5 rounded-xl border border-line bg-slate-50/80 px-3.5 text-left text-sm text-slate-400 transition hover:border-navy-200 hover:bg-white md:flex"
        >
          <Search className="h-4 w-4 text-slate-400" />
          <span className="flex-1 truncate">Pesquisar imóveis, páginas...</span>
          <kbd className="rounded-md border border-line bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">Ctrl K</kbd>
        </button>
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-navy-700 transition hover:bg-navy-50 md:hidden"
          aria-label="Abrir pesquisa rápida"
        >
          <Search className="h-5 w-5" />
        </button>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {env.isDemo && (
            <span className="mr-1 hidden items-center gap-1.5 rounded-full bg-accent-50 px-3 py-1.5 text-[11px] font-bold text-accent-700 ring-1 ring-accent-200 ring-inset xl:inline-flex">
              <Sparkles className="h-3.5 w-3.5" />
              Ambiente local
            </span>
          )}
          <NotificationsMenu />
          <span className="mx-1 hidden h-7 w-px bg-line sm:block" />
          <UserMenu />
        </div>
      </header>
      <QuickSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  )
}
