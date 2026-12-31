// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: COPILOTO IA & TRADUCCIÓN ES→EN (THE JOURNAL)
// Archivo: supabase/functions/editorial-ai-copilot/index.ts
// ==============================================================================
// Acciones autorizadas exclusivamente para roles 'admin' y 'designer':
//   1. translate_fields: traduce campos vacíos ES → EN con tono editorial de lujo.
//   2. generate_event_draft: genera/complementa todos los campos bilingües de un
//      evento sin inventar fechas, horas ni direcciones.
//   3. generate_post_draft: genera/complementa todos los campos bilingües de una
//      noticia o artículo de prensa (siempre en borrador).
//   4. suggest_source_config: sugiere configuración de fuente oficial RSS/Atom/WP.
//   5. prioritize_feed_items: ordena novedades externas por relevancia para la marca.
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const VALID_CATEGORIES = [
    'runway_events',
    'press_interviews',
    'collections_launches',
    'backstage_experiences',
    'awards_trajectory',
    'vip_privileges',
];

const VALID_EVENT_STATUSES = [
    'upcoming',
    'preparing',
    'live',
    'completed',
    'gallery_published',
    'press_coverage',
];
const VALID_SOURCE_TYPES = ['rss', 'atom', 'wp_json'];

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

function slugify(raw: string): string {
    const clean = (raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/-+/g, '-')
        .slice(0, 100);
    return clean.length >= 3 ? clean : `editorial-${Date.now().toString(36)}`;
}

function extractJsonObject(text: string): Record<string, unknown> | null {
    if (!text) return null;
    const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return parsed as Record<string, unknown>;
        }
    } catch {
        const firstBrace = trimmed.indexOf('{');
        const lastBrace = trimmed.lastIndexOf('}');
        if (firstBrace >= 0 && lastBrace > firstBrace) {
            try {
                const parsed = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    return parsed as Record<string, unknown>;
                }
            } catch {
                return null;
            }
        }
    }
    return null;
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

async function callGeminiJson(prompt: string, systemInstruction: string): Promise<{
    data: Record<string, unknown> | null;
    provider: string;
}> {
    const geminiKey = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();
    if (!geminiKey) {
        return { data: null, provider: 'fallback_no_key' };
    }

    const discovered = await discoverGeminiModels(geminiKey);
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
                    temperature: 0.35,
                    responseMimeType: 'application/json',
                };
                if (disableThinking) {
                    generationConfig.thinkingConfig = { thinkingBudget: 0 };
                }
                return await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
                    {
                        method: 'POST',
                        signal: controller.signal,
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            system_instruction: { parts: [{ text: systemInstruction }] },
                            contents: [{ role: 'user', parts: [{ text: prompt }] }],
                            generationConfig,
                        }),
                    },
                );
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
            const payload = await res.json();
            const rawText =
                payload?.candidates?.[0]?.content?.parts
                    ?.map((p: { text?: string }) => p?.text || '')
                    .join('') || '';
            const parsed = extractJsonObject(rawText);
            if (!parsed) {
                attemptLogs.push(`${model}:parse_err`);
                continue;
            }
            return { data: parsed, provider: model };
        } catch (err: any) {
            attemptLogs.push(`${model}:${err?.name === 'AbortError' ? 'timeout' : 'net'}`);
        }
    }

    return { data: null, provider: `fallback_${attemptLogs.join('_') || 'network'}` };
}

const SYSTEM_PROMPT = `Eres el editor jefe bilingüe (español/inglés) de "The Journal" para la casa de diseño de autor "By Katherine Carroll" (Barranquilla, Colombia; Villa Carolina; Runway 7 NYFW; Made in Colombia).
Reglas estrictas:
- Responde SIEMPRE un único objeto JSON válido, sin texto adicional.
- Usa un tono editorial refinado de diseño de autor ("diseño de autor / confección a medida" en español; "bespoke design / signature atelier" en inglés; evita usar "alta costura" / "couture house").
- Conserva nombres propios exactos: By Katherine Carroll, Katherine Carroll, Barranquilla, Villa Carolina, Runway 7, NYFW, Made in Colombia, Atelier Digital, The Journal.
- Nunca inventes fechas, horarios, direcciones, precios ni enlaces que no estén en el texto del usuario.`;

