-- ==============================================================================
-- ATELIER DIGITAL — M15: SELECCIÓN INDIVIDUAL DE DESTINATARIOS POR CAMPAÑA
-- Archivo: supabase/migrations/20261225203000_m15_campaign_recipient_selection.sql
-- ==============================================================================
-- Agrega columna opcional y retrocompatible `target_recipient_emails TEXT[]`:
--   - NULL (o vacío): envía a todos los contactos Opt-In de `target_segments`.
--   - Array de correos normalizados: envía EXCLUSIVAMENTE a esas personas elegidas,
--     verificando siempre al momento del envío que mantengan `status = 'subscribed'`
--     (doble candado Ley 1581/2012 & Ley 2300/2023).
-- ==============================================================================

BEGIN;

ALTER TABLE public.marketing_campaigns
    ADD COLUMN IF NOT EXISTS target_recipient_emails TEXT[];

COMMIT;
