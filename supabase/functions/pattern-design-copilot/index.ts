// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: COPILOTO DE DISEÑO Y VISIÓN IA (M02)
// Archivo: supabase/functions/pattern-design-copilot/index.ts
// ==============================================================================
// Analiza descripciones y fotografías de prendas con Gemini Vision y genera
// figurines editoriales estilo By Katherine Carroll sin exponer claves en el
// cliente ni alterar las fórmulas determinísticas del motor CAD.
// ==============================================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers':
        'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_BASE64_LENGTH = 6_000_000;

const ALLOWED_SILHOUETTES = new Set(['straight', 'a_line', 'pencil']);
const ALLOWED_SLEEVE_TYPES = new Set(['classic', 'short', 'three_quarter', 'cap']);
const ALLOWED_NECKLINE_STYLES = new Set(['crew', 'v_neck', 'boat', 'square']);
const ALLOWED_DART_TRANSFERS = new Set(['waist', 'side_seam', 'armhole', 'french']);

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

function clampNumber(value: unknown, min: number, max: number): number | undefined {
    const num = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(num)) return undefined;
    return Math.round(Math.min(max, Math.max(min, num)));
}

function sanitizeSuggestedParameters(raw: unknown): Record<string, string | number> {
    if (!raw || typeof raw !== 'object') return {};
    const src = raw as Record<string, unknown>;
    const clean: Record<string, string | number> = {};

    if (typeof src.skirt_silhouette === 'string' && ALLOWED_SILHOUETTES.has(src.skirt_silhouette)) {
        clean.skirt_silhouette = src.skirt_silhouette;
    }
    const flare = clampNumber(src.skirt_flare_per_side_mm, 0, 150);
    if (flare !== undefined) clean.skirt_flare_per_side_mm = flare;

    const skirtLen = clampNumber(src.skirt_length_mm, 350, 1300);
    if (skirtLen !== undefined) clean.skirt_length_mm = skirtLen;

    if (typeof src.sleeve_type === 'string' && ALLOWED_SLEEVE_TYPES.has(src.sleeve_type)) {
        clean.sleeve_type = src.sleeve_type;
    }
    const sleeveLen = clampNumber(src.sleeve_length_mm, 80, 700);
    if (sleeveLen !== undefined) clean.sleeve_length_mm = sleeveLen;

    const wristOpen = clampNumber(src.sleeve_wrist_opening_mm, 140, 400);
    if (wristOpen !== undefined) clean.sleeve_wrist_opening_mm = wristOpen;

    if (typeof src.neckline_style === 'string' && ALLOWED_NECKLINE_STYLES.has(src.neckline_style)) {
        clean.neckline_style = src.neckline_style;
    }
    const neckDrop = clampNumber(src.neckline_drop_mm, 15, 160);
    if (neckDrop !== undefined) clean.neckline_drop_mm = neckDrop;

    const neckWidth = clampNumber(src.neckline_width_mm, 0, 60);
    if (neckWidth !== undefined) clean.neckline_width_mm = neckWidth;

    const waistOffset = clampNumber(src.waist_position_offset_mm, -60, 60);
    if (waistOffset !== undefined) clean.waist_position_offset_mm = waistOffset;

    if (typeof src.bust_dart_transfer === 'string' && ALLOWED_DART_TRANSFERS.has(src.bust_dart_transfer)) {
        clean.bust_dart_transfer = src.bust_dart_transfer;
    }

    return clean;
}

function stripBase64Prefix(raw: string): { base64: string; detectedMime?: string } {
    const trimmed = raw.trim();
    const match = trimmed.match(/^data:([^;]+);base64,(.+)$/i);
    if (match) {
        return { detectedMime: match[1], base64: match[2].trim() };
    }
    return { base64: trimmed };
}

