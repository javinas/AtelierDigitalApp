// ==============================================================================
// ATELIER DIGITAL — SERVICIO DE RESPALDOS LOCALES DE BASE DE DATOS (ADMIN)
// Archivo: src/services/adminBackupService.ts
// ==============================================================================

import { Platform } from 'react-native';
import * as XLSX from 'xlsx';
import { supabase } from '../supabase';
import {
    buildSafeSqlInserts,
    resolveTablesForBackupModules,
} from '../utils/adminBackupHelpers';

export interface AdminBackupLogItem {
    id: string;
    created_by_email: string | null;
    format: 'zip_json_sql' | 'excel_xlsx' | 'cli_pg_dump';
    modules_included: string[];
    total_tables: number;
    total_rows: number;
    file_size_bytes: number;
    sha256_checksum: string | null;
    file_name: string;
    notes: string | null;
    created_at: string;
}

export interface BackupRunResult {
    ok: boolean;
    fileName?: string;
    totalTables?: number;
    totalRows?: number;
    fileSizeBytes?: number;
    sha256?: string | null;
    source?: 'edge_function' | 'local_rls_fallback';
    auditLogged?: boolean;
    auditWarning?: string | null;
    error?: string;
}

function triggerWebBlobDownload(blob: Blob, fileName: string): void {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function base64ToUint8Array(base64: string): Uint8Array {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
}

async function computeWebSha256(text: string): Promise<string | null> {
    try {
        if (typeof crypto !== 'undefined' && crypto.subtle) {
            const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
            return Array.from(new Uint8Array(buf))
                .map((b) => b.toString(16).padStart(2, '0'))
                .join('');
        }
    } catch {
        // Fallback silencioso si no hay SubtleCrypto
    }
    return null;
}

export async function fetchAdminBackupLogs(): Promise<AdminBackupLogItem[]> {
    try {
        const { data, error } = await supabase
            .from('admin_backup_logs')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(20);
        if (error || !data) return [];
        return data as AdminBackupLogItem[];
    } catch {
        return [];
    }
}

async function collectTablesViaClientRls(moduleKeys: string[]): Promise<{
    tables: Record<string, Record<string, unknown>[]>;
    totalRows: number;
    skipped: string[];
}> {
    const targetTables = resolveTablesForBackupModules(moduleKeys);
    const tables: Record<string, Record<string, unknown>[]> = {};
    const skipped: string[] = [];
    let totalRows = 0;

    await Promise.all(
        targetTables.map(async (tbl) => {
            try {
                const { data, error } = await supabase.from(tbl).select('*').limit(5000);
                if (error) {
                    skipped.push(tbl);
                    return;
                }
                const rows = (data || []) as Record<string, unknown>[];
                tables[tbl] = rows;
                totalRows += rows.length;
            } catch {
                skipped.push(tbl);
            }
        }),
    );

    return { tables, totalRows, skipped };
}

/**
 * Genera y descarga en disco local un respaldo estructurado (.ZIP con JSON + SQL
 * vía Edge Function, o paquete JSON+SQL directo si la Edge Function aún no está desplegada).
 */
export async function downloadDatabaseBackupArchive(
    moduleKeys: string[],
): Promise<BackupRunResult> {
    if (Platform.OS !== 'web') {
        return {
            ok: false,
            error: 'La descarga directa a disco local está disponible desde la versión Web (PC / Portátil / Tableta).',
        };
    }

    // 1. Intento principal: Edge Function segura admin-database-backup (ZIP real + SHA-256 + bitácora)
    try {
        const { data, error } = await supabase.functions.invoke('admin-database-backup', {
            body: { modules: moduleKeys, format: 'zip' },
        });
        if (!error && data?.ok && typeof data.zipBase64 === 'string') {
            const zipBytes = base64ToUint8Array(data.zipBase64);
            const blob = new Blob([zipBytes as unknown as BlobPart], { type: 'application/zip' });
            const fileName = String(data.fileName || 'atelier_backup.zip');
            triggerWebBlobDownload(blob, fileName);
            return {
                ok: true,
                fileName,
                totalTables: Number(data.manifest?.total_tables || 0),
                totalRows: Number(data.manifest?.total_rows || 0),
                fileSizeBytes: zipBytes.byteLength,
                sha256: data.sha256 || null,
                source: 'edge_function',
                auditLogged: true,
                auditWarning: null,
            };
        }
    } catch {
        // Continúa al fallback local autorizado por RLS
    }

    // 2. Fallback directo autorizado por RLS (descarga paquete JSON + SQL restaurable en local)
    const { tables, totalRows, skipped } = await collectTablesViaClientRls(moduleKeys);
    const tableNames = Object.keys(tables);
    if (tableNames.length === 0) {
        return {
            ok: false,
            error: 'No fue posible leer tablas para el respaldo. Despliega la Edge Function admin-database-backup para acceso completo.',
        };
    }

    const nowIso = new Date().toISOString();
    const stamp = nowIso.replace(/[:.]/g, '-').slice(0, 19);
    const sqlScript = [
        `-- ATELIER DIGITAL · BY KATHERINE CARROLL — RESPALDO LÓGICO`,
        `-- Generado: ${nowIso}`,
        `-- Módulos: ${moduleKeys.join(', ')}`,
        'BEGIN;\n',
        ...tableNames.map((t) => buildSafeSqlInserts(t, tables[t])),
        'COMMIT;\n',
    ].join('\n');

    const bundle = {
        manifest: {
            app: 'By Katherine Carroll · Atelier Digital',
            generated_at: nowIso,
            modules_included: moduleKeys,
            total_tables: tableNames.length,
            total_rows: totalRows,
            skipped_tables: skipped,
            secrets_excluded: true,
        },
        tables,
        restore_sql: sqlScript,
    };

    const serialized = JSON.stringify(bundle, null, 2);
    const checksum = await computeWebSha256(serialized);
    const fileName = `atelier_backup_local_${stamp}.json`;
    const blob = new Blob([serialized], { type: 'application/json;charset=utf-8' });
    triggerWebBlobDownload(blob, fileName);

    // Registrar en bitácora si ya existe la tabla y reportar con honestidad si falló
    let auditLogged = false;
    let auditWarning: string | null = null;
    try {
        const { data: u } = await supabase.auth.getUser();
        const { error: logErr } = await supabase.from('admin_backup_logs').insert({
            created_by: u?.user?.id || null,
            created_by_email: u?.user?.email || null,
            format: 'zip_json_sql',
            modules_included: moduleKeys,
            total_tables: tableNames.length,
            total_rows: totalRows,
            file_size_bytes: blob.size,
            sha256_checksum: checksum,
            file_name: fileName,
            notes: 'Respaldo lógico local (JSON + SQL embebido)',
        });
        if (logErr) {
            auditWarning = logErr.message;
        } else {
            auditLogged = true;
        }
    } catch (err: any) {
        auditWarning = err?.message || 'No fue posible registrar el evento en la bitácora.';
    }

    return {
        ok: true,
        fileName,
        totalTables: tableNames.length,
        totalRows,
        fileSizeBytes: blob.size,
        sha256: checksum,
        source: 'local_rls_fallback',
        auditLogged,
        auditWarning,
    };
}

/**
 * Genera y descarga un libro Excel (.xlsx) multi-hoja para auditoría offline.
 */
export async function downloadDatabaseBackupExcel(
    moduleKeys: string[],
): Promise<BackupRunResult> {
    if (Platform.OS !== 'web') {
        return {
            ok: false,
            error: 'La descarga de Excel (.xlsx) está disponible desde la versión Web.',
        };
    }

    let tables: Record<string, Record<string, unknown>[]> = {};
    let totalRows = 0;
    let source: 'edge_function' | 'local_rls_fallback' = 'edge_function';

    try {
        const { data, error } = await supabase.functions.invoke('admin-database-backup', {
            body: { modules: moduleKeys, format: 'json' },
        });
        if (!error && data?.ok && data.tables) {
            tables = data.tables as Record<string, Record<string, unknown>[]>;
            totalRows = Number(data.manifest?.total_rows || 0);
        } else {
            throw new Error('fallback');
        }
    } catch {
        source = 'local_rls_fallback';
        const local = await collectTablesViaClientRls(moduleKeys);
        tables = local.tables;
        totalRows = local.totalRows;
    }

    const tableNames = Object.keys(tables);
    if (tableNames.length === 0) {
        return { ok: false, error: 'No se obtuvieron tablas para exportar a Excel.' };
    }

    const wb = XLSX.utils.book_new();
    const nowIso = new Date().toISOString();
    const stamp = nowIso.replace(/[:.]/g, '-').slice(0, 19);

    const summaryRows = tableNames.map((t) => ({
        Tabla: t,
        Registros: tables[t].length,
        FechaRespaldo: nowIso.slice(0, 19).replace('T', ' '),
    }));
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    wsSummary['!cols'] = [{ wch: 34 }, { wch: 12 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen Backup');

    const usedNames = new Set<string>(['Resumen Backup']);
    for (const tbl of tableNames) {
        const rows = tables[tbl];
        if (!rows.length) continue;
        // Normalizar objetos anidados para que Excel los muestre legibles
        const flatRows = rows.map((r) => {
            const out: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(r)) {
                out[k] = v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
            }
            return out;
        });
        let sheetName = tbl.replace(/[:\\/?*[\]]/g, '_').slice(0, 31);
        let idx = 2;
        while (usedNames.has(sheetName)) {
            sheetName = `${tbl.slice(0, 27)}_${idx}`;
            idx += 1;
        }
        usedNames.add(sheetName);
        const ws = XLSX.utils.json_to_sheet(flatRows);
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
    }

    const fileName = `atelier_backup_auditoria_${stamp}.xlsx`;
    XLSX.writeFile(wb, fileName);

    let auditLogged = source === 'edge_function';
    let auditWarning: string | null = null;
    if (source === 'local_rls_fallback') {
        try {
            const { data: u } = await supabase.auth.getUser();
            const { error: logErr } = await supabase.from('admin_backup_logs').insert({
                created_by: u?.user?.id || null,
                created_by_email: u?.user?.email || null,
                format: 'excel_xlsx',
                modules_included: moduleKeys,
                total_tables: tableNames.length,
                total_rows: totalRows,
                file_size_bytes: 0,
                sha256_checksum: null,
                file_name: fileName,
                notes: 'Auditoría Excel generada en local (modo alternativo RLS)',
            });
            if (logErr) {
                auditWarning = logErr.message;
            } else {
                auditLogged = true;
            }
        } catch (err: any) {
            auditWarning = err?.message || 'No fue posible registrar el evento en la bitácora.';
        }
    }

    return {
        ok: true,
        fileName,
        totalTables: tableNames.length,
        totalRows,
        source,
        auditLogged,
        auditWarning,
    };
}
