-- ==============================================================================
-- MIGRACIÓN: Permitir a Diseñadora eliminar creaciones huérfanas sin actividad
-- Archivo: supabase/migrations/20261209180000_allow_designer_delete_unstarted_creations.sql
-- ==============================================================================
-- Mantiene intacta la política de administrador y agrega una política RLS
-- estrictamente acotada para que el rol designer pueda eliminar únicamente
-- creaciones en borrador/activas que NO tengan patrón CAD, cotizaciones,
-- propuestas, moodboards ni sesiones de prueba vinculadas.
-- ==============================================================================

BEGIN;

DROP POLICY IF EXISTS "Disenadoras pueden eliminar creaciones sin actividad" ON public.creations;

CREATE POLICY "Disenadoras pueden eliminar creaciones sin actividad"
    ON public.creations
    FOR DELETE
    TO authenticated
    USING (
        public.is_admin_or_designer()
        AND status IN ('draft', 'active')
        AND active_pattern_execution_id IS NULL
        AND NOT EXISTS (
            SELECT 1 FROM public.pattern_executions pe
            WHERE pe.creation_id = creations.id
        )
        AND NOT EXISTS (
            SELECT 1 FROM public.commercial_quotes cq
            WHERE cq.creation_id = creations.id
        )
        AND NOT EXISTS (
            SELECT 1 FROM public.creation_proposals cp
            WHERE cp.creation_id = creations.id
        )
        AND NOT EXISTS (
            SELECT 1 FROM public.creation_moodboards cm
            WHERE cm.creation_id = creations.id
        )
        AND NOT EXISTS (
            SELECT 1 FROM public.atelier_fitting_sessions afs
            WHERE afs.creation_id = creations.id
        )
    );

COMMIT;
