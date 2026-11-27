-- ==============================================================================
-- ATELIER DIGITAL — M09 P3: CITAS, FITTINGS CURADOS Y RESOLUCIÓN H-P3-01
-- Archivo: supabase/migrations/20261126180000_m09_p3_appointments_fittings_portal.sql
-- ==============================================================================
-- Alcance controlado e incremental (M09 Bloque P3 — ACT-11 / ACT-12):
--   1. Conceder SELECT mínimo a nivel de columna para atelier_portal_reader:
--      - public.atelier_appointments: +1 columna (creation_id) -> 10 columnas totales.
--        19 columnas operativas internas permanecen excluidas (title, outcome_notes,
--        assigned_staff, cancellation_reason, fitting_session_id, row_version, etc.).
--      - public.atelier_fitting_sessions: +5 columnas curadas (footwear_heel_cm,
--        garment_state_note, approval_scope, fit_approved_at, delivery_confirmed_at)
--        -> 15 columnas totales. 28 columnas técnicas/clínicas permanecen excluidas
--        (summary_notes, client_feedback_notes, fit_approval_notes, delivery_notes,
--        delivery_checklist, balance_assessment, requires_cad_revision, row_version, etc.).
--      - public.atelier_fitting_adjustments: 0 columnas concedidas (100 % excluida).
--   2. Extender de forma aditiva (sin DROP VIEW, preservando OID) mediante el
--      patrón certificado de owner transitorio postgres -> atelier_portal_reader
--      (ACT-13.2-R1: postgres resuelve auth.uid() en parseo DDL sin otorgar
--      USAGE ON SCHEMA auth a atelier_portal_reader, restituyendo de inmediato
--      OWNER TO atelier_portal_reader y reafirmando ACL bajo SET LOCAL ROLE):
--      - public.v_portal_appointments: añade creation_id al final (posición 8),
--        enmascarado a NULL cuando la clienta no posee creations:view sobre esa pieza.
--        Preserva permiso global appointments:view, client_visibility = 'client_visible',
--        exclusión de canceladas, security_barrier = true, security_invoker = false,
--        owner atelier_portal_reader y ACL SELECT solo para authenticated.
--      - public.v_portal_fitting_sessions: añade al final (posiciones 10..14)
--        footwear_heel_cm, garment_state_note, approval_scope, fit_approved_at y
--        delivery_confirmed_at. Preserva doble candado creations:view + fittings:view,
--        client_visibility = 'summary_ready' y exclusión de canceladas.
--   3. Resolver H-P3-01 preservando la inmutabilidad histórica de M06:
--      - Actualizar public.protect_m06_fitting_session_history() (trigger 02_history,
--        ejecutado antes de 03_audit_meta update_m06_audit_columns) para admitir una
--        excepción estricta de columna única (client_visibility IN ('internal_only',
--        'summary_ready')) sobre sesiones no canceladas únicamente cuando:
--          a) la invocación proviene de la RPC dedicada (GUC transaccional local
--             atelier.m09_visibility_rpc = 'on'),
--          b) el actor autenticado cumple auth.uid() IS NOT NULL AND is_admin_or_designer(),
--          c) las 42 columnas restantes (incluyendo notas, aprobaciones, entrega,
--             diagnósticos, autoría y row_version de entrada) son IS NOT DISTINCT FROM OLD.
--        El trigger 03_audit_meta continúa incrementando automáticamente row_version (+1)
--        y actualizando updated_at = now(). Cualquier UPDATE directo fuera de la RPC
--        sobre sesiones aprobadas/entregadas sigue rechazado con 42501.
--      - Crear RPC dedicada public.set_fitting_session_portal_visibility_m09(
--        p_session_id, p_expected_row_version, p_client_visibility) con bloqueo
--        jerárquico M06 (creations -> atelier_fitting_sessions), concurrencia PT409,
--        rechazo de anon/clientes/canceladas y search_path = ''.
--   4. Invariancia: no altera las otras 5 vistas v_portal_* (ni P1.2), ni las 8
--      políticas RLS apr_*, ni tablas/datos de clientes o creaciones.
--
-- Rollback conceptual (solo mediante nueva migración futura autorizada, sin DROP VIEW
-- salvo que se desee remover las columnas añadidas al final):
--   - Revocar EXECUTE y eliminar RPC set_fitting_session_portal_visibility_m09.
--   - Restaurar cuerpo previo de protect_m06_fitting_session_history().
--   - Revocar SELECT de las columnas nuevas en atelier_appointments y atelier_fitting_sessions.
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
    v_appt_cols INT;
    v_fit_cols INT;
    v_trig_count INT;
    v_apr_policy_count INT;
    v_views_owned INT;
    v_fn_oid OID;
