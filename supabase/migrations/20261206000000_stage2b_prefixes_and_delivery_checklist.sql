-- ==============================================================================
-- ATELIER DIGITAL — MIGRACIÓN ETAPA 2B (C2 + C3)
-- Archivo: supabase/migrations/20261206000000_stage2b_prefixes_and_delivery_checklist.sql
-- ==============================================================================
-- PROPÓSITO:
--   1. (C2) Prefijos configurables de numeración para Cotizaciones ('COT') y
--      Proyectos de Confección ('PRJ') en public.atelier_settings (privados).
--   2. (C2) Tabla atómica public.atelier_document_sequences y función RPC
--      public.next_atelier_document_number(p_doc_type, p_period_year) protegida
--      por public.is_admin_or_designer() para consecutivos anuales sin colisiones.
--   3. (C3) Plantilla editable del checklist ceremonial de entrega M06 en
--      public.atelier_settings.delivery_checklist_template (JSONB, 1..15 ítems,
--      con clave reservada e inmutable 'client_satisfaction_confirmed').
--
-- GARANTÍAS DE NO DESTRUCTIVIDAD Y SEGURIDAD:
--   - 100% aditiva e idempotente dentro de una transacción atómica (BEGIN/COMMIT).
--   - CERO DROP TABLE / DROP VIEW / DROP COLUMN / TRUNCATE / DELETE.
--   - NO modifica public.v_atelier_public_settings (conserva exactamente 16 cols).
--   - NO modifica public.creations (53 registros históricos ni C15).
--   - NO modifica public.commercial_quotes ni public.atelier_projects existentes.
--   - NO modifica firmas ni cuerpos de confirm_creation_delivery_m06 ni
--     m06_compute_delivery_intent_fingerprint.
--   - NO modifica vistas M09 (v_portal_*), Auth, Storage, Vault ni RLS existentes.
-- ==============================================================================

BEGIN;

