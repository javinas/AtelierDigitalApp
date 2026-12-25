import { expect, test } from '@playwright/test';
import {
    buildAnalyticsExecutiveInsight,
    isLegalPublicRoute,
    isTrackablePublicRoute,
    normalizeTrafficBucket,
    resolvePublicPageTitle,
} from '../../src/utils/webAnalyticsHelpers';
import type { WebAnalyticsReportResponse } from '../../src/types/webAnalytics';

test.describe('M13 Paquete Completo — Rutas /legado, Email M15, Títulos y Lectura Rápida', () => {
    test('permite medir /legado e /inicio con títulos limpios y separa páginas legales', () => {
        expect(isTrackablePublicRoute('/legado')).toBe(true);
        expect(isTrackablePublicRoute('/legado/vestido-gala')).toBe(true);
        expect(isTrackablePublicRoute('/inicio')).toBe(true);
        expect(isTrackablePublicRoute('/(admin)/campaigns')).toBe(false);

        expect(resolvePublicPageTitle('/legado')).toBe('Legado · Archivo Histórico');
        expect(resolvePublicPageTitle('/diseno')).toBe('Proceso de Diseño');
        expect(resolvePublicPageTitle('/servicios')).toBe('Servicios y Colecciones');

        expect(isLegalPublicRoute('/politica-privacidad')).toBe(true);
        expect(isLegalPublicRoute('/terminos-condiciones')).toBe(true);
        expect(isLegalPublicRoute('/legado')).toBe(false);
        expect(isLegalPublicRoute('/contacto')).toBe(false);
    });

    test('clasifica tráfico proveniente de Campañas M15 bajo Email / Campañas M15', () => {
        expect(normalizeTrafficBucket('email_atelier', 'campaign')).toBe('Email / Campañas M15');
        expect(normalizeTrafficBucket('newsletter', 'email')).toBe('Email / Campañas M15');
        expect(normalizeTrafficBucket('instagram.com', 'social')).toBe('Instagram');
        expect(normalizeTrafficBucket('(direct)', '(none)')).toBe('Tráfico directo');
    });

    test('genera Lectura Rápida Ejecutiva en español omitiendo páginas legales como top comercial', () => {
        const mockReport: WebAnalyticsReportResponse = {
            status: 'ok',
            dataSource: 'GA4',
            updatedAt: '2026-12-25T16:00:00Z',
            viewerRole: 'designer',
            range: {
                preset: '30d',
                label: 'Últimos 30 días',
                startDate: '2026-11-26',
                endDate: '2026-12-25',
                previousStartDate: '2026-10-27',
                previousEndDate: '2026-11-25',
            },
            configStatus: {
                hasPropertyId: true,
                hasServiceAccount: true,
                hasFrontendMeasurementId: true,
                edgeFunctionDeployed: true,
                missingRequirements: [],
            },
            summary: {
                visitors: 10,
                previousVisitors: 5,
                visitorsChangePct: 100,
                sessions: 20,
                previousSessions: 10,
                sessionsChangePct: 100,
                pageViews: 100,
                previousPageViews: 40,
                pageViewsChangePct: 150,
                avgEngagementSeconds: 114,
                previousAvgEngagementSeconds: 60,
                avgEngagementChangePct: 90,
                pagesPerSession: 5,
                engagementRatePct: 82.5,
            },
            topPages: [
                { path: '/', title: 'Inicio', pageViews: 48, visitors: 10, avgEngagementSeconds: 113 },
                { path: '/politica-privacidad', title: 'Atelier Digital', pageViews: 20, visitors: 5, avgEngagementSeconds: 3 },
                { path: '/legado', title: 'Legado', pageViews: 15, visitors: 6, avgEngagementSeconds: 45 },
            ],
            trafficSources: [
                { sourceBucket: 'Email / Campañas M15', sessions: 12, visitors: 7, sharePct: 60 },
                { sourceBucket: 'Instagram', sessions: 8, visitors: 3, sharePct: 40 },
            ],
            geoLocations: [
                { country: 'Colombia', city: 'Barranquilla', visitors: 7, sessions: 14, sharePct: 70 },
            ],
            devices: [
                { category: 'mobile', label: 'Móvil', visitors: 6, sessions: 13, sharePct: 65 },
            ],
        };

        const insights = buildAnalyticsExecutiveInsight(mockReport);
        expect(insights.join(' ')).toContain('5 página(s)');
        expect(insights.join(' ')).toContain('82.5%');
        expect(insights.join(' ')).toContain('Email / Campañas M15');
        expect(insights.join(' ')).toContain('Legado · Archivo Histórico');
        expect(insights.join(' ')).toContain('Barranquilla, Colombia');
        expect(insights.join(' ')).toContain('65%');
    });
});
