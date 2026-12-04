// ==============================================================================
// ATELIER DIGITAL — SUITE DE SEGURIDAD, INTEGRACIÓN Y RESPONSIVE M09 P2 (ACT-22)
// Archivo: src/utils/__tests__/portalP2SketchesAndFabrics.test.ts
// ==============================================================================
// Cubre íntegramente la matriz P2-T01 a P2-T10 (100 % local, 0 conexiones remotas):
// - P2-T01: Permisos positivos, vistas curadas, URL efímera (300s) y telemetría view_fabrics.
// - P2-T02: Deny-override en backend SQL, Edge Function y frontend.
// - P2-T03: Aislamiento estricto PILOT_A vs PILOT_B (vistas y portal-media-signer).
// - P2-T04: Payload manipulado (creation_id/entity_id ajenos, media_kind inválido,
//           parámetros inesperados bucket/storage_path/ttl, path traversal).
// - P2-T05: Bloqueo de Storage directo y ausencia de políticas storage.objects para portal.
// - P2-T06: Expiración TTL <= 600s y revocación inmediata de acceso/permisos.
// - P2-T07: Prevención de fuga (supplier_name, precios, stock, SKU, proposals, notes,
//           storage_path, image_url 365d, artistic_notes, editorial_note, MoodboardItemModal).
// - P2-T08: Manejo de errores (42501 sin enmascarar, 401, vacío honesto, PGRST205 aislado, 502).
// - P2-T09: Auditoría responsive real en Chromium (375x812, 768x1024, 1280x800, overflow=0).
// - P2-T10: Validación SQL PG 17, import graph aislado de app/(client) y contratos.
// ==============================================================================

import { expect, test } from '@playwright/test';
import React from 'react';
import { CreationDesignMoodboardSection } from '../../components/portalClient/CreationDesignMoodboardSection';
import { CreationFabricSelectionSection } from '../../components/portalClient/CreationFabricSelectionSection';
import { resolvePortalResponsiveMetrics } from '../../hooks/usePortalResponsive';
import {
    fetchPortalCreationMaterialsView,
    fetchPortalCreationMoodboardView,
    fetchPortalMoodboardItemsView,
    getPortalServiceOperatingMode,
    logPortalTelemetryEvent,
    requestPortalSignedMediaUrl,
    sanitizePortalCreationMaterialView,
    sanitizePortalCreationMoodboardView,
    sanitizePortalMoodboardItemView,
} from '../../services/portalService';
import {
    PORTAL_CANONICAL_VIEWS,
    PORTAL_TELEMETRY_EVENTS,
    PortalCreationMaterialView,
    PortalCreationMoodboardView,
    PortalMoodboardItemView,
} from '../../types/portal';
import {
    classifyPortalP2SectionState,
    deduplicatePortalCreationMaterials,
    groupPortalMoodboardData,
    isSignedMediaExpiredOrExpiringSoon,
} from '../portalSketchesAndFabrics';
import { formatGarmentTypeLabel } from '../portalFormatters';

const CLIENT_A = 'aaaaaaaa-0001-4000-8000-000000000001';
const CLIENT_B = 'aaaaaaaa-0002-4000-8000-000000000002';
const ACCESS_A = 'bbbbbbbb-0001-4000-8000-000000000001';
const ACCESS_B = 'bbbbbbbb-0002-4000-8000-000000000002';
const AUTH_A = 'cccccccc-0001-4000-8000-000000000001';
const AUTH_B = 'cccccccc-0002-4000-8000-000000000002';

const CREATION_A1 = '11111111-1111-4111-8111-111111111111';
const CREATION_A2_DENIED = '22222222-2222-4222-8222-222222222222';
const CREATION_B1 = '33333333-3333-4333-8333-333333333333';

const MB_A1 = '44444444-0001-4000-8000-000000000001';
const MB_A_DRAFT = '44444444-0002-4000-8000-000000000002';
const MB_B1 = '44444444-0003-4000-8000-000000000003';

const ITEM_A1_SKETCH = '55555555-0001-4000-8000-000000000001';
const ITEM_A1_SWATCH = '55555555-0002-4000-8000-000000000002';
const ITEM_A1_NOTE = '55555555-0003-4000-8000-000000000003';
const ITEM_A1_TRAVERSAL = '55555555-0004-4000-8000-000000000004';
const ITEM_A_DRAFT = '55555555-0005-4000-8000-000000000005';
const ITEM_B1_SKETCH = '55555555-0006-4000-8000-000000000006';

const MAT_SILK_A1 = '66666666-0001-4000-8000-000000000001';
const MAT_LACE_A1 = '66666666-0002-4000-8000-000000000002';
const MAT_UNLINKED = '66666666-0003-4000-8000-000000000003';
const MAT_B1 = '66666666-0004-4000-8000-000000000004';

const PROP_A1 = '77777777-0001-4000-8000-000000000001';
const PROP_A1_DRAFT = '77777777-0002-4000-8000-000000000002';
const PROP_B1 = '77777777-0003-4000-8000-000000000003';

interface NodeRuntimeHelpers {
    cwd: string;
    fs: {
        readFileSync: (p: string, enc: string) => string;
        readdirSync: (p: string, opts: { withFileTypes: true }) => {
            name: string;
            isDirectory: () => boolean;
        }[];
        existsSync: (p: string) => boolean;
        statSync: (p: string) => { isFile: () => boolean };
    };
    path: {
        resolve: (...parts: string[]) => string;
        join: (...parts: string[]) => string;
        dirname: (p: string) => string;
    };
    vm: {
        runInNewContext: (code: string, ctx: Record<string, unknown>) => unknown;
    };
    ts: {
        transpileModule: (
            src: string,
            opts: { compilerOptions: Record<string, unknown> }
        ) => { outputText: string };
    };
    renderToStaticMarkup: (el: React.ReactElement) => string;
}

function getNodeHelpers(): NodeRuntimeHelpers {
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
    const fs = proc.getBuiltinModule('fs') as NodeRuntimeHelpers['fs'];
    const path = proc.getBuiltinModule('path') as NodeRuntimeHelpers['path'];
    const vm = proc.getBuiltinModule('vm') as NodeRuntimeHelpers['vm'];
    const nodeModule = proc.getBuiltinModule('module') as {
        createRequire: (file: string) => (id: string) => unknown;
    };
    const req = nodeModule.createRequire(path.join(proc.cwd(), 'package.json'));
    const ts = req('typescript') as NodeRuntimeHelpers['ts'];
    const reactDomServer = req('react-dom/server') as {
        renderToStaticMarkup: (el: React.ReactElement) => string;
    };
    return {
        cwd: proc.cwd(),
        fs,
        path,
        vm,
        ts,
        renderToStaticMarkup: reactDomServer.renderToStaticMarkup,
    };
}