-- ==============================================================================
-- 1. FUNCIÓN INMUTABLE DE VALIDACIÓN DE PLANTILLA DE CHECKLIST M06 (C3)
-- ==============================================================================
-- Reglas exigidas en base de datos:
--   - Debe ser un arreglo JSONB no vacío de entre 1 y 15 ítems configurables.
--   - Cada elemento debe ser un objeto con:
--       * key:        texto snake_case ^[a-z][a-z0-9_]{1,49}$, único en la lista,
--                     jamás igual a las claves reservadas del sistema
--                     ('client_satisfaction_confirmed', 'notes').
--       * label:      texto limpio de 3 a 180 caracteres sin saltos de línea.
--       * active:     booleano.
--       * sort_order: entero entre 1 y 100.
--   - Al menos 1 ítem debe permanecer activo (active = true).
--   - 'client_satisfaction_confirmed' permanece siempre como compuerta obligatoria
--     e inmutable de sistema fuera de los ítems editables/desactivables.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.is_valid_delivery_checklist_template(p_template JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    v_len INTEGER;
    v_elem JSONB;
    v_key TEXT;
    v_label TEXT;
    v_order_num NUMERIC;
    v_seen_keys TEXT[] := ARRAY[]::TEXT[];
    v_active_count INTEGER := 0;
BEGIN
    IF p_template IS NULL OR pg_catalog.jsonb_typeof(p_template) IS DISTINCT FROM 'array' THEN
        RETURN FALSE;
    END IF;

    v_len := pg_catalog.jsonb_array_length(p_template);
    IF v_len < 1 OR v_len > 15 THEN
        RETURN FALSE;
    END IF;

    FOR v_elem IN
        SELECT elem FROM pg_catalog.jsonb_array_elements(p_template) AS elem
    LOOP
        IF pg_catalog.jsonb_typeof(v_elem) IS DISTINCT FROM 'object' THEN
            RETURN FALSE;
        END IF;

        IF pg_catalog.jsonb_typeof(v_elem -> 'key') IS DISTINCT FROM 'string'
           OR pg_catalog.jsonb_typeof(v_elem -> 'label') IS DISTINCT FROM 'string'
           OR pg_catalog.jsonb_typeof(v_elem -> 'active') IS DISTINCT FROM 'boolean'
           OR pg_catalog.jsonb_typeof(v_elem -> 'sort_order') IS DISTINCT FROM 'number'
        THEN
            RETURN FALSE;
        END IF;

        v_key := v_elem ->> 'key';
        v_label := pg_catalog.btrim(v_elem ->> 'label');
        v_order_num := (v_elem ->> 'sort_order')::NUMERIC;

        IF v_key !~ '^[a-z][a-z0-9_]{1,49}$' THEN
            RETURN FALSE;
        END IF;

        -- Claves reservadas del sistema (inmutables y obligatorias en código M06)
        IF v_key IN ('client_satisfaction_confirmed', 'notes') THEN
            RETURN FALSE;
        END IF;

        -- Claves estrictamente únicas dentro de la plantilla
        IF v_key = ANY(v_seen_keys) THEN
            RETURN FALSE;
        END IF;
        v_seen_keys := pg_catalog.array_append(v_seen_keys, v_key);

        IF pg_catalog.char_length(v_label) < 3
           OR pg_catalog.char_length(v_label) > 180
           OR v_label ~ '[\r\n]'
        THEN
            RETURN FALSE;
        END IF;

        IF v_order_num < 1
           OR v_order_num > 100
           OR v_order_num <> pg_catalog.trunc(v_order_num)
        THEN
            RETURN FALSE;
        END IF;

        IF (v_elem ->> 'active')::BOOLEAN THEN
            v_active_count := v_active_count + 1;
        END IF;
    END LOOP;

    IF v_active_count < 1 THEN
        RETURN FALSE;
    END IF;

    RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.is_valid_delivery_checklist_template(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_valid_delivery_checklist_template(JSONB) TO authenticated;

COMMENT ON FUNCTION public.is_valid_delivery_checklist_template(JSONB) IS
    'Valida de forma inmutable la plantilla configurable del checklist de entrega M06 (1..15 ítems, claves únicas, al menos 1 activo y protección de la clave reservada client_satisfaction_confirmed).';

-- ==============================================================================
-- 2. EXTENSIÓN ADITIVA DE public.atelier_settings (3 COLUMNAS PRIVADAS: 27 -> 30)
-- ==============================================================================
-- NOTA: public.v_atelier_public_settings NO se modifica (mantiene sus 16 columnas
-- en lista positiva). Estas 3 columnas son estrictamente privadas para admin/designer.
-- ==============================================================================

ALTER TABLE public.atelier_settings
    ADD COLUMN IF NOT EXISTS quote_number_prefix TEXT NOT NULL DEFAULT 'COT',
    ADD COLUMN IF NOT EXISTS project_number_prefix TEXT NOT NULL DEFAULT 'PRJ',
    ADD COLUMN IF NOT EXISTS delivery_checklist_template JSONB NOT NULL DEFAULT '[
        {"key": "calce_general", "label": "Calce & postura anatómica impecable comprobada en prueba final.", "active": true, "sort_order": 1},
        {"key": "ruedo_bastilla", "label": "Bastilla y largo de ruedo nivelados con el calzado de ocasión.", "active": true, "sort_order": 2},
        {"key": "cremallera_botones", "label": "Cierres, corchetes, botonadura y ojales verificados en postura.", "active": true, "sort_order": 3},
        {"key": "limpieza_planchado", "label": "Planchado sastre de alta costura y limpieza textil completada.", "active": true, "sort_order": 4},
        {"key": "empaque_perchas", "label": "Empaque de autor, percha de madera y porta-trajes de protección.", "active": true, "sort_order": 5},
        {"key": "accesorios_entregados", "label": "Accesorios de autor incluidos (velo, cinturón, estuche o lazo).", "active": true, "sort_order": 6}
    ]'::jsonb;

COMMENT ON COLUMN public.atelier_settings.quote_number_prefix IS
    'Prefijo configurable (2-10 alfanuméricos en mayúscula) para nuevas cotizaciones M03. Privado; no altera cotizaciones históricas.';
COMMENT ON COLUMN public.atelier_settings.project_number_prefix IS
    'Prefijo configurable (2-10 alfanuméricos en mayúscula) para nuevos proyectos de confección en atelier_projects. Privado; no altera proyectos históricos.';
COMMENT ON COLUMN public.atelier_settings.delivery_checklist_template IS
    'Plantilla editable (1-15 ítems) del checklist ceremonial de entrega M06. La compuerta client_satisfaction_confirmed es reservada, obligatoria e inmutable en código.';

-- Constraints de validación (idempotentes, sin DROP CONSTRAINT)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint
        WHERE conname = 'chk_atelier_settings_doc_prefixes'
          AND conrelid = 'public.atelier_settings'::regclass
    ) THEN
        ALTER TABLE public.atelier_settings
            ADD CONSTRAINT chk_atelier_settings_doc_prefixes CHECK (
                quote_number_prefix ~ '^[A-Z0-9]{2,10}$'
                AND project_number_prefix ~ '^[A-Z0-9]{2,10}$'
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint
        WHERE conname = 'chk_atelier_settings_delivery_checklist_template'
          AND conrelid = 'public.atelier_settings'::regclass
    ) THEN
        ALTER TABLE public.atelier_settings
            ADD CONSTRAINT chk_atelier_settings_delivery_checklist_template CHECK (
                public.is_valid_delivery_checklist_template(delivery_checklist_template)
            );
    END IF;
