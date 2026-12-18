-- ============================================================================
-- Migração 0007 — Central de E-mails do Master (Envio e Recebimento via Resend)
-- ============================================================================
-- Acesso estritamente restrito ao Administrador Master via RLS (`private.is_master()`).
-- Armazena e-mails enviados (com imóveis anexados em HTML) e e-mails recebidos
-- via Resend Inbound (webhook + sincronização sob demanda).
-- ============================================================================

create table if not exists public.master_emails (
  id uuid primary key default gen_random_uuid(),
  direction text not null check (direction in ('outbound', 'inbound')),
  status text not null default 'sent' check (status in ('sent', 'delivered', 'received', 'failed')),
  resend_email_id text unique,
  from_email text not null,
  to_emails text[] not null default '{}',
  reply_to text,
  subject text not null default '',
  body_text text not null default '',
  body_html text not null default '',
  property_ids uuid[] not null default '{}',
  property_snapshots jsonb not null default '[]'::jsonb,
  in_reply_to_id uuid references public.master_emails (id) on delete set null,
  message_id text,
  is_read boolean not null default false,
  error_message text,
  created_by_user_id uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_master_emails_direction_created
  on public.master_emails (direction, created_at desc);

create index if not exists idx_master_emails_unread_inbound
  on public.master_emails (created_at desc)
  where direction = 'inbound' and is_read = false;

create index if not exists idx_master_emails_created_by
  on public.master_emails (created_by_user_id);

create index if not exists idx_master_emails_in_reply_to
  on public.master_emails (in_reply_to_id)
  where in_reply_to_id is not null;

alter table public.master_emails enable row level security;

drop policy if exists "master_emails_select_master" on public.master_emails;
create policy "master_emails_select_master"
  on public.master_emails
  for select
  to authenticated
  using ((select private.is_master()));

drop policy if exists "master_emails_insert_master" on public.master_emails;
create policy "master_emails_insert_master"
  on public.master_emails
  for insert
  to authenticated
  with check ((select private.is_master()));

drop policy if exists "master_emails_update_master" on public.master_emails;
create policy "master_emails_update_master"
  on public.master_emails
  for update
  to authenticated
  using ((select private.is_master()))
  with check ((select private.is_master()));

drop policy if exists "master_emails_delete_master" on public.master_emails;
create policy "master_emails_delete_master"
  on public.master_emails
  for delete
  to authenticated
  using ((select private.is_master()));
