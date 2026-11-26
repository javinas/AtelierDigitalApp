// ==============================================================================
// ATELIER DIGITAL — UTILIDADES PURAS M09 P3: CITAS, FITTINGS Y SEGUIMIENTO
// Archivo: src/utils/portalFittingsAndAgenda.ts
// ==============================================================================
// Lógica pura, determinista y fail-closed para:
// - Agrupación de citas en próximas (ASC) e historial (DESC), exclusión de canceladas
//   y enmascaramiento defensivo de creation_id no autorizado.
// - Seguimiento cronológico de pruebas M06 por creación, derivación del hito actual
//   (programada, ronda intermedia, calce final aprobado, prenda entregada) y
//   formateo curado de altura de tacón y alcance de aprobación.
// - Validación de reglas de publicación curada H-P3-01 (internal_only <-> summary_ready).
// ==============================================================================

import { LOCATION_SPACE_LABELS } from '../components/agenda/agendaLabels';
import { AtelierLocationSpace } from '../types/agenda';
import {
    FittingApprovalScope,
    FittingClientVisibility,
    FittingSessionStatus,
    isFittingClientVisibility,
} from '../types/fitting';
import {
    PortalAppointmentView,
    PortalFittingSessionView,
    PortalViewReadStatus,
} from '../types/portal';
import { isValidPortalUuid } from './portalCreationProgress';

// ==============================================================================
// 1. CITAS DEL CLIENTE (M08 -> M09)
// ==============================================================================

const TERMINAL_PAST_APPOINTMENT_STATUSES = new Set(['completed', 'no_show']);
const ACTIVE_UPCOMING_APPOINTMENT_STATUSES = new Set(['scheduled', 'confirmed', 'rescheduled']);

export interface GroupedPortalAppointments {
    upcoming: PortalAppointmentView[];
    past: PortalAppointmentView[];
    nextAppointment: PortalAppointmentView | null;
    totalVisible: number;
}

export interface GroupPortalAppointmentsOptions {
    /** Conjunto de creation_id con permiso creations:view activo para enmascarar vínculos no autorizados */
    authorizedCreationIds?: Iterable<string>;
    /** Si se indica, filtra exclusivamente citas vinculadas a esta creación autorizada */
    filterCreationId?: string | null;
    /** Reloj de referencia en ms para pruebas deterministas */
    referenceNowMs?: number;
}

/**
 * Formatea un código de espacio físico de M08 (ej. 'probador_principal') o etiqueta libre
 * a una descripción editorial apta para la clienta.
 */
export function formatPortalLocationSpaceLabel(locationSpace?: string | null): string {
    if (!locationSpace) return 'Atelier By Katherine Carroll';
    const clean = String(locationSpace).trim();
    if (!clean) return 'Atelier By Katherine Carroll';
    if (Object.prototype.hasOwnProperty.call(LOCATION_SPACE_LABELS, clean)) {
        return LOCATION_SPACE_LABELS[clean as AtelierLocationSpace];
    }
    return clean;
}

/**
 * Enmascara creation_id en una cita si no es un UUID válido o si la clienta no posee
 * permiso creations:view sobre esa creación (defensa en profundidad espejo de SQL).
 */
export function maskUnauthorizedAppointmentCreationId(
    appointment: PortalAppointmentView,
    authorizedCreationIds?: Iterable<string>
): PortalAppointmentView {
    const rawCreationId =
        appointment.creation_id != null ? String(appointment.creation_id).trim() : '';

    if (!rawCreationId || !isValidPortalUuid(rawCreationId)) {
        if (appointment.creation_id === null) return appointment;
        return { ...appointment, creation_id: null };
    }

    if (authorizedCreationIds !== undefined) {
        const allowedSet = new Set<string>();
        for (const id of authorizedCreationIds) {
            if (typeof id === 'string' && isValidPortalUuid(id)) {
                allowedSet.add(id.trim().toLowerCase());
            }
        }
        if (!allowedSet.has(rawCreationId.toLowerCase())) {
            return { ...appointment, creation_id: null };
        }
    }

    return appointment.creation_id === rawCreationId
        ? appointment
        : { ...appointment, creation_id: rawCreationId };
}

/**
 * Determina si una cita visible del portal corresponde a una cita próxima/vigente.
 * Excluye siempre canceladas, realizadas (completed), inasistencias (no_show) y fechas inválidas.
 */