BEGIN
    -- 1.1 Rol atelier_portal_reader íntegro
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

    -- 1.2 RLS activo en las 5 tablas base involucradas
    SELECT pg_catalog.count(*) INTO v_rls_count
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND c.relname IN (
          'atelier_appointments',
          'atelier_fitting_sessions',
          'atelier_fitting_adjustments',
          'creations',
          'client_portal_access'
      )
      AND c.relrowsecurity = true;

    IF v_rls_count <> 5 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: RLS debe estar activo en las 5 tablas involucradas (activos: %).', v_rls_count
            USING ERRCODE = '42501';
    END IF;

    -- 1.3 Esquema esperado de columnas en public.atelier_appointments (10 columnas utilizadas por vista + filtro)
    SELECT pg_catalog.count(*) INTO v_appt_cols
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'atelier_appointments'
      AND (
          (column_name = 'id' AND data_type = 'uuid')
          OR (column_name = 'client_id' AND data_type = 'uuid')
          OR (column_name = 'creation_id' AND data_type = 'uuid')
          OR (column_name = 'appointment_type' AND data_type = 'text')
          OR (column_name = 'status' AND data_type = 'text')
          OR (column_name = 'starts_at' AND data_type = 'timestamp with time zone')
          OR (column_name = 'ends_at' AND data_type = 'timestamp with time zone')
          OR (column_name = 'location_space' AND data_type = 'text')
          OR (column_name = 'preparation_notes' AND data_type = 'text')
          OR (column_name = 'client_visibility' AND data_type = 'text')
      );

    IF v_appt_cols <> 10 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: esquema inesperado en public.atelier_appointments (coincidencias: %/10).', v_appt_cols
            USING ERRCODE = '42703';
    END IF;

    -- 1.4 Esquema esperado de columnas en public.atelier_fitting_sessions (16 columnas relevantes)
    SELECT pg_catalog.count(*) INTO v_fit_cols
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'atelier_fitting_sessions'
      AND (
          (column_name = 'id' AND data_type = 'uuid')
          OR (column_name = 'creation_id' AND data_type = 'uuid')
          OR (column_name = 'session_number' AND data_type = 'integer')
          OR (column_name = 'round_type' AND data_type = 'text')
          OR (column_name = 'title' AND data_type = 'text')
          OR (column_name = 'status' AND data_type = 'text')
          OR (column_name = 'scheduled_at' AND data_type = 'timestamp with time zone')
          OR (column_name = 'conducted_at' AND data_type = 'timestamp with time zone')
          OR (column_name = 'location_note' AND data_type = 'text')
          OR (column_name = 'footwear_heel_cm' AND data_type = 'numeric')
          OR (column_name = 'garment_state_note' AND data_type = 'text')
          OR (column_name = 'approval_scope' AND data_type = 'text')
          OR (column_name = 'fit_approved_at' AND data_type = 'timestamp with time zone')
          OR (column_name = 'delivery_confirmed_at' AND data_type = 'timestamp with time zone')
          OR (column_name = 'client_visibility' AND data_type = 'text')
          OR (column_name = 'row_version' AND data_type = 'integer')
      );

    IF v_fit_cols <> 16 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: esquema inesperado en public.atelier_fitting_sessions (coincidencias: %/16).', v_fit_cols
            USING ERRCODE = '42703';
    END IF;

    -- 1.5 Verificar orden y presencia exacta de los 3 triggers BEFORE en public.atelier_fitting_sessions
    SELECT pg_catalog.count(*) INTO v_trig_count
    FROM pg_catalog.pg_trigger tg
    JOIN pg_catalog.pg_proc p ON p.oid = tg.tgfoid
    WHERE tg.tgrelid = 'public.atelier_fitting_sessions'::regclass
      AND NOT tg.tgisinternal
      AND tg.tgenabled = 'O'
      AND (
          (tg.tgname = 'trg_m06_sessions_01_links' AND p.proname = 'validate_m06_fitting_session_links')
          OR (tg.tgname = 'trg_m06_sessions_02_history' AND p.proname = 'protect_m06_fitting_session_history')
          OR (tg.tgname = 'trg_m06_sessions_03_audit_meta' AND p.proname = 'update_m06_audit_columns')
      );

    IF v_trig_count <> 3 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: los 3 triggers esperados de atelier_fitting_sessions no están activos con la firma prevista (encontrados: %/3).', v_trig_count
            USING ERRCODE = '42704';
    END IF;

    -- 1.6 Verificar las 7 vistas v_portal_* previas propiedad de atelier_portal_reader y las 8 políticas apr_*
    SELECT pg_catalog.count(*) INTO v_views_owned
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'v'
      AND c.relname IN (
          'v_portal_client_profile',
          'v_portal_creations',
          'v_portal_appointments',
          'v_portal_fitting_sessions',
          'v_portal_commercial_quotes',
          'v_portal_measurement_sessions',
          'v_portal_creation_progress'
      )
      AND pg_catalog.pg_get_userbyid(c.relowner) = 'atelier_portal_reader';

    IF v_views_owned <> 7 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: se esperaban las 7 vistas v_portal_* con owner atelier_portal_reader (encontradas: %/7).', v_views_owned
            USING ERRCODE = '42501';
    END IF;

    SELECT pg_catalog.count(*) INTO v_apr_policy_count
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND 'atelier_portal_reader' = ANY(roles);

    IF v_apr_policy_count <> 8 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: se esperaban exactamente 8 políticas TO atelier_portal_reader (encontradas: %).', v_apr_policy_count
            USING ERRCODE = '42501';
    END IF;

    -- 1.7 Funciones requeridas y cierre previo de portal_owns_creation(uuid)
    IF pg_catalog.to_regprocedure('public.is_admin_or_designer()') IS NULL
       OR pg_catalog.to_regprocedure('public.get_portal_client_id()') IS NULL
       OR pg_catalog.to_regprocedure('public.has_portal_permission(text, text, uuid)') IS NULL THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: faltan funciones de seguridad requeridas (is_admin_or_designer / get_portal_client_id / has_portal_permission).'
            USING ERRCODE = '42883';
    END IF;

    v_fn_oid := pg_catalog.to_regprocedure('public.portal_owns_creation(uuid)');
    IF v_fn_oid IS NOT NULL THEN
        IF pg_catalog.has_function_privilege('authenticated', v_fn_oid, 'EXECUTE')
           OR pg_catalog.has_function_privilege('anon', v_fn_oid, 'EXECUTE') THEN
            RAISE EXCEPTION 'PRE-CHECK FALLIDO: authenticated o anon poseen EXECUTE sobre public.portal_owns_creation(uuid).'
                USING ERRCODE = '42501';
        END IF;
    END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. GRANTS MÍNIMOS A NIVEL DE COLUMNA PARA atelier_portal_reader
-- ------------------------------------------------------------------------------
-- Citas M08: +1 columna (creation_id) para vínculo enmascarado en v_portal_appointments
GRANT SELECT (creation_id)
    ON public.atelier_appointments TO atelier_portal_reader;

-- Fittings M06: +5 columnas curadas para seguimiento en v_portal_fitting_sessions
GRANT SELECT (
    footwear_heel_cm,
    garment_state_note,
    approval_scope,
    fit_approved_at,
    delivery_confirmed_at
) ON public.atelier_fitting_sessions TO atelier_portal_reader;

-- Defensa explícita: cero privilegios sobre ajustes milimétricos de taller
REVOKE ALL ON TABLE public.atelier_fitting_adjustments FROM atelier_portal_reader;

-- ------------------------------------------------------------------------------
-- 3. EXTENSIÓN ADITIVA DE VISTAS CON OWNER TRANSITORIO (SIN DROP VIEW — ACT-13.2-R1)
-- ------------------------------------------------------------------------------
-- Motivo técnico PostgreSQL 17 (ACT-13.2):
--   atelier_portal_reader carece intencionalmente de USAGE sobre el esquema auth
--   (principio de mínimo privilegio). Para ejecutar CREATE OR REPLACE VIEW sin
--   DROP VIEW ni otorgar privilegios sobre auth:
--     a) Se registran los OIDs previos de ambas vistas en variables locales.
--     b) Se habilita transitoriamente INHERIT TRUE para permitir transferir el
--        owner de ambas vistas a postgres y se restablece INHERIT FALSE de inmediato.
--     c) Se recrean ambas vistas como postgres (resolviendo auth.uid() en parseo DDL
--        y conservando intacto el OID de cada vista).
--     d) Se restituye inmediatamente OWNER TO atelier_portal_reader con CREATE
--        transitorio sobre public y revocación inmediata.
--     e) Se reafirman REVOKE/GRANT bajo SET LOCAL ROLE atelier_portal_reader
--        (grantor correcto en PostgreSQL 17) y se verifica estado final de Sección 3.
DO $$
BEGIN
    PERFORM pg_catalog.set_config(
        'atelier.p3_appt_view_oid',
        ('public.v_portal_appointments'::regclass)::oid::text,
        true
    );
    PERFORM pg_catalog.set_config(
        'atelier.p3_fit_view_oid',
        ('public.v_portal_fitting_sessions'::regclass)::oid::text,
        true
    );
END;
$$;

-- 3.1 Transferencia transitoria de owner a postgres (con restitución inmediata de INHERIT FALSE)
GRANT atelier_portal_reader TO postgres WITH INHERIT TRUE, SET TRUE;

ALTER VIEW public.v_portal_appointments OWNER TO postgres;
ALTER VIEW public.v_portal_fitting_sessions OWNER TO postgres;

GRANT atelier_portal_reader TO postgres WITH INHERIT FALSE, SET TRUE;