END;
$$;

-- ==============================================================================
-- 3. SECUENCIAS ATÓMICAS DE NUMERACIÓN (COT / PRJ) — SIN COLISIONES (C2)
-- ==============================================================================
-- Tabla interna con lectura RLS exclusiva para admin/designer y escrituras
-- canalizadas ÚNICAMENTE por la función atómica SECURITY DEFINER
-- public.next_atelier_document_number(p_doc_type, p_period_year).
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.atelier_document_sequences (
    doc_type TEXT NOT NULL,
    period_year INTEGER NOT NULL,
    last_value INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT atelier_document_sequences_pkey PRIMARY KEY (doc_type, period_year),
    CONSTRAINT chk_atelier_doc_seq_type CHECK (doc_type IN ('quote', 'project')),
    CONSTRAINT chk_atelier_doc_seq_year CHECK (period_year BETWEEN 2020 AND 2100),
    CONSTRAINT chk_atelier_doc_seq_last_value CHECK (last_value >= 0)
);

COMMENT ON TABLE public.atelier_document_sequences IS
    'Contadores atómicos por tipo documental (quote, project) y año calendario Bogotá. Solo mutables vía public.next_atelier_document_number().';

ALTER TABLE public.atelier_document_sequences ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.atelier_document_sequences FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.atelier_document_sequences TO authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'atelier_document_sequences'
          AND policyname = 'admin_designer_atelier_doc_sequences_select'
    ) THEN
        CREATE POLICY admin_designer_atelier_doc_sequences_select
            ON public.atelier_document_sequences
            FOR SELECT
            TO authenticated
            USING (public.is_admin_or_designer());
    END IF;
END;
$$;

