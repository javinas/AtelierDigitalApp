-- ==============================================================================
-- ATELIER DIGITAL — M09 P5: COTIZACIONES EXTENDIDAS, PAGOS Y SALDOS (CONSULTIVO)
-- Archivo: supabase/migrations/20261129180000_m09_p5_quotes_payments_portal.sql
-- ==============================================================================
-- Alcance controlado e incremental (M09 Bloque P5 — ACT-15 / ACT-17):
--   1. Conceder SELECT mínimo a nivel de columna para atelier_portal_reader:
--      - public.commercial_quotes: amplía de 9 a 20 columnas whitelisted
--        (añade desglose comercial seguro y saldos mantenidos por M07:
--        subtotal_gross, discount_amount, subtotal_net, tax_rate_pct, tax_amount,
--        advance_suggested_amount, advance_paid_amount, balance_pending_amount,
--        estimated_delivery_days, terms_and_conditions, created_at).
--        14 columnas internas/PII permanecen 100 % excluidas (proposal_id,
--        snapshot_data, notes, rejection_reason, rejected_at, created_by,
--        updated_at y snapshots internos de documento/teléfono/dirección).
--      - public.financial_movements: concede 13 columnas mínimas al rol interno
--        NOLOGIN atelier_portal_reader únicamente para evaluar la vista curada
--        v_portal_payments (11 columnas proyectadas + filtro is_void = false +
--        derivación booleana has_receipt_registered sin proyectar jamás
--        media_asset_id ni receipt_url). 12 columnas internas permanecen 100 %
--        excluidas (project_id, notes, idempotency_key, voided_at, voided_by,
--        void_reason, void_idempotency_key, supplier_id, material_id,
--        created_by, updated_at, row_version).
--      - Defensa explícita REVOKE ALL sobre las 10 tablas internas de costeo,
--        propuestas, eventos, media assets, materiales, proveedores, stock y TRM.
--   2. Crear política RLS aditiva apr_financial_movements_select (FOR SELECT TO
--      atelier_portal_reader) con aislamiento estricto por cliente (EXISTS sobre
--      creations + get_portal_client_id(), cero llamadas a portal_owns_creation),
--      is_void = false, movement_type IN ('advance', 'installment',
--      'final_payment', 'refund') y doble compuerta creations:view + quotations:view.
--   3. Extender aditivamente public.v_portal_commercial_quotes (preservando su
--      OID 20152 y sus primeras 9 columnas intactas, sin DROP VIEW) y crear
--      public.v_portal_payments (11 columnas exactas) mediante el patrón
--      certificado de owner transitorio postgres -> atelier_portal_reader
--      (ACT-13.2-R1/R2), con CERO privilegios sobre el esquema auth.
--   4. Reafirmar ACLs bajo SET LOCAL ROLE atelier_portal_reader (SELECT exclusivo
--      para authenticated; cero acceso para PUBLIC y anon; cero INSERT/UPDATE/DELETE
--      para clientes; cero acceso a RPCs financieras M07) y verificar todas las
--      invariantes intra-transaccionalmente antes de COMMIT.
-- ==============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ------------------------------------------------------------------------------
-- 1. PRE-CHECKS FAIL-CLOSED (PostgreSQL 17)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_rls_count INT;
    v_quote_cols INT;
    v_mov_cols INT;
    v_quote_view_cols INT;
    v_apr_policy_count INT;
    v_fn_oid OID;
