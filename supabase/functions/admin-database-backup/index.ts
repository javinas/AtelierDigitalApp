// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: RESPALDO DE BASE DE DATOS A DISCO LOCAL
// Archivo: supabase/functions/admin-database-backup/index.ts
// ==============================================================================
// Exclusiva para usuarios autenticados con role = 'admin'.
// - Exporta las tablas operativas solicitadas por módulo en formato:
//     · 'zip': archivo .ZIP con 1 JSON por tabla + manifest.json (SHA-256) + restore_data.sql
//     · 'json': paquete JSON estructurado para generar Excel (.xlsx) en el navegador
// - Excluye SIEMPRE tablas de secretos (marketing_email_secrets, vault, claves).
// - Registra auditoría automática en public.admin_backup_logs.
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import JSZip from 'npm:jszip@3.10.1';

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const FORBIDDEN_SECRET_TABLES = new Set([
    'marketing_email_secrets',
    'vault',
    'decrypted_secrets',
    'secrets',
    'atelier_email_accounts',
]);

function isSafeBackupTableName(tableName: string): boolean {
    const clean = tableName.toLowerCase();
    if (FORBIDDEN_SECRET_TABLES.has(clean)) return false;
    return !(
        clean.includes('secret') ||
        clean.includes('vault') ||
        clean.includes('password') ||
        clean.includes('token') ||
        clean.includes('credential') ||
        clean.includes('api_key')
    );
}

const BACKUP_MODULE_TABLES: Record<string, string[]> = {
    core_users: ['profiles', 'atelier_settings', 'atelier_document_sequences'],
    m01_clients: ['clients', 'client_profiles', 'client_measurement_sessions'],
    m02_patterns: ['pattern_definitions', 'pattern_runs', 'pattern_cad_bank'],
    m03_creations: ['creations', 'commercial_quotes', 'creation_commercial_profiles'],
    m04_design: ['design_library_items', 'creation_moodboards', 'moodboard_items'],
    m05_materials: ['atelier_suppliers', 'atelier_materials', 'atelier_material_movements'],
    m06_fittings: ['atelier_fitting_sessions', 'atelier_fitting_adjustments'],
    m07_finances: ['atelier_financial_payments', 'atelier_expenses', 'atelier_currency_rates'],
    m08_agenda: ['atelier_appointments'],
    m09_portal_legal: [
        'client_portal_access',
        'client_portal_permissions',
        'client_portal_interactions',
        'client_registration_reviews',
        'user_legal_consents',
        'contact_inquiries',
    ],
    m12_journal: ['editorial_events', 'editorial_posts', 'editorial_sources'],
    m15_campaigns: [
        'marketing_email_config',
        'marketing_email_preferences',
        'marketing_campaigns',
        'marketing_campaign_recipients',
        'marketing_campaign_events',
    ],
    legado_archive: [
        'brand_archive_periods',
        'brand_archive_import_batches',
        'brand_archive_entries',
        'brand_archive_media',
    ],
    // Opcional solo si el Administrador lo marca explícitamente para recuperación ante desastres
    m14_personal_dr: [
        'personal_finance_workspaces',
        'personal_finance_accounts',
        'personal_finance_categories',
        'personal_finance_transactions',
        'personal_finance_budgets',
    ],
};

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
        },
    });
}

function sqlLiteral(val: unknown): string {
    if (val === null || val === undefined) return 'NULL';
    if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
    if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
    if (Array.isArray(val)) {
        if (val.every((x) => typeof x === 'string' || typeof x === 'number')) {
            const inner = val.map((x) => `'${String(x).replace(/'/g, "''")}'`).join(', ');
            return `ARRAY[${inner}]`;
        }
        return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
    }
    if (typeof val === 'object') {
        return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
    }
    return `'${String(val).replace(/'/g, "''")}'`;
}

