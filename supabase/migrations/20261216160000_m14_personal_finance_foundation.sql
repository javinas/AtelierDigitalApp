-- ==============================================================================
-- ATELIER DIGITAL — M14: FINANZAS PERSONALES DE LA DISEÑADORA (FÁCIL PRESUPUESTO)
-- Archivo: supabase/migrations/20261216160000_m14_personal_finance_foundation.sql
-- ==============================================================================
-- Módulo 100% independiente de M11 y de la operación comercial del atelier.
-- Exclusivo para la diseñadora autenticada (role = 'designer'), aislado mediante
-- RLS estricta (auth.uid() = user_id AND public.is_designer_user()).
-- Ningún otro rol (incluyendo 'admin' o 'client') ni otro usuario puede leer o
-- modificar registros de M14.
-- ==============================================================================

BEGIN;

-- 1. Función auxiliar SECURITY DEFINER para validar rol exclusivo de diseñadora
CREATE OR REPLACE FUNCTION public.is_designer_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'designer'
    );
$$;

REVOKE ALL ON FUNCTION public.is_designer_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_designer_user() TO authenticated, service_role, postgres;

-- 2. Trigger utilitario para mantener updated_at actualizado
CREATE OR REPLACE FUNCTION public.set_personal_finance_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- 3. Preferencias de M14 por usuaria
CREATE TABLE IF NOT EXISTS public.personal_finance_preferences (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    currency_code TEXT NOT NULL DEFAULT 'COP'
        CHECK (currency_code IN ('COP', 'USD', 'EUR')),
    date_format TEXT NOT NULL DEFAULT 'DD/MM/YYYY'
        CHECK (date_format IN ('DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY')),
    first_day_of_week SMALLINT NOT NULL DEFAULT 1
        CHECK (first_day_of_week IN (0, 1)),
    show_inactive_accounts BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Cuentas personales (el saldo actual se deriva siempre desde initial_balance + movimientos)
CREATE TABLE IF NOT EXISTS public.personal_finance_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
    account_type TEXT NOT NULL DEFAULT 'cash'
        CHECK (account_type IN ('cash', 'bank', 'savings', 'credit_card', 'digital_wallet', 'other')),
    initial_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Categorías personales separadas por tipo (gasto / ingreso)
CREATE TABLE IF NOT EXISTS public.personal_finance_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
    name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
    icon TEXT NOT NULL DEFAULT '✦',
    color_hex TEXT NOT NULL DEFAULT '#A78350',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_pf_categories_user_kind_name UNIQUE (user_id, kind, name)
);

-- 6. Beneficiarios (gastos) y Pagadores (ingresos)
CREATE TABLE IF NOT EXISTS public.personal_finance_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    contact_role TEXT NOT NULL CHECK (contact_role IN ('beneficiary', 'payer')),
    name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_pf_contacts_user_role_name UNIQUE (user_id, contact_role, name)
);

-- 7. Plantillas de movimientos habituales
CREATE TABLE IF NOT EXISTS public.personal_finance_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
    template_name TEXT NOT NULL CHECK (char_length(btrim(template_name)) BETWEEN 1 AND 80),
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    category_id UUID REFERENCES public.personal_finance_categories(id) ON DELETE SET NULL,
    account_id UUID REFERENCES public.personal_finance_accounts(id) ON DELETE SET NULL,
    contact_id UUID REFERENCES public.personal_finance_contacts(id) ON DELETE SET NULL,
    contact_name TEXT,
    notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Reglas de repetición / movimientos recurrentes
CREATE TABLE IF NOT EXISTS public.personal_finance_recurrences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
    title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    category_id UUID REFERENCES public.personal_finance_categories(id) ON DELETE SET NULL,
    account_id UUID NOT NULL REFERENCES public.personal_finance_accounts(id) ON DELETE RESTRICT,
    contact_id UUID REFERENCES public.personal_finance_contacts(id) ON DELETE SET NULL,
    contact_name TEXT,
    notes TEXT,
    frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'biweekly', 'monthly', 'yearly')),
    interval_count INTEGER NOT NULL DEFAULT 1 CHECK (interval_count >= 1 AND interval_count <= 365),
    start_date DATE NOT NULL,
    end_date DATE,
    next_run_date DATE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_pf_recurrence_dates CHECK (end_date IS NULL OR end_date >= start_date)
);