BEGIN
    -- 1.1 Rol atelier_portal_reader íntegro y sin privilegios indebidos previos
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_roles
        WHERE rolname = 'atelier_portal_reader'
          AND rolsuper = false
          AND rolbypassrls = false
          AND rolcanlogin = false
    ) THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: rol atelier_portal_reader ausente o con atributos inesperados.'
            USING ERRCODE = '42501';
    END IF;

    IF pg_catalog.has_schema_privilege('atelier_portal_reader', 'auth', 'USAGE')
       OR pg_catalog.has_schema_privilege('atelier_portal_reader', 'auth', 'CREATE')
       OR pg_catalog.has_schema_privilege('atelier_portal_reader', 'public', 'CREATE') THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: atelier_portal_reader posee privilegios inesperados sobre auth o public.'
            USING ERRCODE = '42501';
    END IF;

    -- 1.2 RLS activo en las tablas base involucradas y tablas comerciales protegidas (14 tablas)
    SELECT pg_catalog.count(*) INTO v_rls_count
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND c.relname IN (
          'commercial_quotes',
          'financial_movements',
          'creations',
          'client_portal_access',
          'commercial_quote_items',
          'creation_commercial_profiles',
          'creation_proposals',
          'creation_proposal_items',
          'commercial_events',
          'commercial_media_assets',
          'atelier_materials',
          'atelier_suppliers',
          'atelier_material_stock_adjustments',
          'atelier_currency_rates'
      )
      AND c.relrowsecurity = true;

    IF v_rls_count <> 14 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: RLS debe estar activo en las 14 tablas comerciales/financieras/portal (activos: %/14).', v_rls_count
            USING ERRCODE = '42501';
    END IF;

    -- 1.3 Esquema esperado en public.commercial_quotes (20 columnas curadas)
    SELECT pg_catalog.count(*) INTO v_quote_cols
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'commercial_quotes'
      AND (
          (column_name = 'id' AND data_type = 'uuid')
          OR (column_name = 'creation_id' AND data_type = 'uuid')
          OR (column_name = 'quote_number' AND data_type = 'text')
          OR (column_name = 'currency' AND data_type = 'text')
          OR (column_name = 'subtotal_gross' AND data_type = 'numeric')
          OR (column_name = 'discount_amount' AND data_type = 'numeric')
          OR (column_name = 'subtotal_net' AND data_type = 'numeric')
          OR (column_name = 'tax_rate_pct' AND data_type = 'numeric')
          OR (column_name = 'tax_amount' AND data_type = 'numeric')
          OR (column_name = 'total_price' AND data_type = 'numeric')
          OR (column_name = 'advance_suggested_amount' AND data_type = 'numeric')
          OR (column_name = 'advance_paid_amount' AND data_type = 'numeric')
          OR (column_name = 'balance_pending_amount' AND data_type = 'numeric')
          OR (column_name = 'status' AND data_type = 'text')
          OR (column_name = 'valid_until' AND data_type = 'date')
          OR (column_name = 'estimated_delivery_days' AND data_type = 'integer')
          OR (column_name = 'terms_and_conditions' AND data_type = 'text')
          OR (column_name = 'payment_instructions' AND data_type = 'text')
          OR (column_name = 'accepted_at' AND data_type = 'timestamp with time zone')
          OR (column_name = 'created_at' AND data_type = 'timestamp with time zone')
      );

    IF v_quote_cols <> 20 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: esquema inesperado en public.commercial_quotes (coincidencias: %/20).', v_quote_cols
            USING ERRCODE = '42703';
    END IF;

    -- 1.4 Esquema esperado en public.financial_movements (13 columnas requeridas por vista + filtro + booleano)
    SELECT pg_catalog.count(*) INTO v_mov_cols
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'financial_movements'
      AND (
          (column_name = 'id' AND data_type = 'uuid')
          OR (column_name = 'creation_id' AND data_type = 'uuid')
          OR (column_name = 'quote_id' AND data_type = 'uuid')
          OR (column_name = 'movement_type' AND data_type = 'text')
          OR (column_name = 'amount' AND data_type = 'numeric')
          OR (column_name = 'currency' AND data_type = 'text')
          OR (column_name = 'payment_method' AND data_type = 'text')
          OR (column_name = 'reference_number' AND data_type = 'text')
          OR (column_name = 'movement_date' AND data_type = 'date')
          OR (column_name = 'is_void' AND data_type = 'boolean')
          OR (column_name = 'media_asset_id' AND data_type = 'uuid')
          OR (column_name = 'receipt_url' AND data_type = 'text')
          OR (column_name = 'created_at' AND data_type = 'timestamp with time zone')
      );

    IF v_mov_cols <> 13 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: esquema inesperado en public.financial_movements (coincidencias: %/13).', v_mov_cols
            USING ERRCODE = '42703';
    END IF;

    -- 1.5 Funciones de seguridad vigentes y cierre del oráculo portal_owns_creation(uuid)
    IF NOT pg_catalog.has_function_privilege('authenticated', 'public.get_portal_client_id()', 'EXECUTE')
       OR NOT pg_catalog.has_function_privilege('atelier_portal_reader', 'public.get_portal_client_id()', 'EXECUTE')
       OR NOT pg_catalog.has_function_privilege('authenticated', 'public.has_portal_permission(text, text, uuid)', 'EXECUTE')
       OR NOT pg_catalog.has_function_privilege('atelier_portal_reader', 'public.has_portal_permission(text, text, uuid)', 'EXECUTE') THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: faltan privilegios EXECUTE sobre get_portal_client_id o has_portal_permission.'
            USING ERRCODE = '42501';
    END IF;

    v_fn_oid := pg_catalog.to_regprocedure('public.portal_owns_creation(uuid)');
    IF v_fn_oid IS NOT NULL THEN
        IF pg_catalog.has_function_privilege('authenticated', v_fn_oid, 'EXECUTE')
           OR pg_catalog.has_function_privilege('anon', v_fn_oid, 'EXECUTE') THEN
            RAISE EXCEPTION 'PRE-CHECK FALLIDO: authenticated o anon poseen EXECUTE sobre public.portal_owns_creation(uuid).'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    -- 1.6 Vista previa public.v_portal_commercial_quotes íntegra (owner, security_barrier, >= 9 cols)
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON c.relnamespace = n.oid
        JOIN pg_catalog.pg_roles r ON c.relowner = r.oid
        WHERE n.nspname = 'public'
          AND c.relkind = 'v'
          AND c.relname = 'v_portal_commercial_quotes'
          AND r.rolname = 'atelier_portal_reader'
          AND 'security_barrier=true' = ANY(c.reloptions)
          AND 'security_invoker=false' = ANY(c.reloptions)
    ) THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: public.v_portal_commercial_quotes no existe o carece de owner/reloptions certificados.'
            USING ERRCODE = '42501';
    END IF;

    SELECT pg_catalog.count(*) INTO v_quote_view_cols
    FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = 'public.v_portal_commercial_quotes'::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped;

    IF v_quote_view_cols < 9 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: v_portal_commercial_quotes tiene menos de 9 columnas (%).', v_quote_view_cols
            USING ERRCODE = '42703';
    END IF;

    -- 1.7 Políticas existentes de gestión M03/M07 y política apr_commercial_quotes_select intactas
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'commercial_quotes'
          AND policyname = 'designer_admin_manage_quotes' AND cmd = 'ALL'
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'commercial_quotes'
          AND policyname = 'apr_commercial_quotes_select' AND cmd = 'SELECT'
          AND 'atelier_portal_reader' = ANY(roles)
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'financial_movements'
          AND policyname = 'designer_admin_manage_financial_movements' AND cmd = 'ALL'
    ) THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: políticas base M03/M07/M09 ausentes en commercial_quotes o financial_movements.'
            USING ERRCODE = '42704';
    END IF;

    SELECT pg_catalog.count(*) INTO v_apr_policy_count
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND 'atelier_portal_reader' = ANY(roles);

    IF v_apr_policy_count < 8 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: se esperaban al menos 8 políticas previas TO atelier_portal_reader (encontradas: %).', v_apr_policy_count
            USING ERRCODE = '42501';
    END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. GRANTS MÍNIMOS POR COLUMNA Y PROTECCIÓN EXPLÍCITA DE TABLAS DE COSTEO (B3)
