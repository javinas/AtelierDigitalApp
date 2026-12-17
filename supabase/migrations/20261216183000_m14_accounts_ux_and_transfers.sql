-- ==============================================================================
-- ATELIER DIGITAL — M14 2.0: CUENTAS / BOLSILLOS, ICONOS, COLORES Y TRASLADOS
-- Archivo: supabase/migrations/20261216183000_m14_accounts_ux_and_transfers.sql
-- ==============================================================================
-- Migración aditiva y retrocompatible:
-- 1. Enriquecimiento de cuentas personales:
--    - account_group ('account' = Cuenta normal, 'pocket' = Bolsillo / Apartado)
--    - account_type ampliado + custom_type_label (tipo personalizado por usuaria)
--    - icon, color_hex y display_order (para reordenamiento tipo "Mueva la posición")
-- 2. Trazabilidad de traslados y transferencias entre cuentas/bolsillos:
--    - transfer_group_id UUID (vincula las dos patas salida/entrada del traslado)
--    - transfer_counterpart_account_id UUID (cuenta/bolsillo contraparte)
-- 3. Validación de propiedad en verify_personal_finance_fk_ownership().
-- ==============================================================================

BEGIN;

-- 1. Nuevas columnas en personal_finance_accounts
ALTER TABLE public.personal_finance_accounts
    ADD COLUMN IF NOT EXISTS account_group TEXT NOT NULL DEFAULT 'account'
        CHECK (account_group IN ('account', 'pocket')),
    ADD COLUMN IF NOT EXISTS custom_type_label TEXT,
    ADD COLUMN IF NOT EXISTS icon TEXT NOT NULL DEFAULT '🏦',
    ADD COLUMN IF NOT EXISTS color_hex TEXT NOT NULL DEFAULT '#A78350',
    ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 0;

-- Ampliar restricción CHECK de account_type de forma segura buscando por definición
DO $$
DECLARE
    con_name TEXT;
BEGIN
    SELECT c.conname
    INTO con_name
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'personal_finance_accounts'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%account_type%'
    LIMIT 1;

    IF con_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.personal_finance_accounts DROP CONSTRAINT %I', con_name);
    END IF;

    ALTER TABLE public.personal_finance_accounts
        ADD CONSTRAINT chk_pf_accounts_account_type
        CHECK (
            account_type IN (
                'cash',
                'bank',
                'savings',
                'credit_card',
                'debit_card',
                'digital_wallet',
                'investment',
                'pocket',
                'loan',
                'other',
                'custom'
            )
        );
END;
$$;

CREATE INDEX IF NOT EXISTS idx_pf_accounts_user_order
    ON public.personal_finance_accounts (user_id, display_order ASC, is_active DESC, name ASC);

-- 2. Columnas de traslado vinculado en personal_finance_movements
ALTER TABLE public.personal_finance_movements
    ADD COLUMN IF NOT EXISTS transfer_group_id UUID,
    ADD COLUMN IF NOT EXISTS transfer_counterpart_account_id UUID
        REFERENCES public.personal_finance_accounts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_pf_movements_transfer_group
    ON public.personal_finance_movements (user_id, transfer_group_id)
    WHERE transfer_group_id IS NOT NULL;

-- 3. Refuerzo de trigger de propiedad para incluir transfer_counterpart_account_id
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

COMMIT;
