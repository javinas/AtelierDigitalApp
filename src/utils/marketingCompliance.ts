// ==============================================================================
// ATELIER DIGITAL — MOTOR DE CUMPLIMIENTO LEGAL (LEY 1581/2012 · LEY 2300/2023)
//                   Y UTILIDADES ANTI-SPAM PARA CAMPAÑAS M15
// Archivo: src/utils/marketingCompliance.ts
// ==============================================================================

import {
    MarketingAudienceType,
    MarketingCampaign,
    UnifiedAudienceContact,
} from '../types/marketingCampaigns';

/**
 * Festivos oficiales en Colombia (2026 y 2027) en formato YYYY-MM-DD (America/Bogota).
 * Usados para cumplir estrictamente la Ley 2300 de 2023 ("Dejen de Fregar":
 * prohibido enviar publicidad comercial en domingos y días festivos).
 */
export const COLOMBIA_HOLIDAYS_SET = new Set<string>([
    // 2026
    '2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03',
    '2026-05-01', '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29',
    '2026-07-20', '2026-08-07', '2026-08-17', '2026-10-12', '2026-11-02',
    '2026-11-16', '2026-12-08', '2026-12-25',
    // 2027
    '2027-01-01', '2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26',
    '2027-05-01', '2027-05-10', '2027-05-31', '2027-06-07', '2027-07-05',
    '2027-07-20', '2027-08-07', '2027-08-16', '2027-10-18', '2027-11-01',
    '2027-11-15', '2027-12-08', '2027-12-25',
]);

export interface Ley2300WindowCheck {
    allowed: boolean;
    bogotaDateIso: string;
    bogotaTimeLabel: string;
    dayOfWeek: number; // 0 = Domingo ... 6 = Sábado
    reason: string | null;
    nextAllowedIso: string;
}

/**
 * Convierte un Date UTC a sus componentes de calendario en America/Bogota (UTC-5 fijo).
 */
export function getBogotaParts(date: Date): {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    dayOfWeek: number;
    dateIso: string;
} {
    const bogotaMs = date.getTime() - 5 * 60 * 60 * 1000;
    const d = new Date(bogotaMs);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    const hour = d.getUTCHours();
    const minute = d.getUTCMinutes();
    const dayOfWeek = d.getUTCDay();
    const dateIso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { year, month, day, hour, minute, dayOfWeek, dateIso };
}

function bogotaLocalToUtcIso(year: number, month: number, day: number, hour: number, minute = 0): string {
    // UTC = Bogota + 5 horas
    const utcMs = Date.UTC(year, month - 1, day, hour + 5, minute, 0, 0);
    return new Date(utcMs).toISOString();
}

/**
 * Evalúa si una fecha/hora dada cumple la ventana comercial de la Ley 2300 de 2023:
 *  - Lunes a Viernes: 07:00 a 19:00 (hora Colombia)
 *  - Sábados: 08:00 a 15:00 (hora Colombia)
 *  - Domingos y Festivos nacionales: Prohibido
 */
