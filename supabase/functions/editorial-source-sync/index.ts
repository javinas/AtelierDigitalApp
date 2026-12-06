// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: SINCRONIZACIÓN DE FUENTES Y METADATOS URL
// Archivo: supabase/functions/editorial-source-sync/index.ts
// ==============================================================================
// Acciones autorizadas exclusivamente para roles 'admin' y 'designer':
//   1. fetch_url_metadata: obtiene metadatos públicos (Open Graph / title /
//      description) de una URL HTTPS verificada para precargar un BORRADOR.
//   2. sync_feed: consulta una fuente oficial RSS 2.0, Atom o WordPress REST
//      JSON (p. ej. https://runway7fashion.com/feed/) y retorna novedades como
//      borradores editables (jamás publica automáticamente).
//
// Seguridad:
//   - Autenticación JWT obligatoria + verificación de rol en public.profiles.
//   - Protección SSRF: solo HTTPS, bloqueo de IPs privadas, localhost y hosts
//     internos/metadata. Límite de tamaño (1.5 MB) y timeout de 10 segundos.
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_RESPONSE_BYTES = 1_500_000;
const FETCH_TIMEOUT_MS = 10_000;

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json; charset=utf-8',
        },
    });
}

function isSafeExternalHttpsUrl(rawUrl: string): boolean {
    try {
        const parsed = new URL(rawUrl.trim());
        if (parsed.protocol !== 'https:') return false;
        const host = parsed.hostname.toLowerCase();
        if (
            host === 'localhost' ||
            host.endsWith('.localhost') ||
            host.endsWith('.local') ||
            host.endsWith('.internal') ||
            host === '0.0.0.0' ||
            host === '::1' ||
            host.startsWith('127.') ||
            host.startsWith('10.') ||
            host.startsWith('192.168.') ||
            host.startsWith('169.254.') ||
            /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
            host.startsWith('fc') ||
            host.startsWith('fd') ||
            host.startsWith('fe80:')
        ) {
            return false;
        }
        return true;
    } catch {
        return false;
    }
}

