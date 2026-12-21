-- ==============================================================================
-- ATELIER DIGITAL — RPC PÚBLICA v2: ARCHIVO HISTÓRICO VALIDADO (PAGINADO + FACETAS)
-- Migración: supabase/migrations/20261219180000_public_brand_archive_rpc_v2.sql
-- ==============================================================================
-- Reemplaza la firma preliminar de 2 parámetros (20261219170000) por la firma
-- paginada con facetas y búsqueda usada por Landing Page y /legado.
--
-- MODOS:
--   · 'mode_a' (default estricto):
--       review_status = 'validated'
--       AND publication_status IN ('ready_for_portfolio', 'published_internal')
--   · 'mode_b':
--       review_status = 'validated'
-- ==============================================================================

BEGIN;

DROP FUNCTION IF EXISTS public.get_public_brand_archive(TEXT, INTEGER);

CREATE OR REPLACE FUNCTION public.get_public_brand_archive(
    p_mode TEXT DEFAULT 'mode_a',
    p_include_videos BOOLEAN DEFAULT TRUE,
    p_year INTEGER DEFAULT NULL,
    p_period_slug TEXT DEFAULT NULL,
    p_category TEXT DEFAULT NULL,
    p_collection TEXT DEFAULT NULL,
    p_search TEXT DEFAULT NULL,
    p_sort_dir TEXT DEFAULT 'desc',
    p_limit INTEGER DEFAULT 12,
    p_offset INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
    v_mode TEXT := CASE WHEN p_mode = 'mode_b' THEN 'mode_b' ELSE 'mode_a' END;
    v_sort_asc BOOLEAN := (lower(coalesce(p_sort_dir, 'desc')) = 'asc');
    v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 12), 100));
    v_offset INTEGER := GREATEST(0, COALESCE(p_offset, 0));
    v_search TEXT := NULLIF(btrim(coalesce(p_search, '')), '');
    v_period_slug TEXT := NULLIF(btrim(coalesce(p_period_slug, '')), '');
    v_category TEXT := NULLIF(btrim(coalesce(p_category, '')), '');
    v_collection TEXT := NULLIF(btrim(coalesce(p_collection, '')), '');
    v_total BIGINT := 0;
    v_items JSONB := '[]'::jsonb;
    v_periods JSONB := '[]'::jsonb;
    v_years JSONB := '[]'::jsonb;
    v_categories JSONB := '[]'::jsonb;
    v_collections JSONB := '[]'::jsonb;
