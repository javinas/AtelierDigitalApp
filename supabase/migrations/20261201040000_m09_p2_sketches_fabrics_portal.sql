-- ==============================================================================
-- ATELIER DIGITAL — M09 P2: BOCETOS, PALETA (M04) Y SELECCIÓN TEXTIL CURADA (M05)
-- Archivo: supabase/migrations/20261201040000_m09_p2_sketches_fabrics_portal.sql
-- ==============================================================================
-- Alcance controlado e incremental (M09 Bloque P2 — ACT-21 / ACT-22):
--   1. Conceder SELECT mínimo a nivel de columna para atelier_portal_reader:
--      - public.creation_moodboards (11/14 cols; excluye artistic_notes, created_by, created_at).
--      - public.moodboard_items (14/19 cols mínimas referenciadas por las vistas;
--        excluye image_url [URL 365d], tags, library_item_id, created_by, created_at;
--        storage_path y metadata jamás se proyectan en vistas ni se exponen al cliente).
--      - public.atelier_materials (12/28 cols técnicas/sensoriales; excluye precios COP/USD,
--        unit, min_purchase_unit, current_stock, last_stock_check_at, supplier_id,
--        supplier_name, supplier_ref, sku_code, notes, photo_url, tags, created_by,
--        created_at, updated_at; storage_path solo evalúa booleano has_storage_image).
--      - public.creation_proposals (3/18 cols estructurales: id, creation_id, status;
--        excluye montos, subtotales, snapshot_data, notas y términos comerciales).
--      - public.creation_proposal_items (5/14 cols estructurales: id, proposal_id,
--        item_type, material_id, sort_order; excluye cantidades, precios y subtotales).
--      - Defensa explícita REVOKE ALL para atelier_portal_reader y anon sobre tablas
--        sensibles (design_library_items, atelier_suppliers, stock_adjustments,
--        currency_rates, commercial_media_assets, creation_commercial_profiles, etc.)
--        sin alterar privilegios authenticated de diseñadora/admin bajo RLS M03-M05.
--   2. Políticas RLS aditivas TO atelier_portal_reader con aislamiento por cliente
--      (EXISTS + get_portal_client_id(), cero llamadas a portal_owns_creation),
--      estados elegibles (in_review / approved para moodboards; submitted / approved
--      para propuestas), exclusión de editorial_note y doble compuerta de permisos.
--   3. Tres vistas nuevas SECURITY BARRIER (security_invoker = false) con patrón
--      certificado de owner transitorio postgres -> atelier_portal_reader (ACT-13.2-R1/R2),
--      cero privilegios sobre auth y bloqueo total a PUBLIC/anon:
--      - public.v_portal_creation_moodboards (11 cols)
--      - public.v_portal_moodboard_items (13 cols curadas + sanitización D2/D4)
--      - public.v_portal_creation_materials (14 cols deduplicadas por (creation_id, material_id))
--   4. Ampliación incremental de la lista blanca en public.log_portal_event para
--      incorporar 'view_fabrics' (D5), preservando SECURITY DEFINER y search_path = ''.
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
    v_existing_views INT;
    v_fn_oid OID;
BEGIN
    -- 1.1 Verificar integridad de rol atelier_portal_reader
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

    -- 1.2 Verificar RLS activo en las tablas base M04 / M05 / M03 / M09 involucradas (12 tablas)
    SELECT pg_catalog.count(*) INTO v_rls_count
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND c.relname IN (
          'creation_moodboards',
          'moodboard_items',
          'design_library_items',
          'atelier_materials',
          'atelier_suppliers',
          'atelier_material_stock_adjustments',
          'atelier_currency_rates',
          'creation_proposals',
          'creation_proposal_items',
          'commercial_media_assets',
          'creations',
          'client_portal_access'
      )
      AND c.relrowsecurity = true;

    IF v_rls_count <> 12 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: RLS debe estar activo en las 12 tablas M04/M05/M09 (activos: %/12).', v_rls_count
            USING ERRCODE = '42501';
    END IF;

    -- 1.3 Verificar funciones núcleo del portal
    v_fn_oid := pg_catalog.to_regprocedure('public.has_portal_permission(text, text, uuid)');
    IF v_fn_oid IS NULL THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: función public.has_portal_permission(text, text, uuid) no encontrada.'
            USING ERRCODE = '42883';
    END IF;

    IF pg_catalog.to_regprocedure('public.get_portal_client_id()') IS NULL THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: función public.get_portal_client_id() no encontrada.'
            USING ERRCODE = '42883';
    END IF;

    IF pg_catalog.to_regprocedure('public.log_portal_event(text, jsonb)') IS NULL THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: función public.log_portal_event(text, jsonb) no encontrada.'
            USING ERRCODE = '42883';
    END IF;

    -- 1.4 Verificar preservación de las 8 vistas v_portal_* previas (P1/P3/P5)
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
          'v_portal_payments'
      )
      AND pg_catalog.pg_get_userbyid(c.relowner) = 'atelier_portal_reader';

    IF v_existing_views <> 8 THEN
        RAISE EXCEPTION 'PRE-CHECK FALLIDO: deben existir las 8 vistas v_portal_* previas con owner atelier_portal_reader (actual: %).', v_existing_views
            USING ERRCODE = '42501';
    END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. PRIVILEGIOS MÍNIMOS A NIVEL DE COLUMNA Y DEFENSA DE TABLAS RESTRINGIDAS