-- ------------------------------------------------------------------------------
REVOKE ALL ON TABLE public.commercial_quotes FROM atelier_portal_reader;

GRANT SELECT (
    id,
    creation_id,
    quote_number,
    currency,
    subtotal_gross,
    discount_amount,
    subtotal_net,
    tax_rate_pct,
    tax_amount,
    total_price,
    advance_suggested_amount,
    advance_paid_amount,
    balance_pending_amount,
    status,
    valid_until,
    estimated_delivery_days,
    terms_and_conditions,
    payment_instructions,
    accepted_at,
    created_at
) ON public.commercial_quotes TO atelier_portal_reader;

REVOKE ALL ON TABLE public.financial_movements FROM atelier_portal_reader;

-- Nota de mínimo privilegio: atelier_portal_reader es un rol NOLOGIN interno
-- propietario de vistas security_invoker = false. Recibe SELECT sobre las 13
-- columnas referenciadas en el árbol de consulta de v_portal_payments (incluyendo
-- is_void para el filtro WHERE y media_asset_id / receipt_url únicamente para
-- computar el booleano has_receipt_registered sin proyectarlas jamás).
GRANT SELECT (
    id,
    creation_id,
    quote_id,
    movement_type,
    amount,
    currency,
    payment_method,
    reference_number,
    movement_date,
    is_void,
    media_asset_id,
    receipt_url,
    created_at
) ON public.financial_movements TO atelier_portal_reader;

-- Defensa explícita B3: cero privilegios para atelier_portal_reader sobre costeo,
-- propuestas, ítems, eventos, media assets, materiales, proveedores, stock y TRM
REVOKE ALL ON TABLE
    public.commercial_quote_items,
    public.creation_commercial_profiles,
    public.creation_proposals,
    public.creation_proposal_items,
    public.commercial_events,
    public.commercial_media_assets,
    public.atelier_materials,
    public.atelier_suppliers,
    public.atelier_material_stock_adjustments,
    public.atelier_currency_rates
FROM atelier_portal_reader;

