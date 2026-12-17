-- ==============================================================================
-- ATELIER DIGITAL — M14 3.0: ESPACIOS DE TRABAJO / PRESUPUESTOS Y MODO PRUEBAS
-- Archivo: supabase/migrations/20261216194500_m14_workspaces_and_sandbox.sql
-- ==============================================================================
-- Migración aditiva y retrocompatible:
-- 1. Tabla personal_finance_workspaces: permite a la diseñadora crear múltiples
--    libros/presupuestos independientes (ej. Finanzas Reales, Viaje Europa,
--    Presupuesto 2027 o Espacios de Pruebas borrables).
-- 2. Columna workspace_id en accounts, movements, budgets, templates y recurrences.
-- 3. Columna active_workspace_id en personal_finance_preferences.
-- 4. RLS estricto exclusivo de diseñadora + validación FK en trigger.
-- ==============================================================================

BEGIN;

-- 1. Tabla de Espacios de Trabajo / Libros de Presupuesto
CREATE TABLE IF NOT EXISTS public.personal_finance_workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
    description TEXT,
    icon TEXT NOT NULL DEFAULT 'wallet',
    color_hex TEXT NOT NULL DEFAULT '#A78350',
    is_default BOOLEAN NOT NULL DEFAULT false,
    is_sandbox BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pf_workspaces_user_default
    ON public.personal_finance_workspaces (user_id)
    WHERE is_default = true;

CREATE INDEX IF NOT EXISTS idx_pf_workspaces_user_created
    ON public.personal_finance_workspaces (user_id, is_default DESC, created_at ASC);

DROP TRIGGER IF EXISTS trg_pf_workspaces_updated_at ON public.personal_finance_workspaces;
CREATE TRIGGER trg_pf_workspaces_updated_at
    BEFORE UPDATE ON public.personal_finance_workspaces
    FOR EACH ROW EXECUTE FUNCTION public.set_personal_finance_updated_at();

ALTER TABLE public.personal_finance_workspaces ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.personal_finance_workspaces FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.personal_finance_workspaces TO authenticated;

DROP POLICY IF EXISTS pf_select_own_designer ON public.personal_finance_workspaces;
CREATE POLICY pf_select_own_designer
    ON public.personal_finance_workspaces
    FOR SELECT TO authenticated
    USING (auth.uid() = user_id AND public.is_designer_user());

DROP POLICY IF EXISTS pf_insert_own_designer ON public.personal_finance_workspaces;
CREATE POLICY pf_insert_own_designer
    ON public.personal_finance_workspaces
    FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id AND public.is_designer_user());

DROP POLICY IF EXISTS pf_update_own_designer ON public.personal_finance_workspaces;
CREATE POLICY pf_update_own_designer
    ON public.personal_finance_workspaces
    FOR UPDATE TO authenticated
    USING (auth.uid() = user_id AND public.is_designer_user())
    WITH CHECK (auth.uid() = user_id AND public.is_designer_user());

DROP POLICY IF EXISTS pf_delete_own_designer ON public.personal_finance_workspaces;
CREATE POLICY pf_delete_own_designer
    ON public.personal_finance_workspaces
    FOR DELETE TO authenticated
    USING (auth.uid() = user_id AND public.is_designer_user());

-- 2. Columna workspace_id en las 5 tablas operativas de M14
ALTER TABLE public.personal_finance_accounts
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES public.personal_finance_workspaces(id) ON DELETE SET NULL;

ALTER TABLE public.personal_finance_movements
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES public.personal_finance_workspaces(id) ON DELETE SET NULL;

ALTER TABLE public.personal_finance_budgets
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES public.personal_finance_workspaces(id) ON DELETE SET NULL;

ALTER TABLE public.personal_finance_templates
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES public.personal_finance_workspaces(id) ON DELETE SET NULL;

