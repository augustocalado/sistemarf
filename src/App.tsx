import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { LogoMark } from '@/components/brand/Logo'
import { AppLayout } from '@/components/layout/AppLayout'
import { PublicLayout } from '@/components/layout/PublicLayout'
import { ROLE_HOME } from '@/config/app'
import { env } from '@/config/env'
import { useAuth } from '@/contexts/AuthContext'
import { settingsService } from '@/services/settings/settingsService'
import { LoginPage } from '@/pages/auth/LoginPage'
import { HomePage } from '@/pages/public/HomePage'
import { PublicAboutPage } from '@/pages/public/PublicAboutPage'
import { PublicCitiesPage } from '@/pages/public/PublicCitiesPage'
import { PublicContactPage } from '@/pages/public/PublicContactPage'
import { PublicDevelopmentsPage } from '@/pages/public/PublicDevelopmentsPage'
import { PublicPartnersPage } from '@/pages/public/PublicPartnersPage'
import { PublicPlansPage } from '@/pages/public/PublicPlansPage'
import { PublicPrivacyPage } from '@/pages/public/PublicPrivacyPage'
import { PublicPropertiesPage } from '@/pages/public/PublicPropertiesPage'
import { PublicPropertyDetailPage } from '@/pages/public/PublicPropertyDetailPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { AuditLogsPage } from '@/pages/master/AuditLogsPage'
import { AboutManagePage } from '@/pages/master/AboutManagePage'
import { BannersPage } from '@/pages/master/BannersPage'
import { BrokersPage } from '@/pages/master/BrokersPage'
import { BuildersPage } from '@/pages/master/BuildersPage'
import { CompaniesPage } from '@/pages/master/CompaniesPage'
import { DevelopmentsPage } from '@/pages/master/DevelopmentsPage'
import { EmailsPage } from '@/pages/master/EmailsPage'
import { MasterDashboard } from '@/pages/master/MasterDashboard'
import { PaymentsPage } from '@/pages/master/PaymentsPage'
import { PlansPage } from '@/pages/master/PlansPage'
import { SettingsPage } from '@/pages/master/SettingsPage'
import { SubscriptionsPage } from '@/pages/master/SubscriptionsPage'
import { UsersPage } from '@/pages/master/UsersPage'
import { BrokerDashboard } from '@/pages/broker/BrokerDashboard'
import { FavoritesPage } from '@/pages/broker/FavoritesPage'
import { HistoryPage } from '@/pages/broker/HistoryPage'
import { ProfilePage } from '@/pages/broker/ProfilePage'
import { SearchPage } from '@/pages/broker/SearchPage'
import { CompanyDashboard } from '@/pages/company/CompanyDashboard'
import { CompanyProfilePage } from '@/pages/company/CompanyProfilePage'
import { TeamPage } from '@/pages/company/TeamPage'
import { ClientBannersPage } from '@/pages/shared/ClientBannersPage'
import { DevelopmentDetailPage } from '@/pages/shared/DevelopmentDetailPage'
import { ImportsPage } from '@/pages/shared/ImportsPage'
import { MessagesPage } from '@/pages/shared/MessagesPage'
import { PropertiesManagePage } from '@/pages/shared/PropertiesManagePage'
import { PropertyDetailPage } from '@/pages/shared/PropertyDetailPage'
import { ReportsPage } from '@/pages/shared/ReportsPage'
import { SubscriptionPage } from '@/pages/shared/SubscriptionPage'
import type { Role } from '@/types'

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface">
      <div className="animate-pulse">
        <LogoMark size={52} />
      </div>
      <div className="text-center">
        <p className="font-display text-lg font-extrabold text-navy-900">Portal Litorâneo</p>
        <p className="mt-1 text-xs font-medium text-slate-500">Carregando sua sessão...</p>
      </div>
    </div>
  )
}

/** Exige sessão ativa, usuário validado no banco e status ativo; caso contrário redireciona para /login. */
function RequireAuth() {
  const { session, user, initializing, logout } = useAuth()
  const location = useLocation()
  if (initializing) return <FullScreenLoader />
  const invalidProvider = env.dataProvider === 'supabase' && session?.provider !== 'supabase'
  if (!session || !user || user.status !== 'active' || invalidProvider) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  const settings = settingsService.get()
  if (settings.maintenanceMode && user.role !== 'master') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-surface px-4 text-center">
        <LogoMark size={52} />
        <h1 className="mt-4 font-display text-2xl font-extrabold text-navy-900">Painel em manutenção</h1>
        <p className="mt-2 max-w-md text-sm text-slate-500">
          O acesso ao painel está temporariamente restrito à administração. Tente novamente mais tarde.
        </p>
        <button
          type="button"
          onClick={() => void logout()}
          className="mt-5 rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy-800"
        >
          Sair
        </button>
      </div>
    )
  }
  return <Outlet />
}

