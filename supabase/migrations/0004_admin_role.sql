-- ============================================================================
-- Migração 0004 — Perfil Administrador (admin — não master)
-- Escopo estrito: apenas cadastros e moderação
--   • Imóveis, Empreendimentos, Construtoras/Incorporadoras, Banners e Importações/PDFs
--   • Sem acesso administrativo a Usuários, Empresas, Planos, Assinaturas,
--     Pagamentos, Auditoria, Mensagens, Contatos ou Configurações
--   • Sem acesso a `property_private_details` de outros usuários
-- ============================================================================

alter table public.users drop constraint if exists users_role_check;
alter table public.users add constraint users_role_check check (role in ('master', 'admin', 'broker', 'company'));

alter table public.notifications drop constraint if exists notifications_role_check;
alter table public.notifications add constraint notifications_role_check check (role in ('master', 'admin', 'broker', 'company'));

create or replace function private.is_admin_or_master()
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
      and u.role in ('master', 'admin')
      and u.status <> 'suspended'
  );
$$;

revoke all on function private.is_admin_or_master() from public;
grant execute on function private.is_admin_or_master() to authenticated, anon;

-- Garante que não-masters nunca possam criar/promover para 'master' nem 'admin'
create or replace function private.guard_users_mutation()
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
    if not private.is_public_signup_allowed() then
      raise exception 'Cadastro público desativado pelo administrador.';
    end if;
    if new.role in ('master', 'admin') then
      raise exception 'Apenas o Administrador Master pode criar contas administrativas.';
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

-- Permite que admin (moderação) aprove/ative banners
create or replace function private.guard_banner_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or private.is_admin_or_master() then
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
      raise exception 'Somente administradores podem ativar banners.';
    end if;
    if new.payment_status = 'pago' and old.payment_status is distinct from 'pago' then
      raise exception 'Somente administradores podem confirmar pagamento de banners.';
    end if;
    return new;
  end if;

  return new;
end;
$$;

-- Políticas RLS ampliadas APENAS para o escopo de cadastros e moderação:

-- Builders, Developers & Developments
drop policy if exists "builders_update_master" on public.builders;
create policy "builders_update_admin" on public.builders for update to authenticated
  using ((select private.is_admin_or_master())) with check ((select private.is_admin_or_master()));
drop policy if exists "builders_delete_master" on public.builders;
create policy "builders_delete_admin" on public.builders for delete to authenticated
  using ((select private.is_admin_or_master()));

drop policy if exists "developers_update_master" on public.developers;
create policy "developers_update_admin" on public.developers for update to authenticated
  using ((select private.is_admin_or_master())) with check ((select private.is_admin_or_master()));
drop policy if exists "developers_delete_master" on public.developers;
create policy "developers_delete_admin" on public.developers for delete to authenticated
  using ((select private.is_admin_or_master()));

drop policy if exists "developments_update_master" on public.developments;
create policy "developments_update_admin" on public.developments for update to authenticated
  using ((select private.is_admin_or_master())) with check ((select private.is_admin_or_master()));
drop policy if exists "developments_delete_master" on public.developments;
create policy "developments_delete_admin" on public.developments for delete to authenticated
  using ((select private.is_admin_or_master()));

-- Properties (sem abrir property_private_details!)
drop policy if exists "properties_select_visible_or_owner" on public.properties;
create policy "properties_select_visible_or_owner" on public.properties for select to anon, authenticated
  using (
    (select private.is_admin_or_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
    or private.is_property_visible(created_by_user_id, company_id)
  );
drop policy if exists "properties_insert_auth" on public.properties;
create policy "properties_insert_auth" on public.properties for insert to authenticated
  with check ((select private.is_admin_or_master()) or created_by_user_id = (select private.current_app_user_id()));
drop policy if exists "properties_update_owner" on public.properties;
create policy "properties_update_owner" on public.properties for update to authenticated
  using (
    (select private.is_admin_or_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  )
  with check (
    (select private.is_admin_or_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  );
drop policy if exists "properties_delete_owner" on public.properties;
create policy "properties_delete_owner" on public.properties for delete to authenticated
  using (
    (select private.is_admin_or_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  );

drop policy if exists "price_history_insert_auth" on public.price_history;
create policy "price_history_insert_auth" on public.price_history for insert to authenticated
  with check ((select private.is_admin_or_master()) or user_id = (select private.current_app_user_id()));

-- Promotional banners
drop policy if exists "banners_select_active_or_owner" on public.promotional_banners;
create policy "banners_select_active_or_owner" on public.promotional_banners for select to anon, authenticated
  using (active = true or (select private.is_admin_or_master()) or requested_by_user_id = (select private.current_app_user_id()));
drop policy if exists "banners_insert_auth" on public.promotional_banners;
create policy "banners_insert_auth" on public.promotional_banners for insert to authenticated
  with check ((select private.is_admin_or_master()) or requested_by_user_id = (select private.current_app_user_id()));
drop policy if exists "banners_update_master_or_requester" on public.promotional_banners;
create policy "banners_update_admin_or_requester" on public.promotional_banners for update to authenticated
  using ((select private.is_admin_or_master()) or requested_by_user_id = (select private.current_app_user_id()))
  with check ((select private.is_admin_or_master()) or requested_by_user_id = (select private.current_app_user_id()));
drop policy if exists "banners_delete_master" on public.promotional_banners;
create policy "banners_delete_admin" on public.promotional_banners for delete to authenticated
  using ((select private.is_admin_or_master()));

-- Property imports & PDF table links
drop policy if exists "property_imports_select_owner" on public.property_imports;
create policy "property_imports_select_owner" on public.property_imports for select to authenticated
  using (
    (select private.is_admin_or_master())
    or user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  );
drop policy if exists "property_imports_insert_owner" on public.property_imports;
create policy "property_imports_insert_owner" on public.property_imports for insert to authenticated
  with check ((select private.is_admin_or_master()) or user_id = (select private.current_app_user_id()));

drop policy if exists "pdf_table_links_insert_owner" on public.pdf_table_links;
create policy "pdf_table_links_insert_owner" on public.pdf_table_links for insert to authenticated
  with check ((select private.is_admin_or_master()) or created_by_user_id = (select private.current_app_user_id()));
drop policy if exists "pdf_table_links_update_owner" on public.pdf_table_links;
create policy "pdf_table_links_update_owner" on public.pdf_table_links for update to authenticated
  using (
    (select private.is_admin_or_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  )
  with check (
    (select private.is_admin_or_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  );
drop policy if exists "pdf_table_links_delete_owner" on public.pdf_table_links;
create policy "pdf_table_links_delete_owner" on public.pdf_table_links for delete to authenticated
  using (
    (select private.is_admin_or_master())
    or created_by_user_id = (select private.current_app_user_id())
    or (company_id is not null and company_id = (select private.current_user_company_id()))
  );
