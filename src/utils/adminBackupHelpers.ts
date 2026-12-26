// ==============================================================================
// ATELIER DIGITAL — UTILIDADES PURAS: RESPALDO LOCAL Y EDICIÓN DE USUARIOS ADMIN
// Archivo: src/utils/adminBackupHelpers.ts
// ==============================================================================

import { UserRole } from '../types/auth';

export const MAIN_ADMIN_PROTECTED_EMAIL = 'jairo.vinas@gmail.com';
export const MAIN_ADMIN_PROTECTED_ID = '0b57041f-3a3e-40c5-8dc9-74300484a974';

export const FORBIDDEN_BACKUP_TABLES = new Set<string>([
    'marketing_email_secrets',
    'vault',
    'decrypted_secrets',
    'secrets',
    'atelier_email_accounts', // contiene referencias vault_secret_id
]);

export interface BackupModuleDefinition {
    key: string;
    label: string;
    code: string;
    description: string;
    tables: string[];
    defaultSelected: boolean;
    isSensitivePersonal?: boolean;
}

export const ADMIN_BACKUP_MODULES: BackupModuleDefinition[] = [
    {
        key: 'core_users',
        code: 'CORE',
        label: 'Usuarios, Configuración e Identidad',
        description: 'Perfiles, ajustes del Atelier, logo, portada y secuencias.',
        tables: ['profiles', 'atelier_settings', 'atelier_document_sequences'],
        defaultSelected: true,
    },
    {
        key: 'm01_clients',
        code: 'M01',
        label: 'Clientas & Sesiones Corporales',
        description: 'Directorio de clientas, fichas dependientes y medidas.',
        tables: ['clients', 'client_profiles', 'client_measurement_sessions'],
        defaultSelected: true,
    },
    {
        key: 'm02_patterns',
        code: 'M02',
        label: 'Patronaje CAD & Banco de Patrones',
        description: 'Definiciones paramétricas, trazados y banco CAD.',
        tables: ['pattern_definitions', 'pattern_runs', 'pattern_cad_bank'],
        defaultSelected: true,
    },
    {
        key: 'm03_creations',
        code: 'M03',
        label: 'Creaciones & Cotizaciones',
        description: 'Encargos de alta costura, cotizaciones y perfiles comerciales.',
        tables: ['creations', 'commercial_quotes', 'creation_commercial_profiles'],
        defaultSelected: true,
    },
    {
        key: 'm04_design',
        code: 'M04',
        label: 'Estudio de Diseño & Moodboards',
        description: 'Biblioteca visual, tableros de inspiración y piezas.',
        tables: ['design_library_items', 'creation_moodboards', 'moodboard_items'],
        defaultSelected: true,
    },
    {
        key: 'm05_materials',
        code: 'M05',
        label: 'Materiales, Telas & Proveedores',
        description: 'Inventario textil, proveedores y movimientos de stock.',
        tables: ['atelier_suppliers', 'atelier_materials', 'atelier_material_movements'],
        defaultSelected: true,
    },
    {
        key: 'm06_fittings',
        code: 'M06',
        label: 'Pruebas de Calce & Ajustes',
        description: 'Sesiones de fitting, anotaciones y entregas.',
        tables: ['atelier_fitting_sessions', 'atelier_fitting_adjustments'],
        defaultSelected: true,
    },
    {
        key: 'm07_finances',
        code: 'M07',
        label: 'Finanzas & Costos del Atelier',
        description: 'Recaudos, anticipos, egresos y tasas TRM.',
        tables: ['atelier_financial_payments', 'atelier_expenses', 'atelier_currency_rates'],
        defaultSelected: true,
    },
    {
        key: 'm08_agenda',
        code: 'M08',
        label: 'Agenda Unificada & Citas',
        description: 'Citas de taller, entregas y recordatorios.',
        tables: ['atelier_appointments'],
        defaultSelected: true,
    },
    {
        key: 'm09_portal_legal',
        code: 'M09/M10',
        label: 'Portal VIP, Registros & Habeas Data',
        description: 'Accesos portal, permisos, consentimientos Ley 1581 y consultas.',
        tables: [
            'client_portal_access',
            'client_portal_permissions',
            'client_portal_interactions',
            'client_registration_reviews',
            'user_legal_consents',
            'contact_inquiries',
        ],
        defaultSelected: true,
    },
    {
        key: 'm12_journal',
        code: 'M12',
        label: 'The Journal (Eventos, Noticias & Prensa)',
        description: 'Eventos Runway 7, publicaciones editoriales y fuentes.',
        tables: ['editorial_events', 'editorial_posts', 'editorial_sources'],
        defaultSelected: true,
    },
    {
        key: 'm15_campaigns',
        code: 'M15',
        label: 'Campañas, Boletines & Opt-In',
        description: 'Campañas de correo, audiencia Opt-In, métricas y bajas.',
        tables: [
            'marketing_email_config',
            'marketing_email_preferences',
            'marketing_campaigns',
            'marketing_campaign_recipients',
            'marketing_campaign_events',
        ],
        defaultSelected: true,
    },
    {
        key: 'legado_archive',
        code: 'LEGADO',
        label: 'Archivo Histórico & Legado',
        description: 'Piezas curadas, períodos, lotes de importación y medios.',
        tables: [
            'brand_archive_periods',
            'brand_archive_import_batches',
            'brand_archive_entries',
            'brand_archive_media',
        ],
        defaultSelected: true,
    },
    {
        key: 'm14_personal_dr',
        code: 'M14 (DR)',
        label: 'Finanzas Personales M14 (Solo Recuperación)',
        description: 'Espacio privado de Katherine — incluir únicamente para copia de recuperación ante desastres.',
        tables: [
            'personal_finance_workspaces',
            'personal_finance_accounts',
            'personal_finance_categories',
            'personal_finance_transactions',
            'personal_finance_budgets',
        ],
        defaultSelected: false,
        isSensitivePersonal: true,
    },
];

