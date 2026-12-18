// ==============================================================================
// ATELIER DIGITAL — HELPERS PUROS: THE JOURNAL (VALIDACIÓN, RESOLUCIÓN, RSS/OG)
// Archivo: src/utils/editorialHelpers.ts
// ==============================================================================
// Funciones puras de validación editorial sin llamadas remotas ni acceso a buckets.
// Espejan las reglas del SQL 20261207000000_editorial_journal_events_press.sql.
// ==============================================================================

import { ImageSourcePropType } from 'react-native';
import {
    EDITORIAL_CATEGORIES,
    EDITORIAL_EVENT_STATUSES,
    EDITORIAL_GALLERY_MAX_ITEMS,
    EDITORIAL_MEDIA_BUCKET,
    EditorialCategory,
    EditorialEvent,
    EditorialGalleryImage,
    EditorialPost,
    EditorialSource,
    ParsedFeedDraftItem,
    UrlDraftMetadata,
} from '../types/editorial';
import {
    LOCAL_EDITORIAL_ASSET_META,
    LOCAL_EDITORIAL_ASSETS,
} from '../data/editorialDefaults';
import { SupportedLandingLanguage } from '../i18n/landingTranslations';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SAFE_STORAGE_PATH_REGEX = /^[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp)$/i;

export function slugifyEditorialText(raw: string): string {
    const clean = (raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/-+/g, '-')
        .slice(0, 110);
    return clean.length >= 3 ? clean : `editorial-${Date.now().toString(36)}`;
}

export function isValidEditorialSlug(slug?: string | null): boolean {
    const s = (slug || '').trim();
    return s.length >= 3 && s.length <= 140 && SLUG_REGEX.test(s);
}

export function isSafeHttpsUrl(raw?: string | null): boolean {
    const clean = (raw || '').trim();
    if (!clean) return false;
    try {
        const parsed = new URL(clean);
        if (parsed.protocol !== 'https:') return false;
        const host = parsed.hostname.toLowerCase();
        if (
            host === 'localhost' ||
            host.endsWith('.localhost') ||
            host.endsWith('.local') ||
            host.endsWith('.internal') ||
            host.startsWith('127.') ||
            host.startsWith('10.') ||
            host.startsWith('192.168.') ||
            host.startsWith('169.254.') ||
            /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
        ) {
            return false;
        }
        return true;
    } catch {
        return false;
    }
}

export function isSafeEditorialImagePath(raw?: string | null): boolean {
    const clean = (raw || '').trim();
    if (!clean) return false;
    if (clean.includes('..') || clean.toLowerCase().includes('.svg')) return false;
    if (clean.startsWith('local:')) {
        return Boolean(LOCAL_EDITORIAL_ASSETS[clean]);
    }
    return SAFE_STORAGE_PATH_REGEX.test(clean);
}

function getSupabaseBaseUrl(): string {
    const envUrl =
        (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_SUPABASE_URL) || '';
    return envUrl.replace(/\/+$/, '');
}

/**
 * Resuelve de forma CSP-compatible ('self' o Storage de Supabase) la fuente de
 * imagen de un evento o artículo. Rechaza SVG, traversal y hosts externos no autorizados.
 */
export function resolveEditorialImageSource(
    imagePath?: string | null,
    supabaseUrlOverride?: string,
): ImageSourcePropType | null {
    const clean = (imagePath || '').trim();
    if (!clean || clean.includes('..') || clean.toLowerCase().includes('.svg')) {
        return null;
    }
    if (clean.startsWith('local:')) {
        const bundled = LOCAL_EDITORIAL_ASSETS[clean];
        return bundled ?? null;
    }
    if (!SAFE_STORAGE_PATH_REGEX.test(clean)) {
        return null;
    }
    const base = (supabaseUrlOverride || getSupabaseBaseUrl()).replace(/\/+$/, '');
    if (!base) return null;
    const normalizedPath = clean.replace(/^\/+/, '');
    return {
        uri: `${base}/storage/v1/object/public/${EDITORIAL_MEDIA_BUCKET}/${normalizedPath}`,
    };
}

