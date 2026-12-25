// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: M13 ANALÍTICA WEB (GA4 DATA API v1beta)
// Archivo: supabase/functions/web-analytics-ga4/index.ts
// ==============================================================================
// Consulta estadísticas agregadas reales de Google Analytics 4 (Data API)
// exclusivamente para usuarios autenticados con rol 'admin' o 'designer'.
// Mantiene credenciales en servidor; si faltan secretos GA4 devuelve
// status: 'pending_configuration' sin inventar datos.
// ==============================================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers':
        'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DATA_SOURCE_LABEL = 'Google Analytics 4 (Data API v1beta)';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GA4_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';

const PUBLIC_ROUTE_TITLES: Record<string, string> = {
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

const PUBLIC_EXACT_ROUTES = new Set<string>(Object.keys(PUBLIC_ROUTE_TITLES));

function resolveFriendlyTitle(path: string): string {
    if (PUBLIC_ROUTE_TITLES[path]) return PUBLIC_ROUTE_TITLES[path];
    if (path.startsWith('/journal/evento/')) {
        return `Evento Journal · ${decodeURIComponent(path.replace('/journal/evento/', '')).replace(/-/g, ' ')}`;
    }
    if (path.startsWith('/journal/')) {
        return `Artículo Journal · ${decodeURIComponent(path.replace('/journal/', '')).replace(/-/g, ' ')}`;
    }
    if (path.startsWith('/legado/')) {
        return `Legado · ${decodeURIComponent(path.replace('/legado/', '')).replace(/-/g, ' ')}`;
    }
    return path;
}

const PRIVATE_PREFIXES = [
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

function jsonResponse(data: unknown, status = 200): Response {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
        },
    });
}

function normalizePath(rawPath: string): string {
    const clean = (rawPath || '/').split('?')[0].split('#')[0].trim();
    if (!clean || clean === '/') return '/';
    const withSlash = clean.startsWith('/') ? clean : `/${clean}`;
    return withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : '/';
}

function isPublicCommercialPath(rawPath: string): boolean {
    const p = normalizePath(rawPath);
    for (const prefix of PRIVATE_PREFIXES) {
        if (p === prefix || p.startsWith(`${prefix}/`)) {
            return false;
        }
    }
    if (PUBLIC_EXACT_ROUTES.has(p)) return true;
    return (
        /^\/journal\/[^/]+$/.test(p) ||
        /^\/journal\/evento\/[^/]+$/.test(p) ||
        /^\/legado\/[^/]+$/.test(p)
    );
}

function base64UrlEncode(input: Uint8Array | string): string {
    const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) {
        bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
    const clean = pem
        .trim()
        .replace(/^["']|["']$/g, '')
        .replace(/\\n/g, '\n')
        .replace('-----BEGIN PRIVATE KEY-----', '')
        .replace('-----END PRIVATE KEY-----', '')
        .replace(/\s+/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

async function getGoogleAccessToken(
    clientEmail: string,
    privateKeyPem: string,
): Promise<string> {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64UrlEncode(
        JSON.stringify({
            iss: clientEmail,
            scope: GA4_SCOPE,
            aud: GOOGLE_TOKEN_URL,
            exp: nowSec + 3600,
            iat: nowSec,
        }),
    );
    const unsignedJwt = `${header}.${payload}`;

    const cryptoKey = await crypto.subtle.importKey(
        'pkcs8',
        pemToArrayBuffer(privateKeyPem),
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['sign'],
    );
    const signatureBuf = await crypto.subtle.sign(
        'RSASSA-PKCS1-v1_5',
        cryptoKey,
        new TextEncoder().encode(unsignedJwt),
    );
    const signedJwt = `${unsignedJwt}.${base64UrlEncode(new Uint8Array(signatureBuf))}`;

    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: signedJwt,
        }),
    });

    if (!tokenRes.ok) {
        const errBody = await tokenRes.text().catch(() => '');
        throw new Error(`Error autenticando Service Account Google (${tokenRes.status}): ${errBody.slice(0, 180)}`);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
        throw new Error('Google OAuth2 no devolvió access_token.');
    }
    return tokenData.access_token;
}

