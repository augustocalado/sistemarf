-- ============================================================================
-- Migração 0012 — Hardening de Segurança (RLS + Privilégios + LGPD)
-- ============================================================================
-- Resolve:
--   • C1: Isolamento estrito entre usuários em properties, property_broker_details,
--         pdf_table_links, companies e company_members (sem auto-vínculo e sem
--         company_id arbitrário no INSERT).
--   • C2: Bloqueio total de INSERT/UPDATE/DELETE direto via REST em subscriptions
--         e payments para titulares (somente Master ou Edge Functions via service_role).
--   • C3: Acesso completo do Administrador Master em property_private_details e
--         todos os recursos gerenciáveis ("o admin master pode tudo").
--   • A1: Restrição de colunas públicas de public.users para anon (LGPD — nunca
--         expõe email, auth_user_id, plan_id, last_access_at, deleted_at, purge_after).
--   • A2: Restrição de INSERT/DELETE em notifications apenas para Master (e service_role).
--   • A3: Correção da auto-comparação de company_id em property_contact_events.
--   • M1: Restrição de INSERT em price_history apenas ao dono do imóvel ou Master.
--   • M2: Revogação de privilégios amplos (TRUNCATE/TRIGGER/REFERENCES e escrita anon).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- C2: subscriptions e payments — escrita somente Master (e service_role)
-- ----------------------------------------------------------------------------

drop policy if exists "subscriptions_insert_holder" on public.subscriptions;
drop policy if exists "subscriptions_update_holder" on public.subscriptions;
drop policy if exists "subscriptions_delete_master" on public.subscriptions;

create policy "subscriptions_insert_master"
  on public.subscriptions
  for insert
  to authenticated
  with check ((select private.is_master()));

create policy "subscriptions_update_master"
  on public.subscriptions
  for update
  to authenticated
  using ((select private.is_master()))
  with check ((select private.is_master()));

create policy "subscriptions_delete_master"
  on public.subscriptions
  for delete
  to authenticated
  using ((select private.is_master()));

drop policy if exists "payments_insert_holder" on public.payments;
drop policy if exists "payments_update_holder" on public.payments;
drop policy if exists "payments_delete_master" on public.payments;

create policy "payments_insert_master"
  on public.payments
  for insert
  to authenticated
  with check ((select private.is_master()));

create policy "payments_update_master"
  on public.payments
  for update
  to authenticated
  using ((select private.is_master()))
  with check ((select private.is_master()));

create policy "payments_delete_master"
  on public.payments
  for delete
  to authenticated
  using ((select private.is_master()));

-- ----------------------------------------------------------------------------
-- C1: Isolamento estrito entre usuários (companies, company_members, properties,
--     property_broker_details e pdf_table_links) + C3 (Master pode tudo)
-- ----------------------------------------------------------------------------

-- companies: somente Master cria/exclui; somente Master ou conta 'company' da própria empresa atualiza
drop policy if exists "companies_insert_auth" on public.companies;
drop policy if exists "companies_update_owner_or_master" on public.companies;

create policy "companies_insert_master"
  on public.companies
  for insert
  to authenticated
  with check ((select private.is_master()));

create policy "companies_update_owner_or_master"
  on public.companies
  for update
  to authenticated
  using (
    (select private.is_master())
    or (
      (select private.is_company_account())
      and id = (select private.current_user_company_id())
    )
  )
  with check (
    (select private.is_master())
    or (
      (select private.is_company_account())
      and id = (select private.current_user_company_id())
    )
  );

-- company_members: remove auto-vínculo arbitrário e impede corretor comum de alterar equipe
drop policy if exists "company_members_insert_owner" on public.company_members;
drop policy if exists "company_members_update_owner" on public.company_members;
drop policy if exists "company_members_delete_owner" on public.company_members;
drop policy if exists "company_members_select_auth" on public.company_members;

create policy "company_members_select_scoped"
  on public.company_members
  for select
  to authenticated
  using (
    (select private.is_master())
    or user_id = (select private.current_app_user_id())
    or (
      (select private.is_company_account())
      and company_id = (select private.current_user_company_id())
    )
  );

create policy "company_members_insert_owner"
  on public.company_members
  for insert
  to authenticated
  with check (
    (select private.is_master())
    or (
      (select private.is_company_account())
      and company_id = (select private.current_user_company_id())
    )
  );

create policy "company_members_update_owner"
  on public.company_members
  for update
  to authenticated
  using (
    (select private.is_master())
    or (
      (select private.is_company_account())
      and company_id = (select private.current_user_company_id())
    )
  )
  with check (
    (select private.is_master())
    or (
      (select private.is_company_account())
      and company_id = (select private.current_user_company_id())
    )
  );

