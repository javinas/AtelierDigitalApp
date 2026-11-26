// ==============================================================================
// ATELIER DIGITAL — EXPORTACIÓN AISLADA DE CALENDARIO PORTAL CLIENTA (M09 P3)
// Archivo: src/utils/portalCalendarExport.ts
// ==============================================================================
// Reutiliza la convención RFC 5545 (America/Bogota UTC-5) del Módulo 08 sin
// importar `xlsx` ni servicios pesados en el bundle de `app/(client)`.
// - 100 % READ-ONLY: descarga local `.ics` o apertura voluntaria de plantilla
//   en Google Calendar / Outlook por parte de la clienta.
// - Cero envío automático de datos a terceros y cero PII sensible en el archivo.
// ==============================================================================

import { Linking, Platform, Share } from 'react-native';
import { PortalAppointmentView } from '../types/portal';
import { formatAppointmentTypeLabel } from './portalFormatters';
import {
    canExportPortalAppointmentToCalendar,
    formatPortalLocationSpaceLabel,
} from './portalFittingsAndAgenda';

const BOGOTA_OFFSET_MS = -5 * 60 * 60 * 1000;
const DEFAULT_APPOINTMENT_DURATION_MINUTES = 60;

export interface PortalBogotaTimestampParts {
    date: string;      // YYYY-MM-DD en America/Bogota
    time: string;      // HH:mm en America/Bogota
    compact: string;   // YYYYMMDDTHHmmss local America/Bogota para DTSTART;TZID=America/Bogota
    isoOffset: string; // YYYY-MM-DDTHH:mm:ss-05:00 para enlaces profundos Outlook
}

export interface PortalCalendarEventPayload {
    uid: string;
    summary: string;
    location: string;
    description: string;
    start: PortalBogotaTimestampParts;
    end: PortalBogotaTimestampParts;
    durationMinutes: number;
}

export interface PortalCalendarOptions {
    creationName?: string | null;
    referenceNowMs?: number;
    dtstampDate?: Date;
}

/**
 * Escapa texto según RFC 5545 Sección 3.3.11 (\, ;, , y saltos de línea).
 */
export function escapePortalIcsText(raw?: string | null): string {
    if (!raw) return '';
    return String(raw)
        .replace(/\\/g, '\\\\')
        .replace(/\r\n|\r|\n/g, '\\n')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,');
}

/**
 * Extrae componentes deterministas en zona horaria America/Bogota (UTC-5 fijo, sin DST)
 * independientemente de la zona horaria configurada en el navegador o teléfono.
 */