function readServiceAccountCredentials(): {
    propertyId: string | null;
    clientEmail: string | null;
    privateKey: string | null;
    missingRequirements: string[];
} {
    const propertyId = (Deno.env.get('GA4_PROPERTY_ID') || '').trim() || null;
    let clientEmail = (Deno.env.get('GA4_SERVICE_ACCOUNT_EMAIL') || '').trim() || null;
    let privateKey = (Deno.env.get('GA4_SERVICE_ACCOUNT_PRIVATE_KEY') || '').trim() || null;

    const rawJson = (Deno.env.get('GA4_SERVICE_ACCOUNT_JSON') || '').trim();
    if (rawJson && (!clientEmail || !privateKey)) {
        try {
            const parsed = JSON.parse(rawJson) as {
                client_email?: string;
                private_key?: string;
            };
            clientEmail = clientEmail || parsed.client_email?.trim() || null;
            privateKey = privateKey || parsed.private_key?.trim() || null;
        } catch {
            // Se reportará como credencial inválida/faltante
        }
    }

    const missingRequirements: string[] = [];
    if (!propertyId) missingRequirements.push('GA4_PROPERTY_ID (Secret en Supabase)');
    if (!clientEmail || !privateKey) {
        missingRequirements.push(
            'GA4_SERVICE_ACCOUNT_JSON o GA4_SERVICE_ACCOUNT_EMAIL + GA4_SERVICE_ACCOUNT_PRIVATE_KEY (Secrets en Supabase)',
        );
    }

    return { propertyId, clientEmail, privateKey, missingRequirements };
}