function decodeHtmlEntities(input: string): string {
    return input
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&#8217;/g, '’')
        .replace(/&#8211;/g, '–')
        .replace(/&#8212;/g, '—')
        .replace(/\s+/g, ' ')
        .trim();
}

function extractMetaContent(html: string, attrName: 'property' | 'name', attrValue: string): string {
    const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(
        `<meta[^>]*${attrName}=["']${escaped}["'][^>]*content=["']([^"']+)["'][^>]*>`,
        'i',
    );
    const re2 = new RegExp(
        `<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${escaped}["'][^>]*>`,
        'i',
    );
    const match = html.match(re1) || html.match(re2);
    return match ? decodeHtmlEntities(match[1]) : '';
}

function extractTagText(xml: string, tagName: string): string {
    const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
    const match = xml.match(re);
    return match ? decodeHtmlEntities(match[1]) : '';
}

async function fetchBoundedText(url: string): Promise<{ text: string; contentType: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const res = await fetch(url, {
            method: 'GET',
            redirect: 'follow',
            signal: controller.signal,
            headers: {
                'User-Agent': 'ByKatherineCarroll-AtelierEditorial/1.0 (+https://www.bykatherinecarroll.com)',
                Accept: 'application/rss+xml, application/atom+xml, application/xml, application/json, text/html;q=0.9',
            },
        });
        if (!res.ok) {
            throw new Error(`El servidor externo respondió HTTP ${res.status}.`);
        }
        const contentType = res.headers.get('content-type') || '';
        const buf = await res.arrayBuffer();
        if (buf.byteLength > MAX_RESPONSE_BYTES) {
            throw new Error('La respuesta supera el tamaño máximo permitido (1.5 MB).');
        }
        const text = new TextDecoder('utf-8').decode(buf);
        return { text, contentType };
    } finally {
        clearTimeout(timer);
    }
}

interface ParsedDraftItem {
    title: string;
    summary: string;
    link: string;
    publishedDate: string;
    imageUrl: string | null;
}

function parseFeedItems(rawText: string, contentType: string): ParsedDraftItem[] {
    const trimmed = rawText.trim();
    if (contentType.includes('application/json') || trimmed.startsWith('[')) {
        const parsed = JSON.parse(trimmed);
        if (!Array.isArray(parsed)) return [];
        return parsed
            .slice(0, 20)
            .map((post: Record<string, any>) => ({
                title: decodeHtmlEntities(String(post?.title?.rendered || post?.title || '')),
                summary: decodeHtmlEntities(String(post?.excerpt?.rendered || '')).slice(0, 320),
                link: String(post?.link || ''),
                publishedDate: String(post?.date || '').slice(0, 10),
                imageUrl: null,
            }))
            .filter((item) => item.title.length >= 3 && isSafeExternalHttpsUrl(item.link));
    }

    const items: ParsedDraftItem[] = [];
    const rssBlocks = trimmed.match(/<item\b[\s\S]*?<\/item>/gi) || [];
    for (const block of rssBlocks.slice(0, 20)) {
        const title = extractTagText(block, 'title');
        const link = extractTagText(block, 'link');
        const desc = extractTagText(block, 'description').slice(0, 320);
        const pubRaw = extractTagText(block, 'pubDate');
        const parsedDate = pubRaw ? new Date(pubRaw) : null;
        const isoDate =
            parsedDate && !Number.isNaN(parsedDate.getTime())
                ? parsedDate.toISOString().slice(0, 10)
                : new Date().toISOString().slice(0, 10);
        if (title.length >= 3 && isSafeExternalHttpsUrl(link)) {
            items.push({
                title,
                summary: desc,
                link,
                publishedDate: isoDate,
                imageUrl: null,
            });
        }
    }

    if (items.length > 0) return items;

    const atomBlocks = trimmed.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
    for (const block of atomBlocks.slice(0, 20)) {
        const title = extractTagText(block, 'title');
        const linkMatch = block.match(/<link[^>]*href=["'](https:\/\/[^"']+)["'][^>]*>/i);
        const link = linkMatch ? linkMatch[1] : '';
        const summary = (extractTagText(block, 'summary') || extractTagText(block, 'content')).slice(0, 320);
        const updatedRaw = extractTagText(block, 'updated') || extractTagText(block, 'published');
        const isoDate = updatedRaw ? updatedRaw.slice(0, 10) : new Date().toISOString().slice(0, 10);
        if (title.length >= 3 && isSafeExternalHttpsUrl(link)) {
            items.push({ title, summary, link, publishedDate: isoDate, imageUrl: null });
        }
    }

    return items;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: CORS_HEADERS });
    }
    if (req.method !== 'POST') {
        return jsonResponse({ error: 'Método no permitido.' }, 405);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
        return jsonResponse({ error: 'Se requiere sesión autenticada.' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
    if (!supabaseUrl || !supabaseAnonKey) {
        return jsonResponse({ error: 'Configuración de servidor incompleta.' }, 500);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
        return jsonResponse({ error: 'Sesión inválida o expirada.' }, 401);
    }

    const { data: profileRow, error: profileErr } = await userClient
        .from('profiles')
        .select('role')
        .eq('id', userData.user.id)
        .maybeSingle();

    if (profileErr || !profileRow || !['admin', 'designer'].includes(profileRow.role)) {
        return jsonResponse(
            { error: 'Acceso denegado: solo administración o la diseñadora pueden consultar fuentes externas.' },
            403,
        );
    }

    try {
        const body = await req.json();
        const action = String(body?.action || '');
        const url = String(body?.url || '').trim();

        if (!isSafeExternalHttpsUrl(url)) {
            return jsonResponse(
                { error: 'URL no permitida. Usa una dirección pública segura con https://.' },
                400,
            );
        }

        if (action === 'fetch_url_metadata') {
            const { text } = await fetchBoundedText(url);
            const title =
                extractMetaContent(text, 'property', 'og:title') ||
                extractMetaContent(text, 'name', 'twitter:title') ||
                extractTagText(text, 'title');
            const description =
                extractMetaContent(text, 'property', 'og:description') ||
                extractMetaContent(text, 'name', 'description');
            const ogImage = extractMetaContent(text, 'property', 'og:image');
            const siteName =
                extractMetaContent(text, 'property', 'og:site_name') ||
                new URL(url).hostname.replace(/^www\./, '');

            return jsonResponse({
                title: title.slice(0, 220),
                summary: description.slice(0, 360),
                imageUrl: isSafeExternalHttpsUrl(ogImage) ? ogImage : null,
                sourceName: siteName.slice(0, 120),
                sourceUrl: url,
            });
        }

        if (action === 'sync_feed') {
            const keyword = String(body?.keywordFilter || '').trim().toLowerCase();
            const { text, contentType } = await fetchBoundedText(url);
            let items = parseFeedItems(text, contentType);
            if (keyword) {
                items = items.filter((item) =>
                    `${item.title} ${item.summary} ${item.link}`.toLowerCase().includes(keyword),
                );
            }
            return jsonResponse({
                items,
                totalMatched: items.length,
                sourceUrl: url,
            });
        }

        return jsonResponse({ error: 'Acción no soportada.' }, 400);
    } catch (err: unknown) {
        const message =
            err instanceof Error ? err.message : 'No se pudo consultar la fuente externa.';
        return jsonResponse({ error: message }, 502);
    }
});
