-- ============================================================================
-- Sistema FR (Portal Litorâneo) — Schema inicial Supabase (PostgreSQL)
-- Segurança máxima:
--   • Dados privados de imóveis (proprietário, contato, endereço) isolados em
--     tabela separada `property_private_details` com RLS estrita somente ao autor
--   • Triggers anti-escalonamento de privilégios (`users`, `promotional_banners`)
--   • Visibilidade de anúncios por assinatura aplicada no próprio banco (RLS)
--   • Assinaturas, pagamentos, auditoria e contatos protegidos por RLS estrita
--   • Funções SECURITY DEFINER isoladas no schema `private` com search_path=''
--   • Armazenamento de mídia (fotos, logos, banners, PDFs) no Cloudflare R2
-- ============================================================================

create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, anon;

-- ----------------------------------------------------------------------------
-- 1. Planos
-- ----------------------------------------------------------------------------
create table if not exists public.plans (
  id text primary key,
  name text not null,
  description text not null default '',
  price_monthly numeric(12, 2) not null default 0,
  price_yearly numeric(12, 2) not null default 0,
  users integer not null default 1,
  property_limit integer not null default 10,
  photo_limit integer not null default 3,
  features text[] not null default '{}',
  trial_days integer not null default 0,
  status text not null default 'active' check (status in ('active', 'inactive')),
  highlighted boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. Imobiliárias (Companies)
-- ----------------------------------------------------------------------------
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cnpj text not null default '',
  email text not null default '',
  phone text not null default '',
  city text not null default '',
  state text not null default '',
  address text not null default '',
  description text,
  logo_url text,
  status text not null default 'active' check (status in ('active', 'pending', 'suspended')),
  plan_id text references public.plans (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_companies_plan on public.companies (plan_id);

-- ----------------------------------------------------------------------------
-- 3. Perfis de Usuários (vinculados ao auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  name text not null,
  email text not null unique,
  phone text not null default '',
  role text not null default 'broker' check (role in ('master', 'broker', 'company')),
  creci text,
  specialty text,
  bio text,
  company_id uuid references public.companies (id) on delete set null,
  avatar_url text,
  city text not null default '',
  state text not null default '',
  status text not null default 'active' check (status in ('active', 'pending', 'suspended')),
  plan_id text references public.plans (id) on delete set null,
  created_at timestamptz not null default now(),
  last_access_at timestamptz
);

create index if not exists idx_users_role on public.users (role);
create index if not exists idx_users_company on public.users (company_id);
create index if not exists idx_users_plan on public.users (plan_id);
create index if not exists idx_users_email_lower on public.users (lower(email));

-- ----------------------------------------------------------------------------
-- 4. Membros de Imobiliárias
-- ----------------------------------------------------------------------------
create table if not exists public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role text not null default 'broker' check (role in ('admin', 'broker')),
  joined_at timestamptz not null default now(),
  unique (company_id, user_id)
);

create index if not exists idx_company_members_company on public.company_members (company_id);
create index if not exists idx_company_members_user on public.company_members (user_id);

-- ----------------------------------------------------------------------------
-- 5. Construtoras e Incorporadoras
-- ----------------------------------------------------------------------------
create table if not exists public.builders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cnpj text not null default '',
  email text not null default '',
  phone text not null default '',
  city text not null default '',
  state text not null default '',
  website text,
  description text,
  status text not null default 'active' check (status in ('active', 'pending', 'suspended')),
  created_at timestamptz not null default now()
);

create table if not exists public.developers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cnpj text not null default '',
  email text not null default '',
  phone text not null default '',
  city text not null default '',
  state text not null default '',
  website text,
  description text,
  status text not null default 'active' check (status in ('active', 'pending', 'suspended')),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 6. Empreendimentos
-- ----------------------------------------------------------------------------
create table if not exists public.developments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  builder_id uuid not null references public.builders (id) on delete restrict,
  developer_id uuid references public.developers (id) on delete set null,
  address text not null default '',
  city text not null default '',
  state text not null default '',
  neighborhood text not null default '',
  description text not null default '',
  images text[] not null default '{}',
  floor_plans text[] not null default '{}',
  typologies jsonb not null default '[]'::jsonb,
  status text not null default 'lancamento' check (status in ('lancamento', 'em_obras', 'pronto', 'entregue')),
  delivery_date text,
  created_at timestamptz not null default now()
);