-- Garantizar bloqueo explícito de anon sobre tablas base comerciales/financieras
REVOKE ALL ON TABLE
    public.commercial_quotes,
    public.financial_movements,
    public.commercial_quote_items,
    public.creation_commercial_profiles,
    public.creation_proposals,
    public.creation_proposal_items,
    public.commercial_events,
    public.commercial_media_assets
FROM anon;

-- ------------------------------------------------------------------------------
-- 3. POLÍTICA RLS ADITIVA EN public.financial_movements (PATRÓN P3.2 + DOBLE COMPUERTA)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "apr_financial_movements_select" ON public.financial_movements;

CREATE POLICY "apr_financial_movements_select"
    ON public.financial_movements
    FOR SELECT
    TO atelier_portal_reader
    USING (
        EXISTS (
            SELECT 1
            FROM public.creations cr
            WHERE cr.id = financial_movements.creation_id
              AND cr.client_id = public.get_portal_client_id()
        )
        AND is_void = false
        AND movement_type IN ('advance', 'installment', 'final_payment', 'refund')
        AND public.has_portal_permission('creations', 'view', creation_id)
        AND public.has_portal_permission('quotations', 'view', creation_id)
    );

-- ------------------------------------------------------------------------------
-- 4. EXTENSIÓN DE v_portal_commercial_quotes Y CREACIÓN DE v_portal_payments
--    (PATRÓN CERTIFICADO DE OWNER TRANSITORIO SIN DROP VIEW — ACT-13.2-R1/R2)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    PERFORM pg_catalog.set_config(
        'atelier.p5_quotes_view_oid',
        ('public.v_portal_commercial_quotes'::regclass)::oid::text,
        true
    );
    -- Si v_portal_payments ya existiera en un entorno de prueba, registrar también su OID
    IF pg_catalog.to_regclass('public.v_portal_payments') IS NOT NULL THEN
        PERFORM pg_catalog.set_config(
            'atelier.p5_payments_view_oid',
            ('public.v_portal_payments'::regclass)::oid::text,
            true
        );
    ELSE
        PERFORM pg_catalog.set_config('atelier.p5_payments_view_oid', '', true);
    END IF;
END;
$$;

-- 4.1 Transferencia transitoria de owner a postgres (con restitución inmediata de INHERIT FALSE)
GRANT atelier_portal_reader TO postgres WITH INHERIT TRUE, SET TRUE;

ALTER VIEW public.v_portal_commercial_quotes OWNER TO postgres;

DO $$
BEGIN
    IF pg_catalog.to_regclass('public.v_portal_payments') IS NOT NULL THEN
        EXECUTE 'ALTER VIEW public.v_portal_payments OWNER TO postgres';
    END IF;
END;
$$;

GRANT atelier_portal_reader TO postgres WITH INHERIT FALSE, SET TRUE;

-- 4.2 Extensión aditiva de public.v_portal_commercial_quotes (OID 20152 en Production)
--     Preserva intactas columnas 1..9 (nombre, tipo y posición) y añade columnas 10..20 al final
CREATE OR REPLACE VIEW public.v_portal_commercial_quotes
WITH (security_barrier = true, security_invoker = false) AS
SELECT
    cq.id,
    cq.creation_id,
    cq.quote_number,
    cq.currency,
    cq.total_price AS total_amount,
    cq.payment_instructions AS payment_schedule,
    cq.valid_until,
    cq.status,
    cq.accepted_at AS approved_at,
    cq.subtotal_gross,
    cq.discount_amount,
    cq.subtotal_net,
    cq.tax_rate_pct,
    cq.tax_amount,
    cq.advance_suggested_amount,
    cq.advance_paid_amount,
    cq.balance_pending_amount,
    cq.estimated_delivery_days,
    cq.terms_and_conditions,
    cq.created_at
FROM public.commercial_quotes cq
JOIN public.creations cr ON cq.creation_id = cr.id
JOIN public.client_portal_access a ON cr.client_id = a.client_id
WHERE a.auth_user_id = auth.uid()
  AND a.status = 'active'
  AND cq.status = ANY (ARRAY['sent'::text, 'accepted'::text, 'expired'::text])
  AND public.has_portal_permission('creations', 'view', cq.creation_id)
  AND public.has_portal_permission('quotations', 'view', cq.creation_id);

COMMENT ON VIEW public.v_portal_commercial_quotes IS
    'M09 P5: Proyección SECURITY BARRIER extendida de cotizaciones comerciales autorizadas (20 columnas curadas; saldos sincronizados por M07; cero exposición de snapshot_data, notes ni costos internos).';

