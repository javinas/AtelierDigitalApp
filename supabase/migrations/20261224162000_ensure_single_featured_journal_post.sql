-- ==============================================================================
-- ATELIER DIGITAL — EXCLUSIVIDAD DE POSTAL DE BIENVENIDA EN THE JOURNAL
-- Archivo: supabase/migrations/20261224162000_ensure_single_featured_journal_post.sql
-- ==============================================================================
-- Deja únicamente la postal oficial de Navidad como is_featured = TRUE para que,
-- al desactivarla desde The Journal Studio, no se dispare ninguna otra nota
-- antigua automáticamente.
-- ==============================================================================

BEGIN;

UPDATE public.editorial_posts
SET is_featured = FALSE
WHERE slug <> 'feliz-navidad-by-katherine-carroll-2026'
  AND is_featured = TRUE;

COMMIT;
