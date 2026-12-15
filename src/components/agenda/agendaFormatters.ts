// ==============================================================================
// ATELIER DIGITAL — FORMATEADORES Y UTILIDADES: MÓDULO 08 — AGENDA
// Archivo: src/components/agenda/agendaFormatters.ts
// ==============================================================================

import {
    addMinutesToBogotaIso,
    buildBogotaTimestamptz,
    extractBogotaDateAndTime,
    formatBogotaDateHeading,
    getBogotaIsoDate,
    isAutomatedTestClientRecord,
} from '../../services/agendaService';
import type { AppointmentType, UnifiedAgendaItem } from '../../types/agenda';
import type { Creation } from '../../types/creation';
import type { FittingSession } from '../../types/fitting';
import { APPOINTMENT_TYPE_LABELS, LOCATION_SPACE_LABELS } from './agendaLabels';

const MONTHS_ES_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const SPACE_CODE_PATTERN = new RegExp(
    `\\b(${Object.keys(LOCATION_SPACE_LABELS).join('|')})\\b`,
    'g',
);

/**
 * Reemplaza códigos técnicos de espacio (ej. "probador_principal") por
 * etiquetas humanas en mensajes de error y conflicto de la base de datos.
 */
export function humanizeAgendaErrorMessage(raw?: string | null): string {
    const clean = (raw || '').trim();
    if (!clean) return 'No se pudo completar la operación en agenda.';
    return clean.replace(SPACE_CODE_PATTERN, (code) => {
        const label = LOCATION_SPACE_LABELS[code as keyof typeof LOCATION_SPACE_LABELS];
        return label || code;
    });
}

export function formatBogotaShortDateEs(isoDate?: string | null): string {
    if (!isoDate) return '';
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
    if (!match) return isoDate;
    const day = Number(match[3]);
    const monthIdx = Number(match[2]) - 1;
    const year = match[1];
    if (monthIdx < 0 || monthIdx > 11) return isoDate;
    return `${day} ${MONTHS_ES_SHORT[monthIdx]} ${year}`;
}

export function formatWeekRangeEs(startIso?: string | null, endIso?: string | null): string {
    if (!startIso || !endIso) return '';
    const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startIso.trim());
    const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endIso.trim());
    if (!m1 || !m2) return `${startIso} → ${endIso}`;
    const d1 = Number(m1[3]);
    const d2 = Number(m2[3]);
    const mo1 = Number(m1[2]) - 1;
    const mo2 = Number(m2[2]) - 1;
    if (m1[1] === m2[1] && mo1 === mo2) {
        return `${d1} – ${d2} ${MONTHS_ES_SHORT[mo1]} ${m1[1]}`;
    }
    return `${d1} ${MONTHS_ES_SHORT[mo1]} – ${d2} ${MONTHS_ES_SHORT[mo2]} ${m2[1]}`;
}

