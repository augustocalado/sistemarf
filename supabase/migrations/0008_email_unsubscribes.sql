-- ============================================================================
-- Migração 0008 — Lista de descadastramento (LGPD / Unsubscribe) de e-mails
-- ============================================================================
-- Armazena e-mails que clicaram em "Descadastrar" no rodapé dos e-mails
-- enviados pela Central de E-mails do Master.
-- ============================================================================

create table if not exists public.email_unsubscribes (
  email text primary key,
  reason text not null default 'Solicitado pelo destinatário no rodapé do e-mail',
  unsubscribed_at timestamptz not null default now()
);

alter table public.email_unsubscribes enable row level security;

drop policy if exists "email_unsubscribes_master_only" on public.email_unsubscribes;
create policy "email_unsubscribes_master_only"
  on public.email_unsubscribes
  for all
  to authenticated
  using ((select private.is_master()))
  with check ((select private.is_master()));
