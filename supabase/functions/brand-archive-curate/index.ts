// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: MÉTODO 3B WEBSITE + CURADURÍA IA ARCHIVO
// Archivo: supabase/functions/brand-archive-curate/index.ts
// ==============================================================================
// Acciones autorizadas para 'admin' y 'designer':
//   1. scan_official_website: inspecciona páginas públicas autorizadas del
//      sitio oficial https://www.bykatherinecarroll.com (respetando allowlist,
//      timeout 10s y trazabilidad completa de URL de origen, sin scraping
//      de terceros ni cuentas privadas).
//   2. analyze_archive_entry: asiste con IA (GEMINI_API_KEY en servidor o
//      heurística determinística si no está configurada) para proponer título,
//      categoría, concepto, paleta, silueta, colección y descripción editorial
//      SIN inventar fechas ni sobrescribir el caption original.
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ALLOWED_OFFICIAL_HOSTS = new Set([
    'bykatherinecarroll.com',
    'www.bykatherinecarroll.com',
]);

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

function decodeHtml(input: string): string {
    return input
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

function extractMeta(html: string, key: string): string {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`, 'i');
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`, 'i');
    const m = html.match(re1) || html.match(re2);
    return m?.[1] ? decodeHtml(m[1]) : '';
}

function extractTitleTag(html: string): string {
    const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    return m?.[1] ? decodeHtml(m[1]) : '';
}

function extractImagesFromHtml(html: string, baseUrl: string): string[] {
    const urls = new Set<string>();
    const ogImg = extractMeta(html, 'og:image');
    if (ogImg) {
        try {
            urls.add(new URL(ogImg, baseUrl).toString());
        } catch {
            // ignorar URL inválida
        }
    }
    const imgMatches = html.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi);
    for (const m of imgMatches) {
        try {
            const abs = new URL(m[1], baseUrl).toString();
            if (abs.startsWith('https://') && !abs.includes('favicon') && !abs.includes('icon')) {
                urls.add(abs);
            }
        } catch {
            // ignorar
        }
        if (urls.size >= 8) break;
    }
    return Array.from(urls);
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
    const trimmed = (rawText || '').trim();
    if (!trimmed) return null;
    const fenced = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try {
        const parsed = JSON.parse(fenced);
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
        const start = fenced.indexOf('{');
        const end = fenced.lastIndexOf('}');
        if (start >= 0 && end > start) {
            try {
                const parsed = JSON.parse(fenced.slice(start, end + 1));
                return parsed && typeof parsed === 'object'
                    ? (parsed as Record<string, unknown>)
                    : null;
            } catch {
                return null;
            }
        }
        return null;
    }
}

function uint8ToBase64(bytes: Uint8Array): string {
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
        const slice = bytes.subarray(i, i + chunkSize);
        binary += String.fromCharCode(...slice);
    }
    return btoa(binary);
}

async function fetchImageAsInlinePart(imageUrl?: string | null): Promise<{
    mimeType: string;
    base64: string;
} | null> {
    if (!imageUrl || typeof imageUrl !== 'string') return null;
    const trimmed = imageUrl.trim();
    if (!trimmed.startsWith('https://')) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
        const res = await fetch(trimmed, { signal: controller.signal });
        if (!res.ok) return null;
        const contentType = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
        if (!contentType.startsWith('image/')) return null;
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength === 0 || buffer.byteLength > 5_242_880) return null;
        return {
            mimeType: contentType === 'image/jpg' ? 'image/jpeg' : contentType,
            base64: uint8ToBase64(new Uint8Array(buffer)),
        };
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

