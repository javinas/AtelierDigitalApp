-- ==============================================================================
-- ATELIER DIGITAL — BITÁCORA DE RESPALDOS LOCALES DE BASE DE DATOS (ADMIN)
-- Archivo: supabase/migrations/20261226140000_admin_backup_logs.sql
-- ==============================================================================
-- Registra cada respaldo descargado al disco local por el Administrador
-- (formato ZIP/SQL/Excel, módulos incluidos, conteos, tamaño y SHA-256).
-- Acceso estrictamente restringido a usuarios con role = 'admin'.
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.admin_backup_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_by_email TEXT,
    format TEXT NOT NULL CHECK (format IN ('zip_json_sql', 'excel_xlsx', 'cli_pg_dump')),
    modules_included TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    total_tables INTEGER NOT NULL DEFAULT 0,
    total_rows INTEGER NOT NULL DEFAULT 0,
    file_size_bytes BIGINT NOT NULL DEFAULT 0,
    sha256_checksum TEXT,
    file_name TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_backup_logs_created_at
    ON public.admin_backup_logs(created_at DESC);

ALTER TABLE public.admin_backup_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Solo administradores leen bitácora de respaldos" ON public.admin_backup_logs;
CREATE POLICY "Solo administradores leen bitácora de respaldos"
    ON public.admin_backup_logs
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.role = 'admin'
        )
    );

DROP POLICY IF EXISTS "Solo administradores registran respaldos" ON public.admin_backup_logs;
CREATE POLICY "Solo administradores registran respaldos"
    ON public.admin_backup_logs
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.role = 'admin'
        )
    );

GRANT SELECT, INSERT ON TABLE public.admin_backup_logs TO authenticated;
GRANT ALL ON TABLE public.admin_backup_logs TO service_role;

COMMIT;
