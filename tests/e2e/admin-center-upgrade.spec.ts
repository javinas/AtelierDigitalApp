import { expect, test } from '@playwright/test';
import {
    ADMIN_BACKUP_MODULES,
    buildSafeSqlInserts,
    formatBytesCompact,
    isAllowedBackupTable,
    resolveTablesForBackupModules,
    validateAdminUserUpdate,
} from '../../src/utils/adminBackupHelpers';

test.describe('Admin Center Upgrade — Backups & Full User Editing Helpers', () => {
    test('blocks secret, vault, credential, and password tables from backup export', () => {
        expect(isAllowedBackupTable('marketing_email_secrets')).toBe(false);
        expect(isAllowedBackupTable('atelier_email_accounts')).toBe(false);
        expect(isAllowedBackupTable('vault_decrypted_secrets')).toBe(false);
        expect(isAllowedBackupTable('auth_user_tokens')).toBe(false);
        expect(isAllowedBackupTable('some_api_keys_table')).toBe(false);
        expect(isAllowedBackupTable('user_passwords')).toBe(false);

        expect(isAllowedBackupTable('clients')).toBe(true);
        expect(isAllowedBackupTable('creations')).toBe(true);
        expect(isAllowedBackupTable('marketing_campaigns')).toBe(true);
        expect(isAllowedBackupTable('personal_finance_transactions')).toBe(true);
    });

    test('default backup modules exclude M14 personal finance unless explicitly checked', () => {
        const defaultKeys = ADMIN_BACKUP_MODULES.filter((m) => m.defaultSelected).map((m) => m.key);
        expect(defaultKeys).not.toContain('m14_personal_dr');

        const defaultTables = resolveTablesForBackupModules(defaultKeys);
        expect(defaultTables).toContain('clients');
        expect(defaultTables).toContain('creations');
        expect(defaultTables).toContain('marketing_campaigns');
        expect(defaultTables).not.toContain('personal_finance_transactions');
        expect(defaultTables).not.toContain('marketing_email_secrets');
        expect(defaultTables).not.toContain('atelier_email_accounts');

        const drTables = resolveTablesForBackupModules([...defaultKeys, 'm14_personal_dr']);
        expect(drTables).toContain('personal_finance_transactions');
        expect(drTables).not.toContain('marketing_email_secrets');
    });

    test('generates safe idempotent SQL inserts with proper escaping and rejects forbidden tables', () => {
        const sql = buildSafeSqlInserts('clients', [
            {
                id: '11111111-1111-1111-1111-111111111111',
                full_name: "Ana O'Connor",
                notes: null,
                is_active: true,
                meta: { vip: true },
            },
        ]);
        expect(sql).toContain('INSERT INTO public."clients"');
        expect(sql).toContain("'Ana O''Connor'");
        expect(sql).toContain('NULL');
        expect(sql).toContain('TRUE');
        expect(sql).toContain('::jsonb');
        expect(sql).toContain('ON CONFLICT DO NOTHING;');

        const blockedSql = buildSafeSqlInserts('marketing_email_secrets', [{ id: '1' }]);
        expect(blockedSql).not.toContain('INSERT INTO');
        expect(blockedSql).toContain('omitida');
    });

    test('formats byte sizes compactly for backup audit display', () => {
        expect(formatBytesCompact(0)).toBe('0 B');
        expect(formatBytesCompact(512)).toBe('512 B');
        expect(formatBytesCompact(2048)).toBe('2.0 KB');
        expect(formatBytesCompact(3 * 1024 * 1024)).toBe('3.00 MB');
    });

    test('protects Main Admin against demotion/suspension while allowing profile edits', () => {
        const mainAdminId = '0b57041f-3a3e-40c5-8dc9-74300484a974';

        // Cannot demote main admin
        const demoteRes = validateAdminUserUpdate({
            targetUserId: mainAdminId,
            targetEmail: 'jairo.vinas@gmail.com',
            callerUserId: mainAdminId,
            fullName: 'Jairo Viñas',
            email: 'jairo.vinas@gmail.com',
            role: 'designer',
            isSuspended: false,
        });
        expect(demoteRes.ok).toBe(false);

        // Cannot suspend main admin
        const suspendRes = validateAdminUserUpdate({
            targetUserId: mainAdminId,
            targetEmail: 'jairo.vinas@gmail.com',
            callerUserId: mainAdminId,
            fullName: 'Jairo Viñas',
            email: 'jairo.vinas@gmail.com',
            role: 'admin',
            isSuspended: true,
        });
        expect(suspendRes.ok).toBe(false);

        // Can update own name/phone/city while remaining active admin
        const ownEditRes = validateAdminUserUpdate({
            targetUserId: mainAdminId,
            targetEmail: 'jairo.vinas@gmail.com',
            callerUserId: mainAdminId,
            fullName: 'Jairo Armando Viñas Pérez',
            email: 'jairo.vinas@gmail.com',
            role: 'admin',
            isSuspended: false,
        });
        expect(ownEditRes.ok).toBe(true);

        // Rejects invalid email or short temporary password
        const badEmail = validateAdminUserUpdate({
            targetUserId: 'user-2',
            targetEmail: 'clienta@test.com',
            callerUserId: mainAdminId,
            fullName: 'Clienta',
            email: 'correo-invalido',
            role: 'client',
            isSuspended: false,
        });
        expect(badEmail.ok).toBe(false);

        const shortPass = validateAdminUserUpdate({
            targetUserId: 'user-2',
            targetEmail: 'clienta@test.com',
            callerUserId: mainAdminId,
            fullName: 'Clienta',
            email: 'clienta@bykatherinecarroll.com',
            role: 'client',
            newPassword: '123',
            isSuspended: false,
        });
        expect(shortPass.ok).toBe(false);

        // Accepts full edit of another user (including suspension or password reset)
        const validOther = validateAdminUserUpdate({
            targetUserId: 'user-2',
            targetEmail: 'clienta@test.com',
            callerUserId: mainAdminId,
            fullName: 'Camila Mendoza',
            email: 'camila@bykatherinecarroll.com',
            role: 'designer',
            newPassword: 'TempPass2026!',
            isSuspended: true,
        });
        expect(validOther.ok).toBe(true);
    });
});
