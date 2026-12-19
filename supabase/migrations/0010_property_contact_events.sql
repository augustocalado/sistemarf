-- ============================================================================
-- Migração 0010 — Rastreamento mensal de contatos nos imóveis por anunciante
-- ============================================================================
-- Registra cada clique de contato (WhatsApp público, WhatsApp interno, telefone
-- ou e-mail) em um imóvel, permitindo:
--   • Painel Master: acompanhar contatos mensais por anunciante e por imóvel
--   • Painel do Corretor: ver quantos contatos recebeu no mês nos seus imóveis
--   • Painel da Imobiliária: ver quantos contatos a imobiliária recebeu no mês
-- ============================================================================

create or replace function private.is_company_account()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
    select 1
    from public.users u
    where (u.id = auth.uid() or u.auth_user_id = auth.uid())
      and u.role = 'company'
      and u.status <> 'suspended'
  );
$$;

create table if not exists public.property_contact_events (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  advertiser_user_id uuid not null references public.users (id) on delete cascade,
  company_id uuid references public.companies (id) on delete set null,
  channel text not null default 'whatsapp_public'
    check (channel in ('whatsapp_public', 'whatsapp_internal', 'phone', 'email')),
  viewer_user_id uuid references public.users (id) on delete set null,
  source_path text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_property_contact_events_created_at
  on public.property_contact_events (created_at desc);

create index if not exists idx_property_contact_events_advertiser_created
  on public.property_contact_events (advertiser_user_id, created_at desc);

create index if not exists idx_property_contact_events_company_created
  on public.property_contact_events (company_id, created_at desc)
  where company_id is not null;

create index if not exists idx_property_contact_events_property_created
  on public.property_contact_events (property_id, created_at desc);

alter table public.property_contact_events enable row level security;

revoke all on table public.property_contact_events from anon, authenticated;
grant insert on table public.property_contact_events to anon, authenticated;
grant select on table public.property_contact_events to authenticated;
grant delete on table public.property_contact_events to authenticated;

-- Visitantes públicos (anon) podem registrar clique apenas em imóveis visíveis e sem viewer_user_id
drop policy if exists "property_contact_events_insert_anon" on public.property_contact_events;
create policy "property_contact_events_insert_anon"
  on public.property_contact_events
  for insert
  to anon
  with check (
    viewer_user_id is null
    and exists (
      select 1
      from public.properties p
      where p.id = property_id
        and p.created_by_user_id = advertiser_user_id
        and p.company_id is not distinct from company_id
    )
  );

-- Usuários autenticados podem registrar clique vinculando viewer_user_id apenas à própria conta (ou null)
drop policy if exists "property_contact_events_insert_auth" on public.property_contact_events;
create policy "property_contact_events_insert_auth"
  on public.property_contact_events
  for insert
  to authenticated
  with check (
    (viewer_user_id is null or viewer_user_id = (select private.current_app_user_id()))
    and exists (
      select 1
      from public.properties p
      where p.id = property_id
        and p.created_by_user_id = advertiser_user_id
        and p.company_id is not distinct from company_id
    )
  );

-- Leitura: Master/Admin veem tudo; Corretor vê apenas os contatos dos próprios imóveis;
-- Imobiliária vê os contatos dos próprios imóveis e dos imóveis vinculados à sua empresa.
drop policy if exists "property_contact_events_select_scoped" on public.property_contact_events;
create policy "property_contact_events_select_scoped"
  on public.property_contact_events
  for select
  to authenticated
  using (
    (select private.is_admin_or_master())
    or advertiser_user_id = (select private.current_app_user_id())
    or (
      (select private.is_company_account())
      and company_id is not null
      and company_id = (select private.current_user_company_id())
    )
  );

-- Exclusão somente por Master/Admin
drop policy if exists "property_contact_events_delete_admin" on public.property_contact_events;
create policy "property_contact_events_delete_admin"
  on public.property_contact_events
  for delete
  to authenticated
  using ((select private.is_admin_or_master()));
