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

async function fetchVideoAsInlinePart(videoUrl?: string | null): Promise<{
    mimeType: string;
    base64: string;
} | null> {
    if (!videoUrl || typeof videoUrl !== 'string') return null;
    const trimmed = videoUrl.trim();
    if (!trimmed.startsWith('https://')) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16_000);
    try {
        const res = await fetch(trimmed, { signal: controller.signal });
        if (!res.ok) return null;
        const contentLength = Number(res.headers.get('content-length') || '0');
        // Límite defensivo ~4.5 MB para envío inline rápido a Gemini
        if (contentLength > 4_718_592) return null;
        const contentType = (res.headers.get('content-type') || 'video/mp4')
            .split(';')[0]
            .trim()
            .toLowerCase();
        if (!contentType.startsWith('video/')) return null;
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength === 0 || buffer.byteLength > 4_718_592) return null;
        return {
            mimeType: contentType === 'video/quicktime' ? 'video/mp4' : contentType,
            base64: uint8ToBase64(new Uint8Array(buffer)),
        };
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

async function discoverAvailableGeminiModels(geminiKey: string): Promise<string[]> {
    try {
        const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
                geminiKey
            )}`
        );
        if (!res.ok) return [];
        const json = (await res.json()) as {
            models?: Array<{
                name?: string;
                supportedGenerationMethods?: string[];
            }>;
        };
        const candidates: string[] = [];
        for (const m of json.models || []) {
            const cleanName = (m.name || '').replace(/^models\//, '').trim();
            if (!cleanName) continue;
            const lower = cleanName.toLowerCase();
            if (
                !lower.includes('gemini') ||
                lower.includes('embedding') ||
                lower.includes('tts') ||
                lower.includes('imagen') ||
                lower.includes('image-generation') ||
                lower.includes('-image') ||
                lower.includes('aqa')
            ) {
                continue;
            }
            const methods = m.supportedGenerationMethods || [];
            if (methods.includes('generateContent')) {
                candidates.push(cleanName);
            }
        }
        // Priorizar modelos flash recientes para visión multimodal rápida y económica
        candidates.sort((a, b) => {
            const score = (name: string) => {
                const l = name.toLowerCase();
                if (l.includes('flash') && !l.includes('lite')) return 0;
                if (l.includes('flash')) return 1;
                if (l.includes('pro')) return 2;
                return 3;
            };
            const diff = score(a) - score(b);
            if (diff !== 0) return diff;
            return b.localeCompare(a);
        });
        return candidates;
    } catch {
        return [];
    }
}

function normalizeInlineFrames(rawFrames: unknown): Array<{ mimeType: string; base64: string }> {
    if (!Array.isArray(rawFrames)) return [];
    const output: Array<{ mimeType: string; base64: string }> = [];
    for (const item of rawFrames.slice(0, 3)) {
        if (!item || typeof item !== 'object') continue;
        const obj = item as Record<string, unknown>;
        const rawBase64 = typeof obj.base64 === 'string' ? obj.base64.trim() : '';
        if (!rawBase64) continue;
        const dataUrlMatch = rawBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
        const mimeRaw = dataUrlMatch
            ? dataUrlMatch[1]
            : typeof obj.mimeType === 'string'
              ? obj.mimeType.trim()
              : 'image/jpeg';
        const base64Clean = (dataUrlMatch ? dataUrlMatch[2] : rawBase64).replace(/\s+/g, '');
        if (!mimeRaw.toLowerCase().startsWith('image/')) continue;
        // Límite defensivo por fotograma (~1.5 MB en base64)
        if (base64Clean.length < 100 || base64Clean.length > 2_000_000) continue;
        output.push({
            mimeType: mimeRaw.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeRaw.toLowerCase(),
            base64: base64Clean,
        });
    }
    return output;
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

    let suggestedCategory = 'Diseño de Autor';
    if (corpus.includes('novia') || corpus.includes('bridal') || corpus.includes('boda')) {
        suggestedCategory = 'Novias & Ceremonia';
    } else if (corpus.includes('carnaval') || corpus.includes('comparsa') || corpus.includes('coronaci') || corpus.includes('mardi gras')) {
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
    else if (corpus.includes('corset') || corpus.includes('corpi')) suggestedSilhouette = 'Corsetería de Autor';
    else if (corpus.includes('drapead')) suggestedSilhouette = 'Columna Drapeada';

    const finalColors = detectedColors.length > 0 ? detectedColors : ['Sin evidencia visual'];
    const rawTitle = (entry.title || '').trim();
    const isGenericTitle =
        !rawTitle ||
        /^(publicaci[oó]n de archivo instagram|historia de instagram|archivo instagram)$/i.test(
            rawTitle
        );
    const baseConcept = entry.collectionName
        ? `Pieza perteneciente a la línea ${entry.collectionName}.`
        : 'Propuesta autoral confeccionada bajo patronaje artesanal By Katherine Carroll.';
    const fallbackEditorial = entry.originalCaption
        ? `${entry.originalCaption.slice(0, 260).trim()}${entry.originalCaption.length > 260 ? '...' : ''}`
        : `Pieza de archivo histórico categorizada en ${suggestedCategory} (${suggestedSilhouette.toLowerCase()}). ${baseConcept}`;

    return {
        suggested_title: isGenericTitle ? null : rawTitle,
        suggested_design_name: isGenericTitle ? null : rawTitle,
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
            'Propuesta generada con reglas locales sobre texto disponible (sin lectura visual en esta ejecución). Adjunta una captura o reintenta cuando Gemini esté disponible.',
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

        let resolvedImageUrl: string | null =
            typeof entry.imageUrl === 'string' && entry.imageUrl.trim() ? entry.imageUrl.trim() : null;
        let resolvedVideoUrl: string | null =
            typeof entry.videoUrl === 'string' && entry.videoUrl.trim() ? entry.videoUrl.trim() : null;

        // Respaldo de servidor: si el cliente no envió URL (ej. bundle en caché), leer media desde BD
        if (!resolvedImageUrl && !resolvedVideoUrl && typeof entry.id === 'string' && entry.id.trim()) {
            const { data: dbMediaRows } = await adminClient
                .from('brand_archive_media')
                .select('media_type, public_url, source_media_url, file_size_bytes, carousel_index, is_cover')
                .eq('entry_id', entry.id.trim())
                .order('is_cover', { ascending: false })
                .order('carousel_index', { ascending: true })
                .limit(5);
            if (Array.isArray(dbMediaRows)) {
                const imgRow = dbMediaRows.find(
                    (m: any) => m.media_type === 'image' && (m.public_url || m.source_media_url)
                );
                const vidRow = dbMediaRows.find(
                    (m: any) => m.media_type === 'video' && (m.public_url || m.source_media_url)
                );
                if (imgRow) resolvedImageUrl = String(imgRow.public_url || imgRow.source_media_url).trim();
                if (!resolvedImageUrl && vidRow) {
                    resolvedVideoUrl = String(vidRow.public_url || vidRow.source_media_url).trim();
                }
            }
        }

        const inlineFrames = normalizeInlineFrames(entry.inlineFrames);
        const imagePart = resolvedImageUrl ? await fetchImageAsInlinePart(resolvedImageUrl) : null;
        // Priorizar imagen fija o fotogramas JPEG ligeros (3–6 s, muy estables).
        // Solo descargar video .mp4 nativo si no hay imagen ni fotogramas enviados por el navegador.
        const nativeVideoPart =
            !imagePart && inlineFrames.length === 0 && resolvedVideoUrl
                ? await fetchVideoAsInlinePart(resolvedVideoUrl)
                : null;

        let visualParts: Array<{ mimeType: string; base64: string }> = [];
        let visualMode: 'none' | 'image' | 'video_native' | 'video_frames' = 'none';
        if (imagePart) {
            visualParts = [imagePart];
            visualMode = 'image';
        } else if (inlineFrames.length > 0) {
            visualParts = inlineFrames;
            visualMode = 'video_frames';
        } else if (nativeVideoPart) {
            visualParts = [nativeVideoPart];
            visualMode = 'video_native';
        }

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
            has_visual_image: visualParts.length > 0,
            visual_mode: visualMode,
            media_frame_count: visualParts.length,
        };

        const systemPrompt = `Eres curadora editorial, historiadora de moda y archivista del Atelier By Katherine Carroll (Barranquilla, Colombia).
