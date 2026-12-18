import {
  Building,
  BuildingComplex,
  ChartColumn,
  Clock,
  CreditCard,
  FileSpreadsheet,
  Heart,
  House,
  Layers,
  LayoutDashboard,
  Mail,
  MapPin,
  Megaphone,
  Receipt,
  ScrollText,
  Search,
  Settings,
  User,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Role } from '@/types'
import type { Permission } from './permissions'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  permission: Permission
  end?: boolean
  /** Itens marcados aparecem também na pesquisa rápida */
  keywords?: string
}

export interface NavSection {
  title: string
  items: NavItem[]
}

export const NAVIGATION: Record<Role, NavSection[]> = {
  master: [
    {
      title: 'Visão geral',
      items: [{ to: '/master/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'master.dashboard', end: true, keywords: 'indicadores receita mrr gráficos' }],
    },
    {
      title: 'Plataforma',
      items: [
        { to: '/master/corretores', label: 'Corretores', icon: UserCheck, permission: 'master.users', keywords: 'corretores creci autonomos' },
        { to: '/master/imobiliarias', label: 'Imobiliárias', icon: BuildingComplex, permission: 'master.companies', keywords: 'empresas imobiliarias' },
        { to: '/master/usuarios', label: 'Usuários', icon: Users, permission: 'master.users', keywords: 'contas acessos perfis' },
      ],
    },
    {
      title: 'Catálogo',
      items: [
        { to: '/master/imoveis', label: 'Imóveis', icon: House, permission: 'master.properties', keywords: 'imoveis carteira cadastro' },
        { to: '/master/empreendimentos', label: 'Empreendimentos', icon: Layers, permission: 'master.developments', keywords: 'lancamentos predios' },
        { to: '/master/construtoras', label: 'Construtoras', icon: Building, permission: 'master.builders', keywords: 'incorporadoras construtoras' },
        { to: '/master/banners', label: 'Banners', icon: Megaphone, permission: 'master.banners', keywords: 'banners anuncios publicidade home destaque' },
        { to: '/master/importacoes', label: 'Tabelas e PDFs', icon: FileSpreadsheet, permission: 'master.imports', keywords: 'planilhas xlsx csv xml pdf links tabelas' },
      ],
    },
    {
      title: 'Financeiro',
      items: [
        { to: '/master/planos', label: 'Planos', icon: CreditCard, permission: 'master.plans', keywords: 'planos preços mensalidades' },
        { to: '/master/assinaturas', label: 'Assinaturas', icon: Wallet, permission: 'master.subscriptions', keywords: 'assinaturas mensalidades' },
        { to: '/master/pagamentos', label: 'Pagamentos', icon: Receipt, permission: 'master.payments', keywords: 'pagamentos faturas cobrancas' },
      ],
    },
    {
      title: 'Gestão',
      items: [
        { to: '/master/emails', label: 'E-mails', icon: Mail, permission: 'master.emails', keywords: 'email emails resend enviar receber imoveis caixa de entrada' },
        { to: '/master/relatorios', label: 'Relatórios', icon: ChartColumn, permission: 'master.reports', keywords: 'relatorios indicadores' },
        { to: '/master/logs', label: 'Logs de atividades', icon: ScrollText, permission: 'master.audit', keywords: 'auditoria logs historico' },
        { to: '/master/sobre', label: 'Sobre e Cidades', icon: MapPin, permission: 'master.settings', keywords: 'sobre cidades litoral santos cubatao praia grande regioes' },
        { to: '/master/configuracoes', label: 'Configurações', icon: Settings, permission: 'master.settings', keywords: 'configuracoes preferencias sobre cidades litoral logo pwa seo' },
      ],
    },
  ],
  admin: [
    {
      title: 'Cadastros e moderação',
      items: [
        { to: '/master/imoveis', label: 'Imóveis', icon: House, permission: 'master.properties', keywords: 'imoveis carteira cadastro' },
        { to: '/master/empreendimentos', label: 'Empreendimentos', icon: Layers, permission: 'master.developments', keywords: 'lancamentos predios' },
        { to: '/master/construtoras', label: 'Construtoras', icon: Building, permission: 'master.builders', keywords: 'incorporadoras construtoras' },
        { to: '/master/banners', label: 'Banners', icon: Megaphone, permission: 'master.banners', keywords: 'banners anuncios publicidade home destaque' },
        { to: '/master/importacoes', label: 'Tabelas e PDFs', icon: FileSpreadsheet, permission: 'master.imports', keywords: 'planilhas xlsx csv xml pdf links tabelas' },
      ],
    },
  ],
  broker: [
    {
      title: 'Principal',
      items: [
        { to: '/corretor/dashboard', label: 'Meu painel', icon: LayoutDashboard, permission: 'broker.dashboard', end: true, keywords: 'dashboard inicio' },
        { to: '/corretor/imoveis', label: 'Meus imóveis', icon: House, permission: 'broker.properties', keywords: 'imoveis cadastro carteira' },
        { to: '/corretor/importacao', label: 'Tabelas e PDFs', icon: FileSpreadsheet, permission: 'broker.imports', keywords: 'tabelas pdf links planilhas importacao xlsx csv xml' },
        { to: '/corretor/busca', label: 'Buscar imóveis', icon: Search, permission: 'broker.search', keywords: 'pesquisa filtros imoveis' },
      ],
    },
    {
      title: 'Minha conta',
      items: [
        { to: '/corretor/mensagens', label: 'Caixa de mensagens', icon: Mail, permission: 'broker.messages', keywords: 'mensagens comunicados avisos caixa' },
        { to: '/corretor/favoritos', label: 'Favoritos', icon: Heart, permission: 'broker.favorites', keywords: 'favoritos salvos' },
        { to: '/corretor/historico', label: 'Histórico de buscas', icon: Clock, permission: 'broker.history', keywords: 'historico pesquisas' },
        { to: '/corretor/perfil', label: 'Perfil profissional', icon: User, permission: 'broker.profile', keywords: 'perfil dados creci' },
        { to: '/corretor/banners', label: 'Banner', icon: Megaphone, permission: 'broker.banners', keywords: 'banner patrocinio anuncio arte destaque' },
        { to: '/corretor/assinatura', label: 'Minha assinatura', icon: Wallet, permission: 'broker.subscription', keywords: 'assinatura plano pagamentos' },
      ],
    },
  ],
  company: [
    {
      title: 'Principal',
      items: [{ to: '/imobiliaria/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'company.dashboard', end: true, keywords: 'indicadores equipe carteira' }],
    },
    {
      title: 'Gestão',
      items: [
        { to: '/imobiliaria/equipe', label: 'Equipe', icon: Users, permission: 'company.team', keywords: 'corretores equipe membros' },
        { to: '/imobiliaria/imoveis', label: 'Meus imóveis', icon: House, permission: 'company.properties', keywords: 'imoveis carteira cadastro' },
        { to: '/imobiliaria/importacao', label: 'Tabelas e PDFs', icon: FileSpreadsheet, permission: 'company.imports', keywords: 'importacao xlsx csv xml tabelas pdf links' },
        { to: '/imobiliaria/relatorios', label: 'Relatórios', icon: ChartColumn, permission: 'company.reports', keywords: 'relatorios utilizacao' },
      ],
    },
    {
      title: 'Minha conta',
      items: [
        { to: '/imobiliaria/mensagens', label: 'Caixa de mensagens', icon: Mail, permission: 'company.messages', keywords: 'mensagens comunicados avisos caixa' },
        { to: '/imobiliaria/perfil', label: 'Perfil empresarial', icon: BuildingComplex, permission: 'company.profile', keywords: 'perfil empresa cnpj' },
        { to: '/imobiliaria/banners', label: 'Banner', icon: Megaphone, permission: 'company.banners', keywords: 'banner patrocinio anuncio arte destaque' },
        { to: '/imobiliaria/assinatura', label: 'Assinatura', icon: Wallet, permission: 'company.subscription', keywords: 'assinatura plano pagamentos' },
      ],
    },
  ],
}