function buildSqlInsertsForTable(tableName: string, rows: Record<string, unknown>[]): string {
    if (!rows.length) return `-- Tabla public.${tableName}: 0 registros\n`;
    const lines: string[] = [`-- Tabla public.${tableName} (${rows.length} registros)`];
    for (const row of rows) {
        const cols = Object.keys(row);
        if (cols.length === 0) continue;
        const colList = cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ');
        const valList = cols.map((c) => sqlLiteral(row[c])).join(', ');
        lines.push(`INSERT INTO public."${tableName}" (${colList}) VALUES (${valList}) ON CONFLICT DO NOTHING;`);
    }
    lines.push('');
    return lines.join('\n');
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
    const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: CORS_HEADERS });
    }
    if (req.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Método no permitido. Use POST.' }, 405);
    }

    try {
        const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
        const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
        const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
        if (!supabaseUrl || !serviceKey) {
            return jsonResponse({ ok: false, error: 'Configuración de servidor incompleta.' }, 500);
        }

        const authHeader = req.headers.get('authorization') || '';
        if (!authHeader.startsWith('Bearer ')) {
            return jsonResponse({ ok: false, error: 'Autenticación requerida.' }, 401);
        }
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();

        const userClient = createClient(supabaseUrl, anonKey || serviceKey, {
            auth: { persistSession: false },
        });
        const { data: authData, error: authErr } = await userClient.auth.getUser(token);
        if (authErr || !authData?.user) {
            return jsonResponse({ ok: false, error: 'Sesión inválida o expirada.' }, 401);
        }

        const adminClient = createClient(supabaseUrl, serviceKey, {
            auth: { persistSession: false },
        });
        const { data: caller } = await adminClient
            .from('profiles')
            .select('id, email, role')
            .eq('id', authData.user.id)
            .single();

        if (!caller || caller.role !== 'admin') {
            return jsonResponse(
                { ok: false, error: 'Acceso denegado: solo el Administrador puede generar respaldos.' },
                403,
            );
        }

        const body = await req.json().catch(() => ({}));
        const format = body?.format === 'json' ? 'json' : 'zip';
        const defaultModules = Object.keys(BACKUP_MODULE_TABLES).filter(
            (k) => k !== 'm14_personal_dr',
        );
        const requestedModules: string[] =
            Array.isArray(body?.modules) && body.modules.length > 0
                ? body.modules.filter((m: unknown) => typeof m === 'string' && Boolean(BACKUP_MODULE_TABLES[m]))
                : defaultModules;

        const targetTables = Array.from(
            new Set(
                requestedModules
                    .flatMap((m) => BACKUP_MODULE_TABLES[m] || [])
                    .filter((t) => isSafeBackupTableName(t)),
            ),
        );

        const tablesData: Record<string, Record<string, unknown>[]> = {};
        const tableCounts: Record<string, number> = {};
        const skippedTables: string[] = [];

        await Promise.all(
            targetTables.map(async (tableName) => {
                const { data, error } = await adminClient
                    .from(tableName)
                    .select('*')
                    .limit(5000);
                if (error) {
                    skippedTables.push(tableName);
                    return;
                }
                const rows = (data || []) as Record<string, unknown>[];
                tablesData[tableName] = rows;
                tableCounts[tableName] = rows.length;
            }),
        );

        const nowIso = new Date().toISOString();
        const stamp = nowIso.replace(/[:.]/g, '-').slice(0, 19);
        const totalTables = Object.keys(tablesData).length;
        const totalRows = Object.values(tableCounts).reduce((a, b) => a + b, 0);

        const manifest = {
            app: 'By Katherine Carroll · Atelier Digital',
            generated_at: nowIso,
            generated_by: caller.email,
            modules_included: requestedModules,
            total_tables: totalTables,
            total_rows: totalRows,
            table_counts: tableCounts,
            skipped_tables: skippedTables,
            secrets_excluded: true,
        };

        if (format === 'json') {
            const payloadStr = JSON.stringify({ manifest, tables: tablesData });
            const checksum = await sha256Hex(new TextEncoder().encode(payloadStr));
            const fileName = `atelier_backup_excel_${stamp}.xlsx`;
            await adminClient.from('admin_backup_logs').insert({
                created_by: caller.id,
                created_by_email: caller.email,
                format: 'excel_xlsx',
                modules_included: requestedModules,
                total_tables: totalTables,
                total_rows: totalRows,
                file_size_bytes: payloadStr.length,
                sha256_checksum: checksum,
                file_name: fileName,
            });
            return jsonResponse({
                ok: true,
                manifest: { ...manifest, sha256_checksum: checksum },
                tables: tablesData,
            });
        }

        // Generar archivo ZIP con JSON por tabla + restore_data.sql + manifest.json
        const zip = new JSZip();
        const sqlParts: string[] = [
            `-- ATELIER DIGITAL · BY KATHERINE CARROLL — RESPALDO LÓGICO DE DATOS`,
            `-- Generado: ${nowIso} por ${caller.email}`,
            `-- Módulos: ${requestedModules.join(', ')}`,
            `-- NOTA: Excluye secretos/Vault. Usar sobre esquema migrado.`,
            `BEGIN;\n`,
        ];

        for (const [tableName, rows] of Object.entries(tablesData)) {
            zip.file(`tables/${tableName}.json`, JSON.stringify(rows, null, 2));
            sqlParts.push(buildSqlInsertsForTable(tableName, rows));
        }
        sqlParts.push('COMMIT;\n');
        zip.file('restore_data.sql', sqlParts.join('\n'));
        zip.file('manifest.json', JSON.stringify(manifest, null, 2));

        const zipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
        const checksum = await sha256Hex(zipBytes);
        const fileName = `atelier_backup_${stamp}.zip`;

        await adminClient.from('admin_backup_logs').insert({
            created_by: caller.id,
            created_by_email: caller.email,
            format: 'zip_json_sql',
            modules_included: requestedModules,
            total_tables: totalTables,
            total_rows: totalRows,
            file_size_bytes: zipBytes.byteLength,
            sha256_checksum: checksum,
            file_name: fileName,
        });

        // Devolver ZIP codificado en base64 dentro de JSON para manejo uniforme en supabase.functions.invoke
        let bin = '';
        for (let i = 0; i < zipBytes.length; i += 1) {
            bin += String.fromCharCode(zipBytes[i]);
        }
        const zipBase64 = btoa(bin);

        return jsonResponse({
            ok: true,
            fileName,
            fileSizeBytes: zipBytes.byteLength,
            sha256: checksum,
            manifest,
            zipBase64,
        });
    } catch (err: any) {
        return jsonResponse(
            { ok: false, error: err?.message || 'Error generando respaldo de base de datos.' },
            500,
        );
    }
});
