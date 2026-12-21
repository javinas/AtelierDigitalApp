-- ==============================================================================
-- ATELIER DIGITAL — ARCHIVO HISTÓRICO BY KATHERINE CARROLL
-- Migración local: supabase/migrations/20261218150000_brand_historical_archive.sql
-- ==============================================================================
-- PROPÓSITO:
--   Crear el esquema aislado y seguro para recuperar, importar, organizar y
--   curar cronológicamente el Archivo Histórico de la marca By Katherine Carroll
--   mediante los 3 métodos:
--     1. Exportación oficial de Instagram (Meta ZIP)
--     2. Instagram Graph API (sincronización autorizada en servidor)
--     3. Recuperación complementaria (publicaciones antiguas, website oficial,
--        The Journal, archivos personales de Katherine y registro manual).
--
-- GARANTÍAS:
--   - 100% aditiva e idempotente dentro de BEGIN/COMMIT.
--   - Cero datos personales de clientes; aislamiento estricto admin/designer.
--   - Nunca modifica tablas comerciales existentes, M11, M13 ni auth general.
--   - No se ejecuta automáticamente en Production (solo migración local lista).
-- ==============================================================================

BEGIN;

-- 1. PERÍODOS Y ETAPAS CONFIGURABLES DEL ARCHIVO HISTÓRICO
CREATE TABLE IF NOT EXISTS public.brand_archive_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    start_year INTEGER NULL,
    end_year INTEGER NULL,
    description TEXT NULL,
    display_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT chk_brand_archive_periods_years CHECK (
        start_year IS NULL OR end_year IS NULL OR start_year <= end_year
    )
);

-- 2. BITÁCORA INMUTABLE DE LOTES DE IMPORTACIÓN / SINCRONIZACIÓN
CREATE TABLE IF NOT EXISTS public.brand_archive_import_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_method TEXT NOT NULL,
    source_label TEXT NOT NULL,
    file_name TEXT NULL,
    total_detected INTEGER NOT NULL DEFAULT 0,
    imported_count INTEGER NOT NULL DEFAULT 0,
    duplicates_skipped INTEGER NOT NULL DEFAULT 0,
    incomplete_count INTEGER NOT NULL DEFAULT 0,
    manifest_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    notes TEXT NULL,
    created_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT chk_brand_archive_batch_method CHECK (
        source_method IN (
            'instagram_export_zip',
            'instagram_graph_api',
            'manual_legacy_instagram',
            'official_website',
            'atelier_journal',
            'personal_files',
            'manual_assisted'
        )
    )
);

