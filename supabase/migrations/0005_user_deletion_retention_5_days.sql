-- ============================================================================
-- Sistema FR (Portal Litorâneo) — Retenção de 5 dias e exclusão em cascata
-- ============================================================================
-- Comportamento ao excluir um usuário:
--   1. Acesso no Supabase Auth (`auth.users`) é removido imediatamente.
--   2. Usuário é marcado com `deleted_at = now()` e `purge_after = now() + 5 days`,
--      `status = 'suspended'`, ocultando imediatamente imóveis, banners e empresa
--      exclusiva da vitrine pública, e liberando o e-mail para recadastro.
--   3. Após 5 dias, o job `pg_cron` (`purge_deleted_users_after_5_days`) executa
--      automaticamente `private.purge_expired_deleted_users()` a cada hora e
--      exclui definitivamente o registro do usuário e TUDO ligado a ele em todas
--      as tabelas do banco de dados, além de registrar mídias externas na fila
--      `public.media_deletion_queue`.
-- ============================================================================

create extension if not exists pg_cron;

-- 1. Colunas de quarentena/retenção em public.users
alter table public.users
  add column if not exists deleted_at timestamptz,
  add column if not exists purge_after timestamptz;

-- Substitui UNIQUE global de e-mail por índice único parcial (apenas contas ativas/não excluídas)
alter table public.users drop constraint if exists users_email_key;
create unique index if not exists idx_users_email_active_unique
  on public.users (lower(email))
  where deleted_at is null;

create index if not exists idx_users_purge_after
  on public.users (purge_after)
  where deleted_at is not null;

-- 2. Fila de limpeza de arquivos externos (Cloudflare R2) ligados a usuários excluídos
create table if not exists public.media_deletion_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  media_url text not null,
  purge_after timestamptz not null default (now() + interval '5 days'),
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_media_deletion_queue_pending
  on public.media_deletion_queue (purge_after)
  where processed_at is null;

alter table public.media_deletion_queue enable row level security;

drop policy if exists "media_deletion_queue_master_only" on public.media_deletion_queue;
create policy "media_deletion_queue_master_only"
  on public.media_deletion_queue
  for all
  to authenticated
  using ((select private.is_master()))
  with check ((select private.is_master()));

-- 3. Atualiza RLS de public.users para ocultar usuários em quarentena para não-master
drop policy if exists "users_select_active_or_self" on public.users;
create policy "users_select_active_or_self"
  on public.users
  for select
  to anon, authenticated
  using (
    (status = 'active' and deleted_at is null)
    or (select private.is_master())
    or (id = (select private.current_app_user_id()) and deleted_at is null)
  );

