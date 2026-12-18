-- ==============================================================================
-- ATELIER DIGITAL — BUZÓN PERSISTENTE DE CONSULTAS PÚBLICAS (/contacto · E)
-- Migración: supabase/migrations/20261218110000_contact_inquiries.sql
-- ==============================================================================
-- Respalda cada consulta válida enviada desde /contacto con número de folio,
-- autorización Ley 1581 y estado de despacho SMTP (`contact_support`).
-- Lectura/gestión restringida estrictamente a roles admin y designer.
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.contact_inquiries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    folio TEXT NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    service_id TEXT NOT NULL,
    service_title TEXT NOT NULL,
    message TEXT NOT NULL,
    privacy_accepted BOOLEAN NOT NULL DEFAULT true,
    email_dispatched BOOLEAN NOT NULL DEFAULT false,
    email_status TEXT NOT NULL DEFAULT 'queued',
    email_reason TEXT,
    review_status TEXT NOT NULL DEFAULT 'new'
        CONSTRAINT chk_contact_inquiries_review_status
        CHECK (review_status IN ('new', 'in_progress', 'contacted', 'archived')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_contact_inquiries_created_at
    ON public.contact_inquiries (created_at DESC);

ALTER TABLE public.contact_inquiries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.contact_inquiries FROM PUBLIC;
REVOKE ALL ON TABLE public.contact_inquiries FROM anon;
GRANT SELECT, UPDATE ON TABLE public.contact_inquiries TO authenticated;
GRANT ALL ON TABLE public.contact_inquiries TO service_role, postgres;

DROP POLICY IF EXISTS "staff_select_contact_inquiries" ON public.contact_inquiries;
CREATE POLICY "staff_select_contact_inquiries"
    ON public.contact_inquiries
    FOR SELECT
    TO authenticated
    USING (public.is_admin_or_designer());

DROP POLICY IF EXISTS "staff_update_contact_inquiries" ON public.contact_inquiries;
CREATE POLICY "staff_update_contact_inquiries"
    ON public.contact_inquiries
    FOR UPDATE
    TO authenticated
    USING (public.is_admin_or_designer())
    WITH CHECK (public.is_admin_or_designer());

COMMIT;
