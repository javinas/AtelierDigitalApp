// ==============================================================================
// ATELIER DIGITAL — SUITE DE PRUEBAS UNITARIAS Y DE SEGURIDAD M09 P3 (ACT-12)
// Archivo: src/utils/__tests__/portalP3FittingsAndAgenda.test.ts
// ==============================================================================
// Cubre exhaustivamente:
// 1. Agrupación de citas (próximas ASC, historial DESC, exclusión de canceladas,
//    citas sin creación, enmascaramiento de creation_id no autorizado y UUID inválido).
// 2. Seguimiento cronológico de fittings, hitos (empty, next_scheduled, ajustes,
//    ronda intermedia, calce final aprobado y entrega confirmada) y altura de tacón.
// 3. Exportación aislada de calendario RFC 5545 (.ics CRLF, America/Bogota, escape,
//    duración, Google Calendar, Outlook y bloqueo de orígenes/estados inválidos).
// 4. Readers tipados en portalService (whitelist estricta sin fugas internas,
//    aislamiento entre creaciones y fallback 42703 acotado sin ocultar 42501/red).
// 5. Seguridad H-P3-01 (bloqueo de client/anon, rechazo de canceladas, estados
//    aprobados/entregados, concurrencia PT409 y auditoría estática del SQL local).
// ==============================================================================

import { expect, test } from '@playwright/test';
import { setFittingSessionPortalVisibility } from '../../services/fittingService';
import {
    fetchPortalAppointmentsView,
    fetchPortalFittingSessionsView,
    isPortalP3UndefinedColumnFallbackEligible,
} from '../../services/portalService';
import { M06_ERROR_NAMES } from '../../types/fitting';
import { PortalAppointmentView, PortalFittingSessionView } from '../../types/portal';
import {
    buildPortalGoogleCalendarUrl,
    buildPortalOutlookCalendarUrl,
    escapePortalIcsText,
    extractPortalBogotaParts,
    generatePortalAppointmentIcs,
    openPortalExternalCalendarUrl,
    resolvePortalAppointmentEndRange,
} from '../portalCalendarExport';
import {
    classifyPortalSectionError,
    deriveCreationFittingMilestone,
    formatPortalApprovalScopeSummary,
    formatPortalHeelHeight,
    formatPortalLocationSpaceLabel,
    groupPortalAppointments,
    PORTAL_FITTING_CURATED_DISCLOSURE,
    validateFittingPortalPublication,
} from '../portalFittingsAndAgenda';

const CREATION_A = '11111111-1111-4111-8111-111111111111';
const CREATION_B_HIDDEN = '22222222-2222-4222-8222-222222222222';
const APPT_1 = 'aaaaaaaa-1111-4111-8111-111111111111';
const APPT_2 = 'aaaaaaaa-2222-4222-8222-222222222222';
const APPT_3 = 'aaaaaaaa-3333-4333-8333-333333333333';
const APPT_4 = 'aaaaaaaa-4444-4444-8444-444444444444';
const APPT_CANCELLED = 'aaaaaaaa-5555-4555-8555-555555555555';
const SESSION_1 = 'bbbbbbbb-1111-4111-8111-111111111111';
const SESSION_2 = 'bbbbbbbb-2222-4222-8222-222222222222';
const SESSION_3 = 'bbbbbbbb-3333-4333-8333-333333333333';

const REF_NOW_MS = new Date('2026-11-26T15:00:00Z').getTime(); // 10:00 AM Bogotá