export function resolveEditorialImagePublicUrl(
    imagePath?: string | null,
    supabaseUrlOverride?: string,
): string | null {
    const clean = (imagePath || '').trim();
    if (!clean || clean.startsWith('local:') || !SAFE_STORAGE_PATH_REGEX.test(clean)) {
        return null;
    }
    const base = (supabaseUrlOverride || getSupabaseBaseUrl()).replace(/\/+$/, '');
    if (!base) return null;
    return `${base}/storage/v1/object/public/${EDITORIAL_MEDIA_BUCKET}/${clean.replace(/^\/+/, '')}`;
}

export function getEditorialImageAspectRatio(
    imagePath?: string | null,
    explicitRatio?: number,
): number {
    if (typeof explicitRatio === 'number' && Number.isFinite(explicitRatio) && explicitRatio > 0.3 && explicitRatio < 3) {
        return explicitRatio;
    }
    if (imagePath && LOCAL_EDITORIAL_ASSET_META[imagePath]) {
        return LOCAL_EDITORIAL_ASSET_META[imagePath].aspectRatio;
    }
    return 0.75; // 3:4 editorial por defecto
}

export function pickLocalizedText(
    lang: SupportedLandingLanguage,
    esText?: string | null,
    enText?: string | null,
): string {
    const es = (esText || '').trim();
    const en = (enText || '').trim();
    if (lang === 'en') return en || es;
    return es || en;
}

export function formatEditorialDate(
    isoDate?: string | null,
    lang: SupportedLandingLanguage = 'es',
): string {
    if (!isoDate) return '';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
    if (!match) return isoDate;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const monthsEs = [
        'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
        'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
    ];
    const monthsEn = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December',
    ];
    if (month < 1 || month > 12) return isoDate;
    return lang === 'en'
        ? `${monthsEn[month - 1]} ${day}, ${year}`
        : `${day} de ${monthsEs[month - 1]} de ${year}`;
}

export function normalizeEditorialGallery(raw: unknown): EditorialGalleryImage[] {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: EditorialGalleryImage[] = [];

    for (const item of raw) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const obj = item as Record<string, unknown>;
        const id = typeof obj.id === 'string' ? obj.id.trim() : '';
        const imagePath = typeof obj.image_path === 'string' ? obj.image_path.trim() : '';
        if (!id || seen.has(id) || !isSafeEditorialImagePath(imagePath)) continue;
        seen.add(id);
        const order = Number(obj.sort_order);
        const ratio = Number(obj.aspect_ratio);
        out.push({
            id,
            image_path: imagePath,
            alt_es: typeof obj.alt_es === 'string' ? obj.alt_es.trim() : '',
            alt_en: typeof obj.alt_en === 'string' ? obj.alt_en.trim() : '',
            caption_es: typeof obj.caption_es === 'string' ? obj.caption_es.trim() : '',
            caption_en: typeof obj.caption_en === 'string' ? obj.caption_en.trim() : '',
            aspect_ratio:
                Number.isFinite(ratio) && ratio > 0.3 && ratio < 3 ? ratio : undefined,
            sort_order: Number.isFinite(order) && order >= 0 ? Math.round(order) : out.length + 1,
        });
        if (out.length >= EDITORIAL_GALLERY_MAX_ITEMS) break;
    }

    return out
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((item, idx) => ({ ...item, sort_order: idx + 1 }));
}

export function reorderGalleryImages(
    gallery: readonly EditorialGalleryImage[],
    id: string,
    direction: 'up' | 'down',
): EditorialGalleryImage[] {
    const sorted = [...gallery].sort((a, b) => a.sort_order - b.sort_order);
    const idx = sorted.findIndex((item) => item.id === id);
    if (idx === -1) return sorted;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sorted.length) return sorted;
    const copy = [...sorted];
    const tmp = copy[idx];
    copy[idx] = copy[swapIdx];
    copy[swapIdx] = tmp;
    return copy.map((item, i) => ({ ...item, sort_order: i + 1 }));
}

