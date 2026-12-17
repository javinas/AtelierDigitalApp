// ==============================================================================
// ATELIER DIGITAL — PRUEBAS UNITARIAS Y DE AISLAMIENTO: M11 EJECUTIVO
// Archivo: src/utils/__tests__/executiveDashboardEngine.test.ts
// ==============================================================================

import { test, expect } from '@playwright/test';
import type { ExecutiveDashboardSnapshot } from '../../types/executiveDashboard';
import {
    buildActionableAlerts,
    buildExecutiveCsv,
    computeCreationsTrendPoints,
    computeCycleTimeAndRetention,
    computeExecutiveFunnel,
    computeFirstTimeFitAccuracy,
    computeStageDistribution,
} from '../executiveDashboardEngine';

declare const process: { cwd: () => string };
declare const require: (id: string) => {
    readFileSync: (filePath: string, encoding: string) => string;
    resolve: (...segments: string[]) => string;
};

test.describe('M11 executiveDashboardEngine — cálculos puros y seguridad', () => {
    test('construye el embudo integral manejando GA4 disponible o null sin inventar datos', () => {
        const funnelWithGa4 = computeExecutiveFunnel({
            ga4Visitors: 1200,
            landingRequestsCount: 60,
            clientsCount: 30,
            creationsCount: 15,
            deliveriesCount: 9,
        });

        expect(funnelWithGa4).toHaveLength(5);
        expect(funnelWithGa4[0].count).toBe(1200);
        expect(funnelWithGa4[1].conversionFromPrevPct).toBe(5);
        expect(funnelWithGa4[2].conversionFromPrevPct).toBe(50);
        expect(funnelWithGa4[3].conversionFromPrevPct).toBe(50);
        expect(funnelWithGa4[4].conversionFromPrevPct).toBe(60);

        const funnelWithoutGa4 = computeExecutiveFunnel({
            ga4Visitors: null,
            landingRequestsCount: 20,
            clientsCount: 10,
            creationsCount: 4,
            deliveriesCount: 2,
        });
        expect(funnelWithoutGa4[0].count).toBeNull();
        expect(funnelWithoutGa4[1].conversionFromPrevPct).toBeNull();
        expect(funnelWithoutGa4[2].conversionFromPrevPct).toBe(50);
    });

    test('distribuye etapas operativas excluyendo canceladas y calcula porcentajes reales', () => {
        const { metrics, totalTracked } = computeStageDistribution([
            { id: 'c1', status: 'draft' },
            { id: 'c2', status: 'active' },
            { id: 'c3', status: 'production' },
            { id: 'c4', status: 'fitting' },
            { id: 'c5', status: 'completed' },
            { id: 'c6', status: 'cancelled' },
        ]);

        expect(totalTracked).toBe(5);
        expect(metrics.find((m) => m.key === 'design')?.count).toBe(2);
        expect(metrics.find((m) => m.key === 'design')?.percentage).toBe(40);
        expect(metrics.find((m) => m.key === 'production')?.count).toBe(1);
        expect(metrics.find((m) => m.key === 'fitting')?.count).toBe(1);
        expect(metrics.find((m) => m.key === 'completed')?.count).toBe(1);
    });

    test('calcula precisión de calce en 1ª prueba y devuelve null si no hay sesiones evaluadas', () => {
        const emptyResult = computeFirstTimeFitAccuracy(
            [{ id: 's0', creation_id: 'c1', session_number: 1, status: 'scheduled' }],
            [],
        );
        expect(emptyResult.accuracyPct).toBeNull();
        expect(emptyResult.evaluatedCount).toBe(0);

        const realResult = computeFirstTimeFitAccuracy(
            [
                {
                    id: 's1',
                    creation_id: 'c1',
                    session_number: 1,
                    status: 'approved',
                    balance_assessment: 'balanced',
                },
                {
                    id: 's2',
                    creation_id: 'c2',
                    session_number: 1,
                    status: 'adjustments_required',
                    balance_assessment: 'structural_revision',
                },
                {
                    id: 's3',
                    creation_id: 'c3',
                    session_number: 1,
                    status: 'completed',
                    balance_assessment: 'minor_tweaks',
                },
                {
                    id: 's4',
                    creation_id: 'c4',
                    session_number: 1,
                    status: 'approved',
                    balance_assessment: 'balanced',
                },
            ],
            [
                {
                    id: 'a1',
                    fitting_session_id: 's4',
                    status: 'pending',
                    severity: 'critical',
                },
            ],
        );

        expect(realResult.evaluatedCount).toBe(4);
        expect(realResult.accuracyPct).toBe(50);
    });

    test('calcula tiempo promedio de ciclo y retención VIP (2+ piezas)', () => {
        const stats = computeCycleTimeAndRetention({
            creations: [
                {
                    id: 'c1',
                    client_id: 'cl1',
                    status: 'completed',
                    created_at: '2026-10-01T10:00:00Z',
                    updated_at: '2026-10-21T10:00:00Z',
                },
                {
                    id: 'c2',
                    client_id: 'cl1',
                    status: 'completed',
                    created_at: '2026-11-01T10:00:00Z',
                    updated_at: '2026-11-11T10:00:00Z',
                },
                {
                    id: 'c3',
                    client_id: 'cl2',
                    status: 'production',
                    created_at: '2026-12-01T10:00:00Z',
                    updated_at: '2026-12-10T10:00:00Z',
                },
            ],
            commercialProfiles: [],
            clients: [{ id: 'cl1' }, { id: 'cl2' }],
        });

        expect(stats.avgCycleDays).toBe(15);
        expect(stats.vipRepeatClientsCount).toBe(1);
        expect(stats.vipRetentionPct).toBe(50);
    });

    test('prioriza alertas accionables reales y soporta estado limpio sin alertas', () => {
        const emptyAlerts = buildActionableAlerts({
            upcomingAppointmentsCount: 0,
            pendingRegistrationsCount: 0,
            pendingPortalInteractionsCount: 0,
            criticalMaterialsCount: 0,
            deliveriesWithBalanceOrPendingCount: 0,
        });
        expect(emptyAlerts).toHaveLength(0);

        const alerts = buildActionableAlerts({
            upcomingAppointmentsCount: 3,
            pendingRegistrationsCount: 2,
            pendingPortalInteractionsCount: 1,
            criticalMaterialsCount: 4,
            deliveriesWithBalanceOrPendingCount: 1,
        });
        expect(alerts).toHaveLength(5);
        expect(alerts[0].id).toBe('alert_landing_registrations');
        expect(alerts[0].severity).toBe('high');
    });

    test('calcula serie sparkline de creaciones y genera CSV seguro sin PII', () => {
        const refNow = new Date('2026-12-17T12:00:00Z');
        const points = computeCreationsTrendPoints(
            [
                { id: 'c1', status: 'active', created_at: '2026-12-10T12:00:00Z' },
                { id: 'c2', status: 'production', created_at: '2026-12-02T12:00:00Z' },
                { id: 'c3', status: 'cancelled', created_at: '2026-12-01T12:00:00Z' },
            ],
            refNow,
        );
        expect(points).toHaveLength(6);
        expect(points[5]).toBe(2);

        const mockSnapshot: ExecutiveDashboardSnapshot = {
            generatedAt: '2026-12-17T12:00:00Z',
            period: '30d',
            roleMode: 'designer',
            hero: {
                activeCreationsCount: 2,
                creationsTrendPoints: points,
                quoteConversionRate: 60,
                quoteConversionDeltaPct: null,
                acceptedQuotesCount: 3,
                evaluatedQuotesCount: 5,
                firstTimeFitAccuracyPct: 92,
                evaluatedFittingsCount: 4,
                healthyIntegrationsCount: 6,
                totalRealIntegrationsCount: 7,
                averageTicketCop: 3500000,
                deliveryCompliancePct: 100,
            },
            funnel: [],
            stageFlow: [],
            totalTrackedWorkshopPieces: 2,
            avgCycleDays: 18,
            vipRetentionPct: 50,
            vipRepeatClientsCount: 1,
            totalClientsInPeriod: 2,
            alerts: [],
            integrations: [],
            warnings: [],
            healthBackendMode: 'local_fallback',
        };

        const csv = buildExecutiveCsv(mockSnapshot);
        expect(csv.startsWith('\uFEFF')).toBe(true);
        expect(csv).toContain('M11 REPORTE EJECUTIVO TRANSVERSAL');
        expect(csv).toContain('Creaciones Activas');
    });

    test('garantiza aislamiento absoluto de M14 (personal_finance) en M11', () => {
        const fs = require('fs');
        const path = require('path');
        const root = process.cwd();

        const engineSource = fs.readFileSync(
            path.resolve(root, 'src/utils/executiveDashboardEngine.ts'),
            'utf8',
        );
        const serviceSource = fs.readFileSync(
            path.resolve(root, 'src/services/executiveDashboardService.ts'),
            'utf8',
        );
        const edgeSource = fs.readFileSync(
            path.resolve(root, 'supabase/functions/m11-integration-health/index.ts'),
            'utf8',
        );

        expect(engineSource).not.toMatch(/personal_finance|personalFinance/);
        expect(serviceSource).not.toMatch(/personal_finance|personalFinance/);
        expect(edgeSource).not.toMatch(/personal_finance|personalFinance/);
    });
});
