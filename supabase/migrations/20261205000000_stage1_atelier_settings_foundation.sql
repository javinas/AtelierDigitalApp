-- ==============================================================================
-- ATELIER DIGITAL — MIGRACIÓN ETAPA 1B: CENTRO DE CONFIGURACIÓN DEL ATELIER
-- Archivo: supabase/migrations/20261205000000_stage1_atelier_settings_foundation.sql
-- ==============================================================================
-- ESTADO: MIGRACIÓN LOCAL REVISABLE — NO APLICAR SIN AUTORIZACIÓN EXPRESA.
-- COMPATIBILIDAD: PostgreSQL 17.x (Supabase), transaccional, aditiva e idempotente.
--
-- Alcance estrictamente aditivo e idempotente (cero DROP TABLE/COLUMN/VIEW,
-- cero sobrescritura de la fila singleton id=1 existente ni de buckets previos):
-- 1. Extiende public.atelier_settings con exactamente 18 columnas atómicas
--    (9 existentes + 18 nuevas = 27 columnas totales).
-- 2. Actualiza las políticas RLS de public.atelier_settings para habilitar
--    SELECT/INSERT/UPDATE a los roles 'admin' y 'designer' mediante la función
--    hardened existente public.is_admin_or_designer() (bloqueado para anon/client).
-- 3. Crea el rol lector mínimo NOLOGIN atelier_public_settings_reader con
--    GRANT SELECT estrictamente a nivel de columna sobre las 16 columnas públicas
--    aprobadas (+ id únicamente para WHERE id = 1 sin proyectarlo) y la vista
--    SECURITY BARRIER / SECURITY INVOKER = FALSE public.v_atelier_public_settings
--    (sin SELECT *, excluyendo tax_id/NIT, address, parámetros comerciales,
--    instrucciones bancarias y metadatos de auditoría).
--    Aplica transferencia certificada PG 17 de propiedad (GRANT CREATE temporal
--    sobre public durante ALTER VIEW ... OWNER TO y REVOKE CREATE inmediato,
--    más patrón idempotente de owner transitorio para 2ª ejecución).
-- 4. Provisiona fail-closed el bucket público dedicado 'brand-assets' (solo
--    PNG/JPG/WEBP <= 2 MB; prohibido SVG): lo crea si no existe, valida
--    coincidencia exacta si ya existe y aborta con error explícito si tiene
--    configuración incompatible (cero modificación silenciosa).
-- 5. Endurece las 4 políticas de storage.objects para 'brand-assets' validando
--    rutas seguras (logo/ y editorial/, sin '..', sin SVG, <= 240 chars) en
--    SELECT, INSERT, UPDATE (tanto USING como WITH CHECK) y DELETE (USING),
--    sin alterar client-photos, commercial-assets ni design-assets.
-- 6. Ejecuta post-checks intra-transaccionales exhaustivos antes de COMMIT.
-- ==============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ==============================================================================
-- FASE 0: PREFLIGHT DE DEPENDENCIAS (FAIL-CLOSED)
-- ==============================================================================
DO $$
BEGIN
    IF pg_catalog.to_regclass('public.atelier_settings') IS NULL THEN
        RAISE EXCEPTION 'Preflight fallido: la tabla public.atelier_settings no existe.'
            USING ERRCODE = '42P01';
    END IF;

    IF pg_catalog.to_regprocedure('public.is_admin_or_designer()') IS NULL THEN
        RAISE EXCEPTION 'Preflight fallido: la función public.is_admin_or_designer() no existe.'
            USING ERRCODE = '42883';
    END IF;

    IF pg_catalog.to_regprocedure('public.handle_updated_at()') IS NULL THEN
        RAISE EXCEPTION 'Preflight fallido: la función public.handle_updated_at() no existe.'
            USING ERRCODE = '42883';
    END IF;

    IF pg_catalog.to_regclass('storage.buckets') IS NULL
       OR pg_catalog.to_regclass('storage.objects') IS NULL THEN
        RAISE EXCEPTION 'Preflight fallido: el esquema storage (buckets/objects) no está disponible.'
            USING ERRCODE = '42P01';
    END IF;
END;
$$;

-- ==============================================================================
-- FASE 1: EXTENSIÓN ADITIVA DE public.atelier_settings (+18 COLUMNAS ATÓMICAS)
-- ==============================================================================
-- Nota: Preserva intacta la fila singleton id=1 existente sin sobrescribir
-- commercial_name, contact_email, contact_phone, language, currency ni date_format.