/** Exige um perfil específico (ou lista de perfis) validado pelo registro real do usuário no banco. */
function RequireRole({ role }: { role: Role | Role[] }) {
  const { session, user, initializing } = useAuth()
  if (initializing) return <FullScreenLoader />
  const invalidProvider = env.dataProvider === 'supabase' && session?.provider !== 'supabase'
  if (!session || !user || user.status !== 'active' || invalidProvider) {
    return <Navigate to="/login" replace />
  }
  const allowed = Array.isArray(role) ? role : [role]
  if (!allowed.includes(user.role)) return <Navigate to={ROLE_HOME[user.role]} replace />
  return <Outlet />
}

/** Acesso ao painel administrativo: leva ao painel do perfil logado ou ao login. */
function AdminRedirect() {
  const { session, user, initializing } = useAuth()
  if (initializing) return <FullScreenLoader />
  const valid = Boolean(session && user && user.status === 'active' && (env.dataProvider !== 'supabase' || session.provider === 'supabase'))
  return <Navigate to={valid && user ? ROLE_HOME[user.role] : '/login'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/imoveis" element={<PublicPropertiesPage />} />
        <Route path="/anuncio/:id" element={<PublicPropertyDetailPage />} />
        <Route path="/lancamentos" element={<PublicDevelopmentsPage />} />
        <Route path="/parceiros" element={<PublicPartnersPage />} />
        <Route path="/planos" element={<PublicPlansPage />} />
        <Route path="/cidades" element={<PublicCitiesPage />} />
        <Route path="/sobre" element={<PublicAboutPage />} />
        <Route path="/contato" element={<PublicContactPage />} />
        <Route path="/privacidade" element={<PublicPrivacyPage />} />
      </Route>
      <Route path="/admin" element={<AdminRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/cadastro" element={<Navigate to="/login?modo=cadastro" replace />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          {/* Páginas compartilhadas entre os perfis autenticados */}
          <Route path="/imovel/:id" element={<PropertyDetailPage />} />
          <Route path="/empreendimento/:id" element={<DevelopmentDetailPage />} />

          {/* Painel Administrativo: rotas exclusivas Master + rotas de moderação compartilhadas com Admin */}
          <Route path="/master" element={<RequireRole role={['master', 'admin']} />}>
            <Route index element={<AdminRedirect />} />
            <Route path="imoveis" element={<PropertiesManagePage scope="master" />} />
            <Route path="empreendimentos" element={<DevelopmentsPage />} />
            <Route path="construtoras" element={<BuildersPage />} />
            <Route path="banners" element={<BannersPage />} />
            <Route path="importacoes" element={<ImportsPage scope="master" />} />

            {/* Exclusivo Administrador Master */}
            <Route element={<RequireRole role="master" />}>
              <Route path="dashboard" element={<MasterDashboard />} />
              <Route path="corretores" element={<BrokersPage />} />
              <Route path="imobiliarias" element={<CompaniesPage />} />
              <Route path="usuarios" element={<UsersPage />} />
              <Route path="planos" element={<PlansPage />} />
              <Route path="assinaturas" element={<SubscriptionsPage />} />
              <Route path="pagamentos" element={<PaymentsPage />} />
              <Route path="emails" element={<EmailsPage />} />
              <Route path="relatorios" element={<ReportsPage mode="master" />} />
              <Route path="logs" element={<AuditLogsPage />} />
              <Route path="sobre" element={<AboutManagePage />} />
              <Route path="configuracoes" element={<SettingsPage />} />
            </Route>
          </Route>

          {/* Corretor */}
          <Route path="/corretor" element={<RequireRole role="broker" />}>
            <Route index element={<Navigate to="/corretor/dashboard" replace />} />
            <Route path="dashboard" element={<BrokerDashboard />} />
            <Route path="imoveis" element={<PropertiesManagePage scope="broker" />} />
            <Route path="importacao" element={<ImportsPage scope="broker" />} />
            <Route path="busca" element={<SearchPage />} />
            <Route path="favoritos" element={<FavoritesPage />} />
            <Route path="historico" element={<HistoryPage />} />
            <Route path="mensagens" element={<MessagesPage />} />
            <Route path="perfil" element={<ProfilePage />} />
            <Route path="banners" element={<ClientBannersPage />} />
            <Route path="assinatura" element={<SubscriptionPage holderType="user" />} />
          </Route>

          {/* Imobiliária */}
          <Route path="/imobiliaria" element={<RequireRole role="company" />}>
            <Route index element={<Navigate to="/imobiliaria/dashboard" replace />} />
            <Route path="dashboard" element={<CompanyDashboard />} />
            <Route path="equipe" element={<TeamPage />} />
            <Route path="imoveis" element={<PropertiesManagePage scope="company" />} />
            <Route path="importacao" element={<ImportsPage scope="company" />} />
            <Route path="relatorios" element={<ReportsPage mode="company" />} />
            <Route path="mensagens" element={<MessagesPage />} />
            <Route path="perfil" element={<CompanyProfilePage />} />
            <Route path="banners" element={<ClientBannersPage />} />
            <Route path="assinatura" element={<SubscriptionPage holderType="company" />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
