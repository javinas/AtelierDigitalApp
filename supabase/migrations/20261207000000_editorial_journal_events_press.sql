-- ==============================================================================
-- ATELIER DIGITAL — MIGRACIÓN: THE JOURNAL (EVENTOS, NOTICIAS Y PRENSA)
-- Archivo: supabase/migrations/20261207000000_editorial_journal_events_press.sql
-- ==============================================================================
-- PROPÓSITO:
--   1. Tablas normalizadas y livianas para el editorial público y administrable:
--      - public.editorial_events  (Eventos, pasarelas, línea de tiempo manual)
--      - public.editorial_posts   (Noticias, prensa, entrevistas, borradores)
--      - public.editorial_sources (Fuentes RSS / Atom / WP-JSON oficiales)
--   2. Bucket público dedicado 'editorial-media' (10 MB, JPG/PNG/WEBP, sin SVG)
--      separado de 'brand-assets' (2 MB exclusivo para logotipo institucional).
--   3. RLS estricto:
--      - Público (anon / authenticated) SOLO lee eventos publicados y artículos
--        en estado 'published' (jamás borradores ni fuentes internas).
--      - Administración (admin / designer vía public.is_admin_or_designer()) tiene
--        gestión completa de eventos, borradores, publicaciones, fuentes y media.
--   4. Semilla inicial idempotente: Runway 7 – New York (10 de febrero de 2027),
--      colección "Barranquilla: Alma del Caribe", usando los 5 activos originales.
--
-- GARANTÍAS DE NO DESTRUCTIVIDAD:
--   - 100% aditiva e idempotente dentro de BEGIN/COMMIT.
--   - CERO DROP TABLE / DROP VIEW / TRUNCATE / DELETE.
--   - NO modifica brand-assets, v_atelier_public_settings, M09 (v_portal_*),
--     creations (53 registros / C15), Auth, Vault ni políticas existentes.
-- ==============================================================================

BEGIN;