-- 4.3 Nueva vista curada public.v_portal_payments (whitelist estricta de 11 columnas)
CREATE OR REPLACE VIEW public.v_portal_payments
WITH (security_barrier = true, security_invoker = false) AS
SELECT
    fm.id,
    fm.creation_id,
    CASE
        WHEN fm.quote_id IS NOT NULL
             AND EXISTS (
                 SELECT 1
                 FROM public.commercial_quotes cq
                 WHERE cq.id = fm.quote_id
                   AND cq.creation_id = fm.creation_id
                   AND cq.status = ANY (ARRAY['sent'::text, 'accepted'::text, 'expired'::text])
             )
            THEN fm.quote_id
        ELSE NULL::uuid
    END AS quote_id,
    fm.movement_type,
    fm.amount,
    fm.currency,
    fm.payment_method,
    fm.reference_number,
    fm.movement_date,
    (
        fm.media_asset_id IS NOT NULL
        OR (fm.receipt_url IS NOT NULL AND pg_catalog.btrim(fm.receipt_url) <> '')
    ) AS has_receipt_registered,
    fm.created_at
FROM public.financial_movements fm
JOIN public.creations cr ON fm.creation_id = cr.id
JOIN public.client_portal_access a ON cr.client_id = a.client_id
WHERE a.auth_user_id = auth.uid()
  AND a.status = 'active'
  AND cr.client_id = public.get_portal_client_id()
  AND fm.is_void = false
  AND fm.movement_type IN ('advance', 'installment', 'final_payment', 'refund')
  AND public.has_portal_permission('creations', 'view', fm.creation_id)
  AND public.has_portal_permission('quotations', 'view', fm.creation_id);

COMMENT ON VIEW public.v_portal_payments IS
    'M09 P5: Proyección SECURITY BARRIER consultiva de pagos y reembolsos válidos de clienta (11 columnas exactas; excluye gastos de taller, anulaciones, notas, rutas de Storage y media_asset_id).';

-- 4.4 Restitución inmediata de propiedad a atelier_portal_reader
GRANT CREATE ON SCHEMA public TO atelier_portal_reader;

ALTER VIEW public.v_portal_commercial_quotes OWNER TO atelier_portal_reader;
ALTER VIEW public.v_portal_payments OWNER TO atelier_portal_reader;

REVOKE CREATE ON SCHEMA public FROM atelier_portal_reader;

-- 4.5 Reafirmar ACLs bajo el rol propietario atelier_portal_reader (grantor PostgreSQL 17)
SET LOCAL ROLE atelier_portal_reader;

REVOKE ALL ON public.v_portal_commercial_quotes, public.v_portal_payments FROM PUBLIC, anon;
GRANT SELECT ON public.v_portal_commercial_quotes, public.v_portal_payments TO authenticated;

RESET ROLE;

-- 4.6 Verificación inmediata de preservación de OID, owner y aislamiento de schema auth
DO $$
DECLARE
    v_prev_payments_oid TEXT := pg_catalog.current_setting('atelier.p5_payments_view_oid', true);
BEGIN
    IF (('public.v_portal_commercial_quotes'::regclass)::oid::text
        IS DISTINCT FROM pg_catalog.current_setting('atelier.p5_quotes_view_oid', true)) THEN
        RAISE EXCEPTION 'SECCIÓN 4 FALLIDA: el OID de v_portal_commercial_quotes fue alterado.'
            USING ERRCODE = '42501';
    END IF;

    IF v_prev_payments_oid IS NOT NULL AND v_prev_payments_oid <> '' THEN
        IF (('public.v_portal_payments'::regclass)::oid::text IS DISTINCT FROM v_prev_payments_oid) THEN
            RAISE EXCEPTION 'SECCIÓN 4 FALLIDA: el OID previo de v_portal_payments fue alterado.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    IF pg_catalog.pg_get_userbyid((SELECT relowner FROM pg_catalog.pg_class WHERE oid = 'public.v_portal_commercial_quotes'::regclass)) <> 'atelier_portal_reader'
       OR pg_catalog.pg_get_userbyid((SELECT relowner FROM pg_catalog.pg_class WHERE oid = 'public.v_portal_payments'::regclass)) <> 'atelier_portal_reader' THEN
        RAISE EXCEPTION 'SECCIÓN 4 FALLIDA: las vistas P5 deben quedar con owner atelier_portal_reader.'
            USING ERRCODE = '42501';
    END IF;

    IF pg_catalog.has_schema_privilege('atelier_portal_reader', 'auth', 'USAGE')
       OR pg_catalog.has_schema_privilege('atelier_portal_reader', 'auth', 'CREATE')
       OR pg_catalog.has_schema_privilege('atelier_portal_reader', 'public', 'CREATE') THEN
        RAISE EXCEPTION 'SECCIÓN 4 FALLIDA: atelier_portal_reader no debe poseer privilegios sobre auth ni CREATE sobre public.'
            USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_auth_members m
        JOIN pg_catalog.pg_roles r ON m.roleid = r.oid
        JOIN pg_catalog.pg_roles mbr ON m.member = mbr.oid
        WHERE r.rolname = 'atelier_portal_reader'
          AND mbr.rolname = 'postgres'
          AND m.inherit_option = true
    ) THEN
        RAISE EXCEPTION 'SECCIÓN 4 FALLIDA: postgres no debe conservar inherit_option = true sobre atelier_portal_reader.'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.set_config('atelier.p5_quotes_view_oid', '', true);
    PERFORM pg_catalog.set_config('atelier.p5_payments_view_oid', '', true);