-- 3. REGISTROS HISTÓRICOS DE LA MARCA BY KATHERINE CARROLL
CREATE TABLE IF NOT EXISTS public.brand_archive_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    import_batch_id UUID NULL REFERENCES public.brand_archive_import_batches(id) ON DELETE SET NULL,

    -- Cronología honesta (sin fechas inventadas)
    original_published_at TIMESTAMPTZ NULL,
    approximate_period_label TEXT NULL,
    archive_year INTEGER NULL,
    period_slug TEXT NULL,
    date_precision TEXT NOT NULL DEFAULT 'unknown',

    -- Identidad creativa y clasificación
    title TEXT NOT NULL,
    collection_name TEXT NULL,
    design_name TEXT NULL,
    concept TEXT NULL,
    creation_type TEXT NULL,
    category TEXT NULL,
    tags TEXT[] NOT NULL DEFAULT '{}'::text[],
    color_palette TEXT[] NOT NULL DEFAULT '{}'::text[],
    silhouette_notes TEXT NULL,

    -- Separación estricta entre texto original y curaduría/IA
    original_caption TEXT NULL,
    editorial_description TEXT NULL,
    ai_suggestions JSONB NULL,

    -- Trazabilidad de fuentes y enlaces
    source_method TEXT NOT NULL,
    source_label TEXT NULL,
    source_external_id TEXT NULL,
    instagram_url TEXT NULL,
    website_or_journal_url TEXT NULL,
    linked_journal_post_id UUID NULL REFERENCES public.editorial_posts(id) ON DELETE SET NULL,
    linked_journal_event_id UUID NULL REFERENCES public.editorial_events(id) ON DELETE SET NULL,
    linked_archive_entry_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
    content_fingerprint TEXT NULL,

    -- Estados de recuperación, revisión y publicación (nunca autopublica)
    recovery_status TEXT NOT NULL DEFAULT 'partial_missing_date',
    review_status TEXT NOT NULL DEFAULT 'pending_review',
    publication_status TEXT NOT NULL DEFAULT 'draft',
    pending_fields TEXT[] NOT NULL DEFAULT '{}'::text[],
    raw_source_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),

    CONSTRAINT chk_brand_archive_date_precision CHECK (
        date_precision IN ('exact', 'month', 'year', 'era_approximate', 'unknown')
    ),
    CONSTRAINT chk_brand_archive_source_method CHECK (
        source_method IN (
            'instagram_export_zip',
            'instagram_graph_api',
            'manual_legacy_instagram',
            'official_website',
            'atelier_journal',
            'personal_files',
            'manual_assisted'
        )
    ),
    CONSTRAINT chk_brand_archive_recovery_status CHECK (
        recovery_status IN (
            'complete',
            'partial_missing_media',
            'partial_missing_date',
            'pending_enrichment'
        )
    ),
    CONSTRAINT chk_brand_archive_review_status CHECK (
        review_status IN ('pending_review', 'in_review', 'validated', 'needs_correction')
    ),
    CONSTRAINT chk_brand_archive_publication_status CHECK (
        publication_status IN ('draft', 'ready_for_portfolio', 'published_internal', 'archived')
    )
);

-- 4. MULTIMEDIA Y CARRUSELES DEL ARCHIVO HISTÓRICO (CON HASH ANTI-DUPLICADOS)
CREATE TABLE IF NOT EXISTS public.brand_archive_media (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_id UUID NOT NULL REFERENCES public.brand_archive_entries(id) ON DELETE CASCADE,
    import_batch_id UUID NULL REFERENCES public.brand_archive_import_batches(id) ON DELETE SET NULL,
    media_type TEXT NOT NULL DEFAULT 'image',
    carousel_index INTEGER NOT NULL DEFAULT 0,
    storage_bucket TEXT NULL,
    storage_path TEXT NULL,
    public_url TEXT NULL,
    source_media_url TEXT NULL,
    original_filename TEXT NULL,
    mime_type TEXT NULL,
    file_size_bytes BIGINT NULL,
    sha256_hash TEXT NULL,
    captured_at TIMESTAMPTZ NULL,
    is_cover BOOLEAN NOT NULL DEFAULT FALSE,
    preserved_original_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT chk_brand_archive_media_type CHECK (media_type IN ('image', 'video'))
);

