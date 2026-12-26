-- ==============================================================================
-- ATELIER DIGITAL — FIX PERMISOS SQL (GRANTS) MÓDULO M15 CAMPAÑAS & BOLETINES
-- Archivo: supabase/migrations/20261225200000_grant_m15_tables_authenticated.sql
-- ==============================================================================
-- Otorga privilegios explícitos al rol `authenticated` sobre las tablas operativas
-- de M15 (todas protegidas por políticas RLS estrictas).
-- Mantiene `public.marketing_email_secrets` 100% aislada (solo service_role).
-- ==============================================================================

BEGIN;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.marketing_email_preferences TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.marketing_email_config TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.marketing_campaigns TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.marketing_campaign_recipients TO authenticated;
GRANT SELECT ON TABLE public.marketing_campaign_events TO authenticated;

-- Garantizar que marketing_email_secrets siga 100% inaccesible desde el navegador
REVOKE ALL ON TABLE public.marketing_email_secrets FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.marketing_email_secrets TO service_role, postgres;

-- Asegurar acceso completo a service_role para Edge Functions
GRANT ALL ON TABLE public.marketing_email_preferences TO service_role;
GRANT ALL ON TABLE public.marketing_email_config TO service_role;
GRANT ALL ON TABLE public.marketing_campaigns TO service_role;
GRANT ALL ON TABLE public.marketing_campaign_recipients TO service_role;
GRANT ALL ON TABLE public.marketing_campaign_events TO service_role;

COMMIT;
