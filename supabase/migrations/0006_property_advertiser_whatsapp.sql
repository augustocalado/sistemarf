-- ============================================================================
-- Sistema FR (Portal Litorâneo) — WhatsApp público do anunciante no imóvel
-- ============================================================================
-- Mantém `property_private_details.owner_contact` 100% privado (somente autor)
-- e adiciona `advertiser_whatsapp` em `public.properties` para atendimento
-- direto no WhatsApp quando o cliente clicar no botão do anúncio.
-- ============================================================================

alter table public.properties
  add column if not exists advertiser_whatsapp text not null default '';