export function isUpcomingPortalAppointment(
    appointment: PortalAppointmentView,
    referenceNowMs: number = Date.now()
): boolean {
    if (!appointment || typeof appointment !== 'object') return false;
    const status = String(appointment.status || '').trim().toLowerCase();
    if (!status || status === 'cancelled' || TERMINAL_PAST_APPOINTMENT_STATUSES.has(status)) {
        return false;
    }

    const startMs = new Date(appointment.starts_at).getTime();
    if (Number.isNaN(startMs)) return false;

    const endMs = appointment.ends_at ? new Date(appointment.ends_at).getTime() : Number.NaN;
    const effectiveEndMs = !Number.isNaN(endMs) && endMs >= startMs ? endMs : startMs;

    if (!ACTIVE_UPCOMING_APPOINTMENT_STATUSES.has(status)) {
        return effectiveEndMs >= referenceNowMs;
    }

    return effectiveEndMs >= referenceNowMs;
}

/**
 * Indica si una cita del portal puede exportarse al calendario personal (.ics / Google / Outlook).
 * Solo se habilita en citas próximas activas con fecha de inicio válida.
 */
export function canExportPortalAppointmentToCalendar(
    appointment: PortalAppointmentView,
    referenceNowMs: number = Date.now()
): boolean {
    if (!isUpcomingPortalAppointment(appointment, referenceNowMs)) {
        return false;
    }
    const status = String(appointment.status || '').trim().toLowerCase();
    return ACTIVE_UPCOMING_APPOINTMENT_STATUSES.has(status);
}

/**
 * Agrupa citas del portal en próximas (starts_at ASC, id ASC) e historial (starts_at DESC, id DESC),
 * excluyendo canceladas, descartando entradas malformadas y aplicando enmascaramiento de creation_id.
 */
export function groupPortalAppointments(
    appointments: readonly PortalAppointmentView[],
    options?: GroupPortalAppointmentsOptions
): GroupedPortalAppointments {
    const nowMs = options?.referenceNowMs ?? Date.now();

    if (options?.filterCreationId !== undefined && options.filterCreationId !== null) {
        if (!isValidPortalUuid(options.filterCreationId)) {
            return {
                upcoming: [],
                past: [],
                nextAppointment: null,
                totalVisible: 0,
            };
        }
    }

    const targetCreationLower =
        options?.filterCreationId && isValidPortalUuid(options.filterCreationId)
            ? options.filterCreationId.trim().toLowerCase()
            : null;

    const upcoming: PortalAppointmentView[] = [];
    const past: PortalAppointmentView[] = [];

    for (const raw of appointments || []) {
        if (!raw || typeof raw !== 'object') continue;
        const cleanId = String(raw.id || '').trim();
        if (!isValidPortalUuid(cleanId)) continue;

        const status = String(raw.status || '').trim().toLowerCase();
        if (!status || status === 'cancelled') continue;

        const startMs = new Date(raw.starts_at).getTime();
        if (Number.isNaN(startMs)) continue;

        const masked = maskUnauthorizedAppointmentCreationId(
            { ...raw, id: cleanId },
            options?.authorizedCreationIds
        );

        if (targetCreationLower !== null) {
            if (!masked.creation_id || masked.creation_id.toLowerCase() !== targetCreationLower) {
                continue;
            }
        }

        if (isUpcomingPortalAppointment(masked, nowMs)) {
            upcoming.push(masked);
        } else {
            past.push(masked);
        }
    }

    upcoming.sort((a, b) => {
        const diff = new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime();
        if (diff !== 0) return diff;
        return a.id.localeCompare(b.id);
    });

    past.sort((a, b) => {
        const diff = new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime();
        if (diff !== 0) return diff;
        return b.id.localeCompare(a.id);
    });

    return {
        upcoming,
        past,
        nextAppointment: upcoming[0] ?? null,
        totalVisible: upcoming.length + past.length,
    };
}

// ==============================================================================
// 2. FITTINGS Y SEGUIMIENTO DE PRUEBAS (M06 -> M09)
// ==============================================================================

export type CreationFittingMilestoneKind =
    | 'empty'
    | 'next_scheduled'
    | 'in_progress'
    | 'adjustments_in_progress'
    | 'intermediate_approved'
    | 'final_approved'
    | 'delivered';

