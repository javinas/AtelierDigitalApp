// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION CENTRAL: COPILOTO IA (FASE 1: M06 · M03 · M14)
// Archivo: supabase/functions/atelier-ai-copilot/index.ts
// ==============================================================================
// Acciones tipadas con seguridad estricta por rol:
//   - m06_voice_fitting_note : 'admin' | 'designer' (voz/texto -> ajuste M06)
//   - m03_creation_brief     : 'admin' | 'designer' (brief -> ficha M03 + WhatsApp)
//   - m14_parse_movement     : SOLO 'designer' (aislamiento absoluto M14)
//
// Reglas de privacidad y marca:
//   - Cero logging de notas de clientas, recibos, montos ni audios.
//   - Nunca inventa precios ni modifica la BD directamente (Human-in-the-Loop).
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const VALID_ZONES = new Set([
    'escote',
    'hombro',
    'sisa',
    'busto',
    'cintura',
    'cadera',
    'centro_delantero',
    'centro_espalda',
    'costado',
    'manga',
    'copa_manga',
    'largo',
    'ruedo',
    'forro_acabado',
    'otro',
]);

const VALID_KINDS = new Set([
    'hem',
    'silhouette_pin',
    'shoulder_pad',
    'neckline_contour',
    'armhole_sleeve',
    'closure_fastening',
    'lining_structure',
    'drape_embroidery',
    'cad_repattern_needed',
    'other',
]);

const VALID_SEVERITIES = new Set(['minor', 'normal', 'critical']);

const VALID_CREATION_TYPES = new Set([
    'bespoke',
    'pret_a_couture',
    'couture_collection',
    'bridal',
    'gala',
    'corporate',
    'fantasy',
    'alteration',
]);

const VALID_GARMENTS = new Set([
    'bodice',
    'sleeve',
    'skirt',
    'pants',
    'dress',
    'blouse',
    'shirt',
    'corset',
    'jacket',
    'coat',
    'shirt_dress',
    'tailored_vest',
    'short',
    'cargo_pants',
    'trench_coat',
    'atelier_robe',
    'evening_gown',
    'bridal_gown',
    'draped_asymmetric_dress',
    'bomber_jacket',
    'denim_couture_jacket',
]);

const MAX_MEDIA_BASE64_LENGTH = 6_000_000;

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
        },
    });
}

function stripJsonFences(text: string): string {
    return text
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
}

