-- ==============================================================================
-- ATELIER DIGITAL — MÓDULO M15: CAMPAÑAS, BOLETINES Y EMAIL MARKETING LEGAL
-- Archivo: supabase/migrations/20261225140000_email_campaigns_module_m15.sql
-- ==============================================================================
-- Cumplimiento integral:
--   - Ley 1581 de 2012 (Colombia - Habeas Data: opt-in previo, expreso e informado)
--   - Ley 2300 de 2023 (Colombia - "Dejen de Fregar": horarios comerciales y opt-out)
--   - Estándar RFC 8058 (One-Click Unsubscribe Gmail / Yahoo)
--   - Opt-In estricto DEFAULT FALSE para contactos existentes (máximo blindaje)
--   - Transporte parametrizable: Zimbra SMTP (info@) + Resend API + Brevo API
-- ==============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Columnas no destructivas de consentimiento comercial (DEFAULT FALSE)
ALTER TABLE public.clients
    ADD COLUMN IF NOT EXISTS marketing_email_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS marketing_opt_in_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS marketing_opt_in_source TEXT,
    ADD COLUMN IF NOT EXISTS marketing_opt_in_evidence TEXT,
    ADD COLUMN IF NOT EXISTS marketing_unsubscribed_at TIMESTAMPTZ;

ALTER TABLE public.contact_inquiries
    ADD COLUMN IF NOT EXISTS marketing_email_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS marketing_opt_in_at TIMESTAMPTZ;

ALTER TABLE public.atelier_suppliers
    ADD COLUMN IF NOT EXISTS marketing_email_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS marketing_opt_in_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS marketing_opt_in_source TEXT,
    ADD COLUMN IF NOT EXISTS marketing_opt_in_evidence TEXT,
    ADD COLUMN IF NOT EXISTS marketing_unsubscribed_at TIMESTAMPTZ;

-- 2. Tabla maestra de preferencias y lista global de supresión (por email normalizado)
CREATE TABLE IF NOT EXISTS public.marketing_email_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL,
    email_normalized TEXT NOT NULL UNIQUE,
    full_name TEXT,
    audience_type TEXT NOT NULL DEFAULT 'lead'
        CHECK (audience_type IN ('client', 'lead', 'supplier', 'subscriber')),
    source_record_id UUID,
    status TEXT NOT NULL DEFAULT 'unconfirmed'
        CHECK (status IN ('subscribed', 'unsubscribed', 'bounced', 'complained', 'unconfirmed')),
    allow_events_news BOOLEAN NOT NULL DEFAULT FALSE,
    allow_promotions BOOLEAN NOT NULL DEFAULT FALSE,
    opt_in_at TIMESTAMPTZ,
    opt_in_source TEXT,
    opt_in_evidence TEXT,
    legal_version TEXT NOT NULL DEFAULT '2026-12-ley1581-ley2300',
    unsubscribed_at TIMESTAMPTZ,
    unsubscribe_reason TEXT,
    unsubscribe_token TEXT NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
    bounced_at TIMESTAMPTZ,
    bounce_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mep_status_audience
    ON public.marketing_email_preferences(status, audience_type);

ALTER TABLE public.marketing_email_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin y diseñadora gestionan preferencias de marketing" ON public.marketing_email_preferences;
CREATE POLICY "Admin y diseñadora gestionan preferencias de marketing"
    ON public.marketing_email_preferences
    FOR ALL
    TO authenticated
    USING (public.is_admin_or_designer())
    WITH CHECK (public.is_admin_or_designer());

DROP POLICY IF EXISTS "Usuaria autenticada ve su propia preferencia comercial" ON public.marketing_email_preferences;
CREATE POLICY "Usuaria autenticada ve su propia preferencia comercial"
    ON public.marketing_email_preferences
    FOR SELECT
    TO authenticated
    USING (email_normalized = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))));

DROP POLICY IF EXISTS "Usuaria autenticada actualiza su propia preferencia comercial" ON public.marketing_email_preferences;
CREATE POLICY "Usuaria autenticada actualiza su propia preferencia comercial"
    ON public.marketing_email_preferences
    FOR INSERT
    TO authenticated
    WITH CHECK (email_normalized = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))));

DROP POLICY IF EXISTS "Usuaria autenticada modifica su propia preferencia comercial" ON public.marketing_email_preferences;
CREATE POLICY "Usuaria autenticada modifica su propia preferencia comercial"
    ON public.marketing_email_preferences
    FOR UPDATE
    TO authenticated
    USING (email_normalized = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))))
    WITH CHECK (email_normalized = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))));

