// ==============================================================================
// ATELIER DIGITAL — PRUEBAS UNITARIAS Y DE INTEGRACIÓN M04 / OBS-M04-01
// Archivo: src/utils/__tests__/designMoodboardService.test.ts
// ==============================================================================
// Valida en modo 100 % local y determinista (0 llamadas a Supabase remoto) que:
// - Ninguna tarjeta nueva en `moodboard_items` pueda insertarse con `moodboard_id = NULL`.
// - `ensureCreationMoodboard` y `addMoodboardItem` sean idempotentes ante llamadas
//   repetidas, importaciones desde Biblioteca de Autor y concurrencia (`23505`).
// - Los fallos al crear/resolver cabecera jamás generen tarjetas huérfanas (fail-closed).
// - Los fallos al insertar tarjeta reporten error limpio y permitan recuperación.
// - Tras `approveCreationMoodboard` / `reopenCreationMoodboard`, las tarjetas fijadas
//   antes de guardar la cabecera queden 100 % visibles en las vistas curadas M09 P2.
// ==============================================================================

import { expect, test } from '@playwright/test';
import {
    MOCK_UUID_PERSISTENCE_ERROR,
    addMoodboardItem,
    approveCreationMoodboard,
    ensureCreationMoodboard,
    fetchMoodboardByCreation,
    fetchMoodboardItems,
    importLibraryItemToCreation,
    isValidUuid,
    reopenCreationMoodboard,
    upsertCreationMoodboard,
} from '../../services/designService';
import { CreationMoodboard, DesignLibraryItem, MoodboardItem } from '../../types/design';
import {
    PORTAL_MOODBOARD_VISIBLE_ITEM_TYPES,
    PORTAL_MOODBOARD_VISIBLE_STATUSES,
    PortalCreationMoodboardView,
    PortalMoodboardItemType,
    PortalMoodboardItemView,
    PortalMoodboardVisibleStatus,
} from '../../types/portal';
import { groupPortalMoodboardData } from '../portalSketchesAndFabrics';

const CREATION_NEW_A = '10000000-0001-4000-8000-000000000001';
const CREATION_NEW_B = '10000000-0002-4000-8000-000000000002';
const CREATION_EXISTING = '10000000-0003-4000-8000-000000000003';
const CREATION_CONSECUTIVE = '10000000-0004-4000-8000-000000000004';
const CREATION_CONCURRENT = '10000000-0005-4000-8000-000000000005';
const CREATION_HEADER_FAIL = '10000000-0006-4000-8000-000000000006';
const CREATION_ITEM_FAIL = '10000000-0007-4000-8000-000000000007';
const CREATION_E2E_M09 = '10000000-0008-4000-8000-000000000008';
const CREATION_CROSS_A = '10000000-0009-4000-8000-000000000009';
const CREATION_CROSS_B = '10000000-0010-4000-8000-000000000010';
const LIBRARY_ITEM_UUID = '20000000-0001-4000-8000-000000000001';
const GHOST_MOODBOARD_UUID = '99999999-9999-4999-8999-999999999999';

interface MockDbError {
    message: string;
    code?: string;
}

interface MockDbResult<T> {
    data: T;
    error: MockDbError | null;
}

interface MockDbFaultConfig {
    failNextMoodboardSelect?: string | null;
    failNextMoodboardUpsert?: string | null;
    simulateConcurrentRace23505Once?: boolean;
    failNextItemInsert?: string | null;
}

interface MockDesignDb {
    client: {
        from: (table: string) => unknown;
    };
    moodboards: CreationMoodboard[];
    moodboardItems: MoodboardItem[];
    stats: {
        moodboardSelects: number;
        moodboardUpserts: number;
        itemInsertAttempts: number;
    };
    faults: MockDbFaultConfig;
    seedMoodboard: (row: CreationMoodboard) => void;
    projectPortalP2Views: (creationId: string) => {
        moodboards: PortalCreationMoodboardView[];
        items: PortalMoodboardItemView[];
    };
}

function makeUuid(prefixHex: string, seq: number): string {
    const suffix = String(seq).padStart(12, '0');
    return `${prefixHex}-0000-4000-8000-${suffix}`;
}

/**
 * Emula en memoria las tablas `creation_moodboards` (con restricción UNIQUE(creation_id))
 * y `moodboard_items`, además de la proyección SQL real de las vistas M09 P2
 * (`v_portal_creation_moodboards` y `v_portal_moodboard_items`).
 */