ALTER TABLE public.atelier_settings
    -- Sección 1: Identidad del Atelier (9 nuevas columnas)
    ADD COLUMN IF NOT EXISTS logo_storage_path TEXT NULL,
    ADD COLUMN IF NOT EXISTS address TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT 'Barranquilla',
    ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'Colombia',
    ADD COLUMN IF NOT EXISTS tax_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS whatsapp_number TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS instagram_handle TEXT NOT NULL DEFAULT '@carrollkatherine',
    ADD COLUMN IF NOT EXISTS creative_director_name TEXT NOT NULL DEFAULT 'Katherine Carroll',
    ADD COLUMN IF NOT EXISTS creative_director_title TEXT NOT NULL DEFAULT 'Directora Creativa · Diseñadora',
    -- Sección 2: Preferencias Generales (3 nuevas columnas)
    ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'America/Bogota',
    ADD COLUMN IF NOT EXISTS decimal_separator TEXT NOT NULL DEFAULT ',',
    ADD COLUMN IF NOT EXISTS thousands_separator TEXT NOT NULL DEFAULT '.',
    -- Sección 3: Parámetros Comerciales Predeterminados (6 nuevas columnas)
    ADD COLUMN IF NOT EXISTS default_advance_pct NUMERIC(5, 2) NOT NULL DEFAULT 50.00,
    ADD COLUMN IF NOT EXISTS default_tax_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS default_quote_validity_days INTEGER NOT NULL DEFAULT 15,
    ADD COLUMN IF NOT EXISTS default_delivery_days INTEGER NOT NULL DEFAULT 30,
    ADD COLUMN IF NOT EXISTS default_quote_terms TEXT NOT NULL DEFAULT
        E'1. El inicio de patronaje y corte requiere la cancelación del anticipo acordado.\n2. Incluye dos (2) sesiones de fitting y prueba de glasilla sobre clienta.\n3. Saldo restante pagadero contra entrega final de la prenda terminada.\n4. Propiedad intelectual y autoría del diseño exclusivo de Katherine Carroll.',
    ADD COLUMN IF NOT EXISTS default_payment_instructions TEXT NOT NULL DEFAULT '';

-- Comentarios de catálogo
COMMENT ON TABLE public.atelier_settings IS
    'Configuración global única (singleton id=1) de Atelier Digital. Lectura y edición reservadas a roles admin y designer mediante RLS public.is_admin_or_designer().';
COMMENT ON COLUMN public.atelier_settings.logo_storage_path IS 'Ruta relativa segura en bucket brand-assets (solo PNG/JPG/WEBP, sin SVG).';
COMMENT ON COLUMN public.atelier_settings.address IS 'Dirección física interna del atelier (PRIVADA: excluida de v_atelier_public_settings por decisión D2).';
COMMENT ON COLUMN public.atelier_settings.city IS 'Ciudad pública oficial del atelier (por defecto Barranquilla).';
COMMENT ON COLUMN public.atelier_settings.country IS 'País público oficial del atelier (por defecto Colombia).';
COMMENT ON COLUMN public.atelier_settings.tax_id IS 'NIT o identificación tributaria interna (PRIVADA: nunca expuesta en vistas públicas ni portal M09; uso condicional en PDF A4).';
COMMENT ON COLUMN public.atelier_settings.whatsapp_number IS 'Número comercial de WhatsApp del atelier.';
COMMENT ON COLUMN public.atelier_settings.instagram_handle IS 'Cuenta oficial de Instagram del atelier.';
COMMENT ON COLUMN public.atelier_settings.creative_director_name IS 'Nombre de firma de la directora creativa.';
COMMENT ON COLUMN public.atelier_settings.creative_director_title IS 'Cargo editorial de la directora creativa.';
COMMENT ON COLUMN public.atelier_settings.timezone IS 'Zona horaria oficial del atelier (America/Bogota por defecto).';
COMMENT ON COLUMN public.atelier_settings.decimal_separator IS 'Separador decimal preferido para visualización numérica (coma o punto).';
COMMENT ON COLUMN public.atelier_settings.thousands_separator IS 'Separador de miles preferido para visualización numérica (punto o coma).';
COMMENT ON COLUMN public.atelier_settings.default_advance_pct IS 'Porcentaje de anticipo predeterminado (0-100) solo para nuevas operaciones; nunca altera históricos.';
COMMENT ON COLUMN public.atelier_settings.default_tax_rate_pct IS 'Porcentaje de impuesto/IVA predeterminado (0-100; default 0.00 sin asumir 19%) solo para nuevas operaciones.';
COMMENT ON COLUMN public.atelier_settings.default_quote_validity_days IS 'Días de vigencia predeterminados para nuevas cotizaciones (1-365).';
COMMENT ON COLUMN public.atelier_settings.default_delivery_days IS 'Plazo estimado de entrega predeterminado en días (1-365) para nuevas cotizaciones.';
COMMENT ON COLUMN public.atelier_settings.default_quote_terms IS 'Plantilla predeterminada de términos y condiciones comerciales (PRIVADA/INTERNA).';
COMMENT ON COLUMN public.atelier_settings.default_payment_instructions IS 'Instrucciones de pago / datos bancarios predeterminados (PRIVADA/SENSIBLE: excluida de vista pública).';