export interface CreationFittingMilestoneSummary {
    kind: CreationFittingMilestoneKind;
    badgeLabel: string;
    headline: string;
    subtitle: string;
    nextScheduledSession: PortalFittingSessionView | null;
    latestApprovedSession: PortalFittingSessionView | null;
    deliveredSession: PortalFittingSessionView | null;
    orderedSessions: PortalFittingSessionView[];
    completedRoundsCount: number;
    totalSessions: number;
}

/**
 * Formatea de manera editorial la altura de tacón curada (0..25 cm).
 * Retorna null si no aplica o si el dato está fuera de rango válido.
 */
export function formatPortalHeelHeight(heelCm?: number | null): string | null {
    if (heelCm === null || heelCm === undefined) return null;
    const numeric = Number(heelCm);
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > 25) return null;
    if (numeric === 0) return 'Calzado plano (0 cm)';
    const formatted = Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(1).replace(/\.0$/, '');
    return `Tacón ${formatted} cm`;
}

/**
 * Resumen editorial curado del alcance de aprobación o entrega de una sesión M06.
 * Jamás expone nombres de personal ni notas técnicas internas de aprobación/entrega.
 */
export function formatPortalApprovalScopeSummary(
    approvalScope?: FittingApprovalScope | string | null,
    hasDeliveryConfirmed?: boolean
): string | null {
    if (hasDeliveryConfirmed) {
        return 'Prenda entregada oficialmente';
    }
    if (approvalScope === 'final_for_delivery') {
        return 'Calce final aprobado · Lista para entrega';
    }
    if (approvalScope === 'intermediate_round') {
        return 'Ronda intermedia superada';
    }
    return null;
}

/**
 * Ordena cronológicamente las sesiones de prueba válidas (excluyendo canceladas y UUID inválidos)
 * por session_number ASC y desempate determinista.
 */
export function sortPortalFittingSessionsChronologically(
    sessions: readonly PortalFittingSessionView[],
    allowedCreationIds?: Iterable<string>
): PortalFittingSessionView[] {
    const allowedSet =
        allowedCreationIds !== undefined
            ? new Set(
                  Array.from(allowedCreationIds)
                      .filter((id) => typeof id === 'string' && isValidPortalUuid(id))
                      .map((id) => id.trim().toLowerCase())
              )
            : null;

    const valid: PortalFittingSessionView[] = [];
    for (const raw of sessions || []) {
        if (!raw || typeof raw !== 'object') continue;
        if (!isValidPortalUuid(raw.id) || !isValidPortalUuid(raw.creation_id)) continue;
        if (String(raw.status || '').toLowerCase() === 'cancelled') continue;
        if (allowedSet !== null && !allowedSet.has(raw.creation_id.trim().toLowerCase())) {
            continue;
        }
        valid.push(raw);
    }

    valid.sort((a, b) => {
        const numDiff = (a.session_number || 0) - (b.session_number || 0);
        if (numDiff !== 0) return numDiff;
        const aRef = a.conducted_at || a.scheduled_at || '';
        const bRef = b.conducted_at || b.scheduled_at || '';
        const dateCmp = aRef.localeCompare(bRef);
        if (dateCmp !== 0) return dateCmp;
        return a.id.localeCompare(b.id);
    });

    return valid;
}

/**
 * Deriva el hito actual de seguimiento de pruebas para una creación autorizada.
 */