-- 4. Atualiza private.is_property_visible para ocultar imediatamente imóveis de usuários excluídos
create or replace function private.is_property_visible(p_created_by uuid, p_company_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_status text;
  v_user_deleted_at timestamptz;
  v_company_status text;
  v_sub record;
begin
  select u.status, u.deleted_at
    into v_user_status, v_user_deleted_at
    from public.users u
   where u.id = p_created_by;

  if not found or v_user_deleted_at is not null or v_user_status = 'suspended' then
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

-- 5. Função privada de exclusão definitiva em cascata de TUDO ligado ao usuário
create or replace function private.purge_user_cascade(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company_id uuid;
  v_auth_user_id uuid;
  v_avatar_url text;
  v_company_logo_url text;
  v_other_company_users integer := 0;
  v_delete_company boolean := false;
begin
  select u.company_id, u.auth_user_id, u.avatar_url
    into v_company_id, v_auth_user_id, v_avatar_url
    from public.users u
   where u.id = p_user_id;

  if not found then
    return;
  end if;

  -- Verifica se o usuário era o único membro ativo/restante da imobiliária vinculada
  if v_company_id is not null then
    select count(*)
      into v_other_company_users
      from (
        select u2.id from public.users u2 where u2.company_id = v_company_id and u2.id <> p_user_id and u2.deleted_at is null
        union
        select cm.user_id from public.company_members cm
          join public.users u3 on u3.id = cm.user_id
         where cm.company_id = v_company_id and cm.user_id <> p_user_id and u3.deleted_at is null
      ) others;

    v_delete_company := (v_other_company_users = 0);
    if v_delete_company then
      select c.logo_url into v_company_logo_url from public.companies c where c.id = v_company_id;
    end if;
  end if;

  -- Registra URLs de mídia externas na fila de limpeza (para Cloudflare R2)
  if v_avatar_url is not null and v_avatar_url like 'http%' then
    insert into public.media_deletion_queue (user_id, media_url, purge_after)
    values (p_user_id, v_avatar_url, now());
  end if;

  if v_delete_company and v_company_logo_url is not null and v_company_logo_url like 'http%' then
    insert into public.media_deletion_queue (user_id, media_url, purge_after)
    values (p_user_id, v_company_logo_url, now());
  end if;

  insert into public.media_deletion_queue (user_id, media_url, purge_after)
  select p_user_id, img_url, now()
    from public.properties p,
         lateral unnest(p.images) as img_url
   where (p.created_by_user_id = p_user_id or (v_delete_company and p.company_id = v_company_id))
     and img_url like 'http%';

  insert into public.media_deletion_queue (user_id, media_url, purge_after)
  select p_user_id, p.pdf_url, now()
    from public.properties p
   where (p.created_by_user_id = p_user_id or (v_delete_company and p.company_id = v_company_id))
     and p.pdf_url is not null
     and p.pdf_url like 'http%';

  insert into public.media_deletion_queue (user_id, media_url, purge_after)
  select p_user_id, pdf.pdf_url, now()
    from public.pdf_table_links pdf
   where (pdf.created_by_user_id = p_user_id or (v_delete_company and pdf.company_id = v_company_id))
     and pdf.pdf_url like 'http%';

  insert into public.media_deletion_queue (user_id, media_url, purge_after)
  select p_user_id, b.image_url, now()
    from public.promotional_banners b
   where (
           b.requested_by_user_id = p_user_id
           or b.property_id in (
                select p.id from public.properties p
                 where p.created_by_user_id = p_user_id
                    or (v_delete_company and p.company_id = v_company_id)
              )
         )
     and b.image_url like 'http%';

  -- Exclui banners ligados ao usuário ou aos imóveis dele
  delete from public.promotional_banners b
   where b.requested_by_user_id = p_user_id
      or b.property_id in (
           select p.id from public.properties p
            where p.created_by_user_id = p_user_id
               or (v_delete_company and p.company_id = v_company_id)
         );

  -- Exclui importações de planilhas
  delete from public.property_imports pi
   where pi.user_id = p_user_id
      or (v_delete_company and pi.company_id = v_company_id);

  -- Exclui tabelas PDF
  delete from public.pdf_table_links pdf
   where pdf.created_by_user_id = p_user_id
      or (v_delete_company and pdf.company_id = v_company_id);

  -- Exclui histórico de preços criado pelo usuário
  delete from public.price_history ph
   where ph.user_id = p_user_id;

  -- Exclui favoritos e histórico de buscas
  delete from public.favorites f where f.user_id = p_user_id;
  delete from public.search_history sh where sh.user_id = p_user_id;

  -- Exclui imóveis do usuário (e da empresa órfã) -> cascateia property_private_details, price_history, favorites
  delete from public.properties p
   where p.created_by_user_id = p_user_id
      or (v_delete_company and p.company_id = v_company_id);

  -- Exclui notificações direcionadas e limpa referências em read_by
  delete from public.notifications n where n.target_user_id = p_user_id;
  update public.notifications
     set read_by = array_remove(read_by, p_user_id)
   where p_user_id = any(read_by);

  -- Exclui mensagens enviadas pelo usuário, remove de destinatários e apaga individuais órfãs
  delete from public.admin_messages am where am.sender_id = p_user_id;
  update public.admin_messages
     set recipient_user_ids = array_remove(recipient_user_ids, p_user_id),
         read_by = array_remove(read_by, p_user_id)
   where p_user_id = any(recipient_user_ids) or p_user_id = any(read_by);
  delete from public.admin_messages
   where scope = 'individual' and coalesce(array_length(recipient_user_ids, 1), 0) = 0;

  -- Exclui pagamentos e assinaturas do usuário (e da empresa órfã)
  delete from public.payments pay
   where pay.holder_id = p_user_id
      or (v_delete_company and pay.holder_id = v_company_id);

  delete from public.subscriptions sub
   where (sub.holder_type = 'user' and sub.holder_id = p_user_id)
      or (v_delete_company and sub.holder_type = 'company' and sub.holder_id = v_company_id);

  -- Exclui logs de auditoria ligados ao usuário
  delete from public.audit_logs al
   where al.user_id = p_user_id
      or al.entity_id = p_user_id::text;

  -- Exclui vínculos de membro de imobiliária
  delete from public.company_members cm where cm.user_id = p_user_id;

  -- Exclui o registro do usuário em public.users
  delete from public.users where id = p_user_id;

  -- Exclui a imobiliária caso não haja nenhum outro membro ativo
  if v_delete_company and v_company_id is not null then
    delete from public.companies where id = v_company_id;
  end if;

  -- Garantia extra: remove qualquer resquício em auth.users
  if v_auth_user_id is not null then
    delete from auth.users where id = v_auth_user_id;
  end if;
  delete from auth.users where id = p_user_id;
end;
$$;

-- 6. Função executada pelo pg_cron a cada hora para limpar usuários após 5 dias
create or replace function private.purge_expired_deleted_users()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rec record;
  v_count integer := 0;
begin
  for v_rec in
    select u.id
      from public.users u
     where u.deleted_at is not null
       and u.purge_after is not null
       and u.purge_after <= now()
  loop
    perform private.purge_user_cascade(v_rec.id);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- Segurança estrita: funções de purga NÃO podem ser chamadas por anon ou authenticated
revoke all on function private.purge_user_cascade(uuid) from public, anon, authenticated;
revoke all on function private.purge_expired_deleted_users() from public, anon, authenticated;

-- 7. Agenda execução automática horária via pg_cron
do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid from cron.job where jobname = 'purge_deleted_users_after_5_days'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'purge_deleted_users_after_5_days',
    '0 * * * *',
    $cron$select private.purge_expired_deleted_users();$cron$
  );
end;
$$;