export function removeGalleryImage(
    gallery: readonly EditorialGalleryImage[],
    id: string,
): EditorialGalleryImage[] {
    return gallery
        .filter((item) => item.id !== id)
        .map((item, i) => ({ ...item, sort_order: i + 1 }));
}

/**
 * Filtra defensivamente eventos estrictamente publicados para vistas públicas
 * (excluye cualquier contenido marcado exclusivo para clientas VIP del Salón M09).
 */
export function filterPublicEvents(events: readonly EditorialEvent[]): EditorialEvent[] {
    return events
        .filter((e) => e.is_published === true && e.vip_portal_only !== true)
        .sort((a, b) => {
            if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
            if (a.display_order !== b.display_order) return a.display_order - b.display_order;
            return (b.event_date || '').localeCompare(a.event_date || '');
        });
}

/**
 * Filtra defensivamente publicaciones estrictamente en estado 'published'.
 * Jamás expone borradores ('draft'), archivadas ('archived') ni piezas VIP M09 al público.
 */
export function filterPublicPosts(
    posts: readonly EditorialPost[],
    category?: EditorialCategory | 'all',
): EditorialPost[] {
    return posts
        .filter(
            (p) =>
                p.publication_status === 'published' &&
                p.vip_portal_only !== true &&
                (!category || category === 'all' || p.category === category),
        )
        .sort((a, b) => {
            if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
            if (a.display_order !== b.display_order) return a.display_order - b.display_order;
            return (b.published_date || '').localeCompare(a.published_date || '');
        });
}

/**
 * Filtra eventos publicados accesibles dentro del Salón Privado M09 (públicos + exclusivos VIP).
 */
export function filterPortalEditorialEvents(events: readonly EditorialEvent[]): EditorialEvent[] {
    return events
        .filter((e) => e.is_published === true)
        .sort((a, b) => {
            if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
            if (Boolean(a.vip_portal_only) !== Boolean(b.vip_portal_only)) {
                return a.vip_portal_only ? -1 : 1;
            }
            if (a.display_order !== b.display_order) return a.display_order - b.display_order;
            return (b.event_date || '').localeCompare(a.event_date || '');
        });
}

/**
 * Filtra publicaciones en estado 'published' accesibles dentro del Salón Privado M09.
 */
export function filterPortalEditorialPosts(
    posts: readonly EditorialPost[],
    category?: EditorialCategory | 'all',
): EditorialPost[] {
    return posts
        .filter(
            (p) =>
                p.publication_status === 'published' &&
                (!category || category === 'all' || p.category === category),
        )
        .sort((a, b) => {
            if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
            if (Boolean(a.vip_portal_only) !== Boolean(b.vip_portal_only)) {
                return a.vip_portal_only ? -1 : 1;
            }
            if (a.display_order !== b.display_order) return a.display_order - b.display_order;
            return (b.published_date || '').localeCompare(a.published_date || '');
        });
}