export function deriveCreationFittingMilestone(
    sessions: readonly PortalFittingSessionView[],
    referenceNowMs: number = Date.now()
): CreationFittingMilestoneSummary {
    const ordered = sortPortalFittingSessionsChronologically(sessions);

    if (ordered.length === 0) {
        return {
            kind: 'empty',
            badgeLabel: 'SIN PRUEBAS PUBLICADAS',
            headline: 'Seguimiento de pruebas pendiente de apertura',
            subtitle:
                'Cuando el atelier habilite el resumen de tus sesiones de calce, podrás consultar aquí cada ronda y su preparación.',
            nextScheduledSession: null,
            latestApprovedSession: null,
            deliveredSession: null,
            orderedSessions: [],
            completedRoundsCount: 0,
            totalSessions: 0,
        };
    }

    let deliveredSession: PortalFittingSessionView | null = null;
    let latestApprovedSession: PortalFittingSessionView | null = null;
    const scheduledCandidates: PortalFittingSessionView[] = [];
    let completedRoundsCount = 0;

    for (const session of ordered) {
        if (
            session.status === 'completed' ||
            session.status === 'adjustments_required' ||
            session.status === 'approved' ||
            Boolean(session.conducted_at)
        ) {
            completedRoundsCount += 1;
        }
        if (session.status === 'approved') {
            latestApprovedSession = session;
        }
        if (session.delivery_confirmed_at) {
            deliveredSession = session;
        }
        if (session.status === 'scheduled' && !session.conducted_at) {
            scheduledCandidates.push(session);
        }
    }

    // Priorizar la próxima cita programada futura más cercana; si todas las programadas ya pasaron pero siguen pendientes, tomar la primera pendiente
    scheduledCandidates.sort((a, b) => {
        const aMs = a.scheduled_at ? new Date(a.scheduled_at).getTime() : Number.POSITIVE_INFINITY;
        const bMs = b.scheduled_at ? new Date(b.scheduled_at).getTime() : Number.POSITIVE_INFINITY;
        const aFuture = !Number.isNaN(aMs) && aMs >= referenceNowMs;
        const bFuture = !Number.isNaN(bMs) && bMs >= referenceNowMs;
        if (aFuture && !bFuture) return -1;
        if (!aFuture && bFuture) return 1;
        if (!Number.isNaN(aMs) && !Number.isNaN(bMs) && aMs !== bMs) return aMs - bMs;
        return a.session_number - b.session_number;
    });

    const nextScheduledSession = scheduledCandidates[0] ?? null;
    const latestSession = ordered[ordered.length - 1];

    if (deliveredSession) {
        return {
            kind: 'delivered',
            badgeLabel: 'PRENDA ENTREGADA',
            headline: 'Entrega oficial confirmada por el Atelier',
            subtitle:
                'Tu creación completó satisfactoriamente sus pruebas de calce y el ceremonial de entrega.',
            nextScheduledSession: null,
            latestApprovedSession,
            deliveredSession,
            orderedSessions: ordered,
            completedRoundsCount,
            totalSessions: ordered.length,
        };
    }

    if (
        latestApprovedSession &&
        latestApprovedSession.approval_scope === 'final_for_delivery' &&
        !nextScheduledSession
    ) {
        return {
            kind: 'final_approved',
            badgeLabel: 'CALCE FINAL APROBADO',
            headline: 'Calce final aprobado · Lista para entrega',
            subtitle:
                'La prueba final fue aprobada satisfactoriamente. Tu prenda se encuentra lista para coordinar la entrega.',
            nextScheduledSession: null,
            latestApprovedSession,
            deliveredSession: null,
            orderedSessions: ordered,
            completedRoundsCount,
            totalSessions: ordered.length,
        };
    }

    if (nextScheduledSession) {
        const heelHint = formatPortalHeelHeight(nextScheduledSession.footwear_heel_cm);
        return {
            kind: 'next_scheduled',
            badgeLabel: `PRÓXIMA · PRUEBA #${nextScheduledSession.session_number}`,
            headline: `Próxima sesión: Prueba #${nextScheduledSession.session_number}`,
            subtitle: heelHint
                ? `Recuerda asistir con tu calzado de referencia (${heelHint.toLowerCase()}) para verificar caída y largo.`
                : 'Sesión programada en el atelier para verificar silueta y calce sobre cuerpo.',
            nextScheduledSession,
            latestApprovedSession,
            deliveredSession: null,
            orderedSessions: ordered,
            completedRoundsCount,
            totalSessions: ordered.length,
        };
    }

    if (latestSession.status === 'adjustments_required') {
        return {
            kind: 'adjustments_in_progress',
            badgeLabel: 'AFINACIÓN EN TALLER',
            headline: `Refinamiento posterior a Prueba #${latestSession.session_number}`,
            subtitle:
                'El atelier está aplicando los acabados y afinaciones derivados de tu última sesión de prueba.',
            nextScheduledSession: null,
            latestApprovedSession,
            deliveredSession: null,
            orderedSessions: ordered,
            completedRoundsCount,
            totalSessions: ordered.length,
        };
    }

    if (latestApprovedSession && latestApprovedSession.approval_scope === 'intermediate_round') {
        return {
            kind: 'intermediate_approved',
            badgeLabel: 'RONDA INTERMEDIA APROBADA',
            headline: `Prueba #${latestApprovedSession.session_number} superada satisfactoriamente`,
            subtitle:
                'La estructura evaluada en esta ronda fue validada y tu creación avanza hacia su siguiente fase.',
            nextScheduledSession: null,
            latestApprovedSession,
            deliveredSession: null,
            orderedSessions: ordered,
            completedRoundsCount,
            totalSessions: ordered.length,
        };
    }

    return {
        kind: 'in_progress',
        badgeLabel: 'EN SEGUIMIENTO DE CALCE',
        headline: `Prueba #${latestSession.session_number} registrada en expediente`,
        subtitle:
            'Tu pieza continúa en seguimiento sartorial dentro del taller By Katherine Carroll.',
        nextScheduledSession: null,
        latestApprovedSession,
        deliveredSession: null,
        orderedSessions: ordered,
        completedRoundsCount,
        totalSessions: ordered.length,
    };
}

