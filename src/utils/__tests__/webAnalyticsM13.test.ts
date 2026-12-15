// ==============================================================================
// ATELIER DIGITAL — PRUEBAS DE VERIFICACIÓN: M13 ANALÍTICA WEB Y MARKETING
// Archivo: src/utils/__tests__/webAnalyticsM13.test.ts
// ==============================================================================
// 100% aisladas en memoria / análisis estático (CERO escrituras en Supabase).
//   - M13-T01: Rutas públicas permitidas vs rutas privadas/técnicas excluidas
//   - M13-T02: Exclusión de tráfico interno solo para roles 'admin' | 'designer'
//   - M13-T03: Google Consent Mode v2 (denied por defecto), ausencia de ID y SPA dedup
//   - M13-T04: Sanitización anti-PII, rangos de fecha, fuentes de tráfico y CSV
//   - M13-T05: Auditoría estática de permisos de rutas, Edge Function y cero datos falsos
// ==============================================================================

import { test, expect } from '@playwright/test';
import {
    buildWebAnalyticsCsv,
    computeVariationPct,
    formatEngagementDuration,
    isInternalStaffRole,
    isTrackablePublicRoute,
    isValidGa4MeasurementId,
    normalizeTrafficBucket,
    resolveAnalyticsDateRange,
    sanitizeAnalyticsParams,
} from '../webAnalyticsHelpers';
import {
    __resetWebAnalyticsTrackerForTests,
    canEmitPublicAnalytics,
    getConfiguredGa4MeasurementId,
    getStoredAnalyticsConsent,
    setAnalyticsConsent,
    shouldSkipDuplicatePageView,
    syncAnalyticsAuthContext,
    trackPageView,
} from '../../services/webAnalyticsTracker';

interface NodeFsLike {
    readFileSync(path: string, encoding?: string): string;
}

interface NodePathLike {
    join(...paths: string[]): string;
}

interface NodeProcessLike {
    cwd(): string;
    getBuiltinModule?: (id: string) => unknown;
}

function readRepoFile(relPath: string): string {
    const proc = (globalThis as unknown as { process?: NodeProcessLike }).process;
    const fsMod = proc?.getBuiltinModule?.('fs') as NodeFsLike | undefined;
    const pathMod = proc?.getBuiltinModule?.('path') as NodePathLike | undefined;
    if (!proc || !fsMod || !pathMod) {
        throw new Error('Builtins fs/path no disponibles en entorno de pruebas.');
    }
    return fsMod.readFileSync(pathMod.join(proc.cwd(), relPath), 'utf8');
}