function loadCompiledPortalMediaSigner() {
    const { cwd, fs, path, vm, ts } = getNodeHelpers();
    const fnPath = path.resolve(cwd, 'supabase/functions/portal-media-signer/index.ts');
    const rawSource = fs.readFileSync(fnPath, 'utf8');
    const strippedSource = rawSource
        .replace(/import\s*\{\s*serve\s*\}\s*from\s*'https:\/\/deno\.land[^']+';/g, 'const serve = () => {};')
        .replace(
            /import\s*\{\s*createClient\s*\}\s*from\s*'https:\/\/esm\.sh[^']+';/g,
            'const createClient = () => null;'
        );

    const transpiled = ts.transpileModule(strippedSource, {
        compilerOptions: {
            module: 1, // CommonJS
            target: 9, // ES2022
            esModuleInterop: true,
        },
    });

    const mod = { exports: {} as Record<string, any> };
    const sandbox = {
        module: mod,
        exports: mod.exports,
        Request,
        Response,
        Date,
        Set,
        Map,
        Object,
        Array,
        JSON,
        Number,
        String,
        Boolean,
        console,
        Deno: undefined,
    };
    vm.runInNewContext(transpiled.outputText, sandbox);
    return mod.exports as {
        handlePortalMediaSignRequest: (
            req: Request,
            deps?: { supabaseAdmin: any; ttlSeconds?: number }
        ) => Promise<Response>;
        normalizeAndValidateStoragePath: (rawPath: unknown) => string | null;
        evaluateCreationPermissionWithDenyOverride: (
            permissions: any[],
            resource: 'creations' | 'sketches' | 'fabrics',
            creationId: string
        ) => boolean;
        DEFAULT_SIGNED_TTL_SECONDS: number;
        MAX_SIGNED_TTL_SECONDS: number;
    };
}

interface MockAdminState {
    accessRows: any[];
    creationRows: any[];
    permissionRows: any[];
    moodboardRows: any[];
    moodboardItemRows: any[];
    proposalRows: any[];
    proposalItemRows: any[];
    materialRows: any[];
    signedCalls: { bucket: string; path: string; ttl: number }[];
    storageShouldFail?: boolean;
}

function createMockEdgeState(): MockAdminState {
    return {
        accessRows: [
            { id: ACCESS_A, client_id: CLIENT_A, auth_user_id: AUTH_A, status: 'active' },
            { id: ACCESS_B, client_id: CLIENT_B, auth_user_id: AUTH_B, status: 'active' },
        ],
        creationRows: [
            { id: CREATION_A1, client_id: CLIENT_A },
            { id: CREATION_A2_DENIED, client_id: CLIENT_A },
            { id: CREATION_B1, client_id: CLIENT_B },
        ],
        permissionRows: [
            // Pilot A: CREATION_A1 tiene creations:view + sketches:view + fabrics:view
            { portal_access_id: ACCESS_A, creation_id: CREATION_A1, resource: 'creations', action: 'view', is_granted: true },
            { portal_access_id: ACCESS_A, creation_id: CREATION_A1, resource: 'sketches', action: 'view', is_granted: true },
            { portal_access_id: ACCESS_A, creation_id: CREATION_A1, resource: 'fabrics', action: 'view', is_granted: true },
            // CREATION_A2_DENIED tiene creations:view = true, pero deny-override en sketches/fabrics
            { portal_access_id: ACCESS_A, creation_id: CREATION_A2_DENIED, resource: 'creations', action: 'view', is_granted: true },
            { portal_access_id: ACCESS_A, creation_id: CREATION_A2_DENIED, resource: 'sketches', action: 'view', is_granted: false },
            { portal_access_id: ACCESS_A, creation_id: CREATION_A2_DENIED, resource: 'fabrics', action: 'view', is_granted: false },
            // Pilot B: CREATION_B1 completo
            { portal_access_id: ACCESS_B, creation_id: CREATION_B1, resource: 'creations', action: 'view', is_granted: true },
            { portal_access_id: ACCESS_B, creation_id: CREATION_B1, resource: 'sketches', action: 'view', is_granted: true },
            { portal_access_id: ACCESS_B, creation_id: CREATION_B1, resource: 'fabrics', action: 'view', is_granted: true },
        ],
        moodboardRows: [
            { id: MB_A1, creation_id: CREATION_A1, status: 'approved' },
            { id: MB_A_DRAFT, creation_id: CREATION_A1, status: 'draft' },
            { id: MB_B1, creation_id: CREATION_B1, status: 'in_review' },
        ],
        moodboardItemRows: [
            {
                id: ITEM_A1_SKETCH,
                moodboard_id: MB_A1,
                creation_id: CREATION_A1,
                item_type: 'sketch',
                storage_path: 'creations/a1/sketch_frontal.jpg',
                metadata: {},
            },
            {
                id: ITEM_A1_SWATCH,
                moodboard_id: MB_A1,
                creation_id: CREATION_A1,
                item_type: 'fabric_swatch',
                storage_path: null,
                metadata: { material_id: MAT_LACE_A1, supplier_name: 'PROVEEDOR SECRETO' },
            },
            {
                id: ITEM_A1_NOTE,
                moodboard_id: MB_A1,
                creation_id: CREATION_A1,
                item_type: 'editorial_note',
                storage_path: 'creations/a1/nota_interna.jpg',
                metadata: {},
            },
            {
                id: ITEM_A1_TRAVERSAL,
                moodboard_id: MB_A1,
                creation_id: CREATION_A1,
                item_type: 'sketch',
                storage_path: '../client-photos/secret.jpg',
                metadata: {},
            },
            {
                id: ITEM_A_DRAFT,
                moodboard_id: MB_A_DRAFT,
                creation_id: CREATION_A1,
                item_type: 'sketch',
                storage_path: 'creations/a1/draft_sketch.jpg',
                metadata: {},
            },
            {
                id: ITEM_B1_SKETCH,
                moodboard_id: MB_B1,
                creation_id: CREATION_B1,
                item_type: 'sketch',
                storage_path: 'creations/b1/sketch_b.jpg',
                metadata: {},
            },
        ],
        proposalRows: [
            { id: PROP_A1, creation_id: CREATION_A1, status: 'approved' },
            { id: PROP_A1_DRAFT, creation_id: CREATION_A1, status: 'draft' },
            { id: PROP_B1, creation_id: CREATION_B1, status: 'submitted' },
        ],
        proposalItemRows: [
            { id: '90000001-0001-4000-8000-000000000001', proposal_id: PROP_A1, item_type: 'material', material_id: MAT_SILK_A1 },
            { id: '90000002-0001-4000-8000-000000000002', proposal_id: PROP_A1_DRAFT, item_type: 'material', material_id: MAT_UNLINKED },
            { id: '90000003-0001-4000-8000-000000000003', proposal_id: PROP_B1, item_type: 'material', material_id: MAT_B1 },
        ],
        materialRows: [
            { id: MAT_SILK_A1, is_active: true, storage_path: `materials/${MAT_SILK_A1}/mikado.jpg` },
            { id: MAT_LACE_A1, is_active: true, storage_path: `materials/${MAT_LACE_A1}/chantilly.jpg` },
            { id: MAT_UNLINKED, is_active: true, storage_path: `materials/${MAT_UNLINKED}/secret_draft.jpg` },
            { id: MAT_B1, is_active: true, storage_path: `materials/${MAT_B1}/velvet_b.jpg` },
        ],
        signedCalls: [],
        storageShouldFail: false,
    };
}