-- 3. Configuración pública-interna de campañas (sin exponer API Keys)
CREATE TABLE IF NOT EXISTS public.marketing_email_config (
    id TEXT PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
    transport_provider TEXT NOT NULL DEFAULT 'zimbra_smtp'
        CHECK (transport_provider IN ('zimbra_smtp', 'resend', 'brevo')),
    zimbra_account_purpose TEXT NOT NULL DEFAULT 'contact_support',
    from_name TEXT NOT NULL DEFAULT 'By Katherine Carroll · Atelier',
    from_email TEXT NOT NULL DEFAULT 'info@bykatherinecarroll.com',
    reply_to_email TEXT NOT NULL DEFAULT 'info@bykatherinecarroll.com',
    batch_size INTEGER NOT NULL DEFAULT 20 CHECK (batch_size BETWEEN 5 AND 100),
    delay_between_emails_ms INTEGER NOT NULL DEFAULT 600 CHECK (delay_between_emails_ms BETWEEN 100 AND 5000),
    daily_send_limit INTEGER NOT NULL DEFAULT 250 CHECK (daily_send_limit BETWEEN 20 AND 5000),
    enforce_ley2300_hours BOOLEAN NOT NULL DEFAULT TRUE,
    has_resend_api_key BOOLEAN NOT NULL DEFAULT FALSE,
    has_brevo_api_key BOOLEAN NOT NULL DEFAULT FALSE,
    has_webhook_secret BOOLEAN NOT NULL DEFAULT FALSE,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.marketing_email_config (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.marketing_email_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin y diseñadora leen config de campañas" ON public.marketing_email_config;
CREATE POLICY "Admin y diseñadora leen config de campañas"
    ON public.marketing_email_config
    FOR SELECT
    TO authenticated
    USING (public.is_admin_or_designer());

DROP POLICY IF EXISTS "Admin y diseñadora actualizan config de campañas" ON public.marketing_email_config;
CREATE POLICY "Admin y diseñadora actualizan config de campañas"
    ON public.marketing_email_config
    FOR UPDATE
    TO authenticated
    USING (public.is_admin_or_designer())
    WITH CHECK (public.is_admin_or_designer());

-- 4. Almacén aislado de secretos API (SOLO service_role, cero acceso desde browser)
CREATE TABLE IF NOT EXISTS public.marketing_email_secrets (
    id TEXT PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
    resend_api_key TEXT,
    brevo_api_key TEXT,
    webhook_secret TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.marketing_email_secrets (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.marketing_email_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.marketing_email_secrets FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.marketing_email_secrets TO service_role, postgres;

-- 5. Campañas de correo
CREATE TABLE IF NOT EXISTS public.marketing_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    subject TEXT NOT NULL,
    preheader TEXT,
    campaign_type TEXT NOT NULL DEFAULT 'news'
        CHECK (campaign_type IN ('event', 'news', 'press', 'article', 'interview', 'promotion', 'ecommerce', 'seasonal')),
    content_html TEXT NOT NULL DEFAULT '',
    content_text TEXT NOT NULL DEFAULT '',
    hero_image_url TEXT,
    cta_label TEXT,
    cta_url TEXT,
    journal_source_type TEXT CHECK (journal_source_type IS NULL OR journal_source_type IN ('event', 'post')),
    journal_source_id UUID,
    target_segments TEXT[] NOT NULL DEFAULT ARRAY['clients']::TEXT[],
    require_promotions_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'scheduled', 'sending', 'sent', 'paused', 'cancelled', 'failed')),
    scheduled_at TIMESTAMPTZ,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    transport_used TEXT,
    last_error TEXT,
    total_recipients INTEGER NOT NULL DEFAULT 0,
    sent_count INTEGER NOT NULL DEFAULT 0,
    delivered_count INTEGER NOT NULL DEFAULT 0,
    opened_count INTEGER NOT NULL DEFAULT 0,
    clicked_count INTEGER NOT NULL DEFAULT 0,
    bounced_count INTEGER NOT NULL DEFAULT 0,
    unsubscribed_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mc_status_scheduled
    ON public.marketing_campaigns(status, scheduled_at);

ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin y diseñadora gestionan campañas" ON public.marketing_campaigns;
CREATE POLICY "Admin y diseñadora gestionan campañas"
    ON public.marketing_campaigns
    FOR ALL
    TO authenticated
    USING (public.is_admin_or_designer())
    WITH CHECK (public.is_admin_or_designer());

-- 6. Destinatarios por campaña (trazabilidad individual + tokens de tracking/baja)
CREATE TABLE IF NOT EXISTS public.marketing_campaign_recipients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    email_normalized TEXT NOT NULL,
    full_name TEXT,
    audience_type TEXT NOT NULL DEFAULT 'client',
    tracking_token TEXT NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
    unsubscribe_token TEXT NOT NULL,
    provider_message_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'sending', 'smtp_accepted', 'delivered', 'bounced', 'failed', 'suppressed')),
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    opened_at TIMESTAMPTZ,
    open_count INTEGER NOT NULL DEFAULT 0,
    clicked_at TIMESTAMPTZ,
    click_count INTEGER NOT NULL DEFAULT 0,
    bounced_at TIMESTAMPTZ,
    unsubscribed_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (campaign_id, email_normalized)
);

