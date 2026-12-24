-- ==============================================================================
-- ATELIER DIGITAL — PUBLICACIÓN EDITORIAL: FELIZ NAVIDAD BY KATHERINE CARROLL
-- Archivo: supabase/migrations/20261224150000_publish_christmas_greeting_journal.sql
-- ==============================================================================
-- Inserta (de forma idempotente) la postal oficial de Navidad 2026 en
-- public.editorial_posts (The Journal), visible en Landing Page, /journal y
-- Portal de Clientas VIP. 100% administrable/archivable desde The Journal Studio.
-- ==============================================================================

BEGIN;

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
VALUES (
    'feliz-navidad-by-katherine-carroll-2026',
    'Feliz Navidad desde el Caribe · Carta de Katherine Carroll',
    'Merry Christmas from the Caribbean · A Holiday Note from Katherine Carroll',
    'Gracias por ser parte de la familia By Katherine Carroll, por acompañar, inspirar y creer en el diseño hecho con el alma desde el Caribe.',
    'Thank you for being part of the By Katherine Carroll family — for accompanying, inspiring, and believing in couture crafted with soul from the Caribbean.',
    E'Gracias por ser parte de la familia By Katherine Carroll, por acompañar, inspirar y creer en el diseño hecho con el alma desde el Caribe.\n\nCada prenda que nace en nuestro atelier lleva consigo el tiempo, la dedicación artesanal y el privilegio de vestir momentos inolvidables. Cerramos este año con profunda gratitud hacia cada clienta, aliada y amiga de la casa que confía en nuestra visión Made in Colombia.\n\nQue esta Navidad esté llena de amor, salud, unión y nuevos sueños por cumplir.\n\nCon todo mi cariño,\nKatherine Carroll',
    E'Thank you for being part of the By Katherine Carroll family — for accompanying, inspiring, and believing in design crafted with soul from the Caribbean.\n\nEvery garment created in our atelier carries artisanal devotion, timeless tailoring, and the privilege of dressing unforgettable moments. We close this year with deep gratitude for every client, partner, and friend of the Maison who believes in our Made in Colombia vision.\n\nMay this Christmas be filled with love, health, togetherness, and inspiring new dreams.\n\nWith all my love,\nKatherine Carroll',
    'backstage_experiences',
    'both',
    DATE '2026-12-24',
    'local:journal/navidad-2026',
    'Postal oficial de Feliz Navidad By Katherine Carroll con cayenas caribeñas sobre lino natural y firma de Katherine Carroll',
    'Official Merry Christmas greeting card by Katherine Carroll featuring Caribbean hibiscus on natural linen and designer signature',
    '[]'::jsonb,
    NULL,
    'Atelier By Katherine Carroll',
    NULL,
    'manual',
    'published',
    TRUE,
    0,
    'Feliz Navidad · Carta de Katherine Carroll | The Journal',
    'Merry Christmas · A Note from Katherine Carroll | The Journal',
    'Mensaje oficial de Navidad de Katherine Carroll para toda la familia y clientas del Atelier desde el Caribe colombiano.',
    'Official Christmas greeting from Katherine Carroll to the Maison family and bespoke couture clients from the Colombian Caribbean.'
)
ON CONFLICT (slug) DO UPDATE SET
    title_es = EXCLUDED.title_es,
    title_en = EXCLUDED.title_en,
    summary_es = EXCLUDED.summary_es,
    summary_en = EXCLUDED.summary_en,
    content_es = EXCLUDED.content_es,
    content_en = EXCLUDED.content_en,
    category = EXCLUDED.category,
    published_date = EXCLUDED.published_date,
    cover_image_path = EXCLUDED.cover_image_path,
    cover_image_alt_es = EXCLUDED.cover_image_alt_es,
    cover_image_alt_en = EXCLUDED.cover_image_alt_en,
    publication_status = 'published',
    is_featured = TRUE,
    display_order = 0,
    updated_at = pg_catalog.now();

-- Asegurar explícitamente que no quede marcada como exclusiva VIP si existe la columna
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'editorial_posts'
          AND column_name = 'vip_portal_only'
    ) THEN
        UPDATE public.editorial_posts
        SET vip_portal_only = FALSE
        WHERE slug = 'feliz-navidad-by-katherine-carroll-2026';
    END IF;
END;
$$;

COMMIT;