-- 5. ÍNDICES DE CONSULTA CRONOLÓGICA Y DETECCIÓN DE DUPLICADOS
CREATE INDEX IF NOT EXISTS idx_brand_archive_entries_chronology
    ON public.brand_archive_entries (archive_year DESC NULLS LAST, original_published_at DESC NULLS LAST, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_brand_archive_entries_source_external
    ON public.brand_archive_entries (source_method, source_external_id)
    WHERE source_external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_brand_archive_entries_fingerprint
    ON public.brand_archive_entries (content_fingerprint)
    WHERE content_fingerprint IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_brand_archive_entries_collection
    ON public.brand_archive_entries (collection_name, category, publication_status);

CREATE INDEX IF NOT EXISTS idx_brand_archive_media_entry
    ON public.brand_archive_media (entry_id, carousel_index ASC);

CREATE INDEX IF NOT EXISTS idx_brand_archive_media_hash
    ON public.brand_archive_media (sha256_hash)
    WHERE sha256_hash IS NOT NULL;

-- 6. RLS ESTRICTO (EXCLUSIVO DISEÑADORA / ADMINISTRADOR — CERO EXPOSICIÓN PÚBLICA AUTOMÁTICA)
ALTER TABLE public.brand_archive_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_archive_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_archive_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_archive_media ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.brand_archive_periods FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.brand_archive_import_batches FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.brand_archive_entries FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.brand_archive_media FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.brand_archive_periods TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.brand_archive_import_batches TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.brand_archive_entries TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.brand_archive_media TO authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'brand_archive_periods'
          AND policyname = 'admin_designer_manage_brand_archive_periods'
    ) THEN
        CREATE POLICY admin_designer_manage_brand_archive_periods
            ON public.brand_archive_periods
            FOR ALL
            TO authenticated
            USING (public.is_admin_or_designer())
            WITH CHECK (public.is_admin_or_designer());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'brand_archive_import_batches'
          AND policyname = 'admin_designer_manage_brand_archive_batches'
    ) THEN
        CREATE POLICY admin_designer_manage_brand_archive_batches
            ON public.brand_archive_import_batches
            FOR ALL
            TO authenticated
            USING (public.is_admin_or_designer())
            WITH CHECK (public.is_admin_or_designer());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'brand_archive_entries'
          AND policyname = 'admin_designer_manage_brand_archive_entries'
    ) THEN
        CREATE POLICY admin_designer_manage_brand_archive_entries
            ON public.brand_archive_entries
            FOR ALL
            TO authenticated
            USING (public.is_admin_or_designer())
            WITH CHECK (public.is_admin_or_designer());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'brand_archive_media'
          AND policyname = 'admin_designer_manage_brand_archive_media'
    ) THEN
        CREATE POLICY admin_designer_manage_brand_archive_media
            ON public.brand_archive_media
            FOR ALL
            TO authenticated
            USING (public.is_admin_or_designer())
            WITH CHECK (public.is_admin_or_designer());
    END IF;
END;
$$;

-- 7. BUCKET DEDICADO: 'brand-historical-archive' (25 MB, JPG/PNG/WEBP/MP4/MOV)
DO $$
BEGIN
    IF pg_catalog.to_regclass('storage.buckets') IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM storage.buckets WHERE id = 'brand-historical-archive'
        ) THEN
            INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
            VALUES (
                'brand-historical-archive',
                'brand-historical-archive',
                TRUE,
                26214400,
                ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']
            );
        END IF;
    END IF;
END;
$$;

DO $$
BEGIN
    IF pg_catalog.to_regclass('storage.objects') IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_catalog.pg_policies
            WHERE schemaname = 'storage' AND tablename = 'objects'
              AND policyname = 'brand_archive_admin_designer_insert'
        ) THEN
            CREATE POLICY brand_archive_admin_designer_insert
                ON storage.objects
                FOR INSERT
                TO authenticated
                WITH CHECK (
                    bucket_id = 'brand-historical-archive'
                    AND public.is_admin_or_designer()
                );
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM pg_catalog.pg_policies
            WHERE schemaname = 'storage' AND tablename = 'objects'
              AND policyname = 'brand_archive_admin_designer_select'
        ) THEN
            CREATE POLICY brand_archive_admin_designer_select
                ON storage.objects
                FOR SELECT
                TO authenticated
                USING (
                    bucket_id = 'brand-historical-archive'
                    AND public.is_admin_or_designer()
                );
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM pg_catalog.pg_policies
            WHERE schemaname = 'storage' AND tablename = 'objects'
              AND policyname = 'brand_archive_admin_designer_delete'
        ) THEN
            CREATE POLICY brand_archive_admin_designer_delete
                ON storage.objects
                FOR DELETE
                TO authenticated
                USING (
                    bucket_id = 'brand-historical-archive'
                    AND public.is_admin_or_designer()
                );
        END IF;
    END IF;
END;
$$;

COMMIT;