-- ==============================================================================
-- 1. FUNCIÓN INMUTABLE DE VALIDACIÓN DE GALERÍA EDITORIAL (JSONB)
-- ==============================================================================
-- Valida arreglo JSONB (0..24 imágenes) con comparación segura IS DISTINCT FROM
-- para evitar bypass por claves ausentes (lógica trivaluada NULL en PostgreSQL).
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.is_valid_editorial_gallery(p_gallery JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    v_len INTEGER;
    v_elem JSONB;
    v_id TEXT;
    v_path TEXT;
    v_order NUMERIC;
    v_seen_ids TEXT[] := ARRAY[]::TEXT[];
BEGIN
    IF p_gallery IS NULL OR pg_catalog.jsonb_typeof(p_gallery) IS DISTINCT FROM 'array' THEN
        RETURN FALSE;
    END IF;

    v_len := pg_catalog.jsonb_array_length(p_gallery);
    IF v_len > 24 THEN
        RETURN FALSE;
    END IF;

    FOR v_elem IN
        SELECT elem FROM pg_catalog.jsonb_array_elements(p_gallery) AS elem
    LOOP
        IF pg_catalog.jsonb_typeof(v_elem) IS DISTINCT FROM 'object' THEN
            RETURN FALSE;
        END IF;

        IF pg_catalog.jsonb_typeof(v_elem -> 'id') IS DISTINCT FROM 'string'
           OR pg_catalog.jsonb_typeof(v_elem -> 'image_path') IS DISTINCT FROM 'string'
           OR pg_catalog.jsonb_typeof(v_elem -> 'sort_order') IS DISTINCT FROM 'number'
        THEN
            RETURN FALSE;
        END IF;

        v_id := pg_catalog.btrim(v_elem ->> 'id');
        v_path := pg_catalog.btrim(v_elem ->> 'image_path');
        v_order := (v_elem ->> 'sort_order')::NUMERIC;

        IF pg_catalog.char_length(v_id) < 1 OR pg_catalog.char_length(v_id) > 80 THEN
            RETURN FALSE;
        END IF;

        IF v_id = ANY(v_seen_ids) THEN
            RETURN FALSE;
        END IF;
        v_seen_ids := pg_catalog.array_append(v_seen_ids, v_id);

        -- Bloqueo de traversal, SVG y esquemas inseguros en rutas de imagen
        IF pg_catalog.char_length(v_path) < 3
           OR pg_catalog.char_length(v_path) > 500
           OR v_path LIKE '%..%'
           OR pg_catalog.lower(v_path) LIKE '%.svg%'
           OR pg_catalog.lower(v_path) LIKE 'javascript:%'
           OR pg_catalog.lower(v_path) LIKE 'data:%'
        THEN
            RETURN FALSE;
        END IF;

        IF v_order < 0 OR v_order > 500 OR v_order <> pg_catalog.trunc(v_order) THEN
            RETURN FALSE;
        END IF;
    END LOOP;

    RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.is_valid_editorial_gallery(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_valid_editorial_gallery(JSONB) TO authenticated;

-- ==============================================================================
-- 2. TABLA: public.editorial_events (EVENTOS Y PASARELAS)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.editorial_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    title_es TEXT NOT NULL,
    title_en TEXT NOT NULL,
    subtitle_es TEXT NOT NULL DEFAULT '',
    subtitle_en TEXT NOT NULL DEFAULT '',
    summary_es TEXT NOT NULL DEFAULT '',
    summary_en TEXT NOT NULL DEFAULT '',
    content_es TEXT NOT NULL DEFAULT '',
    content_en TEXT NOT NULL DEFAULT '',
    cta_label_es TEXT NOT NULL DEFAULT 'CONOCE EL EVENTO',
    cta_label_en TEXT NOT NULL DEFAULT 'DISCOVER THE EVENT',
    collection_name TEXT NOT NULL DEFAULT '',
    organizer_name TEXT NOT NULL DEFAULT '',
    event_date DATE,
    event_time_label TEXT NOT NULL DEFAULT '',
    location_name TEXT NOT NULL DEFAULT '',
    location_address TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'runway_events',
    event_status TEXT NOT NULL DEFAULT 'upcoming',
    hero_image_path TEXT NOT NULL DEFAULT '',
    hero_image_alt_es TEXT NOT NULL DEFAULT '',
    hero_image_alt_en TEXT NOT NULL DEFAULT '',
    gallery JSONB NOT NULL DEFAULT '[]'::jsonb,
    external_url TEXT,
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    display_order INTEGER NOT NULL DEFAULT 0,
    seo_title_es TEXT NOT NULL DEFAULT '',
    seo_title_en TEXT NOT NULL DEFAULT '',
    seo_description_es TEXT NOT NULL DEFAULT '',
    seo_description_en TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    CONSTRAINT chk_editorial_events_slug CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND pg_catalog.char_length(slug) BETWEEN 3 AND 120),
    CONSTRAINT chk_editorial_events_titles CHECK (
        pg_catalog.char_length(pg_catalog.btrim(title_es)) BETWEEN 3 AND 220
        AND pg_catalog.char_length(pg_catalog.btrim(title_en)) BETWEEN 3 AND 220
    ),
    CONSTRAINT chk_editorial_events_category CHECK (
        category IN (
            'runway_events',
            'press_interviews',
            'collections_launches',
            'backstage_experiences',
            'awards_trajectory'
        )
    ),
    CONSTRAINT chk_editorial_events_status CHECK (
        event_status IN (
            'upcoming',
            'preparing',
            'live',
            'completed',
            'gallery_published',
            'press_coverage'
        )
    ),
    CONSTRAINT chk_editorial_events_external_url CHECK (
        external_url IS NULL
        OR (external_url ~ '^https://[^\s]+$' AND pg_catalog.char_length(external_url) BETWEEN 12 AND 1008)
    ),
    CONSTRAINT chk_editorial_events_gallery CHECK (
        public.is_valid_editorial_gallery(gallery)
    ),
    CONSTRAINT chk_editorial_events_hero_path CHECK (
        hero_image_path NOT LIKE '%..%'
        AND pg_catalog.lower(hero_image_path) NOT LIKE '%.svg%'
    )
);

CREATE INDEX IF NOT EXISTS idx_editorial_events_public_order
    ON public.editorial_events (is_published, is_featured DESC, display_order ASC, event_date DESC);

ALTER TABLE public.editorial_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.editorial_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.editorial_events TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.editorial_events TO authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'editorial_events'
          AND policyname = 'public_read_published_editorial_events'
    ) THEN
        CREATE POLICY public_read_published_editorial_events
            ON public.editorial_events
            FOR SELECT
            TO anon, authenticated
            USING (is_published = TRUE);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'editorial_events'
          AND policyname = 'admin_designer_manage_editorial_events'
    ) THEN
        CREATE POLICY admin_designer_manage_editorial_events
            ON public.editorial_events
            FOR ALL
            TO authenticated
            USING (public.is_admin_or_designer())
            WITH CHECK (public.is_admin_or_designer());
    END IF;