function createMockDesignDb(): MockDesignDb {
    const moodboards: CreationMoodboard[] = [];
    const moodboardItems: MoodboardItem[] = [];
    let moodboardSeq = 1;
    let itemSeq = 1;
    const stats = {
        moodboardSelects: 0,
        moodboardUpserts: 0,
        itemInsertAttempts: 0,
    };
    const faults: MockDbFaultConfig = {
        failNextMoodboardSelect: null,
        failNextMoodboardUpsert: null,
        simulateConcurrentRace23505Once: false,
        failNextItemInsert: null,
    };

    const from = (table: string) => {
        if (table === 'creation_moodboards') {
            return {
                select: (_columns?: string) => {
                    const filters: { col: string; val: unknown }[] = [];
                    const builder = {
                        eq: (col: string, val: unknown) => {
                            filters.push({ col, val });
                            return builder;
                        },
                        maybeSingle: async (): Promise<MockDbResult<CreationMoodboard | null>> => {
                            stats.moodboardSelects += 1;
                            if (faults.failNextMoodboardSelect) {
                                const message = faults.failNextMoodboardSelect;
                                faults.failNextMoodboardSelect = null;
                                return { data: null, error: { message } };
                            }
                            const found =
                                moodboards.find((row) =>
                                    filters.every(
                                        (f) =>
                                            (row as unknown as Record<string, unknown>)[f.col] ===
                                            f.val
                                    )
                                ) || null;
                            return { data: found ? { ...found } : null, error: null };
                        },
                    };
                    return builder;
                },
                upsert: (
                    payload: Partial<CreationMoodboard> & { creation_id: string },
                    _opts?: { onConflict?: string }
                ) => {
                    const executeUpsert = async (): Promise<
                        MockDbResult<CreationMoodboard | null>
                    > => {
                        stats.moodboardUpserts += 1;
                        if (faults.failNextMoodboardUpsert) {
                            const message = faults.failNextMoodboardUpsert;
                            faults.failNextMoodboardUpsert = null;
                            return { data: null, error: { message } };
                        }

                        const existingIdx = moodboards.findIndex(
                            (m) => m.creation_id === payload.creation_id
                        );

                        if (faults.simulateConcurrentRace23505Once && existingIdx === -1) {
                            faults.simulateConcurrentRace23505Once = false;
                            // Simula que otra transacción concurrente insertó la fila 1:1
                            // justo antes y este upsert recibió 23505 duplicate key.
                            const now = new Date().toISOString();
                            const winner: CreationMoodboard = {
                                id: makeUuid('aaaaaaaa', moodboardSeq++),
                                creation_id: payload.creation_id,
                                title: payload.title || 'Moodboard de Alta Costura',
                                theme_concept: payload.theme_concept ?? null,
                                silhouette_code: payload.silhouette_code ?? null,
                                neckline_code: payload.neckline_code ?? null,
                                sleeve_code: payload.sleeve_code ?? null,
                                color_palette: payload.color_palette || [],
                                artistic_notes: payload.artistic_notes ?? null,
                                status: payload.status || 'draft',
                                approved_at: payload.approved_at ?? null,
                                created_at: now,
                                updated_at: now,
                            };
                            moodboards.push(winner);
                            return {
                                data: null,
                                error: {
                                    code: '23505',
                                    message:
                                        'duplicate key value violates unique constraint "creation_moodboards_creation_id_key"',
                                },
                            };
                        }

                        const now = new Date().toISOString();
                        if (existingIdx >= 0) {
                            const updated: CreationMoodboard = {
                                ...moodboards[existingIdx],
                                title: payload.title ?? moodboards[existingIdx].title,
                                theme_concept:
                                    payload.theme_concept !== undefined
                                        ? payload.theme_concept
                                        : moodboards[existingIdx].theme_concept,
                                silhouette_code:
                                    payload.silhouette_code !== undefined
                                        ? payload.silhouette_code
                                        : moodboards[existingIdx].silhouette_code,
                                neckline_code:
                                    payload.neckline_code !== undefined
                                        ? payload.neckline_code
                                        : moodboards[existingIdx].neckline_code,
                                sleeve_code:
                                    payload.sleeve_code !== undefined
                                        ? payload.sleeve_code
                                        : moodboards[existingIdx].sleeve_code,
                                color_palette:
                                    payload.color_palette !== undefined
                                        ? payload.color_palette
                                        : moodboards[existingIdx].color_palette,
                                artistic_notes:
                                    payload.artistic_notes !== undefined
                                        ? payload.artistic_notes
                                        : moodboards[existingIdx].artistic_notes,
                                status: payload.status ?? moodboards[existingIdx].status,
                                approved_at:
                                    payload.approved_at !== undefined
                                        ? payload.approved_at
                                        : moodboards[existingIdx].approved_at,
                                updated_at: payload.updated_at || now,
                            };
                            moodboards[existingIdx] = updated;
                            return { data: { ...updated }, error: null };
                        }

                        const created: CreationMoodboard = {
                            id: makeUuid('aaaaaaaa', moodboardSeq++),
                            creation_id: payload.creation_id,
                            title: payload.title || 'Moodboard de Alta Costura',
                            theme_concept: payload.theme_concept ?? null,
                            silhouette_code: payload.silhouette_code ?? null,
                            neckline_code: payload.neckline_code ?? null,
                            sleeve_code: payload.sleeve_code ?? null,
                            color_palette: payload.color_palette || [],
                            artistic_notes: payload.artistic_notes ?? null,
                            status: payload.status || 'draft',
                            approved_at: payload.approved_at ?? null,
                            created_at: now,
                            updated_at: payload.updated_at || now,
                        };
                        moodboards.push(created);
                        return { data: { ...created }, error: null };
                    };

                    return {
                        select: () => ({
                            single: executeUpsert,
                        }),
                    };
                },
            };
        }

        if (table === 'moodboard_items') {
            return {
                select: (_columns?: string) => {
                    const filters: { col: string; val: unknown }[] = [];
                    const executeSelect = async (): Promise<MockDbResult<MoodboardItem[]>> => {
                        const rows = moodboardItems
                            .filter((row) =>
                                filters.every(
                                    (f) =>
                                        (row as unknown as Record<string, unknown>)[f.col] === f.val
                                )
                            )
                            .map((row) => ({ ...row }));
                        return { data: rows, error: null };
                    };
                    const builder: {
                        eq: (col: string, val: unknown) => typeof builder;
                        order: (_col: string, _opts?: { ascending?: boolean }) => typeof builder;
                        then: Promise<MockDbResult<MoodboardItem[]>>['then'];
                    } = {
                        eq: (col: string, val: unknown) => {
                            filters.push({ col, val });
                            return builder;
                        },
                        order: () => builder,
                        then: (onFulfilled, onRejected) =>
                            executeSelect().then(onFulfilled, onRejected),
                    };
                    return builder;
                },
                insert: (payload: Omit<MoodboardItem, 'id' | 'created_at' | 'updated_at'>) => {
                    const executeInsert = async (): Promise<MockDbResult<MoodboardItem | null>> => {
                        stats.itemInsertAttempts += 1;
                        if (faults.failNextItemInsert) {
                            const message = faults.failNextItemInsert;
                            faults.failNextItemInsert = null;
                            return { data: null, error: { message } };
                        }
                        const now = new Date().toISOString();
                        const inserted: MoodboardItem = {
                            id: makeUuid('bbbbbbbb', itemSeq++),
                            moodboard_id: payload.moodboard_id ?? null,
                            creation_id: payload.creation_id,
                            item_type: payload.item_type,
                            title: payload.title,
                            subtitle: payload.subtitle ?? null,
                            description: payload.description ?? null,
                            image_key: payload.image_key ?? null,
                            image_url: payload.image_url ?? null,
                            storage_path: payload.storage_path ?? null,
                            color_hex: payload.color_hex ?? null,
                            tags: payload.tags || [],
                            is_pinned: payload.is_pinned,
                            sort_order: payload.sort_order ?? 0,
                            library_item_id: payload.library_item_id ?? null,
                            metadata: payload.metadata || {},
                            created_at: now,
                            updated_at: now,
                        };
                        moodboardItems.push(inserted);
                        return { data: { ...inserted }, error: null };
                    };

                    return {
                        select: () => ({
                            single: executeInsert,
                        }),
                    };
                },
            };
        }

        throw new Error(`Unexpected table queried in offline M04 test mock: ${table}`);
    };

    /**
     * Proyección exacta de las vistas curadas SQL de Producción M09 P2:
     * - `v_portal_creation_moodboards`: status IN ('in_review', 'approved')
     * - `v_portal_moodboard_items`: INNER JOIN creation_moodboards cm
     *     ON cm.id = mi.moodboard_id AND cm.creation_id = mi.creation_id
     *     WHERE cm.status IN ('in_review', 'approved')
     *       AND mi.item_type <> 'editorial_note'
     */
    const projectPortalP2Views = (creationId: string) => {
        const visibleBoards = moodboards.filter(
            (cm) =>
                cm.creation_id === creationId &&
                (PORTAL_MOODBOARD_VISIBLE_STATUSES as readonly string[]).includes(cm.status)
        );
        const visibleBoardIds = new Set(visibleBoards.map((cm) => cm.id));

        const portalMoodboards: PortalCreationMoodboardView[] = visibleBoards.map((cm) => ({
            id: cm.id,
            creation_id: cm.creation_id,
            title: cm.title,
            theme_concept: cm.theme_concept ?? null,
            silhouette_code: cm.silhouette_code ?? null,
            neckline_code: cm.neckline_code ?? null,
            sleeve_code: cm.sleeve_code ?? null,
            color_palette: (cm.color_palette || []).map((sw) => ({
                id: sw.id,
                name: sw.name,
                hex: sw.hex,
                finish: sw.finish ?? null,
                role: sw.role ?? null,
            })),
            status: cm.status as PortalMoodboardVisibleStatus,
            approved_at: cm.approved_at ?? null,
            updated_at: cm.updated_at,
        }));

        const portalItems: PortalMoodboardItemView[] = moodboardItems
            .filter(
                (mi) =>
                    mi.creation_id === creationId &&
                    typeof mi.moodboard_id === 'string' &&
                    visibleBoardIds.has(mi.moodboard_id) &&
                    (PORTAL_MOODBOARD_VISIBLE_ITEM_TYPES as readonly string[]).includes(mi.item_type)
            )
            .map((mi) => ({
                id: mi.id,
                moodboard_id: mi.moodboard_id ?? null,
                creation_id: mi.creation_id,
                item_type: mi.item_type as PortalMoodboardItemType,
                title: mi.title,
                subtitle: mi.item_type === 'fabric_swatch' ? null : (mi.subtitle ?? null),
                description: mi.item_type === 'fabric_swatch' ? null : (mi.description ?? null),
                image_key: mi.image_key ?? null,
                has_storage_image: Boolean(mi.storage_path && mi.storage_path.trim().length > 0),
                color_hex: mi.color_hex ?? null,
                is_pinned: mi.is_pinned,
                sort_order: mi.sort_order,
                updated_at: mi.updated_at,
            }));

        return { moodboards: portalMoodboards, items: portalItems };
    };

    return {
        client: { from },
        moodboards,
        moodboardItems,
        stats,
        faults,
        seedMoodboard: (row: CreationMoodboard) => {
            moodboards.push({ ...row });
        },
        projectPortalP2Views,
    };
}