ALTER TABLE public.personal_finance_recurrences
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES public.personal_finance_workspaces(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_pf_accounts_user_workspace
    ON public.personal_finance_accounts (user_id, workspace_id, display_order ASC);

CREATE INDEX IF NOT EXISTS idx_pf_movements_user_workspace_date
    ON public.personal_finance_movements (user_id, workspace_id, movement_date DESC);

CREATE INDEX IF NOT EXISTS idx_pf_budgets_user_workspace_month
    ON public.personal_finance_budgets (user_id, workspace_id, period_month DESC);

CREATE INDEX IF NOT EXISTS idx_pf_templates_user_workspace
    ON public.personal_finance_templates (user_id, workspace_id);

CREATE INDEX IF NOT EXISTS idx_pf_recurrences_user_workspace
    ON public.personal_finance_recurrences (user_id, workspace_id);

-- 3. Columna active_workspace_id en preferencias
ALTER TABLE public.personal_finance_preferences
    ADD COLUMN IF NOT EXISTS active_workspace_id UUID REFERENCES public.personal_finance_workspaces(id) ON DELETE SET NULL;

-- 4. Actualizar trigger de validación de propiedad cruzada
CREATE OR REPLACE FUNCTION public.verify_personal_finance_fk_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF TG_TABLE_NAME IN (
        'personal_finance_accounts',
        'personal_finance_movements',
        'personal_finance_templates',
        'personal_finance_recurrences',
        'personal_finance_budgets'
    ) THEN
        IF NEW.workspace_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.personal_finance_workspaces w
            WHERE w.id = NEW.workspace_id AND w.user_id = NEW.user_id
        ) THEN
            RAISE EXCEPTION 'El espacio de trabajo no pertenece a la usuaria propietaria';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'personal_finance_preferences' THEN
        IF NEW.active_workspace_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.personal_finance_workspaces w
            WHERE w.id = NEW.active_workspace_id AND w.user_id = NEW.user_id
        ) THEN
            RAISE EXCEPTION 'El espacio activo no pertenece a la usuaria propietaria';
        END IF;
    END IF;

    IF TG_TABLE_NAME IN ('personal_finance_movements', 'personal_finance_templates', 'personal_finance_recurrences') THEN
        IF NEW.account_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.personal_finance_accounts a
            WHERE a.id = NEW.account_id AND a.user_id = NEW.user_id
        ) THEN
            RAISE EXCEPTION 'Cuenta no pertenece a la usuaria propietaria';
        END IF;

        IF NEW.category_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.personal_finance_categories c
            WHERE c.id = NEW.category_id AND c.user_id = NEW.user_id
        ) THEN
            RAISE EXCEPTION 'Categoría no pertenece a la usuaria propietaria';
        END IF;

        IF NEW.contact_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.personal_finance_contacts p
            WHERE p.id = NEW.contact_id AND p.user_id = NEW.user_id
        ) THEN
            RAISE EXCEPTION 'Beneficiario/Pagador no pertenece a la usuaria propietaria';
        END IF;

        IF TG_TABLE_NAME = 'personal_finance_movements' THEN
            IF NEW.transfer_counterpart_account_id IS NOT NULL AND NOT EXISTS (
                SELECT 1 FROM public.personal_finance_accounts a2
                WHERE a2.id = NEW.transfer_counterpart_account_id AND a2.user_id = NEW.user_id
            ) THEN
                RAISE EXCEPTION 'Cuenta contraparte de traslado no pertenece a la usuaria propietaria';
            END IF;
        END IF;
    ELSIF TG_TABLE_NAME = 'personal_finance_budgets' THEN
        IF NEW.category_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.personal_finance_categories c
            WHERE c.id = NEW.category_id AND c.user_id = NEW.user_id AND c.kind = 'expense'
        ) THEN
            RAISE EXCEPTION 'La categoría de presupuesto debe ser de gasto y pertenecer a la usuaria';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pf_accounts_fk_owner ON public.personal_finance_accounts;
CREATE TRIGGER trg_pf_accounts_fk_owner
    BEFORE INSERT OR UPDATE ON public.personal_finance_accounts
    FOR EACH ROW EXECUTE FUNCTION public.verify_personal_finance_fk_ownership();

DROP TRIGGER IF EXISTS trg_pf_preferences_fk_owner ON public.personal_finance_preferences;
CREATE TRIGGER trg_pf_preferences_fk_owner
    BEFORE INSERT OR UPDATE ON public.personal_finance_preferences
    FOR EACH ROW EXECUTE FUNCTION public.verify_personal_finance_fk_ownership();

COMMIT;
