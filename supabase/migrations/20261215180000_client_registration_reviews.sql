-- ==============================================================================
-- ATELIER DIGITAL — BANDEJA DE SOLICITUDES / REGISTROS PENDIENTES (M09 ZERO TRUST)
-- Archivo: supabase/migrations/20261215180000_client_registration_reviews.sql
-- ==============================================================================
-- Almacena el estado de revisión administrativa/diseñadora sobre cuentas
-- auto-registradas (profiles.role = 'client') antes de aprobar y vincular su
-- acceso en client_portal_access, además de trazabilidad de avisos por correo.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.client_registration_reviews (
    auth_user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
    linked_client_id UUID NULL REFERENCES public.clients(id) ON DELETE SET NULL,
    phone_contact TEXT NULL,
    review_notes TEXT NULL,
    atelier_notified_at TIMESTAMPTZ NULL,
    welcome_email_sent_at TIMESTAMPTZ NULL,
    reviewed_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_crr_status_created_at
    ON public.client_registration_reviews (status, created_at DESC);

ALTER TABLE public.client_registration_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "crr_admin_designer_all" ON public.client_registration_reviews;
CREATE POLICY "crr_admin_designer_all"
    ON public.client_registration_reviews
    FOR ALL
    TO authenticated
    USING (public.is_admin_or_designer())
    WITH CHECK (public.is_admin_or_designer());

CREATE OR REPLACE FUNCTION public.set_crr_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := pg_catalog.now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_crr_updated_at ON public.client_registration_reviews;
CREATE TRIGGER trg_crr_updated_at
    BEFORE UPDATE ON public.client_registration_reviews
    FOR EACH ROW
    EXECUTE FUNCTION public.set_crr_updated_at();

COMMENT ON TABLE public.client_registration_reviews IS
    'Estado de revisión de registros públicos (pending/approved/rejected) y trazabilidad de avisos SMTP antes de habilitar acceso M09.';