function makeSampleLibraryItem(): DesignLibraryItem {
    const now = new Date().toISOString();
    return {
        id: LIBRARY_ITEM_UUID,
        code: 'ARC-SIL-001',
        title: 'Silueta Corsé Reloj de Arena',
        subtitle: 'Archivo Histórico Atelier',
        category: 'silhouette',
        description: 'Estructura interna con ballenas finas y cintura esculpida.',
        image_key: 'dress',
        image_url: null,
        storage_path: 'design-library/arc-sil-001.jpg',
        accent_hex: '#C5A880',
        tags: ['corset', 'alta-costura'],
        compatible_garments: ['evening_gown', 'bridal_gown'],
        technical_notes: 'Reforzar línea de cintura con cinta grosgrain.',
        is_signature: true,
        is_active: true,
        created_at: now,
        updated_at: now,
    };
}

test.describe('OBS-M04-01 — Integridad moodboard_id en designService (M04 -> M09 P2)', () => {
    test('Caso 1: Creación sin moodboard previo crea cabecera antes de insertar tarjeta (moodboard_id null y "")', async () => {
        const db = createMockDesignDb();

        // Confirmamos estado inicial sin cabecera: fetchMoodboardByCreation devuelve id: ''
        const beforeA = await fetchMoodboardByCreation(CREATION_NEW_A, 'Vestido Alba', {
            dbClient: db.client,
        });
        expect(beforeA.error).toBeNull();
        expect(beforeA.data.id).toBe('');
        expect(db.moodboards.length).toBe(0);

        // Escenario A: moodboard_id: null
        const resA = await addMoodboardItem(
            {
                creation_id: CREATION_NEW_A,
                moodboard_id: null,
                item_type: 'sketch',
                title: 'Boceto Frontal Acuarela',
                storage_path: 'design-sketches/alba-frontal.jpg',
            },
            { dbClient: db.client }
        );

        expect(resA.error).toBeNull();
        expect(resA.data).not.toBeNull();
        expect(isValidUuid(resA.data?.moodboard_id)).toBe(true);
        expect(db.moodboards.filter((m) => m.creation_id === CREATION_NEW_A)).toHaveLength(1);
        expect(resA.data?.moodboard_id).toBe(db.moodboards[0].id);

        // Escenario B: moodboard_id: '' (como lo enviaba CreationMoodboardTab -> MoodboardItemModal)
        const resB = await addMoodboardItem(
            {
                creation_id: CREATION_NEW_B,
                moodboard_id: '',
                item_type: 'fabric_swatch',
                title: 'Mikado de Seda Marfil',
                storage_path: 'design-swatches/mikado-marfil.jpg',
            },
            { dbClient: db.client }
        );

        expect(resB.error).toBeNull();
        expect(resB.data).not.toBeNull();
        expect(isValidUuid(resB.data?.moodboard_id)).toBe(true);
        expect(db.moodboards.filter((m) => m.creation_id === CREATION_NEW_B)).toHaveLength(1);
        expect(resB.data?.moodboard_id).not.toBe(resA.data?.moodboard_id);

        // Cero tarjetas huérfanas
        expect(db.moodboardItems.filter((item) => !isValidUuid(item.moodboard_id))).toHaveLength(0);

        // Confirmación de lectura posterior de la cabecera persistida
        const afterA = await fetchMoodboardByCreation(CREATION_NEW_A, 'Vestido Alba', {
            dbClient: db.client,
        });
        expect(afterA.error).toBeNull();
        expect(afterA.data.id).toBe(resA.data?.moodboard_id);
    });

    test('Caso 2: Inserción cuando ya existe moodboard reutiliza el UUID y preserva estado/metadatos', async () => {
        const db = createMockDesignDb();
        const existingId = '33333333-3333-4333-8333-333333333333';
        const approvedAt = '2026-12-01T15:00:00.000Z';

        db.seedMoodboard({
            id: existingId,
            creation_id: CREATION_EXISTING,
            title: 'Colección Privada · Gala Marfil',
            theme_concept: 'Minimalismo escultural en seda',
            silhouette_code: 'evase_imperial',
            neckline_code: 'bateau_royal',
            sleeve_code: 'sleeveless_clean',
            color_palette: [
                {
                    id: 'sw-1',
                    name: 'Marfil Imperial',
                    hex: '#F6F2EA',
                    finish: 'satin',
                    role: 'primary',
                },
            ],
            artistic_notes: 'Nota interna privada del atelier',
            status: 'approved',
            approved_at: approvedAt,
            created_at: '2026-12-01T12:00:00.000Z',
            updated_at: approvedAt,
        });

        // 1) Pasando explícitamente el moodboard_id existente
        const item1 = await addMoodboardItem(
            {
                creation_id: CREATION_EXISTING,
                moodboard_id: existingId,
                item_type: 'sketch',
                title: 'Boceto Espalda',
            },
            { dbClient: db.client }
        );

        // 2) Omitiendo moodboard_id (ej. flujo que no conoce aún el ID en UI)
        const item2 = await addMoodboardItem(
            {
                creation_id: CREATION_EXISTING,
                item_type: 'detail_finish',
                title: 'Botones Forrados en Seda',
            },
            { dbClient: db.client }
        );

        expect(item1.error).toBeNull();
        expect(item2.error).toBeNull();
        expect(item1.data?.moodboard_id).toBe(existingId);
        expect(item2.data?.moodboard_id).toBe(existingId);

        // Cero upserts innecesarios, cero duplicados y preservación total de metadatos
        expect(db.stats.moodboardUpserts).toBe(0);
        expect(db.moodboards).toHaveLength(1);
        expect(db.moodboards[0].status).toBe('approved');
        expect(db.moodboards[0].title).toBe('Colección Privada · Gala Marfil');
        expect(db.moodboards[0].approved_at).toBe(approvedAt);
        expect(db.moodboards[0].color_palette).toHaveLength(1);
    });

    test('Caso 3: Múltiples tarjetas consecutivas, importación de Biblioteca y concurrencia sin cabeceras duplicadas', async () => {
        const db = createMockDesignDb();

        // 3a) Secuencial desde creación virgen + importación de Biblioteca de Autor
        const seq1 = await addMoodboardItem(
            {
                creation_id: CREATION_CONSECUTIVE,
                item_type: 'sketch',
                title: 'Boceto 1 · Silueta',
            },
            { dbClient: db.client }
        );
        const seq2 = await addMoodboardItem(
            {
                creation_id: CREATION_CONSECUTIVE,
                moodboard_id: '',
                item_type: 'fabric_swatch',
                title: 'Gazar de Seda Natural',
            },
            { dbClient: db.client }
        );
        const seq3 = await addMoodboardItem(
            {
                creation_id: CREATION_CONSECUTIVE,
                moodboard_id: seq1.data?.moodboard_id,
                item_type: 'color_inspiration',
                title: 'Luz de Atardecer Champagne',
            },
            { dbClient: db.client }
        );
        const libImported = await importLibraryItemToCreation(
            makeSampleLibraryItem(),
            CREATION_CONSECUTIVE,
            { dbClient: db.client }
        );

        expect(seq1.error).toBeNull();
        expect(seq2.error).toBeNull();
        expect(seq3.error).toBeNull();
        expect(libImported.error).toBeNull();

        const boardsConsecutive = db.moodboards.filter(
            (m) => m.creation_id === CREATION_CONSECUTIVE
        );
        expect(boardsConsecutive).toHaveLength(1);
        const expectedBoardId = boardsConsecutive[0].id;
        expect(isValidUuid(expectedBoardId)).toBe(true);

        const itemsConsecutive = db.moodboardItems.filter(
            (i) => i.creation_id === CREATION_CONSECUTIVE
        );
        expect(itemsConsecutive).toHaveLength(4);
        for (const item of itemsConsecutive) {
            expect(item.moodboard_id).toBe(expectedBoardId);
        }

        // 3b) Concurrencia real con simulación de colisión UNIQUE 23505 en primera escritura
        db.faults.simulateConcurrentRace23505Once = true;
        const concurrentResults = await Promise.all([
            addMoodboardItem(
                {
                    creation_id: CREATION_CONCURRENT,
                    item_type: 'sketch',
                    title: 'Boceto Concurrente A',
                },
                { dbClient: db.client }
            ),
            addMoodboardItem(
                {
                    creation_id: CREATION_CONCURRENT,
                    item_type: 'silhouette_ref',
                    title: 'Referencia Concurrente B',
                },
                { dbClient: db.client }
            ),
            addMoodboardItem(
                {
                    creation_id: CREATION_CONCURRENT,
                    item_type: 'detail_finish',
                    title: 'Detalle Concurrente C',
                },
                { dbClient: db.client }
            ),
        ]);

        for (const res of concurrentResults) {
            expect(res.error).toBeNull();
            expect(isValidUuid(res.data?.moodboard_id)).toBe(true);
        }

        const boardsConcurrent = db.moodboards.filter(
            (m) => m.creation_id === CREATION_CONCURRENT
        );
        expect(boardsConcurrent).toHaveLength(1);
        for (const res of concurrentResults) {
            expect(res.data?.moodboard_id).toBe(boardsConcurrent[0].id);
        }

        // Cero tarjetas huérfanas globales
        expect(db.moodboardItems.filter((item) => !isValidUuid(item.moodboard_id))).toHaveLength(0);
    });

    test('Caso 4: Error al crear o consultar la cabecera aborta antes de insertar (0 tarjetas huérfanas)', async () => {
        const db = createMockDesignDb();

        // 4a) Falla el upsert de cabecera
        db.faults.failNextMoodboardUpsert = 'RLS violation creating creation_moodboards header';
        const failUpsert = await addMoodboardItem(
            {
                creation_id: CREATION_HEADER_FAIL,
                moodboard_id: null,
                item_type: 'sketch',
                title: 'Boceto que NO debe quedar huérfano',
            },
            { dbClient: db.client }
        );

        expect(failUpsert.data).toBeNull();
        expect(failUpsert.error).toContain('RLS violation');
        expect(db.stats.itemInsertAttempts).toBe(0);
        expect(db.moodboardItems).toHaveLength(0);

        // 4b) Falla la consulta de cabecera al importar desde Biblioteca
        db.faults.failNextMoodboardSelect = 'Temporary connection timeout on creation_moodboards';
        const failImport = await importLibraryItemToCreation(
            makeSampleLibraryItem(),
            CREATION_HEADER_FAIL,
            { dbClient: db.client }
        );

        expect(failImport.data).toBeNull();
        expect(failImport.error).toContain('Temporary connection timeout');
        expect(db.stats.itemInsertAttempts).toBe(0);
        expect(db.moodboardItems).toHaveLength(0);

        // 4c) Reintento tras resolverse el fallo: crea cabecera + tarjeta correctamente
        const recovered = await addMoodboardItem(
            {
                creation_id: CREATION_HEADER_FAIL,
                item_type: 'sketch',
                title: 'Boceto Recuperado',
            },
            { dbClient: db.client }
        );

        expect(recovered.error).toBeNull();
        expect(isValidUuid(recovered.data?.moodboard_id)).toBe(true);
        expect(db.moodboards).toHaveLength(1);
        expect(db.moodboardItems).toHaveLength(1);
        expect(db.moodboardItems[0].moodboard_id).toBe(db.moodboards[0].id);
    });

    test('Caso 5: Error al insertar tarjeta informa claramente, conserva cabecera sin duplicar y permite recuperación', async () => {
        const db = createMockDesignDb();

        db.faults.failNextItemInsert = 'new row violates check constraint "moodboard_items_title"';
        const failed = await addMoodboardItem(
            {
                creation_id: CREATION_ITEM_FAIL,
                item_type: 'sketch',
                title: 'Boceto con fallo transitorio',
            },
            { dbClient: db.client }
        );

        expect(failed.data).toBeNull();
        expect(failed.error).toContain('moodboard_items_title');
        expect(db.moodboards).toHaveLength(1);
        const createdHeaderId = db.moodboards[0].id;
        expect(isValidUuid(createdHeaderId)).toBe(true);
        expect(db.moodboardItems).toHaveLength(0);

        // Recuperación inmediata: reutiliza la misma cabecera sin duplicarla
        const retried = await addMoodboardItem(
            {
                creation_id: CREATION_ITEM_FAIL,
                item_type: 'sketch',
                title: 'Boceto Recuperado Válido',
            },
            { dbClient: db.client }
        );

        expect(retried.error).toBeNull();
        expect(retried.data).not.toBeNull();
        expect(retried.data?.moodboard_id).toBe(createdHeaderId);
        expect(db.moodboards).toHaveLength(1);
        expect(db.moodboardItems).toHaveLength(1);
        expect(db.moodboardItems[0].moodboard_id).toBe(createdHeaderId);
    });

    test('Caso 6: Flujo completo M04 -> Aprobación -> Consulta M04 y visibilidad efectiva en M09 P2', async () => {
        const db = createMockDesignDb();
        const emittedEvents: { event_type: string; creation_id: string }[] = [];
        const mockRecordEvent = async (dto: {
            creation_id: string;
            event_type: string;
            title: string;
            description?: string;
        }) => {
            emittedEvents.push({ event_type: dto.event_type, creation_id: dto.creation_id });
            return { data: null, error: null };
        };

        // 1) Diseñadora fija tarjetas ANTES de haber guardado la cabecera manualmente
        const sketch = await addMoodboardItem(
            {
                creation_id: CREATION_E2E_M09,
                moodboard_id: '',
                item_type: 'sketch',
                title: 'Boceto Principal de Alta Costura',
                storage_path: 'design-sketches/vestido-gala-01.jpg',
            },
            { dbClient: db.client }
        );
        const swatch = await addMoodboardItem(
            {
                creation_id: CREATION_E2E_M09,
                moodboard_id: null,
                item_type: 'fabric_swatch',
                title: 'Crepé de Seda Natural',
                subtitle: 'Texto interno que M09 P2 omite en fabric_swatch',
                storage_path: 'design-swatches/crepe-seda.jpg',
            },
            { dbClient: db.client }
        );
        const editorialNote = await addMoodboardItem(
            {
                creation_id: CREATION_E2E_M09,
                item_type: 'editorial_note',
                title: 'Nota Interna de Costura (NO visible en M09)',
            },
            { dbClient: db.client }
        );
        const imported = await importLibraryItemToCreation(
            makeSampleLibraryItem(),
            CREATION_E2E_M09,
            { dbClient: db.client }
        );

        expect(sketch.error).toBeNull();
        expect(swatch.error).toBeNull();
        expect(editorialNote.error).toBeNull();
        expect(imported.error).toBeNull();

        // Mientras la cabecera sigue en 'draft', M09 P2 no expone nada
        const portalBeforeApproval = db.projectPortalP2Views(CREATION_E2E_M09);
        expect(portalBeforeApproval.moodboards).toHaveLength(0);
        expect(portalBeforeApproval.items).toHaveLength(0);

        // 2) Diseñadora aprueba el moodboard
        const approved = await approveCreationMoodboard(CREATION_E2E_M09, {
            dbClient: db.client,
            recordEventFn: mockRecordEvent as never,
        });

        expect(approved.error).toBeNull();
        expect(approved.data).not.toBeNull();
        expect(approved.data?.status).toBe('approved');
        expect(approved.data?.approved_at).toBeTruthy();
        expect(emittedEvents.some((e) => e.event_type === 'moodboard_approved')).toBe(true);

        // 3) Consulta M04: 1 sola cabecera y las 4 tarjetas vinculadas al mismo UUID
        expect(db.moodboards.filter((m) => m.creation_id === CREATION_E2E_M09)).toHaveLength(1);
        const fetchedItems = await fetchMoodboardItems(CREATION_E2E_M09, { dbClient: db.client });
        expect(fetchedItems.error).toBeNull();
        expect(fetchedItems.data).toHaveLength(4);
        for (const item of fetchedItems.data) {
            expect(item.moodboard_id).toBe(approved.data?.id);
        }

        // 4) Consulta M09 P2 (vistas curadas + agrupador real de UI M09 P2):
        // las 3 tarjetas elegibles son visibles y 0 quedan huérfanas; editorial_note sigue excluida.
        const portalAfterApproval = db.projectPortalP2Views(CREATION_E2E_M09);
        const groupedApproved = groupPortalMoodboardData(portalAfterApproval);

        expect(groupedApproved.totalMoodboards).toBe(1);
        expect(groupedApproved.totalItems).toBe(3);
        expect(groupedApproved.orphanItems).toHaveLength(0);
        expect(groupedApproved.groups[0].moodboard.id).toBe(approved.data?.id);
        expect(groupedApproved.groups[0].moodboard.status).toBe('approved');
        expect(groupedApproved.groups[0].items.map((i) => i.item_type).sort()).toEqual([
            'fabric_swatch',
            'silhouette_ref',
            'sketch',
        ]);

        // 5) Reapertura a `in_review`: mantiene 1 sola cabecera y visibilidad intacta en M09 P2
        const reopened = await reopenCreationMoodboard(CREATION_E2E_M09, {
            dbClient: db.client,
            recordEventFn: mockRecordEvent as never,
        });
        expect(reopened.error).toBeNull();
        expect(reopened.data?.id).toBe(approved.data?.id);
        expect(reopened.data?.status).toBe('in_review');

        const portalReopened = groupPortalMoodboardData(db.projectPortalP2Views(CREATION_E2E_M09));
        expect(portalReopened.totalMoodboards).toBe(1);
        expect(portalReopened.totalItems).toBe(3);
        expect(portalReopened.groups[0].moodboard.status).toBe('in_review');
    });

    test('Caso 7: moodboard_id ajeno o inexistente en DTO se corrige hacia la cabecera real de la creación', async () => {
        const db = createMockDesignDb();

        const headerA = await upsertCreationMoodboard(
            CREATION_CROSS_A,
            { title: 'Moodboard Creación A', status: 'in_review' },
            { dbClient: db.client }
        );
        const headerB = await upsertCreationMoodboard(
            CREATION_CROSS_B,
            { title: 'Moodboard Creación B', status: 'in_review' },
            { dbClient: db.client }
        );
        expect(headerA.data && headerB.data).toBeTruthy();

        // Intento con moodboard_id perteneciente a OTRA creación (B)
        const crossAttempt = await addMoodboardItem(
            {
                creation_id: CREATION_CROSS_A,
                moodboard_id: headerB.data?.id,
                item_type: 'sketch',
                title: 'Boceto A con moodboard_id ajeno en DTO',
            },
            { dbClient: db.client }
        );

        // Intento con UUID inexistente
        const ghostAttempt = await addMoodboardItem(
            {
                creation_id: CREATION_CROSS_A,
                moodboard_id: GHOST_MOODBOARD_UUID,
                item_type: 'detail_finish',
                title: 'Detalle A con moodboard_id fantasma',
            },
            { dbClient: db.client }
        );

        expect(crossAttempt.error).toBeNull();
        expect(ghostAttempt.error).toBeNull();
        expect(crossAttempt.data?.moodboard_id).toBe(headerA.data?.id);
        expect(ghostAttempt.data?.moodboard_id).toBe(headerA.data?.id);
        expect(crossAttempt.data?.moodboard_id).not.toBe(headerB.data?.id);
        expect(db.moodboards).toHaveLength(2);
    });

    test('Caso 8: Rechaza IDs de demostración (no UUID) sin tocar la base de datos', async () => {
        const db = createMockDesignDb();

        const ensuredDemo = await ensureCreationMoodboard('cr-sample-001', { dbClient: db.client });
        expect(ensuredDemo.data).toBeNull();
        expect(ensuredDemo.error).toBe(MOCK_UUID_PERSISTENCE_ERROR);

        const addedDemo = await addMoodboardItem(
            {
                creation_id: 'cr-sample-001',
                item_type: 'sketch',
                title: 'Demo',
            },
            { dbClient: db.client }
        );
        expect(addedDemo.data).toBeNull();
        expect(addedDemo.error).toBe(MOCK_UUID_PERSISTENCE_ERROR);

        const badMoodboardId = await addMoodboardItem(
            {
                creation_id: CREATION_NEW_A,
                moodboard_id: 'mb-not-a-uuid',
                item_type: 'sketch',
                title: 'Demo bad moodboard_id',
            },
            { dbClient: db.client }
        );
        expect(badMoodboardId.data).toBeNull();
        expect(badMoodboardId.error).toBe(MOCK_UUID_PERSISTENCE_ERROR);

        expect(db.stats.moodboardSelects).toBe(0);
        expect(db.stats.moodboardUpserts).toBe(0);
        expect(db.stats.itemInsertAttempts).toBe(0);
    });
});