-- 9. Movimientos reales (ingresos y gastos personales)
CREATE TABLE IF NOT EXISTS public.personal_finance_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    movement_date DATE NOT NULL,
    account_id UUID NOT NULL REFERENCES public.personal_finance_accounts(id) ON DELETE RESTRICT,
    category_id UUID REFERENCES public.personal_finance_categories(id) ON DELETE SET NULL,
    contact_id UUID REFERENCES public.personal_finance_contacts(id) ON DELETE SET NULL,
    contact_name TEXT,
    notes TEXT,
    template_id UUID REFERENCES public.personal_finance_templates(id) ON DELETE SET NULL,
    recurrence_id UUID REFERENCES public.personal_finance_recurrences(id) ON DELETE SET NULL,
    recurrence_occurrence_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Garantía idempotente anti-duplicados para ocurrencias generadas por repeticiones
CREATE UNIQUE INDEX IF NOT EXISTS idx_pf_movements_recurrence_unique
    ON public.personal_finance_movements (user_id, recurrence_id, recurrence_occurrence_date)
    WHERE recurrence_id IS NOT NULL AND recurrence_occurrence_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pf_movements_user_date
    ON public.personal_finance_movements (user_id, movement_date DESC);

CREATE INDEX IF NOT EXISTS idx_pf_movements_user_kind_date
    ON public.personal_finance_movements (user_id, kind, movement_date DESC);

