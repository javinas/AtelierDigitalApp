// ==============================================================================
// ATELIER DIGITAL — UTILIDADES PURAS: M13 ANALÍTICA WEB Y MARKETING
// Archivo: src/utils/webAnalyticsHelpers.ts
// ==============================================================================
// Funciones puras y deterministas (sin dependencias de React/DOM/Supabase) para:
//   - Whitelist de rutas públicas reales vs exclusión estricta de rutas privadas
//   - Exclusión de tráfico interno confirmada por rol ('admin' | 'designer')
//   - Sanitización anti-PII de parámetros de eventos GA4
//   - Cálculo de rangos de fechas y variaciones porcentuales
//   - Normalización de canales de tráfico y exportación CSV
// ==============================================================================

import type {
    AnalyticsDateRange,
    AnalyticsPeriodPreset,
    TrafficSourceBucketName,
    WebAnalyticsReportResponse,
} from '../types/webAnalytics';

export const PUBLIC_ROUTE_LABELS: Record<string, string> = {
    '/': 'Inicio · Atelier By Katherine Carroll',
    '/inicio': 'Inicio · Atelier By Katherine Carroll',
    '/servicios': 'Servicios y Colecciones',
    '/diseno': 'Proceso de Diseño',
    '/creacion': 'Proceso de Creación',
    '/exclusividad': 'Exclusividad e Historia',
    '/legado': 'Legado · Archivo Histórico',
    '/journal': 'The Journal · Eventos, Noticias y Prensa',
    '/contacto': 'Contacto y Citas',
    '/politica-privacidad': 'Política de Privacidad',
    '/aviso-privacidad': 'Aviso de Privacidad',
    '/politica-cookies': 'Política de Cookies',
    '/terminos-condiciones': 'Términos y Condiciones',
    '/ia-transparencia': 'Transparencia de IA',
};

export const LEGAL_PUBLIC_ROUTES = new Set<string>([
    '/politica-privacidad',
    '/aviso-privacidad',
    '/politica-cookies',
    '/terminos-condiciones',
    '/ia-transparencia',
]);

export function isLegalPublicRoute(rawPath?: string | null): boolean {
    return LEGAL_PUBLIC_ROUTES.has(normalizeRoutePath(rawPath));
}

const EXACT_PUBLIC_ROUTES = new Set<string>(Object.keys(PUBLIC_ROUTE_LABELS));

const PRIVATE_OR_TECHNICAL_PREFIXES = [
    '/(admin)',
    '/(designer)',
    '/(client)',
    '/(auth)',
    '/portal',
    '/mi-portal',
    '/portal-invitation',
    '/creation',
    '/clients',
    '/creations',
    '/patterns',
    '/pattern-bank',
    '/library',
    '/materials',
    '/fittings',
    '/finances',
    '/finances-admin',
    '/agenda',
    '/journal-studio',
    '/journal-admin',
    '/client-portal',
    '/client-portal-invitations',
    '/settings',
    '/analytics',
    '/analytics-admin',
    '/executive-dashboard',
    '/executive-dashboard-admin',
    '/personal-finance',
    '/communications',
    '/mannequin-preview',
    '/preview-modulo3',
    '/preview-modulo4',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
];

const FORBIDDEN_PII_KEYS = new Set<string>([
    'email',
    'e_mail',
    'correo',
    'phone',
    'telefono',
    'tel',
    'celular',
    'whatsapp_number',
    'name',
    'nombre',
    'full_name',
    'message',
    'mensaje',
    'descripcion',
    'address',
    'direccion',
    'token',
    'password',
    'client_id',
    'user_id',
    'ip',
    'ip_address',
]);

export function normalizeRoutePath(rawPath?: string | null): string {
    if (!rawPath || typeof rawPath !== 'string') return '/';
    const withoutQuery = rawPath.split('?')[0].split('#')[0].trim();
    if (!withoutQuery || withoutQuery === '/') return '/';
    const normalized = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
    return normalized.length > 1 ? normalized.replace(/\/+$/, '') : '/';
}

/**
 * Determina si una ruta corresponde exclusivamente a la landing pública comercial
 * de bykatherinecarroll.com. Excluye portales privados, CRM, auth, admin y previews.
 */
