import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { buildActionableAlerts } from '../../src/utils/executiveDashboardEngine';

test.describe('M11 Paquete Completo — Alertas M10/M15/Legado/M04 y Aislamiento M14', () => {
    test('mantiene compatibilidad hacia atrás con los 5 contadores base', () => {
        const alerts = buildActionableAlerts({
            upcomingAppointmentsCount: 1,
            pendingRegistrationsCount: 2,
            pendingPortalInteractionsCount: 1,
            criticalMaterialsCount: 3,
            deliveriesWithBalanceOrPendingCount: 1,
        });
        expect(alerts).toHaveLength(5);
        expect(alerts[0].id).toBe('alert_landing_registrations');
    });

    test('prioriza Habeas Data M10 (high) e incluye alertas de M15, M04 y Legado', () => {
        const alerts = buildActionableAlerts({
            upcomingAppointmentsCount: 0,
            pendingRegistrationsCount: 1,
            pendingPortalInteractionsCount: 0,
            criticalMaterialsCount: 0,
            deliveriesWithBalanceOrPendingCount: 0,
            pendingHabeasDataCount: 2,
            overdueScheduledCampaignsCount: 1,
            marketingBouncedOrComplainedCount: 3,
            archivePendingCurationsCount: 4,
            designMoodboardsPendingCount: 5,
        });

        expect(alerts[0].id).toBe('alert_m10_habeas_data');
        expect(alerts[0].severity).toBe('high');
        expect(alerts[0].moduleCode).toBe('M10');
        expect(alerts.some((a) => a.id === 'alert_m15_scheduled_campaigns' && a.moduleCode === 'M15')).toBe(true);
        expect(alerts.some((a) => a.id === 'alert_m15_bounces_suppressed' && a.moduleCode === 'M15')).toBe(true);
        expect(alerts.some((a) => a.id === 'alert_m04_design_pending' && a.moduleCode === 'M04')).toBe(true);
        expect(alerts.some((a) => a.id === 'alert_legado_curation' && a.moduleCode === 'LEGADO')).toBe(true);
    });

    test('preserva aislamiento estricto de M14 (personal_finance) en motor, servicio y Edge Function M11', () => {
        const root = process.cwd();
        const files = [
            'src/utils/executiveDashboardEngine.ts',
            'src/services/executiveDashboardService.ts',
            'supabase/functions/m11-integration-health/index.ts',
        ];
        for (const rel of files) {
            const content = fs.readFileSync(path.resolve(root, rel), 'utf8');
            expect(content).not.toMatch(/personal_finance|personalFinance/);
        }
    });
});