async function callGeminiJson(params: {
    geminiKey: string;
    systemInstruction: string;
    parts: Record<string, unknown>[];
}): Promise<{ data: Record<string, unknown>; model: string }> {
    const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    let lastError = 'Gemini no respondió con un resultado válido.';

    for (const model of models) {
        try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(params.geminiKey)}`;
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    systemInstruction: {
                        parts: [{ text: params.systemInstruction }],
                    },
                    contents: [{ role: 'user', parts: params.parts }],
                    generationConfig: {
                        temperature: 0.25,
                        responseMimeType: 'application/json',
                    },
                }),
            });

            if (!res.ok) {
                lastError = `Gemini (${model}) devolvió HTTP ${res.status}.`;
                continue;
            }

            const payload = (await res.json()) as Record<string, unknown>;
            const candidates = Array.isArray(payload.candidates) ? payload.candidates : [];
            const firstParts = (candidates[0] as any)?.content?.parts;
            const rawText = Array.isArray(firstParts)
                ? firstParts.map((p: any) => String(p?.text || '')).join('').trim()
                : '';

            if (!rawText) {
                lastError = `Gemini (${model}) devolvió una respuesta vacía.`;
                continue;
            }

            const parsed = JSON.parse(stripJsonFences(rawText));
            if (parsed && typeof parsed === 'object') {
                return { data: parsed as Record<string, unknown>, model };
            }
        } catch {
            lastError = `No fue posible interpretar la respuesta de Gemini (${model}).`;
        }
    }

    throw new Error(lastError);
}

function clampDeltaMm(val: unknown): number | null {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    return Math.round(Math.max(-300, Math.min(300, n)));
}

function normalizeIsoDate(val: unknown, fallback: string): string {
    const s = String(val || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    return fallback;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: CORS_HEADERS });
    }
    if (req.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Método no permitido.' }, 405);
    }

    const authHeader = req.headers.get('Authorization') || '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!jwt) {
        return jsonResponse({ ok: false, error: 'No autenticado.' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';

    const authClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${jwt}` } },
        auth: { persistSession: false },
    });

    const { data: userRes, error: userErr } = await authClient.auth.getUser(jwt);
    if (userErr || !userRes?.user) {
        return jsonResponse({ ok: false, error: 'Sesión inválida o expirada.' }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceKey, {
        auth: { persistSession: false },
    });
    const { data: profile } = await adminClient
        .from('profiles')
        .select('role')
        .eq('id', userRes.user.id)
        .maybeSingle();

    const role = String(profile?.role || '').toLowerCase();
    if (role !== 'admin' && role !== 'designer') {
        return jsonResponse({ ok: false, error: 'Acceso restringido al equipo del Atelier.' }, 403);
    }

    let body: Record<string, unknown> = {};
    try {
        body = (await req.json()) as Record<string, unknown>;
    } catch {
        return jsonResponse({ ok: false, error: 'Cuerpo JSON inválido.' }, 400);
    }

    const action = String(body.action || '').trim();
    const geminiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
    if (!geminiKey) {
        return jsonResponse(
            {
                ok: false,
                code: 'GEMINI_NOT_CONFIGURED',
                error: 'GEMINI_API_KEY no está configurada en Supabase Secrets.',
            },
            503,
        );
    }

    try {
        // ----------------------------------------------------------------------
        // 1. M06 · NOTA DE PRUEBA (VOZ / TEXTO) -> AJUSTE FÍSICO ESTRUCTURADO
        // ----------------------------------------------------------------------
        if (action === 'm06_voice_fitting_note') {
            const noteText = String(body.noteText || '').trim().slice(0, 1800);
            const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
            const audioMimeType = String(body.audioMimeType || 'audio/webm').trim();
            const roundLabel = String(body.roundLabel || '').trim().slice(0, 120);

            if (!noteText && !audioBase64) {
                return jsonResponse(
                    { ok: false, error: 'Escribe o dicta una breve nota de prueba antes de analizar.' },
                    400,
                );
            }
            if (audioBase64.length > MAX_MEDIA_BASE64_LENGTH) {
                return jsonResponse({ ok: false, error: 'El audio supera el tamaño máximo permitido.' }, 400);
            }

            const parts: Record<string, unknown>[] = [
                {
                    text: [
                        roundLabel ? `Ronda de prueba: ${roundLabel}.` : '',
                        noteText ? `Nota de la diseñadora: "${noteText}"` : 'Analiza el audio adjunto de la prueba de vestuario.',
                        'Convierte esta observación en un único registro estructurado de ajuste M06 en español elegante y técnico.',
                        'Si menciona cm, conviértelo a milímetros (1 cm = 10 mm). Ej: "soltar 1 cm" -> delta_mm: 10, "entallar/recoger/subir 1 cm" -> delta_mm: -10.',
                        'Devuelve EXACTAMENTE este JSON:',
                        '{ "zone_code": "...", "adjustment_kind": "...", "severity": "minor|normal|critical", "delta_mm": number|null, "description": "...", "workshop_notes": "...", "client_summary": "...", "requires_cad_update": boolean }',
                        `zone_code permitido: ${Array.from(VALID_ZONES).join(', ')}.`,
                        `adjustment_kind permitido: ${Array.from(VALID_KINDS).join(', ')}.`,
                    ]
                        .filter(Boolean)
                        .join('\n'),
                },
            ];

            if (audioBase64) {
                parts.push({
                    inlineData: { mimeType: audioMimeType, data: audioBase64 },
                });
            }

            const { data, model } = await callGeminiJson({
                geminiKey,
                systemInstruction:
                    'Eres la asistente técnica sénior de alta costura del Atelier By Katherine Carroll. Traduces notas habladas del probador en instrucciones precisas para taller y un resumen cálido y discreto para la clienta VIP. No inventes medidas no mencionadas.',
                parts,
            });

            const zone = String(data.zone_code || 'otro').trim();
            const kind = String(data.adjustment_kind || 'other').trim();
            const severity = String(data.severity || 'normal').trim();

            return jsonResponse({
                ok: true,
                provider: model,
                data: {
                    zone_code: VALID_ZONES.has(zone) ? zone : 'otro',
                    adjustment_kind: VALID_KINDS.has(kind) ? kind : 'other',
                    severity: VALID_SEVERITIES.has(severity) ? severity : 'normal',
                    delta_mm: clampDeltaMm(data.delta_mm),
                    description: String(data.description || noteText || 'Ajuste detectado en prueba').trim().slice(0, 220),
                    workshop_notes: String(data.workshop_notes || '').trim().slice(0, 500),
                    client_summary: String(data.client_summary || '').trim().slice(0, 400),
                    requires_cad_update: Boolean(data.requires_cad_update),
                },
            });
        }

        // ----------------------------------------------------------------------
        // 2. M03 · BRIEF RÁPIDO -> FICHA DE CREACIÓN + MENSAJE WHATSAPP ELEGANTE
        // ----------------------------------------------------------------------
        if (action === 'm03_creation_brief') {
            const briefText = String(body.briefText || '').trim().slice(0, 2000);
            if (briefText.length < 4) {
                return jsonResponse(
                    { ok: false, error: 'Describe brevemente la prenda o idea del encargo.' },
                    400,
                );
            }

            const parts: Record<string, unknown>[] = [
                {
                    text: [
                        `Brief de la diseñadora: "${briefText}"`,
                        'Propón los datos editoriales y técnicos para crear este encargo de alta costura en M03.',
                        'No inventes precios, ni nombres de clienta, ni fechas exactas de calendario.',
                        'Devuelve EXACTAMENTE este JSON:',
                        '{ "name": "...", "creation_type": "...", "occasion": "...", "garment_type": "...", "description": "...", "notes": "...", "whatsapp_draft": "...", "suggested_days": number|null }',
                        `creation_type permitido: ${Array.from(VALID_CREATION_TYPES).join(', ')}.`,
                        `garment_type permitido: ${Array.from(VALID_GARMENTS).join(', ')}.`,
                    ].join('\n'),
                },
            ];

            const { data, model } = await callGeminiJson({
                geminiKey,
                systemInstruction:
                    'Eres directora editorial y coordinadora comercial de By Katherine Carroll · Atelier de Autor (Barranquilla, Colombia). Redactas fichas de alta costura refinadas, concisas y en español neutro de lujo.',
                parts,
            });

            const cType = String(data.creation_type || 'bespoke').trim();
            const gType = String(data.garment_type || '').trim();
            const rawDays = Number(data.suggested_days);
            const suggestedDays =
                Number.isFinite(rawDays) && rawDays >= 3 && rawDays <= 365 ? Math.round(rawDays) : null;

            return jsonResponse({
                ok: true,
                provider: model,
                data: {
                    name: String(data.name || '').trim().slice(0, 120),
                    creation_type: VALID_CREATION_TYPES.has(cType) ? cType : 'bespoke',
                    occasion: String(data.occasion || '').trim().slice(0, 100),
                    garment_type: VALID_GARMENTS.has(gType) ? gType : '',
                    description: String(data.description || '').trim().slice(0, 600),
                    notes: String(data.notes || '').trim().slice(0, 600),
                    whatsapp_draft: String(data.whatsapp_draft || '').trim().slice(0, 700),
                    suggested_days: suggestedDays,
                },
            });
        }

        // ----------------------------------------------------------------------
        // 3. M14 · FINANZAS PERSONALES (SOLO DISEÑADORA): RECIBO / VOZ -> MOVIMIENTO
        // ----------------------------------------------------------------------
        if (action === 'm14_parse_movement') {
            if (role !== 'designer') {
                return jsonResponse(
                    {
                        ok: false,
                        error: 'Aislamiento M14: el asistente de Finanzas Personales es exclusivo de la Diseñadora.',
                    },
                    403,
                );
            }

            const kind = body.kind === 'income' ? 'income' : 'expense';
            const text = String(body.text || '').trim().slice(0, 1500);
            const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
            const imageMimeType = String(body.imageMimeType || 'image/jpeg').trim();
            const todayIso = normalizeIsoDate(body.todayIso, new Date().toISOString().slice(0, 10));
            const currencyCode = String(body.currencyCode || 'COP').trim().toUpperCase();

            const rawCategories = Array.isArray(body.categories) ? body.categories : [];
            const categories = rawCategories
                .slice(0, 60)
                .map((c: any) => ({ id: String(c?.id || '').trim(), name: String(c?.name || '').trim() }))
                .filter((c) => c.id && c.name);
            const validCatIds = new Set(categories.map((c) => c.id));

            const rawAccounts = Array.isArray(body.accounts) ? body.accounts : [];
            const accounts = rawAccounts
                .slice(0, 40)
                .map((a: any) => ({ id: String(a?.id || '').trim(), name: String(a?.name || '').trim() }))
                .filter((a) => a.id && a.name);
            const validAccIds = new Set(accounts.map((a) => a.id));

            if (!text && !imageBase64) {
                return jsonResponse(
                    { ok: false, error: 'Escribe/dicta el movimiento o adjunta la foto del recibo.' },
                    400,
                );
            }
            if (imageBase64.length > MAX_MEDIA_BASE64_LENGTH) {
                return jsonResponse({ ok: false, error: 'La imagen del recibo es demasiado grande.' }, 400);
            }

            const parts: Record<string, unknown>[] = [
                {
                    text: [
                        `Tipo de movimiento: ${kind === 'income' ? 'INGRESO' : 'GASTO'}. Moneda: ${currencyCode}. Fecha de hoy: ${todayIso}.`,
                        text ? `Texto o dictado: "${text}"` : 'Extrae los datos del recibo, factura o comprobante adjunto.',
                        `Cuentas disponibles (usa EXACTAMENTE un id o null): ${JSON.stringify(accounts)}`,
                        `Categorías disponibles (usa EXACTAMENTE un id o null): ${JSON.stringify(categories)}`,
                        'Interpreta expresiones coloquiales en Colombia: "85 mil" = 85000, "1.2 millones" = 1200000, "ayer" = día anterior a hoy.',
                        'No inventes montos si no aparecen claramente.',
                        'Devuelve EXACTAMENTE este JSON:',
                        '{ "amount": number|null, "movement_date": "YYYY-MM-DD", "account_id": string|null, "category_id": string|null, "contact_name": string|null, "notes": string, "confidence_note": string }',
                    ].join('\n'),
                },
            ];

            if (imageBase64) {
                parts.push({
                    inlineData: { mimeType: imageMimeType, data: imageBase64 },
                });
            }

            const { data, model } = await callGeminiJson({
                geminiKey,
                systemInstruction:
                    'Eres un asistente privado de finanzas personales para Katherine Carroll. Extraes con precisión monto, fecha, comercio/pagador, cuenta y categoría desde recibos o notas breves en español colombiano.',
                parts,
            });

            const rawAmt = Number(data.amount);
            const amount = Number.isFinite(rawAmt) && rawAmt > 0 ? Math.round(rawAmt * 100) / 100 : null;
            const accountId = data.account_id ? String(data.account_id).trim() : null;
            const categoryId = data.category_id ? String(data.category_id).trim() : null;

            return jsonResponse({
                ok: true,
                provider: model,
                data: {
                    amount,
                    movement_date: normalizeIsoDate(data.movement_date, todayIso),
                    account_id: accountId && validAccIds.has(accountId) ? accountId : null,
                    category_id: categoryId && validCatIds.has(categoryId) ? categoryId : null,
                    contact_name: data.contact_name ? String(data.contact_name).trim().slice(0, 120) : null,
                    notes: String(data.notes || '').trim().slice(0, 260),
                    confidence_note: String(data.confidence_note || '').trim().slice(0, 220),
                },
            });
        }

        return jsonResponse({ ok: false, error: `Acción no reconocida: ${action}` }, 400);
    } catch (err: any) {
        return jsonResponse(
            {
                ok: false,
                error: err?.message || 'No se pudo completar el análisis con el Copiloto IA.',
            },
            500,
        );
    }
});
