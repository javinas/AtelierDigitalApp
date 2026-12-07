-- ==============================================================================
-- ATELIER DIGITAL — M09 P4: APROBACIONES Y OBSERVACIONES AUDITADAS DE CLIENTA
-- Archivo: supabase/migrations/20261207150000_m09_p4_client_interactions.sql
-- ==============================================================================
-- Alcance aditivo e idempotente (PostgreSQL 17 · Zero Trust · C15 preservada):
--   1. Tabla append-only public.client_portal_interactions (con RLS estricto:
--      admin/designer SELECT+UPDATE de revisión; atelier_portal_reader SELECT
--      filtrado por cliente + creations:view; cero escritura directa de clienta).
--   2. Vista #12 SECURITY BARRIER public.v_portal_creation_interactions (9 cols
--      seguras, owner atelier_portal_reader, cero exposición de IDs internos).
--   3. RPC atómica Zero Trust public.submit_portal_client_interaction_m09:
--      verifica auth.uid(), portal activo, ownership de creación, Doble Candado
--      y deny-overrides vía public.has_portal_permission(), registra interacción
--      y escribe auditoría inmutable en public.client_portal_activity_log.
--   4. RPC administrativa public.acknowledge_portal_interaction_m09:
--      restringida a public.is_admin_or_designer() para acuse de recibo y nota
--      editorial de respuesta a la clienta.
--   5. Post-checks fail-closed (12 vistas v_portal_*, ACLs y C15 intacta).
-- ==============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ------------------------------------------------------------------------------
-- 1. PRE-CHECKS FAIL-CLOSED (PostgreSQL 17)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_existing_views INT;
BEGIN
    -- 1.1 Verificar rol atelier_portal_reader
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

    -- 1.2 Verificar funciones núcleo requeridas
    IF pg_catalog.to_regprocedure('public.has_portal_permission(text, text, uuid)') IS NULL
       OR pg_catalog.to_regprocedure('public.get_portal_client_id()') IS NULL
       OR pg_catalog.to_regprocedure('public.is_admin_or_designer()') IS NULL THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: faltan funciones núcleo M09 requeridas.'
            USING ERRCODE = '42883';
    END IF;

    -- 1.3 Verificar preservación de las 11 vistas previas v_portal_*
    SELECT pg_catalog.count(*) INTO v_existing_views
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
          'v_portal_payments',
          'v_portal_creation_moodboards',
          'v_portal_moodboard_items',
          'v_portal_creation_materials'
      );

    IF v_existing_views <> 11 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: deben existir las 11 vistas previas v_portal_* (actual: %/11).', v_existing_views
            USING ERRCODE = '42P01';
    END IF;

    -- 1.4 Verificar preservación de la creación protegida C15
    PERFORM 1
    FROM public.creations cr
    WHERE cr.id = '141693a0-01e8-498a-bbb3-1c4f98036543'::uuid
      AND cr.status = 'approved';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: creación protegida C15 ausente o fuera de estado approved.'
            USING ERRCODE = 'P0001';
    END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. TABLA AUDITADA: public.client_portal_interactions (M09 P4)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.client_portal_interactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    portal_access_id UUID NOT NULL REFERENCES public.client_portal_access(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
    creation_id UUID NOT NULL REFERENCES public.creations(id) ON DELETE CASCADE,
    auth_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
    interaction_type TEXT NOT NULL CHECK (
        interaction_type IN (
            'sketch_approval',
            'fabric_approval',
            'quotation_approval',
            'client_observation'
        )
    ),
    topic TEXT NOT NULL DEFAULT 'general' CHECK (
        topic IN ('general', 'sketches', 'fabrics', 'fittings', 'quotations')
    ),
    message TEXT NOT NULL CHECK (
        pg_catalog.char_length(pg_catalog.btrim(message)) BETWEEN 3 AND 1500
    ),
    status TEXT NOT NULL DEFAULT 'pending_review' CHECK (
        status IN ('pending_review', 'acknowledged')
    ),
    designer_note TEXT NULL CHECK (
        designer_note IS NULL OR pg_catalog.char_length(pg_catalog.btrim(designer_note)) <= 1000
    ),
    reviewed_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.client_portal_interactions IS
    'M09 P4: Registro auditado de aprobaciones formales y observaciones enviadas por clientas desde su portal privado. Jamás modifica tablas internas M03/M04/M05 directamente.';

CREATE INDEX IF NOT EXISTS idx_cpi_creation_created
    ON public.client_portal_interactions(creation_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cpi_client_created
    ON public.client_portal_interactions(client_id, created_at DESC);

ALTER TABLE public.client_portal_interactions ENABLE ROW LEVEL SECURITY;

-- Evitar borrado o alteración de contenido original enviado por la clienta
CREATE OR REPLACE FUNCTION public.protect_portal_interaction_content()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Operación denegada: las interacciones del portal de clientas son permanentes.'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.portal_access_id IS DISTINCT FROM OLD.portal_access_id
           OR NEW.client_id IS DISTINCT FROM OLD.client_id
           OR NEW.creation_id IS DISTINCT FROM OLD.creation_id
           OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
           OR NEW.interaction_type IS DISTINCT FROM OLD.interaction_type
           OR NEW.topic IS DISTINCT FROM OLD.topic
           OR NEW.message IS DISTINCT FROM OLD.message
           OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
            RAISE EXCEPTION 'Operación denegada: el contenido original de una interacción de clienta es inmutable.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_portal_interaction_content ON public.client_portal_interactions;
CREATE TRIGGER trg_protect_portal_interaction_content
    BEFORE UPDATE OR DELETE ON public.client_portal_interactions
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_portal_interaction_content();

-- Políticas RLS sobre public.client_portal_interactions
DROP POLICY IF EXISTS "cpi_admin_designer_select" ON public.client_portal_interactions;
CREATE POLICY "cpi_admin_designer_select" ON public.client_portal_interactions
    FOR SELECT TO authenticated
    USING (public.is_admin_or_designer());

DROP POLICY IF EXISTS "cpi_admin_designer_update" ON public.client_portal_interactions;
CREATE POLICY "cpi_admin_designer_update" ON public.client_portal_interactions
    FOR UPDATE TO authenticated
    USING (public.is_admin_or_designer())
    WITH CHECK (public.is_admin_or_designer());

DROP POLICY IF EXISTS "apr_portal_interactions_select" ON public.client_portal_interactions;
CREATE POLICY "apr_portal_interactions_select" ON public.client_portal_interactions
    FOR SELECT TO atelier_portal_reader
    USING (
        client_id = public.get_portal_client_id()
        AND public.has_portal_permission('creations', 'view', creation_id)
    );

-- Privilegios mínimos sobre la tabla base
REVOKE ALL ON public.client_portal_interactions FROM PUBLIC, anon, authenticated, atelier_portal_reader;

GRANT SELECT ON public.client_portal_interactions TO authenticated;
GRANT UPDATE (status, designer_note, reviewed_by, reviewed_at)
    ON public.client_portal_interactions TO authenticated;

GRANT SELECT (
    id,
    creation_id,
    client_id,
    interaction_type,
    topic,
    message,
    status,
    designer_note,
    reviewed_at,
    created_at
) ON public.client_portal_interactions TO atelier_portal_reader;

-- ------------------------------------------------------------------------------
-- 3. VISTA CURADA #12 SECURITY BARRIER: public.v_portal_creation_interactions
-- ------------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_portal_creation_interactions
WITH (security_barrier = true, security_invoker = false) AS
SELECT
    i.id,
    i.creation_id,
    i.interaction_type,
    i.topic,
    i.message,
    i.status,
    i.designer_note,
    i.reviewed_at,
    i.created_at
FROM public.client_portal_interactions i
WHERE i.client_id = public.get_portal_client_id()
  AND public.has_portal_permission('creations', 'view', i.creation_id);

COMMENT ON VIEW public.v_portal_creation_interactions IS
    'M09 P4: Proyección SECURITY BARRIER de aprobaciones y observaciones enviadas por la clienta y acuses de recibo del atelier; excluye portal_access_id, client_id, auth_user_id y reviewed_by.';

-- Transferencia inmediata de propiedad a atelier_portal_reader (patrón certificado PG 17)
GRANT CREATE ON SCHEMA public TO atelier_portal_reader;
ALTER VIEW public.v_portal_creation_interactions OWNER TO atelier_portal_reader;
REVOKE CREATE ON SCHEMA public FROM atelier_portal_reader;

SET LOCAL ROLE atelier_portal_reader;
REVOKE ALL ON public.v_portal_creation_interactions FROM PUBLIC, anon;
GRANT SELECT ON public.v_portal_creation_interactions TO authenticated;
RESET ROLE;

-- ------------------------------------------------------------------------------
-- 4. RPC ZERO TRUST DE ENVÍO DE INTERACCIÓN (CLIENTA AUTENTICADA)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_portal_client_interaction_m09(
    p_creation_id UUID,
    p_interaction_type TEXT,
    p_topic TEXT DEFAULT 'general',
    p_message TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid UUID;
    v_access RECORD;
    v_creation_client_id UUID;
    v_clean_type TEXT;
    v_clean_topic TEXT;
    v_clean_message TEXT;
    v_can_perform BOOLEAN := false;
    v_inserted RECORD;
    v_audit_event TEXT;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Autenticación requerida para enviar interacciones desde el portal.'
            USING ERRCODE = '42501';
    END IF;

    IF p_creation_id IS NULL THEN
        RAISE EXCEPTION 'Debes indicar una creación válida.'
            USING ERRCODE = '22023';
    END IF;

    v_clean_type := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_interaction_type, '')));
    v_clean_topic := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_topic, 'general')));
    v_clean_message := pg_catalog.btrim(COALESCE(p_message, ''));

    IF v_clean_type NOT IN (
        'sketch_approval',
        'fabric_approval',
        'quotation_approval',
        'client_observation'
    ) THEN
        RAISE EXCEPTION 'Tipo de interacción no permitido: %.', v_clean_type
            USING ERRCODE = '22023';
    END IF;

    IF v_clean_topic NOT IN ('general', 'sketches', 'fabrics', 'fittings', 'quotations') THEN
        RAISE EXCEPTION 'Tema de interacción no permitido: %.', v_clean_topic
            USING ERRCODE = '22023';
    END IF;

    IF pg_catalog.char_length(v_clean_message) < 3 OR pg_catalog.char_length(v_clean_message) > 1500 THEN
        RAISE EXCEPTION 'El mensaje debe tener entre 3 y 1500 caracteres.'
            USING ERRCODE = '22023';
    END IF;

    -- Verificar acceso activo al portal
    SELECT id, client_id, status
    INTO v_access
    FROM public.client_portal_access
    WHERE auth_user_id = v_uid
      AND status = 'active'
    LIMIT 1;

    IF v_access.id IS NULL THEN
        RAISE EXCEPTION 'Tu acceso al portal no está activo.'
            USING ERRCODE = '42501';
    END IF;

    -- Verificar pertenencia estricta de la creación a esta clienta
    SELECT client_id
    INTO v_creation_client_id
    FROM public.creations
    WHERE id = p_creation_id;

    IF v_creation_client_id IS NULL OR v_creation_client_id <> v_access.client_id THEN
        RAISE EXCEPTION 'No tienes autorización sobre esta creación.'
            USING ERRCODE = '42501';
    END IF;

    -- Verificar Doble Candado + deny-overrides
    IF NOT public.has_portal_permission('creations', 'view', p_creation_id) THEN
        RAISE EXCEPTION 'No tienes permiso activo para interactuar con esta creación.'
            USING ERRCODE = '42501';
    END IF;

    IF v_clean_type = 'sketch_approval' THEN
        v_can_perform := public.has_portal_permission('sketches', 'view', p_creation_id)
            AND public.has_portal_permission('sketches', 'approve', p_creation_id);
        v_clean_topic := 'sketches';
    ELSIF v_clean_type = 'fabric_approval' THEN
        v_can_perform := public.has_portal_permission('fabrics', 'view', p_creation_id)
            AND (
                public.has_portal_permission('fabrics', 'approve', p_creation_id)
                OR public.has_portal_permission('sketches', 'approve', p_creation_id)
            );
        v_clean_topic := 'fabrics';
    ELSIF v_clean_type = 'quotation_approval' THEN
        v_can_perform := public.has_portal_permission('quotations', 'view', p_creation_id)
            AND (
                public.has_portal_permission('quotations', 'approve', p_creation_id)
                OR public.has_portal_permission('sketches', 'approve', p_creation_id)
            );
        v_clean_topic := 'quotations';
    ELSIF v_clean_type = 'client_observation' THEN
        v_can_perform := public.has_portal_permission('messaging', 'observe', p_creation_id);
    END IF;

    IF NOT v_can_perform THEN
        RAISE EXCEPTION 'Esta acción no está habilitada para tu cuenta en esta creación.'
            USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.client_portal_interactions (
        portal_access_id,
        client_id,
        creation_id,
        auth_user_id,
        interaction_type,
        topic,
        message
    ) VALUES (
        v_access.id,
        v_access.client_id,
        p_creation_id,
        v_uid,
        v_clean_type,
        v_clean_topic,
        v_clean_message
    )
    RETURNING id, creation_id, interaction_type, topic, message, status, designer_note, reviewed_at, created_at
    INTO v_inserted;

    v_audit_event := CASE
        WHEN v_clean_type = 'client_observation' THEN 'client_observation_submitted'
        ELSE 'client_approval_submitted'
    END;

    INSERT INTO public.client_portal_activity_log (
        portal_access_id,
        client_id,
        auth_user_id,
        category,
        origin,
        event_type,
        metadata
    ) VALUES (
        v_access.id,
        v_access.client_id,
        v_uid,
        'business',
        'client',
        v_audit_event,
        pg_catalog.jsonb_build_object(
            'interaction_id', v_inserted.id,
            'creation_id', p_creation_id,
            'interaction_type', v_clean_type,
            'topic', v_clean_topic
        )
    );

    RETURN pg_catalog.jsonb_build_object(
        'id', v_inserted.id,
        'creation_id', v_inserted.creation_id,
        'interaction_type', v_inserted.interaction_type,
        'topic', v_inserted.topic,
        'message', v_inserted.message,
        'status', v_inserted.status,
        'designer_note', v_inserted.designer_note,
        'reviewed_at', v_inserted.reviewed_at,
        'created_at', v_inserted.created_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_portal_client_interaction_m09(UUID, TEXT, TEXT, TEXT)
    FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_portal_client_interaction_m09(UUID, TEXT, TEXT, TEXT)
    TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. RPC DE ACUSE DE RECIBO PARA DISEÑADORA / ADMINISTRADOR
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.acknowledge_portal_interaction_m09(
    p_interaction_id UUID,
    p_designer_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid UUID;
    v_clean_note TEXT;
    v_updated RECORD;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL OR NOT public.is_admin_or_designer() THEN
        RAISE EXCEPTION 'Solo la diseñadora o el administrador pueden acusar recibo de interacciones.'
            USING ERRCODE = '42501';
    END IF;

    IF p_interaction_id IS NULL THEN
        RAISE EXCEPTION 'Identificador de interacción inválido.'
            USING ERRCODE = '22023';
    END IF;

    v_clean_note := NULLIF(pg_catalog.btrim(COALESCE(p_designer_note, '')), '');
    IF v_clean_note IS NOT NULL AND pg_catalog.char_length(v_clean_note) > 1000 THEN
        RAISE EXCEPTION 'La nota de respuesta del atelier no puede superar 1000 caracteres.'
            USING ERRCODE = '22023';
    END IF;

    UPDATE public.client_portal_interactions
    SET status = 'acknowledged',
        designer_note = COALESCE(v_clean_note, designer_note),
        reviewed_by = v_uid,
        reviewed_at = pg_catalog.now()
    WHERE id = p_interaction_id
    RETURNING id, portal_access_id, client_id, creation_id, interaction_type, topic, status, designer_note, reviewed_at
    INTO v_updated;

    IF v_updated.id IS NULL THEN
        RAISE EXCEPTION 'Interacción del portal no encontrada.'
            USING ERRCODE = 'P0002';
    END IF;

    INSERT INTO public.client_portal_activity_log (
        portal_access_id,
        client_id,
        auth_user_id,
        category,
        origin,
        event_type,
        metadata
    ) VALUES (
        v_updated.portal_access_id,
        v_updated.client_id,
        v_uid,
        'business',
        'system',
        'interaction_acknowledged',
        pg_catalog.jsonb_build_object(
            'interaction_id', v_updated.id,
            'creation_id', v_updated.creation_id,
            'interaction_type', v_updated.interaction_type
        )
    );

    RETURN pg_catalog.jsonb_build_object(
        'id', v_updated.id,
        'status', v_updated.status,
        'designer_note', v_updated.designer_note,
        'reviewed_at', v_updated.reviewed_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.acknowledge_portal_interaction_m09(UUID, TEXT)
    FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acknowledge_portal_interaction_m09(UUID, TEXT)
    TO authenticated;

-- ------------------------------------------------------------------------------
-- 6. POST-CHECKS FAIL-CLOSED (12 VISTAS v_portal_*, RLS, ACLs Y C15)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_all_views_count INT;
    v_rls_enabled BOOLEAN;
BEGIN
    SELECT c.relrowsecurity INTO v_rls_enabled
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'client_portal_interactions';

    IF COALESCE(v_rls_enabled, false) IS NOT TRUE THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: RLS debe estar activo en public.client_portal_interactions.'
            USING ERRCODE = '42501';
    END IF;

    SELECT pg_catalog.count(*) INTO v_all_views_count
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
          'v_portal_payments',
          'v_portal_creation_moodboards',
          'v_portal_moodboard_items',
          'v_portal_creation_materials',
          'v_portal_creation_interactions'
      )
      AND pg_catalog.pg_get_userbyid(c.relowner) = 'atelier_portal_reader'
      AND pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT')
      AND NOT pg_catalog.has_table_privilege('anon', c.oid, 'SELECT')
      AND NOT pg_catalog.has_table_privilege('authenticated', c.oid, 'INSERT')
      AND NOT pg_catalog.has_table_privilege('authenticated', c.oid, 'UPDATE')
      AND NOT pg_catalog.has_table_privilege('authenticated', c.oid, 'DELETE');

    IF v_all_views_count <> 12 THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: las 12 vistas v_portal_* deben conservar owner y ACL seguros (ok: %/12).', v_all_views_count
            USING ERRCODE = '42501';
    END IF;

    -- Confirmar C15 intacta
    PERFORM 1
    FROM public.creations cr
    WHERE cr.id = '141693a0-01e8-498a-bbb3-1c4f98036543'::uuid
      AND cr.status = 'approved';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'POST-CHECK FALLIDO: creación protegida C15 alterada.'
            USING ERRCODE = 'P0001';
    END IF;
END;
$$;

COMMIT;