test.describe('M09 P3 — Citas, Agrupación, Permisos y Enmascaramiento', () => {
    const sampleAppointments: PortalAppointmentView[] = [
        {
            id: APPT_2,
            appointment_type: 'final_fitting',
            status: 'confirmed',
            starts_at: '2026-12-05T16:00:00Z',
            ends_at: '2026-12-05T17:30:00Z',
            location_space: 'probador_principal',
            preparation_notes: 'Traer zapatos definitivos.',
            creation_id: CREATION_B_HIDDEN,
        },
        {
            id: APPT_1,
            appointment_type: 'toile_fitting',
            status: 'scheduled',
            starts_at: '2026-11-28T14:00:00Z',
            ends_at: '2026-11-28T15:00:00Z',
            location_space: 'salon_privado',
            preparation_notes: null,
            creation_id: CREATION_A,
        },
        {
            id: APPT_3,
            appointment_type: 'consultation',
            status: 'completed',
            starts_at: '2026-11-10T15:00:00Z',
            ends_at: '2026-11-10T16:00:00Z',
            location_space: null,
            preparation_notes: null,
            creation_id: null,
        },
        {
            id: APPT_4,
            appointment_type: 'measurement_session',
            status: 'scheduled',
            starts_at: '2026-11-20T15:00:00Z', // Ya pasó respecto a REF_NOW_MS
            ends_at: '2026-11-20T16:00:00Z',
            location_space: 'probador_principal',
            preparation_notes: null,
            creation_id: CREATION_A,
        },
        {
            id: APPT_CANCELLED,
            appointment_type: 'garment_fitting',
            status: 'cancelled',
            starts_at: '2026-12-10T15:00:00Z',
            ends_at: '2026-12-10T16:00:00Z',
            location_space: 'probador_principal',
            preparation_notes: 'Cancelada',
            creation_id: CREATION_A,
        },
    ];

    test('ordena próximas ASC, historial DESC, excluye canceladas y enmascara creation_id no autorizado', () => {
        const grouped = groupPortalAppointments(sampleAppointments, {
            authorizedCreationIds: [CREATION_A],
            referenceNowMs: REF_NOW_MS,
        });

        expect(grouped.totalVisible).toBe(4);
        expect(grouped.upcoming.map((a) => a.id)).toEqual([APPT_1, APPT_2]);
        expect(grouped.nextAppointment?.id).toBe(APPT_1);
        expect(grouped.past.map((a) => a.id)).toEqual([APPT_4, APPT_3]);

        // CREATION_A preservado; CREATION_B_HIDDEN enmascarado a null
        expect(grouped.upcoming[0].creation_id).toBe(CREATION_A);
        expect(grouped.upcoming[1].creation_id).toBeNull();
    });

    test('filtra citas por creación autorizada y aplica fail-closed ante UUID inválido o estado vacío', () => {
        const byCreationA = groupPortalAppointments(sampleAppointments, {
            authorizedCreationIds: [CREATION_A],
            filterCreationId: CREATION_A,
            referenceNowMs: REF_NOW_MS,
        });
        expect(byCreationA.upcoming.map((a) => a.id)).toEqual([APPT_1]);
        expect(byCreationA.past.map((a) => a.id)).toEqual([APPT_4]);

        const byHiddenCreation = groupPortalAppointments(sampleAppointments, {
            authorizedCreationIds: [CREATION_A],
            filterCreationId: CREATION_B_HIDDEN,
            referenceNowMs: REF_NOW_MS,
        });
        expect(byHiddenCreation.totalVisible).toBe(0);

        const invalidUuidRes = groupPortalAppointments(sampleAppointments, {
            authorizedCreationIds: [CREATION_A],
            filterCreationId: 'invalid-uuid',
            referenceNowMs: REF_NOW_MS,
        });
        expect(invalidUuidRes.totalVisible).toBe(0);

        const emptyRes = groupPortalAppointments([], { referenceNowMs: REF_NOW_MS });
        expect(emptyRes.upcoming).toEqual([]);
        expect(emptyRes.past).toEqual([]);
        expect(emptyRes.nextAppointment).toBeNull();
    });

    test('formatea espacios y clasifica estados de error recuperable vs vista no disponible', () => {
        expect(formatPortalLocationSpaceLabel('probador_principal')).toBe('Probador Principal');
        expect(formatPortalLocationSpaceLabel(null)).toBe('Atelier By Katherine Carroll');

        expect(classifyPortalSectionError(null)).toBe('none');
        expect(classifyPortalSectionError({ status: 'unauthorized', code: '42501' })).toBe(
            'unauthorized'
        );
        expect(
            classifyPortalSectionError({ status: 'backend_unavailable', code: 'PGRST205' })
        ).toBe('view_unavailable');
        expect(classifyPortalSectionError({ status: 'error', code: '503' })).toBe(
            'recoverable_error'
        );
    });
});