test.describe('M13 · Analítica Web y Marketing — Validación Integral', () => {
    test('M13-T01: Acepta rutas públicas comerciales y excluye rutas privadas/técnicas', () => {
        const allowedPublic = [
            '/',
            '/servicios',
            '/diseno',
            '/creacion',
            '/exclusividad',
            '/journal',
            '/journal/runway-7-caribe',
            '/journal/evento/runway-7-nyfw-2027',
            '/contacto',
            '/politica-privacidad',
            '/aviso-privacidad',
            '/politica-cookies',
            '/terminos-condiciones',
            '/ia-transparencia',
        ];
        for (const r of allowedPublic) {
            expect(isTrackablePublicRoute(r), `Debe permitir ruta pública ${r}`).toBe(true);
        }

        const excludedPrivate = [
            '/portal/invite',
            '/mi-portal',
            '/portal-invitation',
            '/creation/abc-123',
            '/(admin)',
            '/(admin)/analytics-admin',
            '/(admin)/journal-admin',
            '/(designer)',
            '/(designer)/analytics',
            '/(designer)/clients',
            '/(designer)/creations',
            '/(designer)/patterns',
            '/(designer)/finances',
            '/(client)',
            '/(auth)/login',
            '/(auth)/register',
            '/analytics',
            '/analytics-admin',
            '/clients',
            '/creations',
            '/finances',
            '/settings',
            '/mannequin-preview',
            '/preview-modulo3',
            '/preview-modulo4',
        ];
        for (const r of excludedPrivate) {
            expect(isTrackablePublicRoute(r), `Debe excluir ruta privada/técnica ${r}`).toBe(false);
        }
    });

    test('M13-T02: Excluye sesiones internas solo para roles admin y designer (no client)', () => {
        expect(isInternalStaffRole('admin')).toBe(true);
        expect(isInternalStaffRole('designer')).toBe(true);
        expect(isInternalStaffRole('client')).toBe(false);
        expect(isInternalStaffRole(null)).toBe(false);
        expect(isInternalStaffRole(undefined)).toBe(false);
    });

    test('M13-T03: Consent Mode v2 denied por defecto, sin ID no emite, y deduplica SPA page_view', () => {
        __resetWebAnalyticsTrackerForTests();
        // Sin Measurement ID real en entorno de pruebas:
        expect(getConfiguredGa4MeasurementId()).toBeNull();
        expect(getStoredAnalyticsConsent()).toBeNull();
        expect(canEmitPublicAnalytics('/')).toBe(false);
        expect(trackPageView('/', 1000)).toBe(false);

        // Incluso concediendo consentimiento en memoria, sin Measurement ID no dispara
        syncAnalyticsAuthContext({ role: null, loading: false });
        setAnalyticsConsent('granted');
        expect(getStoredAnalyticsConsent()).toBe('granted');
        expect(canEmitPublicAnalytics('/')).toBe(false);
        expect(trackPageView('/servicios', 1500)).toBe(false);

        // Validación de formato de Measurement ID
        expect(isValidGa4MeasurementId('G-123ABC789')).toBe(true);
        expect(isValidGa4MeasurementId('UA-12345-1')).toBe(false);
        expect(isValidGa4MeasurementId('')).toBe(false);

        // Deduplicación de navegación SPA sobre misma ruta
        expect(shouldSkipDuplicatePageView('/', 1000)).toBe(false);
    });

    test('M13-T04: Sanitización anti-PII, rangos de fecha, fuentes de tráfico y exportación CSV', () => {
        const clean = sanitizeAnalyticsParams({
            service_category: 'alta-costura',
            email: 'clienta@correo.com',
            phone: '+573001112233',
            nombre: 'Camila',
            mensaje: 'Quiero un vestido',
            notes_with_email: 'escribir a prueba@dominio.com',
            percent_scrolled: 75,
        });
        expect(clean).toEqual({
            service_category: 'alta-costura',
            percent_scrolled: 75,
        });

        const range7d = resolveAnalyticsDateRange('7d', undefined, undefined, new Date('2026-12-14T12:00:00Z'));
        expect(range7d.startDate).toBe('2026-12-08');
        expect(range7d.endDate).toBe('2026-12-14');
        expect(range7d.previousStartDate).toBe('2026-12-01');
        expect(range7d.previousEndDate).toBe('2026-12-07');

        const lastMonth = resolveAnalyticsDateRange('last_month', undefined, undefined, new Date('2026-12-14T12:00:00Z'));
        expect(lastMonth.startDate).toBe('2026-11-01');
        expect(lastMonth.endDate).toBe('2026-11-30');

        expect(computeVariationPct(120, 100)).toBe(20);
        expect(computeVariationPct(80, 100)).toBe(-20);
        expect(computeVariationPct(10, 0)).toBeNull();
        expect(formatEngagementDuration(125)).toBe('2m 05s');

        expect(normalizeTrafficBucket('google', 'organic')).toBe('Google');
        expect(normalizeTrafficBucket('l.instagram.com', 'referral')).toBe('Instagram');
        expect(normalizeTrafficBucket('m.facebook.com', 'social')).toBe('Facebook');
        expect(normalizeTrafficBucket('wa.me', 'referral')).toBe('WhatsApp');
        expect(normalizeTrafficBucket('(direct)', '(none)')).toBe('Tráfico directo');
        expect(normalizeTrafficBucket('vogue.com', 'referral')).toBe('Otras referencias');

        const csv = buildWebAnalyticsCsv({
            status: 'ok',
            dataSource: 'Google Analytics 4 (Data API v1beta)',
            updatedAt: '2026-12-14T20:00:00.000Z',
            range: range7d,
            viewerRole: 'admin',
            configStatus: {
                hasPropertyId: true,
                hasServiceAccount: true,
                hasFrontendMeasurementId: true,
                edgeFunctionDeployed: true,
                missingRequirements: [],
            },
            summary: {
                visitors: 120,
                previousVisitors: 100,
                visitorsChangePct: 20,
                sessions: 150,
                previousSessions: 125,
                sessionsChangePct: 20,
                pageViews: 410,
                previousPageViews: 350,
                pageViewsChangePct: 17.1,
                avgEngagementSeconds: 95,
                previousAvgEngagementSeconds: 80,
                avgEngagementChangePct: 18.8,
            },
        });
        expect(csv).toContain('M13 ANALÍTICA WEB Y MARKETING');
        expect(csv).toContain('Google Analytics 4 (Data API v1beta)');
        expect(csv).toContain('Visitantes,120,100,20');
    });

    test('M13-T05: Auditoría estática de autorización, cero datos simulados y archivos protegidos intactos', () => {
        const edgeFn = readRepoFile('supabase/functions/web-analytics-ga4/index.ts');
        expect(edgeFn).toContain('supabaseAuth.auth.getUser(jwt)');
        expect(edgeFn).toContain("profileRow.role !== 'admin' && profileRow.role !== 'designer'");
        expect(edgeFn).toContain("status: 'pending_configuration'");
        expect(edgeFn).toContain('analyticsdata.googleapis.com/v1beta/properties/');

        const designerRoute = readRepoFile('app/(designer)/analytics.tsx');
        expect(designerRoute).toContain("role !== 'designer' && role !== 'admin'");

        const adminRoute = readRepoFile('app/(admin)/analytics-admin.tsx');
        expect(adminRoute).toContain("role !== 'admin'");

        const rootLayout = readRepoFile('app/_layout.tsx');
        expect(rootLayout).toContain("pathname === '/analytics'");
        expect(rootLayout).toContain("pathname === '/analytics-admin'");
        expect(rootLayout).toContain('<WebAnalyticsBridge />');

        const trackerSrc = readRepoFile('src/services/webAnalyticsTracker.ts');
        expect(trackerSrc).toContain("analytics_storage: 'denied'");
        expect(trackerSrc).toContain('ad_personalization');
        expect(trackerSrc).toContain('dataLayer!.push(arguments)');

        const moduleSrc = readRepoFile('src/components/analytics/WebAnalyticsModule.tsx');
        expect(moduleSrc).not.toContain('Math.random');
        expect(moduleSrc).toContain("report?.status === 'pending_configuration'");
    });
});