create index if not exists idx_developments_builder on public.developments (builder_id);
create index if not exists idx_developments_developer on public.developments (developer_id);
create index if not exists idx_developments_city on public.developments (city);

-- ----------------------------------------------------------------------------
-- 7. Imóveis (dados públicos) + Dados privados isolados (proprietário/endereço)
-- ----------------------------------------------------------------------------
create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text not null default '',
  development_id uuid references public.developments (id) on delete set null,
  builder_id uuid references public.builders (id) on delete set null,
  developer_id uuid references public.developers (id) on delete set null,
  company_id uuid references public.companies (id) on delete set null,
  created_by_user_id uuid not null references public.users (id) on delete cascade,
  state text not null default '',
  city text not null default '',
  neighborhood text not null default '',
  type text not null check (type in ('apartamento', 'casa', 'cobertura', 'studio', 'sobrado', 'terreno', 'sala_comercial', 'galpao')),
  purpose text not null check (purpose in ('venda', 'lancamento', 'locacao')),
  price numeric(14, 2) not null default 0,
  condo_fee numeric(12, 2),
  area numeric(10, 2) not null default 0,
  bedrooms integer not null default 0,
  suites integer not null default 0,
  bathrooms integer not null default 0,
  parking integer not null default 0,
  status text not null default 'disponivel' check (status in ('disponivel', 'reservado', 'vendido', 'lancamento')),
  images text[] not null default '{}',
  pdf_url text,
  features text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_properties_location on public.properties (state, city, neighborhood);
create index if not exists idx_properties_status on public.properties (status);
create index if not exists idx_properties_company on public.properties (company_id);
create index if not exists idx_properties_creator on public.properties (created_by_user_id);
create index if not exists idx_properties_builder on public.properties (builder_id);
create index if not exists idx_properties_developer on public.properties (developer_id);
create index if not exists idx_properties_development on public.properties (development_id);
create index if not exists idx_properties_price on public.properties (price);