test.describe('M09 P3 — Fittings, Historial de Rondas, Hitos y Tacón', () => {
    test('formatea altura de tacón y alcance de aprobación rechazando valores fuera de rango', () => {
        expect(formatPortalHeelHeight(0)).toBe('Calzado plano (0 cm)');
        expect(formatPortalHeelHeight(8.5)).toBe('Tacón 8.5 cm');
        expect(formatPortalHeelHeight(10)).toBe('Tacón 10 cm');
        expect(formatPortalHeelHeight(-1)).toBeNull();
        expect(formatPortalHeelHeight(30)).toBeNull();
        expect(formatPortalHeelHeight(null)).toBeNull();

        expect(formatPortalApprovalScopeSummary('intermediate_round', false)).toBe(
            'Ronda intermedia superada'
        );
        expect(formatPortalApprovalScopeSummary('final_for_delivery', false)).toBe(
            'Calce final aprobado · Lista para entrega'
        );
        expect(formatPortalApprovalScopeSummary('final_for_delivery', true)).toBe(
            'Prenda entregada oficialmente'
        );
    });

    test('deriva correctamente hitos empty, next_scheduled, intermediate_approved, final_approved y delivered', () => {
        expect(deriveCreationFittingMilestone([], REF_NOW_MS).kind).toBe('empty');

        const s1: PortalFittingSessionView = {
            id: SESSION_1,
            creation_id: CREATION_A,
            session_number: 1,
            round_type: 'toile_first',
            title: 'Prueba Inicial',
            status: 'approved',
            scheduled_at: '2026-11-10T15:00:00Z',
            conducted_at: '2026-11-10T15:30:00Z',
            location_note: 'Probador Principal',
            footwear_heel_cm: 8.5,
            garment_state_note: 'Glasilla de algodón orgánico',
            approval_scope: 'intermediate_round',
            fit_approved_at: '2026-11-10T16:00:00Z',
            delivery_confirmed_at: null,
        };

        const mIntermediate = deriveCreationFittingMilestone([s1], REF_NOW_MS);
        expect(mIntermediate.kind).toBe('intermediate_approved');
        expect(mIntermediate.completedRoundsCount).toBe(1);

        const s2Scheduled: PortalFittingSessionView = {
            id: SESSION_2,
            creation_id: CREATION_A,
            session_number: 2,
            round_type: 'second_fitting',
            title: '2ª Prueba en Seda',
            status: 'scheduled',
            scheduled_at: '2026-12-01T15:00:00Z',
            conducted_at: null,
            location_note: 'Salón Privado',
            footwear_heel_cm: 9,
            garment_state_note: 'Seda hilvanada',
            approval_scope: null,
            fit_approved_at: null,
            delivery_confirmed_at: null,
        };

        // Pasar en orden inverso para verificar ordenamiento cronológico session_number ASC
        const mNext = deriveCreationFittingMilestone([s2Scheduled, s1], REF_NOW_MS);
        expect(mNext.kind).toBe('next_scheduled');
        expect(mNext.orderedSessions.map((s) => s.session_number)).toEqual([1, 2]);
        expect(mNext.nextScheduledSession?.id).toBe(SESSION_2);
        expect(mNext.subtitle).toContain('tacón 9 cm');

        const s3FinalApproved: PortalFittingSessionView = {
            ...s2Scheduled,
            id: SESSION_3,
            session_number: 3,
            round_type: 'final_fitting',
            status: 'approved',
            conducted_at: '2026-12-02T16:00:00Z',
            approval_scope: 'final_for_delivery',
            fit_approved_at: '2026-12-02T16:45:00Z',
        };

        const mFinal = deriveCreationFittingMilestone([s1, s3FinalApproved], REF_NOW_MS);
        expect(mFinal.kind).toBe('final_approved');

        const s3Delivered: PortalFittingSessionView = {
            ...s3FinalApproved,
            delivery_confirmed_at: '2026-12-10T17:00:00Z',
        };
        const mDelivered = deriveCreationFittingMilestone([s1, s3Delivered], REF_NOW_MS);
        expect(mDelivered.kind).toBe('delivered');
        expect(mDelivered.deliveredSession?.delivery_confirmed_at).toBe('2026-12-10T17:00:00Z');
    });
});