-- ------------------------------------------------------------------------------

-- 2.1 public.creation_moodboards (11/14 cols; excluye artistic_notes, created_by, created_at)
REVOKE ALL ON TABLE public.creation_moodboards FROM atelier_portal_reader;
GRANT SELECT (
    id,
    creation_id,
    title,
    theme_concept,
    silhouette_code,
    neckline_code,
    sleeve_code,
    color_palette,
    status,
    approved_at,
    updated_at
) ON public.creation_moodboards TO atelier_portal_reader;

-- 2.2 public.moodboard_items (14/19 cols; excluye image_url [365d], tags, library_item_id, created_by, created_at)
-- Nota de mínimo privilegio: storage_path y metadata solo participan internamente en las vistas
-- security_invoker = false para calcular has_storage_image y vincular fabric_swatch sin proyectarse jamás.
REVOKE ALL ON TABLE public.moodboard_items FROM atelier_portal_reader;
GRANT SELECT (
    id,
    moodboard_id,
    creation_id,
    item_type,
    title,
    subtitle,
    description,
    image_key,
    storage_path,
    color_hex,
    is_pinned,
    sort_order,
    metadata,
    updated_at
) ON public.moodboard_items TO atelier_portal_reader;

-- 2.3 public.atelier_materials (12/28 cols técnicas/sensoriales curadas; 0 precios/proveedores/stock/SKU/notas/photo_url)
REVOKE ALL ON TABLE public.atelier_materials FROM atelier_portal_reader;
GRANT SELECT (
    id,
    name,
    category,
    composition,
    width_cm,
    color_code,
    color_name,
    is_active,
    weight_gsm,
    drape_profile,
    care_instructions,
    storage_path
) ON public.atelier_materials TO atelier_portal_reader;

-- 2.4 public.creation_proposals (3/18 cols de enlace estructural; 0 precios/totales/snapshot/notas)
REVOKE ALL ON TABLE public.creation_proposals FROM atelier_portal_reader;
GRANT SELECT (
    id,
    creation_id,
    status
) ON public.creation_proposals TO atelier_portal_reader;

-- 2.5 public.creation_proposal_items (5/14 cols de enlace estructural; 0 cantidades/precios/subtotales/notas)
REVOKE ALL ON TABLE public.creation_proposal_items FROM atelier_portal_reader;
GRANT SELECT (
    id,
    proposal_id,
    item_type,
    material_id,
    sort_order
) ON public.creation_proposal_items TO atelier_portal_reader;

-- 2.6 Defensa explícita sobre tablas sin exposición en portal (B3 + M04 biblioteca)
REVOKE ALL ON TABLE
    public.design_library_items,
    public.atelier_suppliers,
    public.atelier_material_stock_adjustments,
    public.atelier_currency_rates,
    public.creation_commercial_profiles,
    public.commercial_quote_items,
    public.commercial_events,
    public.commercial_media_assets
FROM atelier_portal_reader;

-- Bloqueo explícito de anon y PUBLIC sobre tablas base M04/M05
REVOKE ALL ON TABLE
    public.creation_moodboards,
    public.moodboard_items,
    public.design_library_items,
    public.atelier_materials,
    public.atelier_suppliers,
    public.atelier_material_stock_adjustments,
    public.atelier_currency_rates,
    public.creation_proposals,
    public.creation_proposal_items,
    public.commercial_media_assets