function buildSupabaseAdminMock(state: MockAdminState) {
    const tables: Record<string, any[]> = {
        client_portal_access: state.accessRows,
        creations: state.creationRows,
        client_portal_permissions: state.permissionRows,
        creation_moodboards: state.moodboardRows,
        moodboard_items: state.moodboardItemRows,
        creation_proposals: state.proposalRows,
        creation_proposal_items: state.proposalItemRows,
        atelier_materials: state.materialRows,
    };

    const queryBuilder = (tableName: string) => {
        const filters: ((row: any) => boolean)[] = [];
        const api: Record<string, any> = {
            select: () => api,
            eq: (col: string, val: unknown) => {
                filters.push((row) => String(row[col] ?? '').toLowerCase() === String(val ?? '').toLowerCase());
                return api;
            },
            in: (col: string, vals: unknown[]) => {
                const set = new Set(vals.map((v) => String(v ?? '').toLowerCase()));
                filters.push((row) => set.has(String(row[col] ?? '').toLowerCase()));
                return api;
            },
            maybeSingle: async () => {
                const matched = (tables[tableName] || []).filter((r) => filters.every((f) => f(r)));
                return { data: matched[0] ?? null, error: null };
            },
            then: (resolve: (val: { data: any[]; error: null }) => void) => {
                const matched = (tables[tableName] || []).filter((r) => filters.every((f) => f(r)));
                resolve({ data: matched, error: null });
            },
        };
        return api;
    };

    return {
        auth: {
            getUser: async (jwt: string) => {
                if (jwt === 'jwt-pilot-a') return { data: { user: { id: AUTH_A } }, error: null };
                if (jwt === 'jwt-pilot-b') return { data: { user: { id: AUTH_B } }, error: null };
                return { data: { user: null }, error: { message: 'Invalid JWT' } };
            },
        },
        from: (table: string) => queryBuilder(table),
        storage: {
            from: (bucket: string) => ({
                createSignedUrl: async (storagePath: string, ttl: number) => {
                    if (state.storageShouldFail) {
                        return { data: null, error: { message: 'Storage backend down' } };
                    }
                    state.signedCalls.push({ bucket, path: storagePath, ttl });
                    return {
                        data: {
                            signedUrl: `https://example.supabase.co/storage/v1/object/sign/${bucket}/${storagePath}?token=ephemeral_${ttl}`,
                        },
                        error: null,
                    };
                },
            }),
        },
    };
}

function makeOrderChain(result: { data: unknown; error: unknown }) {
    const chain: Record<string, any> = {
        eq: () => chain,
        order: () => chain,
        then: (resolve: (v: { data: unknown; error: unknown }) => void) => resolve(result),
    };
    return chain;
}

