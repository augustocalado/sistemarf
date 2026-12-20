-- ============================================================================
-- Migração 0011 — Links de redes sociais (Instagram, Facebook e TikTok)
-- ============================================================================
-- Campos opcionais para corretores (users), imobiliárias (companies) e
-- sobrescrita opcional por anúncio (properties).
-- ============================================================================

alter table public.users
  add column if not exists instagram_url text not null default '',
  add column if not exists facebook_url text not null default '',
  add column if not exists tiktok_url text not null default '';

alter table public.companies
  add column if not exists instagram_url text not null default '',
  add column if not exists facebook_url text not null default '',
  add column if not exists tiktok_url text not null default '';

alter table public.properties
  add column if not exists instagram_url text not null default '',
  add column if not exists facebook_url text not null default '',
  add column if not exists tiktok_url text not null default '';
