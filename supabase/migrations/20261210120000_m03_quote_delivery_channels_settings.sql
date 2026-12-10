-- ==============================================================================
-- MIGRACIÓN: Parámetros de Canales de Envío de Cotizaciones (M03)
-- Archivo: supabase/migrations/20261210120000_m03_quote_delivery_channels_settings.sql
-- ==============================================================================
-- Agrega 4 columnas privadas/administrativas a public.atelier_settings para
-- parametrizar el envío de cotizaciones por WhatsApp y Correo Corporativo (Zimbra).
-- NO modifica public.v_atelier_public_settings (superficie pública 100% intacta).
-- ==============================================================================

BEGIN;

ALTER TABLE public.atelier_settings
    ADD COLUMN IF NOT EXISTS quote_whatsapp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS quote_email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS quote_whatsapp_template TEXT NOT NULL DEFAULT E'Hola {clienta}, te saludamos desde {atelier} ✨\n\nCompartimos tu cotización formal *{cotizacion}* para *{prenda}*:\n• Total: *{total}*\n• Anticipo sugerido: *{anticipo}*\n• Vigencia: {vigencia}\n\nTambién puedes consultarla en tu Portal Privado: {portal_url}\nQuedamos atentos para confirmar tu aprobación.',
    ADD COLUMN IF NOT EXISTS quote_email_subject_template TEXT NOT NULL DEFAULT 'Cotización Formal {cotizacion} · {prenda} — {atelier}';

COMMIT;