create policy "company_members_delete_owner"
  on public.company_members
  for delete
  to authenticated
  using (
    (select private.is_master())
    or (
      (select private.is_company_account())
      and company_id = (select private.current_user_company_id())
    )
  );

-- properties:
-- • INSERT valida created_by_user_id e impede company_id de outra empresa
-- • UPDATE/DELETE apenas pelo criador ou pelo Admin Master (nenhum usuário edita conteúdo de outro)
drop policy if exists "properties_insert_auth" on public.properties;
drop policy if exists "properties_update_owner" on public.properties;
drop policy if exists "properties_delete_owner" on public.properties;

create policy "properties_insert_auth"
  on public.properties
  for insert
  to authenticated
  with check (
    (select private.is_master())
    or (
      created_by_user_id = (select private.current_app_user_id())
      and (
        company_id is null
        or company_id = (select private.current_user_company_id())
      )
    )
  );

create policy "properties_update_owner"
  on public.properties
  for update
  to authenticated
  using (
    (select private.is_master())
    or created_by_user_id = (select private.current_app_user_id())
  )
  with check (
    (select private.is_master())
    or (
      created_by_user_id = (select private.current_app_user_id())
      and (
        company_id is null
        or company_id = (select private.current_user_company_id())
      )
    )
  );

create policy "properties_delete_owner"
  on public.properties
  for delete
  to authenticated
  using (
    (select private.is_master())
    or created_by_user_id = (select private.current_app_user_id())
  );

-- property_broker_details (comissão): leitura autenticados; escrita apenas criador ou Master
drop policy if exists "property_broker_details_insert_owner" on public.property_broker_details;
drop policy if exists "property_broker_details_update_owner" on public.property_broker_details;
drop policy if exists "property_broker_details_delete_owner" on public.property_broker_details;