test.describe('M09 P3 — Exportación Aislada de Calendario (.ics, Google, Outlook)', () => {
    const upcomingAppt: PortalAppointmentView = {
        id: APPT_1,
        appointment_type: 'final_fitting',
        status: 'confirmed',
        starts_at: '2026-12-05T15:30:00Z', // 10:30 AM America/Bogota
        ends_at: null, // Prueba de duración por defecto 60 min -> 11:30 AM
        location_space: 'probador_principal',
        preparation_notes: 'Traer calzado; lencería sin costuras, gracias.\nSegunda línea.',
        creation_id: CREATION_A,
    };

    test('calcula zona America/Bogota, duración 60m, escape RFC 5545 y CRLF en .ics', () => {
        const bogota = extractPortalBogotaParts(upcomingAppt.starts_at);
        expect(bogota).toEqual({
            date: '2026-12-05',
            time: '10:30',
            compact: '20261205T103000',
            isoOffset: '2026-12-05T10:30:00-05:00',
        });

        const endRange = resolvePortalAppointmentEndRange(upcomingAppt.starts_at, null);
        expect(endRange?.durationMinutes).toBe(60);

        expect(escapePortalIcsText('A; B, C\\D\r\nE')).toBe('A\\; B\\, C\\\\D\\nE');

        const ics = generatePortalAppointmentIcs(upcomingAppt, {
            creationName: 'Vestido Alta Costura',
            referenceNowMs: REF_NOW_MS,
            dtstampDate: new Date('2026-11-26T15:00:00Z'),
        });

        expect(ics).not.toBeNull();
        expect(ics!.includes('\r\n')).toBe(true);
        expect(ics!).toContain('TZID:America/Bogota');
        expect(ics!).toContain('DTSTART;TZID=America/Bogota:20261205T103000');
        expect(ics!).toContain('DTEND;TZID=America/Bogota:20261205T113000');
        expect(ics!).toContain('Traer calzado\\; lencería sin costuras\\, gracias.\\nSegunda línea.');
    });

    test('construye enlaces Google/Outlook válidos y bloquea citas pasadas/canceladas u orígenes inseguros', () => {
        const googleUrl = buildPortalGoogleCalendarUrl(upcomingAppt, {
            creationName: 'Traje Sastre',
            referenceNowMs: REF_NOW_MS,
        });
        expect(googleUrl).toContain('https://calendar.google.com/calendar/render?');
        expect(googleUrl).toContain('ctz=America%2FBogota');
        expect(googleUrl).toContain('20261205T103000%2F20261205T113000');

        const outlookUrl = buildPortalOutlookCalendarUrl(upcomingAppt, {
            referenceNowMs: REF_NOW_MS,
        });
        expect(outlookUrl).toContain('https://outlook.live.com/calendar/0/deeplink/compose?');
        expect(outlookUrl).toContain('2026-12-05T10%3A30%3A00-05%3A00');

        // Cita cancelada o pasada no genera .ics ni URLs
        expect(
            generatePortalAppointmentIcs(
                { ...upcomingAppt, status: 'cancelled' },
                { referenceNowMs: REF_NOW_MS }
            )
        ).toBeNull();
        expect(
            generatePortalAppointmentIcs(
                { ...upcomingAppt, starts_at: '2026-01-01T10:00:00Z' },
                { referenceNowMs: REF_NOW_MS }
            )
        ).toBeNull();

        // Bloqueo de origen arbitrario
        return openPortalExternalCalendarUrl('https://evil.example.com/cal').then((res) => {
            expect(res.ok).toBe(false);
        });
    });
});

