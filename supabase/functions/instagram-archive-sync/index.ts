// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: MÉTODO 2 INSTAGRAM GRAPH API (ARCHIVO HISTÓRICO)
// Archivo: supabase/functions/instagram-archive-sync/index.ts
// ==============================================================================
// Consulta de solo lectura a la Instagram Graph API oficial usando credenciales
// almacenadas exclusivamente en secretos del servidor (INSTAGRAM_GRAPH_ACCESS_TOKEN
// e INSTAGRAM_IG_USER_ID).
//   · Nunca solicita ni almacena contraseñas de Instagram.
//   · Nunca realiza scraping ni modifica o publica en la cuenta de Instagram.
//   · Pagina resultados hasta recuperar todo el catálogo accesible y detecta
//     duplicados contra brand_archive_entries (Métodos 1, 2 y 3).
//   · Si faltan credenciales, documenta exactamente los requisitos pendientes.
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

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

function deriveTitle(caption: string | null | undefined, mediaType: string): string {
    const clean = (caption || '').trim();
    if (!clean) {
        if (mediaType === 'CAROUSEL_ALBUM') return 'Carrusel de archivo Instagram';
        if (mediaType === 'VIDEO' || mediaType === 'REELS') return 'Video de archivo Instagram';
        return 'Publicación Instagram Graph API';
    }
    const line = clean.split(/\r?\n/)[0].replace(/#[a-zA-Z0-9_áéíóúÁÉÍÓÚñÑ]+/g, '').trim();
    if (!line) return 'Publicación Instagram Graph API';
    return line.length > 78 ? `${line.slice(0, 75).trim()}...` : line;
}

function extractHashtags(caption?: string | null): string[] {
    if (!caption) return [];
    const matches = caption.match(/#[a-zA-Z0-9_áéíóúÁÉÍÓÚñÑ]+/g) || [];
    const set = new Set<string>();
    for (const raw of matches) {
        const clean = raw.slice(1).toLowerCase();
        if (clean.length >= 2) set.add(clean);
    }
    return Array.from(set).slice(0, 12);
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
        return jsonResponse(
            { ok: false, error: 'Acceso restringido a Diseñadora o Administración.' },
            403
        );
    }

    const accessToken = (Deno.env.get('INSTAGRAM_GRAPH_ACCESS_TOKEN') ?? '').trim();
    const igUserId = (Deno.env.get('INSTAGRAM_IG_USER_ID') ?? '').trim();

    if (!accessToken || !igUserId) {
        return jsonResponse({
            ok: true,
            configured: false,
            requiredCredentials: [
                'INSTAGRAM_GRAPH_ACCESS_TOKEN (Token de acceso Graph API de Meta de larga duración en secretos de Supabase, con permisos instagram_basic y pages_show_list / instagram_manage_insights)',
                'INSTAGRAM_IG_USER_ID (ID numérico de la cuenta profesional Instagram Business de @carrollkatherine vinculada a la Página de Meta)',
            ],
            limitationNote:
                'Aún no se han configurado los secretos de Instagram Graph API en el servidor. Puedes usar mientras tanto el Método 1 (ZIP oficial de Meta) y el Método 3 (Recuperación complementaria). Asimismo, Graph API solo expone publicaciones accesibles bajo los permisos vigentes de la cuenta profesional.',
            totalFetched: 0,
            pagesScanned: 0,
            candidates: [],
        });
    }

    let body: { maxPages?: number; existingIds?: string[] } = {};
    try {
        body = await req.json();
    } catch {
        body = {};
    }

    const maxPages = Math.min(20, Math.max(1, Number(body.maxPages) || 6));
    const clientKnownIds = new Set<string>(
        Array.isArray(body.existingIds) ? body.existingIds.map((x) => String(x)) : []
    );

    // Leer IDs/URLs existentes desde BD si la tabla ya existe
    const dbExternalIds = new Set<string>(clientKnownIds);
    const dbPermalinks = new Set<string>();
    try {
        const { data: existingRows } = await adminClient
            .from('brand_archive_entries')
            .select('id, source_external_id, instagram_url');
        for (const r of existingRows || []) {
            if (r.source_external_id) dbExternalIds.add(String(r.source_external_id));
            if (r.instagram_url) {
                dbPermalinks.add(String(r.instagram_url).replace(/\/+$/, '').toLowerCase());
            }
        }
    } catch {
        // Si aún no se ejecuta la migración local, continuar con existingIds enviados por el cliente
    }

    const fields =
        'id,caption,media_type,media_url,permalink,thumbnail_url,timestamp,children{id,media_type,media_url,thumbnail_url}';
    let nextUrl: string | null =
        `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media` +
        `?fields=${encodeURIComponent(fields)}&limit=50&access_token=${encodeURIComponent(accessToken)}`;

    const candidates: any[] = [];
    let pagesScanned = 0;

    try {
        while (nextUrl && pagesScanned < maxPages) {
            const res = await fetch(nextUrl, { method: 'GET' });
            const payload = (await res.json()) as Record<string, any>;
            if (!res.ok) {
                const msg =
                    payload?.error?.message ||
                    `Meta Graph API respondió HTTP ${res.status}.`;
                return jsonResponse(
                    {
                        ok: false,
                        configured: true,
                        requiredCredentials: [],
                        limitationNote:
                            'Si el token expiró o faltan permisos históricos, renuévalo en Meta Business Suite y utiliza el Método 3 para publicaciones antiguas no expuestas por la API.',
                        totalFetched: candidates.length,
                        pagesScanned,
                        candidates,
                        error: msg,
                    },
                    502
                );
            }

            pagesScanned += 1;
            const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];

            for (const post of rows) {
                const igId = String(post.id || '');
                const caption = typeof post.caption === 'string' ? post.caption.trim() : '';
                const timestamp = typeof post.timestamp === 'string' ? post.timestamp : null;
                const permalink = typeof post.permalink === 'string' ? post.permalink : null;
                const mediaType = String(post.media_type || 'IMAGE');
                const archiveYear = timestamp ? new Date(timestamp).getUTCFullYear() : null;

                const mediaItems: any[] = [];
                if (mediaType === 'CAROUSEL_ALBUM' && Array.isArray(post?.children?.data)) {
                    post.children.data.forEach((child: any, idx: number) => {
                        const isVideo = child.media_type === 'VIDEO';
                        const mediaUrl = child.media_url || child.thumbnail_url || null;
                        mediaItems.push({
                            tempId: `ig-api-${igId}-${idx}`,
                            mediaType: isVideo ? 'video' : 'image',
                            carouselIndex: idx,
                            originalFilename: `ig_${igId}_${idx + 1}.${isVideo ? 'mp4' : 'jpg'}`,
                            mimeType: isVideo ? 'video/mp4' : 'image/jpeg',
                            sizeBytes: 0,
                            sha256Hash: `ig-api:${child.id || `${igId}-${idx}`}`,
                            capturedAt: timestamp,
                            sourceMediaUrl: mediaUrl,
                            previewDataUrl: !isVideo ? mediaUrl : child.thumbnail_url || null,
                            preservedMetadata: {
                                ig_child_id: child.id || null,
                                ig_media_type: child.media_type || null,
                            },
                        });
                    });
                } else {
                    const isVideo = mediaType === 'VIDEO' || mediaType === 'REELS';
                    const mediaUrl = post.media_url || post.thumbnail_url || null;
                    if (mediaUrl) {
                        mediaItems.push({
                            tempId: `ig-api-${igId}-0`,
                            mediaType: isVideo ? 'video' : 'image',
                            carouselIndex: 0,
                            originalFilename: `ig_${igId}.${isVideo ? 'mp4' : 'jpg'}`,
                            mimeType: isVideo ? 'video/mp4' : 'image/jpeg',
                            sizeBytes: 0,
                            sha256Hash: `ig-api:${igId}`,
                            capturedAt: timestamp,
                            sourceMediaUrl: mediaUrl,
                            previewDataUrl: !isVideo ? mediaUrl : post.thumbnail_url || null,
                            preservedMetadata: { ig_media_type: mediaType },
                        });
                    }
                }

                const normalizedLink = permalink ? permalink.replace(/\/+$/, '').toLowerCase() : '';
                const isDup =
                    (igId && dbExternalIds.has(igId)) ||
                    (normalizedLink && dbPermalinks.has(normalizedLink));

                const pendingFields: string[] = ['coleccion_o_concepto'];
                if (mediaItems.length === 0) pendingFields.push('imagenes');
                if (!timestamp) pendingFields.push('fecha_o_periodo');

                candidates.push({
                    sourceMethod: 'instagram_graph_api',
                    sourceLabel: 'Instagram Graph API Oficial',
                    sourceExternalId: igId,
                    instagramUrl: permalink,
                    title: deriveTitle(caption, mediaType),
                    tags: extractHashtags(caption),
                    originalCaption: caption || null,
                    originalPublishedAt: timestamp,
                    archiveYear:
                        archiveYear && archiveYear >= 2005 && archiveYear <= 2035
                            ? archiveYear
                            : null,
                    datePrecision: timestamp ? 'exact' : 'unknown',
                    media: mediaItems,
                    pendingFields,
                    contentFingerprint: `ext:${igId}`,
                    isDuplicate: Boolean(isDup),
                    duplicateReason: isDup
                        ? 'Publicación ya sincronizada o importada previamente en el archivo histórico'
                        : null,
                    rawSourceMetadata: {
                        ig_id: igId,
                        media_type: mediaType,
                        permalink,
                        carousel_count: mediaItems.length,
                    },
                });
            }

            nextUrl = typeof payload?.paging?.next === 'string' ? payload.paging.next : null;
        }

        return jsonResponse({
            ok: true,
            configured: true,
            requiredCredentials: [],
            limitationNote:
                'La Graph API solo entrega publicaciones accesibles bajo los permisos activos de la cuenta profesional. Para material antiguo no devuelto por la API, usa el Método 3 (Recuperación complementaria).',
            totalFetched: candidates.length,
            pagesScanned,
            candidates,
        });
    } catch (err: any) {
        return jsonResponse(
            {
                ok: false,
                configured: true,
                requiredCredentials: [],
                totalFetched: candidates.length,
                pagesScanned,
                candidates,
                error: err?.message || 'Error consultando Instagram Graph API.',
            },
            500
        );
    }
});