FROM PUBLIC, anon;

-- ------------------------------------------------------------------------------
-- 3. POLÍTICAS RLS ADITIVAS PARA atelier_portal_reader (DOBLE COMPUERTA + SIN portal_owns_creation)
-- ------------------------------------------------------------------------------

-- 3.1 creation_moodboards: visible al rol lector cuando moodboard está in_review/approved y existe permiso sketches:view o fabrics:view
DROP POLICY IF EXISTS "apr_creation_moodboards_select" ON public.creation_moodboards;

CREATE POLICY "apr_creation_moodboards_select"
    ON public.creation_moodboards
    FOR SELECT
    TO atelier_portal_reader
    USING (
        EXISTS (
            SELECT 1
            FROM public.creations cr
            WHERE cr.id = creation_moodboards.creation_id
              AND cr.client_id = public.get_portal_client_id()
        )
        AND status IN ('in_review', 'approved')
        AND public.has_portal_permission('creations', 'view', creation_id)
        AND (
            public.has_portal_permission('sketches', 'view', creation_id)
            OR public.has_portal_permission('fabrics', 'view', creation_id)
        )
    );

-- 3.2 moodboard_items: excluye editorial_note, exige moodboard elegible y permiso sketches:view (o fabrics:view solo en fabric_swatch)
DROP POLICY IF EXISTS "apr_moodboard_items_select" ON public.moodboard_items;

CREATE POLICY "apr_moodboard_items_select"
    ON public.moodboard_items
    FOR SELECT
    TO atelier_portal_reader
    USING (
        item_type <> 'editorial_note'
        AND EXISTS (
            SELECT 1
            FROM public.creations cr
            WHERE cr.id = moodboard_items.creation_id
              AND cr.client_id = public.get_portal_client_id()
        )
        AND EXISTS (
            SELECT 1
            FROM public.creation_moodboards cm
            WHERE cm.id = moodboard_items.moodboard_id
              AND cm.creation_id = moodboard_items.creation_id
              AND cm.status IN ('in_review', 'approved')
        )
        AND public.has_portal_permission('creations', 'view', creation_id)
        AND (
            public.has_portal_permission('sketches', 'view', creation_id)
            OR (
                item_type = 'fabric_swatch'
                AND public.has_portal_permission('fabrics', 'view', creation_id)
            )
        )
    );

-- 3.3 creation_proposals: solo submitted/approved con doble compuerta creations:view + fabrics:view
DROP POLICY IF EXISTS "apr_creation_proposals_select" ON public.creation_proposals;

CREATE POLICY "apr_creation_proposals_select"
    ON public.creation_proposals
    FOR SELECT
    TO atelier_portal_reader
    USING (
        EXISTS (
            SELECT 1
            FROM public.creations cr
            WHERE cr.id = creation_proposals.creation_id
              AND cr.client_id = public.get_portal_client_id()
        )
        AND status IN ('submitted', 'approved')
        AND public.has_portal_permission('creations', 'view', creation_id)
        AND public.has_portal_permission('fabrics', 'view', creation_id)
    );

-- 3.4 creation_proposal_items: solo ítems material vinculados a propuesta elegible con doble compuerta
DROP POLICY IF EXISTS "apr_creation_proposal_items_select" ON public.creation_proposal_items;

CREATE POLICY "apr_creation_proposal_items_select"
    ON public.creation_proposal_items
    FOR SELECT
    TO atelier_portal_reader
    USING (
        item_type = 'material'
        AND material_id IS NOT NULL
        AND EXISTS (
            SELECT 1
            FROM public.creation_proposals cp
            JOIN public.creations cr ON cr.id = cp.creation_id
            WHERE cp.id = creation_proposal_items.proposal_id
              AND cr.client_id = public.get_portal_client_id()
              AND cp.status IN ('submitted', 'approved')
              AND public.has_portal_permission('creations', 'view', cp.creation_id)
              AND public.has_portal_permission('fabrics', 'view', cp.creation_id)
        )
    );

-- 3.5 atelier_materials: solo materiales activos realmente vinculados a una creación autorizada del cliente activo
DROP POLICY IF EXISTS "apr_atelier_materials_select" ON public.atelier_materials;