test.describe('M09 P3 — Readers portalService, Sanitización, Aislamiento y Fallback 42703', () => {
    test('fetchPortalAppointmentsView aplica whitelist de 8 columnas, enmascara creaciones y ejecuta fallback 42703 acotado', async () => {
        const selectedColumnsLog: string[] = [];
        let callIndex = 0;

        const mockDb42703ThenSuccess = {
            from: () => ({
                select: (cols: string) => {
                    selectedColumnsLog.push(cols);
                    return {
                        order: async () => {
                            callIndex += 1;
                            if (callIndex === 1) {
                                return {
                                    data: null,
                                    error: {
                                        code: '42703',
                                        message: 'column v_portal_appointments.creation_id does not exist',
                                    },
                                };
                            }
                            return {
                                data: [
                                    {
                                        id: APPT_1,
                                        appointment_type: 'consultation',
                                        status: 'confirmed',
                                        starts_at: '2026-12-01T15:00:00Z',
                                        ends_at: '2026-12-01T16:00:00Z',
                                        location_space: 'salon_privado',
                                        preparation_notes: 'Nota curada',
                                        // Campos internos inyectados maliciosamente que deben descartarse:
                                        title: ' SECRETO INTERNO ',
                                        outcome_notes: 'MINUTA INTERNA',
                                        assigned_staff: 'Staff Privado',
                                    },
                                ],
                                error: null,
                            };
                        },
                    };
                },
            }),
        };

        const res = await fetchPortalAppointmentsView({
            dbClient: mockDb42703ThenSuccess,
            allowedCreationIds: [CREATION_A],
        });

        expect(res.ok).toBe(true);
        expect(selectedColumnsLog.length).toBe(2);
        expect(selectedColumnsLog[0]).not.toContain('*');
        expect(selectedColumnsLog[0]).toContain('creation_id');
        expect(selectedColumnsLog[1]).not.toContain('creation_id');
        expect(res.data).toHaveLength(1);
        expect(res.data[0].creation_id).toBeNull();
        expect('title' in (res.data[0] as unknown as Record<string, unknown>)).toBe(false);
        expect('outcome_notes' in (res.data[0] as unknown as Record<string, unknown>)).toBe(false);
        expect('assigned_staff' in (res.data[0] as unknown as Record<string, unknown>)).toBe(false);
    });

    test('fallback 42703 jamás oculta errores 42501 (RLS/anon), PGRST205 ni fallos de red', async () => {
        expect(
            isPortalP3UndefinedColumnFallbackEligible(
                { code: '42501', message: 'permission denied for view v_portal_appointments' },
                ['creation_id']
            )
        ).toBe(false);
        expect(
            isPortalP3UndefinedColumnFallbackEligible(
                { code: 'PGRST205', message: 'Could not find table' },
                ['creation_id']
            )
        ).toBe(false);
        expect(
            isPortalP3UndefinedColumnFallbackEligible(
                { code: '42703', message: 'column unknown_other_col does not exist' },
                ['creation_id']
            )
        ).toBe(false);

        let calls = 0;
        const mockUnauthorizedDb = {
            from: () => ({
                select: () => ({
                    order: async () => {
                        calls += 1;
                        return {
                            data: null,
                            error: { code: '42501', message: 'permission denied' },
                        };
                    },
                }),
            }),
        };

        const denied = await fetchPortalAppointmentsView({ dbClient: mockUnauthorizedDb });
        expect(denied.ok).toBe(false);
        expect(denied.status).toBe('unauthorized');
        expect(calls).toBe(1);
    });

    test('fetchPortalFittingSessionsView valida UUID fail-closed, descarta notas/deltas internos y aísla por creación', async () => {
        let queryCount = 0;
        const mockFittingsDb = {
            from: () => ({
                select: (cols: string) => {
                    expect(cols).not.toContain('*');
                    expect(cols).not.toContain('summary_notes');
                    expect(cols).not.toContain('delta_mm');
                    const chain = {
                        eq: () => chain,
                        order: () => ({
                            order: async () => {
                                queryCount += 1;
                                return {
                                    data: [
                                        {
                                            id: SESSION_1,
                                            creation_id: CREATION_A,
                                            session_number: 1,
                                            round_type: 'toile_first',
                                            title: 'Prueba #1',
                                            status: 'approved',
                                            scheduled_at: '2026-11-15T15:00:00Z',
                                            conducted_at: '2026-11-15T15:30:00Z',
                                            location_note: 'Probador Principal',
                                            footwear_heel_cm: 7.5,
                                            garment_state_note: 'Glasilla estructurada',
                                            approval_scope: 'intermediate_round',
                                            fit_approved_at: '2026-11-15T16:00:00Z',
                                            delivery_confirmed_at: null,
                                            // Campos internos simulados que jamás deben cruzar el sanitizador:
                                            summary_notes: 'Tensión 4mm sisa derecha',
                                            client_feedback_notes: 'Nota privada',
                                            fit_approval_notes: 'Dictamen interno',
                                            delta_mm: -4,
                                            row_version: 3,
                                        },
                                        {
                                            id: SESSION_2,
                                            creation_id: CREATION_B_HIDDEN,
                                            session_number: 1,
                                            round_type: 'toile_first',
                                            title: 'Otra creación no autorizada',
                                            status: 'completed',
                                            scheduled_at: '2026-11-16T15:00:00Z',
                                            conducted_at: '2026-11-16T15:30:00Z',
                                            location_note: null,
                                        },
                                    ],
                                    error: null,
                                };
                            },
                        }),
                    };
                    return chain;
                },
            }),
        };

        const invalidIdRes = await fetchPortalFittingSessionsView({
            dbClient: mockFittingsDb,
            creationId: 'bad-id',
        });
        expect(invalidIdRes.ok).toBe(false);
        expect(invalidIdRes.errorCode).toBe('22P02');
        expect(queryCount).toBe(0);

        const validRes = await fetchPortalFittingSessionsView({
            dbClient: mockFittingsDb,
            allowedCreationIds: [CREATION_A],
        });
        expect(validRes.ok).toBe(true);
        expect(validRes.data).toHaveLength(1);
        expect(validRes.data[0].creation_id).toBe(CREATION_A);
        expect(validRes.data[0].footwear_heel_cm).toBe(7.5);
        expect(validRes.data[0].approval_scope).toBe('intermediate_round');

        const rawObj = validRes.data[0] as unknown as Record<string, unknown>;
        expect('summary_notes' in rawObj).toBe(false);
        expect('client_feedback_notes' in rawObj).toBe(false);
        expect('fit_approval_notes' in rawObj).toBe(false);
        expect('delta_mm' in rawObj).toBe(false);
        expect('row_version' in rawObj).toBe(false);
    });
});