-- ==============================================================================
-- FASE 2: RESTRICCIONES CHECK IDEMPOTENTES
-- ==============================================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_constraint
        WHERE conrelid = 'public.atelier_settings'::regclass
          AND conname = 'chk_atelier_settings_logo_path_safe'
    ) THEN
        ALTER TABLE public.atelier_settings
            ADD CONSTRAINT chk_atelier_settings_logo_path_safe CHECK (
                logo_storage_path IS NULL
                OR (
                    pg_catalog.char_length(logo_storage_path) <= 240
                    AND pg_catalog.strpos(logo_storage_path, pg_catalog.chr(13)) = 0
                    AND pg_catalog.strpos(logo_storage_path, pg_catalog.chr(10)) = 0
                    AND pg_catalog.strpos(logo_storage_path, pg_catalog.chr(92)) = 0
                    AND logo_storage_path NOT LIKE '%..%'
                    AND logo_storage_path ~* '^(logo|editorial)/[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp)$'
                )
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_constraint
        WHERE conrelid = 'public.atelier_settings'::regclass
          AND conname = 'chk_atelier_settings_identity_lengths'
    ) THEN
        ALTER TABLE public.atelier_settings
            ADD CONSTRAINT chk_atelier_settings_identity_lengths CHECK (
                pg_catalog.char_length(pg_catalog.btrim(city)) >= 2
                AND pg_catalog.char_length(city) <= 100
                AND pg_catalog.char_length(pg_catalog.btrim(country)) >= 2
                AND pg_catalog.char_length(country) <= 100
                AND pg_catalog.char_length(address) <= 300
                AND pg_catalog.char_length(tax_id) <= 60
                AND pg_catalog.char_length(whatsapp_number) <= 30
                AND pg_catalog.char_length(instagram_handle) <= 80
                AND pg_catalog.char_length(pg_catalog.btrim(creative_director_name)) >= 2
                AND pg_catalog.char_length(creative_director_name) <= 120
                AND pg_catalog.char_length(creative_director_title) <= 120
                AND pg_catalog.strpos(city, pg_catalog.chr(13)) = 0
                AND pg_catalog.strpos(city, pg_catalog.chr(10)) = 0
                AND pg_catalog.strpos(country, pg_catalog.chr(13)) = 0
                AND pg_catalog.strpos(country, pg_catalog.chr(10)) = 0
                AND pg_catalog.strpos(tax_id, pg_catalog.chr(13)) = 0
                AND pg_catalog.strpos(tax_id, pg_catalog.chr(10)) = 0
                AND pg_catalog.strpos(whatsapp_number, pg_catalog.chr(13)) = 0
                AND pg_catalog.strpos(whatsapp_number, pg_catalog.chr(10)) = 0
                AND pg_catalog.strpos(instagram_handle, pg_catalog.chr(13)) = 0
                AND pg_catalog.strpos(instagram_handle, pg_catalog.chr(10)) = 0
                AND pg_catalog.strpos(creative_director_name, pg_catalog.chr(13)) = 0
                AND pg_catalog.strpos(creative_director_name, pg_catalog.chr(10)) = 0
                AND pg_catalog.strpos(creative_director_title, pg_catalog.chr(13)) = 0
                AND pg_catalog.strpos(creative_director_title, pg_catalog.chr(10)) = 0
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_constraint
        WHERE conrelid = 'public.atelier_settings'::regclass
          AND conname = 'chk_atelier_settings_timezone'
    ) THEN
        ALTER TABLE public.atelier_settings
            ADD CONSTRAINT chk_atelier_settings_timezone CHECK (
                timezone IN (
                    'America/Bogota',
                    'America/New_York',
                    'America/Mexico_City',
                    'Europe/Madrid',
                    'UTC'
                )
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_constraint
        WHERE conrelid = 'public.atelier_settings'::regclass
          AND conname = 'chk_atelier_settings_separators'
    ) THEN
        ALTER TABLE public.atelier_settings
            ADD CONSTRAINT chk_atelier_settings_separators CHECK (
                decimal_separator IN (',', '.')
                AND thousands_separator IN ('.', ',')
                AND decimal_separator <> thousands_separator
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_constraint
        WHERE conrelid = 'public.atelier_settings'::regclass
          AND conname = 'chk_atelier_settings_commercial_ranges'
    ) THEN
        ALTER TABLE public.atelier_settings
            ADD CONSTRAINT chk_atelier_settings_commercial_ranges CHECK (
                default_advance_pct >= 0 AND default_advance_pct <= 100
                AND default_tax_rate_pct >= 0 AND default_tax_rate_pct <= 100
                AND default_quote_validity_days >= 1 AND default_quote_validity_days <= 365
                AND default_delivery_days >= 1 AND default_delivery_days <= 365
                AND pg_catalog.char_length(default_quote_terms) <= 4000
                AND pg_catalog.char_length(default_payment_instructions) <= 2000
            );
    END IF;