create policy "property_broker_details_insert_owner"
  on public.property_broker_details
  for insert
  to authenticated
  with check (
    (select private.is_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  );

create policy "property_broker_details_update_owner"
  on public.property_broker_details
  for update
  to authenticated
  using (
    (select private.is_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  )
  with check (
    (select private.is_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  );

create policy "property_broker_details_delete_owner"
  on public.property_broker_details
  for delete
  to authenticated
  using (
    (select private.is_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  );

-- pdf_table_links: escrita apenas criador (com company_id válido) ou Master
drop policy if exists "pdf_table_links_insert_owner" on public.pdf_table_links;
drop policy if exists "pdf_table_links_update_owner" on public.pdf_table_links;
drop policy if exists "pdf_table_links_delete_owner" on public.pdf_table_links;

create policy "pdf_table_links_insert_owner"
  on public.pdf_table_links
  for insert
  to authenticated
  with check (
    (select private.is_master())
    or (
      created_by_user_id = (select private.current_app_user_id())
      and (
        company_id is null
        or company_id = (select private.current_user_company_id())
      )
    )
  );

create policy "pdf_table_links_update_owner"
  on public.pdf_table_links
  for update
  to authenticated
  using (
    (select private.is_master())
    or created_by_user_id = (select private.current_app_user_id())
  )
  with check (
    (select private.is_master())
    or (
      created_by_user_id = (select private.current_app_user_id())
      and (
        company_id is null
        or company_id = (select private.current_user_company_id())
      )
    )
  );

create policy "pdf_table_links_delete_owner"
  on public.pdf_table_links
  for delete
  to authenticated
  using (
    (select private.is_master())
    or created_by_user_id = (select private.current_app_user_id())
  );

-- ----------------------------------------------------------------------------
-- C3: property_private_details — Master pode tudo; demais somente próprio imóvel
-- ----------------------------------------------------------------------------

drop policy if exists "property_private_select_creator_only" on public.property_private_details;
drop policy if exists "property_private_insert_creator_only" on public.property_private_details;
drop policy if exists "property_private_update_creator_only" on public.property_private_details;
drop policy if exists "property_private_delete_creator_only" on public.property_private_details;

create policy "property_private_select_creator_or_master"
  on public.property_private_details
  for select
  to authenticated
  using (
    (select private.is_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_private_details.property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  );

create policy "property_private_insert_creator_or_master"
  on public.property_private_details
  for insert
  to authenticated
  with check (
    (select private.is_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_private_details.property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  );

create policy "property_private_update_creator_or_master"
  on public.property_private_details
  for update
  to authenticated
  using (
    (select private.is_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_private_details.property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  )
  with check (
    (select private.is_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_private_details.property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  );

create policy "property_private_delete_creator_or_master"
  on public.property_private_details
  for delete
  to authenticated
  using (
    (select private.is_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_private_details.property_id
        and p.created_by_user_id = (select private.current_app_user_id())
    )
  );

-- ----------------------------------------------------------------------------
-- A1: public.users para anon (LGPD — sem email, plan_id, auth_user_id, last_access_at)
-- ----------------------------------------------------------------------------

drop policy if exists "users_select_active_or_self" on public.users;

create policy "users_select_anon_advertisers"
  on public.users
  for select
  to anon
  using (
    status = 'active'
    and deleted_at is null
    and (
      role in ('broker', 'company')
      or exists (
        select 1 from public.properties p
        where p.created_by_user_id = users.id
      )
    )
  );

create policy "users_select_authenticated"
  on public.users
  for select
  to authenticated
  using (
    (status = 'active' and deleted_at is null)
    or (select private.is_master())
    or (id = (select private.current_app_user_id()) and deleted_at is null)
  );

-- ----------------------------------------------------------------------------
-- A2: notifications — apenas Master (e service_role) cria/exclui notificações
-- ----------------------------------------------------------------------------

drop policy if exists "notifications_insert_auth" on public.notifications;
drop policy if exists "notifications_delete_master" on public.notifications;

create policy "notifications_insert_master"
  on public.notifications
  for insert
  to authenticated
  with check ((select private.is_master()));

create policy "notifications_delete_master"
  on public.notifications
  for delete
  to authenticated
  using ((select private.is_master()));

-- ----------------------------------------------------------------------------
-- A3: property_contact_events — corrige auto-comparação de company_id
-- ----------------------------------------------------------------------------

drop policy if exists "property_contact_events_insert_anon" on public.property_contact_events;
drop policy if exists "property_contact_events_insert_auth" on public.property_contact_events;

create policy "property_contact_events_insert_anon"
  on public.property_contact_events
  for insert
  to anon
  with check (
    viewer_user_id is null
    and exists (
      select 1
      from public.properties p
      where p.id = property_contact_events.property_id
        and p.created_by_user_id = property_contact_events.advertiser_user_id
        and p.company_id is not distinct from property_contact_events.company_id
    )
  );

create policy "property_contact_events_insert_auth"
  on public.property_contact_events
  for insert
  to authenticated
  with check (
    (viewer_user_id is null or viewer_user_id = (select private.current_app_user_id()))
    and exists (
      select 1
      from public.properties p
      where p.id = property_contact_events.property_id
        and p.created_by_user_id = property_contact_events.advertiser_user_id
        and p.company_id is not distinct from property_contact_events.company_id
    )
  );

-- ----------------------------------------------------------------------------
-- M1: price_history — apenas o dono do imóvel ou Master insere histórico
-- ----------------------------------------------------------------------------

drop policy if exists "price_history_insert_auth" on public.price_history;

create policy "price_history_insert_owner_or_master"
  on public.price_history
  for insert
  to authenticated
  with check (
    (select private.is_master())
    or (
      user_id = (select private.current_app_user_id())
      and exists (
        select 1 from public.properties p
        where p.id = price_history.property_id
          and p.created_by_user_id = (select private.current_app_user_id())
      )
    )
  );

-- ----------------------------------------------------------------------------
-- M2: Revisão de GRANTs — menor privilégio para anon e authenticated
-- ----------------------------------------------------------------------------

-- Remove privilégios DDL/estruturais desnecessários em todas as tabelas do schema public
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- Remove toda escrita anônima e reabilita INSERT apenas nas 2 tabelas públicas legítimas
revoke insert, update, delete on all tables in schema public from anon;
grant insert on table public.contact_messages to anon;
grant insert on table public.property_contact_events to anon;

-- Remove SELECT anônimo de todas as tabelas privadas/internas
revoke select on table
  public.admin_messages,
  public.audit_logs,
  public.company_members,
  public.contact_messages,
  public.email_unsubscribes,
  public.favorites,
  public.master_emails,
  public.media_deletion_queue,
  public.notifications,
  public.payments,
  public.pdf_table_links,
  public.property_broker_details,
  public.property_contact_events,
  public.property_imports,
  public.property_private_details,
  public.search_history,
  public.subscriptions
from anon;

-- A1 (column-level GRANT): anon lê apenas colunas públicas não sensíveis de public.users
revoke select on table public.users from anon;
grant select (
  id,
  name,
  phone,
  role,
  creci,
  specialty,
  bio,
  company_id,
  avatar_url,
  instagram_url,
  facebook_url,
  tiktok_url,
  city,
  state,
  status,
  created_at
) on table public.users to anon;
