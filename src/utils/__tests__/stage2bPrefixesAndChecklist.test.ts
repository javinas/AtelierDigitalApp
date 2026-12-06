// ==============================================================================
// ATELIER DIGITAL — PRUEBAS UNITARIAS Y UI ETAPA 2B (C2 + C3)
// Archivo: src/utils/__tests__/stage2bPrefixesAndChecklist.test.ts
// ==============================================================================
// Valida exclusivamente en memoria (CERO escrituras ni RPCs reales en Supabase):
//   - S2B-UI-01: Servicio documentNumberService con RPC mockeada, 42501 fail-closed
//                y fallback acotado ante RPC ausente (42883 / PGRST202).
//   - S2B-UI-02: Integración C2 en commercialService (createQuote,
//                createDirectProject, createProjectFromQuote) usando RPC mockeada.
//   - S2B-UI-03: CRUD y validaciones de plantilla checklist M06 (máx. 15 ítems,
//                renombrar, activar/desactivar, reordenar, eliminar, inmutabilidad
//                de client_satisfaction_confirmed).
//   - S2B-UI-04: Integración settingsService Etapa 2B (validación, dirty check,
//                persistencia mock, fallback 30→27→9 columnas, cero fuga pública).
//   - S2B-UI-05: Integración estructural UI en AtelierSettingsEditor y
//                DeliveryCeremonyModal + preservación M06/M09.
// ==============================================================================

import { test, expect } from '@playwright/test';
import {
    DEFAULT_DELIVERY_CHECKLIST_TEMPLATE,
    DELIVERY_CHECKLIST_MAX_ITEMS,
    PUBLIC_ATELIER_SETTINGS_COLUMNS,
    STAGE2_ALL_ATELIER_SETTINGS_COLUMNS,
    DeliveryChecklistTemplateItem,
} from '../../types/settings';
import {
    addChecklistTemplateItem,
    buildInitialDeliveryChecklistState,
    cloneDefaultDeliveryChecklistTemplate,
    formatDocumentNumberPreview,
    getActiveDeliveryChecklistItems,
    isValidDocumentPrefix,
    moveChecklistTemplateItem,
    normalizeDeliveryChecklistTemplate,
    normalizeDocumentPrefixInput,
    removeChecklistTemplateItem,
    renameChecklistTemplateItem,
    toggleChecklistTemplateItemActive,
    validateDeliveryChecklistTemplate,
} from '../stage2bConfig';
import { generateNextDocumentNumber } from '../../services/documentNumberService';
import {
    calculateQuote,
    createDirectProject,
    createProjectFromQuote,
    createQuote,
} from '../../services/commercialService';
import {
    DEFAULT_ATELIER_SETTINGS,
    fetchAtelierSettings,
    hasAtelierSettingsChanges,
    projectPublicAtelierSettings,
    sanitizePublicAtelierSettings,
    saveAtelierSettings,
    validateSettings,
} from '../../services/settingsService';

interface NodeFsLike {
    readFileSync(path: string, encoding: string): string;
    readdirSync(path: string, options: { withFileTypes: true }): {
        name: string;
        isDirectory(): boolean;
    }[];
}

interface NodePathLike {
    join(...paths: string[]): string;
}

interface NodeProcessLike {
    cwd(): string;
    getBuiltinModule?: (id: string) => unknown;
}

function getWorkspaceHelpers() {
    const proc = (globalThis as unknown as { process?: NodeProcessLike }).process;
    const fsMod = proc?.getBuiltinModule?.('fs') as NodeFsLike | undefined;
    const pathMod = proc?.getBuiltinModule?.('path') as NodePathLike | undefined;
    if (!proc || !fsMod || !pathMod) {
        throw new Error('Node builtin fs/path no disponibles en el runner de pruebas.');
    }
    return { cwd: proc.cwd(), fsMod, pathMod };
}

function readWorkspaceFile(relativePath: string): string {
    const { cwd, fsMod, pathMod } = getWorkspaceHelpers();
    return fsMod.readFileSync(pathMod.join(cwd, relativePath), 'utf8');
}