function buildHeuristicEventDraft(prompt: string, current: Record<string, unknown>) {
    const baseTitle =
        String(current.title_es || '').trim() ||
        prompt.trim().split(/[.!?\n]/)[0].slice(0, 90) ||
        'Evento Editorial By Katherine Carroll';
    const summaryEs =
        String(current.summary_es || '').trim() ||
        prompt.trim().slice(0, 240) ||
        `Encuentro de alta costura y presentación autoral de ${baseTitle}.`;
    const contentEs =
        String(current.content_es || '').trim() ||
        `${prompt.trim()}\n\nUna propuesta concebida desde el atelier de By Katherine Carroll en Barranquilla, celebrando el oficio artesanal, las siluetas a medida y la identidad del Caribe colombiano.`;
    return {
        title_es: baseTitle,
        title_en: String(current.title_en || '').trim() || baseTitle,
        subtitle_es: String(current.subtitle_es || '').trim() || 'Alta Costura & Presentación de Autor',
        subtitle_en: String(current.subtitle_en || '').trim() || 'Haute Couture & Signature Presentation',
        summary_es: summaryEs,
        summary_en: String(current.summary_en || '').trim() || summaryEs,
        content_es: contentEs,
        content_en: String(current.content_en || '').trim() || contentEs,
        cta_label_es: String(current.cta_label_es || '').trim() || 'Ver detalles del evento',
        cta_label_en: String(current.cta_label_en || '').trim() || 'View event details',
        category: VALID_CATEGORIES.includes(String(current.category)) ? current.category : 'runway_events',
        event_status: VALID_EVENT_STATUSES.includes(String(current.event_status))
            ? current.event_status
            : 'upcoming',
        hero_image_alt_es: `Imagen editorial de ${baseTitle} — By Katherine Carroll`,
        hero_image_alt_en: `Editorial image of ${baseTitle} — By Katherine Carroll`,
        seo_title_es: `${baseTitle} | By Katherine Carroll`,
        seo_title_en: `${baseTitle} | By Katherine Carroll`,
        seo_description_es: summaryEs.slice(0, 155),
        seo_description_en: summaryEs.slice(0, 155),
        slug: String(current.slug || '').trim() || slugify(baseTitle),
    };
}