END;
$$;

-- ==============================================================================
-- FASE 3: GOBERNANZA RLS EN public.atelier_settings (DECISIÓN D4)
-- ==============================================================================
-- Admin y Designer pueden consultar y actualizar la configuración institucional.
-- Anon y Client permanecen estrictamente bloqueados en la tabla base.
-- DELETE no se concede a authenticated (protege la fila singleton id=1).

ALTER TABLE public.atelier_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.atelier_settings FROM PUBLIC;
REVOKE ALL ON TABLE public.atelier_settings FROM anon;
REVOKE ALL ON TABLE public.atelier_settings FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.atelier_settings TO authenticated;
GRANT ALL ON TABLE public.atelier_settings TO service_role, postgres;

DROP POLICY IF EXISTS "Solo administradores pueden consultar la configuración" ON public.atelier_settings;
DROP POLICY IF EXISTS "admin_designer_atelier_settings_select" ON public.atelier_settings;
CREATE POLICY "admin_designer_atelier_settings_select"
    ON public.atelier_settings
    FOR SELECT
    TO authenticated
    USING (public.is_admin_or_designer());

DROP POLICY IF EXISTS "Solo administradores pueden modificar la configuración" ON public.atelier_settings;
DROP POLICY IF EXISTS "admin_designer_atelier_settings_update" ON public.atelier_settings;
CREATE POLICY "admin_designer_atelier_settings_update"
    ON public.atelier_settings
    FOR UPDATE
    TO authenticated
    USING (public.is_admin_or_designer() AND id = 1)
    WITH CHECK (public.is_admin_or_designer() AND id = 1 AND updated_by = auth.uid());

DROP POLICY IF EXISTS "Solo administradores pueden insertar la configuración inicial" ON public.atelier_settings;
DROP POLICY IF EXISTS "admin_designer_atelier_settings_insert" ON public.atelier_settings;
CREATE POLICY "admin_designer_atelier_settings_insert"
    ON public.atelier_settings
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin_or_designer()
        AND id = 1
        AND (updated_by = auth.uid() OR updated_by IS NULL)
    );

-- ==============================================================================
-- FASE 4: ROL LECTOR MÍNIMO Y VISTA PÚBLICA SEGURA (DECISIONES D2 y D3)
-- ==============================================================================
-- Lista positiva estricta de 16 columnas públicas.
-- NUNCA expone: id, address, tax_id (NIT), default_advance_pct,
-- default_tax_rate_pct, default_quote_validity_days, default_delivery_days,
-- default_quote_terms, default_payment_instructions, updated_at, updated_by.
-- Cero SELECT *.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'atelier_public_settings_reader') THEN
        CREATE ROLE atelier_public_settings_reader
            NOLOGIN
            NOSUPERUSER
            NOCREATEDB
            NOCREATEROLE
            NOINHERIT
            NOBYPASSRLS;
    END IF;
END;
$$;

-- Privilegios mínimos sobre esquema public (solo USAGE; CREATE se otorga únicamente
-- de forma efímera durante ALTER VIEW ... OWNER TO y se revoca inmediatamente después)
REVOKE ALL ON SCHEMA public FROM atelier_public_settings_reader;
GRANT USAGE ON SCHEMA public TO atelier_public_settings_reader;

-- Privilegios exclusivamente sobre las 16 columnas de la lista positiva pública
REVOKE ALL ON TABLE public.atelier_settings FROM atelier_public_settings_reader;
GRANT SELECT (
    commercial_name,
    logo_storage_path,
    city,
    country,
    contact_email,
    contact_phone,
    whatsapp_number,
    instagram_handle,
    creative_director_name,
    creative_director_title,
    language,
    currency,
    date_format,
    timezone,
    decimal_separator,
    thousands_separator
) ON public.atelier_settings TO atelier_public_settings_reader;