export function extractPortalBogotaParts(isoTimestamp?: string | null): PortalBogotaTimestampParts | null {
    if (!isoTimestamp) return null;
    const utcMs = new Date(isoTimestamp).getTime();
    if (Number.isNaN(utcMs)) return null;

    const bogotaDateObj = new Date(utcMs + BOGOTA_OFFSET_MS);
    const yyyy = String(bogotaDateObj.getUTCFullYear()).padStart(4, '0');
    const mm = String(bogotaDateObj.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(bogotaDateObj.getUTCDate()).padStart(2, '0');
    const hh = String(bogotaDateObj.getUTCHours()).padStart(2, '0');
    const min = String(bogotaDateObj.getUTCMinutes()).padStart(2, '0');
    const ss = String(bogotaDateObj.getUTCSeconds()).padStart(2, '0');

    const date = `${yyyy}-${mm}-${dd}`;
    const time = `${hh}:${min}`;
    return {
        date,
        time,
        compact: `${yyyy}${mm}${dd}T${hh}${min}${ss}`,
        isoOffset: `${date}T${hh}:${min}:${ss}-05:00`,
    };
}

function toUtcDtstamp(dateObj: Date = new Date()): string {
    const valid = Number.isNaN(dateObj.getTime()) ? new Date(0) : dateObj;
    const y = String(valid.getUTCFullYear()).padStart(4, '0');
    const m = String(valid.getUTCMonth() + 1).padStart(2, '0');
    const d = String(valid.getUTCDate()).padStart(2, '0');
    const hh = String(valid.getUTCHours()).padStart(2, '0');
    const mm = String(valid.getUTCMinutes()).padStart(2, '0');
    const ss = String(valid.getUTCSeconds()).padStart(2, '0');
    return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

/**
 * Calcula el timestamp de cierre efectivo (usa ends_at si es posterior a starts_at;
 * de lo contrario aplica duración editorial estándar de 60 minutos).
 */
export function resolvePortalAppointmentEndRange(
    startsAt: string,
    endsAt?: string | null,
    defaultDurationMinutes: number = DEFAULT_APPOINTMENT_DURATION_MINUTES
): { endIso: string; durationMinutes: number } | null {
    const startMs = new Date(startsAt).getTime();
    if (Number.isNaN(startMs)) return null;

    const safeDefaultMin =
        Number.isFinite(defaultDurationMinutes) && defaultDurationMinutes > 0
            ? Math.round(defaultDurationMinutes)
            : DEFAULT_APPOINTMENT_DURATION_MINUTES;

    if (endsAt) {
        const endMs = new Date(endsAt).getTime();
        if (!Number.isNaN(endMs) && endMs > startMs) {
            return {
                endIso: new Date(endMs).toISOString(),
                durationMinutes: Math.max(1, Math.round((endMs - startMs) / 60_000)),
            };
        }
    }

    const fallbackEndMs = startMs + safeDefaultMin * 60_000;
    return {
        endIso: new Date(fallbackEndMs).toISOString(),
        durationMinutes: safeDefaultMin,
    };
}

/**
 * Construye el payload curado del evento de calendario (cero notas internas, cero PII sensible).
 */
export function buildPortalCalendarEventPayload(
    appointment: PortalAppointmentView,
    options?: PortalCalendarOptions
): PortalCalendarEventPayload | null {
    if (!canExportPortalAppointmentToCalendar(appointment, options?.referenceNowMs)) {
        return null;
    }

    const startParts = extractPortalBogotaParts(appointment.starts_at);
    const resolvedEnd = resolvePortalAppointmentEndRange(appointment.starts_at, appointment.ends_at);
    if (!startParts || !resolvedEnd) return null;

    const endParts = extractPortalBogotaParts(resolvedEnd.endIso);
    if (!endParts) return null;

    const typeTitle = formatAppointmentTypeLabel(appointment.appointment_type);
    const cleanCreationName = options?.creationName ? String(options.creationName).trim() : '';

    const summary = cleanCreationName
        ? `By Katherine Carroll · ${typeTitle} (${cleanCreationName})`
        : `By Katherine Carroll · ${typeTitle}`;

    const location = formatPortalLocationSpaceLabel(appointment.location_space);

    const descriptionLines: string[] = [
        'Cita privada en Atelier By Katherine Carroll.',
        `Tipo de sesión: ${typeTitle}.`,
    ];
    if (cleanCreationName) {
        descriptionLines.push(`Creación asociada: ${cleanCreationName}.`);
    }
    if (appointment.preparation_notes && appointment.preparation_notes.trim()) {
        descriptionLines.push(`Recomendación de preparación: ${appointment.preparation_notes.trim()}`);
    }
    descriptionLines.push('Horario oficial expresado en zona horaria Colombia (America/Bogota, UTC-5).');

    return {
        uid: `m09-appt-${String(appointment.id).trim()}@bykatherinecarroll.com`,
        summary,
        location,
        description: descriptionLines.join('\n'),
        start: startParts,
        end: endParts,
        durationMinutes: resolvedEnd.durationMinutes,
    };
}

/**
 * Genera contenido RFC 5545 (.ics) con saltos CRLF (\r\n) y bloque VTIMEZONE America/Bogota.
 */
export function generatePortalAppointmentIcs(
    appointment: PortalAppointmentView,
    options?: PortalCalendarOptions
): string | null {
    const payload = buildPortalCalendarEventPayload(appointment, options);
    if (!payload) return null;

    const dtstamp = toUtcDtstamp(options?.dtstampDate ?? new Date());

    const lines: string[] = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//By Katherine Carroll//Atelier Digital M09//ES',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:Citas Atelier By Katherine Carroll',
        'X-WR-TIMEZONE:America/Bogota',
        'BEGIN:VTIMEZONE',
        'TZID:America/Bogota',
        'X-LIC-LOCATION:America/Bogota',
        'BEGIN:STANDARD',
        'TZOFFSETFROM:-0500',
        'TZOFFSETTO:-0500',
        'TZNAME:-05',
        'DTSTART:19700101T000000',
        'END:STANDARD',
        'END:VTIMEZONE',
        'BEGIN:VEVENT',
        `UID:${payload.uid}`,
        `DTSTAMP:${dtstamp}`,
        'SEQUENCE:1',
        `DTSTART;TZID=America/Bogota:${payload.start.compact}`,
        `DTEND;TZID=America/Bogota:${payload.end.compact}`,
        `SUMMARY:${escapePortalIcsText(payload.summary)}`,
        `LOCATION:${escapePortalIcsText(payload.location)}`,
        `DESCRIPTION:${escapePortalIcsText(payload.description)}`,
        'STATUS:CONFIRMED',
        'END:VEVENT',
        'END:VCALENDAR',
    ];

    return `${lines.join('\r\n')}\r\n`;
}

/**
 * Construye enlace de plantilla de Google Calendar (solo se abre por acción directa de la clienta).
 */
export function buildPortalGoogleCalendarUrl(
    appointment: PortalAppointmentView,
    options?: PortalCalendarOptions
): string | null {
    const payload = buildPortalCalendarEventPayload(appointment, options);
    if (!payload) return null;

    const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: payload.summary,
        dates: `${payload.start.compact}/${payload.end.compact}`,
        ctz: 'America/Bogota',
        location: payload.location,
        details: payload.description,
    });

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Construye enlace de plantilla de Outlook Calendar (Personal u Office 365).
 */