test.describe('M09 P2 (P2-T01 a P2-T08) — Seguridad Backend, Edge Function y Sanitización', () => {
    test('P2-T01: Permisos positivos, vistas curadas, TTL 300s/no-store y telemetría view_fabrics', async () => {
        const signer = loadCompiledPortalMediaSigner();
        const state = createMockEdgeState();
        const supabaseAdmin = buildSupabaseAdminMock(state);

        // 1. Vistas curadas P2 (readers con whitelist exacta y aislamiento)
        const mockViewDb = {
            from: (viewName: string) => ({
                select: () => {
                    if (viewName === PORTAL_CANONICAL_VIEWS.creationMoodboards) {
                        return makeOrderChain({
                            data: [
                                {
                                    id: MB_A1,
                                    creation_id: CREATION_A1,
                                    title: 'Aura Filarmónica',
                                    theme_concept: 'Seda marfil con arquitectura corset',
                                    silhouette_code: 'hourglass_corset',
                                    neckline_code: 'sweetheart_deep',
                                    sleeve_code: 'sleeveless_clean',
                                    color_palette: [
                                        { id: 'sw1', name: 'Marfil Mikado', hex: '#F7F2E7', finish: 'silk_sheen', role: 'primary' },
                                    ],
                                    status: 'approved',
                                    approved_at: '2026-11-20T12:00:00Z',
                                    updated_at: '2026-11-21T10:00:00Z',
                                    artistic_notes: 'NOTA SECRETA NO PROYECTAR',
                                },
                            ],
                            error: null,
                        });
                    }
                    if (viewName === PORTAL_CANONICAL_VIEWS.moodboardItems) {
                        return makeOrderChain({
                            data: [
                                {
                                    id: ITEM_A1_SKETCH,
                                    moodboard_id: MB_A1,
                                    creation_id: CREATION_A1,
                                    item_type: 'sketch',
                                    title: 'Boceto Frontal Gala',
                                    subtitle: 'Línea imperial al bies',
                                    description: 'Trazo de escote ilusión',
                                    image_key: 'dress',
                                    has_storage_image: true,
                                    color_hex: '#F7F2E7',
                                    is_pinned: true,
                                    sort_order: 1,
                                    updated_at: '2026-11-21T10:00:00Z',
                                },
                            ],
                            error: null,
                        });
                    }
                    if (viewName === PORTAL_CANONICAL_VIEWS.creationMaterials) {
                        return makeOrderChain({
                            data: [
                                {
                                    creation_id: CREATION_A1,
                                    material_id: MAT_SILK_A1,
                                    source_kind: 'proposal',
                                    display_order: 1,
                                    material_name: 'Seda Mikado Italiana',
                                    category: 'fabric',
                                    composition: '100% Seda Natural',
                                    color_name: 'Marfil Real',
                                    color_code: '#F7F2E7',
                                    width_cm: 145,
                                    weight_gsm: 220,
                                    drape_profile: 'structured',
                                    care_instructions: 'Limpieza en seco especializada',
                                    has_storage_image: true,
                                },
                                {
                                    creation_id: CREATION_A1,
                                    material_id: MAT_SILK_A1, // Duplicado que D3 debe deduplicar
                                    source_kind: 'moodboard',
                                    display_order: 2,
                                    material_name: 'Seda Mikado Italiana',
                                    category: 'fabric',
                                    composition: '100% Seda Natural',
                                    color_name: 'Marfil Real',
                                    color_code: '#F7F2E7',
                                    width_cm: 145,
                                    weight_gsm: 220,
                                    drape_profile: 'structured',
                                    care_instructions: 'Limpieza en seco especializada',
                                    has_storage_image: true,
                                },
                            ],
                            error: null,
                        });
                    }
                    return makeOrderChain({ data: [], error: null });
                },
            }),
        };

        const mbRes = await fetchPortalCreationMoodboardView({
            dbClient: mockViewDb,
            creationId: CREATION_A1,
            allowedCreationIds: [CREATION_A1],
        });
        expect(mbRes.ok).toBe(true);
        expect(mbRes.data).toHaveLength(1);
        expect((mbRes.data[0] as any).artistic_notes).toBeUndefined();

        const itemRes = await fetchPortalMoodboardItemsView({
            dbClient: mockViewDb,
            creationId: CREATION_A1,
            allowedCreationIds: [CREATION_A1],
        });
        expect(itemRes.ok).toBe(true);
        expect(itemRes.data).toHaveLength(1);

        const matRes = await fetchPortalCreationMaterialsView({
            dbClient: mockViewDb,
            creationId: CREATION_A1,
            allowedCreationIds: [CREATION_A1],
        });
        expect(matRes.ok).toBe(true);
        // D3: deduplicado por (creation_id, material_id) y source_kind combinado a 'both'
        expect(matRes.data).toHaveLength(1);
        expect(matRes.data[0].source_kind).toBe('both');

        // 2. Edge Function portal-media-signer (TTL = 300s y Cache-Control: no-store)
        const sketchHttpRes = await signer.handlePortalMediaSignRequest(
            new Request('https://local.edge/portal-media-signer', {
                method: 'POST',
                headers: {
                    Authorization: 'Bearer jwt-pilot-a',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    creation_id: CREATION_A1,
                    media_kind: 'moodboard_item',
                    entity_id: ITEM_A1_SKETCH,
                }),
            }),
            { supabaseAdmin }
        );
        expect(sketchHttpRes.status).toBe(200);
        expect(sketchHttpRes.headers.get('cache-control')).toContain('no-store');
        const sketchJson = await sketchHttpRes.json();
        expect(sketchJson.ttlSeconds).toBe(300);
        expect(sketchJson.signedUrl).toContain('design-assets/creations/a1/sketch_frontal.jpg');

        const matHttpRes = await signer.handlePortalMediaSignRequest(
            new Request('https://local.edge/portal-media-signer', {
                method: 'POST',
                headers: {
                    Authorization: 'Bearer jwt-pilot-a',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    creation_id: CREATION_A1,
                    media_kind: 'material_swatch',
                    entity_id: MAT_SILK_A1,
                }),
            }),
            { supabaseAdmin }
        );
        expect(matHttpRes.status).toBe(200);
        const matJson = await matHttpRes.json();
        expect(matJson.ttlSeconds).toBe(300);
        expect(matJson.signedUrl).toContain(`commercial-assets/materials/${MAT_SILK_A1}/mikado.jpg`);

        // Límite duro de TTL <= 600s aun si se pasara configuración mayor
        const clampedRes = await signer.handlePortalMediaSignRequest(
            new Request('https://local.edge/portal-media-signer', {
                method: 'POST',
                headers: { Authorization: 'Bearer jwt-pilot-a' },
                body: JSON.stringify({
                    creation_id: CREATION_A1,
                    media_kind: 'moodboard_item',
                    entity_id: ITEM_A1_SKETCH,
                }),
            }),
            { supabaseAdmin, ttlSeconds: 3600 }
        );
        const clampedJson = await clampedRes.json();
        expect(clampedJson.ttlSeconds).toBe(600);

        // 3. Telemetría view_fabrics autorizada en PORTAL_TELEMETRY_EVENTS y logPortalTelemetryEvent
        expect(PORTAL_TELEMETRY_EVENTS).toContain('view_fabrics');
        const loggedEvents: string[] = [];
        const telemetryRes = await logPortalTelemetryEvent(
            'view_fabrics',
            { creation_id: CREATION_A1, source: 'creation_detail' },
            {
                dbClient: {
                    rpc: async (fn: string, args: { p_event_type: string }) => {
                        if (fn === 'log_portal_event') loggedEvents.push(args.p_event_type);
                        return { error: null };
                    },
                },
            }
        );
        expect(telemetryRes.ok).toBe(true);
        expect(loggedEvents).toEqual(['view_fabrics']);
    });

    test('P2-T02 y P2-T03: Deny-override prevalece y aislamiento estricto PILOT_A vs PILOT_B', async () => {
        const signer = loadCompiledPortalMediaSigner();
        const state = createMockEdgeState();
        // Incluso si existiera fila global engañosa en memoria, deny-override en CREATION_A2_DENIED debe bloquear
        state.permissionRows.push(
            { portal_access_id: ACCESS_A, creation_id: null, resource: 'sketches', action: 'view', is_granted: true },
            { portal_access_id: ACCESS_A, creation_id: CREATION_A2_DENIED, resource: 'sketches', action: 'view', is_granted: true },
            { portal_access_id: ACCESS_A, creation_id: CREATION_A2_DENIED, resource: 'sketches', action: 'view', is_granted: false }
        );
        const supabaseAdmin = buildSupabaseAdminMock(state);

        // P2-T02: Deny-override en sketches & fabrics de CREATION_A2_DENIED
        for (const reqPayload of [
            { creation_id: CREATION_A2_DENIED, media_kind: 'moodboard_item', entity_id: ITEM_A1_SKETCH },
            { creation_id: CREATION_A2_DENIED, media_kind: 'material_swatch', entity_id: MAT_SILK_A1 },
        ]) {
            const res = await signer.handlePortalMediaSignRequest(
                new Request('https://local.edge/portal-media-signer', {
                    method: 'POST',
                    headers: { Authorization: 'Bearer jwt-pilot-a' },
                    body: JSON.stringify(reqPayload),
                }),
                { supabaseAdmin }
            );
            expect(res.status).toBe(403);
        }

        // P2-T03: PILOT_A intentando leer recursos de PILOT_B y viceversa
        const crossAtoB = await signer.handlePortalMediaSignRequest(
            new Request('https://local.edge/portal-media-signer', {
                method: 'POST',
                headers: { Authorization: 'Bearer jwt-pilot-a' },
                body: JSON.stringify({
                    creation_id: CREATION_B1,
                    media_kind: 'moodboard_item',
                    entity_id: ITEM_B1_SKETCH,
                }),
            }),
            { supabaseAdmin }
        );
        expect(crossAtoB.status).toBe(403);

        const crossBtoA = await signer.handlePortalMediaSignRequest(
            new Request('https://local.edge/portal-media-signer', {
                method: 'POST',
                headers: { Authorization: 'Bearer jwt-pilot-b' },
                body: JSON.stringify({
                    creation_id: CREATION_A1,
                    media_kind: 'material_swatch',
                    entity_id: MAT_SILK_A1,
                }),
            }),
            { supabaseAdmin }
        );
        expect(crossBtoA.status).toBe(403);
        expect(state.signedCalls).toHaveLength(0);
    });

    test('P2-T04 y P2-T05: Rechazo de payload manipulado, traversal y Storage sin acceso directo', async () => {
        const signer = loadCompiledPortalMediaSigner();
        const state = createMockEdgeState();
        const supabaseAdmin = buildSupabaseAdminMock(state);

        const manipulatedPayloads = [
            // Parámetros inesperados / inyección de bucket, storage_path o ttl
            { creation_id: CREATION_A1, media_kind: 'moodboard_item', entity_id: ITEM_A1_SKETCH, bucket: 'client-photos' },
            { creation_id: CREATION_A1, media_kind: 'moodboard_item', entity_id: ITEM_A1_SKETCH, storage_path: '../secret.jpg' },
            { creation_id: CREATION_A1, media_kind: 'moodboard_item', entity_id: ITEM_A1_SKETCH, ttlSeconds: 9999999 },
            // media_kind inválido o intento de leer client-photos
            { creation_id: CREATION_A1, media_kind: 'client_photo', entity_id: ITEM_A1_SKETCH },
            { creation_id: CREATION_A1, media_kind: 'commercial_asset', entity_id: ITEM_A1_SKETCH },
            // UUIDs inválidos
            { creation_id: '../invalid', media_kind: 'moodboard_item', entity_id: ITEM_A1_SKETCH },
            { creation_id: CREATION_A1, media_kind: 'moodboard_item', entity_id: 'not-a-uuid' },
        ];

        for (const payload of manipulatedPayloads) {
            const res = await signer.handlePortalMediaSignRequest(
                new Request('https://local.edge/portal-media-signer', {
                    method: 'POST',
                    headers: { Authorization: 'Bearer jwt-pilot-a' },
                    body: JSON.stringify(payload),
                }),
                { supabaseAdmin }
            );
            expect(res.status).toBe(400);
        }

        // entity_id ajeno, recurso en borrador, editorial_note o material de propuesta draft
        for (const unlinkedPayload of [
            { creation_id: CREATION_A1, media_kind: 'moodboard_item', entity_id: ITEM_B1_SKETCH },
            { creation_id: CREATION_A1, media_kind: 'moodboard_item', entity_id: ITEM_A_DRAFT },
            { creation_id: CREATION_A1, media_kind: 'moodboard_item', entity_id: ITEM_A1_NOTE },
            { creation_id: CREATION_A1, media_kind: 'moodboard_item', entity_id: ITEM_A1_TRAVERSAL },
            { creation_id: CREATION_A1, media_kind: 'material_swatch', entity_id: MAT_UNLINKED },
        ]) {
            const res = await signer.handlePortalMediaSignRequest(
                new Request('https://local.edge/portal-media-signer', {
                    method: 'POST',
                    headers: { Authorization: 'Bearer jwt-pilot-a' },
                    body: JSON.stringify(unlinkedPayload),
                }),
                { supabaseAdmin }
            );
            expect(res.status).toBe(404);
        }

        // Validación directa de normalizeAndValidateStoragePath contra ataques traversal/SSR
        expect(signer.normalizeAndValidateStoragePath('../client-photos/a.jpg')).toBeNull();
        expect(signer.normalizeAndValidateStoragePath('/etc/passwd')).toBeNull();
        expect(signer.normalizeAndValidateStoragePath('https://evil.test/x.jpg')).toBeNull();
        expect(signer.normalizeAndValidateStoragePath('creations\\a\\b.jpg')).toBeNull();
        expect(signer.normalizeAndValidateStoragePath('creations/%2e%2e/b.jpg')).toBeNull();
        expect(state.signedCalls).toHaveLength(0);

        // P2-T05: verificar en migración SQL que jamás abre storage.objects al portal
        const { cwd, fs, path } = getNodeHelpers();
        const sqlPath = path.resolve(
            cwd,
            'supabase/migrations/20261201040000_m09_p2_sketches_fabrics_portal.sql'
        );
        const sqlContent = fs.readFileSync(sqlPath, 'utf8');
        expect(sqlContent).not.toMatch(/ON\s+storage\.objects/i);
        expect(sqlContent).not.toContain('client-photos');
    });

    test('P2-T06: Expiración de URLs efímeras y revocación inmediata de acceso/permisos', async () => {
        const signer = loadCompiledPortalMediaSigner();
        const state = createMockEdgeState();
        const supabaseAdmin = buildSupabaseAdminMock(state);

        // 1. Control de expiración efímera (ventana de 20s antes del vencimiento)
        const now = new Date('2026-11-30T20:00:00Z').getTime();
        expect(isSignedMediaExpiredOrExpiringSoon('2026-11-30T20:05:00Z', now)).toBe(false);
        expect(isSignedMediaExpiredOrExpiringSoon('2026-11-30T20:00:15Z', now)).toBe(true);
        expect(isSignedMediaExpiredOrExpiringSoon('2026-11-30T19:59:59Z', now)).toBe(true);
        expect(isSignedMediaExpiredOrExpiringSoon(null, now)).toBe(true);

        // 2. Revocación inmediata de acceso client_portal_access -> status = 'revoked'
        state.accessRows[0].status = 'revoked';
        const revokedRes = await signer.handlePortalMediaSignRequest(
            new Request('https://local.edge/portal-media-signer', {
                method: 'POST',
                headers: { Authorization: 'Bearer jwt-pilot-a' },
                body: JSON.stringify({
                    creation_id: CREATION_A1,
                    media_kind: 'moodboard_item',
                    entity_id: ITEM_A1_SKETCH,
                }),
            }),
            { supabaseAdmin }
        );
        expect(revokedRes.status).toBe(403);
        expect(state.signedCalls).toHaveLength(0);
    });

    test('P2-T07: Prevención de fuga comercial/interna y sanitización MoodboardItemModal', () => {
        const { cwd, fs, path } = getNodeHelpers();

        // 1. Sanitizadores de portalService descartan columnas sensibles y textos de fabric_swatch
        const dirtyMoodboard = sanitizePortalCreationMoodboardView({
            id: MB_A1,
            creation_id: CREATION_A1,
            title: 'Aura',
            theme_concept: 'Concepto público',
            silhouette_code: 'hourglass_corset',
            neckline_code: null,
            sleeve_code: null,
            color_palette: [],
            status: 'approved',
            approved_at: null,
            updated_at: '2026-11-30T10:00:00Z',
            artistic_notes: 'SECRETO INTERNO',
            created_by: AUTH_A,
        }) as unknown as Record<string, unknown>;
        expect(dirtyMoodboard.artistic_notes).toBeUndefined();
        expect(dirtyMoodboard.created_by).toBeUndefined();

        // draft/archived excluidos en sanitizer
        expect(
            sanitizePortalCreationMoodboardView({
                ...dirtyMoodboard,
                status: 'draft',
            })
        ).toBeNull();
        expect(
            sanitizePortalCreationMoodboardView({
                ...dirtyMoodboard,
                status: 'archived',
            })
        ).toBeNull();

        // editorial_note excluido y fabric_swatch con subtitle/description suprimidos (D2 + D4)
        expect(
            sanitizePortalMoodboardItemView({
                id: ITEM_A1_NOTE,
                moodboard_id: MB_A1,
                creation_id: CREATION_A1,
                item_type: 'editorial_note',
                title: 'Nota privada',
                updated_at: '2026-11-30T10:00:00Z',
            })
        ).toBeNull();

        const sanitizedSwatch = sanitizePortalMoodboardItemView({
            id: ITEM_A1_SWATCH,
            moodboard_id: MB_A1,
            creation_id: CREATION_A1,
            item_type: 'fabric_swatch',
            title: 'Seda Mikado',
            subtitle: 'PROVEEDOR SECRETO · 100% Seda',
            description: 'Nota confidencial de compra',
            image_key: 'dress',
            has_storage_image: false,
            image_url: 'https://leaky-365d-url.supabase.co/sign/abc',
            storage_path: 'moodboards/secret.jpg',
            tags: ['PROVEEDOR SECRETO'],
            metadata: { supplier_name: 'PROVEEDOR SECRETO' },
            library_item_id: '88888888-0001-4000-8000-000000000001',
            is_pinned: true,
            sort_order: 1,
            updated_at: '2026-11-30T10:00:00Z',
        }) as unknown as Record<string, unknown>;

        expect(sanitizedSwatch).not.toBeNull();
        expect(sanitizedSwatch.subtitle).toBeNull();
        expect(sanitizedSwatch.description).toBeNull();
        expect(sanitizedSwatch.image_url).toBeUndefined();
        expect(sanitizedSwatch.storage_path).toBeUndefined();
        expect(sanitizedSwatch.tags).toBeUndefined();
        expect(sanitizedSwatch.metadata).toBeUndefined();
        expect(sanitizedSwatch.library_item_id).toBeUndefined();

        const sanitizedMaterial = sanitizePortalCreationMaterialView({
            creation_id: CREATION_A1,
            material_id: MAT_SILK_A1,
            source_kind: 'both',
            display_order: 1,
            material_name: 'Seda Mikado',
            category: 'fabric',
            composition: '100% Seda',
            color_name: 'Marfil',
            color_code: '#F7F2E7',
            width_cm: 145,
            weight_gsm: 220,
            drape_profile: 'structured',
            care_instructions: 'Solo seco',
            has_storage_image: true,
            unit_price_cop: 480000,
            unit_price_usd: 120,
            supplier_name: 'PROVEEDOR SECRETO',
            sku_code: 'SKU-INT-99',
            current_stock: 15,
            notes: 'MARGEN 40%',
            storage_path: 'commercial-assets/secret.jpg',
            photo_url: 'https://leaky',
        }) as unknown as Record<string, unknown>;

        for (const forbidden of [
            'unit_price_cop',
            'unit_price_usd',
            'supplier_name',
            'sku_code',
            'current_stock',
            'notes',
            'storage_path',
            'photo_url',
        ]) {
            expect(sanitizedMaterial[forbidden]).toBeUndefined();
        }

        // 2. MoodboardItemModal.tsx corregido (D4)
        const modalSource = fs.readFileSync(
            path.resolve(cwd, 'src/components/design/MoodboardItemModal.tsx'),
            'utf8'
        );
        expect(modalSource).not.toContain('mat.supplier_name');
        expect(modalSource).not.toContain('mat.notes');
        expect(modalSource).not.toContain('metadata.supplier_name = linkedMaterial.supplier_name');
    });

    test('P2-T08: Manejo honesto de errores (42501, 401, vacío, PGRST205 aislado y 502)', async () => {
        const signer = loadCompiledPortalMediaSigner();
        const state = createMockEdgeState();
        state.storageShouldFail = true;
        const supabaseAdmin = buildSupabaseAdminMock(state);

        // 401 sin JWT
        const noAuthRes = await signer.handlePortalMediaSignRequest(
            new Request('https://local.edge/portal-media-signer', {
                method: 'POST',
                body: JSON.stringify({
                    creation_id: CREATION_A1,
                    media_kind: 'moodboard_item',
                    entity_id: ITEM_A1_SKETCH,
                }),
            }),
            { supabaseAdmin }
        );
        expect(noAuthRes.status).toBe(401);

        // 502 ante fallo de Storage
        const storageFailRes = await signer.handlePortalMediaSignRequest(
            new Request('https://local.edge/portal-media-signer', {
                method: 'POST',
                headers: { Authorization: 'Bearer jwt-pilot-a' },
                body: JSON.stringify({
                    creation_id: CREATION_A1,
                    media_kind: 'moodboard_item',
                    entity_id: ITEM_A1_SKETCH,
                }),
            }),
            { supabaseAdmin }
        );
        expect(storageFailRes.status).toBe(502);

        // 42501 jamás se oculta ni se vuelve empty; PGRST205 no activa MODO DEMO global
        const modeBefore = getPortalServiceOperatingMode().postgrestDemoMode;
        const pgrstClient = {
            from: () => ({
                select: () =>
                    makeOrderChain({
                        data: null,
                        error: { code: 'PGRST205', message: 'view not found in schema cache' },
                    }),
            }),
        };
        const pgrstRes = await fetchPortalCreationMaterialsView({ dbClient: pgrstClient });
        expect(pgrstRes.status).toBe('backend_unavailable');
        expect(getPortalServiceOperatingMode().postgrestDemoMode).toBe(modeBefore);
        expect(classifyPortalP2SectionState(pgrstRes, false)).toBe('view_unavailable');

        // Diferenciación H-05 (D1.5): fallo transitorio de red ("Failed to fetch" o 502)
        // jamás se clasifica como view_unavailable sino como recoverable_error con REINTENTAR.
        const networkFailClient = {
            from: () => ({
                select: () =>
                    makeOrderChain({
                        data: null,
                        error: { message: 'TypeError: Failed to fetch' },
                    }),
            }),
        };
        const networkFailRes = await fetchPortalCreationMaterialsView({
            dbClient: networkFailClient,
        });
        expect(classifyPortalP2SectionState(networkFailRes, false)).toBe('recoverable_error');
        expect(
            classifyPortalP2SectionState(
                {
                    ok: false,
                    status: 'backend_unavailable',
                    data: [],
                    environment: 'production',
                    errorCode: '502',
                    errorMessage: 'Bad Gateway',
                },
                false
            )
        ).toBe('recoverable_error');
        expect(
            classifyPortalP2SectionState(
                {
                    ok: false,
                    status: 'backend_unavailable',
                    data: [],
                    environment: 'production',
                    errorCode: '42P01',
                    errorMessage: 'relation public.v_portal_creation_materials does not exist',
                },
                false
            )
        ).toBe('view_unavailable');

        const deniedClient = {
            from: () => ({
                select: () =>
                    makeOrderChain({
                        data: null,
                        error: { code: '42501', message: 'permission denied' },
                    }),
            }),
        };
        const deniedRes = await fetchPortalCreationMoodboardView({ dbClient: deniedClient });
        expect(deniedRes.status).toBe('unauthorized');
        expect(classifyPortalP2SectionState(deniedRes, false)).toBe('unauthorized');

        // Edge Function 404 NOT_FOUND de gateway -> backend_unavailable (sin romper P1/P3/P5)
        const edgeNotDeployedRes = await requestPortalSignedMediaUrl(
            {
                creationId: CREATION_A1,
                mediaKind: 'moodboard_item',
                entityId: ITEM_A1_SKETCH,
            },
            {
                invokeFn: async () => ({
                    data: null,
                    error: {
                        name: 'FunctionsHttpError',
                        status: 404,
                        body: { code: 'NOT_FOUND', message: 'Requested function was not found' },
                    },
                }),
            }
        );
        expect(edgeNotDeployedRes.ok).toBe(false);
        expect(edgeNotDeployedRes.status).toBe('backend_unavailable');
    });
});

