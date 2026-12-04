// ==============================================================================
// ATELIER DIGITAL — SUITE DE VALIDACIÓN ETAPA 0 (HIGIENE P0)
// Archivo: src/utils/__tests__/stage0P0Hygiene.test.ts
// ==============================================================================
// Verifica de forma determinista las 6 correcciones autorizadas de Etapa 0:
//   A. Ubicación Barranquilla en cotización A4 (PrintableQuoteModal.tsx).
//   B. Controles sketches:approve y messaging:observe deshabilitados con Próximamente.
//   C. Textos corregidos en DossierPortalTab (measurements:view y bloque ~L1302).
//   D. Traducción completa al español de PORTAL_ACTIVITY_EVENT_LABELS preservando códigos.
//   E. Continuación de acceso por rol en app/index.tsx (resolveHomeContinueRoute).
//   F. Fechas de pruebas y ajustes en America/Bogota (medianoche, cambios de día e historial).
// ==============================================================================

import { test, expect } from '@playwright/test';

import {
    buildBogotaFittingTimestamp,
    extractBogotaIsoDate,
    FITTING_TIMEZONE,
    FITTING_UTC_OFFSET,
    formatBogotaFittingDate,
    getBogotaIsoDate,
    isValidIsoCalendarDate,
} from '../fittingDates';
import { resolveHomeContinueRoute } from '../homeRoute';
import {
    getPortalActivityEventLabel,
    PORTAL_ACTIVITY_EVENT_LABELS,
} from '../portalActivityLabels';
import { LANDING_TRANSLATIONS } from '../../i18n/landingTranslations';
import { PORTAL_TELEMETRY_EVENTS } from '../../types/portal';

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