-- ==============================================================================
-- 4. RPC ATÓMICA DE GENERACIÓN DE IDENTIFICADORES (COT / PRJ)
-- ==============================================================================
-- - Requiere sesión autenticada autorizada (public.is_admin_or_designer()).
-- - Usa año calendario local America/Bogota si p_period_year es NULL.
-- - Serializa incrementos mediante INSERT ... ON CONFLICT DO UPDATE.
-- - Verifica ausencia de colisión contra commercial_quotes / atelier_projects
--   existentes y evita truncamiento de lpad() cuando el consecutivo >= 10000.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.next_atelier_document_number(
    p_doc_type TEXT,
    p_period_year INTEGER DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_doc_type TEXT;
    v_year INTEGER;
    v_prefix TEXT;
    v_next_seq INTEGER;
    v_seq_str TEXT;
    v_candidate TEXT;
    v_collision BOOLEAN := FALSE;
    v_attempts INTEGER := 0;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin_or_designer() THEN
        RAISE EXCEPTION 'Acceso denegado: solo administración o la diseñadora pueden generar numeración oficial.'
            USING ERRCODE = '42501';
    END IF;

    v_doc_type := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_doc_type, '')));
    IF v_doc_type NOT IN ('quote', 'project') THEN
        RAISE EXCEPTION 'Tipo documental no soportado: %. Valores permitidos: quote, project.', p_doc_type
            USING ERRCODE = '22023';
    END IF;

    v_year := COALESCE(
        p_period_year,
        EXTRACT(YEAR FROM (pg_catalog.now() AT TIME ZONE 'America/Bogota'))::INTEGER
    );
    IF v_year < 2020 OR v_year > 2100 THEN
        RAISE EXCEPTION 'Año de periodo fuera de rango permitido (2020-2100): %.', v_year
            USING ERRCODE = '22023';
    END IF;

    IF v_doc_type = 'quote' THEN
        SELECT pg_catalog.upper(pg_catalog.btrim(COALESCE(s.quote_number_prefix, 'COT')))
        INTO v_prefix
        FROM public.atelier_settings s
        WHERE s.id = 1;
        IF v_prefix IS NULL OR v_prefix !~ '^[A-Z0-9]{2,10}$' THEN
            v_prefix := 'COT';
        END IF;
    ELSE
        SELECT pg_catalog.upper(pg_catalog.btrim(COALESCE(s.project_number_prefix, 'PRJ')))
        INTO v_prefix
        FROM public.atelier_settings s
        WHERE s.id = 1;
        IF v_prefix IS NULL OR v_prefix !~ '^[A-Z0-9]{2,10}$' THEN
            v_prefix := 'PRJ';
        END IF;
    END IF;

    LOOP
        v_attempts := v_attempts + 1;
        IF v_attempts > 100 THEN
            RAISE EXCEPTION 'No se pudo asignar un consecutivo único para % (%).', v_doc_type, v_year
                USING ERRCODE = 'P0001';
        END IF;

        INSERT INTO public.atelier_document_sequences (doc_type, period_year, last_value, updated_at)
        VALUES (v_doc_type, v_year, 1, pg_catalog.now())
        ON CONFLICT (doc_type, period_year)
        DO UPDATE SET
            last_value = public.atelier_document_sequences.last_value + 1,
            updated_at = pg_catalog.now()
        RETURNING last_value INTO v_next_seq;

        v_seq_str := CASE
            WHEN v_next_seq < 10000 THEN pg_catalog.lpad(v_next_seq::TEXT, 4, '0')
            ELSE v_next_seq::TEXT
        END;

        v_candidate := v_prefix || '-' || v_year::TEXT || '-' || v_seq_str;

        IF v_doc_type = 'quote' THEN
            SELECT EXISTS (
                SELECT 1 FROM public.commercial_quotes q WHERE q.quote_number = v_candidate
            ) INTO v_collision;
        ELSE
            SELECT EXISTS (
                SELECT 1 FROM public.atelier_projects p WHERE p.project_number = v_candidate
            ) INTO v_collision;
        END IF;

        EXIT WHEN NOT v_collision;
    END LOOP;

    RETURN v_candidate;
END;
$$;

REVOKE ALL ON FUNCTION public.next_atelier_document_number(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.next_atelier_document_number(TEXT, INTEGER) TO authenticated;

COMMENT ON FUNCTION public.next_atelier_document_number(TEXT, INTEGER) IS
    'Genera de forma atómica y libre de colisiones el siguiente código oficial (PREFIX-YYYY-0001) para quote o project, protegido por public.is_admin_or_designer().';

COMMIT;