CREATE INDEX IF NOT EXISTS idx_mcr_campaign_status
    ON public.marketing_campaign_recipients(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_mcr_provider_msg
    ON public.marketing_campaign_recipients(provider_message_id)
    WHERE provider_message_id IS NOT NULL;

ALTER TABLE public.marketing_campaign_recipients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin y diseñadora gestionan destinatarios de campañas" ON public.marketing_campaign_recipients;
CREATE POLICY "Admin y diseñadora gestionan destinatarios de campañas"
    ON public.marketing_campaign_recipients
    FOR ALL
    TO authenticated
    USING (public.is_admin_or_designer())
    WITH CHECK (public.is_admin_or_designer());

-- 7. Bitácora inmutable de eventos de campaña (aperturas, clics, entregas, rebotes, bajas)
CREATE TABLE IF NOT EXISTS public.marketing_campaign_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
    recipient_id UUID REFERENCES public.marketing_campaign_recipients(id) ON DELETE CASCADE,
    email_normalized TEXT NOT NULL,
    event_type TEXT NOT NULL
        CHECK (event_type IN ('sent', 'smtp_accepted', 'delivered', 'opened', 'clicked', 'bounced', 'complained', 'unsubscribed', 'failed')),
    provider TEXT,
    provider_event_id TEXT UNIQUE,
    target_url TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mce_campaign_type
    ON public.marketing_campaign_events(campaign_id, event_type, created_at DESC);

ALTER TABLE public.marketing_campaign_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin y diseñadora auditan eventos de campañas" ON public.marketing_campaign_events;
CREATE POLICY "Admin y diseñadora auditan eventos de campañas"
    ON public.marketing_campaign_events
    FOR SELECT
    TO authenticated
    USING (public.is_admin_or_designer());

-- 8. Función auxiliar para recalcular contadores de campaña con exactitud
CREATE OR REPLACE FUNCTION public.recompute_marketing_campaign_stats(p_campaign_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.marketing_campaigns c
    SET
        total_recipients = stats.total_cnt,
        sent_count = stats.sent_cnt,
        delivered_count = stats.delivered_cnt,
        opened_count = stats.opened_cnt,
        clicked_count = stats.clicked_cnt,
        bounced_count = stats.bounced_cnt,
        unsubscribed_count = stats.unsub_cnt,
        failed_count = stats.failed_cnt,
        updated_at = now()
    FROM (
        SELECT
            count(*)::int AS total_cnt,
            count(*) FILTER (WHERE status IN ('smtp_accepted', 'delivered', 'bounced'))::int AS sent_cnt,
            count(*) FILTER (WHERE status = 'delivered' OR delivered_at IS NOT NULL)::int AS delivered_cnt,
            count(*) FILTER (WHERE opened_at IS NOT NULL OR open_count > 0)::int AS opened_cnt,
            count(*) FILTER (WHERE clicked_at IS NOT NULL OR click_count > 0)::int AS clicked_cnt,
            count(*) FILTER (WHERE status = 'bounced' OR bounced_at IS NOT NULL)::int AS bounced_cnt,
            count(*) FILTER (WHERE unsubscribed_at IS NOT NULL)::int AS unsub_cnt,
            count(*) FILTER (WHERE status = 'failed')::int AS failed_cnt
        FROM public.marketing_campaign_recipients
        WHERE campaign_id = p_campaign_id
    ) stats
    WHERE c.id = p_campaign_id;
END;
$$;

-- 9. Sincronización inicial SOLO para usuarios que YA marcaron MARKETING_OPT_IN en registro
INSERT INTO public.marketing_email_preferences (
    email,
    email_normalized,
    full_name,
    audience_type,
    status,
    allow_events_news,
    allow_promotions,
    opt_in_at,
    opt_in_source,
    opt_in_evidence
)
SELECT DISTINCT ON (lower(btrim(u.email)))
    btrim(u.email),
    lower(btrim(u.email)),
    coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name', ''),
    'client',
    'subscribed',
    TRUE,
    TRUE,
    ulc.accepted_at,
    'register_form',
    'Autorización MARKETING_OPT_IN registrada en user_legal_consents (' || ulc.document_version || ')'
FROM public.user_legal_consents ulc
JOIN auth.users u ON u.id = ulc.user_id
LEFT JOIN public.profiles p ON p.id = ulc.user_id
WHERE ulc.consent_type = 'MARKETING_OPT_IN'
  AND u.email IS NOT NULL
  AND btrim(u.email) <> ''
ORDER BY lower(btrim(u.email)), ulc.accepted_at DESC
ON CONFLICT (email_normalized) DO NOTHING;

COMMIT;
