// ==============================================================================
// ATELIER DIGITAL — PRUEBAS ESTÁTICAS ETAPA 2B (PREFLIGHT SQL C2 + C3)
// Archivo: src/utils/__tests__/stage2bSqlMigration.test.ts
// ==============================================================================
// Valida estáticamente y sin escrituras en Producción la migración preparada:
//   supabase/migrations/20261206000000_stage2b_prefixes_and_delivery_checklist.sql
// Cubre:
//   - S2B-SQL-01: Transacción atómica, idempotencia y cero DDL destructivo.
//   - S2B-SQL-02: Extensión privada de atelier_settings (3 columnas aditivas),
//                 preservación estricta de v_atelier_public_settings (16 cols) y
//                 ausencia de cambios en creations/C15/M09/Auth/Storage/Vault.
//   - S2B-SQL-03: Diseño de secuencias atómicas COT/PRJ, privilegios mínimos,
//                 autorización is_admin_or_designer(), año Bogotá, protección
//                 contra colisiones y ausencia de truncamiento lpad >= 10000.
//   - S2B-SQL-04: Validación de plantilla M06 (1..15 ítems, claves únicas, al
//                 menos 1 activo, protección de client_satisfaction_confirmed) y
//                 preservación intacta de RPCs existentes de M06.
// ==============================================================================

import { test, expect } from '@playwright/test';
import { validateDeliveryChecklistTemplate } from '../stage2bConfig';
import {
    DEFAULT_ATELIER_SETTINGS,
    fetchAtelierSettings,
} from '../../services/settingsService';

function readWorkspaceFile(relativePath: string): string {
    const proc = (
        globalThis as unknown as {
            process?: {
                cwd: () => string;
                getBuiltinModule?: (name: string) => unknown;
            };
        }
    ).process;
    if (!proc?.getBuiltinModule) {
        throw new Error('Node process.getBuiltinModule no disponible en entorno de test.');
    }
    const fsMod = proc.getBuiltinModule('fs') as {
        readFileSync: (filePath: string, encoding: string) => string;
    };
    const pathMod = proc.getBuiltinModule('path') as {
        join: (...parts: string[]) => string;
    };
    return fsMod.readFileSync(pathMod.join(proc.cwd(), relativePath), 'utf8');
}

function stripSqlComments(sql: string): string {
    return sql
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/--[^\r\n]*/g, '');
}

const MIGRATION_PATH =
    'supabase/migrations/20261206000000_stage2b_prefixes_and_delivery_checklist.sql';