-- SELECT en id únicamente para evaluar WHERE s.id = 1 dentro de la vista;
-- id NO se proyecta en public.v_atelier_public_settings.
GRANT SELECT (id) ON public.atelier_settings TO atelier_public_settings_reader;

DROP POLICY IF EXISTS "public_reader_atelier_settings_select" ON public.atelier_settings;
CREATE POLICY "public_reader_atelier_settings_select"
    ON public.atelier_settings
    FOR SELECT
    TO atelier_public_settings_reader
    USING (id = 1);

-- Registrar OID previo de la vista (para garantizar preservación en 2ª ejecución)
DO $$
BEGIN
    IF pg_catalog.to_regclass('public.v_atelier_public_settings') IS NOT NULL THEN
        PERFORM pg_catalog.set_config(
            'atelier.stage1b_public_settings_view_oid',
            ('public.v_atelier_public_settings'::regclass)::oid::text,
            true
        );
    ELSE
        PERFORM pg_catalog.set_config('atelier.stage1b_public_settings_view_oid', '', true);
    END IF;
END;
$$;

-- Patrón certificado PG 17 para idempotencia en 2ª ejecución:
-- Si la vista ya existe bajo atelier_public_settings_reader, transferir propiedad
-- temporalmente a postgres (con restitución inmediata de INHERIT FALSE).
GRANT atelier_public_settings_reader TO postgres WITH INHERIT TRUE, SET TRUE;

DO $$
BEGIN
    IF pg_catalog.to_regclass('public.v_atelier_public_settings') IS NOT NULL THEN
        EXECUTE 'ALTER VIEW public.v_atelier_public_settings OWNER TO postgres';
    END IF;
END;
$$;

GRANT atelier_public_settings_reader TO postgres WITH INHERIT FALSE, SET TRUE;

CREATE OR REPLACE VIEW public.v_atelier_public_settings
    WITH (security_barrier = true, security_invoker = false) AS
SELECT
    s.commercial_name,
    s.logo_storage_path,
    s.city,
    s.country,
    s.contact_email,
    s.contact_phone,
    s.whatsapp_number,
    s.instagram_handle,
    s.creative_director_name,
    s.creative_director_title,
    s.language,
    s.currency,
    s.date_format,
    s.timezone,
    s.decimal_separator,
    s.thousands_separator
FROM public.atelier_settings s
WHERE s.id = 1;

COMMENT ON VIEW public.v_atelier_public_settings IS
    'Proyección pública de solo lectura con lista positiva de 16 columnas institucionales de Atelier Digital. Excluye estrictamente NIT (tax_id), dirección interna (address), parámetros comerciales, instrucciones bancarias y auditoría.';

-- Transferencia segura de propiedad en PostgreSQL 17:
-- 1) Conceder CREATE sobre public únicamente para la sentencia ALTER VIEW ... OWNER TO.
-- 2) Transferir propiedad al rol lector mínimo atelier_public_settings_reader.
-- 3) Revocar CREATE inmediatamente después para conservar únicamente privilegios mínimos.
GRANT CREATE ON SCHEMA public TO atelier_public_settings_reader;
ALTER VIEW public.v_atelier_public_settings OWNER TO atelier_public_settings_reader;
REVOKE CREATE ON SCHEMA public FROM atelier_public_settings_reader;

-- Reafirmar ACLs mínimas de solo lectura bajo el rol propietario (grantor PG 17)
SET LOCAL ROLE atelier_public_settings_reader;
REVOKE ALL ON public.v_atelier_public_settings FROM PUBLIC;
REVOKE ALL ON public.v_atelier_public_settings FROM anon, authenticated;
GRANT SELECT ON public.v_atelier_public_settings TO anon, authenticated;
RESET ROLE;

-- ==============================================================================
-- FASE 5: BUCKET DEDICADO 'brand-assets' (FAIL-CLOSED) Y POLÍTICAS STORAGE (D1)
-- ==============================================================================
-- Separado de client-photos, commercial-assets y design-assets (que permanecen
-- privados e intactos). Solo PNG/JPG/WEBP <= 2 MB; prohibido SVG.
-- Si el bucket ya existe, valida coincidencia exacta de configuración y aborta
-- con error explícito ante cualquier discrepancia (cero modificación silenciosa).

DO $$
DECLARE
    v_bucket RECORD;
    v_normalized_mimes TEXT[];
    v_expected_mimes CONSTANT TEXT[] := ARRAY['image/jpeg', 'image/png', 'image/webp'];
