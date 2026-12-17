-- ============================================================================
-- Migração 0003 — Bloqueio de cadastro público e endurecimento extra de RLS
-- Quando `platform_settings.data->>'allowPublicSignup'` for 'false', o próprio
-- PostgreSQL recusa qualquer INSERT em `public.users` ou `public.companies`
-- vindo de usuários que não sejam Administrador Master.
-- ============================================================================

create or replace function private.is_public_signup_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select (ps.data ->> 'allowPublicSignup')::boolean
       from public.platform_settings ps
      where ps.id = 'default'
      limit 1),
    false
  );
$$;

revoke all on function private.is_public_signup_allowed() from public;
grant execute on function private.is_public_signup_allowed() to authenticated, anon;

create or replace function private.guard_users_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Chamadas internas de administração (SQL Editor / service_role) ou Master autenticado
  if auth.uid() is null or private.is_master() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if not private.is_public_signup_allowed() then
      raise exception 'Cadastro público desativado pelo administrador.';
    end if;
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

-- Impede criação de empresas por terceiros quando cadastro público estiver fechado
drop policy if exists "companies_insert_auth" on public.companies;
create policy "companies_insert_auth" on public.companies for insert to authenticated
  with check ((select private.is_master()) or (select private.is_public_signup_allowed()));
