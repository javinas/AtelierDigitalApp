-- ==============================================================================
-- ATELIER DIGITAL — MIGRACIÓN OPCIÓN B: MAISON & JOURNAL VIP (M09)
-- Archivo: supabase/migrations/20261217120000_editorial_journal_vip_portal_m09.sql
-- ==============================================================================
-- PROPÓSITO:
--   1. Habilitar la categoría editorial 'vip_privileges' (Privilegios y ofertas
--      VIP) en public.editorial_events y public.editorial_posts.
--   2. Agregar la columna vip_portal_only (BOOLEAN DEFAULT FALSE) para que la
--      diseñadora o administración puedan publicar invitaciones cerradas,
--      preventas u ofertas exclusivas visibles únicamente para clientas activas
--      dentro del Salón Privado M09 (ocultas en la landing pública /journal).
--   3. Actualizar las políticas RLS de lectura separando:
--      - Público (anon): solo publicados con vip_portal_only = FALSE.
--      - Autenticado: publicados con vip_portal_only = FALSE, o VIP para roles
--        admin/designer o clientas con acceso vigente (status = 'active') en M09.
--
-- GARANTÍAS:
--   - 100% aditiva e idempotente dentro de BEGIN/COMMIT.
--   - CERO DROP TABLE / DROP VIEW / TRUNCATE / DELETE.
-- ==============================================================================

BEGIN;

-- 1. Columna vip_portal_only aditiva en eventos y publicaciones
ALTER TABLE public.editorial_events
    ADD COLUMN IF NOT EXISTS vip_portal_only BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.editorial_posts
    ADD COLUMN IF NOT EXISTS vip_portal_only BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Ampliar CHECK de categorías incluyendo 'vip_privileges'
ALTER TABLE public.editorial_events
    DROP CONSTRAINT IF EXISTS chk_editorial_events_category;

ALTER TABLE public.editorial_events
    ADD CONSTRAINT chk_editorial_events_category CHECK (
        category IN (
            'runway_events',
            'press_interviews',
            'collections_launches',
            'backstage_experiences',
            'awards_trajectory',
            'vip_privileges'
        )
    );

ALTER TABLE public.editorial_posts
    DROP CONSTRAINT IF EXISTS chk_editorial_posts_category;

ALTER TABLE public.editorial_posts
    ADD CONSTRAINT chk_editorial_posts_category CHECK (
        category IN (
            'runway_events',
            'press_interviews',
            'collections_launches',
            'backstage_experiences',
            'awards_trajectory',
            'vip_privileges'
        )
    );

-- 3. Índices de apoyo para lectura pública y VIP M09
CREATE INDEX IF NOT EXISTS idx_editorial_events_vip_visibility
    ON public.editorial_events (is_published, vip_portal_only, is_featured DESC, display_order ASC);

CREATE INDEX IF NOT EXISTS idx_editorial_posts_vip_visibility
    ON public.editorial_posts (publication_status, vip_portal_only, is_featured DESC, display_order ASC);

-- 4. Políticas RLS de lectura diferenciadas (Web Pública vs Salón Privado M09)
DROP POLICY IF EXISTS public_read_published_editorial_events ON public.editorial_events;
DROP POLICY IF EXISTS portal_read_vip_editorial_events ON public.editorial_events;

CREATE POLICY public_read_published_editorial_events
    ON public.editorial_events
    FOR SELECT
    TO anon
    USING (
        is_published = TRUE
        AND vip_portal_only = FALSE
    );

CREATE POLICY portal_read_vip_editorial_events
    ON public.editorial_events
    FOR SELECT
    TO authenticated
    USING (
        is_published = TRUE
        AND (
            vip_portal_only = FALSE
            OR public.is_admin_or_designer()
            OR EXISTS (
                SELECT 1
                FROM public.client_portal_access cpa
                WHERE cpa.auth_user_id = auth.uid()
                  AND cpa.status = 'active'
            )
        )
    );

DROP POLICY IF EXISTS public_read_published_editorial_posts ON public.editorial_posts;
DROP POLICY IF EXISTS portal_read_vip_editorial_posts ON public.editorial_posts;

CREATE POLICY public_read_published_editorial_posts
    ON public.editorial_posts
    FOR SELECT
    TO anon
    USING (
        publication_status = 'published'
        AND vip_portal_only = FALSE
    );

CREATE POLICY portal_read_vip_editorial_posts
    ON public.editorial_posts
    FOR SELECT
    TO authenticated
    USING (
        publication_status = 'published'
        AND (
            vip_portal_only = FALSE
            OR public.is_admin_or_designer()
            OR EXISTS (
                SELECT 1
                FROM public.client_portal_access cpa
                WHERE cpa.auth_user_id = auth.uid()
                  AND cpa.status = 'active'
            )
        )
    );

COMMIT;