function collectFilesRecursive(relativeDir: string): string[] {
    const { cwd, fsMod, pathMod } = getWorkspaceHelpers();
    const out: string[] = [];
    const walk = (dir: string) => {
        for (const entry of fsMod.readdirSync(dir, { withFileTypes: true })) {
            const full = pathMod.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(full);
            } else if (/\.(ts|tsx)$/.test(entry.name)) {
                out.push(full);
            }
        }
    };
    walk(pathMod.join(cwd, relativeDir));
    return out;
}

const VALID_CREATION_UUID = '11111111-1111-4111-8111-111111111111';
const VALID_QUOTE_UUID = '22222222-2222-4222-8222-222222222222';
const VALID_CLIENT_UUID = '33333333-3333-4333-8333-333333333333';

test.describe('Etapa 2B (C2 + C3) — Prefijos Documentales y Checklist M06 (Mocks aislados)', () => {
    test('S2B-UI-01: documentNumberService consume RPC mockeada, bloquea 42501 y degrada solo si falta RPC', async () => {
        // Helpers de prefijos y vista previa (>= 10000 sin truncar)
        expect(normalizeDocumentPrefixInput('  bkc-01_x!@#  ')).toBe('BKC01X');
        expect(isValidDocumentPrefix('COT')).toBe(true);
        expect(isValidDocumentPrefix('BKC2026')).toBe(true);
        expect(isValidDocumentPrefix('A')).toBe(false);
        expect(isValidDocumentPrefix('COT-1')).toBe(false);
        expect(formatDocumentNumberPreview('bkc', 'COT', 2026, 7)).toBe('BKC-2026-0007');
        expect(formatDocumentNumberPreview('BKC', 'COT', 2026, 10000)).toBe('BKC-2026-10000');

        // 1) Secuencia atómica normal mediante RPC mockeada
        const rpcCalls: { fn: string; params: Record<string, unknown> }[] = [];
        let quoteSeq = 0;
        let projectSeq = 0;

        const seqMockClient = {
            rpc: async (fn: string, params: Record<string, unknown>) => {
                rpcCalls.push({ fn, params });
                if (params.p_doc_type === 'quote') {
                    quoteSeq += 1;
                    return {
                        data: `BKC-2026-${String(quoteSeq).padStart(4, '0')}`,
                        error: null,
                    };
                }
                projectSeq += 1;
                return {
                    data: `TALLER-2026-${String(projectSeq).padStart(4, '0')}`,
                    error: null,
                };
            },
        };

        const q1 = await generateNextDocumentNumber('quote', {
            dbClient: seqMockClient,
            periodYear: 2026,
        });
        const q2 = await generateNextDocumentNumber('quote', {
            dbClient: seqMockClient,
            periodYear: 2026,
        });
        const p1 = await generateNextDocumentNumber('project', {
            dbClient: seqMockClient,
            periodYear: 2026,
        });

        expect(q1).toEqual({
            documentNumber: 'BKC-2026-0001',
            source: 'rpc_sequence',
            error: null,
        });
        expect(q2).toEqual({
            documentNumber: 'BKC-2026-0002',
            source: 'rpc_sequence',
            error: null,
        });
        expect(p1).toEqual({
            documentNumber: 'TALLER-2026-0001',
            source: 'rpc_sequence',
            error: null,
        });
        expect(rpcCalls.length).toBe(3);
        expect(rpcCalls[0].fn).toBe('next_atelier_document_number');
        expect(rpcCalls[0].params).toEqual({ p_doc_type: 'quote', p_period_year: 2026 });

        // 2) Fail-closed estricto ante 42501 (client / anon): NUNCA hace fallback
        const deniedMockClient = {
            rpc: async () => ({
                data: null,
                error: {
                    code: '42501',
                    message: 'Acceso denegado: solo admin o diseñadora.',
                },
            }),
        };

        const deniedRes = await generateNextDocumentNumber('quote', {
            dbClient: deniedMockClient,
            allowLegacyFallbackOnMissingRpc: true,
        });
        expect(deniedRes.documentNumber).toBeNull();
        expect(deniedRes.source).toBe('error');
        expect(deniedRes.error).toContain('Acceso denegado');

        // 3) Fallback acotado EXCLUSIVAMENTE cuando la función RPC aún no existe (42883 / PGRST202)
        const missingRpcClient = {
            rpc: async () => ({
                data: null,
                error: {
                    code: 'PGRST202',
                    message: 'Could not find the function public.next_atelier_document_number',
                },
            }),
        };

        const fallbackRes = await generateNextDocumentNumber('project', {
            dbClient: missingRpcClient,
            periodYear: 2026,
            fallbackPrefix: 'PRJ',
        });
        expect(fallbackRes.error).toBeNull();
        expect(fallbackRes.source).toBe('legacy_fallback');
        expect(fallbackRes.documentNumber).toMatch(/^PRJ-2026-\d{4}$/);
    });

    test('S2B-UI-02: createQuote, createDirectProject y createProjectFromQuote invocan RPC y respetan fail-closed', async () => {
        const rpcHistory: { fn: string; params: Record<string, unknown> }[] = [];
        const insertedQuotes: Record<string, unknown>[] = [];
        const insertedProjects: Record<string, unknown>[] = [];
        const updatedQuotes: { id: string; payload: Record<string, unknown> }[] = [];

        const makeCommercialMock = (opts: {
            rpcResult: (docType: string) => { data: string | null; error: { code: string; message: string } | null };
            existingProject?: boolean;
        }) => ({
            rpc: async (fn: string, params: Record<string, unknown>) => {
                rpcHistory.push({ fn, params });
                return opts.rpcResult(String(params.p_doc_type));
            },
            from: (table: string) => {
                if (table === 'commercial_quotes') {
                    return {
                        insert: (payload: Record<string, unknown>) => {
                            insertedQuotes.push(payload);
                            return {
                                select: () => ({
                                    single: async () => ({
                                        data: {
                                            id: VALID_QUOTE_UUID,
                                            created_at: '2026-12-06T12:00:00Z',
                                            updated_at: '2026-12-06T12:00:00Z',
                                            ...payload,
                                        },
                                        error: null,
                                    }),
                                }),
                            };
                        },
                        update: (payload: Record<string, unknown>) => ({
                            eq: async (_col: string, val: string) => {
                                updatedQuotes.push({ id: val, payload });
                                return { data: null, error: null };
                            },
                        }),
                    };
                }
                if (table === 'atelier_projects') {
                    return {
                        select: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({
                                    data: opts.existingProject ? { id: 'existing-prj-1' } : null,
                                    error: null,
                                }),
                            }),
                        }),
                        insert: (payload: Record<string, unknown>) => {
                            insertedProjects.push(payload);
                            return {
                                select: () => ({
                                    single: async () => ({
                                        data: {
                                            id: '44444444-4444-4444-8444-444444444444',
                                            created_at: '2026-12-06T12:05:00Z',
                                            updated_at: '2026-12-06T12:05:00Z',
                                            ...payload,
                                        },
                                        error: null,
                                    }),
                                }),
                            };
                        },
                    };
                }
                return {
                    select: () => ({
                        eq: () => ({
                            maybeSingle: async () => ({ data: null, error: null }),
                        }),
                    }),
                    insert: async () => ({ data: null, error: null }),
                };
            },
        });

        // Caso A: RPC exitosa para cotización y proyectos
        const okClient = makeCommercialMock({
            rpcResult: (docType) => ({
                data: docType === 'quote' ? 'KC-2026-0007' : 'ATELIER-2026-0003',
                error: null,
            }),
        });

        const calc = calculateQuote(1000000, 500000, 0, 0, 50, 'COP');
        const quoteRes = await createQuote(
            {
                creation_id: VALID_CREATION_UUID,
                client_id_snapshot: VALID_CLIENT_UUID,
                client_name_snapshot: 'Clienta Mock Etapa 2B',
                creation_name_snapshot: 'Vestido de Gala Mock',
                calculation: calc,
                currency: 'COP',
                valid_until: '2026-12-21',
            },
            { dbClient: okClient },
        );

        expect(quoteRes.error).toBeNull();
        expect(quoteRes.data?.quote_number).toBe('KC-2026-0007');
        expect(insertedQuotes[0]?.quote_number).toBe('KC-2026-0007');

        const directPrjRes = await createDirectProject(
            VALID_CREATION_UUID,
            { priority: 'high' },
            { dbClient: okClient },
        );
        expect(directPrjRes.error).toBeNull();
        expect(directPrjRes.data?.project_code).toBe('ATELIER-2026-0003');
        expect(insertedProjects[0]?.project_number).toBe('ATELIER-2026-0003');

        const fromQuotePrjRes = await createProjectFromQuote(
            VALID_CREATION_UUID,
            VALID_QUOTE_UUID,
            { assigned_tailor: 'Taller Alta Costura' },
            { dbClient: okClient },
        );
        expect(fromQuotePrjRes.error).toBeNull();
        expect(fromQuotePrjRes.data?.project_code).toBe('ATELIER-2026-0003');
        expect(updatedQuotes).toEqual([{ id: VALID_QUOTE_UUID, payload: { status: 'accepted' } }]);

        // Caso B: Proyecto ya existente NO consume secuencia en la RPC
        const rpcCountBeforeDuplicate = rpcHistory.length;
        const dupClient = makeCommercialMock({
            existingProject: true,
            rpcResult: () => ({ data: 'SHOULD-NOT-RUN', error: null }),
        });
        const dupRes = await createDirectProject(VALID_CREATION_UUID, undefined, {
            dbClient: dupClient,
        });
        expect(dupRes.data).toBeNull();
        expect(dupRes.error).toContain('ya tiene un Proyecto');
        expect(rpcHistory.length).toBe(rpcCountBeforeDuplicate);

        // Caso C: Error 42501 aborta sin insertar filas
        const quotesBeforeDenied = insertedQuotes.length;
        const projectsBeforeDenied = insertedProjects.length;
        const deniedClient = makeCommercialMock({
            rpcResult: () => ({
                data: null,
                error: { code: '42501', message: 'Acceso denegado por RLS/RPC' },
            }),
        });
        const deniedQuote = await createQuote(
            {
                creation_id: VALID_CREATION_UUID,
                client_name_snapshot: 'Clienta Mock',
                creation_name_snapshot: 'Creación Mock',
                calculation: calc,
                currency: 'COP',
                valid_until: '2026-12-21',
            },
            { dbClient: deniedClient },
        );
        const deniedPrj = await createDirectProject(VALID_CREATION_UUID, undefined, {
            dbClient: deniedClient,
        });

        expect(deniedQuote.data).toBeNull();
        expect(deniedQuote.error).toContain('Acceso denegado');
        expect(deniedPrj.data).toBeNull();
        expect(deniedPrj.error).toContain('Acceso denegado');
        expect(insertedQuotes.length).toBe(quotesBeforeDenied);
        expect(insertedProjects.length).toBe(projectsBeforeDenied);
    });

    test('S2B-UI-03: Checklist C3 soporta hasta 15 ítems, renombrar, activar/desactivar, ordenar y protege client_satisfaction_confirmed', () => {
        let list = cloneDefaultDeliveryChecklistTemplate();
        expect(list.length).toBe(6);
        expect(validateDeliveryChecklistTemplate(list).isValid).toBe(true);

        // Agregar hasta llegar al tope exacto de 15 ítems
        for (let i = 7; i <= DELIVERY_CHECKLIST_MAX_ITEMS; i += 1) {
            const added = addChecklistTemplateItem(
                list,
                `Verificación artesanal de acabado número ${i}`,
            );
            expect(added.error).toBeNull();
            list = added.items;
        }
        expect(list.length).toBe(15);
        expect(validateDeliveryChecklistTemplate(list).isValid).toBe(true);

        // El ítem 16 debe rechazarse
        const sixteenth = addChecklistTemplateItem(list, 'Ítem número dieciséis excedente');
        expect(sixteenth.error).toContain('15');
        expect(sixteenth.items.length).toBe(15);

        // Renombrar y reordenar (subir/bajar re-indexa 1..N)
        const renamed = renameChecklistTemplateItem(
            list,
            'calce_general',
            'Calce anatómico final validado en atelier',
        );
        expect(renamed[0].label).toBe('Calce anatómico final validado en atelier');

        const movedDown = moveChecklistTemplateItem(renamed, 'calce_general', 'down');
        expect(movedDown[1].key).toBe('calce_general');
        expect(movedDown.map((i) => i.sort_order)).toEqual(
            movedDown.map((_, idx) => idx + 1),
        );

        const movedBackUp = moveChecklistTemplateItem(movedDown, 'calce_general', 'up');
        expect(movedBackUp[0].key).toBe('calce_general');

        // Desactivar ítems: permite desactivar mientras quede >= 1 activo; bloquea el último
        let smallList: DeliveryChecklistTemplateItem[] = [
            { key: 'calce_general', label: 'Calce impecable', active: true, sort_order: 1 },
            { key: 'empaque_perchas', label: 'Empaque de autor', active: true, sort_order: 2 },
        ];
        const toggledOne = toggleChecklistTemplateItemActive(smallList, 'empaque_perchas');
        expect(toggledOne.error).toBeNull();
        smallList = toggledOne.items;
        expect(getActiveDeliveryChecklistItems(smallList).map((i) => i.key)).toEqual([
            'calce_general',
        ]);

        const toggledLast = toggleChecklistTemplateItemActive(smallList, 'calce_general');
        expect(toggledLast.error).toContain('al menos 1 ítem activo');

        // No permite eliminar el único ítem activo
        const removeLastActive = removeChecklistTemplateItem(smallList, 'calce_general');
        expect(removeLastActive.error).toContain('único ítem activo');

        // Sí permite eliminar el ítem inactivo y re-indexar
        const removeInactive = removeChecklistTemplateItem(smallList, 'empaque_perchas');
        expect(removeInactive.error).toBeNull();
        expect(removeInactive.items.length).toBe(1);
        expect(removeInactive.items[0].sort_order).toBe(1);

        // Bloquea eliminar el último ítem restante
        const removeOnlyItem = removeChecklistTemplateItem(removeInactive.items, 'calce_general');
        expect(removeOnlyItem.error).toContain('al menos 1 ítem');

        // Protección absoluta de client_satisfaction_confirmed y notes
        const withReserved: DeliveryChecklistTemplateItem[] = [
            ...cloneDefaultDeliveryChecklistTemplate(),
            {
                key: 'client_satisfaction_confirmed',
                label: 'Intento de sobreescribir compuerta',
                active: true,
                sort_order: 7,
            },
        ];
        expect(validateDeliveryChecklistTemplate(withReserved).isValid).toBe(false);
        expect(validateDeliveryChecklistTemplate(withReserved).error).toContain(
            'client_satisfaction_confirmed',
        );

        // normalizeDeliveryChecklistTemplate depura claves reservadas automáticamente
        const sanitized = normalizeDeliveryChecklistTemplate(withReserved);
        expect(sanitized.some((i) => i.key === 'client_satisfaction_confirmed')).toBe(false);
        expect(sanitized.length).toBe(6);

        // buildInitialDeliveryChecklistState incluye activos y SIEMPRE fija client_satisfaction_confirmed=true
        const initialState = buildInitialDeliveryChecklistState(
            getActiveDeliveryChecklistItems(smallList),
        );
        expect(initialState).toEqual({
            client_satisfaction_confirmed: true,
            calce_general: true,
        });
    });

    test('S2B-UI-04: settingsService valida/persiste C2+C3, degrada 30→27→9 cols y mantiene 0 fuga en vista pública', async () => {
        // 1) Validaciones de prefijos y plantilla
        const badPrefix = validateSettings({
            ...DEFAULT_ATELIER_SETTINGS,
            quote_number_prefix: 'C',
            project_number_prefix: 'PRJ-BAD!',
        });
        expect(badPrefix.isValid).toBe(false);
        expect(badPrefix.errors.quote_number_prefix).toBeTruthy();
        expect(badPrefix.errors.project_number_prefix).toBeTruthy();

        const badChecklist = validateSettings({
            ...DEFAULT_ATELIER_SETTINGS,
            delivery_checklist_template: [],
        });
        expect(badChecklist.isValid).toBe(false);
        expect(badChecklist.errors.delivery_checklist_template).toBeTruthy();

        // 2) Dirty check detecta cambios en prefijos y checklist
        const baseline = {
            ...DEFAULT_ATELIER_SETTINGS,
            delivery_checklist_template: cloneDefaultDeliveryChecklistTemplate(),
        };
        expect(hasAtelierSettingsChanges(baseline, baseline)).toBe(false);
        expect(
            hasAtelierSettingsChanges({ ...baseline, quote_number_prefix: 'BKC' }, baseline),
        ).toBe(true);
        expect(
            hasAtelierSettingsChanges(
                {
                    ...baseline,
                    delivery_checklist_template: moveChecklistTemplateItem(
                        baseline.delivery_checklist_template,
                        'calce_general',
                        'down',
                    ),
                },
                baseline,
            ),
        ).toBe(true);

        // 3) Fallback escalonado en fetchAtelierSettings: 30 cols -> 27 cols (pre-Stage 2B)
        const stage1OnlySelects: string[] = [];
        const preStage2bClient = {
            from: () => ({
                select: (cols: string) => {
                    stage1OnlySelects.push(cols);
                    return {
                        eq: () => ({
                            maybeSingle: async () => {
                                if (cols.includes('quote_number_prefix')) {
                                    return {
                                        data: null,
                                        error: {
                                            code: '42703',
                                            message:
                                                'column atelier_settings.quote_number_prefix does not exist',
                                        },
                                    };
                                }
                                return {
                                    data: {
                                        ...DEFAULT_ATELIER_SETTINGS,
                                        commercial_name: 'Casa Real Etapa 1B',
                                        tax_id: '901.111.222-3',
                                    },
                                    error: null,
                                };
                            },
                        }),
                    };
                },
            }),
        };

        const fetchedFallback = await fetchAtelierSettings({ dbClient: preStage2bClient });
        expect(fetchedFallback.error).toBeNull();
        expect(fetchedFallback.schemaPendingMigration).toBe(true);
        expect(fetchedFallback.data.commercial_name).toBe('Casa Real Etapa 1B');
        expect(fetchedFallback.data.quote_number_prefix).toBe('COT');
        expect(fetchedFallback.data.project_number_prefix).toBe('PRJ');
        expect(fetchedFallback.data.delivery_checklist_template.length).toBe(6);
        expect(stage1OnlySelects.length).toBe(2);

        // 4) Persistencia mockeada en saveAtelierSettings (rol designer) + aviso claro si faltan columnas 2B
        const upsertPayloads: Record<string, unknown>[] = [];
        const makeSaveClient = (role: string, simulateMissing2bCol = false) => ({
            auth: {
                getUser: async () => ({ data: { user: { id: 'user-uuid-1' } }, error: null }),
            },
            from: (table: string) => {
                if (table === 'profiles') {
                    return {
                        select: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({ data: { role }, error: null }),
                            }),
                        }),
                    };
                }
                return {
                    upsert: (payload: Record<string, unknown>) => {
                        upsertPayloads.push(payload);
                        return {
                            select: () => ({
                                single: async () => {
                                    if (simulateMissing2bCol) {
                                        return {
                                            data: null,
                                            error: {
                                                code: '42703',
                                                message: 'column quote_number_prefix does not exist',
                                            },
                                        };
                                    }
                                    return { data: payload, error: null };
                                },
                            }),
                        };
                    },
                };
            },
        });

        const customTemplate = addChecklistTemplateItem(
            cloneDefaultDeliveryChecklistTemplate(),
            'Funda transpirable con iniciales bordadas',
        ).items;
        const saveOk = await saveAtelierSettings(
            {
                ...DEFAULT_ATELIER_SETTINGS,
                quote_number_prefix: 'bkc',
                project_number_prefix: 'tall',
                delivery_checklist_template: customTemplate,
            },
            undefined,
            { dbClient: makeSaveClient('designer', false) },
        );
        expect(saveOk.success).toBe(true);
        expect(saveOk.data?.quote_number_prefix).toBe('BKC');
        expect(saveOk.data?.project_number_prefix).toBe('TALL');
        expect(saveOk.data?.delivery_checklist_template.length).toBe(7);
        expect(upsertPayloads[0]?.quote_number_prefix).toBe('BKC');

        const savePreMigration = await saveAtelierSettings(
            { ...DEFAULT_ATELIER_SETTINGS, quote_number_prefix: 'BKC' },
            undefined,
            { dbClient: makeSaveClient('admin', true) },
        );
        expect(savePreMigration.success).toBe(false);
        expect(savePreMigration.error).toContain('Etapa 2B');

        const saveClientDenied = await saveAtelierSettings(DEFAULT_ATELIER_SETTINGS, undefined, {
            dbClient: makeSaveClient('client', false),
        });
        expect(saveClientDenied.success).toBe(false);
        expect(saveClientDenied.error).toContain('Acceso denegado');

        // 5) Cero fuga a proyección pública (16 columnas exactas)
        expect(STAGE2_ALL_ATELIER_SETTINGS_COLUMNS.length).toBe(30);
        expect(PUBLIC_ATELIER_SETTINGS_COLUMNS.length).toBe(16);
        const projected = projectPublicAtelierSettings(saveOk.data!);
        const sanitizedPub = sanitizePublicAtelierSettings(
            saveOk.data as unknown as Record<string, unknown>,
        );
        for (const pubObj of [projected, sanitizedPub]) {
            const keys = Object.keys(pubObj);
            expect(keys).not.toContain('quote_number_prefix');
            expect(keys).not.toContain('project_number_prefix');
            expect(keys).not.toContain('delivery_checklist_template');
            expect(keys.length).toBe(16);
        }
    });

    test('S2B-UI-05: Verificación estructural de AtelierSettingsEditor, DeliveryCeremonyModal, M06 y aislamiento M09', () => {
        const editorSrc = readWorkspaceFile('src/components/settings/AtelierSettingsEditor.tsx');
        const deliverySrc = readWorkspaceFile('src/components/fitting/DeliveryCeremonyModal.tsx');
        const fittingServiceSrc = readWorkspaceFile('src/services/fittingService.ts');

        // Editor de Configuración incluye controles C2 y C3 + compuerta inmutable
        expect(editorSrc).toContain('quote_number_prefix');
        expect(editorSrc).toContain('project_number_prefix');
        expect(editorSrc).toContain('formatDocumentNumberPreview');
        expect(editorSrc).toContain('DELIVERY_CHECKLIST_MAX_ITEMS');
        expect(editorSrc).toContain('handleAddChecklistItem');
        expect(editorSrc).toContain('handleRenameChecklistItem');
        expect(editorSrc).toContain('handleToggleChecklistItem');
        expect(editorSrc).toContain('handleMoveChecklistItem');
        expect(editorSrc).toContain('handleRemoveChecklistItem');
        expect(editorSrc).toContain('client_satisfaction_confirmed');

        // DeliveryCeremonyModal consume plantilla activa, conserva compuerta fija e intocable y firma M06
        expect(deliverySrc).toContain('useAtelierSettings');
        expect(deliverySrc).toContain('getActiveDeliveryChecklistItems');
        expect(deliverySrc).toContain('activeChecklistItems.map');
        expect(deliverySrc).toContain("if (!checklist.client_satisfaction_confirmed)");
        expect(deliverySrc).toContain('Plena satisfacción y conformidad expresa de la clienta (Obligatorio).');
        expect(deliverySrc).toContain('confirmCreationDelivery({');

        // Firma RPC M06 intacta en fittingService
        expect(fittingServiceSrc).toContain("rpc('confirm_creation_delivery_m06'");
        expect(DEFAULT_DELIVERY_CHECKLIST_TEMPLATE.length).toBe(6);

        // Aislamiento M09: cero menciones a delivery_checklist o next_atelier_document_number en app/(client)
        const clientPortalFiles = collectFilesRecursive('app/(client)');
        expect(clientPortalFiles.length).toBeGreaterThan(0);
        const { fsMod } = getWorkspaceHelpers();
        for (const filePath of clientPortalFiles) {
            const content = fsMod.readFileSync(filePath, 'utf8');
            expect(content).not.toContain('delivery_checklist');
            expect(content).not.toContain('next_atelier_document_number');
            expect(content).not.toContain('quote_number_prefix');
            expect(content).not.toContain('project_number_prefix');
        }
    });
});
