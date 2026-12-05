// ==============================================================================
// ATELIER DIGITAL — SUITE DE VALIDACIÓN ETAPA 1B (CENTRO DE CONFIGURACIÓN)
// Archivo: src/utils/__tests__/stage1AtelierSettings.test.ts
// ==============================================================================
// Valida de forma determinista y sin escrituras en Producción:
//   - Conciliación definitiva de columnas (9 existentes + 18 nuevas = 27 total; 16 públicas / 11 privadas)
//   - Auditoría estática de la migración SQL (aditiva, RLS is_admin_or_designer, vista 16 cols, bucket brand-assets)
//   - Lectura y edición de las 3 secciones por 'admin' y 'designer' (D4)
//   - Rechazo fail-closed para 'client' y usuarios no autenticados
//   - Conservación de datos existentes (fallback 9 columnas legadas)
//   - Validación de logo D1 (PNG/JPG/WEBP <= 2 MB, bloqueo SVG y path traversal)
//   - Separación estricta público/privado (D2 sin address, D3 sin tax_id en vista pública ni M09)
//   - NIT condicional en PDF A4 cuando existe y omisión limpia cuando está vacío (D3)
//   - Mi Perfil (D5: solo full_name/phone del usuario actual, sin cambio de contraseña, Auth intacto)
//   - Gobernanza D4 (usuarios/roles/SMTP solo admin), D6 (6 métodos solo lectura), C15 intacto y M09/M03 sin regresiones
// ==============================================================================

import { test, expect } from '@playwright/test';

import {
    ALL_ATELIER_SETTINGS_COLUMNS,
    BRAND_ASSETS_BUCKET,
    BRAND_LOGO_ALLOWED_MIME_TYPES,
    BRAND_LOGO_MAX_BYTES,
    LEGACY_ATELIER_SETTINGS_COLUMNS,
    NEW_STAGE1_ATELIER_SETTINGS_COLUMNS,
    PRIVATE_ATELIER_SETTINGS_COLUMNS,
    PUBLIC_ATELIER_SETTINGS_COLUMNS,
    REFERENCE_PAYMENT_METHODS,
} from '../../types/settings';
import {
    DEFAULT_ATELIER_SETTINGS,
    DEFAULT_PUBLIC_ATELIER_SETTINGS,
    fetchAtelierSettings,
    fetchPublicAtelierSettings,
    hasAtelierSettingsChanges,
    mergeAtelierSettingsWithDefaults,
    projectPublicAtelierSettings,
    sanitizePublicAtelierSettings,
    saveAtelierSettings,
    validateSettings,
} from '../../services/settingsService';
import {
    buildSafeBrandAssetPath,
    removeBrandLogo,
    uploadBrandLogo,
    validateBrandLogoFile,
} from '../../services/brandLogoService';
import {
    updateMyProfile,
    validateSelfProfileInput,
} from '../../services/profileSelfService';
import {
    buildInstagramUrl,
    buildLiveFormatPreview,
    formatAtelierCurrency,
    formatAtelierDate,
    formatAtelierNumber,
    formatAtelierPublicLocation,
    formatQuoteHeaderTaxId,
    isSafeBrandStoragePath,
    normalizeInstagramHandle,
    resolveBrandAssetPublicUrl,
} from '../atelierFormatters';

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
        resolve: (...parts: string[]) => string;
    };
    return fsMod.readFileSync(pathMod.resolve(proc.cwd(), relativePath), 'utf8');
}

interface MockDbOptions {
    userId?: string | null;
    role?: 'admin' | 'designer' | 'client' | null;
    settingsRow?: Record<string, unknown> | null;
    publicViewRow?: Record<string, unknown> | null;
    simulateMissingNewColumns?: boolean;
    storageUploadError?: string | null;
}

function createMockSupabaseClient(opts: MockDbOptions) {
    const state = {
        lastSelectTable: '' as string,
        lastSelectColumns: '' as string,
        upserts: [] as { table: string; payload: Record<string, unknown> }[],
        profileUpdates: [] as { id: string; payload: Record<string, unknown> }[],
        storageUploads: [] as { bucket: string; path: string; contentType?: string }[],
        storageRemovals: [] as { bucket: string; paths: string[] }[],
    };

    const client = {
        auth: {
            getUser: async () => ({
                data: {
                    user: opts.userId ? { id: opts.userId } : null,
                },
                error: opts.userId ? null : { message: 'No active session' },
            }),
        },
        from: (table: string) => {
            if (table === 'profiles') {
                return {
                    select: (_cols: string) => ({
                        eq: (_col: string, _val: string) => ({
                            maybeSingle: async () => ({
                                data: opts.role ? { role: opts.role } : null,
                                error: null,
                            }),
                        }),
                    }),
                    update: (payload: Record<string, unknown>) => ({
                        eq: (_col: string, idVal: string) => {
                            state.profileUpdates.push({ id: idVal, payload });
                            return {
                                select: (_cols: string) => ({
                                    single: async () => ({
                                        data: {
                                            id: idVal,
                                            full_name: payload.full_name,
                                            phone: payload.phone,
                                        },
                                        error: null,
                                    }),
                                }),
                            };
                        },
                    }),
                };
            }

            if (table === 'v_atelier_public_settings') {
                return {
                    select: (cols: string) => {
                        state.lastSelectTable = table;
                        state.lastSelectColumns = cols;
                        return {
                            limit: (_n: number) => ({
                                maybeSingle: async () => ({
                                    data: opts.publicViewRow ?? null,
                                    error: null,
                                }),
                            }),
                        };
                    },
                };
            }

            if (table === 'atelier_settings') {
                return {
                    select: (cols: string) => {
                        state.lastSelectTable = table;
                        state.lastSelectColumns = cols;
                        return {
                            eq: (_col: string, _val: unknown) => ({
                                maybeSingle: async () => {
                                    if (
                                        opts.simulateMissingNewColumns &&
                                        cols.includes('tax_id')
                                    ) {
                                        return {
                                            data: null,
                                            error: {
                                                code: '42703',
                                                message:
                                                    'column atelier_settings.tax_id does not exist',
                                            },
                                        };
                                    }
                                    return {
                                        data: opts.settingsRow ?? null,
                                        error: null,
                                    };
                                },
                            }),
                        };
                    },
                    upsert: (payload: Record<string, unknown>) => {
                        state.upserts.push({ table, payload });
                        return {
                            select: (_cols: string) => ({
                                single: async () => ({
                                    data: {
                                        ...payload,
                                        updated_at: '2026-12-05T10:00:00.000Z',
                                    },
                                    error: null,
                                }),
                            }),
                        };
                    },
                };
            }

            throw new Error(`Tabla inesperada en mock: ${table}`);
        },
        storage: {
            from: (bucket: string) => ({
                upload: async (
                    path: string,
                    _body: unknown,
                    uploadOpts?: { contentType?: string },
                ) => {
                    if (opts.storageUploadError) {
                        return { data: null, error: { message: opts.storageUploadError } };
                    }
                    state.storageUploads.push({
                        bucket,
                        path,
                        contentType: uploadOpts?.contentType,
                    });
                    return { data: { path }, error: null };
                },
                remove: async (paths: string[]) => {
                    state.storageRemovals.push({ bucket, paths });
                    return { data: [], error: null };
                },
            }),
        },
    };

    return { client, state };
}