Recibes evidencia documental real y, cuando está disponible, la fotografía real, un video corto o fotogramas clave del archivo histórico.
REGLAS ESTRICTAS:
1. Si recibes una imagen, video o fotogramas de video, ANALIZA VISUALMENTE (y el audio si es video) con total fidelidad lo que se observa: tipo de pieza, técnica artesanal (crochet, bordado, pedrería, plumas, encaje, drapeado, sastrería, etc.), escote/espalda, silueta, materiales visibles, colores reales predominantes y CUALQUIER TEXTO VISIBLE EN PANTALLA (nombres de eventos, desfiles, ciudades, títulos, créditos o hashtags).
2. Si el título actual es genérico (ej. "Publicación de archivo Instagram" o "Historia de Instagram"), propón un suggested_title y suggested_design_name elegantes, específicos y fieles a lo observado en la imagen/video.
3. JAMÁS inventes fechas ni años que no estén presentes en los datos de entrada o visibles en la imagen/video.
4. Si no hay evidencia clara de colección, deja suggested_collection en null.
5. Usa siempre posicionamiento «Diseño de Autor» / «Moda de Autor» / «Confección a Medida» (evita usar «Alta Costura»).
6. Redacta SIEMPRE una suggested_editorial_description curada (2–3 frases en español refinado de diseño de autor) lista para Portafolio o The Journal, y 3–6 suggested_tags en minúsculas.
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
        for (const vp of visualParts) {
            userParts.push({
                inline_data: {
                    mime_type: vp.mimeType,
                    data: vp.base64,
                },
            });
        }

        const discoveredModels = await discoverAvailableGeminiModels(geminiKey);
        const preferredOrder = [
            'gemini-flash-latest',
            'gemini-flash-lite-latest',
            'gemini-2.0-flash',
            'gemini-2.5-flash',
            'gemini-2.5-flash-lite',
        ];
        const discoveredSet = new Set(discoveredModels);
        const modelsToTry = Array.from(
            new Set([
                ...preferredOrder.filter((m) => discoveredSet.size === 0 || discoveredSet.has(m)),
                ...discoveredModels,
            ])
        ).slice(0, 5);
        const attemptLogs: string[] = [`mode=${visualMode}`, `disc=${discoveredModels.length}`];
        const requestDeadline = Date.now() + 50_000;

        // Enviar como máximo 2 fotogramas en video_frames para máxima velocidad (~2–5 s)
        const trimmedUserParts =
            visualMode === 'video_frames'
                ? [
                      userParts[0],
                      ...visualParts.slice(0, 2).map((vp) => ({
                          inline_data: { mime_type: vp.mimeType, data: vp.base64 },
                      })),
                  ]
                : userParts;

        for (const modelName of modelsToTry) {
            const remainingMs = requestDeadline - Date.now();
            if (remainingMs < 5_000) {
                attemptLogs.push('budget_exhausted');
                break;
            }
            const perAttemptTimeout = Math.min(28_000, remainingMs);
            const useFastNoThink =
                modelName.includes('flash') || modelName.includes('latest');

            const callModel = async (disableThinking: boolean) => {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), perAttemptTimeout);
                try {
                    const generationConfig: Record<string, unknown> = {
                        responseMimeType: 'application/json',
                        temperature: 0.2,
                    };
                    if (disableThinking) {
                        generationConfig.thinkingConfig = { thinkingBudget: 0 };
                    }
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
                                contents: [{ role: 'user', parts: trimmedUserParts }],
                                generationConfig,
                            }),
                        }
                    );
                    return res;
                } finally {
                    clearTimeout(timer);
                }
            };

            try {
                let res = await callModel(useFastNoThink);
                // Si el modelo no admite thinkingConfig, reintentar sin ese parámetro
                if (res.status === 400 && useFastNoThink) {
                    res = await callModel(false);
                }

                if (!res.ok) {
                    attemptLogs.push(`${modelName}:${res.status}`);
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
                    attemptLogs.push(`${modelName}:parse_err`);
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
                        provider:
                            visualMode === 'video_native'
                                ? `Gemini Vision Video (${modelName})`
                                : visualMode === 'video_frames'
                                  ? `Gemini Vision Video (${modelName} · ${visualParts.length} fotogramas)`
                                  : visualMode === 'image'
                                    ? `Gemini Vision (${modelName})`
                                    : `Gemini Curaduría (${modelName})`,
                        generated_at: new Date().toISOString(),
                        review_state: 'pending',
                    },
                });
            } catch (err: any) {
                const isAbort = err?.name === 'AbortError';
                attemptLogs.push(`${modelName}:${isAbort ? 'timeout' : 'net'}`);
            }
        }

        const diagLabel = attemptLogs.length > 0 ? attemptLogs.join(' · ') : 'sin_respuesta';
        return jsonResponse({
            ok: true,
            suggestion: {
                ...buildHeuristicSuggestion(
                    entry,
                    `Heurística Atelier Local (respaldo ${diagLabel})`
                ),
                generated_at: new Date().toISOString(),
                review_state: 'pending',
            },
        });
    }

    return jsonResponse({ ok: false, error: 'Acción no reconocida.' }, 400);
});