-- 3.2 Citas M08 -> M09 (ejecutada como postgres; mantiene columnas 1..7 y añade creation_id en col 8)
CREATE OR REPLACE VIEW public.v_portal_appointments
WITH (security_barrier = true, security_invoker = false) AS
SELECT
    ap.id,
    ap.appointment_type,
    ap.status,
    ap.starts_at,
    ap.ends_at,
    ap.location_space,
    ap.preparation_notes,
    CASE
        WHEN ap.creation_id IS NOT NULL
             AND public.has_portal_permission('creations', 'view', ap.creation_id)
            THEN ap.creation_id
        ELSE NULL::uuid
    END AS creation_id
FROM public.atelier_appointments ap
JOIN public.client_portal_access a ON ap.client_id = a.client_id
WHERE ap.client_id IS NOT NULL
  AND a.auth_user_id = auth.uid()
  AND a.status = 'active'
  AND public.has_portal_permission('appointments', 'view', NULL)
  AND ap.client_visibility = 'client_visible'
  AND ap.status NOT IN ('cancelled');

-- 3.3 Fittings M06 -> M09 (ejecutada como postgres; mantiene columnas 1..9 y añade columnas curadas 10..14)
CREATE OR REPLACE VIEW public.v_portal_fitting_sessions
WITH (security_barrier = true, security_invoker = false) AS
SELECT
    fs.id,
    fs.creation_id,
    fs.session_number,
    fs.round_type,
    fs.title,
    fs.status,
    fs.scheduled_at,
    fs.conducted_at,
    fs.location_note,
    fs.footwear_heel_cm,
    fs.garment_state_note,
    fs.approval_scope,
    fs.fit_approved_at,
    fs.delivery_confirmed_at
FROM public.atelier_fitting_sessions fs
JOIN public.creations cr ON fs.creation_id = cr.id
JOIN public.client_portal_access a ON cr.client_id = a.client_id
WHERE a.auth_user_id = auth.uid()
  AND a.status = 'active'
  AND fs.status NOT IN ('cancelled')
  AND fs.client_visibility = 'summary_ready'
  AND public.has_portal_permission('creations', 'view', fs.creation_id)
  AND public.has_portal_permission('fittings', 'view', fs.creation_id);

-- 3.4 Restitución inmediata de propiedad a atelier_portal_reader (patrón certificado 20261118000000 / 20261126040000)
GRANT CREATE ON SCHEMA public TO atelier_portal_reader;

ALTER VIEW public.v_portal_appointments OWNER TO atelier_portal_reader;
ALTER VIEW public.v_portal_fitting_sessions OWNER TO atelier_portal_reader;

REVOKE CREATE ON SCHEMA public FROM atelier_portal_reader;

-- 3.5 Reafirmar ACLs bajo el rol propietario atelier_portal_reader (grantor PostgreSQL 17)
SET LOCAL ROLE atelier_portal_reader;

REVOKE ALL ON public.v_portal_appointments, public.v_portal_fitting_sessions FROM PUBLIC, anon;
GRANT SELECT ON public.v_portal_appointments, public.v_portal_fitting_sessions TO authenticated;

RESET ROLE;

-- 3.6 Verificación inmediata intra-transaccional de preservación de OID, restitución de owner y aislamiento de schema auth
DO $$
BEGIN
    IF (('public.v_portal_appointments'::regclass)::oid::text
        IS DISTINCT FROM pg_catalog.current_setting('atelier.p3_appt_view_oid', true))
       OR (('public.v_portal_fitting_sessions'::regclass)::oid::text
           IS DISTINCT FROM pg_catalog.current_setting('atelier.p3_fit_view_oid', true)) THEN
        RAISE EXCEPTION 'SECCIÓN 3 FALLIDA: el OID de v_portal_appointments o v_portal_fitting_sessions fue alterado.'
            USING ERRCODE = '42501';
    END IF;

    IF pg_catalog.pg_get_userbyid((SELECT relowner FROM pg_catalog.pg_class WHERE oid = 'public.v_portal_appointments'::regclass)) <> 'atelier_portal_reader'
       OR pg_catalog.pg_get_userbyid((SELECT relowner FROM pg_catalog.pg_class WHERE oid = 'public.v_portal_fitting_sessions'::regclass)) <> 'atelier_portal_reader' THEN
        RAISE EXCEPTION 'SECCIÓN 3 FALLIDA: las vistas deben quedar con owner atelier_portal_reader.'
            USING ERRCODE = '42501';
    END IF;

    IF pg_catalog.has_schema_privilege('atelier_portal_reader', 'auth', 'USAGE')
       OR pg_catalog.has_schema_privilege('atelier_portal_reader', 'auth', 'CREATE')
       OR pg_catalog.has_schema_privilege('atelier_portal_reader', 'public', 'CREATE') THEN
        RAISE EXCEPTION 'SECCIÓN 3 FALLIDA: atelier_portal_reader no debe poseer privilegios sobre auth ni CREATE sobre public.'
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
        RAISE EXCEPTION 'SECCIÓN 3 FALLIDA: postgres no debe conservar inherit_option = true sobre atelier_portal_reader.'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.set_config('atelier.p3_appt_view_oid', '', true);
    PERFORM pg_catalog.set_config('atelier.p3_fit_view_oid', '', true);
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. RESOLUCIÓN H-P3-01: EXCEPCIÓN ESTRICTA EN TRIGGER + RPC DEDICADA M06/M09
-- ------------------------------------------------------------------------------
-- 4.1 Actualizar protect_m06_fitting_session_history() preservando íntegramente
--     todas las reglas de inmutabilidad M06 y añadiendo únicamente la excepción
--     verificable de columna única (client_visibility) vía RPC autorizada.
CREATE OR REPLACE FUNCTION public.protect_m06_fitting_session_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_jwt_role TEXT := COALESCE(auth.role(), '');
    v_is_client_role BOOLEAN := (v_jwt_role IN ('authenticated', 'anon'))
        OR (current_user IN ('authenticated', 'anon'));
    v_has_children BOOLEAN := FALSE;
    v_has_open_adjustments BOOLEAN := FALSE;
    v_has_open_creation_adj BOOLEAN := FALSE;
    v_has_adj_req_other_session BOOLEAN := FALSE;
    v_is_fk_set_null_only BOOLEAN := FALSE;
    v_only_portal_visibility_change BOOLEAN := FALSE;
    v_only_delivery_ceremony BOOLEAN := FALSE;