test.describe('Etapa 0 — Higiene P0 (Correcciones A–F)', () => {
    test('A: PrintableQuoteModal muestra Barranquilla, Colombia y elimina Bogotá D.C.', () => {
        const source = readWorkspaceFile('src/components/commercial/PrintableQuoteModal.tsx');
        expect(source).toContain('Alta Costura · Sastrería Bespoke · Barranquilla, Colombia');
        expect(source).not.toContain('Bogotá D.C.');
    });

    test('B y C: DossierPortalTab deshabilita sketches:approve y messaging:observe con Próximamente y corrige textos', () => {
        const source = readWorkspaceFile('src/components/clients/dossier/DossierPortalTab.tsx');

        // B: switches futuros deshabilitados con indicación Próximamente y sin handler de mutación
        expect(source).toContain('PRÓXIMAMENTE');
        expect(source).toContain('sketches:approve');
        expect(source).toContain('messaging:observe');
        expect(source).not.toContain("handleToggleGlobalResourceSwitch(\n                                'sketches:approve'");
        expect(source).not.toContain("handleToggleGlobalResourceSwitch(\n                                'messaging:observe'");

        const approveBlockStart = source.indexOf('Aprobación Interactiva de Bocetos (M09-C)');
        const messagingBlockEnd = source.indexOf('{/* 4. Doble Candado por Creación');
        expect(approveBlockStart).toBeGreaterThan(-1);
        expect(messagingBlockEnd).toBeGreaterThan(approveBlockStart);
        const futureBlock = source.slice(approveBlockStart, messagingBlockEnd);
        expect(futureBlock).not.toContain('onValueChange');
        expect((futureBlock.match(/disabled=\{true\}/g) || []).length).toBe(2);

        // C1: measurements:view ya no promete valores anatómicos
        expect(source).not.toContain('valores anatómicos y sesiones');
        expect(source).toContain('sin exponer medidas anatómicas individuales');

        // C2: texto de invitaciones alrededor de L1302 corregido
        expect(source).not.toContain('permanece pendiente de Edge Function');
        expect(source).toContain('cuenta SMTP de');
    });

    test('D: PORTAL_ACTIVITY_EVENT_LABELS traduce al español todos los eventos canónicos M09 preservando sus códigos', () => {
        const canonicalBusinessEvents = [
            'access_created',
            'access_status_changed',
            'access_identity_linked',
            'access_deleted',
            'invitation_issued',
            'invitation_email_dispatched',
            'invitation_accepted',
            'invitation_revoked',
            'invitation_expired',
            'invitation_failed',
            'invitation_updated',
            'invitation_deleted',
            'permission_granted',
            'permission_revoked',
            'permission_deleted',
        ];

        for (const code of [...canonicalBusinessEvents, ...PORTAL_TELEMETRY_EVENTS]) {
            const label = PORTAL_ACTIVITY_EVENT_LABELS[code];
            expect(label, `Falta traducción para evento '${code}'`).toBeTruthy();
            expect(label).not.toBe(code);
            expect(label).not.toMatch(/^[a-z]+_[a-z_]+$/);
            expect(getPortalActivityEventLabel(code)).toBe(label);
        }

        // Fallback seguro para un código desconocido sin alterar su valor
        expect(getPortalActivityEventLabel('custom_future_event')).toBe('custom_future_event');
        expect(getPortalActivityEventLabel(null)).toBe('Evento registrado');

        // DossierPortalTab consume PORTAL_ACTIVITY_EVENT_LABELS y sigue mostrando el código original
        const dossierSource = readWorkspaceFile('src/components/clients/dossier/DossierPortalTab.tsx');
        expect(dossierSource).toContain('PORTAL_ACTIVITY_EVENT_LABELS');
        expect(dossierSource).toContain('Evento: {log.event_type}');
    });

    test('E: resolveHomeContinueRoute y app/index.tsx enrutan correctamente admin, designer, client y null', () => {
        expect(resolveHomeContinueRoute('admin')).toBe('/(admin)');
        expect(resolveHomeContinueRoute('designer')).toBe('/(designer)');
        expect(resolveHomeContinueRoute('client')).toBe('/(client)');
        expect(resolveHomeContinueRoute(null)).toBe('/(auth)/login');
        expect(resolveHomeContinueRoute(undefined)).toBe('/(auth)/login');

        expect(LANDING_TRANSLATIONS.es.accessCard.adminRole).toBe('ADMINISTRADOR');
        expect(LANDING_TRANSLATIONS.es.accessCard.continueAdmin).toBe('CONTINUAR A ADMINISTRACIÓN');
        expect(LANDING_TRANSLATIONS.en.accessCard.adminRole).toBe('ADMINISTRATOR');
        expect(LANDING_TRANSLATIONS.en.accessCard.continueAdmin).toBe('CONTINUE TO ADMIN PANEL');

        const homeSource = readWorkspaceFile('app/index.tsx');
        expect(homeSource).toContain('resolveHomeContinueRoute(role)');
        expect(homeSource).toContain("role === 'admin'");
        expect(homeSource).toContain('t.accessCard.adminRole');
        expect(homeSource).toContain('t.accessCard.continueAdmin');
    });

    test('F1: fechas de fittings en America/Bogota manejan medianoche, cambios de día, fin de año y año bisiesto sin desfase', () => {
        expect(FITTING_TIMEZONE).toBe('America/Bogota');
        expect(FITTING_UTC_OFFSET).toBe('-05:00');

        // 19:00:00 Bogotá del 4 dic = 00:00:00Z del 5 dic (antes .slice(0,10) fallaba mostrando 5 dic)
        expect(extractBogotaIsoDate('2026-12-05T00:00:00Z')).toBe('2026-12-04');
        expect(formatBogotaFittingDate('2026-12-05T00:00:00Z')).toBe('4 Dic 2026');

        // 23:59:59 Bogotá del 4 dic = 04:59:59Z del 5 dic -> sigue siendo 4 dic
        expect(extractBogotaIsoDate('2026-12-05T04:59:59Z')).toBe('2026-12-04');
        expect(formatBogotaFittingDate('2026-12-05T04:59:59Z')).toBe('4 Dic 2026');
        expect(getBogotaIsoDate(new Date('2026-12-05T04:59:59Z'))).toBe('2026-12-04');

        // 00:00:00 Bogotá del 5 dic = 05:00:00Z del 5 dic -> cambia exactamente a 5 dic
        expect(extractBogotaIsoDate('2026-12-05T05:00:00Z')).toBe('2026-12-05');
        expect(formatBogotaFittingDate('2026-12-05T05:00:00Z')).toBe('5 Dic 2026');
        expect(getBogotaIsoDate(new Date('2026-12-05T05:00:00Z'))).toBe('2026-12-05');

        // Timestamps explícitos en -05:00 alrededor de medianoche
        expect(extractBogotaIsoDate('2026-12-04T23:59:59-05:00')).toBe('2026-12-04');
        expect(formatBogotaFittingDate('2026-12-04T23:59:59-05:00')).toBe('4 Dic 2026');
        expect(extractBogotaIsoDate('2026-12-05T00:00:01-05:00')).toBe('2026-12-05');
        expect(formatBogotaFittingDate('2026-12-05T00:00:01-05:00')).toBe('5 Dic 2026');

        // Cambio de año en medianoche Bogotá
        expect(extractBogotaIsoDate('2027-01-01T04:59:59Z')).toBe('2026-12-31');
        expect(formatBogotaFittingDate('2027-01-01T04:59:59Z')).toBe('31 Dic 2026');
        expect(extractBogotaIsoDate('2027-01-01T05:00:00Z')).toBe('2027-01-01');
        expect(formatBogotaFittingDate('2027-01-01T05:00:00Z')).toBe('1 Ene 2027');

        // Año bisiesto (29 de febrero de 2028)
        expect(extractBogotaIsoDate('2028-03-01T02:00:00Z')).toBe('2028-02-29');
        expect(formatBogotaFittingDate('2028-03-01T02:00:00Z')).toBe('29 Feb 2028');
    });

    test('F2: preserva fechas históricas UTC (T10:00:00Z / T12:00:00Z) y fechas calendario puras, y serializa en -05:00', () => {
        // Fechas históricas previas en BD (T10:00:00Z = 05:00 Bogotá, T12:00:00Z = 07:00 Bogotá)
        expect(extractBogotaIsoDate('2026-11-15T10:00:00Z')).toBe('2026-11-15');
        expect(formatBogotaFittingDate('2026-11-15T10:00:00Z')).toBe('15 Nov 2026');
        expect(extractBogotaIsoDate('2026-11-15T12:00:00+00:00')).toBe('2026-11-15');
        expect(formatBogotaFittingDate('2026-11-15T12:00:00+00:00')).toBe('15 Nov 2026');

        // Fechas calendario puras sin hora no retroceden un día por conversión UTC
        expect(extractBogotaIsoDate('2026-12-04')).toBe('2026-12-04');
        expect(formatBogotaFittingDate('2026-12-04')).toBe('4 Dic 2026');

        // Serialización explícita con desplazamiento -05:00 y round-trip exacto
        const scheduledIso = buildBogotaFittingTimestamp('2026-12-04', '10:00:00');
        const conductedIso = buildBogotaFittingTimestamp('2026-12-04', '12:00:00');
        expect(scheduledIso).toBe('2026-12-04T10:00:00-05:00');
        expect(conductedIso).toBe('2026-12-04T12:00:00-05:00');
        expect(extractBogotaIsoDate(scheduledIso)).toBe('2026-12-04');
        expect(extractBogotaIsoDate(conductedIso)).toBe('2026-12-04');
        expect(formatBogotaFittingDate(scheduledIso)).toBe('4 Dic 2026');

        // Validación estricta de fechas calendario
        expect(isValidIsoCalendarDate('2026-12-04')).toBe(true);
        expect(isValidIsoCalendarDate('2028-02-29')).toBe(true);
        expect(isValidIsoCalendarDate('2026-02-29')).toBe(false);
        expect(isValidIsoCalendarDate('2026-02-30')).toBe(false);
        expect(isValidIsoCalendarDate('2026-13-01')).toBe(false);
        expect(isValidIsoCalendarDate('04/12/2026')).toBe(false);
        expect(buildBogotaFittingTimestamp('2026-02-30', '10:00:00')).toBeNull();
        expect(buildBogotaFittingTimestamp('', '10:00:00')).toBeNull();
        expect(formatBogotaFittingDate(null)).toBe('Sin fecha programada');

        // FittingSessionModal ya no concatena T10:00:00Z ni T12:00:00Z
        const modalSource = readWorkspaceFile('src/components/fitting/FittingSessionModal.tsx');
        expect(modalSource).not.toContain('T10:00:00Z');
        expect(modalSource).not.toContain('T12:00:00Z');
        expect(modalSource).toContain('buildBogotaFittingTimestamp');
        expect(modalSource).toContain('extractBogotaIsoDate');
    });
});