-- Tabela separada para dados sensíveis do proprietário:
-- Mesmo via API direta, ninguém além do usuário que cadastrou o imóvel consegue ler.
create table if not exists public.property_private_details (
  property_id uuid primary key references public.properties (id) on delete cascade,
  owner_name text not null default '',
  owner_contact text not null default '',
  address text not null default '',
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 8. Histórico de preços
-- ----------------------------------------------------------------------------
create table if not exists public.price_history (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  old_price numeric(14, 2) not null,
  new_price numeric(14, 2) not null,
  changed_at timestamptz not null default now(),
  user_id uuid references public.users (id) on delete set null,
  user_name text not null default ''
);

create index if not exists idx_price_history_property on public.price_history (property_id, changed_at desc);
create index if not exists idx_price_history_user on public.price_history (user_id);

-- ----------------------------------------------------------------------------
-- 9. Assinaturas e Pagamentos
-- ----------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  plan_id text not null references public.plans (id) on delete restrict,
  holder_type text not null check (holder_type in ('user', 'company')),
  holder_id uuid not null,
  status text not null default 'active' check (status in ('active', 'trial', 'past_due', 'canceled')),
  cycle text not null default 'monthly' check (cycle in ('monthly', 'yearly')),
  started_at timestamptz not null default now(),
  renews_at timestamptz not null,
  amount numeric(12, 2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_subscriptions_plan on public.subscriptions (plan_id);
create index if not exists idx_subscriptions_holder on public.subscriptions (holder_type, holder_id);
create index if not exists idx_subscriptions_status on public.subscriptions (status);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  holder_id uuid not null,
  holder_name text not null,
  description text not null,
  amount numeric(12, 2) not null,
  status text not null default 'pending' check (status in ('paid', 'pending', 'failed', 'refunded')),
  method text not null default 'pix' check (method in ('pix', 'credit_card', 'boleto')),
  due_date timestamptz not null,
  paid_at timestamptz,
  invoice_number text not null,
  gateway text check (gateway in ('mercadopago', 'manual')),
  external_id text,
  pix_code text,
  card_brand text,
  card_last4 text,
  installments integer,
  target_plan_id text references public.plans (id) on delete set null,
  target_cycle text check (target_cycle in ('monthly', 'yearly')),
  created_at timestamptz not null default now()
);

create index if not exists idx_payments_subscription on public.payments (subscription_id);
create index if not exists idx_payments_holder on public.payments (holder_id);
create index if not exists idx_payments_target_plan on public.payments (target_plan_id);

-- ----------------------------------------------------------------------------
-- 10. Importações e Tabelas PDF
-- ----------------------------------------------------------------------------
create table if not exists public.property_imports (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  file_type text not null check (file_type in ('xlsx', 'csv', 'xml')),
  rows integer not null default 0,
  valid_rows integer not null default 0,
  duplicate_rows integer not null default 0,
  invalid_rows integer not null default 0,
  imported_rows integer not null default 0,
  status text not null default 'completed' check (status in ('completed', 'processing', 'failed')),
  user_id uuid references public.users (id) on delete set null,
  user_name text not null,
  company_id uuid references public.companies (id) on delete set null,
  mapping jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_property_imports_user on public.property_imports (user_id);
create index if not exists idx_property_imports_company on public.property_imports (company_id);

create table if not exists public.pdf_table_links (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  pdf_url text not null,
  builder_name text,
  development_name text,
  city text,
  state text,
  notes text,
  company_id uuid references public.companies (id) on delete set null,
  created_by_user_id uuid not null references public.users (id) on delete cascade,
  created_by_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_pdf_table_links_company on public.pdf_table_links (company_id);
create index if not exists idx_pdf_table_links_creator on public.pdf_table_links (created_by_user_id);

-- ----------------------------------------------------------------------------
-- 11. Interações (Favoritos, Histórico de buscas)
-- ----------------------------------------------------------------------------
create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  property_id uuid not null references public.properties (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, property_id)
);

create index if not exists idx_favorites_user on public.favorites (user_id);
create index if not exists idx_favorites_property on public.favorites (property_id);

create table if not exists public.search_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  label text not null,
  filters jsonb not null default '{}'::jsonb,
  results_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_search_history_user on public.search_history (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 12. Auditoria (imutável), Notificações, Mensagens Admin e Banners
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users (id) on delete set null,
  user_name text not null,
  action text not null,
  entity text not null,
  entity_id text,
  description text not null,
  ip text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created on public.audit_logs (created_at desc);
create index if not exists idx_audit_logs_user on public.audit_logs (user_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  role text check (role in ('master', 'broker', 'company')),
  target_user_id uuid references public.users (id) on delete cascade,
  property_id uuid references public.properties (id) on delete set null,
  title text not null,
  message text not null,
  type text not null default 'info' check (type in ('info', 'success', 'warning')),
  href text,
  read_by uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_target_user on public.notifications (target_user_id);
create index if not exists idx_notifications_property on public.notifications (property_id);

create table if not exists public.admin_messages (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  category text not null default 'comunicado' check (category in ('atualizacao_sistema', 'novidade', 'manutencao', 'comunicado', 'outro')),
  scope text not null default 'geral' check (scope in ('geral', 'individual')),
  recipient_user_ids uuid[] not null default '{}',
  sender_id uuid references public.users (id) on delete set null,
  sender_name text not null,
  read_by uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_messages_sender on public.admin_messages (sender_id);

create table if not exists public.promotional_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text,
  image_url text not null default '',
  slot text not null default 'hero_top' check (slot in ('hero_top', 'hero_bottom', 'between_sections', 'mid_showcase', 'all_pages')),
  pages text[] not null default '{}',
  property_id uuid references public.properties (id) on delete set null,
  target_url text,
  client_name text not null,
  amount_paid numeric(12, 2),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  active boolean not null default false,
  sort_order integer not null default 0,
  requested_by_user_id uuid references public.users (id) on delete set null,
  needs_design boolean not null default false,
  design_notes text,
  payment_status text check (payment_status in ('aguardando_pagamento', 'aguardando_confirmacao', 'pago')),
  created_at timestamptz not null default now()
);

create index if not exists idx_banners_property on public.promotional_banners (property_id);
create index if not exists idx_banners_requester on public.promotional_banners (requested_by_user_id);

-- ----------------------------------------------------------------------------
-- 13. Configurações globais e Mensagens de contato público
-- ----------------------------------------------------------------------------
create table if not exists public.platform_settings (
  id text primary key default 'default',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  protocol text not null unique,
  name text not null,
  email text not null,
  phone text not null,
  city_state text not null default '',
  subject text not null,
  message text not null,
  status text not null default 'new' check (status in ('new', 'read', 'replied', 'archived')),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Funções auxiliares (schema privado), Triggers anti-fraude e RPCs
-- ============================================================================

create or replace function private.handle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_properties_updated_at on public.properties;
create trigger trg_properties_updated_at
  before update on public.properties
  for each row execute function private.handle_updated_at();

drop trigger if exists trg_property_private_updated_at on public.property_private_details;
create trigger trg_property_private_updated_at
  before update on public.property_private_details
  for each row execute function private.handle_updated_at();

drop trigger if exists trg_platform_settings_updated_at on public.platform_settings;
create trigger trg_platform_settings_updated_at
  before update on public.platform_settings
  for each row execute function private.handle_updated_at();

create or replace function private.current_app_user_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select u.id from public.users u where u.id = auth.uid() or u.auth_user_id = auth.uid() limit 1),
    auth.uid()
  );
$$;

create or replace function private.is_master()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.users u
    where (u.id = auth.uid() or u.auth_user_id = auth.uid())
      and u.role = 'master'
      and u.status <> 'suspended'
  );
$$;

create or replace function private.current_user_company_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.company_id
  from public.users u
  where u.id = auth.uid() or u.auth_user_id = auth.uid()
  limit 1;
$$;

-- Checagem segura no banco se um imóvel pode aparecer na vitrine pública
-- (sem precisar expor a tabela `subscriptions` para visitantes anônimos)
create or replace function private.is_property_visible(p_created_by uuid, p_company_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_status text;
  v_company_status text;
  v_sub record;
begin
  select u.status into v_user_status from public.users u where u.id = p_created_by;
  if v_user_status = 'suspended' then
    return false;
  end if;

  select s.status, s.amount, s.renews_at
    into v_sub
    from public.subscriptions s
   where s.holder_type = 'user' and s.holder_id = p_created_by
   order by (case when s.status = 'canceled' then 1 else 0 end), s.created_at desc
   limit 1;

  if found then
    if v_sub.status in ('past_due', 'canceled') or (v_sub.amount > 0 and v_sub.renews_at < now()) then
      return false;
    end if;
    if v_sub.status in ('active', 'trial') then
      return true;
    end if;
  end if;

  if p_company_id is not null then
    select c.status into v_company_status from public.companies c where c.id = p_company_id;
    if v_company_status = 'suspended' then
      return false;
    end if;

    select s.status, s.amount, s.renews_at
      into v_sub
      from public.subscriptions s
     where s.holder_type = 'company' and s.holder_id = p_company_id
     order by (case when s.status = 'canceled' then 1 else 0 end), s.created_at desc
     limit 1;

    if found then
      if v_sub.status in ('past_due', 'canceled') or (v_sub.amount > 0 and v_sub.renews_at < now()) then
        return false;
      end if;
    end if;
  end if;

  return true;
end;
$$;

-- Trigger anti-escalonamento de privilégios em `public.users`
create or replace function private.guard_users_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Chamadas internas de administração (SQL Editor / service_role) não possuem auth.uid()
  if auth.uid() is null or private.is_master() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.role = 'master' then
      raise exception 'Apenas administradores podem criar contas master.';
    end if;
    new.status := 'active';
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.role is distinct from old.role then
      raise exception 'Você não tem permissão para alterar seu perfil de acesso (role).';
    end if;
    if new.status is distinct from old.status then
      raise exception 'Você não tem permissão para alterar seu status.';
    end if;
    if new.plan_id is distinct from old.plan_id then
      raise exception 'Você não tem permissão para alterar o plano diretamente.';
    end if;
    if new.company_id is distinct from old.company_id then
      raise exception 'Você não tem permissão para alterar o vínculo de imobiliária.';
    end if;
    if new.auth_user_id is distinct from old.auth_user_id and old.auth_user_id is not null then
      raise exception 'Vínculo de autenticação imutável.';
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_users_mutation on public.users;
create trigger trg_guard_users_mutation
  before insert or update on public.users
  for each row execute function private.guard_users_mutation();

-- Trigger anti-fraude em `public.promotional_banners` (clientes não podem auto-ativar banners)
create or replace function private.guard_banner_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or private.is_master() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.active := false;
    if new.payment_status is null or new.payment_status = 'pago' then
      new.payment_status := 'aguardando_pagamento';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.active = true and old.active = false then
      raise exception 'Somente o administrador master pode ativar banners.';
    end if;
    if new.payment_status = 'pago' and old.payment_status is distinct from 'pago' then
      raise exception 'Somente o administrador master pode confirmar pagamento de banners.';
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_banner_mutation on public.promotional_banners;
create trigger trg_guard_banner_mutation
  before insert or update on public.promotional_banners
  for each row execute function private.guard_banner_mutation();

revoke all on function private.current_app_user_id() from public;
revoke all on function private.is_master() from public;
revoke all on function private.current_user_company_id() from public;
revoke all on function private.is_property_visible(uuid, uuid) from public;
grant execute on function private.current_app_user_id() to authenticated, anon;
grant execute on function private.is_master() to authenticated, anon;
grant execute on function private.current_user_company_id() to authenticated, anon;
grant execute on function private.is_property_visible(uuid, uuid) to authenticated, anon;

-- RPCs seguras para marcar notificações e mensagens como lidas (somente autenticados)
create or replace function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.current_app_user_id();
begin
  if auth.uid() is null or v_uid is null then
    raise exception 'Authentication required';
  end if;
  update public.notifications
     set read_by = array_append(read_by, v_uid)
   where id = p_notification_id
     and not (v_uid = any(read_by));
end;
$$;

create or replace function public.mark_all_notifications_read(p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.current_app_user_id();
begin
  if auth.uid() is null or v_uid is null then
    raise exception 'Authentication required';
  end if;
  update public.notifications
     set read_by = array_append(read_by, v_uid)
   where (
           (target_user_id is not null and target_user_id = v_uid)
           or (target_user_id is null and (role is null or role = p_role))
         )
     and not (v_uid = any(read_by));
end;
$$;

create or replace function public.mark_admin_message_read(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.current_app_user_id();
begin
  if auth.uid() is null or v_uid is null then
    raise exception 'Authentication required';
  end if;
  update public.admin_messages
     set read_by = array_append(read_by, v_uid)
   where id = p_message_id
     and (scope = 'geral' or v_uid = any(recipient_user_ids))
     and not (v_uid = any(read_by));
end;
$$;

create or replace function public.mark_all_admin_messages_read()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.current_app_user_id();
begin
  if auth.uid() is null or v_uid is null then
    raise exception 'Authentication required';
  end if;
  update public.admin_messages
     set read_by = array_append(read_by, v_uid)
   where (scope = 'geral' or v_uid = any(recipient_user_ids))
     and not (v_uid = any(read_by));
end;
$$;

revoke all on function public.mark_notification_read(uuid) from public;
revoke all on function public.mark_all_notifications_read(text) from public;
revoke all on function public.mark_admin_message_read(uuid) from public;
revoke all on function public.mark_all_admin_messages_read() from public;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.mark_all_notifications_read(text) to authenticated;
grant execute on function public.mark_admin_message_read(uuid) to authenticated;
grant execute on function public.mark_all_admin_messages_read() to authenticated;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

alter table public.plans enable row level security;
alter table public.companies enable row level security;
alter table public.users enable row level security;
alter table public.company_members enable row level security;
alter table public.builders enable row level security;
alter table public.developers enable row level security;
alter table public.developments enable row level security;
alter table public.properties enable row level security;
alter table public.property_private_details enable row level security;
alter table public.price_history enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.property_imports enable row level security;
alter table public.pdf_table_links enable row level security;
alter table public.favorites enable row level security;
alter table public.search_history enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.admin_messages enable row level security;
alter table public.promotional_banners enable row level security;
alter table public.platform_settings enable row level security;
alter table public.contact_messages enable row level security;

-- Plans
create policy "plans_select_public" on public.plans for select to anon, authenticated using (true);
create policy "plans_insert_master" on public.plans for insert to authenticated with check ((select private.is_master()));
create policy "plans_update_master" on public.plans for update to authenticated using ((select private.is_master())) with check ((select private.is_master()));
create policy "plans_delete_master" on public.plans for delete to authenticated using ((select private.is_master()));

-- Companies
create policy "companies_select_public" on public.companies for select to anon, authenticated using (true);
create policy "companies_insert_auth" on public.companies for insert to authenticated with check ((select auth.uid()) is not null);
create policy "companies_update_owner_or_master" on public.companies for update to authenticated
  using ((select private.is_master()) or id = (select private.current_user_company_id()))
  with check ((select private.is_master()) or id = (select private.current_user_company_id()));
create policy "companies_delete_master" on public.companies for delete to authenticated using ((select private.is_master()));

-- Users (leitura controlada: apenas perfis ativos para vitrine/contato, ou próprio perfil, ou master)
create policy "users_select_active_or_self" on public.users for select to anon, authenticated
  using (status = 'active' or (select private.is_master()) or id = (select private.current_app_user_id()));
create policy "users_insert_self_or_master" on public.users for insert to authenticated
  with check (
    (select private.is_master())
    or ((id = (select auth.uid()) or auth_user_id = (select auth.uid())) and role in ('broker', 'company'))
  );
create policy "users_update_self_or_master" on public.users for update to authenticated
  using ((select private.is_master()) or id = (select private.current_app_user_id()))
  with check ((select private.is_master()) or id = (select private.current_app_user_id()));
create policy "users_delete_master" on public.users for delete to authenticated using ((select private.is_master()));

-- Company members
create policy "company_members_select_auth" on public.company_members for select to authenticated
  using ((select private.is_master()) or company_id = (select private.current_user_company_id()) or user_id = (select private.current_app_user_id()));
create policy "company_members_insert_owner" on public.company_members for insert to authenticated
  with check ((select private.is_master()) or company_id = (select private.current_user_company_id()) or user_id = (select private.current_app_user_id()));
create policy "company_members_update_owner" on public.company_members for update to authenticated
  using ((select private.is_master()) or company_id = (select private.current_user_company_id()))
  with check ((select private.is_master()) or company_id = (select private.current_user_company_id()));
create policy "company_members_delete_owner" on public.company_members for delete to authenticated
  using ((select private.is_master()) or company_id = (select private.current_user_company_id()));

-- Builders, Developers & Developments
create policy "builders_select_public" on public.builders for select to anon, authenticated using (true);
create policy "builders_insert_auth" on public.builders for insert to authenticated with check ((select auth.uid()) is not null);
create policy "builders_update_master" on public.builders for update to authenticated using ((select private.is_master())) with check ((select private.is_master()));
create policy "builders_delete_master" on public.builders for delete to authenticated using ((select private.is_master()));

create policy "developers_select_public" on public.developers for select to anon, authenticated using (true);
create policy "developers_insert_auth" on public.developers for insert to authenticated with check ((select auth.uid()) is not null);
create policy "developers_update_master" on public.developers for update to authenticated using ((select private.is_master())) with check ((select private.is_master()));
create policy "developers_delete_master" on public.developers for delete to authenticated using ((select private.is_master()));

create policy "developments_select_public" on public.developments for select to anon, authenticated using (true);
create policy "developments_insert_auth" on public.developments for insert to authenticated with check ((select auth.uid()) is not null);
create policy "developments_update_master" on public.developments for update to authenticated using ((select private.is_master())) with check ((select private.is_master()));
create policy "developments_delete_master" on public.developments for delete to authenticated using ((select private.is_master()));

-- Properties (visibilidade por assinatura garantida na própria RLS!)
create policy "properties_select_visible_or_owner" on public.properties for select to anon, authenticated
  using (
    (select private.is_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
    or private.is_property_visible(created_by_user_id, company_id)
  );
create policy "properties_insert_auth" on public.properties for insert to authenticated
  with check ((select private.is_master()) or created_by_user_id = (select private.current_app_user_id()));
create policy "properties_update_owner" on public.properties for update to authenticated
  using (
    (select private.is_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  )
  with check (
    (select private.is_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  );
create policy "properties_delete_owner" on public.properties for delete to authenticated
  using (
    (select private.is_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  );

-- Property private details: ESTRITAMENTE visível/editável apenas por quem cadastrou o imóvel
create policy "property_private_select_creator_only" on public.property_private_details for select to authenticated
  using (
    exists (
      select 1 from public.properties p
      where p.id = property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  );
create policy "property_private_insert_creator_only" on public.property_private_details for insert to authenticated
  with check (
    exists (
      select 1 from public.properties p
      where p.id = property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  );
create policy "property_private_update_creator_only" on public.property_private_details for update to authenticated
  using (
    exists (
      select 1 from public.properties p
      where p.id = property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  )
  with check (
    exists (
      select 1 from public.properties p
      where p.id = property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  );
create policy "property_private_delete_creator_only" on public.property_private_details for delete to authenticated
  using (
    exists (
      select 1 from public.properties p
      where p.id = property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  );

-- Price history
create policy "price_history_select_public" on public.price_history for select to anon, authenticated using (true);
create policy "price_history_insert_auth" on public.price_history for insert to authenticated
  with check ((select private.is_master()) or user_id = (select private.current_app_user_id()));

-- Subscriptions (100% privada: somente titular ou master)
create policy "subscriptions_select_holder_or_master" on public.subscriptions for select to authenticated
  using (
    (select private.is_master())
    or (holder_type = 'user' and holder_id = (select private.current_app_user_id()))
    or (holder_type = 'company' and holder_id = (select private.current_user_company_id()))
  );
create policy "subscriptions_insert_holder" on public.subscriptions for insert to authenticated
  with check (
    (select private.is_master())
    or (holder_type = 'user' and holder_id = (select private.current_app_user_id()))
    or (holder_type = 'company' and holder_id = (select private.current_user_company_id()))
  );
create policy "subscriptions_update_holder" on public.subscriptions for update to authenticated
  using (
    (select private.is_master())
    or (holder_type = 'user' and holder_id = (select private.current_app_user_id()))
    or (holder_type = 'company' and holder_id = (select private.current_user_company_id()))
  )
  with check (
    (select private.is_master())
    or (holder_type = 'user' and holder_id = (select private.current_app_user_id()))
    or (holder_type = 'company' and holder_id = (select private.current_user_company_id()))
  );
create policy "subscriptions_delete_master" on public.subscriptions for delete to authenticated using ((select private.is_master()));

-- Payments (100% privada, sem DELETE para preservar histórico financeiro)
create policy "payments_select_holder" on public.payments for select to authenticated
  using (
    (select private.is_master())
    or holder_id = (select private.current_app_user_id())
    or holder_id = (select private.current_user_company_id())
  );
create policy "payments_insert_holder" on public.payments for insert to authenticated
  with check (
    (select private.is_master())
    or holder_id = (select private.current_app_user_id())
    or holder_id = (select private.current_user_company_id())
  );
create policy "payments_update_holder" on public.payments for update to authenticated
  using (
    (select private.is_master())
    or holder_id = (select private.current_app_user_id())
    or holder_id = (select private.current_user_company_id())
  )
  with check (
    (select private.is_master())
    or holder_id = (select private.current_app_user_id())
    or holder_id = (select private.current_user_company_id())
  );

-- Property imports
create policy "property_imports_select_owner" on public.property_imports for select to authenticated
  using (
    (select private.is_master())
    or user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  );
create policy "property_imports_insert_owner" on public.property_imports for insert to authenticated
  with check ((select private.is_master()) or user_id = (select private.current_app_user_id()));

-- PDF table links
create policy "pdf_table_links_select_auth" on public.pdf_table_links for select to authenticated using (true);
create policy "pdf_table_links_insert_owner" on public.pdf_table_links for insert to authenticated
  with check ((select private.is_master()) or created_by_user_id = (select private.current_app_user_id()));
create policy "pdf_table_links_update_owner" on public.pdf_table_links for update to authenticated
  using (
    (select private.is_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  )
  with check (
    (select private.is_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  );
create policy "pdf_table_links_delete_owner" on public.pdf_table_links for delete to authenticated
  using (
    (select private.is_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  );

-- Favorites & Search History
create policy "favorites_select_self" on public.favorites for select to authenticated using (user_id = (select private.current_app_user_id()));
create policy "favorites_insert_self" on public.favorites for insert to authenticated with check (user_id = (select private.current_app_user_id()));
create policy "favorites_delete_self" on public.favorites for delete to authenticated using (user_id = (select private.current_app_user_id()));

create policy "search_history_select_self" on public.search_history for select to authenticated using (user_id = (select private.current_app_user_id()));
create policy "search_history_insert_self" on public.search_history for insert to authenticated with check (user_id = (select private.current_app_user_id()));
create policy "search_history_delete_self" on public.search_history for delete to authenticated using (user_id = (select private.current_app_user_id()));

-- Audit logs (imutável: apenas INSERT + SELECT pelo master; sem UPDATE nem DELETE)
create policy "audit_logs_select_master" on public.audit_logs for select to authenticated using ((select private.is_master()));
create policy "audit_logs_insert_self" on public.audit_logs for insert to authenticated
  with check ((select private.is_master()) or user_id = (select private.current_app_user_id()));

-- Notifications
create policy "notifications_select_recipient" on public.notifications for select to authenticated
  using (
    (select private.is_master())
    or target_user_id = (select private.current_app_user_id())
    or target_user_id is null
  );
create policy "notifications_insert_auth" on public.notifications for insert to authenticated
  with check ((select auth.uid()) is not null);

-- Admin messages
create policy "admin_messages_select_recipient" on public.admin_messages for select to authenticated
  using ((select private.is_master()) or scope = 'geral' or (select private.current_app_user_id()) = any(recipient_user_ids));
create policy "admin_messages_insert_master" on public.admin_messages for insert to authenticated with check ((select private.is_master()));
create policy "admin_messages_update_master" on public.admin_messages for update to authenticated using ((select private.is_master())) with check ((select private.is_master()));
create policy "admin_messages_delete_master" on public.admin_messages for delete to authenticated using ((select private.is_master()));

-- Promotional banners (público vê apenas ativos; cliente vê os próprios pedidos; master vê todos)
create policy "banners_select_active_or_owner" on public.promotional_banners for select to anon, authenticated
  using (active = true or (select private.is_master()) or requested_by_user_id = (select private.current_app_user_id()));
create policy "banners_insert_auth" on public.promotional_banners for insert to authenticated
  with check ((select private.is_master()) or requested_by_user_id = (select private.current_app_user_id()));
create policy "banners_update_master_or_requester" on public.promotional_banners for update to authenticated
  using ((select private.is_master()) or requested_by_user_id = (select private.current_app_user_id()))
  with check ((select private.is_master()) or requested_by_user_id = (select private.current_app_user_id()));
create policy "banners_delete_master" on public.promotional_banners for delete to authenticated using ((select private.is_master()));

-- Platform settings
create policy "platform_settings_select_public" on public.platform_settings for select to anon, authenticated using (true);
create policy "platform_settings_insert_master" on public.platform_settings for insert to authenticated with check ((select private.is_master()));
create policy "platform_settings_update_master" on public.platform_settings for update to authenticated using ((select private.is_master())) with check ((select private.is_master()));
create policy "platform_settings_delete_master" on public.platform_settings for delete to authenticated using ((select private.is_master()));

-- Contact messages (formulário público -> somente inserção validada; leitura/gestão apenas master)
create policy "contact_messages_insert_public" on public.contact_messages for insert to anon, authenticated
  with check (char_length(trim(name)) >= 2 and position('@' in email) > 1 and char_length(trim(message)) >= 10);
create policy "contact_messages_select_master" on public.contact_messages for select to authenticated using ((select private.is_master()));
create policy "contact_messages_update_master" on public.contact_messages for update to authenticated using ((select private.is_master())) with check ((select private.is_master()));
create policy "contact_messages_delete_master" on public.contact_messages for delete to authenticated using ((select private.is_master()));