BEGIN
    IF NOT v_is_client_role THEN
        IF TG_OP = 'DELETE' THEN
            RETURN OLD;
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.created_by IS DISTINCT FROM auth.uid() THEN
            RAISE EXCEPTION 'Autoría M06: created_by debe coincidir con el usuario autenticado.'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.status IN ('approved', 'cancelled')
           OR NEW.approval_scope IS NOT NULL
           OR NEW.approval_idempotency_key IS NOT NULL
           OR NEW.fit_approved_at IS NOT NULL
           OR NEW.fit_approved_by IS NOT NULL
           OR NEW.delivery_confirmed_at IS NOT NULL
           OR NEW.delivery_confirmed_by IS NOT NULL
           OR NEW.delivery_idempotency_key IS NOT NULL
           OR NEW.delivery_intent_fingerprint IS NOT NULL
           OR NEW.cancelled_at IS NOT NULL
           OR NEW.cancelled_by IS NOT NULL
           OR NEW.media_delete_receipts IS DISTINCT FROM '{}'::jsonb
        THEN
            RAISE EXCEPTION 'Ciclo M06: una sesión nueva no puede registrarse directamente como aprobada, cancelada ni entregada.'
                USING ERRCODE = '23514';
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF OLD.status IN ('completed', 'adjustments_required', 'approved', 'cancelled')
           OR OLD.conducted_at IS NOT NULL
           OR OLD.fit_approved_at IS NOT NULL
           OR OLD.delivery_confirmed_at IS NOT NULL
        THEN
            RAISE EXCEPTION 'Política histórica M06: no está permitido eliminar una sesión realizada, cancelada, aprobada o entregada (%).', OLD.id
                USING ERRCODE = '42501';
        END IF;

        SELECT EXISTS (
            SELECT 1 FROM public.atelier_fitting_adjustments
            WHERE fitting_session_id = OLD.id
               OR verified_in_session_id = OLD.id
               OR waived_in_session_id = OLD.id
            UNION ALL
            SELECT 1 FROM public.commercial_media_assets
            WHERE fitting_session_id = OLD.id
        ) INTO v_has_children;

        IF v_has_children THEN
            RAISE EXCEPTION 'Política histórica M06: la sesión (%) ya posee ajustes, referencias o fotografías asociadas y no puede eliminarse.', OLD.id
                USING ERRCODE = '42501';
        END IF;

        RETURN OLD;
    END IF;

    -- UPDATE: permitir únicamente cascada interna RI SET NULL sobre FKs nullable
    IF pg_catalog.pg_trigger_depth() > 0 THEN
        v_is_fk_set_null_only :=
            NEW.id IS NOT DISTINCT FROM OLD.id
            AND NEW.creation_id IS NOT DISTINCT FROM OLD.creation_id
            AND NEW.session_number IS NOT DISTINCT FROM OLD.session_number
            AND NEW.round_type IS NOT DISTINCT FROM OLD.round_type
            AND NEW.title IS NOT DISTINCT FROM OLD.title
            AND NEW.status IS NOT DISTINCT FROM OLD.status
            AND NEW.approval_scope IS NOT DISTINCT FROM OLD.approval_scope
            AND NEW.scheduled_at IS NOT DISTINCT FROM OLD.scheduled_at
            AND NEW.conducted_at IS NOT DISTINCT FROM OLD.conducted_at
            AND NEW.location_note IS NOT DISTINCT FROM OLD.location_note
            AND NEW.garment_state_note IS NOT DISTINCT FROM OLD.garment_state_note
            AND NEW.footwear_heel_cm IS NOT DISTINCT FROM OLD.footwear_heel_cm
            AND NEW.balance_assessment IS NOT DISTINCT FROM OLD.balance_assessment
            AND NEW.summary_notes IS NOT DISTINCT FROM OLD.summary_notes
            AND NEW.client_feedback_notes IS NOT DISTINCT FROM OLD.client_feedback_notes
            AND NEW.requires_cad_revision IS NOT DISTINCT FROM OLD.requires_cad_revision
            AND NEW.fit_approved_at IS NOT DISTINCT FROM OLD.fit_approved_at
            AND NEW.fit_approved_by IS NOT DISTINCT FROM OLD.fit_approved_by
            AND NEW.fit_approved_by_name IS NOT DISTINCT FROM OLD.fit_approved_by_name
            AND NEW.fit_approval_notes IS NOT DISTINCT FROM OLD.fit_approval_notes
            AND NEW.approval_idempotency_key IS NOT DISTINCT FROM OLD.approval_idempotency_key
            AND NEW.cancelled_at IS NOT DISTINCT FROM OLD.cancelled_at
            AND NEW.cancelled_by IS NOT DISTINCT FROM OLD.cancelled_by
            AND NEW.cancellation_reason IS NOT DISTINCT FROM OLD.cancellation_reason
            AND NEW.delivery_confirmed_at IS NOT DISTINCT FROM OLD.delivery_confirmed_at
            AND NEW.delivery_confirmed_by IS NOT DISTINCT FROM OLD.delivery_confirmed_by
            AND NEW.delivery_confirmed_by_name IS NOT DISTINCT FROM OLD.delivery_confirmed_by_name
            AND NEW.delivery_notes IS NOT DISTINCT FROM OLD.delivery_notes
            AND NEW.delivery_checklist IS NOT DISTINCT FROM OLD.delivery_checklist
            AND NEW.delivery_idempotency_key IS NOT DISTINCT FROM OLD.delivery_idempotency_key
            AND NEW.delivery_intent_fingerprint IS NOT DISTINCT FROM OLD.delivery_intent_fingerprint
            AND NEW.idempotency_key IS NOT DISTINCT FROM OLD.idempotency_key
            AND NEW.last_update_idempotency_key IS NOT DISTINCT FROM OLD.last_update_idempotency_key
            AND NEW.media_delete_receipts IS NOT DISTINCT FROM OLD.media_delete_receipts
            AND NEW.client_visibility IS NOT DISTINCT FROM OLD.client_visibility
            AND NEW.structured_metadata IS NOT DISTINCT FROM OLD.structured_metadata
            AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
            AND NEW.created_by_name IS NOT DISTINCT FROM OLD.created_by_name
            AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
            AND (
                (NEW.project_id IS NULL AND OLD.project_id IS NOT NULL)
                OR (NEW.pattern_execution_id IS NULL AND OLD.pattern_execution_id IS NOT NULL)
            );
        IF v_is_fk_set_null_only THEN
            RETURN NEW;
        END IF;
    END IF;

    -- Inmutabilidad absoluta de creación, numeración, llave de creación y autoría original
    IF NEW.creation_id IS DISTINCT FROM OLD.creation_id
       OR NEW.session_number IS DISTINCT FROM OLD.session_number
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_by_name IS DISTINCT FROM OLD.created_by_name
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR (OLD.idempotency_key IS NOT NULL AND NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key)
    THEN
        RAISE EXCEPTION 'Autoría e integridad M06: no está permitido alterar creación, número de ronda, idempotency_key, created_by o created_at de una sesión.'
            USING ERRCODE = '42501';
    END IF;

    -- Impedir degradación o manipulación directa de row_version (gestionada por trigger 03_audit_meta)
    IF NEW.row_version IS DISTINCT FROM OLD.row_version THEN
        RAISE EXCEPTION 'Concurrencia M06: row_version es gestionada automáticamente por el servidor.'
            USING ERRCODE = '42501';
    END IF;

    -- Proteger bitácora append-only de recibos de eliminación multimedia
    IF NEW.media_delete_receipts IS DISTINCT FROM OLD.media_delete_receipts
       AND NOT (NEW.media_delete_receipts @> OLD.media_delete_receipts)
    THEN
        RAISE EXCEPTION 'Auditoría M06: los recibos existentes en media_delete_receipts son append-only y no pueden borrarse ni reescribirse.'
            USING ERRCODE = '42501';
    END IF;

    -- Las sesiones canceladas permanecen absolutamente inmutables en todos los escenarios
    IF OLD.status = 'cancelled' THEN
        RAISE EXCEPTION 'Historial sellado M06: una sesión cancelada es inmutable; programe una nueva sesión.'
            USING ERRCODE = '42501';
    END IF;

    -- H-P3-01 (M09 P3): Excepción estricta de publicación/revocación de visibilidad curada hacia Portal M09.
    -- Exige simultáneamente: invocación desde RPC set_fitting_session_portal_visibility_m09,
    -- rol admin/designer autenticado, valor válido de client_visibility y 42/42 columnas restantes idénticas a OLD.
    IF pg_catalog.current_setting('atelier.m09_visibility_rpc', true) = 'on' THEN
        v_only_portal_visibility_change :=
            auth.uid() IS NOT NULL
            AND public.is_admin_or_designer()
            AND NEW.client_visibility IN ('internal_only', 'summary_ready')
            AND NEW.client_visibility IS DISTINCT FROM OLD.client_visibility
            AND NEW.id IS NOT DISTINCT FROM OLD.id
            AND NEW.creation_id IS NOT DISTINCT FROM OLD.creation_id
            AND NEW.project_id IS NOT DISTINCT FROM OLD.project_id
            AND NEW.pattern_execution_id IS NOT DISTINCT FROM OLD.pattern_execution_id
            AND NEW.session_number IS NOT DISTINCT FROM OLD.session_number
            AND NEW.round_type IS NOT DISTINCT FROM OLD.round_type
            AND NEW.title IS NOT DISTINCT FROM OLD.title
            AND NEW.status IS NOT DISTINCT FROM OLD.status
            AND NEW.approval_scope IS NOT DISTINCT FROM OLD.approval_scope
            AND NEW.scheduled_at IS NOT DISTINCT FROM OLD.scheduled_at
            AND NEW.conducted_at IS NOT DISTINCT FROM OLD.conducted_at
            AND NEW.location_note IS NOT DISTINCT FROM OLD.location_note
            AND NEW.garment_state_note IS NOT DISTINCT FROM OLD.garment_state_note
            AND NEW.footwear_heel_cm IS NOT DISTINCT FROM OLD.footwear_heel_cm
            AND NEW.balance_assessment IS NOT DISTINCT FROM OLD.balance_assessment
            AND NEW.summary_notes IS NOT DISTINCT FROM OLD.summary_notes
            AND NEW.client_feedback_notes IS NOT DISTINCT FROM OLD.client_feedback_notes
            AND NEW.requires_cad_revision IS NOT DISTINCT FROM OLD.requires_cad_revision
            AND NEW.fit_approved_at IS NOT DISTINCT FROM OLD.fit_approved_at
            AND NEW.fit_approved_by IS NOT DISTINCT FROM OLD.fit_approved_by
            AND NEW.fit_approved_by_name IS NOT DISTINCT FROM OLD.fit_approved_by_name
            AND NEW.fit_approval_notes IS NOT DISTINCT FROM OLD.fit_approval_notes
            AND NEW.approval_idempotency_key IS NOT DISTINCT FROM OLD.approval_idempotency_key
            AND NEW.cancelled_at IS NOT DISTINCT FROM OLD.cancelled_at
            AND NEW.cancelled_by IS NOT DISTINCT FROM OLD.cancelled_by
            AND NEW.cancellation_reason IS NOT DISTINCT FROM OLD.cancellation_reason
            AND NEW.delivery_confirmed_at IS NOT DISTINCT FROM OLD.delivery_confirmed_at
            AND NEW.delivery_confirmed_by IS NOT DISTINCT FROM OLD.delivery_confirmed_by
            AND NEW.delivery_confirmed_by_name IS NOT DISTINCT FROM OLD.delivery_confirmed_by_name
            AND NEW.delivery_notes IS NOT DISTINCT FROM OLD.delivery_notes
            AND NEW.delivery_checklist IS NOT DISTINCT FROM OLD.delivery_checklist
            AND NEW.delivery_idempotency_key IS NOT DISTINCT FROM OLD.delivery_idempotency_key
            AND NEW.delivery_intent_fingerprint IS NOT DISTINCT FROM OLD.delivery_intent_fingerprint
            AND NEW.idempotency_key IS NOT DISTINCT FROM OLD.idempotency_key
            AND NEW.last_update_idempotency_key IS NOT DISTINCT FROM OLD.last_update_idempotency_key
            AND NEW.media_delete_receipts IS NOT DISTINCT FROM OLD.media_delete_receipts
            AND NEW.row_version IS NOT DISTINCT FROM OLD.row_version
            AND NEW.structured_metadata IS NOT DISTINCT FROM OLD.structured_metadata
            AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
            AND NEW.created_by_name IS NOT DISTINCT FROM OLD.created_by_name
            AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
            AND NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at;

        IF NOT v_only_portal_visibility_change THEN
            RAISE EXCEPTION 'Seguridad M06/M09: la operación de visibilidad del portal solo autoriza alternar client_visibility con rol admin/designer sin modificar otros campos.'
                USING ERRCODE = '42501';
        END IF;

        RETURN NEW;
    END IF;

    -- Sellado completo de sesión aprobada (lista blanca total de columnas)
    IF OLD.status = 'approved' THEN
        IF OLD.delivery_confirmed_at IS NOT NULL THEN
            RAISE EXCEPTION 'Historial sellado M06: la sesión aprobada con entrega confirmada es completamente inmutable.'
                USING ERRCODE = '42501';
        END IF;

        IF OLD.approval_scope IS DISTINCT FROM 'final_for_delivery' THEN
            RAISE EXCEPTION 'Regla M06: esta sesión tiene aprobación intermedia (%) y queda sellada; la entrega final requiere una sesión aprobada como final_for_delivery.', OLD.approval_scope
                USING ERRCODE = '23514';
        END IF;

        v_only_delivery_ceremony :=
            OLD.delivery_confirmed_at IS NULL
            AND NEW.delivery_confirmed_at IS NOT NULL
            AND NEW.delivery_confirmed_by IS NOT NULL
            AND NEW.delivery_confirmed_by = auth.uid()
            AND NEW.delivery_intent_fingerprint IS NOT NULL
            AND pg_catalog.btrim(NEW.delivery_intent_fingerprint) <> ''
            AND NEW.project_id IS NOT DISTINCT FROM OLD.project_id
            AND NEW.pattern_execution_id IS NOT DISTINCT FROM OLD.pattern_execution_id
            AND NEW.round_type IS NOT DISTINCT FROM OLD.round_type
            AND NEW.title IS NOT DISTINCT FROM OLD.title
            AND NEW.status IS NOT DISTINCT FROM OLD.status
            AND NEW.approval_scope IS NOT DISTINCT FROM OLD.approval_scope
            AND NEW.scheduled_at IS NOT DISTINCT FROM OLD.scheduled_at
            AND NEW.conducted_at IS NOT DISTINCT FROM OLD.conducted_at
            AND NEW.location_note IS NOT DISTINCT FROM OLD.location_note
            AND NEW.garment_state_note IS NOT DISTINCT FROM OLD.garment_state_note
            AND NEW.footwear_heel_cm IS NOT DISTINCT FROM OLD.footwear_heel_cm
            AND NEW.balance_assessment IS NOT DISTINCT FROM OLD.balance_assessment
            AND NEW.summary_notes IS NOT DISTINCT FROM OLD.summary_notes
            AND NEW.client_feedback_notes IS NOT DISTINCT FROM OLD.client_feedback_notes
            AND NEW.requires_cad_revision IS NOT DISTINCT FROM OLD.requires_cad_revision
            AND NEW.fit_approved_at IS NOT DISTINCT FROM OLD.fit_approved_at
            AND NEW.fit_approved_by IS NOT DISTINCT FROM OLD.fit_approved_by
            AND NEW.fit_approved_by_name IS NOT DISTINCT FROM OLD.fit_approved_by_name
            AND NEW.fit_approval_notes IS NOT DISTINCT FROM OLD.fit_approval_notes
            AND NEW.approval_idempotency_key IS NOT DISTINCT FROM OLD.approval_idempotency_key
            AND NEW.cancelled_at IS NOT DISTINCT FROM OLD.cancelled_at
            AND NEW.cancelled_by IS NOT DISTINCT FROM OLD.cancelled_by
            AND NEW.cancellation_reason IS NOT DISTINCT FROM OLD.cancellation_reason
            AND NEW.idempotency_key IS NOT DISTINCT FROM OLD.idempotency_key
            AND NEW.last_update_idempotency_key IS NOT DISTINCT FROM OLD.last_update_idempotency_key
            AND NEW.media_delete_receipts IS NOT DISTINCT FROM OLD.media_delete_receipts
            AND NEW.client_visibility IS NOT DISTINCT FROM OLD.client_visibility
            AND NEW.structured_metadata IS NOT DISTINCT FROM OLD.structured_metadata;

        IF NOT v_only_delivery_ceremony THEN
            RAISE EXCEPTION 'Historial sellado M06: una sesión aprobada es inmutable en todos sus campos técnicos, notas y alcance (solo admite entrega única sobre final_for_delivery).'
                USING ERRCODE = '42501';
        END IF;

        RETURN NEW;
    END IF;

    IF OLD.status IN ('completed', 'adjustments_required') AND NEW.status = 'scheduled' THEN
        RAISE EXCEPTION 'Ciclo M06: una sesión ya ejecutada (%) no puede revertirse a programada (scheduled).', OLD.status
            USING ERRCODE = '23514';
    END IF;

    IF NEW.status = 'cancelled' THEN
        IF OLD.status <> 'scheduled' OR OLD.conducted_at IS NOT NULL OR NEW.conducted_at IS NOT NULL THEN
            RAISE EXCEPTION 'Ciclo M06: solo puede cancelarse una cita en estado scheduled que aún no ha sido realizada.'
                USING ERRCODE = '23514';
        END IF;

        IF NEW.cancelled_by IS DISTINCT FROM auth.uid() OR NEW.cancelled_at IS NULL THEN
            RAISE EXCEPTION 'Autoría M06: la cancelación debe registrar cancelled_at y cancelled_by del usuario actual.'
                USING ERRCODE = '42501';
        END IF;

        SELECT EXISTS (
            SELECT 1 FROM public.atelier_fitting_adjustments WHERE fitting_session_id = OLD.id
            UNION ALL
            SELECT 1 FROM public.commercial_media_assets WHERE fitting_session_id = OLD.id
        ) INTO v_has_children;

        IF v_has_children THEN
            RAISE EXCEPTION 'Ciclo M06: no puede cancelarse una cita que ya registró ajustes físicos o fotografías.'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    IF NEW.status IN ('completed', 'approved') THEN
        SELECT EXISTS (
            SELECT 1
            FROM public.atelier_fitting_adjustments
            WHERE fitting_session_id = NEW.id
              AND status IN ('pending', 'applied')
        ) INTO v_has_open_adjustments;

        IF v_has_open_adjustments THEN
            RAISE EXCEPTION 'Regla M06: la sesión (%) mantiene ajustes pending/applied abiertos y no puede pasar a %.', NEW.id, NEW.status
                USING ERRCODE = '23514';
        END IF;
    END IF;

    IF NEW.status = 'approved' THEN
        IF NEW.conducted_at IS NULL THEN
            RAISE EXCEPTION 'Regla M06: la aprobación de calce exige conducted_at confirmado.'
                USING ERRCODE = '23514';
        END IF;

        IF NEW.approval_scope NOT IN ('intermediate_round', 'final_for_delivery') THEN
            RAISE EXCEPTION 'Regla M06: debe especificar approval_scope (intermediate_round o final_for_delivery) al aprobar.'
                USING ERRCODE = '23514';
        END IF;

        IF NEW.approval_scope = 'final_for_delivery' THEN
            SELECT EXISTS (
                SELECT 1
                FROM public.atelier_fitting_adjustments
                WHERE creation_id = NEW.creation_id
                  AND status IN ('pending', 'applied')
            ) INTO v_has_open_creation_adj;

            IF v_has_open_creation_adj THEN
                RAISE EXCEPTION 'Regla M06: existen ajustes heredados aún abiertos en esta Creación; resuélvalos antes de aprobar como final_for_delivery.'
                    USING ERRCODE = '23514';
            END IF;

            SELECT EXISTS (
                SELECT 1
                FROM public.atelier_fitting_sessions
                WHERE creation_id = NEW.creation_id
                  AND id <> NEW.id
                  AND status = 'adjustments_required'
            ) INTO v_has_adj_req_other_session;

            IF v_has_adj_req_other_session THEN
                RAISE EXCEPTION 'Regla M06: existen otras pruebas con ajustes pendientes en la Creación antes de marcar aprobación final_for_delivery.'
                    USING ERRCODE = '23514';
            END IF;
        END IF;

        IF NEW.fit_approved_by IS DISTINCT FROM auth.uid() OR NEW.fit_approved_at IS NULL THEN
            RAISE EXCEPTION 'Autoría M06: fit_approved_by debe coincidir con el usuario que sella la aprobación.'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.delivery_confirmed_at IS NOT NULL THEN
            RAISE EXCEPTION 'Regla M06: el ceremonial de entrega debe ejecutarse después de aprobar el calce físico.'
                USING ERRCODE = '23514';
        END IF;
    ELSE
        IF NEW.approval_scope IS NOT NULL OR NEW.fit_approved_at IS NOT NULL OR NEW.fit_approved_by IS NOT NULL THEN
            RAISE EXCEPTION 'Integridad M06: approval_scope y sellos de aprobación solo aplican cuando status = approved.'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_m06_fitting_session_history() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.protect_m06_fitting_session_history() TO authenticated, service_role, postgres;