END;
$$;

-- ==============================================================================
-- 3. TABLA: public.editorial_posts (NOTICIAS, PRENSA Y ARTÍCULOS)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.editorial_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    title_es TEXT NOT NULL,
    title_en TEXT NOT NULL,
    summary_es TEXT NOT NULL DEFAULT '',
    summary_en TEXT NOT NULL DEFAULT '',
    content_es TEXT NOT NULL DEFAULT '',
    content_en TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'runway_events',
    primary_language TEXT NOT NULL DEFAULT 'both',
    published_date DATE NOT NULL DEFAULT (pg_catalog.now() AT TIME ZONE 'America/Bogota')::DATE,
    cover_image_path TEXT NOT NULL DEFAULT '',
    cover_image_alt_es TEXT NOT NULL DEFAULT '',
    cover_image_alt_en TEXT NOT NULL DEFAULT '',
    gallery JSONB NOT NULL DEFAULT '[]'::jsonb,
    external_source_url TEXT,
    external_source_name TEXT NOT NULL DEFAULT '',
    related_event_id UUID REFERENCES public.editorial_events(id) ON DELETE SET NULL,
    origin_type TEXT NOT NULL DEFAULT 'manual',
    publication_status TEXT NOT NULL DEFAULT 'draft',
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    display_order INTEGER NOT NULL DEFAULT 0,
    seo_title_es TEXT NOT NULL DEFAULT '',
    seo_title_en TEXT NOT NULL DEFAULT '',
    seo_description_es TEXT NOT NULL DEFAULT '',
    seo_description_en TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    CONSTRAINT chk_editorial_posts_slug CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND pg_catalog.char_length(slug) BETWEEN 3 AND 140),
    CONSTRAINT chk_editorial_posts_titles CHECK (
        pg_catalog.char_length(pg_catalog.btrim(title_es)) BETWEEN 3 AND 240
        AND pg_catalog.char_length(pg_catalog.btrim(title_en)) BETWEEN 3 AND 240
    ),
    CONSTRAINT chk_editorial_posts_category CHECK (
        category IN (
            'runway_events',
            'press_interviews',
            'collections_launches',
            'backstage_experiences',
            'awards_trajectory'
        )
    ),
    CONSTRAINT chk_editorial_posts_language CHECK (
        primary_language IN ('es', 'en', 'both')
    ),
    CONSTRAINT chk_editorial_posts_origin CHECK (
        origin_type IN ('manual', 'url_import', 'feed_import')
    ),
    CONSTRAINT chk_editorial_posts_status CHECK (
        publication_status IN ('draft', 'published', 'archived')
    ),
    CONSTRAINT chk_editorial_posts_source_url CHECK (
        external_source_url IS NULL
        OR (external_source_url ~ '^https://[^\s]+$' AND pg_catalog.char_length(external_source_url) BETWEEN 12 AND 1008)
    ),
    CONSTRAINT chk_editorial_posts_gallery CHECK (
        public.is_valid_editorial_gallery(gallery)
    ),
    CONSTRAINT chk_editorial_posts_cover_path CHECK (
        cover_image_path NOT LIKE '%..%'
        AND pg_catalog.lower(cover_image_path) NOT LIKE '%.svg%'
    )
);

CREATE INDEX IF NOT EXISTS idx_editorial_posts_public_order
    ON public.editorial_posts (publication_status, is_featured DESC, display_order ASC, published_date DESC);

ALTER TABLE public.editorial_posts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.editorial_posts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.editorial_posts TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.editorial_posts TO authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'editorial_posts'
          AND policyname = 'public_read_published_editorial_posts'
    ) THEN
        CREATE POLICY public_read_published_editorial_posts
            ON public.editorial_posts
            FOR SELECT
            TO anon, authenticated
            USING (publication_status = 'published');
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'editorial_posts'
          AND policyname = 'admin_designer_manage_editorial_posts'
    ) THEN
        CREATE POLICY admin_designer_manage_editorial_posts
            ON public.editorial_posts
            FOR ALL
            TO authenticated
            USING (public.is_admin_or_designer())
            WITH CHECK (public.is_admin_or_designer());
    END IF;
