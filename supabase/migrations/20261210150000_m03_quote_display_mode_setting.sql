-- ==============================================================================
-- MIGRACIÓN: Modalidad de Visualización / Envío de Cotizaciones M03
-- Archivo: supabase/migrations/20261210150000_m03_quote_display_mode_setting.sql
-- ==============================================================================
-- Agrega columna privada `quote_display_mode_default` ('detailed' | 'consolidated')
-- en public.atelier_settings. No altera v_atelier_public_settings.
-- ==============================================================================

BEGIN;

ALTER TABLE public.atelier_settings
    ADD COLUMN IF NOT EXISTS quote_display_mode_default TEXT NOT NULL DEFAULT 'detailed'
    CONSTRAINT atelier_settings_quote_display_mode_check
        CHECK (quote_display_mode_default IN ('detailed', 'consolidated'));

COMMIT;