test.describe('M09 P3 — Seguridad H-P3-01, RPC y Auditoría Estática de Migración SQL', () => {
    test('rechaza publicación por client/anon o sesiones canceladas y permite admin/designer en aprobadas/entregadas', async () => {
        expect(
            validateFittingPortalPublication({
                actorRole: 'client',
                sessionId: SESSION_1,
                sessionStatus: 'approved',
                expectedRowVersion: 2,
                targetVisibility: 'summary_ready',
            })
        ).toEqual({
            allowed: false,
            errorCode: '42501',
            reason: 'Solo administración o diseño pueden gestionar la visibilidad en el Portal (M09).',
        });

        expect(
            validateFittingPortalPublication({
                actorRole: null,
                sessionId: SESSION_1,
                sessionStatus: 'scheduled',
                expectedRowVersion: 1,
                targetVisibility: 'summary_ready',
            }).allowed
        ).toBe(false);

        expect(
            validateFittingPortalPublication({
                actorRole: 'designer',
                sessionId: SESSION_1,
                sessionStatus: 'cancelled',
                expectedRowVersion: 1,
                targetVisibility: 'summary_ready',
            }).errorCode
        ).toBe('23514');

        expect(
            validateFittingPortalPublication({
                actorRole: 'designer',
                sessionId: SESSION_1,
                sessionStatus: 'approved',
                expectedRowVersion: 4,
                targetVisibility: 'summary_ready',
            }).allowed
        ).toBe(true);

        // Verificar wrapper RPC ante conflicto optimista PT409 y rechazo de entrada inválida
        let rpcInvoked = false;
        const badDtoRes = await setFittingSessionPortalVisibility(
            {
                sessionId: 'not-a-uuid',
                expectedRowVersion: 1,
                clientVisibility: 'summary_ready',
            },
            {
                dbClient: {
                    rpc: (async () => {
                        rpcInvoked = true;
                        return { data: null, error: null };
                    }) as any,
                },
            }
        );
        expect(badDtoRes.error?.code).toBe(M06_ERROR_NAMES.RULE_VIOLATION);
        expect(rpcInvoked).toBe(false);

        const conflictRes = await setFittingSessionPortalVisibility(
            {
                sessionId: SESSION_1,
                expectedRowVersion: 2,
                clientVisibility: 'summary_ready',
            },
            {
                dbClient: {
                    rpc: (async () => ({
                        data: null,
                        error: {
                            code: 'PT409',
                            message: 'Conflicto de concurrencia M06',
                        },
                    })) as any,
                },
            }
        );
        expect(conflictRes.error?.code).toBe(M06_ERROR_NAMES.CONCURRENCY_CONFLICT);
        expect(PORTAL_FITTING_CURATED_DISCLOSURE.protectedSummary).toContain('nunca se comparten');
    });

    test('verifica integridad estructural, ACL, SECURITY BARRIER e inmutabilidad M06 en la migración SQL local', () => {
        const nodeProcess = (
            globalThis as unknown as {
                process: {
                    cwd: () => string;
                    getBuiltinModule: (name: string) => any;
                };
            }
        ).process;
        const nodeFs = nodeProcess.getBuiltinModule('fs') as {
            readFileSync: (p: string, enc: string) => string;
        };
        const nodePath = nodeProcess.getBuiltinModule('path') as {
            resolve: (...parts: string[]) => string;
        };

        const sqlPath = nodePath.resolve(
            nodeProcess.cwd(),
            'supabase/migrations/20261126180000_m09_p3_appointments_fittings_portal.sql'
        );
        const sql = nodeFs.readFileSync(sqlPath, 'utf8');
        const executableSql = sql.replace(/--.*$/gm, '');

        // Transacción y timeouts
        expect(executableSql).toContain('BEGIN;');
        expect(executableSql).toContain('COMMIT;');
        expect(executableSql).toContain("SET LOCAL lock_timeout = '5s';");
        expect(executableSql).toContain("SET LOCAL statement_timeout = '60s';");

        // Prohibición de DROP VIEW ejecutable y preservación de security_barrier / grantor PG 17
        expect(executableSql).not.toMatch(/DROP\s+VIEW/i);
        expect(sql).toContain('SET LOCAL ROLE atelier_portal_reader;');
        expect(sql).toContain('WITH (security_barrier = true, security_invoker = false)');
        expect(sql).toContain(
            'REVOKE ALL ON public.v_portal_appointments, public.v_portal_fitting_sessions FROM PUBLIC, anon;'
        );
        expect(sql).toContain(
            'REVOKE ALL ON TABLE public.atelier_fitting_adjustments FROM atelier_portal_reader;'
        );

        // Excepción H-P3-01 acotada estrictamente al GUC local + is_admin_or_designer + 42 columnas IS NOT DISTINCT FROM OLD
        expect(sql).toContain("pg_catalog.current_setting('atelier.m09_visibility_rpc', true) = 'on'");
        expect(sql).toContain('AND public.is_admin_or_designer()');
        expect(sql).toContain("AND NEW.client_visibility IN ('internal_only', 'summary_ready')");
        expect(sql).toContain('AND NEW.summary_notes IS NOT DISTINCT FROM OLD.summary_notes');
        expect(sql).toContain('AND NEW.fit_approval_notes IS NOT DISTINCT FROM OLD.fit_approval_notes');
        expect(sql).toContain('AND NEW.delivery_notes IS NOT DISTINCT FROM OLD.delivery_notes');
        expect(sql).toContain('AND NEW.row_version IS NOT DISTINCT FROM OLD.row_version');
        expect(sql).toContain("IF OLD.status = 'cancelled' THEN");
        expect(sql).toContain("IF OLD.status = 'approved' THEN");

        // Columnas prohibidas jamás proyectadas en SELECT de las vistas
        const viewsSection = sql.slice(
            sql.indexOf('-- 3. EXTENSIÓN ADITIVA DE VISTAS'),
            sql.indexOf('-- 4. RESOLUCIÓN H-P3-01')
        );
        expect(viewsSection).not.toContain('outcome_notes');
        expect(viewsSection).not.toContain('assigned_staff');
        expect(viewsSection).not.toContain('ap.title');
        expect(viewsSection).not.toContain('summary_notes');
        expect(viewsSection).not.toContain('client_feedback_notes');
        expect(viewsSection).not.toContain('fit_approval_notes');
        expect(viewsSection).not.toContain('delivery_notes');
        expect(viewsSection).not.toContain('delivery_checklist');
        expect(viewsSection).not.toContain('balance_assessment');

        // RPC cerrada a PUBLIC, anon y atelier_portal_reader
        expect(sql).toContain(
            'REVOKE ALL ON FUNCTION public.set_fitting_session_portal_visibility_m09(UUID, INT, TEXT)'
        );
        expect(sql).toContain('FROM PUBLIC, anon, atelier_portal_reader;');

        // Cero menciones o DML sobre clientes reales
        expect(sql).not.toContain('754e096a-989f-4338-bb71-966ccd236043');
        expect(sql).not.toContain('90215c93-666b-45e7-9b52-08a35f4d5e5b');
        expect(sql).not.toContain('141693a0-01e8-498a-bbb3-1c4f98036543');
    });

    test('ACT-13.2-R1: verifica orden exacto de owner transitorio postgres -> atelier_portal_reader y cero privilegios sobre schema auth', () => {
        const nodeProcess = (
            globalThis as unknown as {
                process: {
                    cwd: () => string;
                    getBuiltinModule: (name: string) => any;
                };
            }
        ).process;
        const nodeFs = nodeProcess.getBuiltinModule('fs') as {
            readFileSync: (p: string, enc: string) => string;
        };
        const nodePath = nodeProcess.getBuiltinModule('path') as {
            resolve: (...parts: string[]) => string;
        };

        const sqlPath = nodePath.resolve(
            nodeProcess.cwd(),
            'supabase/migrations/20261126180000_m09_p3_appointments_fittings_portal.sql'
        );
        const sql = nodeFs.readFileSync(sqlPath, 'utf8');
        const executableSql = sql.replace(/--.*$/gm, '');

        // Prohibido otorgar USAGE o CREATE sobre schema auth o funciones/tablas de auth
        expect(executableSql).not.toMatch(/GRANT\s+.*\s+ON\s+SCHEMA\s+auth\b/i);
        expect(executableSql).not.toMatch(/GRANT\s+.*\s+ON\s+.*\bauth\./i);

        // Secuencia estricta dentro de Sección 3:
        // 1) OWNER TO postgres -> 2) CREATE OR REPLACE VIEW (ambas) ->
        // 3) GRANT CREATE ON SCHEMA public -> 4) OWNER TO atelier_portal_reader ->
        // 5) REVOKE CREATE ON SCHEMA public -> 6) SET LOCAL ROLE atelier_portal_reader -> 7) RESET ROLE
        const idxOwnerToPostgresAppt = executableSql.indexOf(
            'ALTER VIEW public.v_portal_appointments OWNER TO postgres;'
        );
        const idxOwnerToPostgresFit = executableSql.indexOf(
            'ALTER VIEW public.v_portal_fitting_sessions OWNER TO postgres;'
        );
        const idxCreateAppt = executableSql.indexOf(
            'CREATE OR REPLACE VIEW public.v_portal_appointments'
        );
        const idxCreateFit = executableSql.indexOf(
            'CREATE OR REPLACE VIEW public.v_portal_fitting_sessions'
        );
        const idxGrantCreatePublic = executableSql.indexOf(
            'GRANT CREATE ON SCHEMA public TO atelier_portal_reader;'
        );
        const idxOwnerRestoreAppt = executableSql.indexOf(
            'ALTER VIEW public.v_portal_appointments OWNER TO atelier_portal_reader;'
        );
        const idxOwnerRestoreFit = executableSql.indexOf(
            'ALTER VIEW public.v_portal_fitting_sessions OWNER TO atelier_portal_reader;'
        );
        const idxRevokeCreatePublic = executableSql.indexOf(
            'REVOKE CREATE ON SCHEMA public FROM atelier_portal_reader;'
        );
        const idxSetRole = executableSql.indexOf('SET LOCAL ROLE atelier_portal_reader;');
        const idxResetRole = executableSql.indexOf('RESET ROLE;');

        expect(idxOwnerToPostgresAppt).toBeGreaterThan(0);
        expect(idxOwnerToPostgresFit).toBeGreaterThan(idxOwnerToPostgresAppt);
        expect(idxCreateAppt).toBeGreaterThan(idxOwnerToPostgresFit);
        expect(idxCreateFit).toBeGreaterThan(idxCreateAppt);
        expect(idxGrantCreatePublic).toBeGreaterThan(idxCreateFit);
        expect(idxOwnerRestoreAppt).toBeGreaterThan(idxGrantCreatePublic);
        expect(idxOwnerRestoreFit).toBeGreaterThan(idxOwnerRestoreAppt);
        expect(idxRevokeCreatePublic).toBeGreaterThan(idxOwnerRestoreFit);
        expect(idxSetRole).toBeGreaterThan(idxRevokeCreatePublic);
        expect(idxResetRole).toBeGreaterThan(idxSetRole);
    });
});