END;
$$;

-- ==============================================================================
-- 4. TABLA: public.editorial_sources (FUENTES RSS / ATOM / WP-JSON OFICIALES)
-- ==============================================================================
-- Estrictamente privada para admin y designer. Las novedades importadas jamás
-- se publican automáticamente: siempre ingresan como 'draft' en editorial_posts.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.editorial_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    source_url TEXT NOT NULL UNIQUE,
    source_type TEXT NOT NULL DEFAULT 'rss',
    keyword_filter TEXT NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_checked_at TIMESTAMPTZ,
    last_status TEXT NOT NULL DEFAULT 'idle',
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT chk_editorial_sources_name CHECK (pg_catalog.char_length(pg_catalog.btrim(name)) BETWEEN 2 AND 120),
    CONSTRAINT chk_editorial_sources_url CHECK (source_url ~ '^https://[^\s]+$' AND pg_catalog.char_length(source_url) BETWEEN 12 AND 1008),
    CONSTRAINT chk_editorial_sources_type CHECK (source_type IN ('rss', 'atom', 'wp_json'))
);

ALTER TABLE public.editorial_sources ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.editorial_sources FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.editorial_sources TO authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'editorial_sources'
          AND policyname = 'admin_designer_manage_editorial_sources'
    ) THEN
        CREATE POLICY admin_designer_manage_editorial_sources
            ON public.editorial_sources
            FOR ALL
            TO authenticated
            USING (public.is_admin_or_designer())
            WITH CHECK (public.is_admin_or_designer());
    END IF;
END;
$$;

-- ==============================================================================
-- 5. BUCKET PÚBLICO DEDICADO: 'editorial-media' (10 MB, JPG/PNG/WEBP, SIN SVG)
-- ==============================================================================
-- Se crea un bucket separado de 'brand-assets' (2 MB) para albergar fotografía
-- editorial, galerías de pasarela y prensa sin alterar políticas de otros buckets.
-- ==============================================================================

DO $$
DECLARE
    v_bucket RECORD;
BEGIN
    SELECT id, name, public, file_size_limit, allowed_mime_types
    INTO v_bucket
    FROM storage.buckets
    WHERE id = 'editorial-media';

    IF NOT FOUND THEN
        INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
        VALUES (
            'editorial-media',
            'editorial-media',
            TRUE,
            10485760,
            ARRAY['image/jpeg', 'image/png', 'image/webp']
        );
    ELSE
        IF v_bucket.name IS DISTINCT FROM 'editorial-media'
           OR v_bucket.public IS DISTINCT FROM TRUE
           OR v_bucket.file_size_limit IS DISTINCT FROM 10485760
        THEN
            RAISE EXCEPTION
                'Preflight editorial-media fallido: configuración incompatible (public=%, limit=%).',
                v_bucket.public, v_bucket.file_size_limit;
        END IF;
    END IF;
END;
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'storage' AND tablename = 'objects'
          AND policyname = 'editorial_media_public_select'
    ) THEN
        CREATE POLICY editorial_media_public_select
            ON storage.objects
            FOR SELECT
            TO anon, authenticated
            USING (bucket_id = 'editorial-media');
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'storage' AND tablename = 'objects'
          AND policyname = 'editorial_media_admin_designer_insert'
    ) THEN
        CREATE POLICY editorial_media_admin_designer_insert
            ON storage.objects
            FOR INSERT
            TO authenticated
            WITH CHECK (
                bucket_id = 'editorial-media'
                AND public.is_admin_or_designer()
                AND name NOT LIKE '%..%'
                AND pg_catalog.lower(name) ~ '\.(jpg|jpeg|png|webp)$'
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'storage' AND tablename = 'objects'
          AND policyname = 'editorial_media_admin_designer_update'
    ) THEN
        CREATE POLICY editorial_media_admin_designer_update
            ON storage.objects
            FOR UPDATE
            TO authenticated
            USING (
                bucket_id = 'editorial-media'
                AND public.is_admin_or_designer()
            )
            WITH CHECK (
                bucket_id = 'editorial-media'
                AND public.is_admin_or_designer()
                AND name NOT LIKE '%..%'
                AND pg_catalog.lower(name) ~ '\.(jpg|jpeg|png|webp)$'
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'storage' AND tablename = 'objects'
          AND policyname = 'editorial_media_admin_designer_delete'
    ) THEN
        CREATE POLICY editorial_media_admin_designer_delete
            ON storage.objects
            FOR DELETE
            TO authenticated
            USING (
                bucket_id = 'editorial-media'
                AND public.is_admin_or_designer()
            );
    END IF;
