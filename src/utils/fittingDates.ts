// ==============================================================================
// ATELIER DIGITAL — UTILIDADES DE FECHAS PARA FITTINGS (America/Bogota, UTC-5)
// Archivo: src/utils/fittingDates.ts
// ==============================================================================
// Centraliza la lectura, validación, serialización y formateo de fechas del
// Módulo 06 (Pruebas y Ajustes) en la zona horaria oficial de Colombia
// (America/Bogota, UTC-5 sin horario de verano), evitando desplazamientos de
// día alrededor de medianoche al convertir entre UTC y hora local.
// Preserva íntegramente fechas históricas almacenadas en UTC (p. ej. T10:00:00Z
// o T12:00:00Z) y fechas calendario puras (YYYY-MM-DD).
// ==============================================================================

export const FITTING_TIMEZONE = 'America/Bogota';
export const FITTING_UTC_OFFSET = '-05:00';
const BOGOTA_OFFSET_MS = -5 * 60 * 60 * 1000;

const ISO_CALENDAR_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const SPANISH_SHORT_MONTHS = [
    'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
    'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
] as const;

/**
 * Valida que una cadena tenga formato YYYY-MM-DD y corresponda a una fecha
 * real del calendario gregoriano (rechaza p. ej. 2026-02-30 o 2026-13-01).
 */
export function isValidIsoCalendarDate(value?: string | null): boolean {
    if (!value) return false;
    const trimmed = value.trim();
    const match = ISO_CALENDAR_DATE_REGEX.exec(trimmed);
    if (!match) return false;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (month < 1 || month > 12 || day < 1 || day > 31) return false;

    const probe = new Date(Date.UTC(year, month - 1, day));
    return (
        probe.getUTCFullYear() === year &&
        probe.getUTCMonth() === month - 1 &&
        probe.getUTCDate() === day
    );
}

/**
 * Convierte un instante Date a fecha calendario YYYY-MM-DD en America/Bogota
 * (UTC-5), independientemente de la zona horaria del dispositivo o servidor.
 */
export function getBogotaIsoDate(date: Date = new Date()): string {
    if (Number.isNaN(date.getTime())) {
        return getBogotaIsoDate(new Date());
    }

    try {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: FITTING_TIMEZONE,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).formatToParts(date);

        const year = parts.find((p) => p.type === 'year')?.value;
        const month = parts.find((p) => p.type === 'month')?.value;
        const day = parts.find((p) => p.type === 'day')?.value;

        if (year && month && day) {
            return `${year}-${month}-${day}`;
        }
    } catch {
        // Fallback determinista UTC-5 (Colombia no aplica horario de verano)
    }

    const shifted = new Date(date.getTime() + BOGOTA_OFFSET_MS);
    const year = shifted.getUTCFullYear();
    const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const day = String(shifted.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Extrae la fecha calendario YYYY-MM-DD en America/Bogota a partir de:
 * - Una fecha calendario pura ('2026-12-04') -> la preserva intacta sin desfase UTC.
 * - Un timestamp ISO completo ('2026-12-05T01:30:00Z' o '2026-12-04T20:30:00-05:00')
 *   -> la convierte al día calendario oficial en America/Bogota ('2026-12-04').
 * - Timestamps históricos guardados como T10:00:00Z / T12:00:00Z -> corresponden a
 *   05:00 / 07:00 en Bogotá y conservan exactamente el mismo día calendario.
 */
export function extractBogotaIsoDate(isoString?: string | null): string {
    if (!isoString) return '';
    const trimmed = isoString.trim();
    if (!trimmed) return '';

    if (isValidIsoCalendarDate(trimmed)) {
        return trimmed;
    }

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
        return getBogotaIsoDate(parsed);
    }

    const prefix = trimmed.split('T')[0];
    return isValidIsoCalendarDate(prefix) ? prefix : '';
}

/**
 * Construye un timestamp ISO con desplazamiento explícito de Colombia (-05:00)
 * a partir de una fecha calendario YYYY-MM-DD y una hora del día HH:MM:SS.
 * Devuelve null si la fecha está vacía y lanza o retorna null si no es válida.
 */
export function buildBogotaFittingTimestamp(
    calendarDate?: string | null,
    timeOfDay: string = '10:00:00',
): string | null {
    if (!calendarDate) return null;
    const trimmed = calendarDate.trim();
    if (!trimmed) return null;
    if (!isValidIsoCalendarDate(trimmed)) return null;
    return `${trimmed}T${timeOfDay}${FITTING_UTC_OFFSET}`;
}

/**
 * Formatea una fecha o timestamp ISO de pruebas/ajustes para visualización
 * editorial en español usando el día calendario oficial de America/Bogota.
 */
export function formatBogotaFittingDate(isoString?: string | null): string {
    if (!isoString) return 'Sin fecha programada';
    try {
        const bogotaIso = extractBogotaIsoDate(isoString);
        if (bogotaIso && isValidIsoCalendarDate(bogotaIso)) {
            const [year, monthStr, dayStr] = bogotaIso.split('-');
            const month = parseInt(monthStr, 10);
            const day = parseInt(dayStr, 10);
            const monthLabel = SPANISH_SHORT_MONTHS[month - 1];
            if (monthLabel) {
                return `${day} ${monthLabel} ${year}`;
            }
        }
        return isoString.slice(0, 10);
    } catch {
        return isoString || 'Fecha no disponible';
    }
}