export function isTrackablePublicRoute(rawPath?: string | null): boolean {
    const path = normalizeRoutePath(rawPath);

    for (const prefix of PRIVATE_OR_TECHNICAL_PREFIXES) {
        if (path === prefix || path.startsWith(`${prefix}/`)) {
            return false;
        }
    }

    if (EXACT_PUBLIC_ROUTES.has(path)) {
        return true;
    }

    // Rutas dinámicas editoriales reales de The Journal y Legado
    if (/^\/journal\/[^/]+$/.test(path)) {
        return true;
    }
    if (/^\/journal\/evento\/[^/]+$/.test(path)) {
        return true;
    }
    if (/^\/legado\/[^/]+$/.test(path)) {
        return true;
    }

    return false;
}

export function resolvePublicPageTitle(rawPath?: string | null): string {
    const path = normalizeRoutePath(rawPath);
    if (PUBLIC_ROUTE_LABELS[path]) {
        return PUBLIC_ROUTE_LABELS[path];
    }
    if (path.startsWith('/journal/evento/')) {
        const slug = decodeURIComponent(path.replace('/journal/evento/', ''));
        return `Evento Journal · ${slug.replace(/-/g, ' ')}`;
    }
    if (path.startsWith('/journal/')) {
        const slug = decodeURIComponent(path.replace('/journal/', ''));
        return `Artículo Journal · ${slug.replace(/-/g, ' ')}`;
    }
    return path;
}

/**
 * Excluye tráfico interno únicamente cuando el usuario tiene rol confirmado de taller
 * ('admin' o 'designer'). Nunca asume que 'client' o visitantes anónimos son internos.
 */
export function isInternalStaffRole(role?: string | null): boolean {
    return role === 'admin' || role === 'designer';
}

export function isValidGa4MeasurementId(measurementId?: string | null): boolean {
    if (!measurementId || typeof measurementId !== 'string') return false;
    return /^G-[A-Z0-9]{6,15}$/i.test(measurementId.trim());
}

/**
 * Elimina cualquier clave potencialmente personal (PII) y limita valores enviados a GA4.
 */
export function sanitizeAnalyticsParams(
    raw?: Record<string, string | number | boolean | null | undefined>,
): Record<string, string | number | boolean> {
    if (!raw || typeof raw !== 'object') return {};
    const sanitized: Record<string, string | number | boolean> = {};
    for (const [rawKey, rawVal] of Object.entries(raw)) {
        if (rawVal === undefined || rawVal === null) continue;
        const key = rawKey.trim().toLowerCase().slice(0, 40);
        if (!key || FORBIDDEN_PII_KEYS.has(key)) continue;

        if (typeof rawVal === 'string') {
            const clean = rawVal.trim();
            if (!clean) continue;
            // Bloquear patrones accidentales de correo en valores de parámetros
            if (clean.includes('@')) continue;
            sanitized[key] = clean.slice(0, 100);
        } else if (typeof rawVal === 'number') {
            if (Number.isFinite(rawVal)) sanitized[key] = rawVal;
        } else if (typeof rawVal === 'boolean') {
            sanitized[key] = rawVal;
        }
    }
    return sanitized;
}

function padTwo(value: number): string {
    return value < 10 ? `0${value}` : `${value}`;
}

export function formatIsoDateUtc(date: Date): string {
    return `${date.getUTCFullYear()}-${padTwo(date.getUTCMonth() + 1)}-${padTwo(date.getUTCDate())}`;
}

function parseIsoDateUtc(isoDate: string): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
    if (!match) return null;
    const y = Number(match[1]);
    const m = Number(match[2]) - 1;
    const d = Number(match[3]);
    const dt = new Date(Date.UTC(y, m, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m || dt.getUTCDate() !== d) {
        return null;
    }
    return dt;
}

function addUtcDays(date: Date, deltaDays: number): Date {
    const copy = new Date(date.getTime());
    copy.setUTCDate(copy.getUTCDate() + deltaDays);
    return copy;
}