-- 10. Presupuesto básico mensual (general o por categoría de gasto)
CREATE TABLE IF NOT EXISTS public.personal_finance_budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
    period_month TEXT NOT NULL CHECK (period_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
    category_id UUID REFERENCES public.personal_finance_categories(id) ON DELETE SET NULL,
    limit_amount NUMERIC(14, 2) NOT NULL CHECK (limit_amount > 0),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pf_budgets_user_month
    ON public.personal_finance_budgets (user_id, period_month DESC);

-- 11. Trigger de validación de propiedad cruzada de claves foráneas
CREATE OR REPLACE FUNCTION public.verify_personal_finance_fk_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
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

-- 12. Triggers updated_at y propiedad FK
DROP TRIGGER IF EXISTS trg_pf_preferences_updated_at ON public.personal_finance_preferences;
CREATE TRIGGER trg_pf_preferences_updated_at
    BEFORE UPDATE ON public.personal_finance_preferences
    FOR EACH ROW EXECUTE FUNCTION public.set_personal_finance_updated_at();

DROP TRIGGER IF EXISTS trg_pf_accounts_updated_at ON public.personal_finance_accounts;
CREATE TRIGGER trg_pf_accounts_updated_at
    BEFORE UPDATE ON public.personal_finance_accounts
    FOR EACH ROW EXECUTE FUNCTION public.set_personal_finance_updated_at();

DROP TRIGGER IF EXISTS trg_pf_categories_updated_at ON public.personal_finance_categories;
CREATE TRIGGER trg_pf_categories_updated_at
    BEFORE UPDATE ON public.personal_finance_categories
    FOR EACH ROW EXECUTE FUNCTION public.set_personal_finance_updated_at();

DROP TRIGGER IF EXISTS trg_pf_contacts_updated_at ON public.personal_finance_contacts;
CREATE TRIGGER trg_pf_contacts_updated_at
    BEFORE UPDATE ON public.personal_finance_contacts
    FOR EACH ROW EXECUTE FUNCTION public.set_personal_finance_updated_at();

DROP TRIGGER IF EXISTS trg_pf_templates_updated_at ON public.personal_finance_templates;
CREATE TRIGGER trg_pf_templates_updated_at
    BEFORE UPDATE ON public.personal_finance_templates
    FOR EACH ROW EXECUTE FUNCTION public.set_personal_finance_updated_at();

DROP TRIGGER IF EXISTS trg_pf_recurrences_updated_at ON public.personal_finance_recurrences;
CREATE TRIGGER trg_pf_recurrences_updated_at
    BEFORE UPDATE ON public.personal_finance_recurrences
    FOR EACH ROW EXECUTE FUNCTION public.set_personal_finance_updated_at();

DROP TRIGGER IF EXISTS trg_pf_movements_updated_at ON public.personal_finance_movements;
CREATE TRIGGER trg_pf_movements_updated_at
    BEFORE UPDATE ON public.personal_finance_movements
    FOR EACH ROW EXECUTE FUNCTION public.set_personal_finance_updated_at();

DROP TRIGGER IF EXISTS trg_pf_budgets_updated_at ON public.personal_finance_budgets;
CREATE TRIGGER trg_pf_budgets_updated_at
    BEFORE UPDATE ON public.personal_finance_budgets
    FOR EACH ROW EXECUTE FUNCTION public.set_personal_finance_updated_at();

DROP TRIGGER IF EXISTS trg_pf_templates_fk_owner ON public.personal_finance_templates;
CREATE TRIGGER trg_pf_templates_fk_owner
    BEFORE INSERT OR UPDATE ON public.personal_finance_templates
    FOR EACH ROW EXECUTE FUNCTION public.verify_personal_finance_fk_ownership();

DROP TRIGGER IF EXISTS trg_pf_recurrences_fk_owner ON public.personal_finance_recurrences;
CREATE TRIGGER trg_pf_recurrences_fk_owner
    BEFORE INSERT OR UPDATE ON public.personal_finance_recurrences
    FOR EACH ROW EXECUTE FUNCTION public.verify_personal_finance_fk_ownership();

DROP TRIGGER IF EXISTS trg_pf_movements_fk_owner ON public.personal_finance_movements;
CREATE TRIGGER trg_pf_movements_fk_owner
    BEFORE INSERT OR UPDATE ON public.personal_finance_movements
    FOR EACH ROW EXECUTE FUNCTION public.verify_personal_finance_fk_ownership();

DROP TRIGGER IF EXISTS trg_pf_budgets_fk_owner ON public.personal_finance_budgets;
CREATE TRIGGER trg_pf_budgets_fk_owner
    BEFORE INSERT OR UPDATE ON public.personal_finance_budgets
    FOR EACH ROW EXECUTE FUNCTION public.verify_personal_finance_fk_ownership();

-- 13. Aislamiento absoluto mediante Row Level Security (RLS)
DO $$
DECLARE
    tbl TEXT;
    tables_list TEXT[] := ARRAY[
        'personal_finance_preferences',
        'personal_finance_accounts',
        'personal_finance_categories',
        'personal_finance_contacts',
        'personal_finance_templates',
        'personal_finance_recurrences',
        'personal_finance_movements',
        'personal_finance_budgets'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables_list LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('REVOKE ALL ON public.%I FROM anon', tbl);
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', tbl);

        EXECUTE format('DROP POLICY IF EXISTS pf_select_own_designer ON public.%I', tbl);
        EXECUTE format(
            'CREATE POLICY pf_select_own_designer ON public.%I FOR SELECT TO authenticated USING (auth.uid() = user_id AND public.is_designer_user())',
            tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS pf_insert_own_designer ON public.%I', tbl);
        EXECUTE format(
            'CREATE POLICY pf_insert_own_designer ON public.%I FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND public.is_designer_user())',
            tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS pf_update_own_designer ON public.%I', tbl);
        EXECUTE format(
            'CREATE POLICY pf_update_own_designer ON public.%I FOR UPDATE TO authenticated USING (auth.uid() = user_id AND public.is_designer_user()) WITH CHECK (auth.uid() = user_id AND public.is_designer_user())',
            tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS pf_delete_own_designer ON public.%I', tbl);
        EXECUTE format(
            'CREATE POLICY pf_delete_own_designer ON public.%I FOR DELETE TO authenticated USING (auth.uid() = user_id AND public.is_designer_user())',
            tbl
        );
    END LOOP;
END;
$$;

COMMIT;
