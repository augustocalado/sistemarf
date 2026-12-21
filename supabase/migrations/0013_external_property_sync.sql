-- ============================================================================
-- Migração 0013 — Suporte a sincronização segura de imóveis externos
-- ============================================================================
-- Permite rastrear imóveis sincronizados de fontes externas somente-leitura
-- (ex.: kfimoveis) sem nunca interferir nos imóveis cadastrados diretamente no
-- Portal Litorâneo.
-- ============================================================================

alter table public.properties
  add column if not exists external_source text,
  add column if not exists external_id text;

create unique index if not exists properties_external_source_id_uidx
  on public.properties (external_source, external_id)
  where external_source is not null and external_id is not null;

create index if not exists properties_external_source_idx
  on public.properties (external_source)
  where external_source is not null;
