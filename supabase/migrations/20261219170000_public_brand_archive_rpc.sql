-- ==============================================================================
-- ATELIER DIGITAL — RPC PÚBLICA SEGURA PARA ARCHIVO HISTÓRICO EN LANDING / /legado
-- Migración: supabase/migrations/20261219170000_public_brand_archive_rpc.sql
-- ==============================================================================
-- Expone exclusivamente lectura pública controlada (anon / authenticated) de
-- piezas del Archivo Histórico en estado 'validated' (Modo A: + 'ready_for_portfolio'
-- / 'published_internal'; Modo B: todas las 'validated'), sin exponer borradores,
-- sugerencias IA ni metadatos internos.
-- ==============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_brand_archive(
    p_filter_mode TEXT DEFAULT 'validated_portfolio',
    p_limit INTEGER DEFAULT 120
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
    v_mode TEXT := CASE WHEN p_filter_mode = 'validated_all' THEN 'validated_all' ELSE 'validated_portfolio' END;
    v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 120), 1), 300);
    v_periods JSONB;
    v_entries JSONB;
BEGIN
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', p.id,
                'slug', p.slug,
                'label', p.label,
                'start_year', p.start_year,
                'end_year', p.end_year,
                'description', p.description,
                'display_order', p.display_order
            )
            ORDER BY p.display_order ASC
        ),
        '[]'::jsonb
    )
    INTO v_periods
    FROM public.brand_archive_periods p
    WHERE p.is_active = TRUE;

    SELECT COALESCE(
        jsonb_agg(row_obj),
        '[]'::jsonb
    )
    INTO v_entries
    FROM (
        SELECT jsonb_build_object(
            'id', e.id,
            'original_published_at', e.original_published_at,
            'approximate_period_label', e.approximate_period_label,
            'archive_year', e.archive_year,
            'period_slug', e.period_slug,
            'date_precision', e.date_precision,
            'title', e.title,
            'collection_name', e.collection_name,
            'design_name', e.design_name,
            'concept', e.concept,
            'category', e.category,
            'tags', e.tags,
            'color_palette', e.color_palette,
            'silhouette_notes', e.silhouette_notes,
            'editorial_description', COALESCE(NULLIF(TRIM(e.editorial_description), ''), NULLIF(TRIM(e.original_caption), '')),
            'instagram_url', e.instagram_url,
            'website_or_journal_url', e.website_or_journal_url,
            'publication_status', e.publication_status,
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
                    WHERE m.entry_id = e.id
                      AND COALESCE(m.public_url, m.source_media_url) IS NOT NULL
                ),
                '[]'::jsonb
            )
        ) AS row_obj
        FROM public.brand_archive_entries e
        WHERE e.review_status = 'validated'
          AND (
              v_mode = 'validated_all'
              OR e.publication_status IN ('ready_for_portfolio', 'published_internal')
          )
        ORDER BY
            e.archive_year DESC NULLS LAST,
            e.original_published_at DESC NULLS LAST,
            e.created_at DESC
        LIMIT v_limit
    ) sub;

    RETURN jsonb_build_object(
        'periods', v_periods,
        'entries', v_entries
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_brand_archive(TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_brand_archive(TEXT, INTEGER) TO anon, authenticated;

COMMIT;