export function evaluateLey2300Window(targetDate: Date = new Date()): Ley2300WindowCheck {
    const p = getBogotaParts(targetDate);
    const timeLabel = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')} (hora Colombia)`;
    const minutesOfDay = p.hour * 60 + p.minute;

    const isSunday = p.dayOfWeek === 0;
    const isSaturday = p.dayOfWeek === 6;
    const isHoliday = COLOMBIA_HOLIDAYS_SET.has(p.dateIso);

    let allowed = false;
    let reason: string | null = null;

    if (isHoliday) {
        reason = `El ${p.dateIso} es festivo nacional en Colombia. La Ley 2300 de 2023 prohíbe envíos publicitarios en festivos.`;
    } else if (isSunday) {
        reason = 'Los domingos están restringidos por la Ley 2300 de 2023 para mensajes comerciales.';
    } else if (isSaturday) {
        if (minutesOfDay >= 8 * 60 && minutesOfDay < 15 * 60) {
            allowed = true;
        } else {
            reason = 'Los sábados solo se permite envío comercial entre 8:00 a.m. y 3:00 p.m. (hora Colombia, Ley 2300/2023).';
        }
    } else {
        if (minutesOfDay >= 7 * 60 && minutesOfDay < 19 * 60) {
            allowed = true;
        } else {
            reason = 'De lunes a viernes solo se permite envío comercial entre 7:00 a.m. y 7:00 p.m. (hora Colombia, Ley 2300/2023).';
        }
    }

    if (allowed) {
        return {
            allowed: true,
            bogotaDateIso: p.dateIso,
            bogotaTimeLabel: timeLabel,
            dayOfWeek: p.dayOfWeek,
            reason: null,
            nextAllowedIso: targetDate.toISOString(),
        };
    }

    // Buscar el siguiente horario hábil legal (L-V 09:00 o Sáb 09:00 hora Colombia)
    let cursorMs = targetDate.getTime();
    for (let step = 0; step < 10; step += 1) {
        const cp = getBogotaParts(new Date(cursorMs));
        const cIsHoliday = COLOMBIA_HOLIDAYS_SET.has(cp.dateIso);
        if (!cIsHoliday && cp.dayOfWeek !== 0) {
            const startHour = cp.dayOfWeek === 6 ? 9 : 9;
            const endHour = cp.dayOfWeek === 6 ? 15 : 19;
            if (step === 0 && cp.hour < startHour) {
                return {
                    allowed: false,
                    bogotaDateIso: p.dateIso,
                    bogotaTimeLabel: timeLabel,
                    dayOfWeek: p.dayOfWeek,
                    reason,
                    nextAllowedIso: bogotaLocalToUtcIso(cp.year, cp.month, cp.day, startHour, 0),
                };
            }
            if (step > 0 && startHour < endHour) {
                return {
                    allowed: false,
                    bogotaDateIso: p.dateIso,
                    bogotaTimeLabel: timeLabel,
                    dayOfWeek: p.dayOfWeek,
                    reason,
                    nextAllowedIso: bogotaLocalToUtcIso(cp.year, cp.month, cp.day, startHour, 0),
                };
            }
        }
        cursorMs += 24 * 60 * 60 * 1000;
    }

    return {
        allowed: false,
        bogotaDateIso: p.dateIso,
        bogotaTimeLabel: timeLabel,
        dayOfWeek: p.dayOfWeek,
        reason,
        nextAllowedIso: new Date(targetDate.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    };
}

/**
 * Regla estricta Ley 1581/2012 + Anti-Spam: determina si un contacto puede recibir
 * una campaña comercial/editorial.
 */
export function isContactEligibleForCampaign(
    contact: Pick<
        UnifiedAudienceContact,
        'emailNormalized' | 'audienceType' | 'status' | 'allowEventsNews' | 'allowPromotions'
    >,
    segments: MarketingAudienceType[],
    requirePromotionsOptIn: boolean,
    manualRecipientEmails?: string[] | null,
): boolean {
    if (!contact.emailNormalized || !contact.emailNormalized.includes('@')) return false;
    if (contact.status !== 'subscribed') return false;
    if (requirePromotionsOptIn) {
        if (!contact.allowPromotions) return false;
    } else if (!contact.allowEventsNews && !contact.allowPromotions) {
        return false;
    }
    if (Array.isArray(manualRecipientEmails)) {
        const set = new Set(manualRecipientEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));
        return set.has(contact.emailNormalized.trim().toLowerCase());
    }
    return segments.includes(contact.audienceType);
}

/**
 * Valida URLs de destino de CTA/clics contra ataques Open Redirect o esquemas peligrosos.
 */
export function isSafeCampaignClickUrl(rawUrl?: string | null): boolean {
    const clean = (rawUrl || '').trim();
    if (!clean) return false;
    try {
        const parsed = new URL(clean);
        if (parsed.protocol !== 'https:') return false;
        const host = parsed.hostname.toLowerCase();
        if (
            host === 'localhost' ||
            host.endsWith('.localhost') ||
            host.endsWith('.local') ||
            host.startsWith('127.') ||
            host.startsWith('10.') ||
            host.startsWith('192.168.') ||
            host.startsWith('169.254.')
        ) {
            return false;
        }
        return true;
    } catch {
        return false;
    }
}

/**
 * Anexa parámetros UTM estándar para que cada clic alimente automáticamente M13 (GA4).
 */
export function appendCampaignUtm(rawUrl: string, campaignSlugOrId: string, campaignType: string): string {
    if (!isSafeCampaignClickUrl(rawUrl)) return rawUrl;
    try {
        const u = new URL(rawUrl);
        if (!u.searchParams.has('utm_source')) u.searchParams.set('utm_source', 'email_atelier');
        if (!u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', 'campaign');
        if (!u.searchParams.has('utm_campaign')) {
            u.searchParams.set('utm_campaign', `${campaignType}_${campaignSlugOrId.slice(0, 12)}`);
        }
        return u.toString();
    } catch {
        return rawUrl;
    }
}

export function computeCampaignRates(c: Pick<
    MarketingCampaign,
    'sent_count' | 'delivered_count' | 'opened_count' | 'clicked_count' | 'bounced_count' | 'unsubscribed_count'
>) {
    const baseSent = Math.max(c.sent_count, 0);
    const baseDelivered = c.delivered_count > 0 ? c.delivered_count : baseSent;
    const deliveryRate = baseSent > 0 ? Math.round((baseDelivered / baseSent) * 1000) / 10 : 0;
    const openRate = baseDelivered > 0 ? Math.round((c.opened_count / baseDelivered) * 1000) / 10 : 0;
    const clickRate = baseDelivered > 0 ? Math.round((c.clicked_count / baseDelivered) * 1000) / 10 : 0;
    const bounceRate = baseSent > 0 ? Math.round((c.bounced_count / baseSent) * 1000) / 10 : 0;
    return { deliveryRate, openRate, clickRate, bounceRate };
}
