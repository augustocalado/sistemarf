-- ============================================================================
-- Migração 0009 — Comissão da venda (restrita a autenticados) e Condições de Pagamento
-- ============================================================================
-- 1. Condições de pagamento públicas (exibidas e filtráveis no site e no painel):
--    • payment_direct_financing (Financiamento Direto)
--    • payment_bank_financing (Financiamento Bancário)
--    • payment_mcmv (Minha Casa Minha Vida)
--    • direct_financing_down_payment (Valor de entrada para financiamento direto)
--    • is_multipropriedade (Imóvel de multipropriedade — permite filtrar "Desabilitar Multipropriedade")
--    • below_appraisal (Preço abaixo do laudo)
--    • accepts_exchange (Aceita Permuta)
-- 2. Comissão da venda isolada em `public.property_broker_details` com RLS
--    exclusiva para `authenticated` (corretores, imobiliárias, admin e master),
--    nunca exposta para `anon` (front-end público).
-- ============================================================================

alter table public.properties
  add column if not exists payment_direct_financing boolean not null default false,
  add column if not exists payment_bank_financing boolean not null default false,
  add column if not exists payment_mcmv boolean not null default false,
  add column if not exists direct_financing_down_payment numeric(14, 2),
  add column if not exists is_multipropriedade boolean not null default false,
  add column if not exists below_appraisal boolean not null default false,
  add column if not exists accepts_exchange boolean not null default false;

create index if not exists idx_properties_payment_flags
  on public.properties (payment_direct_financing, payment_bank_financing, payment_mcmv, accepts_exchange, below_appraisal, is_multipropriedade);

create table if not exists public.property_broker_details (
  property_id uuid primary key references public.properties (id) on delete cascade,
  sales_commission text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.property_broker_details enable row level security;

-- Somente usuários autenticados (corretores, imobiliárias, admin e master) podem ler a comissão
drop policy if exists "property_broker_details_select_authenticated" on public.property_broker_details;
create policy "property_broker_details_select_authenticated"
  on public.property_broker_details
  for select
  to authenticated
  using (true);

drop policy if exists "property_broker_details_insert_owner" on public.property_broker_details;
create policy "property_broker_details_insert_owner"
  on public.property_broker_details
  for insert
  to authenticated
  with check (
    (select private.is_admin_or_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_id
        and (
          p.created_by_user_id = (select private.current_app_user_id())
          or (p.company_id is not null and p.company_id = (select private.current_user_company_id()))
        )
    )
  );

drop policy if exists "property_broker_details_update_owner" on public.property_broker_details;
create policy "property_broker_details_update_owner"
  on public.property_broker_details
  for update
  to authenticated
  using (
    (select private.is_admin_or_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_id
        and (
          p.created_by_user_id = (select private.current_app_user_id())
          or (p.company_id is not null and p.company_id = (select private.current_user_company_id()))
        )
    )
  )
  with check (
    (select private.is_admin_or_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_id
        and (
          p.created_by_user_id = (select private.current_app_user_id())
          or (p.company_id is not null and p.company_id = (select private.current_user_company_id()))
        )
    )
  );

drop policy if exists "property_broker_details_delete_owner" on public.property_broker_details;
create policy "property_broker_details_delete_owner"
  on public.property_broker_details
  for delete
  to authenticated
  using (
    (select private.is_admin_or_master())
    or exists (
      select 1 from public.properties p
      where p.id = property_id
        and (
          p.created_by_user_id = (select private.current_app_user_id())
          or (p.company_id is not null and p.company_id = (select private.current_user_company_id()))
        )
    )
  );
