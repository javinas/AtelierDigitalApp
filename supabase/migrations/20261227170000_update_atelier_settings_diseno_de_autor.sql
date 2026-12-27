-- ==============================================================================
-- ATELIER DIGITAL — REEMPLAZO "alta costura" -> "de autor" EN atelier_settings
-- Archivo: supabase/migrations/20261227170000_update_atelier_settings_diseno_de_autor.sql
-- ==============================================================================
-- Actualiza únicamente el texto "alta costura" dentro de delivery_checklist_template
-- en public.atelier_settings (id = 1). NO toca Runway 7 (editorial_events) ni Legado.
-- Backup previo guardado localmente en backups/atelier_settings_backup_20261227.json.
-- ==============================================================================

BEGIN;

UPDATE public.atelier_settings
SET delivery_checklist_template = replace(
        delivery_checklist_template::text,
        'Planchado sastre de alta costura y limpieza textil completada.',
        'Planchado sastre de autor y limpieza textil completada.'
    )::jsonb,
    updated_at = now()
WHERE id = 1
  AND delivery_checklist_template::text ILIKE '%alta costura%';

COMMIT;