-- 4.2 RPC dedicada para alternar exclusivamente client_visibility hacia Portal M09.
--     Justificación de SECURITY DEFINER: aplica la jerarquía canónica de bloqueos M06
--     (FOR UPDATE sobre creations -> atelier_fitting_sessions) y activa la bandera
--     transaccional local atelier.m09_visibility_rpc tras validar estrictamente
--     auth.uid() + public.is_admin_or_designer().
CREATE OR REPLACE FUNCTION public.set_fitting_session_portal_visibility_m09(
    p_session_id UUID,
    p_expected_row_version INT,
    p_client_visibility TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor_id UUID := auth.uid();
    v_jwt_role TEXT := COALESCE(auth.role(), '');
    v_clean_visibility TEXT := pg_catalog.btrim(COALESCE(p_client_visibility, ''));
    v_creation_id UUID;
    v_client_id UUID;
    v_current public.atelier_fitting_sessions%ROWTYPE;
    v_updated public.atelier_fitting_sessions%ROWTYPE;
BEGIN
    -- 1. Autorización estricta: rechazar invocaciones anónimas, sin sesión o de rol client
    IF v_actor_id IS NULL
       OR v_jwt_role = 'anon'
       OR current_user = 'anon'
       OR NOT public.is_admin_or_designer()
    THEN
        RAISE EXCEPTION 'Acceso denegado: solo administración o diseño pueden gestionar la visibilidad de sesiones en el portal.'
            USING ERRCODE = '42501';
    END IF;

    -- 2. Validación de entrada fail-closed
    IF p_session_id IS NULL THEN
        RAISE EXCEPTION 'Identificador de sesión inválido.'
            USING ERRCODE = '23514';
    END IF;

    IF p_expected_row_version IS NULL OR p_expected_row_version < 1 THEN
        RAISE EXCEPTION 'Concurrencia M06: la versión esperada de la sesión es obligatoria.'
            USING ERRCODE = '23514';
    END IF;

    IF v_clean_visibility NOT IN ('internal_only', 'summary_ready') THEN
        RAISE EXCEPTION 'Visibilidad inválida: solo se admite internal_only o summary_ready.'
            USING ERRCODE = '23514';
    END IF;

    -- 3. Resolver vínculo íntegro sesión -> creación -> cliente sin filtrar detalles internos
    SELECT fs.creation_id, cr.client_id
    INTO v_creation_id, v_client_id
    FROM public.atelier_fitting_sessions fs
    JOIN public.creations cr ON cr.id = fs.creation_id
    WHERE fs.id = p_session_id;

    IF NOT FOUND OR v_creation_id IS NULL OR v_client_id IS NULL THEN
        RAISE EXCEPTION 'Sesión de prueba no disponible.'
            USING ERRCODE = '23503';
    END IF;

    -- 4. Orden canónico de bloqueos M06 (Nivel 1: creations -> Nivel 2: atelier_fitting_sessions)
    PERFORM 1 FROM public.creations WHERE id = v_creation_id FOR UPDATE;

    SELECT * INTO v_current
    FROM public.atelier_fitting_sessions
    WHERE id = p_session_id
      AND creation_id = v_creation_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Sesión de prueba no disponible.'
            USING ERRCODE = '23503';
    END IF;

    -- 5. Rechazar sesiones canceladas
    IF v_current.status = 'cancelled' THEN
        RAISE EXCEPTION 'No es posible publicar en el portal una sesión de prueba cancelada.'
            USING ERRCODE = '23514';
    END IF;

    -- 6. Control optimista compatible con M06 (PT409 -> HTTP 409 en PostgREST)
    IF v_current.row_version IS DISTINCT FROM p_expected_row_version THEN
        RAISE EXCEPTION 'Conflicto de concurrencia M06: la sesión fue actualizada recientemente. Recargue el expediente e intente nuevamente.'
            USING ERRCODE = 'PT409';
    END IF;

    -- 7. Idempotencia natural: si ya tiene el valor solicitado, no incrementar row_version
    IF v_current.client_visibility = v_clean_visibility THEN
        RETURN pg_catalog.jsonb_build_object(
            'success', true,
            'idempotent_replay', true,
            'session', pg_catalog.to_jsonb(v_current)
        );
    END IF;

    -- 8. Activar bandera local estrictamente durante el UPDATE de client_visibility
    PERFORM pg_catalog.set_config('atelier.m09_visibility_rpc', 'on', true);

    BEGIN
        UPDATE public.atelier_fitting_sessions
        SET client_visibility = v_clean_visibility
        WHERE id = p_session_id
          AND creation_id = v_creation_id
        RETURNING * INTO v_updated;
    EXCEPTION
        WHEN OTHERS THEN
            PERFORM pg_catalog.set_config('atelier.m09_visibility_rpc', '', true);
            RAISE;
    END;

    PERFORM pg_catalog.set_config('atelier.m09_visibility_rpc', '', true);

    RETURN pg_catalog.jsonb_build_object(
        'success', true,
        'idempotent_replay', false,
        'session', pg_catalog.to_jsonb(v_updated)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.set_fitting_session_portal_visibility_m09(UUID, INT, TEXT)
    FROM PUBLIC, anon, atelier_portal_reader;
GRANT EXECUTE ON FUNCTION public.set_fitting_session_portal_visibility_m09(UUID, INT, TEXT)
    TO authenticated, service_role, postgres;

-- ------------------------------------------------------------------------------
-- 5. POST-CHECKS FAIL-CLOSED (PostgreSQL 17)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_appt_grant_cols TEXT[];
    v_fit_grant_cols TEXT[];
    v_appt_view_cols TEXT[];
    v_fit_view_cols TEXT[];
    v_other_views_ok INT;
    v_apr_policy_count INT;
    v_trig_count INT;
    v_rpc_oid OID;
BEGIN
    -- 5.1 Rol atelier_portal_reader sin BYPASSRLS, sin LOGIN y sin CREATE en public
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_roles
        WHERE rolname = 'atelier_portal_reader'
          AND rolsuper = false
          AND rolbypassrls = false
          AND rolcanlogin = false
    ) OR pg_catalog.has_schema_privilege('atelier_portal_reader', 'public', 'CREATE') THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: atributos o privilegios de esquema inesperados en atelier_portal_reader.'
            USING ERRCODE = '42501';
    END IF;

    -- 5.2 Exactitud de conjunto de columnas SELECT concedidas en atelier_appointments (10 exactas; 0 escritura)
    SELECT pg_catalog.array_agg(a.attname::text ORDER BY a.attname::text)
    INTO v_appt_grant_cols
    FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = 'public.atelier_appointments'::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND pg_catalog.has_column_privilege('atelier_portal_reader', 'public.atelier_appointments', a.attname, 'SELECT');

    IF v_appt_grant_cols IS DISTINCT FROM ARRAY[
        'appointment_type',
        'client_id',
        'client_visibility',
        'creation_id',
        'ends_at',
        'id',
        'location_space',
        'preparation_notes',
        'starts_at',
        'status'
    ]::text[] THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: columnas SELECT inesperadas para atelier_portal_reader en atelier_appointments: %.', v_appt_grant_cols
            USING ERRCODE = '42501';
    END IF;

    IF pg_catalog.has_any_column_privilege('atelier_portal_reader', 'public.atelier_appointments', 'INSERT')
       OR pg_catalog.has_any_column_privilege('atelier_portal_reader', 'public.atelier_appointments', 'UPDATE')
       OR pg_catalog.has_table_privilege('atelier_portal_reader', 'public.atelier_appointments', 'DELETE') THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: atelier_portal_reader posee privilegios de escritura en atelier_appointments.'
            USING ERRCODE = '42501';
    END IF;

    -- 5.3 Exactitud de conjunto de columnas SELECT concedidas en atelier_fitting_sessions (15 exactas; 0 escritura)
    SELECT pg_catalog.array_agg(a.attname::text ORDER BY a.attname::text)
    INTO v_fit_grant_cols
    FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = 'public.atelier_fitting_sessions'::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND pg_catalog.has_column_privilege('atelier_portal_reader', 'public.atelier_fitting_sessions', a.attname, 'SELECT');

    IF v_fit_grant_cols IS DISTINCT FROM ARRAY[
        'approval_scope',
        'client_visibility',
        'conducted_at',
        'creation_id',
        'delivery_confirmed_at',
        'fit_approved_at',
        'footwear_heel_cm',
        'garment_state_note',
        'id',
        'location_note',
        'round_type',
        'scheduled_at',
        'session_number',
        'status',
        'title'
    ]::text[] THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: columnas SELECT inesperadas para atelier_portal_reader en atelier_fitting_sessions: %.', v_fit_grant_cols
            USING ERRCODE = '42501';
    END IF;

    IF pg_catalog.has_any_column_privilege('atelier_portal_reader', 'public.atelier_fitting_sessions', 'INSERT')
       OR pg_catalog.has_any_column_privilege('atelier_portal_reader', 'public.atelier_fitting_sessions', 'UPDATE')
       OR pg_catalog.has_table_privilege('atelier_portal_reader', 'public.atelier_fitting_sessions', 'DELETE') THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: atelier_portal_reader posee privilegios de escritura en atelier_fitting_sessions.'
            USING ERRCODE = '42501';
    END IF;

    -- 5.4 Cero acceso a atelier_fitting_adjustments
    IF pg_catalog.has_any_column_privilege('atelier_portal_reader', 'public.atelier_fitting_adjustments', 'SELECT')
       OR pg_catalog.has_table_privilege('atelier_portal_reader', 'public.atelier_fitting_adjustments', 'SELECT') THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: atelier_portal_reader no debe tener acceso alguno a atelier_fitting_adjustments.'
            USING ERRCODE = '42501';
    END IF;

    -- 5.5 Orden exacto de columnas, owner, reloptions y ACL en v_portal_appointments (8 columnas)
    SELECT pg_catalog.array_agg(a.attname::text ORDER BY a.attnum)
    INTO v_appt_view_cols
    FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = 'public.v_portal_appointments'::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped;

    IF v_appt_view_cols IS DISTINCT FROM ARRAY[
        'id',
        'appointment_type',
        'status',
        'starts_at',
        'ends_at',
        'location_space',
        'preparation_notes',
        'creation_id'
    ]::text[] THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: columnas u orden inesperado en v_portal_appointments: %.', v_appt_view_cols
            USING ERRCODE = '42703';
    END IF;

    -- 5.6 Orden exacto de columnas, owner, reloptions y ACL en v_portal_fitting_sessions (14 columnas)
    SELECT pg_catalog.array_agg(a.attname::text ORDER BY a.attnum)
    INTO v_fit_view_cols
    FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = 'public.v_portal_fitting_sessions'::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped;

    IF v_fit_view_cols IS DISTINCT FROM ARRAY[
        'id',
        'creation_id',
        'session_number',
        'round_type',
        'title',
        'status',
        'scheduled_at',
        'conducted_at',
        'location_note',
        'footwear_heel_cm',
        'garment_state_note',
        'approval_scope',
        'fit_approved_at',
        'delivery_confirmed_at'
    ]::text[] THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: columnas u orden inesperado en v_portal_fitting_sessions: %.', v_fit_view_cols
            USING ERRCODE = '42703';
    END IF;

    -- 5.7 Seguridad uniforme en las 7 vistas v_portal_* (owner, security_barrier, security_invoker, ACL)
    SELECT pg_catalog.count(*) INTO v_other_views_ok
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'v'
      AND c.relname IN (
          'v_portal_client_profile',
          'v_portal_creations',
          'v_portal_appointments',
          'v_portal_fitting_sessions',
          'v_portal_commercial_quotes',
          'v_portal_measurement_sessions',
          'v_portal_creation_progress'
      )
      AND pg_catalog.pg_get_userbyid(c.relowner) = 'atelier_portal_reader'
      AND c.reloptions @> ARRAY['security_barrier=true', 'security_invoker=false']::text[]
      AND pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT')
      AND NOT pg_catalog.has_table_privilege('authenticated', c.oid, 'INSERT')
      AND NOT pg_catalog.has_table_privilege('authenticated', c.oid, 'UPDATE')
      AND NOT pg_catalog.has_table_privilege('authenticated', c.oid, 'DELETE')
      AND NOT pg_catalog.has_table_privilege('anon', c.oid, 'SELECT')
      AND NOT EXISTS (
          SELECT 1
          FROM pg_catalog.aclexplode(COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))) acl
          WHERE acl.grantee = 0::oid
      );

    IF v_other_views_ok <> 7 THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: alguna de las 7 vistas v_portal_* incumple owner, security_barrier, security_invoker o ACL (válidas: %/7).', v_other_views_ok
            USING ERRCODE = '42501';
    END IF;

    -- 5.8 Invariancia de las 8 políticas apr_* y de los 3 triggers M06
    SELECT pg_catalog.count(*) INTO v_apr_policy_count
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND 'atelier_portal_reader' = ANY(roles);

    IF v_apr_policy_count <> 8 THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: conteo inesperado de políticas apr_* (%).', v_apr_policy_count
            USING ERRCODE = '42501';
    END IF;

    SELECT pg_catalog.count(*) INTO v_trig_count
    FROM pg_catalog.pg_trigger tg
    WHERE tg.tgrelid = 'public.atelier_fitting_sessions'::regclass
      AND NOT tg.tgisinternal
      AND tg.tgenabled = 'O'
      AND tg.tgname IN (
          'trg_m06_sessions_01_links',
          'trg_m06_sessions_02_history',
          'trg_m06_sessions_03_audit_meta'
      );

    IF v_trig_count <> 3 THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: los 3 triggers de atelier_fitting_sessions deben permanecer activos (encontrados: %/3).', v_trig_count
            USING ERRCODE = '42704';
    END IF;

    -- 5.9 Verificación de ACL y search_path en set_fitting_session_portal_visibility_m09
    v_rpc_oid := pg_catalog.to_regprocedure('public.set_fitting_session_portal_visibility_m09(uuid, integer, text)');
    IF v_rpc_oid IS NULL THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: RPC set_fitting_session_portal_visibility_m09 no creada.'
            USING ERRCODE = '42883';
    END IF;

    IF NOT pg_catalog.has_function_privilege('authenticated', v_rpc_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('anon', v_rpc_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('atelier_portal_reader', v_rpc_oid, 'EXECUTE')
       OR EXISTS (
           SELECT 1
           FROM pg_catalog.pg_proc p,
                LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) acl
           WHERE p.oid = v_rpc_oid
             AND acl.grantee = 0::oid
             AND acl.privilege_type = 'EXECUTE'
       ) THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: ACL inválida sobre set_fitting_session_portal_visibility_m09.'
            USING ERRCODE = '42501';
    END IF;
END;
$$;

COMMIT;