async function discoverAvailableGeminiModels(geminiKey: string): Promise<{
    generateContentModels: string[];
    predictModels: string[];
}> {
    try {
        const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
                geminiKey
            )}`
        );
        if (!res.ok) {
            return { generateContentModels: [], predictModels: [] };
        }
        const json = (await res.json()) as {
            models?: Array<{
                name?: string;
                supportedGenerationMethods?: string[];
            }>;
        };
        const generateContentModels: string[] = [];
        const predictModels: string[] = [];

        for (const m of json.models || []) {
            const cleanName = (m.name || '').replace(/^models\//, '').trim();
            if (!cleanName) continue;
            const methods = m.supportedGenerationMethods || [];
            if (methods.includes('generateContent')) {
                generateContentModels.push(cleanName);
            }
            if (methods.includes('predict')) {
                predictModels.push(cleanName);
            }
        }
        return { generateContentModels, predictModels };
    } catch {
        return { generateContentModels: [], predictModels: [] };
    }
}

function sanitizeAndEncodeSvgDataUrl(rawSvg: string): string | null {
    const match = rawSvg.match(/<svg[\s\S]*<\/svg>/i);
    if (!match) return null;

    let cleanSvg = match[0].trim();
    const unsafePattern =
        /<script\b|<foreignObject\b|javascript:|on[a-z]+\s*=|(?:xlink:)?href\s*=\s*["']https?:/i;
    if (unsafePattern.test(cleanSvg)) {
        return null;
    }

    if (!/\bxmlns\s*=/i.test(cleanSvg)) {
        cleanSvg = cleanSvg.replace(
            /^<svg\b/i,
            '<svg xmlns="http://www.w3.org/2000/svg"'
        );
    }

    const bytes = new TextEncoder().encode(cleanSvg);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const base64 = btoa(binary);
    return `data:image/svg+xml;base64,${base64}`;
}

serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (req.method !== 'POST') {
        return jsonResponse({ success: false, error: 'Método no permitido.' }, 405);
    }

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
        const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
        const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';

        if (!supabaseUrl || !serviceRoleKey) {
            return jsonResponse(
                { success: false, error: 'Configuración de servidor incompleta.' },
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

        const { data: profileRow, error: profileErr } = await supabaseAdmin
            .from('profiles')
            .select('role')
            .eq('id', userData.user.id)
            .maybeSingle();

        if (profileErr || !profileRow || !['admin', 'designer'].includes(profileRow.role)) {
            return jsonResponse(
                {
                    success: false,
                    error: 'Acceso denegado: solo administración o diseñadora pueden usar el Copiloto IA.',
                },
                403
            );
        }

        const geminiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
        if (!geminiKey) {
            return jsonResponse(
                {
                    success: false,
                    code: 'GEMINI_NOT_CONFIGURED',
                    error: 'El servicio de IA aún no tiene configurada la clave GEMINI_API_KEY en Supabase Secrets.',
                },
                503
            );
        }

        let body: {
            action?: string;
            prompt?: string;
            image_base64?: string;
            image_mime_type?: string;
            garment_type?: string;
            parameters_summary_es?: string;
        } = {};

        try {
            body = await req.json();
        } catch {
            return jsonResponse({ success: false, error: 'Cuerpo JSON inválido.' }, 400);
        }

        const action = (body.action || '').trim();

        if (action === 'analyze_garment') {
            const promptText = (body.prompt || '').trim();
            const rawImage = (body.image_base64 || '').trim();

            if (!promptText && !rawImage) {
                return jsonResponse(
                    {
                        success: false,
                        error: 'Debe enviar una descripción de estilo o una fotografía de referencia.',
                    },
                    400
                );
            }

            if (rawImage.length > MAX_BASE64_LENGTH) {
                return jsonResponse(
                    {
                        success: false,
                        error: 'La imagen de referencia excede el tamaño máximo permitido.',
                    },
                    413
                );
            }

            const parts: Record<string, unknown>[] = [];
            if (rawImage) {
                const { base64, detectedMime } = stripBase64Prefix(rawImage);
                const mimeType =
                    (body.image_mime_type || '').trim() || detectedMime || 'image/jpeg';
                parts.push({
                    inline_data: {
                        mime_type: mimeType,
                        data: base64,
                    },
                });
            }

            const garmentContext = body.garment_type
                ? `Tipo de prenda base actual en estudio: ${body.garment_type}.`
                : '';

            parts.push({
                text: `${garmentContext}\nDescripción o solicitud de la diseñadora: ${
                    promptText ||
                    'Analiza la fotografía adjunta como diseñadora especialista en alta costura y traduce la prenda a parámetros estructurados de patronaje.'
                }`,
            });

            const systemPrompt = `Eres Katherine Carroll / directora creativa y patronista maestra de alta costura.