END;
$$;

-- ==============================================================================
-- 6. SEMILLA INICIAL IDEMPOTENTE: RUNWAY 7 – NEW YORK (FEBRERO 2027)
-- ==============================================================================

INSERT INTO public.editorial_events (
    slug,
    title_es,
    title_en,
    subtitle_es,
    subtitle_en,
    summary_es,
    summary_en,
    content_es,
    content_en,
    cta_label_es,
    cta_label_en,
    collection_name,
    organizer_name,
    event_date,
    event_time_label,
    location_name,
    location_address,
    category,
    event_status,
    hero_image_path,
    hero_image_alt_es,
    hero_image_alt_en,
    gallery,
    external_url,
    is_published,
    is_featured,
    display_order,
    seo_title_es,
    seo_title_en,
    seo_description_es,
    seo_description_en
)
VALUES (
    'runway-7-nyfw-febrero-2027',
    'BARRANQUILLA LLEGA A NUEVA YORK',
    'BARRANQUILLA ARRIVES IN NEW YORK',
    'Barranquilla: Alma del Caribe',
    'Barranquilla: Soul of the Caribbean',
    'By Katherine Carroll presenta su colección "Barranquilla: Alma del Caribe" dentro de la programación de Runway 7 durante la temporada de New York Fashion Week.',
    'By Katherine Carroll presents her collection "Barranquilla: Alma del Caribe" as part of Runway 7 programming during the New York Fashion Week season.',
    E'El 10 de febrero de 2027 a las 7:00 PM (hora de Nueva York), la diseñadora colombiana Katherine Carroll llevará la luz, el oficio artesanal y la elegancia contemporánea del Caribe colombiano a la programación de Runway 7 durante la temporada de New York Fashion Week, en 235 W 46th St, Nueva York.\n\nConcebida bajo la filosofía Made in Colombia, la colección "Barranquilla: Alma del Caribe" dialoga entre siluetas fluidas de resort couture, bordados florales de inspiración artesanal y vestidos de noche estructurados que honran la identidad cultural barranquillera con una mirada internacional.\n\nEsta participación consolida el posicionamiento de By Katherine Carroll como casa de moda de autor con proyección global, manteniendo intacto el trabajo a medida desde su atelier en Barranquilla.',
    E'On February 10, 2027 at 7:00 PM (New York time), Colombian designer Katherine Carroll brings the light, artisanal craftsmanship, and contemporary elegance of the Colombian Caribbean to Runway 7 programming during the New York Fashion Week season at 235 W 46th St, New York.\n\nConceived under a Made in Colombia ethos, "Barranquilla: Alma del Caribe" bridges fluid resort couture silhouettes, intricate artisanal floral embroidery, and structured eveningwear honoring Barranquilla cultural heritage with an international sensibility.\n\nThis milestone strengthens By Katherine Carroll''s international presence as an independent luxury couture house rooted in bespoke tailoring from Barranquilla.',
    'CONOCE EL EVENTO',
    'DISCOVER THE EVENT',
    'Barranquilla: Alma del Caribe',
    'Runway 7',
    DATE '2027-02-10',
    '7:00 PM · Hora de Nueva York (EST)',
    'Runway 7 · Midtown Manhattan',
    '235 W 46th St, New York, NY 10036, USA',
    'runway_events',
    'upcoming',
    'local:runway7/save-the-date-courtyard',
    'Save the Date — By Katherine Carroll en Runway 7, 10 de febrero de 2027 a las 7:00 PM en Nueva York',
    'Save the Date — By Katherine Carroll at Runway 7, February 10, 2027 at 7:00 PM in New York',
    '[
        {
            "id": "r7-sunset-sand",
            "image_path": "local:runway7/buy-tickets-sunset-sand",
            "alt_es": "Pieza promocional Buy Your NYFW Tickets — Vestido resort color arena con lazo bordado By Katherine Carroll",
            "alt_en": "Buy Your NYFW Tickets promotional piece — Sand resort gown with embroidered sash by Katherine Carroll",
            "caption_es": "Silueta resort en tono arena cálida · Colección Barranquilla: Alma del Caribe",
            "caption_en": "Warm sand resort silhouette · Barranquilla: Alma del Caribe Collection",
            "aspect_ratio": 0.75,
            "sort_order": 1
        },
        {
            "id": "r7-atelier-lace",
            "image_path": "local:runway7/save-the-date-atelier-lace",
            "alt_es": "Save the Date — Vestido halter blanco con paneles de encaje floral negro By Katherine Carroll",
            "alt_en": "Save the Date — White halter gown with black floral lace panels by Katherine Carroll",
            "caption_es": "Contraste gráfico en marfil y encaje negro artesanal · 10 de febrero de 2027",
            "caption_en": "Graphic contrast in ivory and artisanal black lace · February 10, 2027",
            "aspect_ratio": 0.5625,
            "sort_order": 2
        },
        {
            "id": "r7-watch-live-tropical",
            "image_path": "local:runway7/watch-nyfw-live-tropical",
            "alt_es": "Watch NYFW Live — Vestido floral caribeño con pedrería en escote By Katherine Carroll en Runway 7",
            "alt_en": "Watch NYFW Live — Vibrant Caribbean floral gown with beaded bodice by Katherine Carroll at Runway 7",
            "caption_es": "Energía cromática del Caribe colombiano · Runway 7 New York",
            "caption_en": "Chromatic energy of the Colombian Caribbean · Runway 7 New York",
            "aspect_ratio": 0.75,
            "sort_order": 3
        },
        {
            "id": "r7-silver-gala",
            "image_path": "local:runway7/buy-tickets-silver-gala",
            "alt_es": "Buy Your NYFW Tickets — Vestido de gala en pedrería plata By Katherine Carroll",
            "alt_en": "Buy Your NYFW Tickets — Silver beaded evening gown by Katherine Carroll",
            "caption_es": "Alta costura de noche con destellos en pedrería · 235 W 46th St, New York",
            "caption_en": "Evening couture with shimmering beadwork · 235 W 46th St, New York",
            "aspect_ratio": 0.75,
            "sort_order": 4
        }
    ]'::jsonb,
    'https://runway7fashion.com/katherine-carroll/',
    TRUE,
    TRUE,
    1,
    'Barranquilla llega a Nueva York · By Katherine Carroll en Runway 7',
    'Barranquilla Arrives in New York · By Katherine Carroll at Runway 7',
    'Participación de By Katherine Carroll con la colección Barranquilla: Alma del Caribe en Runway 7 durante la temporada de New York Fashion Week, 10 de febrero de 2027.',
    'By Katherine Carroll presents Barranquilla: Alma del Caribe at Runway 7 during New York Fashion Week season, February 10, 2027.'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.editorial_posts (
    slug,
    title_es,
    title_en,
    summary_es,
    summary_en,
    content_es,
    content_en,
    category,
    primary_language,
    published_date,
    cover_image_path,
    cover_image_alt_es,
    cover_image_alt_en,
    gallery,
    external_source_url,
    external_source_name,
    related_event_id,
    origin_type,
    publication_status,
    is_featured,
    display_order,
    seo_title_es,
    seo_title_en,
    seo_description_es,
    seo_description_en
)
VALUES
(
    'by-katherine-carroll-en-runway-7-nueva-york-2027',
    'By Katherine Carroll confirma su pasarela en Runway 7 durante la temporada de New York Fashion Week',
    'By Katherine Carroll Confirms Runway 7 Showcase During New York Fashion Week Season',
    'La casa barranquillera presentará "Barranquilla: Alma del Caribe" el 10 de febrero de 2027 a las 7:00 PM en Midtown Manhattan.',
    'The Barranquilla fashion house will unveil "Barranquilla: Alma del Caribe" on February 10, 2027 at 7:00 PM in Midtown Manhattan.',
    E'La moda de autor hecha en Colombia vuelve a proyectarse en el escenario internacional. By Katherine Carroll participará dentro de la programación de Runway 7 durante la temporada de New York Fashion Week el miércoles 10 de febrero de 2027 a las 7:00 PM (hora de Nueva York), en 235 W 46th St, New York, NY 10036.\n\nBajo el título "Barranquilla: Alma del Caribe", Katherine Carroll presenta una propuesta que celebra el orgullo caribeño, la feminidad atemporal y la confección artesanal de su atelier en Barranquilla.\n\nLos detalles oficiales de la programación y la ficha de la diseñadora pueden consultarse directamente en el portal de Runway 7.',
    E'Independent Colombian couture takes the international stage once again. By Katherine Carroll will participate in Runway 7 programming during the New York Fashion Week season on Wednesday, February 10, 2027 at 7:00 PM (New York time), at 235 W 46th St, New York, NY 10036.\n\nTitled "Barranquilla: Alma del Caribe", Katherine Carroll''s collection celebrates Caribbean heritage, timeless femininity, and artisanal tailoring crafted in her Barranquilla atelier.\n\nOfficial designer profile details are available directly on Runway 7''s website.',
    'runway_events',
    'both',
    DATE '2026-12-05',
    'local:runway7/buy-tickets-sunset-sand',
    'By Katherine Carroll — Participación en Runway 7 Nueva York',
    'By Katherine Carroll — Runway 7 New York Showcase',
    '[]'::jsonb,
    'https://runway7fashion.com/katherine-carroll/',
    'Runway 7 Fashion',
    (SELECT id FROM public.editorial_events WHERE slug = 'runway-7-nyfw-febrero-2027' LIMIT 1),
    'manual',
    'published',
    TRUE,
    1,
    'By Katherine Carroll en Runway 7 Nueva York · Febrero 2027',
    'By Katherine Carroll at Runway 7 New York · February 2027',
    'Conoce los detalles de la participación de By Katherine Carroll en Runway 7 durante la temporada de New York Fashion Week el 10 de febrero de 2027.',
    'Discover details about By Katherine Carroll''s Runway 7 showcase during New York Fashion Week season on February 10, 2027.'
),
(
    'barranquilla-alma-del-caribe-coleccion-made-in-colombia',
    'Barranquilla: Alma del Caribe — La narrativa textil detrás de la colección',
    'Barranquilla: Alma del Caribe — The Textile Narrative Behind the Collection',
    'Linos luminosos, calados artesanales, encajes en contraste y fuerza cromática tropical definen la identidad Made in Colombia de esta entrega.',
    'Luminous linens, artisanal eyelet embroidery, graphic lace contrast, and tropical vibrancy define the Made in Colombia identity of this collection.',
    E'Cada pieza de "Barranquilla: Alma del Caribe" nace de una conversación íntima entre el trópico y la sastrería de autor. Desde conjuntos de líneas limpias en marfil con bordado botánico negro hasta vestidos de noche con trabajo minucioso de pedrería y estampados vibrantes, la colección traduce el carácter alegre y sofisticado de Barranquilla a un lenguaje global.\n\nFiel a su esencia de atelier, Katherine Carroll combina patronaje de precisión, selección textil cuidada y terminaciones a mano para ofrecer piezas que trascienden tendencias pasajeras.',
    E'Every piece in "Barranquilla: Alma del Caribe" emerges from an intimate dialogue between the tropics and bespoke couture tailoring. From crisp ivory ensembles accented with black botanical embroidery to shimmering beaded evening gowns and vibrant prints, the collection translates Barranquilla''s spirited sophistication into a global fashion language.\n\nTrue to her atelier heritage, Katherine Carroll pairs precision patternmaking, curated textiles, and hand-finished craftsmanship to create garments that transcend fleeting trends.',
    'collections_launches',
    'both',
    DATE '2026-12-04',
    'local:runway7/save-the-date-atelier-lace',
    'Colección Barranquilla: Alma del Caribe por Katherine Carroll',
    'Barranquilla: Alma del Caribe Collection by Katherine Carroll',
    '[]'::jsonb,
    NULL,
    '',
    (SELECT id FROM public.editorial_events WHERE slug = 'runway-7-nyfw-febrero-2027' LIMIT 1),
    'manual',
    'published',
    FALSE,
    2,
    'Barranquilla: Alma del Caribe · Colección By Katherine Carroll',
    'Barranquilla: Alma del Caribe · By Katherine Carroll Collection',
    'Explora el concepto Made in Colombia y la inspiración caribeña de la colección Barranquilla: Alma del Caribe.',
    'Explore the Made in Colombia vision and Caribbean inspiration behind Barranquilla: Alma del Caribe.'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.editorial_sources (
    name,
    source_url,
    source_type,
    keyword_filter,
    is_active
)
VALUES (
    'Runway 7 Fashion — Noticias Oficiales (RSS)',
    'https://runway7fashion.com/feed/',
    'rss',
    'Katherine Carroll',
    TRUE
)
ON CONFLICT (source_url) DO NOTHING;

COMMIT;