test.describe('M09 P2 (P2-T09 y P2-T10) — Auditoría Responsive Chromium, SQL PG 17 e Import Graph', () => {
    test('P2-T09: Renderizado y auditoría geométrica responsive Chromium (375x812, 768x1024, 1280x800)', async ({
        page,
    }) => {
        const { renderToStaticMarkup } = getNodeHelpers();

        const boards: PortalCreationMoodboardView[] = [
            {
                id: MB_A1,
                creation_id: CREATION_A1,
                title: 'Gala Filarmónica · Marfil & Oro',
                theme_concept: 'Corsetería arquitectónica en seda Mikado con tul ilusión.',
                silhouette_code: 'hourglass_corset',
                neckline_code: 'sweetheart_deep',
                sleeve_code: 'sleeveless_clean',
                color_palette: [
                    { id: 'c1', name: 'Marfil Mikado', hex: '#F7F2E7', finish: 'silk_sheen', role: 'primary' },
                    { id: 'c2', name: 'Oro Viejo', hex: '#C5A880', finish: 'metallic', role: 'embroidery' },
                ],
                status: 'approved',
                approved_at: '2026-11-25T15:00:00Z',
                updated_at: '2026-11-26T10:00:00Z',
            },
        ];

        const items: PortalMoodboardItemView[] = [
            {
                id: ITEM_A1_SKETCH,
                moodboard_id: MB_A1,
                creation_id: CREATION_A1,
                item_type: 'sketch',
                title: 'Boceto Principal de Corsé',
                subtitle: 'Línea escultural al bies',
                description: 'Detalle de ballenas internas y escote corazón.',
                image_key: 'corset',
                has_storage_image: false,
                color_hex: '#F7F2E7',
                is_pinned: true,
                sort_order: 1,
                updated_at: '2026-11-26T10:00:00Z',
            },
            {
                id: ITEM_A1_SWATCH,
                moodboard_id: MB_A1,
                creation_id: CREATION_A1,
                item_type: 'fabric_swatch',
                title: 'Seda Mikado Italiana',
                subtitle: null,
                description: null,
                image_key: null,
                has_storage_image: false,
                color_hex: '#C5A880',
                is_pinned: true,
                sort_order: 2,
                updated_at: '2026-11-26T10:00:00Z',
            },
        ];

        const materials: PortalCreationMaterialView[] = [
            {
                creation_id: CREATION_A1,
                material_id: MAT_SILK_A1,
                source_kind: 'both',
                display_order: 1,
                material_name: 'Seda Mikado de Autor',
                category: 'fabric',
                composition: '100% Seda Natural',
                color_name: 'Marfil Ópalo',
                color_code: '#F7F2E7',
                width_cm: 145,
                weight_gsm: 220,
                drape_profile: 'structured',
                care_instructions: 'Limpieza en seco especializada By Katherine Carroll.',
                has_storage_image: false,
            },
        ];

        // Validar helper de agrupación y deduplicación
        const grouped = groupPortalMoodboardData({ moodboards: boards, items });
        expect(grouped.totalMoodboards).toBe(1);
        expect(grouped.totalItems).toBe(2);
        expect(deduplicatePortalCreationMaterials(materials)).toHaveLength(1);

        const viewports = [
            { label: 'mobile', width: 375, height: 812 },
            { label: 'tablet', width: 768, height: 1024 },
            { label: 'desktop', width: 1280, height: 800 },
        ];

        for (const vp of viewports) {
            const metrics = resolvePortalResponsiveMetrics(vp.width, vp.height);
            await page.setViewportSize({ width: vp.width, height: vp.height });

            const sketchesHtml = renderToStaticMarkup(
                React.createElement(CreationDesignMoodboardSection, {
                    moodboardsResult: {
                        ok: true,
                        status: 'ok',
                        data: boards,
                        environment: 'production',
                    },
                    itemsResult: {
                        ok: true,
                        status: 'ok',
                        data: items,
                        environment: 'production',
                    },
                    responsive: metrics,
                })
            );

            const fabricsHtml = renderToStaticMarkup(
                React.createElement(CreationFabricSelectionSection, {
                    materialsResult: {
                        ok: true,
                        status: 'ok',
                        data: materials,
                        environment: 'production',
                    },
                    responsive: metrics,
                })
            );

            const fullHtml = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; overflow-x: hidden; background: #F8F2E9; }
  .shell { max-width: ${metrics.contentMaxWidth}px; padding: 16px ${metrics.horizontalPadding}px; box-sizing: border-box; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
</style>
</head>
<body>
  <div class="shell">${sketchesHtml}${fabricsHtml}</div>
</body>
</html>`;

            await page.setContent(fullHtml, { waitUntil: 'domcontentloaded' });

            const audit = await page.evaluate((viewportWidth) => {
                const docOverflow =
                    document.documentElement.scrollWidth > viewportWidth ||
                    document.body.scrollWidth > viewportWidth;
                let overflowCount = 0;
                for (const el of Array.from(document.querySelectorAll('body *'))) {
                    const rect = el.getBoundingClientRect();
                    if (rect.right > viewportWidth + 1 || rect.left < -1) {
                        overflowCount += 1;
                    }
                }
                return { docOverflow, overflowCount, text: document.body.innerText };
            }, vp.width);

            expect(audit.docOverflow, `Overflow documental en ${vp.label}`).toBe(false);
            expect(audit.overflowCount, `Elementos desbordados en ${vp.label}`).toBe(0);
            expect(audit.text).toContain('Gala Filarmónica · Marfil & Oro');
            expect(audit.text).toContain('Boceto Principal de Corsé');
            expect(audit.text).toContain('Seda Mikado de Autor');
            expect(audit.text).toContain('100% Seda Natural');
            expect(audit.text).not.toContain('PROVEEDOR SECRETO');
            expect(audit.text).not.toContain('design-assets');
            expect(audit.text).not.toContain('commercial-assets');
            // D6: Cero acciones P4/P7 en UI
            expect(audit.text).not.toContain('Aprobar boceto');
            expect(audit.text).not.toContain('Descargar');
        }
    });

    test('P2-T10: Auditoría estática SQL PG 17 y aislamiento del grafo de imports desde app/(client)', () => {
        const { cwd, fs, path } = getNodeHelpers();

        // 1. Auditoría SQL PG 17 sobre migración M09 P2
        const sql = fs
            .readFileSync(
                path.resolve(cwd, 'supabase/migrations/20261201040000_m09_p2_sketches_fabrics_portal.sql'),
                'utf8'
            )
            .replace(/\r\n/g, '\n');
        expect(sql).toContain('security_barrier = true, security_invoker = false');
        expect(sql).toContain('OWNER TO atelier_portal_reader');
        expect(sql).toContain('REVOKE CREATE ON SCHEMA public FROM atelier_portal_reader');
        expect(sql).toContain('GRANT SELECT ON\n    public.v_portal_creation_moodboards,\n    public.v_portal_moodboard_items,\n    public.v_portal_creation_materials\nTO authenticated');
        expect(sql).not.toMatch(/GRANT\s+USAGE\s+ON\s+SCHEMA\s+auth\s+TO\s+atelier_portal_reader/i);
        expect(sql).not.toMatch(/portal_owns_creation\s*\(/i);
        expect(sql).toContain("'view_fabrics'");

        // 2. Auditoría de grafo de imports partiendo de app/(client)
        const visited = new Set<string>();
        const queue: string[] = [];

        const clientRoot = path.resolve(cwd, 'app/(client)');
        for (const entry of fs.readdirSync(clientRoot, { withFileTypes: true })) {
            const full = path.join(clientRoot, entry.name);
            if (entry.isDirectory()) {
                for (const sub of fs.readdirSync(full, { withFileTypes: true })) {
                    if (!sub.isDirectory() && /\.(ts|tsx)$/.test(sub.name)) {
                        queue.push(path.join(full, sub.name));
                    }
                }
            } else if (/\.(ts|tsx)$/.test(entry.name)) {
                queue.push(full);
            }
        }

        const resolveImportTarget = (fromFile: string, spec: string): string | null => {
            if (!spec.startsWith('.')) return null;
            const base = path.resolve(path.dirname(fromFile), spec);
            const candidates = [
                `${base}.ts`,
                `${base}.tsx`,
                path.join(base, 'index.ts'),
                path.join(base, 'index.tsx'),
                base,
            ];
            for (const c of candidates) {
                if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
            }
            return null;
        };

        const forbiddenPatterns = [
            'designService',
            'commercialService',
            'designMockData',
            'MoodboardItemModal',
            'MaterialFormModal',
            'xlsx',
            'agendaExportService',
        ];

        while (queue.length > 0) {
            const current = queue.shift()!;
            if (visited.has(current)) continue;
            visited.add(current);
            const src = fs.readFileSync(current, 'utf8');

            const importRegex = /(?:from|import)\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/g;
            let match: RegExpExecArray | null;
            while ((match = importRegex.exec(src)) !== null) {
                const spec = match[1] || match[2] || '';
                for (const bad of forbiddenPatterns) {
                    expect(spec, `Import prohibido "${bad}" detectado en ${current}`).not.toContain(
                        bad
                    );
                }
                const resolved = resolveImportTarget(current, spec);
                if (resolved && !visited.has(resolved)) {
                    queue.push(resolved);
                }
            }

            // Cero uso directo de supabase.storage dentro de los módulos del portal cliente
            expect(src, `supabase.storage prohibido en ${current}`).not.toMatch(
                /supabase\.storage|\.storage\.from\(/
            );
        }

        expect(visited.size).toBeGreaterThanOrEqual(15);
    });

    test('DEF-PILOT-02: traduce garment_type técnico (evening_gown) a etiqueta editorial de alta costura', () => {
        expect(formatGarmentTypeLabel('evening_gown')).toBe('Vestido de Gala / Noche');
        expect(formatGarmentTypeLabel('bridal_gown')).toBe('Vestido de Novia');
        expect(formatGarmentTypeLabel('corset')).toBe('Corsé de Alta Costura');
        expect(formatGarmentTypeLabel('Vestido largo de noche')).toBe('Vestido largo de noche');
        expect(formatGarmentTypeLabel(null)).toBe('');
    });
});