CREATE POLICY "apr_atelier_materials_select"
    ON public.atelier_materials
    FOR SELECT
    TO atelier_portal_reader
    USING (
        is_active = true
        AND (
            EXISTS (
                SELECT 1
                FROM public.creation_proposal_items cpi
                JOIN public.creation_proposals cp ON cp.id = cpi.proposal_id
                JOIN public.creations cr ON cr.id = cp.creation_id
                WHERE cpi.material_id = atelier_materials.id
                  AND cpi.item_type = 'material'
                  AND cp.status IN ('submitted', 'approved')
                  AND cr.client_id = public.get_portal_client_id()
                  AND public.has_portal_permission('creations', 'view', cr.id)
                  AND public.has_portal_permission('fabrics', 'view', cr.id)
            )
            OR EXISTS (
                SELECT 1
                FROM public.moodboard_items mi
                JOIN public.creation_moodboards cm
                  ON cm.id = mi.moodboard_id
                 AND cm.creation_id = mi.creation_id
                JOIN public.creations cr ON cr.id = mi.creation_id
                WHERE mi.item_type = 'fabric_swatch'
                  AND (mi.metadata->>'material_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                  AND (mi.metadata->>'material_id')::uuid = atelier_materials.id
                  AND cm.status IN ('in_review', 'approved')
                  AND cr.client_id = public.get_portal_client_id()
                  AND public.has_portal_permission('creations', 'view', cr.id)
                  AND public.has_portal_permission('fabrics', 'view', cr.id)
            )
        )
    );

-- ------------------------------------------------------------------------------
-- 4. CREACIÓN DE VISTAS SECURITY BARRIER P2 (OWNER TRANSITORIO postgres -> atelier_portal_reader)
-- ------------------------------------------------------------------------------
GRANT atelier_portal_reader TO postgres WITH INHERIT TRUE, SET TRUE;

DO $$
BEGIN
    IF pg_catalog.to_regclass('public.v_portal_creation_moodboards') IS NOT NULL THEN
        EXECUTE 'ALTER VIEW public.v_portal_creation_moodboards OWNER TO postgres';
    END IF;
    IF pg_catalog.to_regclass('public.v_portal_moodboard_items') IS NOT NULL THEN
        EXECUTE 'ALTER VIEW public.v_portal_moodboard_items OWNER TO postgres';
    END IF;
    IF pg_catalog.to_regclass('public.v_portal_creation_materials') IS NOT NULL THEN
        EXECUTE 'ALTER VIEW public.v_portal_creation_materials OWNER TO postgres';
    END IF;
END;
$$;

GRANT atelier_portal_reader TO postgres WITH INHERIT FALSE, SET TRUE;

-- 4.1 Vista 1: public.v_portal_creation_moodboards (11 columnas curadas)
CREATE OR REPLACE VIEW public.v_portal_creation_moodboards
WITH (security_barrier = true, security_invoker = false) AS
SELECT
    cm.id,
    cm.creation_id,
    cm.title,
    cm.theme_concept,
    cm.silhouette_code,
    cm.neckline_code,
    cm.sleeve_code,
    cm.color_palette,
    cm.status,
    cm.approved_at,
    cm.updated_at
FROM public.creation_moodboards cm
JOIN public.creations cr ON cm.creation_id = cr.id
JOIN public.client_portal_access a ON cr.client_id = a.client_id
WHERE a.auth_user_id = auth.uid()
  AND a.status = 'active'
  AND cr.client_id = public.get_portal_client_id()
  AND cm.status IN ('in_review', 'approved')
  AND public.has_portal_permission('creations', 'view', cm.creation_id)
  AND public.has_portal_permission('sketches', 'view', cm.creation_id);

COMMENT ON VIEW public.v_portal_creation_moodboards IS
    'M09 P2: Proyección SECURITY BARRIER de moodboards M04 en estado in_review/approved (11 columnas; excluye artistic_notes, created_by y borradores/archivados).';

-- 4.2 Vista 2: public.v_portal_moodboard_items (13 columnas curadas + sanitización D2/D4)
CREATE OR REPLACE VIEW public.v_portal_moodboard_items
WITH (security_barrier = true, security_invoker = false) AS
SELECT
    mi.id,
    mi.moodboard_id,
    mi.creation_id,
    mi.item_type,
    mi.title,
    CASE
        WHEN mi.item_type = 'fabric_swatch' THEN NULL::text
        ELSE mi.subtitle
    END AS subtitle,
    CASE
        WHEN mi.item_type = 'fabric_swatch' THEN NULL::text
        ELSE mi.description
    END AS description,
    mi.image_key,
    (
        mi.storage_path IS NOT NULL
        AND pg_catalog.btrim(mi.storage_path) <> ''
    ) AS has_storage_image,
    mi.color_hex,
    mi.is_pinned,
    mi.sort_order,
    mi.updated_at
FROM public.moodboard_items mi
JOIN public.creation_moodboards cm
  ON cm.id = mi.moodboard_id
 AND cm.creation_id = mi.creation_id
JOIN public.creations cr ON mi.creation_id = cr.id
JOIN public.client_portal_access a ON cr.client_id = a.client_id
WHERE a.auth_user_id = auth.uid()
  AND a.status = 'active'
  AND cr.client_id = public.get_portal_client_id()
  AND cm.status IN ('in_review', 'approved')
  AND mi.item_type <> 'editorial_note'
  AND public.has_portal_permission('creations', 'view', mi.creation_id)
  AND public.has_portal_permission('sketches', 'view', mi.creation_id);

COMMENT ON VIEW public.v_portal_moodboard_items IS
    'M09 P2: Proyección SECURITY BARRIER de ítems visuales de moodboard M04 (13 columnas; excluye editorial_note, image_url 365d, storage_path, tags, metadata, library_item_id y textos libres de fabric_swatch).';

-- 4.3 Vista 3: public.v_portal_creation_materials (14 columnas curadas M05 deduplicadas)
CREATE OR REPLACE VIEW public.v_portal_creation_materials
WITH (security_barrier = true, security_invoker = false) AS
WITH proposal_links AS (
    SELECT
        cp.creation_id,
        cpi.material_id,
        pg_catalog.min(cpi.sort_order) AS proposal_sort_order
    FROM public.creation_proposal_items cpi
    JOIN public.creation_proposals cp ON cp.id = cpi.proposal_id
    JOIN public.creations cr ON cr.id = cp.creation_id
    JOIN public.client_portal_access a ON cr.client_id = a.client_id
    WHERE a.auth_user_id = auth.uid()
      AND a.status = 'active'
      AND cr.client_id = public.get_portal_client_id()
      AND cp.status IN ('submitted', 'approved')
      AND cpi.item_type = 'material'
      AND cpi.material_id IS NOT NULL
      AND public.has_portal_permission('creations', 'view', cp.creation_id)
      AND public.has_portal_permission('fabrics', 'view', cp.creation_id)
    GROUP BY cp.creation_id, cpi.material_id
),
moodboard_links AS (
    SELECT
        mi.creation_id,
        (mi.metadata->>'material_id')::uuid AS material_id,
        pg_catalog.min(mi.sort_order) AS moodboard_sort_order
    FROM public.moodboard_items mi
    JOIN public.creation_moodboards cm
      ON cm.id = mi.moodboard_id
     AND cm.creation_id = mi.creation_id
    JOIN public.creations cr ON cr.id = mi.creation_id
    JOIN public.client_portal_access a ON cr.client_id = a.client_id
    WHERE a.auth_user_id = auth.uid()
      AND a.status = 'active'
      AND cr.client_id = public.get_portal_client_id()
      AND cm.status IN ('in_review', 'approved')
      AND mi.item_type = 'fabric_swatch'
      AND (mi.metadata->>'material_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND public.has_portal_permission('creations', 'view', mi.creation_id)
      AND public.has_portal_permission('fabrics', 'view', mi.creation_id)
    GROUP BY mi.creation_id, (mi.metadata->>'material_id')::uuid
),
combined_links AS (
    SELECT
        COALESCE(pl.creation_id, ml.creation_id) AS creation_id,
        COALESCE(pl.material_id, ml.material_id) AS material_id,
        CASE
            WHEN pl.material_id IS NOT NULL AND ml.material_id IS NOT NULL THEN 'both'::text
            WHEN pl.material_id IS NOT NULL THEN 'proposal'::text
            ELSE 'moodboard'::text
        END AS source_kind,
        COALESCE(pl.proposal_sort_order, ml.moodboard_sort_order, 0) AS display_order
    FROM proposal_links pl
    FULL OUTER JOIN moodboard_links ml
      ON pl.creation_id = ml.creation_id
     AND pl.material_id = ml.material_id
)
SELECT
    cl.creation_id,
    am.id AS material_id,
    cl.source_kind,
    cl.display_order,
    am.name AS material_name,
    am.category,
    am.composition,
    am.color_name,
    am.color_code,
    am.width_cm,
    am.weight_gsm,
    am.drape_profile,
    am.care_instructions,
    (
        am.storage_path IS NOT NULL
        AND pg_catalog.btrim(am.storage_path) <> ''
    ) AS has_storage_image
FROM combined_links cl
JOIN public.atelier_materials am ON am.id = cl.material_id
WHERE am.is_active = true
  AND public.has_portal_permission('creations', 'view', cl.creation_id)
  AND public.has_portal_permission('fabrics', 'view', cl.creation_id);

COMMENT ON VIEW public.v_portal_creation_materials IS
    'M09 P2: Proyección SECURITY BARRIER consultiva y deduplicada por (creation_id, material_id) de textiles curados M05 vinculados vía propuestas (submitted/approved) o fabric_swatch; cero exposición de precios, stock, proveedores, SKU, notas ni rutas de Storage.';

-- 4.4 Transferencia inmediata de propiedad a atelier_portal_reader (cero privilegios sobre auth)
GRANT CREATE ON SCHEMA public TO atelier_portal_reader;

ALTER VIEW public.v_portal_creation_moodboards OWNER TO atelier_portal_reader;
ALTER VIEW public.v_portal_moodboard_items OWNER TO atelier_portal_reader;
ALTER VIEW public.v_portal_creation_materials OWNER TO atelier_portal_reader;

REVOKE CREATE ON SCHEMA public FROM atelier_portal_reader;

-- 4.5 Reafirmar ACLs bajo propietario atelier_portal_reader
SET LOCAL ROLE atelier_portal_reader;

REVOKE ALL ON
    public.v_portal_creation_moodboards,
    public.v_portal_moodboard_items,
    public.v_portal_creation_materials
FROM PUBLIC, anon;

GRANT SELECT ON
    public.v_portal_creation_moodboards,
    public.v_portal_moodboard_items,
    public.v_portal_creation_materials
TO authenticated;

RESET ROLE;

-- ------------------------------------------------------------------------------
-- 5. TELEMETRÍA M09 P2: INCORPORAR 'view_fabrics' EN public.log_portal_event (D5)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_portal_event(p_event_type text, p_metadata jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_access_id UUID;
    v_client_id UUID;
    v_uid UUID := auth.uid();
    v_ua TEXT;
    v_safe_metadata JSONB := COALESCE(p_metadata, '{}'::jsonb);
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Operación denegada: sesión autenticada requerida.'
            USING ERRCODE = '42501';
    END IF;

    IF p_event_type NOT IN (
        'view_portal_home', 'view_creation', 'view_sketches', 'view_fabrics',
        'view_quotation', 'view_appointment', 'view_measurements',
        'view_fittings', 'auth_logout'
    ) THEN
        RAISE EXCEPTION 'Operación denegada: evento de telemetría no autorizado.'
            USING ERRCODE = '42501';
    END IF;

    IF pg_catalog.pg_column_size(v_safe_metadata) > 2048 THEN
        RAISE EXCEPTION 'Operación denegada: metadata excede el límite permitido de 2 KB.'
            USING ERRCODE = '22023';
    END IF;

    SELECT id, client_id INTO v_access_id, v_client_id
    FROM public.client_portal_access
    WHERE auth_user_id = v_uid AND status = 'active';

    IF v_access_id IS NULL THEN
        RAISE EXCEPTION 'Operación denegada: no existe acceso activo de portal.'
            USING ERRCODE = '42501';
    END IF;

    BEGIN
        v_ua := pg_catalog.left(
            pg_catalog.regexp_replace(
                COALESCE(pg_catalog.current_setting('request.headers', true)::json->>'user-agent', ''),
                '[[:cntrl:]]', '', 'g'
            ),
            512
        );
    EXCEPTION WHEN OTHERS THEN
        v_ua := NULL;
    END;

    INSERT INTO public.client_portal_activity_log (
        portal_access_id, client_id, auth_user_id,
        category, origin, event_type, metadata, ip_address, user_agent, created_at
    ) VALUES (
        v_access_id, v_client_id, v_uid,
        'telemetry', 'client', p_event_type, v_safe_metadata, NULL, NULLIF(v_ua, ''), pg_catalog.now()
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.log_portal_event(TEXT, JSONB) FROM PUBLIC, anon, atelier_portal_reader;
GRANT EXECUTE ON FUNCTION public.log_portal_event(TEXT, JSONB) TO authenticated, service_role, postgres;

-- ------------------------------------------------------------------------------
-- 6. POST-CHECKS INTRA-TRANSACCIONALES FAIL-CLOSED
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_view_count INT;
    v_all_views_count INT;
    v_forbidden_grants INT;
    v_policy_count INT;
    v_mb_view_cols INT;
    v_mbi_view_cols INT;
    v_mat_view_cols INT;
    v_log_fn OID;
BEGIN
    -- 6.1 Verificar propiedades SECURITY BARRIER, owner = atelier_portal_reader y 0 auth/CREATE leaks
    IF pg_catalog.has_schema_privilege('atelier_portal_reader', 'auth', 'USAGE')
       OR pg_catalog.has_schema_privilege('atelier_portal_reader', 'auth', 'CREATE')
       OR pg_catalog.has_schema_privilege('atelier_portal_reader', 'public', 'CREATE') THEN
        RAISE EXCEPTION 'POST-CHECK 6.1 FALLIDO: atelier_portal_reader conservó privilegios prohibidos.'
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
        RAISE EXCEPTION 'POST-CHECK 6.1 FALLIDO: postgres no debe conservar inherit_option = true sobre atelier_portal_reader.'
            USING ERRCODE = '42501';
    END IF;

    SELECT pg_catalog.count(*) INTO v_view_count
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'v'
      AND c.relname IN (
          'v_portal_creation_moodboards',
          'v_portal_moodboard_items',
          'v_portal_creation_materials'
      )
      AND pg_catalog.pg_get_userbyid(c.relowner) = 'atelier_portal_reader'
      AND COALESCE(array_to_string(c.reloptions, ','), '') ILIKE '%security_barrier=true%';

    IF v_view_count <> 3 THEN
        RAISE EXCEPTION 'POST-CHECK 6.1 FALLIDO: las 3 vistas P2 deben existir con owner atelier_portal_reader y security_barrier=true (actual: %/3).', v_view_count
            USING ERRCODE = '42501';
    END IF;

    -- 6.2 Verificar número exacto y ausencia de columnas sensibles en vistas P2
    SELECT pg_catalog.count(*) INTO v_mb_view_cols
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'v_portal_creation_moodboards';

    SELECT pg_catalog.count(*) INTO v_mbi_view_cols
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'v_portal_moodboard_items';

    SELECT pg_catalog.count(*) INTO v_mat_view_cols
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'v_portal_creation_materials';

    IF v_mb_view_cols <> 11 OR v_mbi_view_cols <> 13 OR v_mat_view_cols <> 14 THEN
        RAISE EXCEPTION 'POST-CHECK 6.2 FALLIDO: conteo de columnas inesperado en vistas P2 (mb=%, mbi=%, mat=%).',
            v_mb_view_cols, v_mbi_view_cols, v_mat_view_cols
            USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name IN (
              'v_portal_creation_moodboards',
              'v_portal_moodboard_items',
              'v_portal_creation_materials'
          )
          AND column_name IN (
              'artistic_notes', 'image_url', 'storage_path', 'metadata', 'tags',
              'library_item_id', 'created_by', 'unit_price_cop', 'unit_price_usd',
              'unit_price', 'subtotal', 'materials_subtotal', 'labor_subtotal',
              'total_price', 'supplier_id', 'supplier_name', 'supplier_ref',
              'sku_code', 'current_stock', 'min_purchase_unit', 'notes', 'photo_url'
          )
    ) THEN
        RAISE EXCEPTION 'POST-CHECK 6.2 FALLIDO: columna sensible detectada en la proyección pública de una vista P2.'
            USING ERRCODE = '42501';
    END IF;

    -- 6.3 Verificar bloqueo total de tablas prohibidas para atelier_portal_reader
    SELECT pg_catalog.count(*) INTO v_forbidden_grants
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE n.nspname = 'public'
      AND c.relname IN (
          'design_library_items',
          'atelier_suppliers',
          'atelier_material_stock_adjustments',
          'atelier_currency_rates',
          'creation_commercial_profiles',
          'commercial_quote_items',
          'commercial_events',
          'commercial_media_assets'
      )
      AND (
          pg_catalog.has_column_privilege('atelier_portal_reader', c.oid, a.attname, 'SELECT')
          OR pg_catalog.has_table_privilege('atelier_portal_reader', c.oid, 'INSERT')
          OR pg_catalog.has_table_privilege('atelier_portal_reader', c.oid, 'UPDATE')
          OR pg_catalog.has_table_privilege('atelier_portal_reader', c.oid, 'DELETE')
      );

    IF v_forbidden_grants <> 0 THEN
        RAISE EXCEPTION 'POST-CHECK 6.3 FALLIDO: privilegio indebido detectado en tablas restringidas (%).', v_forbidden_grants
            USING ERRCODE = '42501';
    END IF;

    -- Verificar ausencia de grants sobre columnas sensibles de las tablas con lectura mínima
    IF pg_catalog.has_column_privilege('atelier_portal_reader', 'public.creation_moodboards', 'artistic_notes', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.moodboard_items', 'image_url', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.moodboard_items', 'tags', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.atelier_materials', 'unit_price_cop', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.atelier_materials', 'unit_price_usd', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.atelier_materials', 'supplier_name', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.atelier_materials', 'supplier_id', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.atelier_materials', 'sku_code', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.atelier_materials', 'current_stock', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.atelier_materials', 'notes', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.creation_proposals', 'total_price', 'SELECT')
       OR pg_catalog.has_column_privilege('atelier_portal_reader', 'public.creation_proposal_items', 'unit_price', 'SELECT') THEN
        RAISE EXCEPTION 'POST-CHECK 6.3 FALLIDO: columna sensible concedida a atelier_portal_reader.'
            USING ERRCODE = '42501';
    END IF;

    -- 6.4 Verificar 5 políticas RLS apr_* activas sin portal_owns_creation
    SELECT pg_catalog.count(*) INTO v_policy_count
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND policyname IN (
          'apr_creation_moodboards_select',
          'apr_moodboard_items_select',
          'apr_creation_proposals_select',
          'apr_creation_proposal_items_select',
          'apr_atelier_materials_select'
      )
      AND permissive = 'PERMISSIVE'
      AND cmd = 'SELECT'
      AND roles = ARRAY['atelier_portal_reader']::name[]
      AND with_check IS NULL
      AND qual NOT ILIKE '%portal_owns_creation%'
      AND qual ILIKE '%has_portal_permission%';

    IF v_policy_count <> 5 THEN
        RAISE EXCEPTION 'POST-CHECK 6.4 FALLIDO: deben existir 5 políticas apr_* P2 válidas (actual: %/5).', v_policy_count
            USING ERRCODE = '42501';
    END IF;

    -- 6.5 Verificar integridad global de las 11 vistas v_portal_* (8 previas + 3 P2)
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
          'v_portal_creation_materials'
      )
      AND pg_catalog.pg_get_userbyid(c.relowner) = 'atelier_portal_reader'
      AND pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT')
      AND NOT pg_catalog.has_table_privilege('anon', c.oid, 'SELECT')
      AND NOT pg_catalog.has_table_privilege('authenticated', c.oid, 'INSERT')
      AND NOT pg_catalog.has_table_privilege('authenticated', c.oid, 'UPDATE')
      AND NOT pg_catalog.has_table_privilege('authenticated', c.oid, 'DELETE');

    IF v_all_views_count <> 11 THEN
        RAISE EXCEPTION 'POST-CHECK 6.5 FALLIDO: las 11 vistas v_portal_* deben conservar ACL y owner seguros (ok: %/11).', v_all_views_count
            USING ERRCODE = '42501';
    END IF;

    -- 6.6 Verificar whitelist de 'view_fabrics' en public.log_portal_event
    v_log_fn := pg_catalog.to_regprocedure('public.log_portal_event(text, jsonb)');
    IF v_log_fn IS NULL
       OR pg_catalog.pg_get_functiondef(v_log_fn) NOT ILIKE '%view_fabrics%' THEN
        RAISE EXCEPTION 'POST-CHECK 6.6 FALLIDO: public.log_portal_event no incluye view_fabrics en su lista blanca.'
            USING ERRCODE = '42501';
    END IF;
END;
$$;

COMMIT;
