-- ==============================================================================
-- ATELIER DIGITAL — SEMILLA IDEMPOTENTE DE PERÍODOS DEL ARCHIVO HISTÓRICO
-- Migración: supabase/migrations/20261219190000_seed_brand_archive_periods.sql
-- ==============================================================================
-- Garantiza que public.brand_archive_periods cuente con las etapas iniciales
-- configurables para que tanto el Estudio Interno como Landing Page y /legado
-- muestren el filtro por Etapas sin requerir creación manual previa.
-- ==============================================================================

BEGIN;

INSERT INTO public.brand_archive_periods (
    slug,
    label,
    start_year,
    end_year,
    description,
    display_order,
    is_active
)
VALUES
    (
        '2010-2014',
        'Primeros Diseños & Orígenes (2010–2014)',
        2010,
        2014,
        'Primeras colecciones de autor, líneas iniciales y fundación de firma.',
        0,
        TRUE
    ),
    (
        '2015-2018',
        'Consolidación Inicial & Oficio (2015–2018)',
        2015,
        2018,
        'Primeras siluetas de alta costura, formación artesanal y firma propia.',
        1,
        TRUE
    ),
    (
        '2019-2022',
        'Consolidación Atelier & Medida (2019–2022)',
        2019,
        2022,
        'Vestidos de gala, ocasiones especiales y lenguaje estructural propio.',
        2,
        TRUE
    ),
    (
        '2023-2026',
        'Alta Costura & Proyección Internacional (2023–2026)',
        2023,
        2026,
        'Colecciones contemporáneas, Runway 7 NYFW y Atelier Digital.',
        3,
        TRUE
    )
ON CONFLICT (slug) DO NOTHING;

COMMIT;