function buildHeuristicSuggestion(
    entry: {
        title?: string;
        originalCaption?: string;
        editorialDescription?: string;
        collectionName?: string;
        archiveYear?: number | null;
    },
    providerLabel = 'Heurística Atelier Local'
) {
    const corpus = `${entry.title || ''} ${entry.originalCaption || ''} ${entry.editorialDescription || ''}`.toLowerCase();

    let suggestedCategory = 'Alta Costura';
    if (corpus.includes('novia') || corpus.includes('bridal') || corpus.includes('boda')) {
        suggestedCategory = 'Novias & Ceremonia';
    } else if (corpus.includes('carnaval') || corpus.includes('comparsa') || corpus.includes('coronaci')) {
        suggestedCategory = 'Carnaval & Fantasía';
    } else if (corpus.includes('gala') || corpus.includes('runway') || corpus.includes('alfombra')) {
        suggestedCategory = 'Gala & Pasarela';
    } else if (corpus.includes('sastre') || corpus.includes('blazer') || corpus.includes('chaqueta')) {
        suggestedCategory = 'Sastrería de Autor';
    } else if (corpus.includes('niña') || corpus.includes('infantil') || corpus.includes('princesa')) {
        suggestedCategory = 'Infantil de Ocasión';
    }

    const detectedColors: string[] = [];
    for (const [kw, label] of [
        ['marfil', 'Marfil'],
        ['ivory', 'Marfil'],
        ['blanco', 'Blanco'],
        ['dorado', 'Dorado'],
        ['oro', 'Oro Viejo'],
        ['negro', 'Obsidiana'],
        ['rojo', 'Carmesí'],
        ['esmeralda', 'Esmeralda'],
        ['azul', 'Azul Noche'],
        ['champ', 'Champán'],
        ['rosa', 'Rosa Palo'],
    ]) {
        if (corpus.includes(kw) && !detectedColors.includes(label)) {
            detectedColors.push(label);
        }
    }

    let suggestedSilhouette = 'Silueta estructurada a medida';
    if (corpus.includes('sirena')) suggestedSilhouette = 'Corte Sirena Escultural';
    else if (corpus.includes('princesa') || corpus.includes('evas')) suggestedSilhouette = 'Corte Princesa / Evasé';
    else if (corpus.includes('corset') || corpus.includes('corpi')) suggestedSilhouette = 'Corsetería de Alta Costura';
    else if (corpus.includes('drapead')) suggestedSilhouette = 'Columna Drapeada';

    const finalColors = detectedColors.length > 0 ? detectedColors : ['Champán', 'Marfil'];
    const baseConcept = entry.collectionName
        ? `Pieza perteneciente a la línea ${entry.collectionName}.`
        : 'Propuesta autoral confeccionada bajo patronaje artesanal By Katherine Carroll.';
    const fallbackEditorial = entry.originalCaption
        ? `${entry.originalCaption.slice(0, 260).trim()}${entry.originalCaption.length > 260 ? '...' : ''}`
        : `Pieza de archivo histórico categorizada en ${suggestedCategory} (${suggestedSilhouette.toLowerCase()}), en paleta ${finalColors.join(', ').toLowerCase()}. ${baseConcept}`;

    return {
        suggested_title: entry.title?.trim() || null,
        suggested_design_name: entry.title?.trim() || null,
        suggested_category: suggestedCategory,
        suggested_concept: baseConcept,
        suggested_colors: finalColors,
        suggested_silhouette: suggestedSilhouette,
        suggested_collection: entry.collectionName || null,
        suggested_editorial_description: fallbackEditorial,
        suggested_tags: [
            suggestedCategory.toLowerCase().split('&')[0].trim(),
            'archivo-historico',
            'by-katherine-carroll',
        ].filter(Boolean),
        suggested_era_group: entry.archiveYear ? `Etapa ${entry.archiveYear}` : null,
        rationale:
            'Propuesta generada con reglas sartoriales sobre la evidencia disponible sin inventar fechas ni alterar el texto original.',
        provider: providerLabel,
    };
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: CORS_HEADERS });
    }
    if (req.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Método no permitido' }, 405);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const authHeader = req.headers.get('Authorization') || '';

    if (!authHeader.startsWith('Bearer ')) {
        return jsonResponse({ ok: false, error: 'Autenticación requerida.' }, 401);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
        return jsonResponse({ ok: false, error: 'Sesión inválida o expirada.' }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey || supabaseAnonKey, {
        global: { headers: serviceRoleKey ? {} : { Authorization: authHeader } },
    });
    const { data: profileRow, error: profileErr } = await adminClient
        .from('profiles')
        .select('role')
        .eq('id', userData.user.id)
        .maybeSingle();

    if (profileErr || !profileRow || !['admin', 'designer'].includes(profileRow.role)) {
        return jsonResponse({ ok: false, error: 'Acceso denegado.' }, 403);
    }

    let payload: Record<string, any> = {};
    try {
        payload = await req.json();
    } catch {
        return jsonResponse({ ok: false, error: 'Payload JSON inválido.' }, 400);
    }

    // --------------------------------------------------------------------------
    // ACCIÓN 1: MÉTODO 3B — ESCANEAR WEBSITE OFICIAL www.bykatherinecarroll.com
    // --------------------------------------------------------------------------
    if (payload.action === 'scan_official_website') {
        const requestedBase =
            typeof payload.baseUrl === 'string' && payload.baseUrl.trim()
                ? payload.baseUrl.trim()
                : 'https://www.bykatherinecarroll.com';

        let parsedBase: URL;
        try {
            parsedBase = new URL(requestedBase);
        } catch {
            return jsonResponse({ ok: false, error: 'URL base inválida.' }, 400);
        }

        if (
            parsedBase.protocol !== 'https:' ||
            !ALLOWED_OFFICIAL_HOSTS.has(parsedBase.hostname.toLowerCase())
        ) {
            return jsonResponse(
                {
                    ok: false,
                    error: 'Solo se autoriza consultar el dominio oficial https://www.bykatherinecarroll.com.',
                },
                400
            );
        }

        const candidatePaths = [
            '/',
            '/colecciones',
            '/diseno',
            '/creacion',
            '/exclusividad',
            '/journal',
            '/nosotros',
        ];
        const discoveredUrls = new Set<string>(
            candidatePaths.map((p) => `${parsedBase.origin}${p}`)
        );

        // Intentar leer sitemap.xml oficial si existe
        try {
            const sitemapRes = await fetch(`${parsedBase.origin}/sitemap.xml`, {
                signal: AbortSignal.timeout(8000),
            });
            if (sitemapRes.ok) {
                const xml = await sitemapRes.text();
                for (const m of xml.matchAll(/<loc>(https:\/\/[^<]+)<\/loc>/gi)) {
                    try {
                        const u = new URL(m[1].trim());
                        if (ALLOWED_OFFICIAL_HOSTS.has(u.hostname.toLowerCase())) {
                            discoveredUrls.add(u.toString());
                        }
                    } catch {
                        // ignorar
                    }
                    if (discoveredUrls.size >= 16) break;
                }
            }
        } catch {
            // Sitemap opcional
        }

        const results: any[] = [];
        const warnings: string[] = [];
        const seenContentKeys = new Set<string>();
        let pagesScanned = 0;
        let collapsedSpaClones = 0;

        for (const pageUrl of Array.from(discoveredUrls).slice(0, 12)) {
            try {
                const res = await fetch(pageUrl, {
                    signal: AbortSignal.timeout(9000),
                    headers: { Accept: 'text/html,application/xhtml+xml' },
                });
                if (!res.ok) continue;
                pagesScanned += 1;
                const html = (await res.text()).slice(0, 500_000);
                const title =
                    extractMeta(html, 'og:title') ||
                    extractTitleTag(html) ||
                    `Página oficial ${new URL(pageUrl).pathname}`;
                const desc =
                    extractMeta(html, 'og:description') ||
                    extractMeta(html, 'description');
                const images = extractImagesFromHtml(html, pageUrl);

                if (!title && !desc && images.length === 0) continue;

                const dedupKey = `${title.trim().toLowerCase()}|${(desc || '').trim().toLowerCase()}|${images[0] || ''}`;
                if (seenContentKeys.has(dedupKey)) {
                    collapsedSpaClones += 1;
                    continue;
                }
                seenContentKeys.add(dedupKey);

                results.push({
                    sourceMethod: 'official_website',
                    sourceLabel: 'Website Oficial By Katherine Carroll',
                    websiteOrJournalUrl: pageUrl,
                    title,
                    editorialDescription: desc || null,
                    category: pageUrl.includes('/journal')
                        ? 'Editorial & Journal'
                        : pageUrl.includes('/colecciones')
                        ? 'Colecciones Oficiales'
                        : 'Institucional & Marca',
                    tags: ['website-oficial', 'bykatherinecarroll'],
                    datePrecision: 'unknown',
                    media: images.map((imgUrl, idx) => ({
                        tempId: `web-img-${pagesScanned}-${idx}`,
                        mediaType: 'image',
                        carouselIndex: idx,
                        originalFilename: `website_${pagesScanned}_${idx + 1}.jpg`,
                        mimeType: 'image/jpeg',
                        sizeBytes: 0,
                        sha256Hash: `web:${imgUrl}`,
                        sourceMediaUrl: imgUrl,
                        previewDataUrl: imgUrl,
                        preservedMetadata: { source_page: pageUrl },
                    })),
                    pendingFields: ['fecha_o_periodo'],
                    contentFingerprint: `web:${pageUrl.replace(/\/+$/, '').toLowerCase()}`,
                    isDuplicate: false,
                    rawSourceMetadata: {
                        scanned_url: pageUrl,
                        og_title: title,
                        og_description: desc,
                        images_count: images.length,
                    },
                });
            } catch (e: any) {
                warnings.push(`No se pudo leer ${pageUrl}: ${e?.message || 'timeout'}`);
            }
        }

        if (collapsedSpaClones > 0) {
            warnings.push(
                `Se omitieron ${collapsedSpaClones} rutas duplicadas que devolvían el mismo HTML base de la aplicación web (SPA). Para recuperar eventos, colecciones y artículos detallados del sitio, usa también 3C. The Journal.`
            );
        }

        return jsonResponse({
            ok: true,
            baseUrl: parsedBase.origin,
            pagesScanned,
            candidates: results,
            warnings,
        });
    }

    // --------------------------------------------------------------------------
    // ACCIÓN 2: ASISTENCIA IA (CON VISIÓN MULTIMODAL) SIN INVENTAR FECHAS
    // --------------------------------------------------------------------------
    if (payload.action === 'analyze_archive_entry') {
        const entry = payload.entry || {};
        const geminiKey = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();

        if (!geminiKey) {
            return jsonResponse({
                ok: true,
                suggestion: {
                    ...buildHeuristicSuggestion(
                        entry,
                        'Heurística Atelier Local (sin GEMINI_API_KEY en servidor)'
                    ),
                    generated_at: new Date().toISOString(),
                    review_state: 'pending',
                },
            });
        }

        const imagePart = await fetchImageAsInlinePart(entry.imageUrl);

        const promptContext = {
            title: entry.title || null,
            original_caption: entry.originalCaption || null,
            editorial_description: entry.editorialDescription || null,
            collection_name: entry.collectionName || null,
            archive_year: entry.archiveYear || null,
            source_method: entry.sourceMethod || null,
            existing_tags: Array.isArray(entry.tags) ? entry.tags : [],
            existing_collections: Array.isArray(payload.existingCollections)
                ? payload.existingCollections.slice(0, 20)
                : [],
            has_visual_image: Boolean(imagePart),
        };

        const systemPrompt = `Eres curadora editorial, historiadora de moda y archivista del Atelier By Katherine Carroll (Barranquilla, Colombia).
Recibes evidencia documental real y, cuando está disponible, la fotografía real de la prenda o publicación del archivo histórico.
REGLAS ESTRICTAS:
1. Si recibes una fotografía, ANALIZA VISUALMENTE la prenda real: tipo de pieza, técnica artesanal (crochet, bordado, drapeado, sastrería, encaje, etc.), escote/espalda, silueta, materiales visibles y los colores reales predominantes.
2. Si el título actual es genérico (ej. "Publicación de archivo Instagram" o "Historia de Instagram"), propón un suggested_title y suggested_design_name elegantes y fieles a lo que se observa en la foto/evidencia.
3. JAMÁS inventes fechas ni años que no estén presentes en los datos de entrada.
4. Si no hay evidencia clara de colección, deja suggested_collection en null.
5. Redacta SIEMPRE una suggested_editorial_description curada (2–3 frases en español refinado de alta costura) lista para Portafolio o The Journal, y 3–6 suggested_tags en minúsculas.
Devuelve EXCLUSIVAMENTE JSON válido con estas claves exactas:
{
  "suggested_title": string | null,
  "suggested_design_name": string | null,
  "suggested_category": string | null,
  "suggested_concept": string | null,
  "suggested_colors": string[],
  "suggested_silhouette": string | null,
  "suggested_collection": string | null,
  "suggested_editorial_description": string | null,
  "suggested_tags": string[],
  "suggested_era_group": string | null,
  "rationale": string
}`;

        const userParts: Array<Record<string, unknown>> = [
            {
                text: `Analiza esta pieza del archivo histórico y genera la propuesta curatorial en JSON:\n${JSON.stringify(
                    promptContext
                )}`,
            },
        ];
        if (imagePart) {
            userParts.push({
                inline_data: {
                    mime_type: imagePart.mimeType,
                    data: imagePart.base64,
                },
            });
        }

        const modelsToTry = ['gemini-2.5-flash', 'gemini-2.0-flash'];
        let lastErrorTag = 'network';

        for (const modelName of modelsToTry) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 24_000);
            try {
                const res = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
                        geminiKey
                    )}`,
                    {
                        method: 'POST',
                        signal: controller.signal,
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            system_instruction: { parts: [{ text: systemPrompt }] },
                            contents: [{ role: 'user', parts: userParts }],
                            generationConfig: {
                                responseMimeType: 'application/json',
                                temperature: 0.25,
                            },
                        }),
                    }
                );

                if (!res.ok) {
                    lastErrorTag = `http_${res.status}`;
                    continue;
                }

                const geminiJson = (await res.json()) as any;
                const rawText =
                    geminiJson?.candidates?.[0]?.content?.parts
                        ?.map((p: any) => p.text || '')
                        .join('')
                        .trim() || '';
                const parsed = extractJsonObject(rawText);
                if (!parsed) {
                    lastErrorTag = 'parse_error';
                    continue;
                }

                const cleanColors = Array.isArray(parsed.suggested_colors)
                    ? parsed.suggested_colors.map((c: any) => String(c || '').trim()).filter(Boolean).slice(0, 6)
                    : [];
                const cleanTags = Array.isArray(parsed.suggested_tags)
                    ? parsed.suggested_tags
                          .map((t: any) => String(t || '').trim().toLowerCase())
                          .filter(Boolean)
                          .slice(0, 8)
                    : [];

                return jsonResponse({
                    ok: true,
                    suggestion: {
                        suggested_title: typeof parsed.suggested_title === 'string' ? parsed.suggested_title.trim() || null : null,
                        suggested_design_name:
                            typeof parsed.suggested_design_name === 'string'
                                ? parsed.suggested_design_name.trim() || null
                                : null,
                        suggested_category:
                            typeof parsed.suggested_category === 'string' ? parsed.suggested_category.trim() || null : null,
                        suggested_concept:
                            typeof parsed.suggested_concept === 'string' ? parsed.suggested_concept.trim() || null : null,
                        suggested_colors: cleanColors,
                        suggested_silhouette:
                            typeof parsed.suggested_silhouette === 'string'
                                ? parsed.suggested_silhouette.trim() || null
                                : null,
                        suggested_collection:
                            typeof parsed.suggested_collection === 'string'
                                ? parsed.suggested_collection.trim() || null
                                : null,
                        suggested_editorial_description:
                            typeof parsed.suggested_editorial_description === 'string'
                                ? parsed.suggested_editorial_description.trim() || null
                                : null,
                        suggested_tags: cleanTags,
                        suggested_era_group:
                            typeof parsed.suggested_era_group === 'string'
                                ? parsed.suggested_era_group.trim() || null
                                : null,
                        rationale:
                            typeof parsed.rationale === 'string' && parsed.rationale.trim()
                                ? parsed.rationale.trim()
                                : 'Sugerencia editorial IA basada exclusivamente en evidencia visual y documental.',
                        provider: imagePart
                            ? `Gemini Vision (${modelName})`
                            : `Gemini Curaduría (${modelName})`,
                        generated_at: new Date().toISOString(),
                        review_state: 'pending',
                    },
                });
            } catch {
                lastErrorTag = 'timeout_or_network';
            } finally {
                clearTimeout(timer);
            }
        }

        return jsonResponse({
            ok: true,
            suggestion: {
                ...buildHeuristicSuggestion(
                    entry,
                    `Heurística Atelier Local (respaldo ${lastErrorTag})`
                ),
                generated_at: new Date().toISOString(),
                review_state: 'pending',
            },
        });
    }

    return jsonResponse({ ok: false, error: 'Acción no reconocida.' }, 400);
});