// ==============================================================================
// 3. CLASIFICACIÓN DE ERRORES DE SECCIÓN Y REGLAS H-P3-01 (M06 -> M09)
// ==============================================================================

export type PortalSectionErrorState =
    | 'none'
    | 'unauthorized'
    | 'view_unavailable'
    | 'recoverable_error';

export function classifyPortalSectionError(
    viewError?: { status: PortalViewReadStatus; code: string | null } | null
): PortalSectionErrorState {
    if (!viewError) return 'none';
    if (viewError.status === 'unauthorized') return 'unauthorized';
    const code = (viewError.code || '').toUpperCase();
    if (viewError.status === 'backend_unavailable' && (code === 'PGRST205' || code === '42P01')) {
        return 'view_unavailable';
    }
    if (viewError.status === 'error' || viewError.status === 'backend_unavailable') {
        return 'recoverable_error';
    }
    return 'none';
}

export const PORTAL_FITTING_CURATED_DISCLOSURE = {
    exposedSummary:
        'Ronda, título curado, estado, fecha, sala, altura de tacón, estado general de la prenda e hito de aprobación o entrega.',
    protectedSummary:
        'Notas técnicas de taller, percepción interna, deltas milimétricos, dictámenes CAD y checklist de entrega nunca se comparten.',
} as const;

export interface ValidateFittingPortalPublicationParams {
    actorRole?: string | null;
    sessionId?: string | null;
    sessionStatus?: FittingSessionStatus | string | null;
    expectedRowVersion?: number | null;
    targetVisibility?: FittingClientVisibility | string | null;
}

export interface ValidateFittingPortalPublicationResult {
    allowed: boolean;
    errorCode?: '42501' | '23514';
    reason?: string;
}

/**
 * Valida en cliente (espejo exacto de public.set_fitting_session_portal_visibility_m09)
 * que solo admin/designer puedan alternar internal_only <-> summary_ready sobre sesiones no canceladas.
 */
export function validateFittingPortalPublication(
    params: ValidateFittingPortalPublicationParams
): ValidateFittingPortalPublicationResult {
    const role = String(params.actorRole || '').trim().toLowerCase();
    if (role !== 'admin' && role !== 'designer') {
        return {
            allowed: false,
            errorCode: '42501',
            reason: 'Solo administración o diseño pueden gestionar la visibilidad en el Portal (M09).',
        };
    }

    if (!isValidPortalUuid(params.sessionId)) {
        return {
            allowed: false,
            errorCode: '23514',
            reason: 'Identificador de sesión de prueba inválido.',
        };
    }

    if (
        typeof params.expectedRowVersion !== 'number' ||
        !Number.isInteger(params.expectedRowVersion) ||
        params.expectedRowVersion < 1
    ) {
        return {
            allowed: false,
            errorCode: '23514',
            reason: 'Versión de concurrencia de la sesión inválida.',
        };
    }

    if (String(params.sessionStatus || '').trim().toLowerCase() === 'cancelled') {
        return {
            allowed: false,
            errorCode: '23514',
            reason: 'Las sesiones de prueba canceladas son inmutables y no pueden publicarse en el portal.',
        };
    }

    if (!isFittingClientVisibility(params.targetVisibility)) {
        return {
            allowed: false,
            errorCode: '23514',
            reason: 'Valor de visibilidad no permitido (solo internal_only o summary_ready).',
        };
    }

    return { allowed: true };
}