export function validateEditorialEventDraft(
    draft: Partial<EditorialEvent>,
): { isValid: boolean; errors: Record<string, string> } {
    const errors: Record<string, string> = {};
    const titleEs = (draft.title_es || '').trim();
    const titleEn = (draft.title_en || '').trim();
    const slug = (draft.slug || '').trim();

    if (titleEs.length < 3 || titleEs.length > 220) {
        errors.title_es = 'El título en español debe tener entre 3 y 220 caracteres.';
    }
    if (titleEn.length < 3 || titleEn.length > 220) {
        errors.title_en = 'El título en inglés debe tener entre 3 y 220 caracteres.';
    }
    if (!isValidEditorialSlug(slug)) {
        errors.slug = 'El slug debe contener solo minúsculas, números y guiones (3-120 caracteres).';
    }
    if (!draft.category || !EDITORIAL_CATEGORIES.includes(draft.category)) {
        errors.category = 'Selecciona una categoría editorial válida.';
    }
    if (!draft.event_status || !EDITORIAL_EVENT_STATUSES.includes(draft.event_status)) {
        errors.event_status = 'Selecciona un estado válido para la línea de tiempo.';
    }
    if (draft.external_url && draft.external_url.trim().length > 0 && !isSafeHttpsUrl(draft.external_url)) {
        errors.external_url = 'El enlace externo debe ser una URL pública segura con https://.';
    }
    if (draft.hero_image_path && !isSafeEditorialImagePath(draft.hero_image_path)) {
        errors.hero_image_path = 'La imagen principal no tiene una ruta válida (PNG/JPG/WEBP sin SVG).';
    }
    if ((draft.gallery?.length ?? 0) > EDITORIAL_GALLERY_MAX_ITEMS) {
        errors.gallery = `La galería admite como máximo ${EDITORIAL_GALLERY_MAX_ITEMS} fotografías.`;
    }

    return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateEditorialPostDraft(
    draft: Partial<EditorialPost>,
): { isValid: boolean; errors: Record<string, string> } {
    const errors: Record<string, string> = {};
    const titleEs = (draft.title_es || '').trim();
    const titleEn = (draft.title_en || '').trim();
    const slug = (draft.slug || '').trim();

    if (titleEs.length < 3 || titleEs.length > 240) {
        errors.title_es = 'El título en español debe tener entre 3 y 240 caracteres.';
    }
    if (titleEn.length < 3 || titleEn.length > 240) {
        errors.title_en = 'El título en inglés debe tener entre 3 y 240 caracteres.';
    }
    if (!isValidEditorialSlug(slug)) {
        errors.slug = 'El slug debe contener solo minúsculas, números y guiones (3-140 caracteres).';
    }
    if (!draft.category || !EDITORIAL_CATEGORIES.includes(draft.category)) {
        errors.category = 'Selecciona una categoría válida.';
    }
    if (
        draft.external_source_url &&
        draft.external_source_url.trim().length > 0 &&
        !isSafeHttpsUrl(draft.external_source_url)
    ) {
        errors.external_source_url = 'La URL externa debe usar https:// y ser una dirección pública válida.';
    }
    if (draft.cover_image_path && !isSafeEditorialImagePath(draft.cover_image_path)) {
        errors.cover_image_path = 'La imagen de portada no tiene una ruta válida.';
    }

    return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateEditorialSourceDraft(
    draft: Partial<EditorialSource>,
): { isValid: boolean; errors: Record<string, string> } {
    const errors: Record<string, string> = {};
    const name = (draft.name || '').trim();
    if (name.length < 2 || name.length > 120) {
        errors.name = 'Ingresa un nombre descriptivo de la fuente (2 a 120 caracteres).';
    }
    if (!isSafeHttpsUrl(draft.source_url)) {
        errors.source_url = 'La fuente debe ser una URL pública segura con https://.';
    }
    return { isValid: Object.keys(errors).length === 0, errors };
}

// ==============================================================================
// PARSERS PUROS: OPEN GRAPH HTML + RSS 2.0 / ATOM / WP REST JSON
// ==============================================================================

function decodeXmlHtml(input: string): string {
    return (input || '')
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

function readTag(block: string, tag: string): string {
    const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
    return match ? decodeXmlHtml(match[1]) : '';
}

function readMetaTag(html: string, attr: 'property' | 'name', value: string): string {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m1 = html.match(
        new RegExp(`<meta[^>]*${attr}=["']${escaped}["'][^>]*content=["']([^"']+)["'][^>]*>`, 'i'),
    );
    const m2 = html.match(
        new RegExp(`<meta[^>]*content=["']([^"']+)["'][^>]*${attr}=["']${escaped}["'][^>]*>`, 'i'),
    );
    return m1 ? decodeXmlHtml(m1[1]) : m2 ? decodeXmlHtml(m2[1]) : '';
}

export function parseOpenGraphHtml(html: string, sourceUrl: string): UrlDraftMetadata {
    const title =
        readMetaTag(html, 'property', 'og:title') ||
        readMetaTag(html, 'name', 'twitter:title') ||
        readTag(html, 'title');
    const summary =
        readMetaTag(html, 'property', 'og:description') ||
        readMetaTag(html, 'name', 'description');
    const rawImage = readMetaTag(html, 'property', 'og:image');
    let hostname = '';
    try {
        hostname = new URL(sourceUrl).hostname.replace(/^www\./, '');
    } catch {
        hostname = '';
    }
    const sourceName = readMetaTag(html, 'property', 'og:site_name') || hostname;
    return {
        title: title.slice(0, 220),
        summary: summary.slice(0, 360),
        imageUrl: isSafeHttpsUrl(rawImage) ? rawImage : null,
        sourceName: sourceName.slice(0, 120),
        sourceUrl,
    };
}

export function parseEditorialFeedPayload(
    rawText: string,
    keywordFilter?: string | null,
): ParsedFeedDraftItem[] {
    const trimmed = (rawText || '').trim();
    if (!trimmed) return [];

    let items: ParsedFeedDraftItem[] = [];

    if (trimmed.startsWith('[')) {
        try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) {
                items = parsed
                    .slice(0, 20)
                    .map((post: Record<string, any>) => ({
                        title: decodeXmlHtml(String(post?.title?.rendered || post?.title || '')),
                        summary: decodeXmlHtml(String(post?.excerpt?.rendered || '')).slice(0, 320),
                        link: String(post?.link || '').trim(),
                        publishedDate: String(post?.date || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
                        imageUrl: null,
                    }))
                    .filter((item) => item.title.length >= 3 && isSafeHttpsUrl(item.link));
            }
        } catch {
            return [];
        }
    } else {
        const rssBlocks = trimmed.match(/<item\b[\s\S]*?<\/item>/gi) || [];
        for (const block of rssBlocks.slice(0, 20)) {
            const title = readTag(block, 'title');
            const link = readTag(block, 'link');
            const summary = readTag(block, 'description').slice(0, 320);
            const pubDateRaw = readTag(block, 'pubDate');
            const dt = pubDateRaw ? new Date(pubDateRaw) : null;
            const publishedDate =
                dt && !Number.isNaN(dt.getTime())
                    ? dt.toISOString().slice(0, 10)
                    : new Date().toISOString().slice(0, 10);
            if (title.length >= 3 && isSafeHttpsUrl(link)) {
                items.push({ title, summary, link, publishedDate, imageUrl: null });
            }
        }

        if (items.length === 0) {
            const atomBlocks = trimmed.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
            for (const block of atomBlocks.slice(0, 20)) {
                const title = readTag(block, 'title');
                const linkMatch = block.match(/<link[^>]*href=["'](https:\/\/[^"']+)["'][^>]*>/i);
                const link = linkMatch ? linkMatch[1] : '';
                const summary = (readTag(block, 'summary') || readTag(block, 'content')).slice(0, 320);
                const dateRaw = readTag(block, 'updated') || readTag(block, 'published');
                const publishedDate = dateRaw ? dateRaw.slice(0, 10) : new Date().toISOString().slice(0, 10);
                if (title.length >= 3 && isSafeHttpsUrl(link)) {
                    items.push({ title, summary, link, publishedDate, imageUrl: null });
                }
            }
        }
    }

    const kw = (keywordFilter || '').trim().toLowerCase();
    if (!kw) return items;
    return items.filter((item) =>
        `${item.title} ${item.summary} ${item.link}`.toLowerCase().includes(kw),
    );
}