export function resolveAnalyticsDateRange(
    preset: AnalyticsPeriodPreset,
    customStart?: string,
    customEnd?: string,
    referenceNow: Date = new Date(),
): AnalyticsDateRange {
    const todayUtc = new Date(
        Date.UTC(referenceNow.getFullYear(), referenceNow.getMonth(), referenceNow.getDate()),
    );

    let startDate: Date;
    let endDate: Date = todayUtc;
    let label = 'Últimos 30 días';

    if (preset === '7d') {
        startDate = addUtcDays(todayUtc, -6);
        label = 'Últimos 7 días';
    } else if (preset === '30d') {
        startDate = addUtcDays(todayUtc, -29);
        label = 'Últimos 30 días';
    } else if (preset === '90d') {
        startDate = addUtcDays(todayUtc, -89);
        label = 'Últimos 90 días';
    } else if (preset === 'this_month') {
        startDate = new Date(Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), 1));
        label = 'Mes actual';
    } else if (preset === 'last_month') {
        startDate = new Date(Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth() - 1, 1));
        endDate = new Date(Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), 0));
        label = 'Mes anterior';
    } else {
        const parsedStart = customStart ? parseIsoDateUtc(customStart) : null;
        const parsedEnd = customEnd ? parseIsoDateUtc(customEnd) : null;
        if (parsedStart && parsedEnd && parsedStart.getTime() <= parsedEnd.getTime()) {
            startDate = parsedStart;
            endDate = parsedEnd;
        } else {
            startDate = addUtcDays(todayUtc, -29);
            endDate = todayUtc;
        }
        label = `Personalizado (${formatIsoDateUtc(startDate)} a ${formatIsoDateUtc(endDate)})`;
    }

    const totalDays = Math.max(
        1,
        Math.round((endDate.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000)) + 1,
    );
    const previousEndDate = addUtcDays(startDate, -1);
    const previousStartDate = addUtcDays(previousEndDate, -(totalDays - 1));

    return {
        preset,
        label,
        startDate: formatIsoDateUtc(startDate),
        endDate: formatIsoDateUtc(endDate),
        previousStartDate: formatIsoDateUtc(previousStartDate),
        previousEndDate: formatIsoDateUtc(previousEndDate),
    };
}