function buildHeuristicPostDraft(
    prompt: string,
    current: Record<string, unknown>,
    sourceName?: string,
) {
    const baseTitle =
        String(current.title_es || '').trim() ||
        prompt.trim().split(/[.!?\n]/)[0].slice(0, 100) ||
        'Nota Editorial By Katherine Carroll';
    const summaryEs =
        String(current.summary_es || '').trim() ||
        prompt.trim().slice(0, 240) ||
        `Crónica editorial sobre ${baseTitle}.`;
    const contentEs =
        String(current.content_es || '').trim() ||
        `${prompt.trim()}\n\n${sourceName ? `Fuente de referencia: ${sourceName}.` : ''}`.trim();
    return {
        title_es: baseTitle,
        title_en: String(current.title_en || '').trim() || baseTitle,
        summary_es: summaryEs,
        summary_en: String(current.summary_en || '').trim() || summaryEs,
        content_es: contentEs,
        content_en: String(current.content_en || '').trim() || contentEs,
        category: VALID_CATEGORIES.includes(String(current.category)) ? current.category : 'press_interviews',
        cover_image_alt_es: `Portada de ${baseTitle} — The Journal By Katherine Carroll`,
        cover_image_alt_en: `Cover image of ${baseTitle} — The Journal By Katherine Carroll`,
        seo_title_es: `${baseTitle} | The Journal`,
        seo_title_en: `${baseTitle} | The Journal`,
        seo_description_es: summaryEs.slice(0, 155),
        seo_description_en: summaryEs.slice(0, 155),
        slug: String(current.slug || '').trim() || slugify(baseTitle),
    };
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: CORS_HEADERS });
    }
    if (req.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Método no permitido.' }, 405);
    }

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
        return jsonResponse({ ok: false, error: 'Autenticación requerida.' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
        return jsonResponse({ ok: false, error: 'Sesión inválida o expirada.' }, 401);
    }

    const { data: profileRow, error: profileErr } = await userClient
        .from('profiles')
        .select('role')
        .eq('id', userData.user.id)
        .maybeSingle();

    if (profileErr || !profileRow || !['admin', 'designer'].includes(profileRow.role)) {
        return jsonResponse(
            { ok: false, error: 'Acceso restringido a Diseñadora o Administración.' },
            403,
        );
    }

    try {
        const body = await req.json();
        const action = String(body?.action || '').trim();

        // 1. TRADUCCIÓN ES → EN DE CAMPOS VACÍOS
        if (action === 'translate_fields') {
            const fields = (body?.fields && typeof body.fields === 'object' ? body.fields : {}) as Record<
                string,
                string
            >;
            const entries = Object.entries(fields).filter(
                ([, v]) => typeof v === 'string' && v.trim().length > 0,
            );
            if (entries.length === 0) {
                return jsonResponse({
                    ok: true,
                    usedAI: false,
                    provider: 'noop',
                    translations: {},
                });
            }

            const prompt = `Traduce al inglés editorial de alta costura cada valor del siguiente objeto JSON de español a inglés. Mantén EXACTAMENTE las mismas claves JSON, saltos de línea y nombres propios:\n${JSON.stringify(Object.fromEntries(entries))}`;
            const { data, provider } = await callGeminiJson(prompt, SYSTEM_PROMPT);

            const translations: Record<string, string> = {};
            for (const [key, val] of entries) {
                const candidate = data?.[key];
                translations[key] =
                    typeof candidate === 'string' && candidate.trim().length > 0
                        ? candidate.trim()
                        : val;
            }

            return jsonResponse({
                ok: true,
                usedAI: Boolean(data),
                provider,
                translations,
            });
        }

        // 2. COPILOTO IA PARA EVENTOS
        if (action === 'generate_event_draft') {
            const userPrompt = String(body?.prompt || '').trim();
            const current = (body?.current && typeof body.current === 'object' ? body.current : {}) as Record<
                string,
                unknown
            >;
            if (!userPrompt && !String(current.title_es || '').trim()) {
                return jsonResponse(
                    { ok: false, error: 'Escribe una idea o título en español para generar el borrador.' },
                    400,
                );
            }

            const prompt = `Con base en esta información del evento (no inventes fechas, horas ni direcciones):\nIDEA: "${userPrompt}"\nBORRADOR ACTUAL: ${JSON.stringify(current)}\n\nGenera un objeto JSON con exactamente estas claves:\n{\n  "title_es": "...", "title_en": "...",\n  "subtitle_es": "...", "subtitle_en": "...",\n  "summary_es": "... (máx 240 chars)", "summary_en": "... (máx 240 chars)",\n  "content_es": "... (2 a 3 párrafos editoriales)", "content_en": "... (traducción editorial fiel)",\n  "cta_label_es": "...", "cta_label_en": "...",\n  "category": "uno de ${VALID_CATEGORIES.join('|')}",\n  "event_status": "uno de ${VALID_EVENT_STATUSES.join('|')}",\n  "hero_image_alt_es": "...", "hero_image_alt_en": "...",\n  "seo_title_es": "... (<=65 chars)", "seo_title_en": "... (<=65 chars)",\n  "seo_description_es": "... (<=155 chars)", "seo_description_en": "... (<=155 chars)",\n  "slug": "slug-en-minusculas-con-guiones"\n}`;

            const { data, provider } = await callGeminiJson(prompt, SYSTEM_PROMPT);
            const fallback = buildHeuristicEventDraft(userPrompt, current);
            const merged = {
                ...fallback,
                ...(data || {}),
                category: VALID_CATEGORIES.includes(String(data?.category))
                    ? String(data?.category)
                    : fallback.category,
                event_status: VALID_EVENT_STATUSES.includes(String(data?.event_status))
                    ? String(data?.event_status)
                    : fallback.event_status,
                slug: slugify(String(data?.slug || data?.title_es || fallback.slug)),
            };

            return jsonResponse({ ok: true, usedAI: Boolean(data), provider, draft: merged });
        }

        // 3. COPILOTO IA PARA NOTICIAS Y PRENSA
        if (action === 'generate_post_draft') {
            const userPrompt = String(body?.prompt || '').trim();
            const sourceName = String(body?.sourceName || '').trim();
            const sourceUrl = String(body?.sourceUrl || '').trim();
            const current = (body?.current && typeof body.current === 'object' ? body.current : {}) as Record<
                string,
                unknown
            >;
            if (!userPrompt && !String(current.title_es || '').trim()) {
                return jsonResponse(
                    { ok: false, error: 'Escribe una idea, nota o título para generar la publicación.' },
                    400,
                );
            }

            const prompt = `Con base en esta información de noticia/prensa (mantén borrador, no inventes citas ni datos verificables):\nIDEA/TEXTO: "${userPrompt}"\nFUENTE: "${sourceName}" (${sourceUrl})\nBORRADOR ACTUAL: ${JSON.stringify(current)}\n\nGenera un objeto JSON con exactamente estas claves:\n{\n  "title_es": "...", "title_en": "...",\n  "summary_es": "... (máx 260 chars)", "summary_en": "... (máx 260 chars)",\n  "content_es": "... (2 a 4 párrafos editoriales)", "content_en": "... (traducción editorial fiel)",\n  "category": "uno de ${VALID_CATEGORIES.join('|')}",\n  "cover_image_alt_es": "...", "cover_image_alt_en": "...",\n  "seo_title_es": "... (<=65 chars)", "seo_title_en": "... (<=65 chars)",\n  "seo_description_es": "... (<=155 chars)", "seo_description_en": "... (<=155 chars)",\n  "slug": "slug-en-minusculas-con-guiones"\n}`;

            const { data, provider } = await callGeminiJson(prompt, SYSTEM_PROMPT);
            const fallback = buildHeuristicPostDraft(userPrompt, current, sourceName);
            const merged = {
                ...fallback,
                ...(data || {}),
                category: VALID_CATEGORIES.includes(String(data?.category))
                    ? String(data?.category)
                    : fallback.category,
                slug: slugify(String(data?.slug || data?.title_es || fallback.slug)),
            };

            return jsonResponse({ ok: true, usedAI: Boolean(data), provider, draft: merged });
        }

        // 4. COPILOTO IA PARA CONFIGURAR FUENTES OFICIALES
        if (action === 'suggest_source_config') {
            const userPrompt = String(body?.prompt || '').trim();
            const feedUrl = String(body?.feedUrl || '').trim();
            if (!userPrompt && !feedUrl) {
                return jsonResponse(
                    { ok: false, error: 'Describe la fuente oficial o pega una URL HTTPS.' },
                    400,
                );
            }

            const prompt = `Sugiere la configuración óptima para una fuente editorial oficial en The Journal de By Katherine Carroll.\nDESCRIPCIÓN: "${userPrompt}"\nURL: "${feedUrl}"\n\nDevuelve JSON con estas claves exactas:\n{\n  "name": "Nombre oficial breve",\n  "source_type": "uno de ${VALID_SOURCE_TYPES.join('|')}",\n  "official_site_url": "https://...",\n  "keyword_filter": "palabras clave separadas por coma si aplica",\n  "description": "Propósito editorial en español"\n}`;

            const { data, provider } = await callGeminiJson(prompt, SYSTEM_PROMPT);
            let hostFallback = 'Fuente Editorial Oficial';
            let originFallback = feedUrl;
            try {
                if (feedUrl) {
                    const u = new URL(feedUrl);
                    hostFallback = u.hostname.replace(/^www\./, '');
                    originFallback = `${u.protocol}//${u.host}`;
                }
            } catch {
                // ignorar
            }

            const suggested = {
                name: String(data?.name || userPrompt.slice(0, 60) || hostFallback),
                source_type: VALID_SOURCE_TYPES.includes(String(data?.source_type))
                    ? String(data?.source_type)
                    : feedUrl.includes('wp-json')
                      ? 'wp_json'
                      : feedUrl.includes('atom')
                        ? 'atom'
                        : 'rss',
                official_site_url: String(data?.official_site_url || originFallback || ''),
                keyword_filter: String(
                    data?.keyword_filter || 'Katherine Carroll, Runway 7, Barranquilla',
                ),
                description: String(
                    data?.description ||
                        `Fuente oficial de prensa y actualizaciones vinculada a ${hostFallback}.`,
                ),
            };

            return jsonResponse({ ok: true, usedAI: Boolean(data), provider, suggestion: suggested });
        }

        // 5. PRIORIZACIÓN DE NOVEDADES DE FUENTES
        if (action === 'prioritize_feed_items') {
            const items = Array.isArray(body?.items) ? body.items.slice(0, 25) : [];
            const keywords = String(body?.keywords || 'Katherine Carroll, Runway 7, Colombia, moda, couture');
            if (items.length === 0) {
                return jsonResponse({ ok: true, usedAI: false, provider: 'noop', ranked: [] });
            }

            const prompt = `Evalúa la relevancia de estas noticias para la diseñadora colombiana de alta costura Katherine Carroll (palabras clave: ${keywords}):\n${JSON.stringify(items.map((it: { title?: string; summary?: string }, idx: number) => ({ index: idx, title: it.title, summary: it.summary })))}\n\nDevuelve JSON:\n{ "ranked": [ { "index": 0, "score": 0-100, "reason": "motivo breve en español" } ] }`;

            const { data, provider } = await callGeminiJson(prompt, SYSTEM_PROMPT);
            const ranked = Array.isArray(data?.ranked)
                ? data!.ranked
                : items.map((it: { title?: string; summary?: string }, idx: number) => {
                      const text = `${it.title || ''} ${it.summary || ''}`.toLowerCase();
                      const score = text.includes('katherine') || text.includes('carroll')
                          ? 95
                          : text.includes('runway') || text.includes('colombia')
                            ? 75
                            : 40;
                      return {
                          index: idx,
                          score,
                          reason:
                              score >= 75
                                  ? 'Alta afinidad con la marca o pasarela.'
                                  : 'Relevancia general del sector.',
                      };
                  });

            return jsonResponse({ ok: true, usedAI: Boolean(data), provider, ranked });
        }

        return jsonResponse({ ok: false, error: 'Acción no soportada.' }, 400);
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error procesando solicitud IA.';
        return jsonResponse({ ok: false, error: message }, 500);
    }
});
