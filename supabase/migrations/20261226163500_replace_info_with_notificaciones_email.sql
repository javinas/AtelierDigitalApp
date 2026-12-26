-- ==============================================================================
-- ATELIER DIGITAL — REEMPLAZO OFICIAL info@ -> notificaciones@bykatherinecarroll.com
-- Archivo: supabase/migrations/20261226163500_replace_info_with_notificaciones_email.sql
-- ==============================================================================
-- Opción B autorizada por el Administrador Principal:
--   Actualiza de forma idempotente todas las referencias operativas y públicas
--   de info@bykatherinecarroll.com hacia notificaciones@bykatherinecarroll.com
--   en atelier_settings, marketing_email_config y atelier_email_accounts.
--   (Las contraseñas SMTP en Vault se actualizan desde Panel Admin -> Comunicaciones).
-- ==============================================================================

BEGIN;

-- 1. Configuración institucional y pública (Landing /contacto, Portal VIP, avisos)
UPDATE public.atelier_settings
SET contact_email = 'notificaciones@bykatherinecarroll.com',
    updated_at = now()
WHERE lower(btrim(coalesce(contact_email, ''))) = 'info@bykatherinecarroll.com';

-- 2. Módulo 15 · Campañas & Boletines (valores por defecto y fila actual)
ALTER TABLE public.marketing_email_config
    ALTER COLUMN from_email SET DEFAULT 'notificaciones@bykatherinecarroll.com',
    ALTER COLUMN reply_to_email SET DEFAULT 'notificaciones@bykatherinecarroll.com';

UPDATE public.marketing_email_config
SET from_email = 'notificaciones@bykatherinecarroll.com',
    updated_at = now()
WHERE lower(btrim(coalesce(from_email, ''))) = 'info@bykatherinecarroll.com';

UPDATE public.marketing_email_config
SET reply_to_email = 'notificaciones@bykatherinecarroll.com',
    updated_at = now()
WHERE lower(btrim(coalesce(reply_to_email, ''))) = 'info@bykatherinecarroll.com';

-- 3. Cuentas SMTP Zimbra (from_email, reply_to_email y smtp_user)
--    Se marcan como 'untested' en las cuentas cuyo smtp_user cambió para recordar
--    cargar/rotar la contraseña real de notificaciones@ en Panel Admin -> Comunicaciones SMTP.
UPDATE public.atelier_email_accounts
SET from_email = CASE
        WHEN lower(btrim(coalesce(from_email, ''))) = 'info@bykatherinecarroll.com'
            THEN 'notificaciones@bykatherinecarroll.com'
        ELSE from_email
    END,
    reply_to_email = CASE
        WHEN lower(btrim(coalesce(reply_to_email, ''))) = 'info@bykatherinecarroll.com'
            THEN 'notificaciones@bykatherinecarroll.com'
        ELSE reply_to_email
    END,
    smtp_user = CASE
        WHEN lower(btrim(coalesce(smtp_user, ''))) = 'info@bykatherinecarroll.com'
            THEN 'notificaciones@bykatherinecarroll.com'
        ELSE smtp_user
    END,
    last_verification_status = CASE
        WHEN lower(btrim(coalesce(smtp_user, ''))) = 'info@bykatherinecarroll.com'
            THEN 'untested'
        ELSE last_verification_status
    END,
    updated_at = now()
WHERE lower(btrim(coalesce(from_email, ''))) = 'info@bykatherinecarroll.com'
   OR lower(btrim(coalesce(reply_to_email, ''))) = 'info@bykatherinecarroll.com'
   OR lower(btrim(coalesce(smtp_user, ''))) = 'info@bykatherinecarroll.com';

COMMIT;