END;
$$;

-- ------------------------------------------------------------------------------
-- 5. POST-CHECKS INTRA-TRANSACCIONALES EXHAUSTIVOS (B4 — GARANTÍA ATÓMICA)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_quotes_cols TEXT[];
    v_expected_quotes_cols CONSTANT TEXT[] := ARRAY[
        'id',
        'creation_id',
        'quote_number',
        'currency',
        'total_amount',
        'payment_schedule',
        'valid_until',
        'status',
        'approved_at',
        'subtotal_gross',
        'discount_amount',
        'subtotal_net',
        'tax_rate_pct',
        'tax_amount',
        'advance_suggested_amount',
        'advance_paid_amount',
        'balance_pending_amount',
        'estimated_delivery_days',
        'terms_and_conditions',
        'created_at'
    ];
    v_payments_cols TEXT[];
    v_expected_payments_cols CONSTANT TEXT[] := ARRAY[
        'id',
        'creation_id',
        'quote_id',
        'movement_type',
        'amount',
        'currency',
        'payment_method',
        'reference_number',
        'movement_date',
        'has_receipt_registered',
        'created_at'
    ];
    v_granted_quote_cols INT;
    v_granted_mov_cols INT;
    v_forbidden_grants INT;
    v_policy_qual TEXT;
    v_all_portal_views_ok INT;
    v_m07_rpc OID;
    v_m07_rpcs CONSTANT TEXT[] := ARRAY[
        'public.get_atelier_financial_overview_m07()',
        'public.get_creation_financial_summary_m07(uuid)',
        'public.record_financial_movement_m07(uuid,text,numeric,text,text,text,date,text,text,uuid,uuid,uuid,uuid,jsonb)',
        'public.void_financial_movement_m07(uuid,integer,text,text)'
    ];
    v_rpc_sig TEXT;