test.describe('Etapa 1B — Centro de Configuración del Atelier', () => {
    test('S1B-T01: Conciliación canónica de columnas (9 legadas + 18 nuevas = 27; 16 públicas / 11 privadas)', () => {
        expect(LEGACY_ATELIER_SETTINGS_COLUMNS.length).toBe(9);
        expect(NEW_STAGE1_ATELIER_SETTINGS_COLUMNS.length).toBe(18);
        expect(ALL_ATELIER_SETTINGS_COLUMNS.length).toBe(27);
        expect(PUBLIC_ATELIER_SETTINGS_COLUMNS.length).toBe(16);
        expect(PRIVATE_ATELIER_SETTINGS_COLUMNS.length).toBe(11);

        const publicSet = new Set<string>(PUBLIC_ATELIER_SETTINGS_COLUMNS);
        const privateSet = new Set<string>(PRIVATE_ATELIER_SETTINGS_COLUMNS);
        const allSet = new Set<string>(ALL_ATELIER_SETTINGS_COLUMNS);

        // Ninguna columna privada puede aparecer en el conjunto público
        for (const col of privateSet) {
            expect(publicSet.has(col)).toBe(false);
        }
        // Unión exacta de públicas + privadas == 27 columnas totales
        expect(publicSet.size + privateSet.size).toBe(27);
        for (const col of allSet) {
            expect(publicSet.has(col) || privateSet.has(col)).toBe(true);
        }

        // Campos críticos estrictamente privados (D2, D3, comerciales internos)
        expect(privateSet.has('tax_id')).toBe(true);
        expect(privateSet.has('address')).toBe(true);
        expect(privateSet.has('default_advance_pct')).toBe(true);
        expect(privateSet.has('default_tax_rate_pct')).toBe(true);
        expect(privateSet.has('default_quote_validity_days')).toBe(true);
        expect(privateSet.has('default_delivery_days')).toBe(true);
        expect(privateSet.has('default_quote_terms')).toBe(true);
        expect(privateSet.has('default_payment_instructions')).toBe(true);
        expect(privateSet.has('updated_by')).toBe(true);

        // Ciudad y país son públicos (D2)
        expect(publicSet.has('city')).toBe(true);
        expect(publicSet.has('country')).toBe(true);
    });

    test('S1B-T02: Auditoría estática de la migración SQL local (aditiva, RLS D4, vista 16 cols sin NIT/address, bucket D1)', () => {
        const sql = readWorkspaceFile(
            'supabase/migrations/20261205000000_stage1_atelier_settings_foundation.sql',
        );

        // Transacción atómica y guardas de bloqueo
        expect(sql).toContain('BEGIN;');
        expect(sql).toContain('COMMIT;');
        expect(sql).toContain("SET LOCAL lock_timeout = '5s';");
        expect(sql).toContain("SET LOCAL statement_timeout = '60s';");

        // Cero DDL destructivo ejecutable sobre atelier_settings (excluyendo comentarios --)
        const executableSql = sql
            .split(/\r?\n/)
            .filter((line) => !line.trim().startsWith('--'))
            .join('\n');
        expect(executableSql).not.toMatch(/\bDROP\s+TABLE\b/i);
        expect(executableSql).not.toMatch(/\bDROP\s+COLUMN\b/i);
        expect(executableSql).not.toMatch(/\bTRUNCATE\b/i);
        expect(executableSql).not.toMatch(/\bDELETE\s+FROM\s+public\.atelier_settings\b/i);

        // Todas las 18 columnas nuevas agregadas de forma aditiva e idempotente
        for (const col of NEW_STAGE1_ATELIER_SETTINGS_COLUMNS) {
            expect(sql).toContain(`ADD COLUMN IF NOT EXISTS ${col}`);
        }

        // Impuesto por defecto 0.00 (no forzar IVA 19%) y anticipo 50.00
        expect(sql).toMatch(/default_tax_rate_pct\s+NUMERIC\(5,\s*2\)\s+NOT NULL\s+DEFAULT\s+0\.00/);
        expect(sql).toMatch(/default_advance_pct\s+NUMERIC\(5,\s*2\)\s+NOT NULL\s+DEFAULT\s+50\.00/);

        // RLS actualizada a public.is_admin_or_designer() para admin y designer (D4)
        expect(sql).toContain('public.is_admin_or_designer()');
        expect(sql).toContain('admin_designer_atelier_settings_select');
        expect(sql).toContain('admin_designer_atelier_settings_update');
        expect(sql).toContain('admin_designer_atelier_settings_insert');

        // Rol mínimo dedicated + vista segura sin SELECT *
        expect(sql).toContain('atelier_public_settings_reader');
        expect(sql).toContain('NOBYPASSRLS');
        expect(sql).toContain('CREATE OR REPLACE VIEW public.v_atelier_public_settings');
        expect(sql).toContain('security_barrier = true');
        expect(sql).toContain('security_invoker = false');

        const viewMatch = sql.match(
            /CREATE OR REPLACE VIEW public\.v_atelier_public_settings[\s\S]*?;/,
        );
        expect(viewMatch).not.toBeNull();
        const viewSql = viewMatch![0];
        expect(viewSql).not.toContain('SELECT *');
        expect(viewSql).not.toContain('tax_id');
        expect(viewSql).not.toContain('address');
        expect(viewSql).not.toContain('default_payment_instructions');
        expect(viewSql).not.toContain('default_advance_pct');
        expect(viewSql).not.toContain('default_tax_rate_pct');
        expect(viewSql).not.toContain('updated_by');

        // Bucket brand-assets D1: <= 2 MB, PNG/JPG/WEBP, SIN SVG
        expect(sql).toContain("'brand-assets'");
        expect(sql).toContain('2097152');
        expect(sql).toContain("'image/png'");
        expect(sql).toContain("'image/jpeg'");
        expect(sql).toContain("'image/webp'");
        expect(sql).not.toContain('image/svg+xml');
        expect(sql).toContain('public_select_brand_assets');
        expect(sql).toContain('admin_designer_insert_brand_assets');
        expect(sql).toContain('admin_designer_update_brand_assets');
        expect(sql).toContain('admin_designer_delete_brand_assets');
    });

    test('S1B-T03: Lectura de configuración por admin y designer + conservación intacta de fila legada de 9 columnas', async () => {
        const legacyRow = {
            id: 1,
            commercial_name: 'Casa Existente Katherine Carroll',
            contact_email: 'atelier@bykatherinecarroll.com',
            contact_phone: '+573052430400',
            language: 'es',
            currency: 'USD',
            date_format: 'YYYY-MM-DD',
            updated_at: '2026-10-13T10:00:00.000Z',
            updated_by: 'admin-uuid-01',
        };

        // Simula BD antes de aplicar la migración aditiva: preserva los 9 campos previos intactos
        const { client: legacyClient } = createMockSupabaseClient({
            userId: 'designer-uuid-01',
            role: 'designer',
            settingsRow: legacyRow,
            simulateMissingNewColumns: true,
        });

        const legacyRes = await fetchAtelierSettings({ dbClient: legacyClient });
        expect(legacyRes.error).toBeNull();
        expect(legacyRes.isDefault).toBe(false);
        expect(legacyRes.schemaPendingMigration).toBe(true);
        expect(legacyRes.data.commercial_name).toBe('Casa Existente Katherine Carroll');
        expect(legacyRes.data.contact_email).toBe('atelier@bykatherinecarroll.com');
        expect(legacyRes.data.currency).toBe('USD');
        expect(legacyRes.data.date_format).toBe('YYYY-MM-DD');
        // Campos nuevos completados con valores por defecto sin destruir los existentes
        expect(legacyRes.data.city).toBe('Barranquilla');
        expect(legacyRes.data.country).toBe('Colombia');
        expect(legacyRes.data.tax_id).toBe('');
        expect(legacyRes.data.default_tax_rate_pct).toBe(0);

        // Simula BD con migración aplicada para rol admin
        const { client: adminClient } = createMockSupabaseClient({
            userId: 'admin-uuid-01',
            role: 'admin',
            settingsRow: {
                ...DEFAULT_ATELIER_SETTINGS,
                tax_id: '901.234.567-8',
                address: 'Calle Privada 84 #50-12',
                default_advance_pct: 60,
            },
        });
        const adminRes = await fetchAtelierSettings({ dbClient: adminClient });
        expect(adminRes.error).toBeNull();
        expect(adminRes.schemaPendingMigration).toBe(false);
        expect(adminRes.data.tax_id).toBe('901.234.567-8');
        expect(adminRes.data.address).toBe('Calle Privada 84 #50-12');
        expect(adminRes.data.default_advance_pct).toBe(60);
    });

    test('S1B-T04: Edición de las 3 secciones permitida para admin y designer (D4)', async () => {
        const updatedDraft = {
            ...DEFAULT_ATELIER_SETTINGS,
            // Sección 1: Identidad
            commercial_name: 'By Katherine Carroll Couture',
            city: 'Barranquilla',
            country: 'Colombia',
            address: 'Sede Privada Alto Prado',
            tax_id: '901.555.444-2',
            whatsapp_number: '+573052430400',
            instagram_handle: '@carrollkatherine',
            // Sección 2: Preferencias
            timezone: 'America/Bogota' as const,
            currency: 'COP' as const,
            date_format: 'DD/MM/YYYY' as const,
            decimal_separator: ',' as const,
            thousands_separator: '.' as const,
            // Sección 3: Comercial
            default_advance_pct: 55,
            default_tax_rate_pct: 0,
            default_quote_validity_days: 20,
            default_delivery_days: 45,
            default_quote_terms: 'Términos personalizados del atelier.',
            default_payment_instructions: 'Bancolombia Ahorros 000-000000-00',
        };

        // 1. Rol designer
        const designerMock = createMockSupabaseClient({
            userId: 'designer-kath-id',
            role: 'designer',
        });
        const designerSave = await saveAtelierSettings(updatedDraft, undefined, {
            dbClient: designerMock.client,
        });
        expect(designerSave.success).toBe(true);
        expect(designerSave.error).toBeNull();
        expect(designerMock.state.upserts.length).toBe(1);
        expect(designerMock.state.upserts[0].payload.id).toBe(1);
        expect(designerMock.state.upserts[0].payload.updated_by).toBe('designer-kath-id');
        expect(designerMock.state.upserts[0].payload.tax_id).toBe('901.555.444-2');
        expect(designerMock.state.upserts[0].payload.default_advance_pct).toBe(55);

        // 2. Rol admin
        const adminMock = createMockSupabaseClient({
            userId: 'admin-jairo-id',
            role: 'admin',
        });
        const adminSave = await saveAtelierSettings(updatedDraft, undefined, {
            dbClient: adminMock.client,
        });
        expect(adminSave.success).toBe(true);
        expect(adminSave.error).toBeNull();
        expect(adminMock.state.upserts.length).toBe(1);
        expect(adminMock.state.upserts[0].payload.updated_by).toBe('admin-jairo-id');
    });

    test('S1B-T05: Rechazo fail-closed de modificaciones para rol client y sesiones no autenticadas', async () => {
        // 1. Rol client intentando guardar settings
        const clientMock = createMockSupabaseClient({
            userId: 'client-valentina-id',
            role: 'client',
        });
        const clientRes = await saveAtelierSettings(DEFAULT_ATELIER_SETTINGS, undefined, {
            dbClient: clientMock.client,
        });
        expect(clientRes.success).toBe(false);
        expect(clientRes.error).toContain('Acceso denegado');
        expect(clientMock.state.upserts.length).toBe(0);

        // 2. Usuario anónimo / sin sesión intentando guardar settings
        const anonMock = createMockSupabaseClient({
            userId: null,
            role: null,
        });
        const anonRes = await saveAtelierSettings(DEFAULT_ATELIER_SETTINGS, undefined, {
            dbClient: anonMock.client,
        });
        expect(anonRes.success).toBe(false);
        expect(anonMock.state.upserts.length).toBe(0);

        // 3. Rol client intentando subir o eliminar logotipo en brand-assets
        const uploadBlocked = await uploadBrandLogo(
            {
                fileName: 'logo.png',
                mimeType: 'image/png',
                sizeBytes: 1024,
                body: new Uint8Array([137, 80, 78, 71]),
            },
            null,
            { dbClient: clientMock.client },
        );
        expect(uploadBlocked.storagePath).toBeNull();
        expect(uploadBlocked.error).toContain('Acceso denegado');
        expect(clientMock.state.storageUploads.length).toBe(0);

        const removeBlocked = await removeBrandLogo('logo/atelier-logo-1-abc.png', {
            dbClient: clientMock.client,
        });
        expect(removeBlocked.success).toBe(false);
        expect(clientMock.state.storageRemovals.length).toBe(0);
    });

    test('S1B-T06: Separación estricta público vs privado — vista pública sin NIT, dirección privada ni datos comerciales (D2, D3)', async () => {
        const hostileRow = {
            ...DEFAULT_PUBLIC_ATELIER_SETTINGS,
            city: 'Barranquilla',
            country: 'Colombia',
            // Campos privados inyectados que jamás deben propagarse a PublicAtelierSettings
            id: 1,
            tax_id: '901.999.888-1',
            address: 'Calle Privada 99 #10-20 Apto 501',
            default_advance_pct: 50,
            default_tax_rate_pct: 19,
            default_quote_validity_days: 15,
            default_delivery_days: 30,
            default_quote_terms: 'Privado',
            default_payment_instructions: 'Cuenta Privada 123',
            updated_at: '2026-12-05T00:00:00Z',
            updated_by: 'admin-id',
        };

        const pubMock = createMockSupabaseClient({
            publicViewRow: hostileRow,
        });

        const pubRes = await fetchPublicAtelierSettings({ dbClient: pubMock.client });
        expect(pubRes.error).toBeNull();
        expect(pubMock.state.lastSelectTable).toBe('v_atelier_public_settings');
        expect(pubMock.state.lastSelectColumns).not.toContain('*');
        expect(pubMock.state.lastSelectColumns).not.toContain('tax_id');
        expect(pubMock.state.lastSelectColumns).not.toContain('address');

        const keys = Object.keys(pubRes.data);
        expect(keys.length).toBe(16);
        for (const privCol of PRIVATE_ATELIER_SETTINGS_COLUMNS) {
            expect((pubRes.data as unknown as Record<string, unknown>)[privCol]).toBeUndefined();
        }

        // Proyección directa y sanitización manual también descartan todos los campos privados
        const projected = projectPublicAtelierSettings(
            mergeAtelierSettingsWithDefaults(hostileRow),
        );
        expect(Object.keys(projected).length).toBe(16);
        expect((projected as unknown as Record<string, unknown>).tax_id).toBeUndefined();
        expect((projected as unknown as Record<string, unknown>).address).toBeUndefined();

        const sanitized = sanitizePublicAtelierSettings(hostileRow);
        expect((sanitized as unknown as Record<string, unknown>).tax_id).toBeUndefined();
        expect((sanitized as unknown as Record<string, unknown>).address).toBeUndefined();

        // D2: ubicación pública exclusivamente ciudad y país (con fallback seguro a Barranquilla, Colombia)
        expect(formatAtelierPublicLocation('Barranquilla', 'Colombia')).toBe(
            'Barranquilla, Colombia',
        );
        expect(formatAtelierPublicLocation('Cartagena', 'Colombia')).toBe(
            'Cartagena, Colombia',
        );
        expect(formatAtelierPublicLocation('', '')).toBe('Barranquilla, Colombia');
    });

    test('S1B-T07: Validación de logo D1 (PNG/JPG/WEBP <= 2 MB, bloqueo SVG y path traversal, carga autorizada)', async () => {
        expect(BRAND_ASSETS_BUCKET).toBe('brand-assets');
        expect(BRAND_LOGO_MAX_BYTES).toBe(2 * 1024 * 1024);
        expect(BRAND_LOGO_ALLOWED_MIME_TYPES).toEqual([
            'image/png',
            'image/jpeg',
            'image/webp',
        ]);

        // Formatos válidos hasta límite exacto de 2 MB
        expect(
            validateBrandLogoFile({
                fileName: 'marca-katherine.png',
                mimeType: 'image/png',
                sizeBytes: 512_000,
            }).valid,
        ).toBe(true);
        expect(
            validateBrandLogoFile({
                fileName: 'marca.jpeg',
                mimeType: 'image/jpeg',
                sizeBytes: 1_900_000,
            }).valid,
        ).toBe(true);
        expect(
            validateBrandLogoFile({
                fileName: 'marca.webp',
                mimeType: 'image/webp',
                sizeBytes: BRAND_LOGO_MAX_BYTES,
            }).valid,
        ).toBe(true);

        // Rechazos obligatorios: SVG, > 2 MB, vacío, formato no soportado
        const svgRes = validateBrandLogoFile({
            fileName: 'logo.svg',
            mimeType: 'image/svg+xml',
            sizeBytes: 4096,
        });
        expect(svgRes.valid).toBe(false);
        expect(svgRes.error).toContain('SVG');

        const disguisedSvg = validateBrandLogoFile({
            fileName: 'logo.png',
            mimeType: 'image/svg+xml',
            sizeBytes: 4096,
        });
        expect(disguisedSvg.valid).toBe(false);

        const oversized = validateBrandLogoFile({
            fileName: 'pesado.png',
            mimeType: 'image/png',
            sizeBytes: BRAND_LOGO_MAX_BYTES + 1,
        });
        expect(oversized.valid).toBe(false);
        expect(oversized.error).toContain('2 MB');

        expect(
            validateBrandLogoFile({
                fileName: 'vacio.png',
                mimeType: 'image/png',
                sizeBytes: 0,
            }).valid,
        ).toBe(false);

        expect(
            validateBrandLogoFile({
                fileName: 'doc.pdf',
                mimeType: 'application/pdf',
                sizeBytes: 1024,
            }).valid,
        ).toBe(false);

        // Rutas seguras vs path traversal / SVG
        expect(isSafeBrandStoragePath('logo/atelier-logo-1733350000-ab12.png')).toBe(true);
        expect(isSafeBrandStoragePath('editorial/portada-01.webp')).toBe(true);
        expect(isSafeBrandStoragePath('../logo/escape.png')).toBe(false);
        expect(isSafeBrandStoragePath('logo/xss.svg')).toBe(false);
        expect(isSafeBrandStoragePath('private/secret.png')).toBe(false);
        expect(resolveBrandAssetPublicUrl('../bad.png', 'https://demo.supabase.co')).toBeNull();
        expect(
            resolveBrandAssetPublicUrl(
                'logo/atelier-logo-1-abc.png',
                'https://demo.supabase.co',
            ),
        ).toBe(
            'https://demo.supabase.co/storage/v1/object/public/brand-assets/logo/atelier-logo-1-abc.png',
        );

        const safePath = buildSafeBrandAssetPath('logo', 'webp', 1733350000000, 'k1c2');
        expect(safePath).toBe('logo/atelier-logo-1733350000000-k1c2.webp');

        // Carga autorizada por designer + limpieza del logo anterior
        const designerMock = createMockSupabaseClient({
            userId: 'designer-kath-id',
            role: 'designer',
        });
        const uploaded = await uploadBrandLogo(
            {
                fileName: 'nuevo-logo.png',
                mimeType: 'image/png',
                sizeBytes: 120_000,
                body: new Uint8Array([137, 80, 78, 71]),
            },
            'logo/atelier-logo-old-111.png',
            { dbClient: designerMock.client },
        );
        expect(uploaded.error).toBeNull();
        expect(uploaded.storagePath).toMatch(/^logo\/atelier-logo-\d+-[a-z0-9]+\.png$/);
        expect(designerMock.state.storageUploads.length).toBe(1);
        expect(designerMock.state.storageUploads[0].bucket).toBe('brand-assets');
        expect(designerMock.state.storageRemovals.length).toBe(1);
        expect(designerMock.state.storageRemovals[0].paths).toEqual([
            'logo/atelier-logo-old-111.png',
        ]);
    });

    test('S1B-T08: Decisión D3 — NIT condicional en PDF A4 cuando existe, omitido cuando está vacío, y sin fuga a superficies públicas/M09', () => {
        // Con NIT configurado
        expect(formatQuoteHeaderTaxId('901.234.567-8')).toBe('NIT: 901.234.567-8');
        expect(formatQuoteHeaderTaxId('  901234567-8  ')).toBe('NIT: 901234567-8');
        expect(formatQuoteHeaderTaxId('NIT 901.234.567-8')).toBe('NIT 901.234.567-8');

        // Sin NIT configurado: omitir completamente (sin etiqueta huérfana)
        expect(formatQuoteHeaderTaxId('')).toBeNull();
        expect(formatQuoteHeaderTaxId('   ')).toBeNull();
        expect(formatQuoteHeaderTaxId(null)).toBeNull();
        expect(formatQuoteHeaderTaxId(undefined)).toBeNull();

        // Verificación estructural de PrintableQuoteModal.tsx
        const pdfSource = readWorkspaceFile(
            'src/components/commercial/PrintableQuoteModal.tsx',
        );
        expect(pdfSource).toContain('formatQuoteHeaderTaxId(settings?.tax_id)');
        expect(pdfSource).toContain('taxIdLine ?');
        expect(pdfSource).toContain('quote.currency || \'COP\'');
        expect(pdfSource).toContain('quote.terms_and_conditions');
        expect(pdfSource).not.toContain('settings?.address');
        expect(pdfSource).not.toContain('default_quote_terms');

        // Verificación de cero exposición de tax_id / address en landing y portal cliente M09
        const publicHeader = readWorkspaceFile('src/components/PublicHeader.tsx');
        const publicFooter = readWorkspaceFile('src/components/PublicFooter.tsx');
        const portalTopBar = readWorkspaceFile(
            'src/components/portalClient/PortalTopBar.tsx',
        );
        for (const src of [publicHeader, publicFooter, portalTopBar]) {
            expect(src).not.toContain('tax_id');
            expect(src).not.toContain('settings?.address');
            expect(src).not.toContain('publicSettings.address');
        }
    });

    test('S1B-T09: Validaciones integrales de formulario y formateadores de fechas, moneda y vista previa', () => {
        // Caso válido base
        expect(validateSettings(DEFAULT_ATELIER_SETTINGS).isValid).toBe(true);

        // Separadores iguales rechazados
        const sameSep = validateSettings({
            ...DEFAULT_ATELIER_SETTINGS,
            decimal_separator: '.',
            thousands_separator: '.',
        });
        expect(sameSep.isValid).toBe(false);
        expect(
            sameSep.errors.thousands_separator || sameSep.errors.decimal_separator,
        ).toBeDefined();

        // Rangos comerciales fuera de límites rechazados
        const badCommercial = validateSettings({
            ...DEFAULT_ATELIER_SETTINGS,
            default_advance_pct: 120,
            default_tax_rate_pct: -5,
            default_quote_validity_days: 0,
            default_delivery_days: 400,
        });
        expect(badCommercial.isValid).toBe(false);
        expect(badCommercial.errors.default_advance_pct).toBeDefined();
        expect(badCommercial.errors.default_tax_rate_pct).toBeDefined();
        expect(badCommercial.errors.default_quote_validity_days).toBeDefined();
        expect(badCommercial.errors.default_delivery_days).toBeDefined();

        // Ruta de logo insegura (SVG / traversal) rechazada
        const badLogo = validateSettings({
            ...DEFAULT_ATELIER_SETTINGS,
            logo_storage_path: 'logo/evil.svg',
        });
        expect(badLogo.isValid).toBe(false);
        expect(badLogo.errors.logo_storage_path).toBeDefined();

        // Formateadores puros
        expect(formatAtelierDate('2026-12-05T15:00:00.000Z', { date_format: 'DD/MM/YYYY' })).toBe(
            '05/12/2026',
        );
        expect(formatAtelierDate('2026-12-05T15:00:00.000Z', { date_format: 'MM/DD/YYYY' })).toBe(
            '12/05/2026',
        );
        expect(formatAtelierDate('2026-12-05T15:00:00.000Z', { date_format: 'YYYY-MM-DD' })).toBe(
            '2026-12-05',
        );
        expect(
            formatAtelierNumber(
                1250000.5,
                {
                    decimal_separator: ',',
                    thousands_separator: '.',
                },
                2,
            ),
        ).toBe('1.250.000,50');
        expect(
            formatAtelierCurrency(1850000, 'COP', {
                decimal_separator: ',',
                thousands_separator: '.',
            }),
        ).toBe('$1.850.000 COP');
        expect(
            formatAtelierCurrency(1850.5, 'USD', {
                decimal_separator: '.',
                thousands_separator: ',',
            }),
        ).toBe('$1,850.50 USD');

        expect(normalizeInstagramHandle('carrollkatherine')).toBe('@carrollkatherine');
        expect(buildInstagramUrl('@carrollkatherine')).toBe(
            'https://www.instagram.com/carrollkatherine/',
        );

        const preview = buildLiveFormatPreview(DEFAULT_PUBLIC_ATELIER_SETTINGS);
        expect(preview.dateExample).toBe('04/12/2026');
        expect(preview.amountExample).toBe('$1.850.000 COP');
        expect(preview.locationExample).toBe('Barranquilla, Colombia');
    });

    test('S1B-T10: Decisión D5 — Mi Perfil edita solo full_name/phone del usuario actual y NO implementa cambio de contraseña', async () => {
        expect(validateSelfProfileInput({ full_name: '', phone: '' }).isValid).toBe(false);
        expect(
            validateSelfProfileInput({ full_name: 'Katherine Carroll', phone: '+573052430400' })
                .isValid,
        ).toBe(true);

        const mock = createMockSupabaseClient({
            userId: 'designer-kath-id',
            role: 'designer',
        });
        const updateRes = await updateMyProfile(
            { full_name: 'Katherine Carroll', phone: '+573052430400' },
            { dbClient: mock.client },
        );
        expect(updateRes.success).toBe(true);
        expect(mock.state.profileUpdates.length).toBe(1);
        expect(mock.state.profileUpdates[0].id).toBe('designer-kath-id');
        expect(Object.keys(mock.state.profileUpdates[0].payload).sort()).toEqual([
            'full_name',
            'phone',
        ]);

        // Sin sesión: rechazado
        const unauthMock = createMockSupabaseClient({ userId: null, role: null });
        const unauthRes = await updateMyProfile(
            { full_name: 'Katherine Carroll', phone: '' },
            { dbClient: unauthMock.client },
        );
        expect(unauthRes.success).toBe(false);
        expect(unauthMock.state.profileUpdates.length).toBe(0);

        // D5: cero implementación de cambio de contraseña en archivos de Etapa 1B
        const selfServiceSrc = readWorkspaceFile('src/services/profileSelfService.ts');
        const selfSectionSrc = readWorkspaceFile(
            'src/components/settings/DesignerSelfProfileSection.tsx',
        );
        const designerSettingsSrc = readWorkspaceFile('app/(designer)/settings.tsx');
        for (const src of [selfServiceSrc, selfSectionSrc, designerSettingsSrc]) {
            expect(src).not.toContain('updateUser(');
            expect(src).not.toContain('resetPasswordForEmail');
            expect(src).not.toContain('newPassword');
        }
    });

    test('S1B-T11: Gobernanza D4/D6, integridad de C15, aislamiento Storage M09 y enrutamiento /settings', () => {
        // D6: Exactamente 6 métodos de pago solo lectura como referencia
        expect(REFERENCE_PAYMENT_METHODS.length).toBe(6);

        // D4: Designer settings tiene guardia de rol y NO expone gestión de usuarios, roles ni SMTP/Vault
        const designerSettingsSrc = readWorkspaceFile('app/(designer)/settings.tsx');
        expect(designerSettingsSrc).toContain("role !== 'designer' && role !== 'admin'");
        expect(designerSettingsSrc).not.toContain('adminService');
        expect(designerSettingsSrc).not.toContain('communicationsService');
        expect(designerSettingsSrc).not.toContain('updateUserRole');

        // D4: Admin settings tiene guardia admin exclusiva y enlace a comunicaciones
        const adminSettingsSrc = readWorkspaceFile('app/(admin)/settings.tsx');
        expect(adminSettingsSrc).toContain("if (role !== 'admin')");
        expect(adminSettingsSrc).toContain('/(admin)/communications');

        // Home Diseñadora: botón discreto Configuración presente y C15 completamente intacto
        const designerHomeSrc = readWorkspaceFile('app/(designer)/index.tsx');
        expect(designerHomeSrc).toContain("router.push('/(designer)/settings')");
        expect(designerHomeSrc).toContain('Chaqueta Sastre de Prueba C15');
        expect(designerHomeSrc).toContain('Laura Martínez · Patrón Paramétrico v1.1');

        // Aislamiento M09 P2-T10: ni AtelierSettingsContext ni settingsService ni atelierFormatters usan supabase.storage
        for (const path of [
            'src/context/AtelierSettingsContext.tsx',
            'src/services/settingsService.ts',
            'src/utils/atelierFormatters.ts',
        ]) {
            const src = readWorkspaceFile(path);
            expect(src).not.toMatch(/supabase\.storage|\.storage\.from\(/);
        }

        // Enrutamiento raíz: AtelierSettingsProvider envuelve NavigationGate y resuelve /settings por rol
        const rootLayoutSrc = readWorkspaceFile('app/_layout.tsx');
        expect(rootLayoutSrc).toContain('<AtelierSettingsProvider>');
        expect(rootLayoutSrc).toContain("router.replace('/(designer)/settings')");
        expect(rootLayoutSrc).toContain("router.replace('/(admin)/settings')");
    });

    test('S1B-T12: Revisión SQL — secuencia PG 17 de transferencia de propiedad de vista (CREATE efímero y revocación inmediata)', () => {
        const sql = readWorkspaceFile(
            'supabase/migrations/20261205000000_stage1_atelier_settings_foundation.sql',
        );
        const executableSql = sql
            .split(/\r?\n/)
            .filter((line) => !line.trim().startsWith('--'))
            .join('\n');

        const idxRevokeInitial = executableSql.indexOf(
            'REVOKE ALL ON SCHEMA public FROM atelier_public_settings_reader;',
        );
        const idxGrantUsage = executableSql.indexOf(
            'GRANT USAGE ON SCHEMA public TO atelier_public_settings_reader;',
        );
        const idxInheritTrue = executableSql.indexOf(
            'GRANT atelier_public_settings_reader TO postgres WITH INHERIT TRUE, SET TRUE;',
        );
        const idxOwnerToPostgres = executableSql.indexOf(
            "EXECUTE 'ALTER VIEW public.v_atelier_public_settings OWNER TO postgres';",
        );
        const idxInheritFalse = executableSql.indexOf(
            'GRANT atelier_public_settings_reader TO postgres WITH INHERIT FALSE, SET TRUE;',
        );
        const idxCreateView = executableSql.indexOf(
            'CREATE OR REPLACE VIEW public.v_atelier_public_settings',
        );
        const idxGrantCreate = executableSql.indexOf(
            'GRANT CREATE ON SCHEMA public TO atelier_public_settings_reader;',
        );
        const idxOwnerToReader = executableSql.indexOf(
            'ALTER VIEW public.v_atelier_public_settings OWNER TO atelier_public_settings_reader;',
        );
        const idxRevokeCreate = executableSql.indexOf(
            'REVOKE CREATE ON SCHEMA public FROM atelier_public_settings_reader;',
        );
        const idxSetLocalRole = executableSql.indexOf(
            'SET LOCAL ROLE atelier_public_settings_reader;',
        );
        const idxGrantSelectView = executableSql.indexOf(
            'GRANT SELECT ON public.v_atelier_public_settings TO anon, authenticated;',
        );
        const idxResetRole = executableSql.indexOf('RESET ROLE;');

        // Todos los pasos deben existir y ocurrir en orden estricto PG 17
        for (const idx of [
            idxRevokeInitial,
            idxGrantUsage,
            idxInheritTrue,
            idxOwnerToPostgres,
            idxInheritFalse,
            idxCreateView,
            idxGrantCreate,
            idxOwnerToReader,
            idxRevokeCreate,
            idxSetLocalRole,
            idxGrantSelectView,
            idxResetRole,
        ]) {
            expect(idx).toBeGreaterThan(-1);
        }

        expect(idxRevokeInitial).toBeLessThan(idxGrantUsage);
        expect(idxGrantUsage).toBeLessThan(idxInheritTrue);
        expect(idxInheritTrue).toBeLessThan(idxOwnerToPostgres);
        expect(idxOwnerToPostgres).toBeLessThan(idxInheritFalse);
        expect(idxInheritFalse).toBeLessThan(idxCreateView);
        expect(idxCreateView).toBeLessThan(idxGrantCreate);
        // CREATE debe otorgarse inmediatamente antes de ALTER VIEW ... OWNER TO y revocarse inmediatamente después
        expect(idxGrantCreate).toBeLessThan(idxOwnerToReader);
        expect(idxOwnerToReader).toBeLessThan(idxRevokeCreate);
        expect(idxRevokeCreate).toBeLessThan(idxSetLocalRole);
        expect(idxSetLocalRole).toBeLessThan(idxGrantSelectView);
        expect(idxGrantSelectView).toBeLessThan(idxResetRole);

        // No debe haber un GRANT CREATE posterior a REVOKE CREATE
        expect(
            executableSql.indexOf(
                'GRANT CREATE ON SCHEMA public TO atelier_public_settings_reader;',
                idxRevokeCreate,
            ),
        ).toBe(-1);

        // Post-check intra-transaccional verifica seguridad de vista, revocación de CREATE y ausencia de INHERIT TRUE
        expect(executableSql).toContain("'security_barrier=true' = ANY(c.reloptions)");
        expect(executableSql).toContain("'security_invoker=false' = ANY(c.reloptions)");
        expect(executableSql).toContain(
            "pg_catalog.has_schema_privilege('atelier_public_settings_reader', 'public', 'CREATE')",
        );
        expect(executableSql).toContain('AND m.inherit_option = true');
    });

    test('S1B-T13: Revisión SQL — privilegios mínimos del rol lector y lectura pública sin acceso a campos privados', () => {
        const sql = readWorkspaceFile(
            'supabase/migrations/20261205000000_stage1_atelier_settings_foundation.sql',
        );
        const executableSql = sql
            .split(/\r?\n/)
            .filter((line) => !line.trim().startsWith('--'))
            .join('\n');

        // Atributos mínimos del rol lector (sin login, sin superuser, sin bypassrls, sin inherit)
        expect(executableSql).toContain('CREATE ROLE atelier_public_settings_reader');
        expect(executableSql).toContain('NOLOGIN');
        expect(executableSql).toContain('NOSUPERUSER');
        expect(executableSql).toContain('NOCREATEDB');
        expect(executableSql).toContain('NOCREATEROLE');
        expect(executableSql).toContain('NOINHERIT');
        expect(executableSql).toContain('NOBYPASSRLS');

        // Extraer bloque GRANT SELECT (...) ON public.atelier_settings TO atelier_public_settings_reader
        const colGrantMatch = executableSql.match(
            /GRANT SELECT\s*\(([\s\S]*?)\)\s*ON public\.atelier_settings TO atelier_public_settings_reader;/,
        );
        expect(colGrantMatch).not.toBeNull();
        const grantedCols = colGrantMatch![1]
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean);
        expect(grantedCols).toEqual([...PUBLIC_ATELIER_SETTINGS_COLUMNS]);

        // Ninguna de las 10 columnas privadas no proyectadas recibe GRANT SELECT hacia el rol lector
        const forbiddenReaderCols = PRIVATE_ATELIER_SETTINGS_COLUMNS.filter((c) => c !== 'id');
        expect(forbiddenReaderCols.length).toBe(10);
        for (const privCol of forbiddenReaderCols) {
            expect(grantedCols).not.toContain(privCol);
            expect(executableSql).toContain(`'${privCol}'`);
        }

        // Vista pública expone solo SELECT a anon y authenticated (nunca INSERT/UPDATE/DELETE) y revoca PUBLIC
        expect(executableSql).toContain('REVOKE ALL ON public.v_atelier_public_settings FROM PUBLIC;');
        expect(executableSql).toContain(
            'REVOKE ALL ON public.v_atelier_public_settings FROM anon, authenticated;',
        );
        expect(executableSql).toContain(
            'GRANT SELECT ON public.v_atelier_public_settings TO anon, authenticated;',
        );
        expect(executableSql).not.toMatch(
            /GRANT\s+(?:INSERT|UPDATE|DELETE|ALL)\s+ON\s+(?:TABLE\s+)?public\.v_atelier_public_settings/i,
        );

        // Tabla base bloqueada para PUBLIC y anon; authenticated sin DELETE
        expect(executableSql).toContain('REVOKE ALL ON TABLE public.atelier_settings FROM PUBLIC;');
        expect(executableSql).toContain('REVOKE ALL ON TABLE public.atelier_settings FROM anon;');
        expect(executableSql).toContain(
            'GRANT SELECT, INSERT, UPDATE ON TABLE public.atelier_settings TO authenticated;',
        );
        expect(executableSql).not.toMatch(
            /GRANT\s+[^;]*DELETE[^;]*ON\s+TABLE\s+public\.atelier_settings\s+TO\s+authenticated/i,
        );
    });

    test('S1B-T14: Revisión SQL — políticas Storage endurecidas en SELECT/INSERT/UPDATE(USING+WITH CHECK)/DELETE(USING)', async () => {
        const sql = readWorkspaceFile(
            'supabase/migrations/20261205000000_stage1_atelier_settings_foundation.sql',
        );
        const executableSql = sql
            .split(/\r?\n/)
            .filter((line) => !line.trim().startsWith('--'))
            .join('\n');

        const extractPolicy = (name: string): string => {
            const rx = new RegExp(`CREATE POLICY "${name}"[\\s\\S]*?;`);
            const m = executableSql.match(rx);
            expect(m, `Falta política ${name}`).not.toBeNull();
            return m![0];
        };

        const selectPol = extractPolicy('public_select_brand_assets');
        const insertPol = extractPolicy('admin_designer_insert_brand_assets');
        const updatePol = extractPolicy('admin_designer_update_brand_assets');
        const deletePol = extractPolicy('admin_designer_delete_brand_assets');

        const safeRegexLiteral = "^(logo|editorial)/[a-z0-9][a-z0-9._-]*\\.(png|jpe?g|webp)$";

        // 1. SELECT público: solo rutas autorizadas en brand-assets
        expect(selectPol).toContain("bucket_id = 'brand-assets'");
        expect(selectPol).toContain("name NOT LIKE '%..%'");
        expect(selectPol).toContain(safeRegexLiteral);

        // 2. INSERT: admin/designer + rutas autorizadas
        expect(insertPol).toContain('public.is_admin_or_designer()');
        expect(insertPol).toContain("bucket_id = 'brand-assets'");
        expect(insertPol).toContain("name NOT LIKE '%..%'");
        expect(insertPol).toContain(safeRegexLiteral);

        // 3. UPDATE: valida tanto objeto anterior (USING) como objeto nuevo (WITH CHECK)
        const updateParts = updatePol.split(/WITH CHECK/i);
        expect(updateParts.length).toBe(2);
        const [updateUsing, updateWithCheck] = updateParts;
        for (const clause of [updateUsing, updateWithCheck]) {
            expect(clause).toContain("bucket_id = 'brand-assets'");
            expect(clause).toContain('public.is_admin_or_designer()');
            expect(clause).toContain("name NOT LIKE '%..%'");
            expect(clause).toContain('pg_catalog.char_length(name) <= 240');
            expect(clause).toContain(safeRegexLiteral);
        }

        // 4. DELETE: también valida bucket, rol admin/designer y patrón de ruta permitido
        expect(deletePol).toContain("bucket_id = 'brand-assets'");
        expect(deletePol).toContain('public.is_admin_or_designer()');
        expect(deletePol).toContain("name NOT LIKE '%..%'");
        expect(deletePol).toContain('pg_catalog.char_length(name) <= 240');
        expect(deletePol).toContain(safeRegexLiteral);

        // 5. Evaluación determinista del predicado de ruta SQL contra vectores válidos y ataques
        const sqlPathRegex = /^(logo|editorial)\/[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp)$/i;
        const matchesSqlStorageGuard = (objectName: string): boolean =>
            objectName.length <= 240 &&
            !objectName.includes('\r') &&
            !objectName.includes('\n') &&
            !objectName.includes('\\') &&
            !objectName.includes('..') &&
            sqlPathRegex.test(objectName);

        expect(matchesSqlStorageGuard('logo/atelier-logo-1733350000-abc123.png')).toBe(true);
        expect(matchesSqlStorageGuard('editorial/portada-2026.webp')).toBe(true);
        expect(matchesSqlStorageGuard('logo/marca_01.jpeg')).toBe(true);

        const blockedPaths = [
            'other/secret.png',
            'client-photos/clienta.jpg',
            'logo/xss.svg',
            'editorial/vector.svg',
            'logo/../escape.png',
            'logo/foo..bar.png',
            'logo/.hidden.png',
            'logo/nested/deep.png',
            'root.png',
            'logo/script.html',
            'logo/line\nbreak.png',
        ];
        for (const badPath of blockedPaths) {
            expect(matchesSqlStorageGuard(badPath), `Ruta prohibida aceptada: ${badPath}`).toBe(
                false,
            );
        }

        // 6. En capa de servicio, removeBrandLogo también rechaza rutas fuera de logo/ y editorial/
        const designerMock = createMockSupabaseClient({
            userId: 'designer-kath-id',
            role: 'designer',
        });
        for (const badPath of ['other/file.png', 'logo/../escape.png', 'logo/evil.svg']) {
            const res = await removeBrandLogo(badPath, { dbClient: designerMock.client });
            expect(res.success).toBe(false);
        }
        expect(designerMock.state.storageRemovals.length).toBe(0);
    });

    test('S1B-T15: Revisión SQL — preflight fail-closed del bucket brand-assets ante configuración incompatible y respeto de otros buckets', () => {
        const sql = readWorkspaceFile(
            'supabase/migrations/20261205000000_stage1_atelier_settings_foundation.sql',
        );
        const executableSql = sql
            .split(/\r?\n/)
            .filter((line) => !line.trim().startsWith('--'))
            .join('\n');

        // Prohibido ON CONFLICT DO UPDATE o UPDATE silencioso sobre storage.buckets
        expect(executableSql).not.toMatch(/ON\s+CONFLICT\s*\(id\)\s*DO\s+UPDATE/i);
        expect(executableSql).not.toMatch(/\bUPDATE\s+storage\.buckets\b/i);

        // Preflight explícito: inserta si NOT FOUND; si FOUND valida exactitud y aborta con ERRCODE 22023
        expect(executableSql).toContain('FROM storage.buckets');
        expect(executableSql).toContain("WHERE id = 'brand-assets'");
        expect(executableSql).toContain('IF NOT FOUND THEN');
        expect(executableSql).toContain('INSERT INTO storage.buckets');
        expect(executableSql).toContain('v_bucket.name IS DISTINCT FROM');
        expect(executableSql).toContain('v_bucket.public IS DISTINCT FROM true');
        expect(executableSql).toContain('v_bucket.file_size_limit IS DISTINCT FROM 2097152');
        expect(executableSql).toContain('v_normalized_mimes IS DISTINCT FROM v_expected_mimes');
        expect(executableSql).toContain("USING ERRCODE = '22023'");

        // Ninguna modificación a client-photos, commercial-assets ni design-assets; post-check confirma que siguen privados
        expect(executableSql).toContain(
            "WHERE id IN ('client-photos', 'commercial-assets', 'design-assets')",
        );
        expect(executableSql).toContain('AND public = true');

        // Simulación determinista del contrato fail-closed del bloque DO $$
        interface BucketRow {
            id: string;
            name: string;
            public: boolean;
            file_size_limit: number | null;
            allowed_mime_types: string[] | null;
        }
        const expectedMimes = ['image/jpeg', 'image/png', 'image/webp'];
        const runBucketPreflight = (
            existing: BucketRow | null,
        ): { action: 'created' | 'verified'; error: string | null } => {
            if (!existing) {
                return { action: 'created', error: null };
            }
            const normalized = existing.allowed_mime_types
                ? [...existing.allowed_mime_types]
                      .map((m) => m.trim().toLowerCase())
                      .sort()
                : null;
            const mimesMatch =
                normalized !== null &&
                normalized.length === expectedMimes.length &&
                normalized.every((m, idx) => m === expectedMimes[idx]);
            if (
                existing.name !== 'brand-assets' ||
                existing.public !== true ||
                existing.file_size_limit !== 2097152 ||
                !mimesMatch
            ) {
                return { action: 'verified', error: '22023: incompatible pre-existing bucket' };
            }
            return { action: 'verified', error: null };
        };

        // Caso A: bucket ausente -> crea
        expect(runBucketPreflight(null)).toEqual({ action: 'created', error: null });
        // Caso B: 2ª ejecución / bucket existente compatible (aunque orden MIME distinto) -> verifica sin modificar
        expect(
            runBucketPreflight({
                id: 'brand-assets',
                name: 'brand-assets',
                public: true,
                file_size_limit: 2097152,
                allowed_mime_types: ['image/webp', 'image/png', 'image/jpeg'],
            }),
        ).toEqual({ action: 'verified', error: null });
        // Caso C: bucket existente con SVG permitido -> falla fail-closed
        expect(
            runBucketPreflight({
                id: 'brand-assets',
                name: 'brand-assets',
                public: true,
                file_size_limit: 2097152,
                allowed_mime_types: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'],
            }).error,
        ).toContain('22023');
        // Caso D: límite de tamaño distinto o NULL -> falla fail-closed
        expect(
            runBucketPreflight({
                id: 'brand-assets',
                name: 'brand-assets',
                public: true,
                file_size_limit: 5242880,
                allowed_mime_types: ['image/png', 'image/jpeg', 'image/webp'],
            }).error,
        ).toContain('22023');
        // Caso E: bucket privado incompatible -> falla fail-closed
        expect(
            runBucketPreflight({
                id: 'brand-assets',
                name: 'brand-assets',
                public: false,
                file_size_limit: 2097152,
                allowed_mime_types: ['image/png', 'image/jpeg', 'image/webp'],
            }).error,
        ).toContain('22023');
    });

    test('S1B-T16: Revisión SQL — idempotencia ante 2ª ejecución, atomicidad y ausencia total de DDL destructivo', () => {
        const sql = readWorkspaceFile(
            'supabase/migrations/20261205000000_stage1_atelier_settings_foundation.sql',
        );
        const executableSql = sql
            .split(/\r?\n/)
            .filter((line) => !line.trim().startsWith('--'))
            .join('\n');

        // Transacción única y timeouts seguros
        expect((executableSql.match(/\bBEGIN;/g) || []).length).toBe(1);
        expect((executableSql.match(/\bCOMMIT;/g) || []).length).toBe(1);
        expect(executableSql).toContain("SET LOCAL lock_timeout = '5s';");
        expect(executableSql).toContain("SET LOCAL statement_timeout = '60s';");

        // Cero DDL destructivo
        expect(executableSql).not.toMatch(/\bDROP\s+TABLE\b/i);
        expect(executableSql).not.toMatch(/\bDROP\s+COLUMN\b/i);
        expect(executableSql).not.toMatch(/\bDROP\s+VIEW\b/i);
        expect(executableSql).not.toMatch(/\bTRUNCATE\b/i);
        expect(executableSql).not.toMatch(/\bDELETE\s+FROM\b/i);

        // Todos los ADD COLUMN usan IF NOT EXISTS
        const addColLines = executableSql
            .split(/\r?\n/)
            .filter((line) => /\bADD\s+COLUMN\b/i.test(line));
        expect(addColLines.length).toBe(18);
        for (const line of addColLines) {
            expect(line).toMatch(/\bADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\b/i);
        }

        // Todos los ADD CONSTRAINT están protegidos por IF NOT EXISTS en pg_constraint
        const addConstraintCount = (executableSql.match(/\bADD\s+CONSTRAINT\b/gi) || []).length;
        const guardConstraintCount = (
            executableSql.match(/FROM pg_catalog\.pg_constraint/gi) || []
        ).length;
        expect(addConstraintCount).toBe(5);
        expect(guardConstraintCount).toBe(5);

        // Todas las CREATE POLICY tienen DROP POLICY IF EXISTS previo
        const createPolicyNames = Array.from(
            executableSql.matchAll(/CREATE POLICY "([^"]+)"/g),
            (m) => m[1],
        );
        expect(createPolicyNames.length).toBe(8);
        for (const polName of createPolicyNames) {
            expect(executableSql).toContain(`DROP POLICY IF EXISTS "${polName}"`);
        }

        // Preservación de OID de la vista en re-ejecución
        expect(executableSql).toContain("'atelier.stage1b_public_settings_view_oid'");
        expect(executableSql).toContain('el OID previo de public.v_atelier_public_settings fue alterado');
    });

    test('S1E-T01: Integración funcional — detección de cambios sin guardar y normalización de Instagram/porcentajes al guardar', async () => {
        expect(
            hasAtelierSettingsChanges(DEFAULT_ATELIER_SETTINGS, { ...DEFAULT_ATELIER_SETTINGS }),
        ).toBe(false);
        expect(
            hasAtelierSettingsChanges(
                {
                    ...DEFAULT_ATELIER_SETTINGS,
                    contact_email: ' INFO@BYKATHERINECARROLL.COM ',
                },
                DEFAULT_ATELIER_SETTINGS,
            ),
        ).toBe(false);
        expect(
            hasAtelierSettingsChanges(
                { ...DEFAULT_ATELIER_SETTINGS, tax_id: '901.234.567-8' },
                DEFAULT_ATELIER_SETTINGS,
            ),
        ).toBe(true);
        expect(
            hasAtelierSettingsChanges(
                { ...DEFAULT_ATELIER_SETTINGS, logo_storage_path: 'logo/atelier-logo-1-a.png' },
                DEFAULT_ATELIER_SETTINGS,
            ),
        ).toBe(true);
        expect(
            hasAtelierSettingsChanges(
                { ...DEFAULT_ATELIER_SETTINGS, default_tax_rate_pct: 19.5 },
                DEFAULT_ATELIER_SETTINGS,
            ),
        ).toBe(true);

        // Normalización de instagram_handle (@) y redondeo NUMERIC(5,2) en saveAtelierSettings
        const mock = createMockSupabaseClient({
            userId: 'designer-kath-id',
            role: 'designer',
        });
        const res = await saveAtelierSettings(
            {
                ...DEFAULT_ATELIER_SETTINGS,
                instagram_handle: 'carrollkatherine',
                default_advance_pct: 52.346,
                default_tax_rate_pct: 19.554,
            },
            undefined,
            { dbClient: mock.client },
        );
        expect(res.success).toBe(true);
        expect(mock.state.upserts[0].payload.instagram_handle).toBe('@carrollkatherine');
        expect(mock.state.upserts[0].payload.default_advance_pct).toBe(52.35);
        expect(mock.state.upserts[0].payload.default_tax_rate_pct).toBe(19.55);

        // Instagram vacío se preserva como cadena vacía (sin forzar valor por defecto al limpiar)
        const emptyIgRes = await saveAtelierSettings(
            { ...DEFAULT_ATELIER_SETTINGS, instagram_handle: '   ' },
            undefined,
            { dbClient: mock.client },
        );
        expect(emptyIgRes.success).toBe(true);
        expect(mock.state.upserts[1].payload.instagram_handle).toBe('');
    });

    test('S1E-T02: Integración funcional — ciclo de vida transaccional seguro del logotipo y fallback onError en consumidores', () => {
        const editorSrc = readWorkspaceFile('src/components/settings/AtelierSettingsEditor.tsx');
        const designerSettingsSrc = readWorkspaceFile('app/(designer)/settings.tsx');
        const adminSettingsSrc = readWorkspaceFile('app/(admin)/settings.tsx');

        // Durante la carga en Storage NO se borra el logotipo persistido en BD (solo el temporal sin guardar)
        expect(editorSrc).toContain('safePreviousToReplace');
        expect(editorSrc).toContain('pendingUploadedLogoPath !== persistedLogoPath');
        expect(editorSrc).toContain('onPendingUploadedLogoChange?.(result.storagePath)');

        // Ambas pantallas limpian el logotipo anterior únicamente después de confirmar guardado en BD,
        // y limpian el logotipo temporal sin guardar al descartar cambios
        for (const screenSrc of [designerSettingsSrc, adminSettingsSrc]) {
            expect(screenSrc).toContain('previousPersistedLogo');
            expect(screenSrc).toContain('removeBrandLogo(previousPersistedLogo)');
            expect(screenSrc).toContain('removeBrandLogo(pendingUploadedLogoPath)');
            expect(screenSrc).toContain('onDiscard={handleDiscard}');
        }

        // Fallback resiliente onError en todos los consumidores visuales de logotipo
        for (const consumerPath of [
            'src/components/settings/AtelierSettingsEditor.tsx',
            'src/components/PublicHeader.tsx',
            'src/components/PublicFooter.tsx',
            'src/components/commercial/PrintableQuoteModal.tsx',
        ]) {
            const src = readWorkspaceFile(consumerPath);
            expect(src).toContain('failedLogoUrl');
            expect(src).toContain('onError={() =>');
        }
    });

    test('S1E-T03: Integración funcional — hidratación reactiva de Mi Perfil (D5) y captura decimal fluida en parámetros comerciales', () => {
        const profileSrc = readWorkspaceFile(
            'src/components/settings/DesignerSelfProfileSection.tsx',
        );
        expect(profileSrc).toContain('const fullName = draftFullName ?? baseFullName;');
        expect(profileSrc).toContain('const phone = draftPhone ?? basePhone;');
        expect(profileSrc).toContain('disabled={saving || !hasChanges}');
        expect(profileSrc).toContain('Descartar');
        // D5 intacta: cero campos o llamadas de contraseña
        expect(profileSrc).not.toContain('updateUser(');
        expect(profileSrc).not.toContain('resetPasswordForEmail');

        const editorSrc = readWorkspaceFile('src/components/settings/AtelierSettingsEditor.tsx');
        expect(editorSrc).toContain('numericDrafts');
        expect(editorSrc).toContain('handleDecimalInput');
        expect(editorSrc).toContain('handleIntegerInput');
        expect(editorSrc).toContain('Tienes cambios sin guardar');
    });

    test('S1E-T04: Integración funcional — manejo visible de errores de carga con reintento y aislamiento M09 intacto', () => {
        for (const screenPath of ['app/(designer)/settings.tsx', 'app/(admin)/settings.tsx']) {
            const src = readWorkspaceFile(screenPath);
            expect(src).toContain('error: contextError');
            expect(src).toContain('refreshSettings');
            expect(src).toContain('Reintentar');
        }

        // Mantener 0 referencias a Storage en contexto y servicios accesibles desde app/(client)
        for (const path of [
            'src/context/AtelierSettingsContext.tsx',
            'src/services/settingsService.ts',
            'src/utils/atelierFormatters.ts',
        ]) {
            const src = readWorkspaceFile(path);
            expect(src).not.toMatch(/supabase\.storage|\.storage\.from\(/);
        }
    });
});
