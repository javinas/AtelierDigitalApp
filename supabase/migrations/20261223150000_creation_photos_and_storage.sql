-- ==============================================================================
-- ATELIER DIGITAL — MIGRACIÓN: FOTOGRAFÍAS Y BOCETOS DE CREACIONES (MÓDULO 03)
-- Archivo: supabase/migrations/20261223150000_creation_photos_and_storage.sql
-- ==============================================================================
-- 1. Añade la columna 'photo_url' a public.creations para guardar la ruta
--    relativa en el bucket privado 'creation-photos' (o URL externa).
-- 2. Crea el bucket privado 'creation-photos' (10 MB, JPG/JPEG/PNG/WebP).
-- 3. Define políticas RLS en storage.objects restringidas a admin y designer
--    vía public.is_admin_or_designer().
-- ==============================================================================

BEGIN;

-- 1. Columna photo_url en public.creations
ALTER TABLE public.creations
    ADD COLUMN IF NOT EXISTS photo_url TEXT;

COMMENT ON COLUMN public.creations.photo_url IS
    'Ruta relativa en el bucket privado creation-photos (o URL de imagen) de la fotografía o boceto de referencia de la creación.';

-- 2. Bucket privado creation-photos (hasta 10 MB, solo imágenes seguras)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'creation-photos',
    'creation-photos',
    false,
    10485760,
    ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

-- 3. Políticas RLS en storage.objects para creation-photos
DROP POLICY IF EXISTS "Diseñadores y administradores pueden ver fotos de creaciones" ON storage.objects;
CREATE POLICY "Diseñadores y administradores pueden ver fotos de creaciones"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'creation-photos'
        AND public.is_admin_or_designer()
    );

DROP POLICY IF EXISTS "Diseñadores y administradores pueden subir fotos de creaciones" ON storage.objects;
CREATE POLICY "Diseñadores y administradores pueden subir fotos de creaciones"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'creation-photos'
        AND public.is_admin_or_designer()
    );

DROP POLICY IF EXISTS "Diseñadores y administradores pueden actualizar fotos de creaciones" ON storage.objects;
CREATE POLICY "Diseñadores y administradores pueden actualizar fotos de creaciones"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'creation-photos'
        AND public.is_admin_or_designer()
    )
    WITH CHECK (
        bucket_id = 'creation-photos'
        AND public.is_admin_or_designer()
    );

DROP POLICY IF EXISTS "Diseñadores y administradores pueden eliminar fotos de creaciones" ON storage.objects;
CREATE POLICY "Diseñadores y administradores pueden eliminar fotos de creaciones"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'creation-photos'
        AND public.is_admin_or_designer()
    );

COMMIT;
