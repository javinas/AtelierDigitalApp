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

const VALID_MATERIAL_CATEGORIES = new Set([
    'fabric',
    'lining',
    'interfacing',
    'notions',
    'trims',
    'hardware',
    'beading',
    'embroidery',
]);

const VALID_MATERIAL_UNITS = new Set(['m', 'cm', 'unit', 'pair', 'dozen', 'roll', 'pkg']);

const VALID_DRAPE_PROFILES = new Set([
    'fluid',
    'structured',
    'crisp',
    'sheer',
    'heavy',
    'stretch',
    'delicate',
]);

const VALID_DESIGN_CATEGORIES = new Set([
    'silhouette',
    'neckline',
    'sleeve',
    'fabric_drape',
    'embroidery_finish',
    'historical_archive',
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

async function discoverGeminiModels(geminiKey: string): Promise<string[]> {
    try {
        const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey)}`
        );
        if (!res.ok) return [];
        const json = (await res.json()) as {
            models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
        };
        const out: string[] = [];
        for (const m of json.models || []) {
            const name = (m.name || '').replace(/^models\//, '').trim();
            const l = name.toLowerCase();
            if (
                !name ||
                !l.includes('gemini') ||
                l.includes('embedding') ||
                l.includes('tts') ||
                l.includes('imagen') ||
                l.includes('image-generation') ||
                l.includes('-image') ||
                l.includes('aqa')
            ) {
                continue;
            }
            if ((m.supportedGenerationMethods || []).includes('generateContent')) {
                out.push(name);
            }
        }
        return out;
    } catch {
        return [];
    }
}

async function callGeminiJson(params: {
    geminiKey: string;
    systemInstruction: string;
    parts: Record<string, unknown>[];
}): Promise<{ data: Record<string, unknown>; model: string }> {
    const discovered = await discoverGeminiModels(params.geminiKey);
    const preferred = [
        'gemini-flash-latest',
        'gemini-flash-lite-latest',
        'gemini-2.0-flash',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
    ];
    const discSet = new Set(discovered);
    const models = Array.from(
        new Set([
            ...preferred.filter((m) => discSet.size === 0 || discSet.has(m)),
            ...discovered,
        ])
    ).slice(0, 5);
    const attemptLogs: string[] = [];
    const deadline = Date.now() + 45_000;

    for (const model of models) {
        const remainingMs = deadline - Date.now();
        if (remainingMs < 5_000) {
            attemptLogs.push('budget_exhausted');
            break;
        }
        const timeoutMs = Math.min(24_000, remainingMs);
        const useFastNoThink = model.includes('flash') || model.includes('latest');

        const invokeModel = async (disableThinking: boolean) => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), timeoutMs);
            try {
                const generationConfig: Record<string, unknown> = {
                    temperature: 0.25,
                    responseMimeType: 'application/json',
                };
                if (disableThinking) {
                    generationConfig.thinkingConfig = { thinkingBudget: 0 };
                }
                const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(params.geminiKey)}`;
                return await fetch(url, {
                    method: 'POST',
                    signal: controller.signal,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        systemInstruction: {
                            parts: [{ text: params.systemInstruction }],
                        },
                        contents: [{ role: 'user', parts: params.parts }],
                        generationConfig,
                    }),
                });
            } finally {
                clearTimeout(timer);
            }
        };

        try {
            let res = await invokeModel(useFastNoThink);
            if (res.status === 400 && useFastNoThink) {
                res = await invokeModel(false);
            }
            if (!res.ok) {
                attemptLogs.push(`${model}:${res.status}`);
                continue;
            }

            const payload = (await res.json()) as Record<string, unknown>;
            const candidates = Array.isArray(payload.candidates) ? payload.candidates : [];
            const firstParts = (candidates[0] as any)?.content?.parts;
            const rawText = Array.isArray(firstParts)
                ? firstParts.map((p: any) => String(p?.text || '')).join('').trim()
                : '';

            if (!rawText) {
                attemptLogs.push(`${model}:empty`);
                continue;
            }

            const parsed = JSON.parse(stripJsonFences(rawText));
            if (parsed && typeof parsed === 'object') {
                return { data: parsed as Record<string, unknown>, model };
            }
            attemptLogs.push(`${model}:parse_err`);
        } catch (err: any) {
            attemptLogs.push(`${model}:${err?.name === 'AbortError' ? 'timeout' : 'net'}`);
        }
    }

    throw new Error(
        `Gemini no respondió (${attemptLogs.join(' · ') || 'sin respuesta'}).`
    );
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

        // ----------------------------------------------------------------------
        // 4. M05 · MATERIALES / TELAS: FOTO DE FACTURA/ETIQUETA O DICTADO -> FICHA
        // ----------------------------------------------------------------------
        if (action === 'm05_parse_material') {
            const text = String(body.text || '').trim().slice(0, 1800);
            const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
            const imageMimeType = String(body.imageMimeType || 'image/jpeg').trim();

            if (!text && !imageBase64) {
                return jsonResponse(
                    { ok: false, error: 'Escribe/dicta el material o adjunta foto de la etiqueta o factura.' },
                    400,
                );
            }
            if (imageBase64.length > MAX_MEDIA_BASE64_LENGTH) {
                return jsonResponse({ ok: false, error: 'La imagen es demasiado grande.' }, 400);
            }

            const parts: Record<string, unknown>[] = [
                {
                    text: [
                        text ? `Descripción o dictado: "${text}"` : 'Analiza la foto de la etiqueta, factura o muestra textil adjunta.',
                        'Extrae los campos técnicos para registrar el material en M05 en español elegante.',
                        'Interpreta precios en Colombia ("95 mil el metro" -> unit_price_cop: 95000). No inventes precios que no aparezcan.',
                        'Devuelve EXACTAMENTE este JSON:',
                        '{ "name": "...", "category": "...", "unit": "...", "unit_price_cop": number|null, "unit_price_usd": number|null, "composition": "...", "width_cm": number|null, "weight_gsm": number|null, "drape_profile": "...|null", "color_name": "...", "color_code": "#RRGGBB|null", "care_instructions": "...", "tags": ["..."], "supplier_name": "...", "notes": "..." }',
                        `category permitida: ${Array.from(VALID_MATERIAL_CATEGORIES).join(', ')}.`,
                        `unit permitida: ${Array.from(VALID_MATERIAL_UNITS).join(', ')}.`,
                        `drape_profile permitido: ${Array.from(VALID_DRAPE_PROFILES).join(', ')} o null.`,
                    ].join('\n'),
                },
            ];

            if (imageBase64) {
                parts.push({ inlineData: { mimeType: imageMimeType, data: imageBase64 } });
            }

            const { data, model } = await callGeminiJson({
                geminiKey,
                systemInstruction:
                    'Eres especialista en textiles de alta costura y compras de taller para By Katherine Carroll. Clasificas telas, forros, pedrería y avíos con precisión técnica.',
                parts,
            });

            const cat = String(data.category || 'fabric').trim();
            const unit = String(data.unit || 'm').trim();
            const drape = data.drape_profile ? String(data.drape_profile).trim() : '';
            const rawHex = String(data.color_code || '').trim().toUpperCase();
            const cop = Number(data.unit_price_cop);
            const usd = Number(data.unit_price_usd);
            const wCm = Number(data.width_cm);
            const wGsm = Number(data.weight_gsm);
            const tags = Array.isArray(data.tags)
                ? data.tags.map((t) => String(t || '').trim()).filter(Boolean).slice(0, 8)
                : [];

            return jsonResponse({
                ok: true,
                provider: model,
                data: {
                    name: String(data.name || '').trim().slice(0, 140),
                    category: VALID_MATERIAL_CATEGORIES.has(cat) ? cat : 'fabric',
                    unit: VALID_MATERIAL_UNITS.has(unit) ? unit : 'm',
                    unit_price_cop: Number.isFinite(cop) && cop > 0 ? Math.round(cop * 100) / 100 : null,
                    unit_price_usd: Number.isFinite(usd) && usd > 0 ? Math.round(usd * 100) / 100 : null,
                    composition: String(data.composition || '').trim().slice(0, 180),
                    width_cm: Number.isFinite(wCm) && wCm > 0 && wCm <= 400 ? Math.round(wCm * 10) / 10 : null,
                    weight_gsm: Number.isFinite(wGsm) && wGsm > 0 && wGsm <= 2000 ? Math.round(wGsm) : null,
                    drape_profile: VALID_DRAPE_PROFILES.has(drape) ? drape : null,
                    color_name: String(data.color_name || '').trim().slice(0, 80),
                    color_code: /^#[0-9A-F]{6}$/.test(rawHex) ? rawHex : null,
                    care_instructions: String(data.care_instructions || '').trim().slice(0, 220),
                    tags,
                    supplier_name: String(data.supplier_name || '').trim().slice(0, 120),
                    notes: String(data.notes || '').trim().slice(0, 400),
                },
            });
        }

        // ----------------------------------------------------------------------
        // 5. M04 · DISEÑO & BIBLIOTECA VISUAL: CURADURÍA Y NARRATIVA CONCEPTUAL
        // ----------------------------------------------------------------------
        if (action === 'm04_curate_design_resource') {
            const text = String(body.text || '').trim().slice(0, 1600);
            const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
            const imageMimeType = String(body.imageMimeType || 'image/jpeg').trim();

            if (!text && !imageBase64) {
                return jsonResponse(
                    { ok: false, error: 'Describe la referencia visual o adjunta una foto/boceto.' },
                    400,
                );
            }
            if (imageBase64.length > MAX_MEDIA_BASE64_LENGTH) {
                return jsonResponse({ ok: false, error: 'La imagen es demasiado grande.' }, 400);
            }

            const parts: Record<string, unknown>[] = [
                {
                    text: [
                        text ? `Nota de la diseñadora: "${text}"` : 'Curaduría visual de referencia de alta costura adjunta.',
                        'Propón metadatos editoriales y técnicos refinados para la Biblioteca Visual M04.',
                        'Devuelve EXACTAMENTE este JSON:',
                        '{ "title": "...", "subtitle": "...", "category": "...", "description": "...", "technical_notes": "...", "tags": ["..."] }',
                        `category permitida: ${Array.from(VALID_DESIGN_CATEGORIES).join(', ')}.`,
                    ].join('\n'),
                },
            ];

            if (imageBase64) {
                parts.push({ inlineData: { mimeType: imageMimeType, data: imageBase64 } });
            }

            const { data, model } = await callGeminiJson({
                geminiKey,
                systemInstruction:
                    'Eres curadora editorial de la casa de alta costura By Katherine Carroll. Escribes descripciones poéticas pero concretas sobre siluetas, escotes, caídas textiles y bordados artesanales.',
                parts,
            });

            const cat = String(data.category || 'silhouette').trim();
            const tags = Array.isArray(data.tags)
                ? data.tags.map((t) => String(t || '').trim()).filter(Boolean).slice(0, 8)
                : [];

            return jsonResponse({
                ok: true,
                provider: model,
                data: {
                    title: String(data.title || '').trim().slice(0, 120),
                    subtitle: String(data.subtitle || 'Sello de Autor · By Katherine Carroll').trim().slice(0, 120),
                    category: VALID_DESIGN_CATEGORIES.has(cat) ? cat : 'silhouette',
                    description: String(data.description || '').trim().slice(0, 500),
                    technical_notes: String(data.technical_notes || '').trim().slice(0, 400),
                    tags,
                },
            });
        }

        // ----------------------------------------------------------------------
        // 6. M11 / M13 · DIAGNÓSTICO EJECUTIVO ACCIONABLE (SOLO MÉTRICAS AGREGADAS)
        // ----------------------------------------------------------------------
        if (action === 'executive_insight') {
            const sourceModule = body.sourceModule === 'm13' ? 'm13' : 'm11';
            const periodLabel = String(body.periodLabel || 'período actual').trim().slice(0, 80);
            const metricsJson = JSON.stringify(body.metrics || {}).slice(0, 4000);

            const { data, model } = await callGeminiJson({
                geminiKey,
                systemInstruction:
                    'Eres asesora ejecutiva de negocio y marketing digital para un atelier de alta costura en Colombia (By Katherine Carroll). Hablas en español claro, directo y accionable sin inventar cifras fuera de los datos entregados.',
                parts: [
                    {
                        text: [
                            `Módulo analizado: ${sourceModule === 'm13' ? 'M13 · Analítica Web GA4' : 'M11 · Tablero Ejecutivo del Atelier'}.`,
                            `Período: ${periodLabel}.`,
                            `Métricas agregadas reales (CERO datos personales): ${metricsJson}`,
                            'Genera un diagnóstico ejecutivo breve y práctico.',
                            'Devuelve EXACTAMENTE este JSON:',
                            '{ "headline": "frase titular de máx 16 palabras", "bullets": ["hallazgo/acción 1", "hallazgo/acción 2", "hallazgo/acción 3", "hallazgo/acción 4"], "priority_action": "acción #1 recomendada esta semana" }',
                        ].join('\n'),
                    },
                ],
            });

            const bullets = Array.isArray(data.bullets)
                ? data.bullets.map((b) => String(b || '').trim()).filter(Boolean).slice(0, 5)
                : [];

            return jsonResponse({
                ok: true,
                provider: model,
                data: {
                    headline: String(data.headline || 'Lectura ejecutiva del período').trim().slice(0, 180),
                    bullets,
                    priority_action: String(data.priority_action || '').trim().slice(0, 260),
                },
            });
        }

        // ----------------------------------------------------------------------
        // 7. M01 · CLIENTELING ANONIMIZADO: BRIEF PRE-CITA (15 SEGUNDOS)
        // ----------------------------------------------------------------------
        if (action === 'm01_client_brief') {
            const summaryPayload = JSON.stringify(body.context || {}).slice(0, 3500);
            const { data, model } = await callGeminiJson({
                geminiKey,
                systemInstruction:
                    'Eres directora de clienteling de alta costura en By Katherine Carroll. Recibes datos ANONIMIZADOS (sin nombre, correo, teléfono ni documento) y entregas un brief ejecutivo de 15 segundos para preparar la cita en el salón privado. Nunca inventes medidas ni hechos ausentes.',
                parts: [
                    {
                        text: [
                            `Contexto creativo anonimizado de la ficha M01: ${summaryPayload}`,
                            'Devuelve EXACTAMENTE este JSON en español elegante y conciso:',
                            '{ "headline": "resumen ejecutivo de 1 frase", "style_preferences": "preferencias observadas o por explorar", "preparation_tips": ["tip 1", "tip 2", "tip 3"], "follow_up_message": "saludo cordial breve para WhatsApp sin usar nombres ni datos privados" }',
                        ].join('\n'),
                    },
                ],
            });

            const tips = Array.isArray(data.preparation_tips)
                ? data.preparation_tips.map((t) => String(t || '').trim()).filter(Boolean).slice(0, 4)
                : [];

            return jsonResponse({
                ok: true,
                provider: model,
                data: {
                    headline: String(data.headline || 'Brief pre-cita listo').trim().slice(0, 200),
                    style_preferences: String(data.style_preferences || '').trim().slice(0, 320),
                    preparation_tips: tips,
                    follow_up_message: String(data.follow_up_message || '').trim().slice(0, 450),
                },
            });
        }

        // ----------------------------------------------------------------------
        // 8. M07 · FINANZAS ATELIER: PULSO DE CARTERA & RECORDATORIO DIPLOMÁTICO
        // ----------------------------------------------------------------------
        if (action === 'm07_collection_message') {
            const metricsJson = JSON.stringify(body.metrics || {}).slice(0, 2500);
            const balanceContext = String(body.balanceContext || '').trim().slice(0, 300);

            const { data, model } = await callGeminiJson({
                geminiKey,
                systemInstruction:
                    'Eres asesora financiera de lujo para By Katherine Carroll · Atelier de Autor. Redactas recordatorios de abono o saldo extremadamente respetuosos, cálidos y elegantes (cero tono de cobranza agresiva) y resúmenes claros de flujo de caja.',
                parts: [
                    {
                        text: [
                            `Métricas agregadas M07 (sin PII): ${metricsJson}`,
                            balanceContext ? `Contexto opcional del saldo: "${balanceContext}"` : '',
                            'Devuelve EXACTAMENTE este JSON:',
                            '{ "summary": "diagnóstico financiero breve en 2 frases", "whatsapp_reminder": "recordatorio cordial para WhatsApp (no uses nombres ni montos inventados)", "email_subject": "asunto formal sutil", "email_body": "correo cordial breve" }',
                        ]
                            .filter(Boolean)
                            .join('\n'),
                    },
                ],
            });

            return jsonResponse({
                ok: true,
                provider: model,
                data: {
                    summary: String(data.summary || '').trim().slice(0, 400),
                    whatsapp_reminder: String(data.whatsapp_reminder || '').trim().slice(0, 500),
                    email_subject: String(data.email_subject || '').trim().slice(0, 140),
                    email_body: String(data.email_body || '').trim().slice(0, 700),
                },
            });
        }

        // ----------------------------------------------------------------------
        // 9. M08 · AGENDA: MENSAJE ELEGANTE DE CONFIRMACIÓN / RECORDATORIO / CAMBIO
        // ----------------------------------------------------------------------
        if (action === 'm08_appointment_message') {
            const tone =
                body.tone === 'reminder' || body.tone === 'reschedule' ? body.tone : 'confirm';
            const detailsJson = JSON.stringify(body.details || {}).slice(0, 1500);

            const toneLabel =
                tone === 'reminder'
                    ? 'recordatorio cercano del día anterior'
                    : tone === 'reschedule'
                      ? 'solicitud amable de reprogramación'
                      : 'confirmación cálida de cita en el Atelier';

            const { data, model } = await callGeminiJson({
                geminiKey,
                systemInstruction:
                    'Eres concierge del Atelier By Katherine Carroll en Barranquilla. Redactas invitaciones y confirmaciones de citas breves, cálidas y de alta costura. Respeta estrictamente la fecha, hora y etiqueta de prenda entregadas.',
                parts: [
                    {
                        text: [
                            `Objetivo del mensaje: ${toneLabel}.`,
                            `Datos permitidos de la cita (sin notas internas): ${detailsJson}`,
                            'Devuelve EXACTAMENTE este JSON:',
                            '{ "subject": "asunto breve y refinado", "body": "mensaje editable cálido en español (máx 100 palabras, listo para correo o WhatsApp)" }',
                        ].join('\n'),
                    },
                ],
            });

            return jsonResponse({
                ok: true,
                provider: model,
                data: {
                    subject: String(data.subject || '').trim().slice(0, 140),
                    body: String(data.body || '').trim().slice(0, 750),
                },
            });
        }

        // ----------------------------------------------------------------------
        // 10. M09 · BANDEJA P4: BORRADOR DE RESPUESTA CORDIAL A OBSERVACIÓN
        // ----------------------------------------------------------------------
        if (action === 'm09_p4_reply_draft') {
            const topic = String(body.topic || '').trim().slice(0, 120);
            const interactionType = String(body.interactionType || '').trim().slice(0, 80);
            const clientMessage = String(body.clientMessage || '').trim().slice(0, 800);

            const { data, model } = await callGeminiJson({
                geminiKey,
                systemInstruction:
                    'Eres asistente editorial de Katherine Carroll respondiendo una observación dentro del Salón Privado VIP (Portal M09). Tono empático, sereno, elegante y breve (máx 2-3 frases). Nunca prometas fechas nuevas ni precios.',
                parts: [
                    {
                        text: [
                            `Tipo de interacción: ${interactionType || 'nota'}. Tema: ${topic || 'expediente'}.`,
                            clientMessage ? `Mensaje recibido (anonimizado): "${clientMessage}"` : 'La clienta dejó una confirmación o aprobación sin texto.',
                            'Devuelve EXACTAMENTE este JSON:',
                            '{ "reply": "respuesta cordial y breve del Atelier" }',
                        ].join('\n'),
                    },
                ],
            });

            return jsonResponse({
                ok: true,
                provider: model,
                data: {
                    reply: String(data.reply || '').trim().slice(0, 500),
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
