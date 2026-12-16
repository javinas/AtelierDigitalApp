// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: CONSULTA DE TRM OFICIAL & DIVISAS EN VIVO
// Archivo: supabase/functions/fetch-live-trm/index.ts
// ==============================================================================
// Consulta bajo demanda (sin escribir ni llenar la base de datos):
// - TRM Oficial Colombia (Superintendencia Financiera vía datos.gov.co 32sa-8pi3)
// - Euro BCE (vía api.frankfurter.dev) para EUR → USD y cruce EUR → COP
// Protegida con validación JWT interna + rol designer/admin.
// ==============================================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers':
        'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TODAY_TTL_MS = 30 * 60 * 1000;
const HISTORICAL_TTL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;

interface LiveTrmRates {
    usd_cop: number | null;
    cop_usd: number | null;
    eur_usd: number | null;
    eur_cop: number | null;
}

interface LiveTrmResponse {
    success: true;
    requested_date: string;
    effective_date: string;
    valid_from: string | null;
    valid_until: string | null;
    fetched_at: string;
    trm_source: string;
    ecb_source: string | null;
    ecb_date: string | null;
    rates: LiveTrmRates;
}

const memoryCache = new Map<string, { expiresAt: number; payload: LiveTrmResponse }>();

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

function getTodayBogotaIso(): string {
    const bogotaMs = Date.now() - 5 * 3600 * 1000;
    const d = new Date(bogotaMs);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function isValidCalendarDate(dateStr: string): boolean {
    const match = DATE_REGEX.exec(dateStr);
    if (!match) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return false;
    const test = new Date(Date.UTC(year, month - 1, day));
    return (
        test.getUTCFullYear() === year &&
        test.getUTCMonth() + 1 === month &&
        test.getUTCDate() === day
    );
}

function roundNum(val: number, decimals: number): number {
    const factor = Math.pow(10, decimals);
    return Math.round(val * factor) / factor;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }
        return (await res.json()) as T;
    } finally {
        clearTimeout(timer);
    }
}

interface DatosGovTrmRow {
    valor?: string | number;
    vigenciadesde?: string;
    vigenciahasta?: string;
}

interface FrankfurterResponse {
    date?: string;
    rates?: {
        USD?: number;
    };
}

interface ExchangeRateFallbackResponse {
    result?: string;
    rates?: {
        COP?: number;
    };
}

async function resolveColombianTrm(
    targetDate: string,
    isTodayOrFuture: boolean
): Promise<{
    usdCop: number | null;
    validFrom: string | null;
    validUntil: string | null;
    source: string;
}> {
    try {
        const whereClause = `vigenciadesde <= '${targetDate}T23:59:59.999'`;
        const params = new URLSearchParams({
            $where: whereClause,
            $order: 'vigenciadesde DESC',
            $limit: '1',
        });
        const url = `https://www.datos.gov.co/resource/32sa-8pi3.json?${params.toString()}`;
        const rows = await fetchJsonWithTimeout<DatosGovTrmRow[]>(url);
        if (Array.isArray(rows) && rows.length > 0) {
            const row = rows[0];
            const parsed = Number(row.valor);
            if (Number.isFinite(parsed) && parsed > 0) {
                return {
                    usdCop: roundNum(parsed, 2),
                    validFrom: row.vigenciadesde ? row.vigenciadesde.slice(0, 10) : targetDate,
                    validUntil: row.vigenciahasta ? row.vigenciahasta.slice(0, 10) : targetDate,
                    source: 'Superintendencia Financiera (datos.gov.co)',
                };
            }
        }
    } catch {
        // Fallback abajo si la fecha es vigente/hoy
    }

    if (isTodayOrFuture) {
        try {
            const fallback = await fetchJsonWithTimeout<ExchangeRateFallbackResponse>(
                'https://open.er-api.com/v6/latest/USD'
            );
            const cop = Number(fallback?.rates?.COP);
            if (Number.isFinite(cop) && cop > 0) {
                return {
                    usdCop: roundNum(cop, 2),
                    validFrom: targetDate,
                    validUntil: targetDate,
                    source: 'ExchangeRate-API (Respaldo)',
                };
            }
        } catch {
            // Sin tasa disponible
        }
    }

    return {
        usdCop: null,
        validFrom: null,
        validUntil: null,
        source: 'Sin respuesta de datos.gov.co',
    };
}

async function resolveEcbEurUsd(
    targetDate: string,
    isTodayOrFuture: boolean
): Promise<{
    eurUsd: number | null;
    ecbDate: string | null;
    ecbSource: string | null;
}> {
    try {
        const endpoint = isTodayOrFuture
            ? 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD'
            : `https://api.frankfurter.dev/v1/${targetDate}?base=EUR&symbols=USD`;
        const data = await fetchJsonWithTimeout<FrankfurterResponse>(endpoint);
        const eurUsd = Number(data?.rates?.USD);
        if (Number.isFinite(eurUsd) && eurUsd > 0) {
            return {
                eurUsd: roundNum(eurUsd, 4),
                ecbDate: data?.date || targetDate,
                ecbSource: 'Banco Central Europeo (Frankfurter)',
            };
        }
    } catch {
        // Frankfurter cubre desde 1999 en días hábiles; tolerar ausencia sin romper TRM COP
    }

    return {
        eurUsd: null,
        ecbDate: null,
        ecbSource: null,
    };
}

serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    if (req.method !== 'POST') {
        return jsonResponse({ success: false, error: 'Método no permitido. Use POST.' }, 405);
    }

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
        const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
        const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';

        if (!supabaseUrl || !serviceRoleKey) {
            return jsonResponse(
                { success: false, error: 'Configuración interna de Supabase incompleta.' },
                500
            );
        }

        const authHeader = req.headers.get('Authorization') || '';
        const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!jwt) {
            return jsonResponse({ success: false, error: 'Sesión no autorizada.' }, 401);
        }

        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });
        const supabaseAuth = createClient(supabaseUrl, anonKey || serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        const { data: userData, error: userErr } = await supabaseAuth.auth.getUser(jwt);
        if (userErr || !userData?.user) {
            return jsonResponse(
                { success: false, error: 'Token de sesión inválido o expirado.' },
                401
            );
        }

        const callerId = userData.user.id;
        const { data: profileRow, error: profileErr } = await supabaseAdmin
            .from('profiles')
            .select('role')
            .eq('id', callerId)
            .maybeSingle();

        if (profileErr || !profileRow || !['admin', 'designer'].includes(profileRow.role)) {
            return jsonResponse(
                {
                    success: false,
                    error: 'Acceso denegado: solo administración o diseñadora pueden consultar la TRM en vivo.',
                },
                403
            );
        }

        let body: { date?: string; forceRefresh?: boolean } = {};
        try {
            const raw = await req.text();
            if (raw.trim()) {
                body = JSON.parse(raw);
            }
        } catch {
            return jsonResponse({ success: false, error: 'Cuerpo JSON inválido.' }, 400);
        }

        const todayBogota = getTodayBogotaIso();
        const requestedDate = typeof body.date === 'string' && body.date.trim()
            ? body.date.trim()
            : todayBogota;

        if (!isValidCalendarDate(requestedDate)) {
            return jsonResponse(
                {
                    success: false,
                    error: 'La fecha consultada debe tener formato válido YYYY-MM-DD.',
                },
                400
            );
        }

        const forceRefresh = body.forceRefresh === true;
        const isTodayOrFuture = requestedDate >= todayBogota;
        const effectiveQueryDate = isTodayOrFuture ? todayBogota : requestedDate;
        const cacheKey = `${effectiveQueryDate}:${isTodayOrFuture ? 'live' : 'hist'}`;

        if (!forceRefresh) {
            const cached = memoryCache.get(cacheKey);
            if (cached && cached.expiresAt > Date.now()) {
                return jsonResponse(cached.payload, 200);
            }
        }

        const [trmResult, ecbResult] = await Promise.all([
            resolveColombianTrm(effectiveQueryDate, isTodayOrFuture),
            resolveEcbEurUsd(effectiveQueryDate, isTodayOrFuture),
        ]);

        const usdCop = trmResult.usdCop;
        const copUsd = usdCop && usdCop > 0 ? roundNum(1 / usdCop, 6) : null;
        const eurUsd = ecbResult.eurUsd;
        const eurCop = usdCop && eurUsd ? roundNum(usdCop * eurUsd, 2) : null;

        if (!usdCop && !eurUsd) {
            return jsonResponse(
                {
                    success: false,
                    error: `No fue posible obtener tasas cambiarias para la fecha ${requestedDate} desde los servicios oficiales.`,
                },
                502
            );
        }

        const payload: LiveTrmResponse = {
            success: true,
            requested_date: requestedDate,
            effective_date: trmResult.validFrom || effectiveQueryDate,
            valid_from: trmResult.validFrom,
            valid_until: trmResult.validUntil,
            fetched_at: new Date().toISOString(),
            trm_source: trmResult.source,
            ecb_source: ecbResult.ecbSource,
            ecb_date: ecbResult.ecbDate,
            rates: {
                usd_cop: usdCop,
                cop_usd: copUsd,
                eur_usd: eurUsd,
                eur_cop: eurCop,
            },
        };

        memoryCache.set(cacheKey, {
            expiresAt: Date.now() + (isTodayOrFuture ? TODAY_TTL_MS : HISTORICAL_TTL_MS),
            payload,
        });

        return jsonResponse(payload, 200);
    } catch (err: unknown) {
        const message =
            err instanceof Error ? err.message : 'Error interno consultando TRM en vivo.';
        return jsonResponse({ success: false, error: message }, 500);
    }
});
