-- ============================================================================
-- Sistema FR (Portal Litorâneo) — Dados iniciais (Planos e Configurações)
-- Execute após a migração 0001_initial_schema.sql no SQL Editor do Supabase.
-- ============================================================================

insert into public.plans (
  id,
  name,
  description,
  price_monthly,
  price_yearly,
  users,
  property_limit,
  photo_limit,
  features,
  trial_days,
  status,
  highlighted,
  sort_order
)
values
  (
    'plan_free',
    'Gratuito',
    'Para corretores que estão começando e querem testar a plataforma.',
    0,
    0,
    1,
    10,
    3,
    array[
      'Até 10 imóveis cadastrados',
      'Até 3 fotos otimizadas por imóvel',
      'Pesquisa avançada de imóveis',
      'Favoritos e histórico de buscas',
      'Compartilhamento via WhatsApp'
    ],
    0,
    'active',
    false,
    1
  ),
  (
    'plan_pro',
    'Profissional',
    'Para corretores autônomos que precisam de produtividade e alcance.',
    97,
    970,
    1,
    150,
    6,
    array[
      'Até 150 imóveis cadastrados',
      'Até 6 fotos otimizadas por imóvel',
      'Pesquisa avançada com todos os filtros',
      'Importação de planilhas (CSV e XLSX)',
      'Relatórios de desempenho',
      'Perfil profissional destacado',
      'Suporte via WhatsApp'
    ],
    14,
    'active',
    true,
    2
  ),
  (
    'plan_empresa',
    'Imobiliária',
    'Para imobiliárias que gerenciam uma equipe comercial completa.',
    197,
    1970,
    10,
    500,
    10,
    array[
      'Até 10 corretores vinculados',
      'Até 500 imóveis cadastrados',
      'Até 10 fotos otimizadas por imóvel',
      'Importação XLSX, CSV e XML',
      'Gestão completa da equipe',
      'Relatórios de utilização',
      'Tabelas de preços e histórico de alterações',
      'Suporte prioritário'
    ],
    14,
    'active',
    false,
    3
  ),
  (
    'plan_business',
    'Empresarial',
    'Para redes, construtoras e operações com múltiplas filiais.',
    497,
    4970,
    50,
    5000,
    15,
    array[
      'Até 50 corretores vinculados',
      'Até 5.000 imóveis cadastrados',
      'Até 15 fotos otimizadas por imóvel',
      'Gestão de múltiplas filiais',
      'Relatórios avançados e exportação',
      'Integração via API e portal white-label',
      'Gerente de conta dedicado'
    ],
    30,
    'active',
    false,
    4
  )
on conflict (id) do nothing;

insert into public.platform_settings (id, data)
values (
  'default',
  '{
    "platformName": "Portal Litorâneo",
    "slogan": "Seu novo imóvel, pertinho de você!",
    "supportEmail": "contato@portallitoraneo.com.br",
    "supportPhone": "(47) 3366-1200",
    "logoUrl": "/logo-portal-litoraneo.jpg",
    "pwaIconUrl": "/pwa-icon.png",
    "pwaThemeColor": "#0b1f3c",
    "canonicalBaseUrl": "https://www.portallitoraneo.com.br",
    "googleSiteVerification": "6i0TbYiG0JjsWnjB-1elu1qaIXCOx3crKOnpc0rZr_k",
    "defaultTrialDays": 14,
    "allowPublicSignup": false,
    "maintenanceMode": false,
    "notifyNewSubscriptions": true,
    "notifyOverdueInvoices": true,
    "defaultCycle": "monthly",
    "timezone": "America/Sao_Paulo"
  }'::jsonb
)
on conflict (id) do nothing;

-- ============================================================================
-- Dica: Para promover o seu primeiro usuário cadastrado a Administrador Master:
--   update public.users set role = 'master', status = 'active' where email = 'seu-email@dominio.com.br';
-- ============================================================================
