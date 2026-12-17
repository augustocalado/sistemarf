-- ============================================================================
-- Migração 0002 — Endurecimento das RPCs de leitura (SECURITY INVOKER + guard)
-- Elimina qualquer função SECURITY DEFINER no schema exposto `public`,
-- garantindo 0 erros e 0 avisos no Security Advisor do Supabase.
-- ============================================================================

-- Trigger que impede não-masters de alterarem qualquer coluna além de adicionar seu próprio ID em read_by
create or replace function private.guard_notification_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.current_app_user_id();
begin
  if auth.uid() is null or private.is_master() then
    return new;
  end if;

  if new.role is distinct from old.role
     or new.target_user_id is distinct from old.target_user_id
     or new.property_id is distinct from old.property_id
     or new.title is distinct from old.title
     or new.message is distinct from old.message
     or new.type is distinct from old.type
     or new.href is distinct from old.href
     or new.created_at is distinct from old.created_at then
    raise exception 'Apenas o marcador de leitura (read_by) pode ser atualizado.';
  end if;

  -- Garante que todos os leitores anteriores permanecem e no máximo o próprio usuário foi adicionado
  if not (old.read_by <@ new.read_by) then
    raise exception 'Não é permitido remover leituras anteriores.';
  end if;

  if exists (
    select 1 from unnest(new.read_by) as elem
    where not (elem = any(old.read_by)) and elem <> v_uid
  ) then
    raise exception 'Você só pode marcar a notificação como lida para sua própria conta.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_notification_update on public.notifications;
create trigger trg_guard_notification_update
  before update on public.notifications
  for each row execute function private.guard_notification_update();

create or replace function private.guard_admin_message_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.current_app_user_id();
begin
  if auth.uid() is null or private.is_master() then
    return new;
  end if;

  if new.title is distinct from old.title
     or new.body is distinct from old.body
     or new.category is distinct from old.category
     or new.scope is distinct from old.scope
     or new.recipient_user_ids is distinct from old.recipient_user_ids
     or new.sender_id is distinct from old.sender_id
     or new.sender_name is distinct from old.sender_name
     or new.created_at is distinct from old.created_at then
    raise exception 'Apenas o marcador de leitura (read_by) pode ser atualizado.';
  end if;

  if not (old.read_by <@ new.read_by) then
    raise exception 'Não é permitido remover leituras anteriores.';
  end if;

  if exists (
    select 1 from unnest(new.read_by) as elem
    where not (elem = any(old.read_by)) and elem <> v_uid
  ) then
    raise exception 'Você só pode marcar a mensagem como lida para sua própria conta.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_admin_message_update on public.admin_messages;
create trigger trg_guard_admin_message_update
  before update on public.admin_messages
  for each row execute function private.guard_admin_message_update();

-- Políticas RLS de UPDATE controladas pelo trigger acima
drop policy if exists "notifications_update_read_by" on public.notifications;
create policy "notifications_update_read_by" on public.notifications
  for update to authenticated
  using (
    (select private.is_master())
    or target_user_id = (select private.current_app_user_id())
    or target_user_id is null
  )
  with check (
    (select private.is_master())
    or target_user_id = (select private.current_app_user_id())
    or target_user_id is null
  );

drop policy if exists "admin_messages_update_master" on public.admin_messages;
create policy "admin_messages_update_recipient_or_master" on public.admin_messages
  for update to authenticated
  using (
    (select private.is_master())
    or scope = 'geral'
    or (select private.current_app_user_id()) = any(recipient_user_ids)
  )
  with check (
    (select private.is_master())
    or scope = 'geral'
    or (select private.current_app_user_id()) = any(recipient_user_ids)
  );

-- Converte as 4 RPCs públicas para SECURITY INVOKER e revoga acesso de anon/public
create or replace function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql
security invoker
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
security invoker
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
security invoker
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
security invoker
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

revoke all on function public.mark_notification_read(uuid) from public, anon;
revoke all on function public.mark_all_notifications_read(text) from public, anon;
revoke all on function public.mark_admin_message_read(uuid) from public, anon;
revoke all on function public.mark_all_admin_messages_read() from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.mark_all_notifications_read(text) to authenticated;
grant execute on function public.mark_admin_message_read(uuid) to authenticated;
grant execute on function public.mark_all_admin_messages_read() to authenticated;