BEGIN
    SELECT id, name, public, file_size_limit, allowed_mime_types
    INTO v_bucket
    FROM storage.buckets
    WHERE id = 'brand-assets';

    IF NOT FOUND THEN
        INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
        VALUES (
            'brand-assets',
            'brand-assets',
            true,
            2097152,
            ARRAY['image/png', 'image/jpeg', 'image/webp']
        );
    ELSE
        IF v_bucket.allowed_mime_types IS NOT NULL THEN
            SELECT pg_catalog.array_agg(pg_catalog.lower(pg_catalog.btrim(m)) ORDER BY pg_catalog.lower(pg_catalog.btrim(m)))
            INTO v_normalized_mimes
            FROM unnest(v_bucket.allowed_mime_types) AS m;
        ELSE
            v_normalized_mimes := NULL;
        END IF;

        IF v_bucket.name IS DISTINCT FROM 'brand-assets'
           OR v_bucket.public IS DISTINCT FROM true
           OR v_bucket.file_size_limit IS DISTINCT FROM 2097152
           OR v_normalized_mimes IS DISTINCT FROM v_expected_mimes THEN
            RAISE EXCEPTION
                'Preflight de bucket fallido: el bucket preexistente "brand-assets" tiene configuración incompatible (name=%, public=%, file_size_limit=%, allowed_mime_types=%). Esperado: name=brand-assets, public=true, file_size_limit=2097152, allowed_mime_types={image/jpeg,image/png,image/webp}. No se modificó el bucket.',
                v_bucket.name,
                v_bucket.public,
                v_bucket.file_size_limit,
                v_bucket.allowed_mime_types
                USING ERRCODE = '22023';
        END IF;
    END IF;
END;
$$;

-- Políticas de storage.objects estrictamente acotadas a bucket_id = 'brand-assets'
-- y al patrón seguro de rutas logo/ o editorial/ en PNG/JPG/WEBP (<= 240 chars,
-- sin '..', sin CR/LF/backslash, sin SVG).

DROP POLICY IF EXISTS "public_select_brand_assets" ON storage.objects;
CREATE POLICY "public_select_brand_assets"
    ON storage.objects
    FOR SELECT
    TO anon, authenticated
    USING (
        bucket_id = 'brand-assets'
        AND pg_catalog.char_length(name) <= 240
        AND pg_catalog.strpos(name, pg_catalog.chr(13)) = 0
        AND pg_catalog.strpos(name, pg_catalog.chr(10)) = 0
        AND pg_catalog.strpos(name, pg_catalog.chr(92)) = 0
        AND name NOT LIKE '%..%'
        AND name ~* '^(logo|editorial)/[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp)$'
    );

DROP POLICY IF EXISTS "admin_designer_insert_brand_assets" ON storage.objects;
CREATE POLICY "admin_designer_insert_brand_assets"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'brand-assets'
        AND public.is_admin_or_designer()
        AND pg_catalog.char_length(name) <= 240
        AND pg_catalog.strpos(name, pg_catalog.chr(13)) = 0
        AND pg_catalog.strpos(name, pg_catalog.chr(10)) = 0
        AND pg_catalog.strpos(name, pg_catalog.chr(92)) = 0
        AND name NOT LIKE '%..%'
        AND name ~* '^(logo|editorial)/[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp)$'
    );

DROP POLICY IF EXISTS "admin_designer_update_brand_assets" ON storage.objects;
CREATE POLICY "admin_designer_update_brand_assets"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'brand-assets'
        AND public.is_admin_or_designer()
        AND pg_catalog.char_length(name) <= 240
        AND pg_catalog.strpos(name, pg_catalog.chr(13)) = 0
        AND pg_catalog.strpos(name, pg_catalog.chr(10)) = 0
        AND pg_catalog.strpos(name, pg_catalog.chr(92)) = 0
        AND name NOT LIKE '%..%'
        AND name ~* '^(logo|editorial)/[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp)$'
    )
    WITH CHECK (
        bucket_id = 'brand-assets'
        AND public.is_admin_or_designer()
        AND pg_catalog.char_length(name) <= 240
        AND pg_catalog.strpos(name, pg_catalog.chr(13)) = 0
        AND pg_catalog.strpos(name, pg_catalog.chr(10)) = 0
        AND pg_catalog.strpos(name, pg_catalog.chr(92)) = 0
        AND name NOT LIKE '%..%'
        AND name ~* '^(logo|editorial)/[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp)$'
    );