BEGIN
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'slug', p.slug,
                'label', p.label,
                'start_year', p.start_year,
                'end_year', p.end_year,
                'description', p.description
            )
            ORDER BY p.display_order ASC, p.start_year ASC NULLS LAST
        ),
        '[]'::jsonb
    )
    INTO v_periods
    FROM public.brand_archive_periods p
    WHERE p.is_active = TRUE;

    WITH base_eligible AS (
        SELECT e.*
        FROM public.brand_archive_entries e
        WHERE e.review_status = 'validated'
          AND (
              v_mode = 'mode_b'
              OR e.publication_status IN ('ready_for_portfolio', 'published_internal')
          )
          AND (
              p_include_videos = TRUE
              OR EXISTS (
                  SELECT 1
                  FROM public.brand_archive_media m
                  WHERE m.entry_id = e.id
                    AND m.media_type = 'image'
                    AND COALESCE(m.public_url, m.source_media_url) IS NOT NULL
              )
          )
    )
    SELECT
        COALESCE(
            (SELECT jsonb_agg(yr ORDER BY yr DESC)
             FROM (SELECT DISTINCT archive_year AS yr FROM base_eligible WHERE archive_year IS NOT NULL) y),
            '[]'::jsonb
        ),
        COALESCE(
            (SELECT jsonb_agg(cat ORDER BY cat ASC)
             FROM (SELECT DISTINCT btrim(category) AS cat FROM base_eligible WHERE NULLIF(btrim(category), '') IS NOT NULL) c),
            '[]'::jsonb
        ),
        COALESCE(
            (SELECT jsonb_agg(col ORDER BY col ASC)
             FROM (SELECT DISTINCT btrim(collection_name) AS col FROM base_eligible WHERE NULLIF(btrim(collection_name), '') IS NOT NULL) cl),
            '[]'::jsonb
        )
    INTO v_years, v_categories, v_collections;

    WITH filtered AS (
        SELECT e.*
        FROM public.brand_archive_entries e
        WHERE e.review_status = 'validated'
          AND (
              v_mode = 'mode_b'
              OR e.publication_status IN ('ready_for_portfolio', 'published_internal')
          )
          AND (
              p_include_videos = TRUE
              OR EXISTS (
                  SELECT 1
                  FROM public.brand_archive_media m
                  WHERE m.entry_id = e.id
                    AND m.media_type = 'image'
                    AND COALESCE(m.public_url, m.source_media_url) IS NOT NULL
              )
          )
          AND (p_year IS NULL OR e.archive_year = p_year)
          AND (
              v_period_slug IS NULL
              OR e.period_slug = v_period_slug
              OR EXISTS (
                  SELECT 1
                  FROM public.brand_archive_periods pp
                  WHERE pp.slug = v_period_slug
                    AND pp.is_active = TRUE
                    AND e.archive_year IS NOT NULL
                    AND (pp.start_year IS NULL OR e.archive_year >= pp.start_year)
                    AND (pp.end_year IS NULL OR e.archive_year <= pp.end_year)
              )
          )
          AND (v_category IS NULL OR lower(btrim(coalesce(e.category, ''))) = lower(v_category))
          AND (v_collection IS NULL OR lower(btrim(coalesce(e.collection_name, ''))) = lower(v_collection))
          AND (
              v_search IS NULL
              OR concat_ws(
                  ' ',
                  e.title,
                  e.collection_name,
                  e.design_name,
                  e.category,
                  e.concept,
                  e.editorial_description,
                  e.original_caption,
                  array_to_string(e.tags, ' ')
              ) ILIKE '%' || v_search || '%'
          )
    ),
    counted AS (
        SELECT count(*)::bigint AS total FROM filtered
    ),
    paged AS (
        SELECT f.*
        FROM filtered f
        ORDER BY
            CASE WHEN v_sort_asc THEN f.archive_year END ASC NULLS LAST,
            CASE WHEN NOT v_sort_asc THEN f.archive_year END DESC NULLS LAST,
            CASE WHEN v_sort_asc THEN f.original_published_at END ASC NULLS LAST,
            CASE WHEN NOT v_sort_asc THEN f.original_published_at END DESC NULLS LAST,
            f.created_at DESC
        LIMIT v_limit
        OFFSET v_offset
    )
    SELECT
        (SELECT total FROM counted),
        COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'id', p.id,
                    'title', p.title,
                    'archive_year', p.archive_year,
                    'original_published_at', p.original_published_at,
                    'approximate_period_label', p.approximate_period_label,
                    'period_slug', p.period_slug,
                    'date_precision', p.date_precision,
                    'collection_name', p.collection_name,
                    'design_name', p.design_name,
                    'category', p.category,
                    'concept', p.concept,
                    'silhouette_notes', p.silhouette_notes,
                    'editorial_description', p.editorial_description,
                    'original_caption', p.original_caption,
                    'color_palette', COALESCE(p.color_palette, '{}'::text[]),
                    'tags', COALESCE(p.tags, '{}'::text[]),
                    'instagram_url', p.instagram_url,
                    'website_or_journal_url', p.website_or_journal_url,
                    'media', COALESCE(
                        (
                            SELECT jsonb_agg(
                                jsonb_build_object(
                                    'id', m.id,
                                    'media_type', m.media_type,
                                    'carousel_index', m.carousel_index,
                                    'public_url', COALESCE(m.public_url, m.source_media_url),
                                    'is_cover', m.is_cover
                                )
                                ORDER BY m.carousel_index ASC
                            )
                            FROM public.brand_archive_media m
                            WHERE m.entry_id = p.id
                              AND COALESCE(m.public_url, m.source_media_url) IS NOT NULL
                        ),
                        '[]'::jsonb
                    )
                )
            ),
            '[]'::jsonb
        )
    INTO v_total, v_items
    FROM paged p;

    RETURN jsonb_build_object(
        'mode', v_mode,
        'total_count', v_total,
        'items', v_items,
        'periods', v_periods,
        'facets', jsonb_build_object(
            'years', v_years,
            'categories', v_categories,
            'collections', v_collections
        )
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_brand_archive(
    TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_public_brand_archive(
    TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER
) TO anon, authenticated;

COMMIT;