export function isAllowedBackupTable(tableName: string): boolean {
    const clean = (tableName || '').trim().toLowerCase();
    if (!clean) return false;
    if (FORBIDDEN_BACKUP_TABLES.has(clean)) return false;
    if (
        clean.includes('secret') ||
        clean.includes('vault') ||
        clean.includes('password') ||
        clean.includes('token') ||
        clean.includes('credential') ||
        clean.includes('api_key')
    ) {
        return false;
    }
    return true;
}

export function resolveTablesForBackupModules(moduleKeys: string[]): string[] {
    const selected = new Set(moduleKeys);
    const result = new Set<string>();
    for (const mod of ADMIN_BACKUP_MODULES) {
        if (!selected.has(mod.key)) continue;
        for (const tbl of mod.tables) {
            if (isAllowedBackupTable(tbl)) {
                result.add(tbl);
            }
        }
    }
    return Array.from(result);
}

export function sqlEscapeLiteral(val: unknown): string {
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

export function buildSafeSqlInserts(tableName: string, rows: Record<string, unknown>[]): string {
    if (!isAllowedBackupTable(tableName)) {
        return `-- Tabla omitida por política de seguridad: ${tableName}\n`;
    }
    if (!rows.length) return `-- Tabla public.${tableName}: 0 registros\n`;
    const lines: string[] = [`-- Tabla public.${tableName} (${rows.length} registros)`];
    for (const row of rows) {
        const cols = Object.keys(row);
        if (cols.length === 0) continue;
        const colList = cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ');
        const valList = cols.map((c) => sqlEscapeLiteral(row[c])).join(', ');
        lines.push(`INSERT INTO public."${tableName}" (${colList}) VALUES (${valList}) ON CONFLICT DO NOTHING;`);
    }
    lines.push('');
    return lines.join('\n');
}

export function formatBytesCompact(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface ValidateAdminUserUpdateInput {
    targetUserId: string;
    targetOriginalEmail?: string | null;
    callerUserId?: string | null;
    fullName: string;
    email: string;
    role: UserRole;
    newPassword?: string;
    isSuspended?: boolean;
}

export function validateAdminUserUpdate(
    input: ValidateAdminUserUpdateInput,
): { ok: true } | { ok: false; error: string } {
    const cleanName = (input.fullName || '').trim();
    const cleanEmail = (input.email || '').trim().toLowerCase();
    const cleanPass = (input.newPassword || '').trim();
    const origEmail = (input.targetOriginalEmail || '').trim().toLowerCase();

    if (!cleanName || cleanName.length < 2) {
        return { ok: false, error: 'El nombre completo debe tener al menos 2 caracteres.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, error: 'Ingresa un correo electrónico válido.' };
    }
    if (cleanPass && cleanPass.length < 6) {
        return { ok: false, error: 'La nueva contraseña debe tener al menos 6 caracteres.' };
    }
    const isMainAdmin =
        input.targetUserId === MAIN_ADMIN_PROTECTED_ID ||
        origEmail === MAIN_ADMIN_PROTECTED_EMAIL;

    if (isMainAdmin && input.role !== 'admin') {
        return {
            ok: false,
            error: 'El rol del Administrador Principal está protegido y no puede degradarse.',
        };
    }
    if (input.callerUserId && input.targetUserId === input.callerUserId && input.role !== 'admin') {
        return { ok: false, error: 'No puedes retirar tus propios privilegios de administrador.' };
    }
    if ((isMainAdmin || (input.callerUserId && input.targetUserId === input.callerUserId)) && input.isSuspended) {
        return {
            ok: false,
            error: 'No es posible suspender al Administrador Principal ni tu propia cuenta.',
        };
    }
    return { ok: true };
}