DROP POLICY IF EXISTS "admin_designer_delete_brand_assets" ON storage.objects;
CREATE POLICY "admin_designer_delete_brand_assets"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'brand-assets'
        AND public.is_admin_or_designer()
        AND pg_catalog.char_length(name) <= 240
        AND pg_catalog.strpos(name, pg_catalog.chr(13)) = 0
        AND pg_catalog.strpos(name, pg_catalog.chr(10)) = 0
        AND pg_catalog.strpos(name, pg_catalog.chr(92)) = 0
        AND name NOT LIKE '%..%'
        AND name ~* '^(logo|editorial)/[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp)$'
    );

-- ==============================================================================
-- FASE 6: POST-CHECKS INTRA-TRANSACCIONALES (GARANTÍA ATÓMICA FAIL-CLOSED)
-- ==============================================================================
DO $$
DECLARE
    v_prev_oid TEXT := pg_catalog.current_setting('atelier.stage1b_public_settings_view_oid', true);
    v_view_cols TEXT[];
    v_expected_view_cols CONSTANT TEXT[] := ARRAY[
        'commercial_name',
        'logo_storage_path',
        'city',
        'country',
        'contact_email',
        'contact_phone',
        'whatsapp_number',
        'instagram_handle',
        'creative_director_name',
        'creative_director_title',
        'language',
        'currency',
        'date_format',
        'timezone',
        'decimal_separator',
        'thousands_separator'
    ];
    v_forbidden_reader_cols CONSTANT TEXT[] := ARRAY[
        'address',
        'tax_id',
        'default_advance_pct',
        'default_tax_rate_pct',
        'default_quote_validity_days',
        'default_delivery_days',
        'default_quote_terms',
        'default_payment_instructions',
        'updated_at',
        'updated_by'
    ];
    v_col TEXT;
    v_total_table_cols INTEGER;
    v_policy_count INTEGER;
    v_bucket RECORD;
    v_normalized_mimes TEXT[];