export function getInitials(name?: string | null): string {
    const clean = (name || '').trim();
    if (!clean) return 'AT';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function isHiddenTestClient(client: { full_name?: string | null; email?: string | null }): boolean {
    const name = (client.full_name || '').trim();
    const email = (client.email || '').trim().toLowerCase();
    return (
        isAutomatedTestClientRecord(name) ||
        /^\s*\[(e2e|piloto|test)/i.test(name) ||
        email.endsWith('.invalid') ||
        email.endsWith('.test')
    );
}

/**
 * Construye un mensaje amable solo con información pertinente para la clienta
 * (excluyendo notas internas del taller).
 */
export function buildClientAppointmentMessage(item: UnifiedAgendaItem): {
    subject: string;
    body: string;
} {
    const clientName = (item.client_name || 'estimada clienta').trim();
    const typeLabel = APPOINTMENT_TYPE_LABELS[item.appointment_type] || 'Cita de Atelier';
    const dateLabel = formatBogotaDateHeading(item.bogota_date);
    const spaceLabel =
        item.location_label_override || LOCATION_SPACE_LABELS[item.location_space] || 'Atelier By Katherine Carroll';

    const creationLine = item.creation_name ? `• Prenda / Encargo: ${item.creation_name}\n` : '';
    const locationLine =
        item.location_space === 'virtual'
            ? '• Modalidad: Videollamada (enviaremos el enlace antes de iniciar)\n'
            : `• Espacio: ${spaceLabel} · Atelier By Katherine Carroll\n`;

    const subject = `Recordatorio de cita · ${typeLabel} (${formatBogotaShortDateEs(item.bogota_date)}) — By Katherine Carroll`;
    const body =
        `Hola ${clientName},\n\n` +
        `Te confirmamos los detalles de tu próxima cita en nuestro atelier:\n` +
        `• Motivo: ${typeLabel}\n` +
        `${creationLine}` +
        `• Fecha: ${dateLabel}\n` +
        `• Hora: ${item.bogota_start_time} – ${item.bogota_end_time} (hora Colombia)\n` +
        `${locationLine}\n` +
        `Por favor respóndenos por este medio si deseas confirmar tu asistencia o reprogramar con anticipación.\n\n` +
        `Con cariño,\nAtelier By Katherine Carroll`;

    return { subject, body };
}

export function normalizeWhatsAppDigits(rawPhone?: string | null): string | null {
    const digits = (rawPhone || '').replace(/\D+/g, '');
    if (digits.length < 7) return null;
    if (digits.length === 10 && digits.startsWith('3')) {
        return `57${digits}`;
    }
    return digits;
}

export function buildWhatsAppAppointmentUrl(
    phone: string | null | undefined,
    message: string,
): string | null {
    const digits = normalizeWhatsAppDigits(phone);
    if (!digits) return null;
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildMailtoAppointmentUrl(
    email: string | null | undefined,
    subject: string,
    body: string,
): string {
    const target = (email || '').trim();
    return `mailto:${encodeURIComponent(target)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function toCompactStampBogota(dateStr: string, timeStr: string): string {
    const d = dateStr.trim().replace(/-/g, '').slice(0, 8);
    const match = /^(\d{1,2}):(\d{2})/.exec((timeStr || '').trim());
    const hh = match ? String(Math.min(23, Math.max(0, Number(match[1])))).padStart(2, '0') : '09';
    const mm = match ? String(Math.min(59, Math.max(0, Number(match[2])))).padStart(2, '0') : '00';
    return `${d}T${hh}${mm}00`;
}

/**
 * Construye URL de plantilla para Google Calendar exclusivamente con datos
 * públicos para la clienta (sin notas internas ni registros privados del taller).
 */
export function buildClientGoogleCalendarUrl(item: UnifiedAgendaItem): string {
    const typeLabel = APPOINTMENT_TYPE_LABELS[item.appointment_type] || 'Cita de Atelier';
    const title = item.creation_name
        ? `Cita Atelier · ${typeLabel} (${item.creation_name})`
        : `Cita Atelier · ${typeLabel}`;

    const spaceLabel =
        item.location_label_override || LOCATION_SPACE_LABELS[item.location_space] || 'Atelier By Katherine Carroll';
    const locationDisplay =
        item.location_space === 'virtual'
            ? 'Videollamada · Atelier By Katherine Carroll'
            : `${spaceLabel} · Atelier By Katherine Carroll`;

    let startCompact = toCompactStampBogota(item.bogota_date, item.bogota_start_time);
    let endDate = item.bogota_date;
    let endTime = item.bogota_end_time;
    const startMs = new Date(buildBogotaTimestamptz(item.bogota_date, item.bogota_start_time)).getTime();
    const endMs = new Date(buildBogotaTimestamptz(item.bogota_date, item.bogota_end_time)).getTime();
    if (!Number.isNaN(startMs) && (Number.isNaN(endMs) || endMs <= startMs)) {
        const fallbackEndIso = addMinutesToBogotaIso(item.bogota_date, item.bogota_start_time, 60);
        const extracted = extractBogotaDateAndTime(fallbackEndIso);
        endDate = extracted.date;
        endTime = extracted.time;
    }
    const endCompact = toCompactStampBogota(endDate, endTime);
    if (!startCompact.startsWith('20')) {
        startCompact = toCompactStampBogota(getBogotaIsoDate(), '09:00');
    }

    const details = [
        'Cita confirmada en Atelier By Katherine Carroll',
        `Motivo: ${typeLabel}`,
        ...(item.creation_name ? [`Pieza / Encargo: ${item.creation_name}`] : []),
        `Horario: ${item.bogota_start_time} – ${endTime} (hora Colombia UTC-5)`,
    ].join('\n');

    const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: title,
        dates: `${startCompact}/${endCompact}`,
        ctz: 'America/Bogota',
        location: locationDisplay,
        details,
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function mapFittingRoundToAppointmentType(roundType: FittingSession['round_type']): AppointmentType {
    switch (roundType) {
        case 'toile_first':
            return 'toile_fitting';
        case 'final_fitting':
            return 'final_fitting';
        case 'alteration_check':
            return 'alteration_review';
        case 'second_fitting':
        case 'extra_fitting':
        default:
            return 'garment_fitting';
    }
}

/**
 * Adapta una sesión de Pruebas & Calce (M06) a un UnifiedAgendaItem seguro
 * para reutilizar el modal de recordatorio de citas por Correo / WhatsApp.
 */
export function mapFittingSessionToAgendaItem(
    session: FittingSession,
    creation: Creation
): UnifiedAgendaItem {
    const startIso = session.scheduled_at || buildBogotaTimestamptz(getBogotaIsoDate(), '10:00');
    const startParts = extractBogotaDateAndTime(startIso);
    const endIso = addMinutesToBogotaIso(startParts.date, startParts.time, 60);
    const endParts = extractBogotaDateAndTime(endIso);

    return {
        agenda_item_id: `m06_${session.id}`,
        source_kind: 'm06_fitting_session',
        source_id: session.id,
        appointment_id: null,
        row_version: 1,
        is_editable: false,
        title: session.title || `Prueba #${session.session_number} · ${creation.name}`,
        appointment_type: mapFittingRoundToAppointmentType(session.round_type),
        status: session.status === 'cancelled' ? 'cancelled' : 'scheduled',
        starts_at: startIso,
        ends_at: endIso,
        bogota_date: startParts.date,
        bogota_start_time: startParts.time,
        bogota_end_time: endParts.time,
        location_space: 'probador_principal',
        location_label_override: session.location_note || null,
        client_id: creation.client_id || null,
        client_name: creation.client?.full_name || null,
        client_phone: creation.client?.phone || null,
        person_id: creation.person_id || null,
        person_name: null,
        creation_id: creation.id,
        creation_name: creation.name,
        fitting_session_id: session.id,
        campaign_id: null,
        supplier_id: null,
        supplier_name: null,
        assigned_staff: 'Katherine Carroll',
        preparation_notes: null,
        outcome_notes: null,
        cancellation_reason: null,
        client_visibility: 'internal_only',
        completed_at: session.conducted_at || null,
        cancelled_at: session.cancelled_at || null,
        created_at: session.created_at,
    };
}