export function buildPortalOutlookCalendarUrl(
    appointment: PortalAppointmentView,
    options?: PortalCalendarOptions & { variant?: 'personal' | 'office365' }
): string | null {
    const payload = buildPortalCalendarEventPayload(appointment, options);
    if (!payload) return null;

    const base =
        options?.variant === 'office365'
            ? 'https://outlook.office.com/calendar/0/deeplink/compose'
            : 'https://outlook.live.com/calendar/0/deeplink/compose';

    const params = new URLSearchParams({
        path: '/calendar/action/compose',
        rru: 'addevent',
        subject: payload.summary,
        startdt: payload.start.isoOffset,
        enddt: payload.end.isoOffset,
        location: payload.location,
        body: payload.description,
    });

    return `${base}?${params.toString()}`;
}

/**
 * Descarga localmente el archivo `.ics` en Web o abre el menú nativo de compartición en iOS/Android.
 */
export async function downloadPortalAppointmentIcs(
    appointment: PortalAppointmentView,
    options?: PortalCalendarOptions
): Promise<{ ok: boolean; filename: string; reason?: string }> {
    const content = generatePortalAppointmentIcs(appointment, options);
    if (!content) {
        return {
            ok: false,
            filename: '',
            reason: 'Esta cita no está habilitada para exportación a calendario.',
        };
    }

    const startParts = extractPortalBogotaParts(appointment.starts_at);
    const dateSlug = startParts ? startParts.date : 'cita';
    const filename = `cita_atelier_katherine_carroll_${dateSlug}.ics`;

    if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof Blob !== 'undefined') {
        try {
            const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            return { ok: true, filename };
        } catch {
            return {
                ok: false,
                filename,
                reason: 'No fue posible descargar el archivo .ics en este navegador.',
            };
        }
    }

    try {
        await Share.share({
            title: filename,
            message: content,
        });
        return { ok: true, filename };
    } catch {
        return {
            ok: false,
            filename,
            reason: 'No fue posible abrir el selector del dispositivo para guardar el calendario.',
        };
    }
}

/**
 * Abre de forma segura un enlace de calendario externo (solo dominios HTTPS permitidos).
 */
export async function openPortalExternalCalendarUrl(
    url: string | null
): Promise<{ ok: boolean; reason?: string }> {
    if (!url) {
        return { ok: false, reason: 'Enlace de calendario no disponible para esta cita.' };
    }

    const isAllowedOrigin =
        url.startsWith('https://calendar.google.com/') ||
        url.startsWith('https://outlook.live.com/') ||
        url.startsWith('https://outlook.office.com/');

    if (!isAllowedOrigin) {
        return { ok: false, reason: 'Destino de calendario bloqueado por política de seguridad.' };
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.open === 'function') {
        window.open(url, '_blank', 'noopener,noreferrer');
        return { ok: true };
    }

    try {
        await Linking.openURL(url);
        return { ok: true };
    } catch {
        return { ok: false, reason: 'No fue posible abrir la aplicación de calendario.' };
    }
}