function isIsoDate(val: unknown): val is string {
    return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function metricNumber(row: any, idx: number): number {
    const raw = row?.metricValues?.[idx]?.value;
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
}

function dimValue(row: any, idx: number): string {
    return String(row?.dimensionValues?.[idx]?.value ?? '');
}

function computeVariationPct(current: number, previous: number): number | null {
    if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
    if (previous <= 0) return current === 0 ? 0 : null;
    return Math.round(((current - previous) / previous) * 1000) / 10;
}

function formatGa4Date(yyyymmdd: string): { iso: string; label: string } {
    if (/^\d{8}$/.test(yyyymmdd)) {
        const y = yyyymmdd.slice(0, 4);
        const m = yyyymmdd.slice(4, 6);
        const d = yyyymmdd.slice(6, 8);
        return { iso: `${y}-${m}-${d}`, label: `${d}/${m}` };
    }
    return { iso: yyyymmdd, label: yyyymmdd };
}

function normalizeTrafficBucket(source: string, medium: string) {
    const s = source.toLowerCase();
    const m = medium.toLowerCase();
    if (s.includes('google') || (m === 'organic' && !s)) return 'Google';
    if (s.includes('instagram') || s === 'ig') return 'Instagram';
    if (s.includes('facebook') || s === 'fb') return 'Facebook';
    if (s.includes('whatsapp') || s === 'wa' || s.includes('wa.me')) return 'WhatsApp';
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

serve(async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }
    if (req.method !== 'POST') {
        return jsonResponse({ error: 'Método no permitido. Use POST.' }, 405);
    }

    const updatedAt = new Date().toISOString();

    try {
        // 1. Validación estricta de JWT y rol autorizado ('admin' | 'designer')
        const authHeader = req.headers.get('Authorization') || '';
        if (!authHeader.startsWith('Bearer ')) {
            return jsonResponse({ error: 'Autenticación requerida.' }, 401);
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
        if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
            return jsonResponse({ error: 'Configuración de Supabase incompleta.' }, 500);
        }

        const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
        const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey);
        const {
            data: { user },
            error: authErr,
        } = await supabaseAuth.auth.getUser(jwt);

        if (authErr || !user) {
            return jsonResponse({ error: 'Sesión inválida o expirada.' }, 401);
        }

        const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
        const { data: profileRow, error: profileErr } = await supabaseAdmin
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .single();

        if (profileErr || !profileRow || (profileRow.role !== 'admin' && profileRow.role !== 'designer')) {
            return jsonResponse({ error: 'Acceso denegado: solo Diseñadora y Administrador pueden consultar M13.' }, 403);
        }

        const viewerRole = profileRow.role as 'admin' | 'designer';

        let body: Record<string, unknown> = {};
        try {
            body = (await req.json()) as Record<string, unknown>;
        } catch {
            return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
        }

        const preset = typeof body.preset === 'string' ? body.preset : '30d';
        const rangeLabel = typeof body.label === 'string' ? body.label : 'Últimos 30 días';
        const startDate = isIsoDate(body.startDate) ? body.startDate : '';
        const endDate = isIsoDate(body.endDate) ? body.endDate : '';
        const previousStartDate = isIsoDate(body.previousStartDate) ? body.previousStartDate : '';
        const previousEndDate = isIsoDate(body.previousEndDate) ? body.previousEndDate : '';

        if (!startDate || !endDate || !previousStartDate || !previousEndDate) {
            return jsonResponse({ error: 'Se requieren fechas válidas (YYYY-MM-DD) para el período y su comparación.' }, 400);
        }

        // 2. Verificar credenciales GA4 sin inventar datos si faltan
        const creds = readServiceAccountCredentials();
        if (!creds.propertyId || !creds.clientEmail || !creds.privateKey) {
            return jsonResponse({
                status: 'pending_configuration',
                dataSource: DATA_SOURCE_LABEL,
                updatedAt,
                viewerRole,
                range: { preset, label: rangeLabel, startDate, endDate, previousStartDate, previousEndDate },
                configStatus: {
                    hasPropertyId: Boolean(creds.propertyId),
                    hasServiceAccount: Boolean(creds.clientEmail && creds.privateKey),
                    hasFrontendMeasurementId: false,
                    edgeFunctionDeployed: true,
                    missingRequirements: creds.missingRequirements,
                },
                message:
                    'M13 está en estado "Pendiente de configuración". Falta configurar la propiedad GA4 y las credenciales de Service Account en el servidor para consultar datos reales.',
            });
        }

        // 3. Autenticar contra Google OAuth2 y consultar GA4 Data API v1beta
        // GA4 Data API v1beta limita `batchRunReports` a máximo 5 reportes por llamada,
        // por lo que se ejecutan 2 lotes en paralelo (4 + 3 reportes).
        const accessToken = await getGoogleAccessToken(creds.clientEmail, creds.privateKey);
        const dateRanges = [
            { startDate, endDate, name: 'current' },
            { startDate: previousStartDate, endDate: previousEndDate, name: 'previous' },
        ];
        const batchEndpoint = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(creds.propertyId)}:batchRunReports`;

        const runBatch = async (batchRequests: unknown[]) =>
            fetch(batchEndpoint, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ requests: batchRequests }),
            });

        const [ga4Res1, ga4Res2, ga4Res3] = await Promise.all([
            runBatch([
                // 0: Resumen KPI actual + anterior
                {
                    dateRanges,
                    metrics: [
                        { name: 'activeUsers' },
                        { name: 'sessions' },
                        { name: 'screenPageViews' },
                        { name: 'userEngagementDuration' },
                        { name: 'engagementRate' },
                    ],
                },
                // 1: Evolución diaria (actual y anterior por índice/fecha)
                {
                    dateRanges,
                    dimensions: [{ name: 'date' }],
                    metrics: [
                        { name: 'screenPageViews' },
                        { name: 'activeUsers' },
                    ],
                    orderBys: [{ dimension: { dimensionName: 'date' } }],
                    limit: 400,
                },
                // 2: Páginas más visitadas (solo pagePath para NO duplicar usuarios por cambios de título)
                {
                    dateRanges: [{ startDate, endDate }],
                    dimensions: [{ name: 'pagePath' }],
                    metrics: [
                        { name: 'screenPageViews' },
                        { name: 'activeUsers' },
                        { name: 'userEngagementDuration' },
                    ],
                    orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
                    limit: 50,
                },
                // 3: Fuentes de tráfico
                {
                    dateRanges: [{ startDate, endDate }],
                    dimensions: [{ name: 'sessionSource' }, { name: 'sessionMedium' }],
                    metrics: [
                        { name: 'sessions' },
                        { name: 'activeUsers' },
                    ],
                    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
                    limit: 100,
                },
            ]),
            runBatch([
                // 4: Eventos de comportamiento y clics comerciales
                {
                    dateRanges: [{ startDate, endDate }],
                    dimensions: [{ name: 'eventName' }],
                    metrics: [{ name: 'eventCount' }],
                    orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }],
                    limit: 60,
                },
                // 5: Dispositivos
                {
                    dateRanges: [{ startDate, endDate }],
                    dimensions: [{ name: 'deviceCategory' }],
                    metrics: [
                        { name: 'activeUsers' },
                        { name: 'sessions' },
                    ],
                    limit: 10,
                },
                // 6: Páginas de entrada
                {
                    dateRanges: [{ startDate, endDate }],
                    dimensions: [{ name: 'landingPagePlusQueryString' }],
                    metrics: [
                        { name: 'sessions' },
                        { name: 'activeUsers' },
                    ],
                    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
                    limit: 30,
                },
            ]),
            runBatch([
                // 7: Ubicación Geográfica (País y Ciudad agregados)
                {
                    dateRanges: [{ startDate, endDate }],
                    dimensions: [{ name: 'country' }, { name: 'city' }],
                    metrics: [
                        { name: 'activeUsers' },
                        { name: 'sessions' },
                    ],
                    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
                    limit: 15,
                },
                // 8: Idioma del navegador (ES / EN / otros)
                {
                    dateRanges: [{ startDate, endDate }],
                    dimensions: [{ name: 'language' }],
                    metrics: [
                        { name: 'activeUsers' },
                        { name: 'sessions' },
                    ],
                    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
                    limit: 8,
                },
                // 9: Campañas UTM (Email M15, Instagram, Runway 7, etc.)
                {
                    dateRanges: [{ startDate, endDate }],
                    dimensions: [
                        { name: 'sessionSource' },
                        { name: 'sessionMedium' },
                        { name: 'sessionCampaignName' },
                    ],
                    metrics: [
                        { name: 'sessions' },
                        { name: 'activeUsers' },
                        { name: 'engagementRate' },
                    ],
                    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
                    limit: 20,
                },
            ]),
        ]);

        if (!ga4Res1.ok || !ga4Res2.ok) {
            const failedRes = !ga4Res1.ok ? ga4Res1 : ga4Res2;
            const errTxt = await failedRes.text().catch(() => '');
            const hint =
                failedRes.status === 403
                    ? ' Verifica que "Google Analytics Data API" esté habilitada en Google Cloud y el rol Lector de la Service Account esté propagado en GA4.'
                    : '';
            return jsonResponse({
                status: 'error',
                dataSource: DATA_SOURCE_LABEL,
                updatedAt,
                viewerRole,
                range: { preset, label: rangeLabel, startDate, endDate, previousStartDate, previousEndDate },
                configStatus: {
                    hasPropertyId: true,
                    hasServiceAccount: true,
                    hasFrontendMeasurementId: false,
                    edgeFunctionDeployed: true,
                    missingRequirements: [],
                },
                message: `Error consultando GA4 Data API (${failedRes.status}): ${errTxt.slice(0, 260)}${hint}`,
            }, 502);
        }

        const [ga4Data1, ga4Data2, ga4Data3] = (await Promise.all([
            ga4Res1.json(),
            ga4Res2.json(),
            ga4Res3.ok ? ga4Res3.json() : Promise.resolve({ reports: [] }),
        ])) as [{ reports?: any[] }, { reports?: any[] }, { reports?: any[] }];
        const reports = [...(ga4Data1.reports || []), ...(ga4Data2.reports || [])];
        const extraReports = ga4Data3.reports || [];

        // 4.0 Resumen KPI
        let curUsers = 0;
        let curSessions = 0;
        let curViews = 0;
        let curEngTotal = 0;
        let curEngRate: number | null = null;
        let prevUsers = 0;
        let prevSessions = 0;
        let prevViews = 0;
        let prevEngTotal = 0;

        for (const row of reports[0]?.rows || []) {
            const rangeName = dimValue(row, 0);
            if (rangeName === 'previous' || rangeName === 'date_range_1') {
                prevUsers += metricNumber(row, 0);
                prevSessions += metricNumber(row, 1);
                prevViews += metricNumber(row, 2);
                prevEngTotal += metricNumber(row, 3);
            } else {
                curUsers += metricNumber(row, 0);
                curSessions += metricNumber(row, 1);
                curViews += metricNumber(row, 2);
                curEngTotal += metricNumber(row, 3);
                const rawRate = metricNumber(row, 4);
                if (rawRate >= 0 && rawRate <= 1) {
                    curEngRate = Math.round(rawRate * 1000) / 10;
                }
            }
        }

        const curAvgEng = curSessions > 0 ? Math.round(curEngTotal / curSessions) : 0;
        const prevAvgEng = prevSessions > 0 ? Math.round(prevEngTotal / prevSessions) : 0;
        const pagesPerSession = curSessions > 0 ? Math.round((curViews / curSessions) * 10) / 10 : 0;

        const summary = {
            visitors: curUsers,
            previousVisitors: prevUsers,
            visitorsChangePct: computeVariationPct(curUsers, prevUsers),
            sessions: curSessions,
            previousSessions: prevSessions,
            sessionsChangePct: computeVariationPct(curSessions, prevSessions),
            pageViews: curViews,
            previousPageViews: prevViews,
            pageViewsChangePct: computeVariationPct(curViews, prevViews),
            avgEngagementSeconds: curAvgEng,
            previousAvgEngagementSeconds: prevAvgEng,
            avgEngagementChangePct: computeVariationPct(curAvgEng, prevAvgEng),
            pagesPerSession,
            engagementRatePct: curEngRate,
        };

        // 4.1 Serie diaria actual vs anterior (alineada por índice cronológico)
        const currentDaily: { date: string; label: string; pageViews: number; visitors: number }[] = [];
        const previousDaily: { pageViews: number; visitors: number }[] = [];
        for (const row of reports[1]?.rows || []) {
            const dateRaw = dimValue(row, 0);
            const rangeName = dimValue(row, 1);
            const views = metricNumber(row, 0);
            const users = metricNumber(row, 1);
            if (rangeName === 'previous' || rangeName === 'date_range_1') {
                previousDaily.push({ pageViews: views, visitors: users });
            } else {
                const formatted = formatGa4Date(dateRaw);
                currentDaily.push({
                    date: formatted.iso,
                    label: formatted.label,
                    pageViews: views,
                    visitors: users,
                });
            }
        }
        const trafficSeries = currentDaily.map((pt, idx) => ({
            ...pt,
            previousPageViews: previousDaily[idx]?.pageViews ?? 0,
            previousVisitors: previousDaily[idx]?.visitors ?? 0,
        }));

        // 4.2 Páginas más visitadas (filtrando exclusivamente rutas públicas comerciales)
        const topPagesMap = new Map<string, { path: string; title: string; pageViews: number; visitors: number; engTotal: number }>();
        for (const row of reports[2]?.rows || []) {
            const rawPath = normalizePath(dimValue(row, 0));
            const path = rawPath === '/inicio' ? '/' : rawPath;
            if (!isPublicCommercialPath(path)) continue;
            const title = resolveFriendlyTitle(path);
            const views = metricNumber(row, 0);
            const users = metricNumber(row, 1);
            const eng = metricNumber(row, 2);
            const prev = topPagesMap.get(path);
            if (prev) {
                prev.pageViews += views;
                prev.visitors = Math.max(prev.visitors, users);
                prev.engTotal += eng;
            } else {
                topPagesMap.set(path, { path, title, pageViews: views, visitors: users, engTotal: eng });
            }
        }
        const topPages = Array.from(topPagesMap.values())
            .map((p) => ({
                path: p.path,
                title: p.title,
                pageViews: p.pageViews,
                visitors: p.visitors,
                avgEngagementSeconds: p.visitors > 0 ? Math.round(p.engTotal / p.visitors) : 0,
            }))
            .sort((a, b) => b.pageViews - a.pageViews)
            .slice(0, 20);

        // 4.3 Distribución por fuente
        const bucketOrder = [
            'Google',
            'Instagram',
            'Facebook',
            'WhatsApp',
            'Email / Campañas M15',
            'Tráfico directo',
            'Otras referencias',
        ];
        const sourceTotals = new Map<string, { sessions: number; visitors: number }>(
            bucketOrder.map((b) => [b, { sessions: 0, visitors: 0 }]),
        );
        let allSourceSessions = 0;
        for (const row of reports[3]?.rows || []) {
            const bucket = normalizeTrafficBucket(dimValue(row, 0), dimValue(row, 1));
            const sessions = metricNumber(row, 0);
            const users = metricNumber(row, 1);
            allSourceSessions += sessions;
            const entry = sourceTotals.get(bucket)!;
            entry.sessions += sessions;
            entry.visitors += users;
        }
        const trafficSources = bucketOrder.map((bucket) => {
            const entry = sourceTotals.get(bucket)!;
            return {
                sourceBucket: bucket,
                sessions: entry.sessions,
                visitors: entry.visitors,
                sharePct: allSourceSessions > 0 ? Math.round((entry.sessions / allSourceSessions) * 1000) / 10 : 0,
            };
        });

        // 4.4 Comportamiento y clics comerciales
        const eventCounts = new Map<string, number>();
        for (const row of reports[4]?.rows || []) {
            eventCounts.set(dimValue(row, 0), metricNumber(row, 0));
        }
        const scrollDepth = [25, 50, 75, 90].map((pct) => {
            const count =
                (eventCounts.get(`scroll_${pct}`) ?? 0) +
                (pct === 90 ? (eventCounts.get('scroll') ?? 0) : 0);
            return {
                thresholdPct: pct,
                events: count,
                shareOfPageViewsPct: curViews > 0 ? Math.min(100, Math.round((count / curViews) * 1000) / 10) : 0,
            };
        });
        const contactClicks = {
            whatsapp: eventCounts.get('whatsapp_click') ?? 0,
            email: eventCounts.get('email_click') ?? 0,
            phone: eventCounts.get('phone_click') ?? 0,
            social: eventCounts.get('social_media_click') ?? 0,
            contactFormSubmit: eventCounts.get('contact_form_submit') ?? 0,
        };
        const relevantEventsCatalog: [string, string][] = [
            ['collection_view', 'Consultas de colecciones y servicios'],
            ['legado_view', 'Exploración de Archivo Histórico (/legado)'],
            ['journal_article_view', 'Lecturas de artículos en The Journal'],
            ['runway7_content_view', 'Vistas de contenido Runway 7'],
            ['seasonal_greeting_interaction', 'Interacciones con Postal de Bienvenida'],
            ['gallery_interaction', 'Interacciones con galerías editoriales'],
            ['image_interaction', 'Ampliaciones de fotografías'],
            ['contact_click', 'Clics hacia página de contacto'],
        ];
        const relevantInteractions = relevantEventsCatalog.map(([eventName, label]) => ({
            eventName,
            label,
            count: eventCounts.get(eventName) ?? 0,
        }));

        const landingPagesMap = new Map<string, { path: string; title: string; sessions: number; visitors: number }>();
        for (const row of reports[6]?.rows || []) {
            const path = normalizePath(dimValue(row, 0));
            if (!isPublicCommercialPath(path)) continue;
            const sessions = metricNumber(row, 0);
            const visitors = metricNumber(row, 1);
            const prev = landingPagesMap.get(path);
            if (prev) {
                prev.sessions += sessions;
                prev.visitors += visitors;
            } else {
                landingPagesMap.set(path, {
                    path,
                    title: path,
                    sessions,
                    visitors,
                });
            }
        }
        const landingPages = Array.from(landingPagesMap.values())
            .sort((a, b) => b.sessions - a.sessions)
            .slice(0, 8);

        // 4.5 Dispositivos
        const deviceMap = new Map<string, { visitors: number; sessions: number }>([
            ['mobile', { visitors: 0, sessions: 0 }],
            ['desktop', { visitors: 0, sessions: 0 }],
            ['tablet', { visitors: 0, sessions: 0 }],
        ]);
        let totalDeviceSessions = 0;
        for (const row of reports[5]?.rows || []) {
            const rawCat = dimValue(row, 0).toLowerCase();
            const key = rawCat === 'mobile' || rawCat === 'tablet' ? rawCat : 'desktop';
            const users = metricNumber(row, 0);
            const sessions = metricNumber(row, 1);
            totalDeviceSessions += sessions;
            const entry = deviceMap.get(key)!;
            entry.visitors += users;
            entry.sessions += sessions;
        }
        const deviceLabels: Record<string, string> = {
            mobile: 'Móvil',
            desktop: 'Computador',
            tablet: 'Tablet',
        };
        const devices = ['mobile', 'desktop', 'tablet'].map((key) => {
            const entry = deviceMap.get(key)!;
            return {
                category: key,
                label: deviceLabels[key],
                visitors: entry.visitors,
                sessions: entry.sessions,
                sharePct: totalDeviceSessions > 0 ? Math.round((entry.sessions / totalDeviceSessions) * 1000) / 10 : 0,
            };
        });

        // 4.6 Ubicación Geográfica (País / Ciudad)
        const geoRowsRaw = (extraReports[0]?.rows || []).map((row: any) => ({
            country: dimValue(row, 0) || 'No definido',
            city: dimValue(row, 1) || '',
            visitors: metricNumber(row, 0),
            sessions: metricNumber(row, 1),
        }));
        const totalGeoSessions = geoRowsRaw.reduce((acc: number, r: any) => acc + r.sessions, 0);
        const geoLocations = geoRowsRaw
            .filter((r: any) => r.sessions > 0)
            .slice(0, 10)
            .map((r: any) => ({
                ...r,
                sharePct: totalGeoSessions > 0 ? Math.round((r.sessions / totalGeoSessions) * 1000) / 10 : 0,
            }));

        // 4.7 Idioma del visitante
        const langRowsRaw = (extraReports[1]?.rows || []).map((row: any) => {
            const rawLang = (dimValue(row, 0) || 'Sin definir').trim();
            const low = rawLang.toLowerCase();
            const label = low.startsWith('es') || low.includes('spanish')
                ? 'Español'
                : low.startsWith('en') || low.includes('english')
                ? 'Inglés'
                : rawLang;
            return {
                language: rawLang,
                label,
                visitors: metricNumber(row, 0),
                sessions: metricNumber(row, 1),
            };
        });
        const langAgg = new Map<string, { language: string; label: string; visitors: number; sessions: number }>();
        for (const lr of langRowsRaw) {
            const existing = langAgg.get(lr.label);
            if (existing) {
                existing.visitors += lr.visitors;
                existing.sessions += lr.sessions;
            } else {
                langAgg.set(lr.label, { ...lr });
            }
        }
        const totalLangSessions = Array.from(langAgg.values()).reduce((acc, r) => acc + r.sessions, 0);
        const languages = Array.from(langAgg.values())
            .sort((a, b) => b.sessions - a.sessions)
            .slice(0, 6)
            .map((r) => ({
                ...r,
                sharePct: totalLangSessions > 0 ? Math.round((r.sessions / totalLangSessions) * 1000) / 10 : 0,
            }));

        // 4.8 Campañas UTM (M15 Email Marketing, Instagram, Runway 7)
        const utmCampaigns = (extraReports[2]?.rows || [])
            .map((row: any) => {
                const source = dimValue(row, 0);
                const medium = dimValue(row, 1);
                const campaign = dimValue(row, 2);
                const sessions = metricNumber(row, 0);
                const visitors = metricNumber(row, 1);
                const rawEng = metricNumber(row, 2);
                return {
                    source,
                    medium,
                    campaign,
                    sessions,
                    visitors,
                    engagementRatePct: rawEng >= 0 && rawEng <= 1 ? Math.round(rawEng * 1000) / 10 : null,
                };
            })
            .filter(
                (r: any) =>
                    r.sessions > 0 &&
                    r.campaign &&
                    !['(not set)', '(direct)', '(organic)', '(referral)', '(none)'].includes(
                        r.campaign.toLowerCase(),
                    ),
            )
            .slice(0, 12);

        return jsonResponse({
            status: 'ok',
            dataSource: DATA_SOURCE_LABEL,
            updatedAt,
            viewerRole,
            range: { preset, label: rangeLabel, startDate, endDate, previousStartDate, previousEndDate },
            configStatus: {
                hasPropertyId: true,
                hasServiceAccount: true,
                hasFrontendMeasurementId: false,
                edgeFunctionDeployed: true,
                missingRequirements: [],
            },
            summary,
            trafficSeries,
            topPages,
            trafficSources,
            behavior: {
                scrollDepth,
                relevantInteractions,
                landingPages,
                contactClicks,
            },
            devices,
            geoLocations,
            languages,
            utmCampaigns,
        });
    } catch (err: any) {
        return jsonResponse(
            {
                status: 'error',
                dataSource: DATA_SOURCE_LABEL,
                updatedAt,
                message: err?.message || 'Error inesperado consultando analítica web.',
            },
            500,
        );
    }
});