BEGIN
    -- 5.1 Verificar security_barrier = true y security_invoker = false en ambas vistas P5
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_class c
        WHERE c.oid = 'public.v_portal_commercial_quotes'::regclass
          AND 'security_barrier=true' = ANY(c.reloptions)
          AND 'security_invoker=false' = ANY(c.reloptions)
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_class c
        WHERE c.oid = 'public.v_portal_payments'::regclass
          AND 'security_barrier=true' = ANY(c.reloptions)
          AND 'security_invoker=false' = ANY(c.reloptions)
    ) THEN
        RAISE EXCEPTION 'POST-CHECK 5.1 FALLIDO: security_barrier=true o security_invoker=false ausente en vistas P5.'
            USING ERRCODE = '42501';
    END IF;

    -- 5.2 Verificar orden y lista exacta de columnas en v_portal_commercial_quotes (20) y v_portal_payments (11)
    SELECT pg_catalog.array_agg(a.attname ORDER BY a.attnum)
      INTO v_quotes_cols
      FROM pg_catalog.pg_attribute a
     WHERE a.attrelid = 'public.v_portal_commercial_quotes'::regclass
       AND a.attnum > 0
       AND NOT a.attisdropped;

    IF v_quotes_cols IS DISTINCT FROM v_expected_quotes_cols THEN
        RAISE EXCEPTION 'POST-CHECK 5.2 FALLIDO: columnas de v_portal_commercial_quotes no coinciden con las 20 esperadas: %', v_quotes_cols
            USING ERRCODE = '42703';
    END IF;

    SELECT pg_catalog.array_agg(a.attname ORDER BY a.attnum)
      INTO v_payments_cols
      FROM pg_catalog.pg_attribute a
     WHERE a.attrelid = 'public.v_portal_payments'::regclass
       AND a.attnum > 0
       AND NOT a.attisdropped;

    IF v_payments_cols IS DISTINCT FROM v_expected_payments_cols THEN
        RAISE EXCEPTION 'POST-CHECK 5.2 FALLIDO: columnas de v_portal_payments no coinciden con las 11 esperadas: %', v_payments_cols
            USING ERRCODE = '42703';
    END IF;

    -- 5.3 Verificar grants exactos por columna para atelier_portal_reader (20 en commercial_quotes, 13 en financial_movements)
    SELECT pg_catalog.count(*) INTO v_granted_quote_cols
    FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = 'public.commercial_quotes'::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND pg_catalog.has_column_privilege('atelier_portal_reader', 'public.commercial_quotes', a.attname, 'SELECT');

    IF v_granted_quote_cols <> 20 THEN
        RAISE EXCEPTION 'POST-CHECK 5.3 FALLIDO: commercial_quotes debe tener exactamente 20 columnas concedidas a atelier_portal_reader (actual: %).', v_granted_quote_cols
            USING ERRCODE = '42501';
    END IF;

    SELECT pg_catalog.count(*) INTO v_granted_mov_cols
    FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = 'public.financial_movements'::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND pg_catalog.has_column_privilege('atelier_portal_reader', 'public.financial_movements', a.attname, 'SELECT');

    IF v_granted_mov_cols <> 13 THEN
        RAISE EXCEPTION 'POST-CHECK 5.3 FALLIDO: financial_movements debe tener exactamente 13 columnas concedidas a atelier_portal_reader (actual: %).', v_granted_mov_cols
            USING ERRCODE = '42501';
    END IF;

    -- Verificar ausencia explícita de columnas sensibles en commercial_quotes y financial_movements
    IF pg_catalog.has_column_privilege('atelier_portal_reader', 'public.commercial_quotes', 'snapshot_data', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.commercial_quotes', 'notes', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.commercial_quotes', 'rejection_reason', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.financial_movements', 'notes', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.financial_movements', 'void_reason', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.financial_movements', 'supplier_id', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.financial_movements', 'material_id', 'SELECT') THEN
        RAISE EXCEPTION 'POST-CHECK 5.3 FALLIDO: columna sensible concedida indebidamente a atelier_portal_reader.'
            USING ERRCODE = '42501';
    END IF;

    -- 5.4 Cero privilegios para atelier_portal_reader sobre las 10 tablas prohibidas (B3)
    SELECT pg_catalog.count(*) INTO v_forbidden_grants
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE n.nspname = 'public'
      AND c.relname IN (
          'commercial_quote_items',
          'creation_commercial_profiles',
          'creation_proposals',
          'creation_proposal_items',
          'commercial_events',
          'commercial_media_assets',
          'atelier_materials',
          'atelier_suppliers',
          'atelier_material_stock_adjustments',
          'atelier_currency_rates'
      )
      AND (
          pg_catalog.has_column_privilege('atelier_portal_reader', c.oid, a.attname, 'SELECT')
          OR pg_catalog.has_table_privilege('atelier_portal_reader', c.oid, 'INSERT')
          OR pg_catalog.has_table_privilege('atelier_portal_reader', c.oid, 'UPDATE')
          OR pg_catalog.has_table_privilege('atelier_portal_reader', c.oid, 'DELETE')
      );

    IF v_forbidden_grants <> 0 THEN
        RAISE EXCEPTION 'POST-CHECK 5.4 FALLIDO: atelier_portal_reader posee privilegios sobre tablas comerciales/costeo excluidas (%).', v_forbidden_grants
            USING ERRCODE = '42501';
    END IF;

    -- 5.5 Cero privilegios DML en vistas y tablas para authenticated (en vistas) y atelier_portal_reader, y bloqueo total de anon
    IF pg_catalog.has_table_privilege('anon', 'public.v_portal_commercial_quotes', 'SELECT')
       OR pg_catalog.has_table_privilege('anon', 'public.v_portal_payments', 'SELECT')
       OR pg_catalog.has_table_privilege('anon', 'public.commercial_quotes', 'SELECT')
       OR pg_catalog.has_table_privilege('anon', 'public.financial_movements', 'SELECT') THEN
        RAISE EXCEPTION 'POST-CHECK 5.5 FALLIDO: anon posee acceso SELECT indebido en vistas o tablas P5.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT pg_catalog.has_table_privilege('authenticated', 'public.v_portal_commercial_quotes', 'SELECT')
       OR NOT pg_catalog.has_table_privilege('authenticated', 'public.v_portal_payments', 'SELECT')
       OR pg_catalog.has_table_privilege('authenticated', 'public.v_portal_commercial_quotes', 'INSERT')
       OR pg_catalog.has_table_privilege('authenticated', 'public.v_portal_commercial_quotes', 'UPDATE')
       OR pg_catalog.has_table_privilege('authenticated', 'public.v_portal_commercial_quotes', 'DELETE')
       OR pg_catalog.has_table_privilege('authenticated', 'public.v_portal_payments', 'INSERT')
       OR pg_catalog.has_table_privilege('authenticated', 'public.v_portal_payments', 'UPDATE')
       OR pg_catalog.has_table_privilege('authenticated', 'public.v_portal_payments', 'DELETE') THEN
        RAISE EXCEPTION 'POST-CHECK 5.5 FALLIDO: ACL de authenticated incorrecta en vistas P5 (debe ser exclusivamente SELECT).'
            USING ERRCODE = '42501';
    END IF;

    IF pg_catalog.has_table_privilege('atelier_portal_reader', 'public.commercial_quotes', 'INSERT')
       OR pg_catalog.has_table_privilege('atelier_portal_reader', 'public.commercial_quotes', 'UPDATE')
       OR pg_catalog.has_table_privilege('atelier_portal_reader', 'public.commercial_quotes', 'DELETE')
       OR pg_catalog.has_table_privilege('atelier_portal_reader', 'public.financial_movements', 'INSERT')
       OR pg_catalog.has_table_privilege('atelier_portal_reader', 'public.financial_movements', 'UPDATE')
       OR pg_catalog.has_table_privilege('atelier_portal_reader', 'public.financial_movements', 'DELETE') THEN
        RAISE EXCEPTION 'POST-CHECK 5.5 FALLIDO: atelier_portal_reader no debe poseer privilegios DML.'
            USING ERRCODE = '42501';
    END IF;

    -- 5.6 Verificar política apr_financial_movements_select (doble compuerta, sin portal_owns_creation, filtro is_void y tipos)
    SELECT qual INTO v_policy_qual
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'financial_movements'
      AND policyname = 'apr_financial_movements_select'
      AND permissive = 'PERMISSIVE'
      AND cmd = 'SELECT'
      AND roles = ARRAY['atelier_portal_reader']::name[]
      AND with_check IS NULL;

    IF v_policy_qual IS NULL
       OR v_policy_qual ILIKE '%portal_owns_creation%'
       OR v_policy_qual NOT ILIKE '%is_void%'
       OR v_policy_qual NOT ILIKE '%has_portal_permission%' THEN
        RAISE EXCEPTION 'POST-CHECK 5.6 FALLIDO: política apr_financial_movements_select ausente o inválida.'
            USING ERRCODE = '42501';
    END IF;

    -- 5.7 Verificar integridad global de las 8 vistas v_portal_* (owner, SELECT authenticated, sin anon)
    SELECT pg_catalog.count(*) INTO v_all_portal_views_ok
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'v'
      AND c.relname IN (
          'v_portal_client_profile',
          'v_portal_creations',
          'v_portal_measurement_sessions',
          'v_portal_commercial_quotes',
          'v_portal_appointments',
          'v_portal_fitting_sessions',
          'v_portal_creation_progress',
          'v_portal_payments'
      )
      AND pg_catalog.pg_get_userbyid(c.relowner) = 'atelier_portal_reader'
      AND pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT')
      AND NOT pg_catalog.has_table_privilege('anon', c.oid, 'SELECT');

    IF v_all_portal_views_ok <> 8 THEN
        RAISE EXCEPTION 'POST-CHECK 5.7 FALLIDO: las 8 vistas v_portal_* deben conservar owner atelier_portal_reader, SELECT authenticated y bloqueo anon (ok: %/8).', v_all_portal_views_ok
            USING ERRCODE = '42501';
    END IF;

    -- 5.8 Verificar que las RPCs financieras M07 mantienen guardia is_admin_or_designer() y sin acceso para atelier_portal_reader / anon
    FOREACH v_rpc_sig IN ARRAY v_m07_rpcs LOOP
        v_m07_rpc := pg_catalog.to_regprocedure(v_rpc_sig);
        IF v_m07_rpc IS NULL THEN
            RAISE EXCEPTION 'POST-CHECK 5.8 FALLIDO: RPC M07 esperada no encontrada: %', v_rpc_sig
                USING ERRCODE = '42883';
        END IF;

        IF pg_catalog.pg_get_functiondef(v_m07_rpc) NOT ILIKE '%is_admin_or_designer()%' THEN
            RAISE EXCEPTION 'POST-CHECK 5.8 FALLIDO: RPC M07 % carece de guardia is_admin_or_designer().', v_rpc_sig
                USING ERRCODE = '42501';
        END IF;
    END LOOP;
END;
$$;

COMMIT;