Analiza la fotografía (si existe) y la descripción en español. Responde EXCLUSIVAMENTE en JSON válido con exactamente estas 3 claves:
{
  "interpreted_description": "Descripción técnica y estilística concisa en español (2-3 frases) describiendo silueta, escote, manga, talle, largo y caídas observadas.",
  "rationale_spanish": "Explicación técnica para Katherine Carroll en español justificando los parámetros de patronaje propuestos.",
  "suggested_parameters": {
    "skirt_silhouette": "straight" | "a_line" | "pencil",
    "skirt_flare_per_side_mm": número entero 0..150,
    "skirt_length_mm": número entero 350..1300,
    "sleeve_type": "classic" | "short" | "three_quarter" | "cap",
    "sleeve_length_mm": número entero 80..700,
    "sleeve_wrist_opening_mm": número entero 140..400,
    "neckline_style": "crew" | "v_neck" | "boat" | "square",
    "neckline_drop_mm": número entero 15..160,
    "neckline_width_mm": número entero 0..60,
    "waist_position_offset_mm": número entero -60..60,
    "bust_dart_transfer": "waist" | "side_seam" | "armhole" | "french"
  }
}
Incluye en suggested_parameters solo las claves pertinentes para la prenda observada.`;

            const tryAnalyzeModel = async (model: string): Promise<Record<string, unknown> | null> => {
                const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
                    geminiKey
                )}`;

                const geminiRes = await fetch(geminiUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        systemInstruction: { parts: [{ text: systemPrompt }] },
                        contents: [{ role: 'user', parts }],
                        generationConfig: {
                            responseMimeType: 'application/json',
                            temperature: 0.2,
                        },
                    }),
                });

                const payload = (await geminiRes.json()) as Record<string, unknown>;
                if (geminiRes.ok) {
                    return payload;
                }
                const errObj = payload?.error as { message?: string } | undefined;
                if (errObj?.message) {
                    lastAnalyzeError = errObj.message;
                }
                return null;
            };

            const primaryAnalyzeModels = ['gemini-3.8-flash', 'gemini-2.5-flash'];
            let geminiJson: Record<string, unknown> | null = null;
            let lastAnalyzeError =
                'No fue posible analizar la prenda con Gemini en este momento.';

            for (const model of primaryAnalyzeModels) {
                geminiJson = await tryAnalyzeModel(model);
                if (geminiJson) break;
            }

            if (!geminiJson) {
                const { generateContentModels } = await discoverAvailableGeminiModels(geminiKey);
                const dynamicFlash = generateContentModels.filter(
                    (m) =>
                        m.includes('gemini') &&
                        m.includes('flash') &&
                        !m.includes('image') &&
                        !m.includes('tts') &&
                        !m.includes('audio') &&
                        !m.includes('embedding') &&
                        !m.includes('live') &&
                        !primaryAnalyzeModels.includes(m)
                );
                for (const model of dynamicFlash) {
                    geminiJson = await tryAnalyzeModel(model);
                    if (geminiJson) break;
                }
            }

            if (!geminiJson) {
                return jsonResponse(
                    {
                        success: false,
                        error: lastAnalyzeError,
                    },
                    502
                );
            }

            const candidates = geminiJson.candidates as
                | Array<{ content?: { parts?: Array<{ text?: string }> } }>
                | undefined;
            const rawText =
                candidates?.[0]?.content?.parts
                    ?.map((p) => p.text || '')
                    .join('')
                    .trim() || '{}';

            let parsed: Record<string, unknown> = {};
            try {
                parsed = JSON.parse(rawText);
            } catch {
                const jsonMatch = rawText.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    parsed = JSON.parse(jsonMatch[0]);
                }
            }

            const sanitizedParams = sanitizeSuggestedParameters(parsed.suggested_parameters);
            const interpretedDescription =
                typeof parsed.interpreted_description === 'string' &&
                parsed.interpreted_description.trim()
                    ? parsed.interpreted_description.trim()
                    : promptText;
            const rationaleSpanish =
                typeof parsed.rationale_spanish === 'string' && parsed.rationale_spanish.trim()
                    ? parsed.rationale_spanish.trim()
                    : 'Propuesta sartorial estructurada lista para validación en el motor paramétrico.';

            return jsonResponse({
                success: true,
                interpreted_description: interpretedDescription,
                rationale_spanish: rationaleSpanish,
                suggested_parameters: sanitizedParams,
            });
        }

        if (action === 'generate_figurin') {
            const promptText = (body.prompt || '').trim();
            const summaryText = (body.parameters_summary_es || '').trim();

            if (!promptText && !summaryText) {
                return jsonResponse(
                    {
                        success: false,
                        error: 'Describe primero el estilo o genera una propuesta antes de ilustrar el figurín.',
                    },
                    400
                );
            }

            const figurinPrompt = `Create an original haute couture fashion illustration (figurín de alta costura de cuerpo entero) in the signature editorial atelier style of By Katherine Carroll.
Garment concept: ${promptText}
${summaryText ? `Technical tailoring details: ${summaryText}` : ''}
Visual style rules:
- Archival warm ivory paper background (#FAF8F4), luminous soft atelier lighting.
- Refined graphite and watercolor fashion croquis strokes with subtle champagne gold (#C5A880) and deep atelier black (#171411) accents.
- Full-length standing silhouette clearly showing neckline, sleeve proportion, waist placement, and skirt drape.
- Strictly NO text, NO labels, NO letters, NO signatures, and NO watermarks anywhere in the image.`;

            const { generateContentModels, predictModels } =
                await discoverAvailableGeminiModels(geminiKey);

            const discoveredImageGen = generateContentModels.filter(
                (m) => m.includes('gemini') && m.includes('image')
            );
            const fallbackImageCandidates = [
                'gemini-3.8-flash-image',
                'gemini-2.5-flash-image',
                'gemini-2.5-flash-image-preview',
            ];
            const imageModels = Array.from(
                new Set([...discoveredImageGen, ...fallbackImageCandidates])
            );

            let foundDataUrl: string | null = null;
            let lastImageError =
                'No fue posible generar el figurín editorial con Gemini.';

            for (const model of imageModels) {
                const geminiImgUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
                    geminiKey
                )}`;

                const imgRes = await fetch(geminiImgUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ role: 'user', parts: [{ text: figurinPrompt }] }],
                        generationConfig: {
                            responseModalities: ['IMAGE', 'TEXT'],
                        },
                    }),
                });

                const imgJson = await imgRes.json();
                if (!imgRes.ok) {
                    if (imgJson?.error?.message) {
                        lastImageError = imgJson.error.message;
                    }
                    continue;
                }

                const candidateParts: Array<{
                    inlineData?: { mimeType?: string; data?: string };
                    inline_data?: { mime_type?: string; data?: string };
                }> = imgJson?.candidates?.[0]?.content?.parts || [];

                for (const part of candidateParts) {
                    const inline = part.inlineData || part.inline_data;
                    if (inline && inline.data) {
                        const mime =
                            (inline as { mimeType?: string }).mimeType ||
                            (inline as { mime_type?: string }).mime_type ||
                            'image/png';
                        foundDataUrl = `data:${mime};base64,${inline.data}`;
                        break;
                    }
                }

                if (foundDataUrl) {
                    break;
                }
                lastImageError = 'Gemini no devolvió una imagen válida para el figurín.';
            }

            if (!foundDataUrl) {
                const imagenModels = predictModels.filter((m) => m.includes('imagen'));
                for (const model of imagenModels) {
                    const predictUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${encodeURIComponent(
                        geminiKey
                    )}`;
                    const predRes = await fetch(predictUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            instances: [{ prompt: figurinPrompt }],
                            parameters: { sampleCount: 1 },
                        }),
                    });
                    const predJson = await predRes.json();
                    if (!predRes.ok) {
                        if (predJson?.error?.message) {
                            lastImageError = predJson.error.message;
                        }
                        continue;
                    }
                    const pred = predJson?.predictions?.[0] as
                        | { bytesBase64Encoded?: string; mimeType?: string }
                        | undefined;
                    if (pred?.bytesBase64Encoded) {
                        foundDataUrl = `data:${pred.mimeType || 'image/png'};base64,${pred.bytesBase64Encoded}`;
                        break;
                    }
                }
            }

            if (!foundDataUrl) {
                const textSvgCandidates = Array.from(
                    new Set([
                        'gemini-3.8-flash',
                        ...generateContentModels.filter(
                            (m) =>
                                m.includes('gemini') &&
                                m.includes('flash') &&
                                !m.includes('image') &&
                                !m.includes('tts') &&
                                !m.includes('audio') &&
                                !m.includes('embedding') &&
                                !m.includes('live')
                        ),
                    ])
                );

                const svgCroquisPrompt = `You are a master haute couture fashion illustrator at By Katherine Carroll Atelier.
Draw a refined full-body haute couture fashion illustration (figurín editorial) as a single clean SVG.
Garment concept: ${promptText}
${summaryText ? `Technical tailoring parameters (must match accurately): ${summaryText}` : ''}

Strict SVG requirements:
1. Output ONLY valid SVG markup starting with <svg viewBox="0 0 400 620" xmlns="http://www.w3.org/2000/svg"> and ending with </svg>. No markdown fences, no commentary.
2. First element: <rect width="400" height="620" fill="#FAF8F4"/> for warm archival ivory paper.
3. Draw an elegant full-length fashion croquis silhouette (head oval, neck, shoulders, bodice, waist, hips, arms, legs, garment draping) using refined paths, Bezier curves, and layered fills in atelier ink (#171411), soft ivory cream (#EFE6D8), warm champagne gold (#C5A880), and subtle taupe shading (#8A7E72).
4. Accurately depict the specified neckline, sleeve style/length, waist placement, darts/seams, and skirt volume/drape.
5. Strictly NO <text>, NO letters, NO numbers, NO <script>, NO external URLs.`;

                for (const model of textSvgCandidates) {
                    const svgUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
                        geminiKey
                    )}`;
                    const svgRes = await fetch(svgUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            contents: [{ role: 'user', parts: [{ text: svgCroquisPrompt }] }],
                            generationConfig: {
                                temperature: 0.35,
                            },
                        }),
                    });

                    const svgJson = await svgRes.json();
                    if (!svgRes.ok) {
                        if (svgJson?.error?.message) {
                            lastImageError = svgJson.error.message;
                        }
                        continue;
                    }

                    const rawSvgText =
                        (
                            svgJson?.candidates?.[0]?.content?.parts as
                                | Array<{ text?: string }>
                                | undefined
                        )
                            ?.map((p) => p.text || '')
                            .join('') || '';

                    const encodedSvg = sanitizeAndEncodeSvgDataUrl(rawSvgText);
                    if (encodedSvg) {
                        return jsonResponse({
                            success: true,
                            image_data_url: encodedSvg,
                            render_mode: 'editorial_svg',
                        });
                    }
                }
            }

            if (!foundDataUrl) {
                return jsonResponse(
                    {
                        success: false,
                        error: lastImageError,
                    },
                    502
                );
            }

            return jsonResponse({
                success: true,
                image_data_url: foundDataUrl,
                render_mode: 'raster',
            });
        }

        return jsonResponse(
            { success: false, error: `Acción no soportada: ${action}` },
            400
        );
    } catch (err) {
        return jsonResponse(
            {
                success: false,
                error: err instanceof Error ? err.message : 'Error interno inesperado.',
            },
            500
        );
    }
});
