-- ==============================================================================
-- ATELIER DIGITAL — LIMPIEZA URGENTE DE display_name EN atelier_email_accounts
-- Archivo: supabase/migrations/20261228195500_fix_smtp_sender_display_names.sql
-- ==============================================================================
-- Elimina cadena accidental en el nombre visible del remitente de:
--   - contact_support
--   - billing_notifications
-- No modifica contraseñas, Vault, smtp_host ni estado de verificación.
-- ==============================================================================

BEGIN;

UPDATE public.atelier_email_accounts
SET display_name = 'Atelier Katherine Carroll',
    updated_at = now()
WHERE purpose = 'contact_support'
  AND display_name <> 'Atelier Katherine Carroll';

UPDATE public.atelier_email_accounts
SET display_name = 'Atelier Katherine Carroll · Facturación',
    updated_at = now()
WHERE purpose = 'billing_notifications'
  AND display_name <> 'Atelier Katherine Carroll · Facturación';

COMMIT;