export function computeVariationPct(current: number, previous: number): number | null {
    if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
    if (previous <= 0) {
        return current === 0 ? 0 : null;
    }
    return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function formatEngagementDuration(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
    const rounded = Math.round(seconds);
    const mins = Math.floor(rounded / 60);
    const secs = rounded % 60;
    if (mins === 0) return `${secs}s`;
    return `${mins}m ${secs < 10 ? '0' : ''}${secs}s`;
}

export function normalizeTrafficBucket(source?: string | null, medium?: string | null): TrafficSourceBucketName {
    const s = (source || '').trim().toLowerCase();
    const m = (medium || '').trim().toLowerCase();

    if (s.includes('google') || m === 'organic' && !s) {
        return 'Google';
    }
    if (s.includes('instagram') || s === 'ig') {
        return 'Instagram';
    }
    if (s.includes('facebook') || s === 'fb') {
        return 'Facebook';
    }
    if (s.includes('whatsapp') || s === 'wa' || s.includes('wa.me')) {
        return 'WhatsApp';
    }
    if (
        s.includes('email_atelier') ||
        s === 'email' ||
        s.includes('newsletter') ||
        s.includes('resend') ||
        s.includes('brevo') ||
        m === 'email' ||
        (m === 'campaign' && s.includes('atelier'))
    ) {
        return 'Email / Campañas M15';
    }
    if (s === '(direct)' || s === 'direct' || (!s && (m === '(none)' || m === 'none' || !m))) {
        return 'Tráfico directo';
    }
    return 'Otras referencias';
}

export function buildAnalyticsExecutiveInsight(report: WebAnalyticsReportResponse): string[] {
    const bullets: string[] = [];
    const summary = report.summary;
    if (!summary || (summary.sessions === 0 && summary.pageViews === 0)) {
        return [
            'Aún no se registran visitas públicas en este período. A medida que lleguen visitas o clics desde Instagram y Campañas M15, verás aquí un resumen automático.',
        ];
    }

    const pagesPerSession =
        summary.pagesPerSession ??
        (summary.sessions > 0 ? Math.round((summary.pageViews / summary.sessions) * 10) / 10 : 0);
    bullets.push(
        `Cada visita recorre en promedio ${pagesPerSession} página(s) durante ${formatEngagementDuration(summary.avgEngagementSeconds)}${
            typeof summary.engagementRatePct === 'number'
                ? ` (tasa de interacción: ${summary.engagementRatePct}%)`
                : ''
        }.`,
    );

    const topSource = [...(report.trafficSources || [])]
        .filter((s) => s.sessions > 0)
        .sort((a, b) => b.sessions - a.sessions)[0];
    if (topSource) {
        bullets.push(
            `Tu principal origen de visitas es ${topSource.sourceBucket} (${topSource.sharePct}% · ${topSource.sessions} sesión(es)).`,
        );
    }

    const topCommercialPage = (report.topPages || []).find(
        (p) => p.path !== '/' && p.path !== '/inicio' && !isLegalPublicRoute(p.path),
    );
    if (topCommercialPage) {
        bullets.push(
            `Después del Inicio, la sección más consultada es "${resolvePublicPageTitle(topCommercialPage.path)}" (${topCommercialPage.pageViews} vistas).`,
        );
    }

    const topGeo = (report.geoLocations || []).find((g) => g.sessions > 0);
    if (topGeo) {
        const place = topGeo.city && topGeo.city !== '(not set)' ? `${topGeo.city}, ${topGeo.country}` : topGeo.country;
        bullets.push(`Principal ubicación de audiencia: ${place} (${topGeo.sharePct}% de sesiones).`);
    }

    const topDevice = [...(report.devices || [])]
        .filter((d) => d.sessions > 0)
        .sort((a, b) => b.sessions - a.sessions)[0];
    if (topDevice) {
        bullets.push(`El ${topDevice.sharePct}% de las sesiones ocurren desde ${topDevice.label.toLowerCase()}.`);
    }

    return bullets;
}

function escapeCsvCell(value: string | number): string {
    const text = String(value ?? '');
    if (/[",\n\r]/.test(text)) {
        return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
}

export function buildWebAnalyticsCsv(report: WebAnalyticsReportResponse): string {
    const lines: string[] = [];
    lines.push('ATELIER DIGITAL - M13 ANALÍTICA WEB Y MARKETING');
    lines.push(`Sitio,https://www.bykatherinecarroll.com`);
    lines.push(`Fuente,${escapeCsvCell(report.dataSource)}`);
    lines.push(`Período,${escapeCsvCell(report.range.label)} (${report.range.startDate} a ${report.range.endDate})`);
    lines.push(`Comparación,${report.range.previousStartDate} a ${report.range.previousEndDate}`);
    lines.push(`Última actualización,${escapeCsvCell(report.updatedAt)}`);
    lines.push('');

    if (report.summary) {
        lines.push('RESUMEN KPI,Actual,Período anterior,Variación (%)');
        lines.push(`Visitantes,${report.summary.visitors},${report.summary.previousVisitors},${report.summary.visitorsChangePct ?? 'N/D'}`);
        lines.push(`Sesiones,${report.summary.sessions},${report.summary.previousSessions},${report.summary.sessionsChangePct ?? 'N/D'}`);
        lines.push(`Páginas vistas,${report.summary.pageViews},${report.summary.previousPageViews},${report.summary.pageViewsChangePct ?? 'N/D'}`);
        lines.push(`Tiempo medio interacción (s),${Math.round(report.summary.avgEngagementSeconds)},${Math.round(report.summary.previousAvgEngagementSeconds)},${report.summary.avgEngagementChangePct ?? 'N/D'}`);
        lines.push('');
    }

    if (report.topPages && report.topPages.length > 0) {
        lines.push('PÁGINAS MÁS VISITADAS,Ruta,Visitas,Usuarios,Tiempo medio (s)');
        for (const p of report.topPages) {
            lines.push(`${escapeCsvCell(p.title)},${escapeCsvCell(p.path)},${p.pageViews},${p.visitors},${Math.round(p.avgEngagementSeconds)}`);
        }
        lines.push('');
    }

    if (report.trafficSources && report.trafficSources.length > 0) {
        lines.push('FUENTES DE TRÁFICO,Sesiones,Usuarios,Participación (%)');
        for (const src of report.trafficSources) {
            lines.push(`${escapeCsvCell(src.sourceBucket)},${src.sessions},${src.visitors},${src.sharePct}`);
        }
        lines.push('');
    }

    if (report.behavior) {
        lines.push('COMPORTAMIENTO - SCROLL,Umbral,Eventos');
        for (const sc of report.behavior.scrollDepth) {
            lines.push(`Scroll ${sc.thresholdPct}%,${sc.thresholdPct}%,${sc.events}`);
        }
        lines.push('');
        lines.push('CLICS DE CONTACTO,Total');
        lines.push(`WhatsApp,${report.behavior.contactClicks.whatsapp}`);
        lines.push(`Correo,${report.behavior.contactClicks.email}`);
        lines.push(`Teléfono,${report.behavior.contactClicks.phone}`);
        lines.push(`Redes sociales,${report.behavior.contactClicks.social}`);
        lines.push(`Envío formulario contacto,${report.behavior.contactClicks.contactFormSubmit}`);
        lines.push('');
    }

    if (report.devices && report.devices.length > 0) {
        lines.push('DISPOSITIVOS,Usuarios,Sesiones,Participación (%)');
        for (const d of report.devices) {
            lines.push(`${escapeCsvCell(d.label)},${d.visitors},${d.sessions},${d.sharePct}`);
        }
    }

    return `\uFEFF${lines.join('\n')}`;
}
