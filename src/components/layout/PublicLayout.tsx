import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Mail, MapPin, Menu, Phone, ShieldCheck, X } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { LgpdBanner, reopenLgpdBanner } from '@/components/legal/LgpdBanner'
import { PublicBottomNav } from '@/components/pwa/PublicBottomNav'
import { PwaInstallButton } from '@/components/pwa/PwaInstallButton'
import { APP_NAME, APP_SLOGAN, ROLE_HOME } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { settingsService } from '@/services/settings/settingsService'
import { cn } from '@/utils/cn'

const CURRENT_YEAR = new Date().getFullYear()

const PUBLIC_NAV = [
  { to: '/', label: 'Início', end: true },
  { to: '/imoveis', label: 'Imóveis' },
  { to: '/lancamentos', label: 'Lançamentos' },
  { to: '/parceiros', label: 'Parceiros' },
  { to: '/planos', label: 'Planos' },
  { to: '/sobre', label: 'Sobre' },
  { to: '/contato', label: 'Contato' },
]

export function PublicLayout() {
  const { session } = useAuth()
  const { pathname } = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [siteSettings, setSiteSettings] = useState(() => settingsService.get())
  const adminHref = session ? ROLE_HOME[session.role] : '/admin'

  useEffect(() => settingsService.subscribe(() => setSiteSettings(settingsService.get())), [])

  useEffect(() => {
    setMobileMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname])

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-surface pb-16 text-navy-900 lg:pb-0">
      <header className="sticky top-0 z-40 border-b border-line/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-22 max-w-7xl items-center justify-between gap-4 px-4 py-2 sm:min-h-24 sm:px-6 lg:px-8">
          <Logo size="md" to="/" />

          <nav className="hidden items-center gap-1.5 text-sm font-semibold text-navy-800 lg:flex" aria-label="Navegação principal">
            {PUBLIC_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-xl px-3.5 py-2 whitespace-nowrap transition',
                    isActive
                      ? 'bg-navy-900 text-white shadow-sm'
                      : 'text-navy-800 hover:bg-navy-50 hover:text-accent-600',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2.5 lg:flex">
            <Link
              to={adminHref}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold whitespace-nowrap text-white shadow-sm transition hover:bg-navy-800 active:scale-[0.98]"
            >
              <ShieldCheck className="h-4 w-4 text-accent-400" />
              {session ? 'Acessar Painel Admin' : 'Acesso Admin'}
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-navy-800 lg:hidden"
            aria-label="Abrir menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-line bg-white px-4 py-4 lg:hidden">
            <div className="flex flex-col gap-1.5 text-sm font-semibold text-navy-800">
              {PUBLIC_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'rounded-xl px-3 py-2.5 transition',
                      isActive ? 'bg-navy-900 text-white' : 'text-navy-800 hover:bg-navy-50',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <div className="mt-2 flex flex-col gap-2 border-t border-line pt-3">
                <Link
                  to={adminHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white"
                >
                  <ShieldCheck className="h-4 w-4 text-accent-400" />
                  {session ? 'Acessar Painel Admin' : 'Acesso Admin'}
                </Link>
                <PwaInstallButton variant="button" className="h-11 w-full text-sm" label="Instalar aplicativo" />
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="min-w-0 flex-1">
        <Outlet />
      </main>

      <footer className="bg-navy-950 text-navy-100">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-4">
            <div className="md:col-span-2">
              <Logo onDark size="lg" to="/" />
              <p className="mt-4 max-w-md text-xs leading-relaxed text-navy-200/80">
                {siteSettings.slogan || APP_SLOGAN} Plataforma completa para divulgação de imóveis, lançamentos, tabelas em PDF e gestão de carteiras para corretores e imobiliárias.
              </p>
            </div>
            <div>
              <p className="text-xs font-bold tracking-wider text-white uppercase">Navegação</p>
              <ul className="mt-3 space-y-2 text-xs text-navy-200/85">
                <li>
                  <Link to="/imoveis" className="hover:text-accent-400">
                    Imóveis cadastrados
                  </Link>
                </li>
                <li>
                  <Link to="/lancamentos" className="hover:text-accent-400">
                    Lançamentos
                  </Link>
                </li>
                <li>
                  <Link to="/parceiros" className="hover:text-accent-400">
                    Parceiros
                  </Link>
                </li>
                <li>
                  <Link to="/planos" className="hover:text-accent-400">
                    Planos para corretores e imobiliárias
                  </Link>
                </li>
                <li>
                  <Link to="/sobre" className="hover:text-accent-400">
                    Sobre o portal
                  </Link>
                </li>
                <li>
                  <Link to="/contato" className="hover:text-accent-400">
                    Contato e Anúncios
                  </Link>
                </li>
                <li>
                  <Link to={adminHref} className="hover:text-accent-400">
                    Acesso Admin
                  </Link>
                </li>
                <li>
                  <Link to="/privacidade" className="hover:text-accent-400">
                    Privacidade e LGPD
                  </Link>
                </li>
                <li>
                  <button type="button" onClick={reopenLgpdBanner} className="hover:text-accent-400">
                    Preferências de cookies
                  </button>
                </li>
                <li>
                  <PwaInstallButton variant="footer-link" label="Instalar aplicativo" />
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold tracking-wider text-white uppercase">Atendimento</p>
              <ul className="mt-3 space-y-2 text-xs text-navy-200/85">
                <li className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-accent-400" />
                  {siteSettings.supportEmail}
                </li>
                <li className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-accent-400" />
                  {siteSettings.supportPhone}
                </li>
                <li className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-accent-400" />
                  Atendimento em todo o litoral brasileiro
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-navy-300/80 sm:flex-row">
            <p>© {CURRENT_YEAR} {siteSettings.platformName || APP_NAME}. Todos os direitos reservados.</p>
            <p>
              Sistema desenvolvido por{' '}
              <a
                href="https://arcdigital.com.br"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-accent-400 transition hover:text-accent-300 hover:underline"
              >
                arcdigital.com.br
              </a>
            </p>
          </div>
        </div>
      </footer>

      <LgpdBanner />
      <PublicBottomNav />
    </div>
  )
}
