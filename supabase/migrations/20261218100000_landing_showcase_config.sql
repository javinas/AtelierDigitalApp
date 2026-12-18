-- ==============================================================================
-- ATELIER DIGITAL — CONFIGURACIÓN PARAMETRIZABLE DE PORTADA WEB (A–F)
-- Migración: supabase/migrations/20261218100000_landing_showcase_config.sql
-- ==============================================================================
-- Tabla singleton public.landing_showcase_config (id = 1) para habilitar,
-- ocultar y parametrizar las secciones editoriales de la landing pública
-- (La Autora & El Atelier, Viaje Bespoke, Verdad Material y Anticipo M09).
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.landing_showcase_config (
    id INT PRIMARY KEY DEFAULT 1 CONSTRAINT landing_showcase_config_singleton CHECK (id = 1),
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.landing_showcase_config IS
    'Parámetros configurables de visibilidad, textos, imágenes y tarjetas de las secciones de la landing pública By Katherine Carroll.';

CREATE OR REPLACE FUNCTION public.touch_landing_showcase_config_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := timezone('utc', now());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_landing_showcase_config_updated_at ON public.landing_showcase_config;
CREATE TRIGGER set_landing_showcase_config_updated_at
    BEFORE UPDATE ON public.landing_showcase_config
    FOR EACH ROW
    EXECUTE FUNCTION public.touch_landing_showcase_config_updated_at();

INSERT INTO public.landing_showcase_config (id, config)
VALUES (1, '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.landing_showcase_config ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.landing_showcase_config FROM PUBLIC;
GRANT SELECT ON TABLE public.landing_showcase_config TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.landing_showcase_config TO authenticated;
GRANT ALL ON TABLE public.landing_showcase_config TO service_role, postgres;

DROP POLICY IF EXISTS "public_read_landing_showcase_config" ON public.landing_showcase_config;
CREATE POLICY "public_read_landing_showcase_config"
    ON public.landing_showcase_config
    FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "staff_insert_landing_showcase_config" ON public.landing_showcase_config;
CREATE POLICY "staff_insert_landing_showcase_config"
    ON public.landing_showcase_config
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin_or_designer());

DROP POLICY IF EXISTS "staff_update_landing_showcase_config" ON public.landing_showcase_config;
CREATE POLICY "staff_update_landing_showcase_config"
    ON public.landing_showcase_config
    FOR UPDATE
    TO authenticated
    USING (public.is_admin_or_designer())
    WITH CHECK (public.is_admin_or_designer());

COMMIT;