test.describe('Etapa 2B (C2 + C3) — Auditoría Estática de Migración SQL Aditiva', () => {
    test('S2B-SQL-01: Garantiza transacción atómica, idempotencia y cero DDL/DML destructivo', () => {
        const rawSql = readWorkspaceFile(MIGRATION_PATH);
        const execSql = stripSqlComments(rawSql);

        // Transacción atómica explícita
        expect(execSql.trim().startsWith('BEGIN;')).toBe(true);
        expect(execSql.trim().endsWith('COMMIT;')).toBe(true);

        // Cero DDL/DML destructivo
        expect(execSql).not.toMatch(/\bDROP\s+(TABLE|VIEW|COLUMN|CONSTRAINT|POLICY|FUNCTION|TRIGGER|INDEX)\b/i);
        expect(execSql).not.toMatch(/\bTRUNCATE\b/i);
        expect(execSql).not.toMatch(/\bDELETE\s+FROM\b/i);
        expect(execSql).not.toMatch(/\bUPDATE\s+public\.(atelier_settings|creations|commercial_quotes|atelier_projects|atelier_fitting_sessions)\b/i);

        // Idempotencia declarativa
        expect(execSql).toContain('ADD COLUMN IF NOT EXISTS quote_number_prefix');
        expect(execSql).toContain('ADD COLUMN IF NOT EXISTS project_number_prefix');
        expect(execSql).toContain('ADD COLUMN IF NOT EXISTS delivery_checklist_template');
        expect(execSql).toContain('CREATE TABLE IF NOT EXISTS public.atelier_document_sequences');
        expect(execSql).toContain('CREATE OR REPLACE FUNCTION public.is_valid_delivery_checklist_template');
        expect(execSql).toContain('CREATE OR REPLACE FUNCTION public.next_atelier_document_number');
        expect(execSql).toContain("conname = 'chk_atelier_settings_doc_prefixes'");
        expect(execSql).toContain("conname = 'chk_atelier_settings_delivery_checklist_template'");
        expect(execSql).toContain("policyname = 'admin_designer_atelier_doc_sequences_select'");
    });

    test('S2B-SQL-02: Mantiene intactos v_atelier_public_settings, creations/C15, M09, Auth, Storage y Vault', () => {
        const rawSql = readWorkspaceFile(MIGRATION_PATH);
        const execSql = stripSqlComments(rawSql);

        // No toca vista pública ni sus 16 columnas
        expect(execSql).not.toMatch(/\b(CREATE|ALTER)\s+(OR\s+REPLACE\s+)?VIEW\b/i);
        expect(execSql).not.toContain('v_atelier_public_settings');

        // No toca creations ni C15
        expect(execSql).not.toMatch(/\bpublic\.creations\b/i);
        expect(execSql).not.toContain('141693a0-01e8-498a-bbb3-1c4f98036543');

        // No toca vistas ni tablas M09
        expect(execSql).not.toMatch(/\bv_portal_/i);
        expect(execSql).not.toMatch(/\bclient_portal_/i);

        // No toca Storage, Vault ni modificaciones a auth.*
        expect(execSql).not.toMatch(/\bstorage\./i);
        expect(execSql).not.toMatch(/\bvault\./i);
        expect(execSql).not.toMatch(/\b(ALTER|GRANT|REVOKE)[^\n;]*\bauth\./i);

        // No altera firmas ni cuerpos de RPCs existentes de M06
        expect(execSql).not.toContain('confirm_creation_delivery_m06');
        expect(execSql).not.toContain('m06_compute_delivery_intent_fingerprint');
        expect(execSql).not.toMatch(/\bALTER\s+TABLE\s+public\.atelier_fitting_sessions\b/i);
    });

    test('S2B-SQL-03: Verifica secuencias atómicas COT/PRJ, RLS mínimo, autorización is_admin_or_designer() y anti-colisión', () => {
        const rawSql = readWorkspaceFile(MIGRATION_PATH);
        const execSql = stripSqlComments(rawSql);

        // Prefijos validados estrictamente
        expect(execSql).toContain("quote_number_prefix ~ '^[A-Z0-9]{2,10}$'");
        expect(execSql).toContain("project_number_prefix ~ '^[A-Z0-9]{2,10}$'");
        expect(execSql).toContain("DEFAULT 'COT'");
        expect(execSql).toContain("DEFAULT 'PRJ'");

        // Tabla de secuencias con RLS y privilegios mínimos (solo SELECT a authenticated, sin INSERT/UPDATE directo)
        expect(execSql).toContain('ALTER TABLE public.atelier_document_sequences ENABLE ROW LEVEL SECURITY');
        expect(execSql).toContain(
            'REVOKE ALL ON TABLE public.atelier_document_sequences FROM PUBLIC, anon, authenticated',
        );
        expect(execSql).toContain(
            'GRANT SELECT ON TABLE public.atelier_document_sequences TO authenticated',
        );
        expect(execSql).toContain('USING (public.is_admin_or_designer())');

        // RPC atómica SECURITY DEFINER endurecida (PG 17 search_path='')
        expect(execSql).toContain('SECURITY DEFINER');
        expect(execSql).toContain("SET search_path = ''");
        expect(execSql).toContain('IF auth.uid() IS NULL OR NOT public.is_admin_or_designer() THEN');
        expect(execSql).toContain("ERRCODE = '42501'");
        expect(execSql).toContain("v_doc_type NOT IN ('quote', 'project')");
        expect(execSql).toContain("AT TIME ZONE 'America/Bogota'");
        expect(execSql).toContain('ON CONFLICT (doc_type, period_year)');
        expect(execSql).toContain('last_value = public.atelier_document_sequences.last_value + 1');

        // Protección contra colisiones y contra truncamiento de lpad() >= 10000
        expect(execSql).toContain('FROM public.commercial_quotes q WHERE q.quote_number = v_candidate');
        expect(execSql).toContain('FROM public.atelier_projects p WHERE p.project_number = v_candidate');
        expect(execSql).toContain('WHEN v_next_seq < 10000 THEN pg_catalog.lpad(v_next_seq::TEXT, 4, \'0\')');
        expect(execSql).toContain('ELSE v_next_seq::TEXT');

        // Privilegios de ejecución de la RPC: sin acceso a PUBLIC ni anon
        expect(execSql).toContain(
            'REVOKE ALL ON FUNCTION public.next_atelier_document_number(TEXT, INTEGER) FROM PUBLIC, anon',
        );
        expect(execSql).toContain(
            'GRANT EXECUTE ON FUNCTION public.next_atelier_document_number(TEXT, INTEGER) TO authenticated',
        );
    });

    test('S2B-SQL-04: Verifica plantilla M06 (1..15 ítems, orden, activación, 6 ítems semilla y compuerta inmutable)', () => {
        const rawSql = readWorkspaceFile(MIGRATION_PATH);
        const execSql = stripSqlComments(rawSql);

        // Reglas de cardinalidad, unicidad, orden y activación
        expect(execSql).toContain('IF v_len < 1 OR v_len > 15 THEN');
        expect(execSql).toContain("IF v_key IN ('client_satisfaction_confirmed', 'notes') THEN");
        expect(execSql).toContain('IF v_key = ANY(v_seen_keys) THEN');
        expect(execSql).toContain('IF v_active_count < 1 THEN');
        expect(execSql).toContain('v_order_num < 1');
        expect(execSql).toContain('v_order_num > 100');

        // Extraer y parsear el JSONB semilla por defecto para verificar correspondencia exacta con DeliveryCeremonyModal
        const seedMatch = rawSql.match(/delivery_checklist_template\s+JSONB\s+NOT\s+NULL\s+DEFAULT\s+'([\s\S]*?)'::jsonb/);
        expect(seedMatch).not.toBeNull();
        const seedItems = JSON.parse(seedMatch![1]) as {
            key: string;
            label: string;
            active: boolean;
            sort_order: number;
        }[];

        expect(Array.isArray(seedItems)).toBe(true);
        expect(seedItems.length).toBe(6);
        expect(seedItems.map((i) => i.key)).toEqual([
            'calce_general',
            'ruedo_bastilla',
            'cremallera_botones',
            'limpieza_planchado',
            'empaque_perchas',
            'accesorios_entregados',
        ]);
        expect(seedItems.every((i) => i.active === true)).toBe(true);
        expect(seedItems.map((i) => i.sort_order)).toEqual([1, 2, 3, 4, 5, 6]);
        expect(seedItems.some((i) => i.key === 'client_satisfaction_confirmed')).toBe(false);

        // Verificar que DeliveryCeremonyModal.tsx aún mantiene client_satisfaction_confirmed obligatorio
        const modalSource = readWorkspaceFile('src/components/fitting/DeliveryCeremonyModal.tsx');
        expect(modalSource).toContain('if (!checklist.client_satisfaction_confirmed)');
    });

    test('S2B-SQL-05 (B-01): Endurece is_valid_delivery_checklist_template con IS DISTINCT FROM frente a objetos incompletos, propiedades ausentes y tipos inválidos', () => {
        const rawSql = readWorkspaceFile(MIGRATION_PATH);
        const execSql = stripSqlComments(rawSql);

        // Extraer el cuerpo exacto de is_valid_delivery_checklist_template sin alterar su firma
        const fnMatch = execSql.match(
            /CREATE OR REPLACE FUNCTION public\.is_valid_delivery_checklist_template\(p_template JSONB\)[\s\S]*?\$\$;/,
        );
        expect(fnMatch).not.toBeNull();
        const fnBody = fnMatch![0];

        // Firma y tipo de retorno intactos
        expect(fnBody).toContain('RETURNS BOOLEAN');
        expect(fnBody).toContain('IMMUTABLE');

        // Todas las comparaciones de jsonb_typeof deben usar IS DISTINCT FROM (cero <> vulnerables a NULL)
        expect(fnBody).toContain("pg_catalog.jsonb_typeof(p_template) IS DISTINCT FROM 'array'");
        expect(fnBody).toContain("pg_catalog.jsonb_typeof(v_elem) IS DISTINCT FROM 'object'");
        expect(fnBody).toContain("pg_catalog.jsonb_typeof(v_elem -> 'key') IS DISTINCT FROM 'string'");
        expect(fnBody).toContain("pg_catalog.jsonb_typeof(v_elem -> 'label') IS DISTINCT FROM 'string'");
        expect(fnBody).toContain("pg_catalog.jsonb_typeof(v_elem -> 'active') IS DISTINCT FROM 'boolean'");
        expect(fnBody).toContain("pg_catalog.jsonb_typeof(v_elem -> 'sort_order') IS DISTINCT FROM 'number'");
        expect(fnBody).not.toMatch(/jsonb_typeof\([^)]*\)\s*<>/);

        // Casos de objetos incompletos, propiedades ausentes y tipos incorrectos deben producir FALSE
        const validBase = {
            key: 'calce_general',
            label: 'Calce impecable en prueba final',
            active: true,
            sort_order: 1,
        };
        const invalidPayloads: unknown[] = [
            // Objetos vacíos / incompletos junto a uno válido
            [validBase, {}],
            [{}],
            // Propiedades obligatorias ausentes individualmente
            [{ label: 'Falta clave', active: true, sort_order: 1 }],
            [{ key: 'sin_label', active: true, sort_order: 1 }],
            [{ key: 'sin_active', label: 'Falta activo', sort_order: 1 }],
            [{ key: 'sin_orden', label: 'Falta orden', active: true }],
            // Tipos JSON incorrectos
            [{ key: 123, label: 'Clave numérica', active: true, sort_order: 1 }],
            [{ key: 'label_null', label: null, active: true, sort_order: 1 }],
            [{ key: 'active_str', label: 'Activo texto', active: 'true', sort_order: 1 }],
            [{ key: 'order_str', label: 'Orden texto', active: true, sort_order: '1' }],
            [{ key: 'order_float', label: 'Orden decimal', active: true, sort_order: 1.5 }],
            [{ key: 'order_null', label: 'Orden nulo', active: true, sort_order: null }],
            // Elemento no-objeto dentro del arreglo
            [validBase, 'elemento_no_objeto'],
            [validBase, null],
        ];

        for (const payload of invalidPayloads) {
            expect(validateDeliveryChecklistTemplate(payload).isValid).toBe(false);
        }
        expect(validateDeliveryChecklistTemplate([validBase]).isValid).toBe(true);
    });

    test('S2B-SQL-06 (I-02, M-01, M-02): Paridad de saltos de línea extremos, banner Etapa 2B en admin y clones independientes en fallback', async () => {
        // I-02: Saltos de línea en extremos deben rechazarse ANTES de trim() (paridad con btrim() SQL)
        const labelsWithEdgeBreaks = [
            '\nCalce impecable',
            'Calce impecable\n',
            '\r\nCalce impecable\r\n',
            'Calce\nimpecable',
        ];
        for (const rawLabel of labelsWithEdgeBreaks) {
            const res = validateDeliveryChecklistTemplate([
                { key: 'calce_general', label: rawLabel, active: true, sort_order: 1 },
            ]);
            expect(res.isValid).toBe(false);
        }
        // Espacios ASCII en extremos sí son aceptados (equivalente a btrim)
        expect(
            validateDeliveryChecklistTemplate([
                { key: 'calce_general', label: '  Calce impecable  ', active: true, sort_order: 1 },
            ]).isValid,
        ).toBe(true);

        // M-01: Banner de migración pendiente en app/(admin)/settings.tsx identifica Etapa 2B (no Etapa 1)
        const adminSettingsSrc = readWorkspaceFile('app/(admin)/settings.tsx');
        expect(adminSettingsSrc).not.toContain('La migración SQL de Etapa 1 aún no se ha aplicado');
        expect(adminSettingsSrc).toContain('Etapa 2B');

        // M-02: Fallbacks de fetchAtelierSettings (error, vacío y excepción) retornan copias independientes
        const errorClient = {
            from: () => ({
                select: () => ({
                    eq: () => ({
                        maybeSingle: async () => ({
                            data: null,
                            error: { code: '08006', message: 'connection failure' },
                        }),
                    }),
                }),
            }),
        };
        const emptyClient = {
            from: () => ({
                select: () => ({
                    eq: () => ({
                        maybeSingle: async () => ({ data: null, error: null }),
                    }),
                }),
            }),
        };
        const throwingClient = {
            from: () => {
                throw new Error('unexpected transport error');
            },
        };

        const errRes = await fetchAtelierSettings({ dbClient: errorClient });
        const emptyRes = await fetchAtelierSettings({ dbClient: emptyClient });
        const throwRes = await fetchAtelierSettings({ dbClient: throwingClient });

        for (const res of [errRes, emptyRes, throwRes]) {
            expect(res.isDefault).toBe(true);
            expect(res.data.delivery_checklist_template).not.toBe(
                DEFAULT_ATELIER_SETTINGS.delivery_checklist_template,
            );
            expect(res.data.delivery_checklist_template[0]).not.toBe(
                DEFAULT_ATELIER_SETTINGS.delivery_checklist_template[0],
            );
        }

        // Mutar el resultado de fallback no debe contaminar DEFAULT_ATELIER_SETTINGS
        errRes.data.delivery_checklist_template[0].label = 'MUTADO_EN_TEST';
        errRes.data.delivery_checklist_template.pop();
        expect(DEFAULT_ATELIER_SETTINGS.delivery_checklist_template.length).toBe(6);
        expect(DEFAULT_ATELIER_SETTINGS.delivery_checklist_template[0].label).not.toBe(
            'MUTADO_EN_TEST',
        );
    });
});