BEGIN
    -- 6.1 Verificar 27 columnas exactas en public.atelier_settings
    SELECT pg_catalog.count(*) INTO v_total_table_cols
    FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = 'public.atelier_settings'::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped;

    IF v_total_table_cols <> 27 THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: public.atelier_settings debe tener exactamente 27 columnas (actual: %).', v_total_table_cols
            USING ERRCODE = '42703';
    END IF;

    -- 6.2 Preservar OID de la vista en re-ejecución
    IF v_prev_oid IS NOT NULL AND v_prev_oid <> '' THEN
        IF (('public.v_atelier_public_settings'::regclass)::oid::text IS DISTINCT FROM v_prev_oid) THEN
            RAISE EXCEPTION 'POST-CHECK FALLIDO: el OID previo de public.v_atelier_public_settings fue alterado.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    -- 6.3 Verificar owner, security_barrier=true y security_invoker=false en la vista pública
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON c.relnamespace = n.oid
        JOIN pg_catalog.pg_roles r ON c.relowner = r.oid
        WHERE n.nspname = 'public'
          AND c.relkind = 'v'
          AND c.relname = 'v_atelier_public_settings'
          AND r.rolname = 'atelier_public_settings_reader'
          AND 'security_barrier=true' = ANY(c.reloptions)
          AND 'security_invoker=false' = ANY(c.reloptions)
    ) THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: public.v_atelier_public_settings debe tener owner atelier_public_settings_reader, security_barrier=true y security_invoker=false.'
            USING ERRCODE = '42501';
    END IF;

    -- 6.4 Verificar lista positiva exacta de 16 columnas en public.v_atelier_public_settings
    SELECT pg_catalog.array_agg(a.attname::text ORDER BY a.attnum)
    INTO v_view_cols
    FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = 'public.v_atelier_public_settings'::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped;

    IF v_view_cols IS DISTINCT FROM v_expected_view_cols THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: columnas inesperadas en public.v_atelier_public_settings (%).', v_view_cols
            USING ERRCODE = '42703';
    END IF;

    -- 6.5 Verificar atributos endurecidos y privilegios mínimos de atelier_public_settings_reader
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_roles
        WHERE rolname = 'atelier_public_settings_reader'
          AND rolcanlogin = false
          AND rolsuper = false
          AND rolcreatedb = false
          AND rolcreaterole = false
          AND rolinherit = false
          AND rolbypassrls = false
    ) THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: atributos de seguridad inválidos en atelier_public_settings_reader.'
            USING ERRCODE = '42501';
    END IF;

    IF pg_catalog.has_schema_privilege('atelier_public_settings_reader', 'public', 'CREATE')
       OR NOT pg_catalog.has_schema_privilege('atelier_public_settings_reader', 'public', 'USAGE')
       OR (
           pg_catalog.to_regnamespace('auth') IS NOT NULL
           AND (
               pg_catalog.has_schema_privilege('atelier_public_settings_reader', 'auth', 'USAGE')
               OR pg_catalog.has_schema_privilege('atelier_public_settings_reader', 'auth', 'CREATE')
           )
       )
       OR pg_catalog.has_schema_privilege('atelier_public_settings_reader', 'storage', 'USAGE')
       OR pg_catalog.has_schema_privilege('atelier_public_settings_reader', 'storage', 'CREATE') THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: atelier_public_settings_reader conserva privilegios indebidos de esquema.'
            USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_auth_members m
        JOIN pg_catalog.pg_roles r ON m.roleid = r.oid
        JOIN pg_catalog.pg_roles mbr ON m.member = mbr.oid
        WHERE r.rolname = 'atelier_public_settings_reader'
          AND mbr.rolname = 'postgres'
          AND m.inherit_option = true
    ) THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: postgres no debe conservar inherit_option = true sobre atelier_public_settings_reader.'
            USING ERRCODE = '42501';
    END IF;

    FOREACH v_col IN ARRAY v_forbidden_reader_cols LOOP
        IF pg_catalog.has_column_privilege('atelier_public_settings_reader', 'public.atelier_settings', v_col, 'SELECT') THEN
            RAISE EXCEPTION 'POST-CHECK FALLIDO: atelier_public_settings_reader no debe tener SELECT sobre columna privada %.', v_col
                USING ERRCODE = '42501';
        END IF;
    END LOOP;

    IF pg_catalog.has_table_privilege('atelier_public_settings_reader', 'public.atelier_settings', 'INSERT, UPDATE, DELETE') THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: atelier_public_settings_reader no debe tener privilegios de escritura sobre atelier_settings.'
            USING ERRCODE = '42501';
    END IF;

    -- 6.6 Verificar ACLs efectivas sobre vista pública y tabla base
    IF NOT pg_catalog.has_table_privilege('anon', 'public.v_atelier_public_settings', 'SELECT')
       OR NOT pg_catalog.has_table_privilege('authenticated', 'public.v_atelier_public_settings', 'SELECT')
       OR pg_catalog.has_table_privilege('anon', 'public.v_atelier_public_settings', 'INSERT, UPDATE, DELETE')
       OR pg_catalog.has_table_privilege('authenticated', 'public.v_atelier_public_settings', 'INSERT, UPDATE, DELETE')
       OR pg_catalog.has_table_privilege('public', 'public.v_atelier_public_settings', 'SELECT')
       OR pg_catalog.has_table_privilege('anon', 'public.atelier_settings', 'SELECT, INSERT, UPDATE, DELETE')
       OR pg_catalog.has_table_privilege('authenticated', 'public.atelier_settings', 'DELETE') THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: ACLs efectivas inválidas sobre v_atelier_public_settings o atelier_settings.'
            USING ERRCODE = '42501';
    END IF;

    -- 6.7 Verificar configuración exacta del bucket brand-assets e integridad de buckets privados existentes
    SELECT id, name, public, file_size_limit, allowed_mime_types
    INTO v_bucket
    FROM storage.buckets
    WHERE id = 'brand-assets';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: el bucket brand-assets no existe.'
            USING ERRCODE = '42P01';
    END IF;

    SELECT pg_catalog.array_agg(pg_catalog.lower(pg_catalog.btrim(m)) ORDER BY pg_catalog.lower(pg_catalog.btrim(m)))
    INTO v_normalized_mimes
    FROM unnest(v_bucket.allowed_mime_types) AS m;

    IF v_bucket.public IS DISTINCT FROM true
       OR v_bucket.file_size_limit IS DISTINCT FROM 2097152
       OR v_normalized_mimes IS DISTINCT FROM ARRAY['image/jpeg', 'image/png', 'image/webp'] THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: configuración inválida del bucket brand-assets.'
            USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM storage.buckets
        WHERE id IN ('client-photos', 'commercial-assets', 'design-assets')
          AND public = true
    ) THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: ningún bucket privado existente puede quedar en modo público.'
            USING ERRCODE = '42501';
    END IF;

    -- 6.8 Verificar existencia de las 4 políticas endurecidas sobre storage.objects para brand-assets
    SELECT pg_catalog.count(*) INTO v_policy_count
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname IN (
          'public_select_brand_assets',
          'admin_designer_insert_brand_assets',
          'admin_designer_update_brand_assets',
          'admin_designer_delete_brand_assets'
      );

    IF v_policy_count <> 4 THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: deben existir las 4 políticas de brand-assets en storage.objects (actual: %).', v_policy_count
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.set_config('atelier.stage1b_public_settings_view_oid', '', true);
END;
$$;

COMMIT;
