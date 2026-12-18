// ==============================================================================
// ATELIER DIGITAL — LECTOR EDITORIAL SEGURO PARA SALÓN PRIVADO M09
// Archivo: src/services/portalEditorialService.ts
// ==============================================================================
// Lee exclusivamente contenido editorial publicado (público + VIP M09) desde
// editorial_events y editorial_posts, sin importar editorial_sources ni Storage.
// Mantiene intacto el aislamiento estático de JRN-T05 y P2-T10.
// ==============================================================================

import { supabase } from '../supabase';
import {
    EditorialCategory,
    EditorialEvent,
    EditorialEventStatus,
    EditorialPost,
    EditorialPostLanguage,
    EditorialPostOrigin,
    EditorialPublicationStatus,
} from '../types/editorial';
import {
    cloneSeedEditorialEvents,
    cloneSeedEditorialPosts,
} from '../data/editorialDefaults';
import {
    filterPortalEditorialEvents,
    filterPortalEditorialPosts,
    isSafeHttpsUrl,
    normalizeEditorialGallery,
} from '../utils/editorialHelpers';

const PORTAL_EVENT_BASE_COLS = [
    'id',
    'slug',
    'title_es',
    'title_en',
    'subtitle_es',
    'subtitle_en',
    'summary_es',
    'summary_en',
    'content_es',
    'content_en',
    'cta_label_es',
    'cta_label_en',
    'collection_name',
    'organizer_name',
    'event_date',
    'event_time_label',
    'location_name',
    'location_address',
    'category',
    'event_status',
    'hero_image_path',
    'hero_image_alt_es',
    'hero_image_alt_en',
    'gallery',
    'external_url',
    'is_published',
    'is_featured',
    'display_order',
].join(', ');

const PORTAL_POST_BASE_COLS = [
    'id',
    'slug',
    'title_es',
    'title_en',
    'summary_es',
    'summary_en',
    'content_es',
    'content_en',
    'category',
    'primary_language',
    'published_date',
    'cover_image_path',
    'cover_image_alt_es',
    'cover_image_alt_en',
    'gallery',
    'external_source_url',
    'external_source_name',
    'related_event_id',
    'origin_type',
    'publication_status',
    'is_featured',
    'display_order',
].join(', ');

function isMissingColumn(error: { code?: string; message?: string } | null | undefined): boolean {
    if (!error) return false;
    const code = String(error.code || '').toUpperCase();
    const msg = String(error.message || '');
    return code === '42703' || /column .* does not exist/i.test(msg);
}

function normalizePortalEventRow(raw: Record<string, unknown>): EditorialEvent {
    return {
        id: String(raw.id || ''),
        slug: String(raw.slug || ''),
        title_es: String(raw.title_es || ''),
        title_en: String(raw.title_en || ''),
        subtitle_es: String(raw.subtitle_es || ''),
        subtitle_en: String(raw.subtitle_en || ''),
        summary_es: String(raw.summary_es || ''),
        summary_en: String(raw.summary_en || ''),
        content_es: String(raw.content_es || ''),
        content_en: String(raw.content_en || ''),
        cta_label_es: String(raw.cta_label_es || 'CONOCE EL EVENTO'),
        cta_label_en: String(raw.cta_label_en || 'DISCOVER THE EVENT'),
        collection_name: String(raw.collection_name || ''),
        organizer_name: String(raw.organizer_name || ''),
        event_date: raw.event_date ? String(raw.event_date).slice(0, 10) : null,
        event_time_label: String(raw.event_time_label || ''),
        location_name: String(raw.location_name || ''),
        location_address: String(raw.location_address || ''),
        category: (raw.category as EditorialCategory) || 'runway_events',
        event_status: (raw.event_status as EditorialEventStatus) || 'upcoming',
        hero_image_path: String(raw.hero_image_path || ''),
        hero_image_alt_es: String(raw.hero_image_alt_es || ''),
        hero_image_alt_en: String(raw.hero_image_alt_en || ''),
        gallery: normalizeEditorialGallery(raw.gallery),
        external_url:
            typeof raw.external_url === 'string' && isSafeHttpsUrl(raw.external_url)
                ? raw.external_url.trim()
                : null,
        is_published: Boolean(raw.is_published),
        is_featured: Boolean(raw.is_featured),
        vip_portal_only: Boolean(raw.vip_portal_only),
        display_order: Number.isFinite(Number(raw.display_order))
            ? Math.round(Number(raw.display_order))
            : 0,
        seo_title_es: '',
        seo_title_en: '',
        seo_description_es: '',
        seo_description_en: '',
    };
}

function normalizePortalPostRow(raw: Record<string, unknown>): EditorialPost {
    return {
        id: String(raw.id || ''),
        slug: String(raw.slug || ''),
        title_es: String(raw.title_es || ''),
        title_en: String(raw.title_en || ''),
        summary_es: String(raw.summary_es || ''),
        summary_en: String(raw.summary_en || ''),
        content_es: String(raw.content_es || ''),
        content_en: String(raw.content_en || ''),
        category: (raw.category as EditorialCategory) || 'runway_events',
        primary_language: (raw.primary_language as EditorialPostLanguage) || 'both',
        published_date: String(raw.published_date || new Date().toISOString().slice(0, 10)).slice(
            0,
            10,
        ),
        cover_image_path: String(raw.cover_image_path || ''),
        cover_image_alt_es: String(raw.cover_image_alt_es || ''),
        cover_image_alt_en: String(raw.cover_image_alt_en || ''),
        gallery: normalizeEditorialGallery(raw.gallery),
        external_source_url:
            typeof raw.external_source_url === 'string' && isSafeHttpsUrl(raw.external_source_url)
                ? raw.external_source_url.trim()
                : null,
        external_source_name: String(raw.external_source_name || ''),
        related_event_id: raw.related_event_id ? String(raw.related_event_id) : null,
        origin_type: (raw.origin_type as EditorialPostOrigin) || 'manual',
        publication_status: (raw.publication_status as EditorialPublicationStatus) || 'published',
        is_featured: Boolean(raw.is_featured),
        vip_portal_only: Boolean(raw.vip_portal_only),
        display_order: Number.isFinite(Number(raw.display_order))
            ? Math.round(Number(raw.display_order))
            : 0,
        seo_title_es: '',
        seo_title_en: '',
        seo_description_es: '',
        seo_description_en: '',
    };
}

export interface PortalEditorialBundle {
    events: EditorialEvent[];
    posts: EditorialPost[];
    usingSeedFallback: boolean;
}

async function queryEditorialTable(
    tableName: 'editorial_events' | 'editorial_posts',
    columns: string,
    statusColumn: 'is_published' | 'publication_status',
    statusValue: boolean | 'published',
    dateColumn: 'event_date' | 'published_date',
): Promise<{
    data: Record<string, unknown>[] | null;
    error: { code?: string; message?: string } | null;
}> {
    const res = await (supabase.from(tableName) as any)
        .select(columns)
        .eq(statusColumn, statusValue)
        .order('is_featured', { ascending: false })
        .order('display_order', { ascending: true })
        .order(dateColumn, { ascending: false });
    return {
        data: (res?.data as Record<string, unknown>[] | null) ?? null,
        error: (res?.error as { code?: string; message?: string } | null) ?? null,
    };
}

/**
 * Consulta segura de eventos y artículos publicados para clientas del Salón M09,
 * incluyendo publicaciones exclusivas VIP si la migración Opción B ya está activa.
 */
export async function fetchPortalEditorialBundle(): Promise<PortalEditorialBundle> {
    try {
        let [eventsRes, postsRes] = await Promise.all([
            queryEditorialTable(
                'editorial_events',
                `${PORTAL_EVENT_BASE_COLS}, vip_portal_only`,
                'is_published',
                true,
                'event_date',
            ),
            queryEditorialTable(
                'editorial_posts',
                `${PORTAL_POST_BASE_COLS}, vip_portal_only`,
                'publication_status',
                'published',
                'published_date',
            ),
        ]);

        if (isMissingColumn(eventsRes.error) || isMissingColumn(postsRes.error)) {
            [eventsRes, postsRes] = await Promise.all([
                queryEditorialTable(
                    'editorial_events',
                    PORTAL_EVENT_BASE_COLS,
                    'is_published',
                    true,
                    'event_date',
                ),
                queryEditorialTable(
                    'editorial_posts',
                    PORTAL_POST_BASE_COLS,
                    'publication_status',
                    'published',
                    'published_date',
                ),
            ]);
        }

        if (eventsRes.error || postsRes.error) {
            return {
                events: filterPortalEditorialEvents(cloneSeedEditorialEvents()),
                posts: filterPortalEditorialPosts(cloneSeedEditorialPosts()),
                usingSeedFallback: true,
            };
        }

        const events = filterPortalEditorialEvents(
            (eventsRes.data || []).map(normalizePortalEventRow),
        );
        const posts = filterPortalEditorialPosts(
            (postsRes.data || []).map(normalizePortalPostRow),
        );

        return {
            events,
            posts,
            usingSeedFallback: false,
        };
    } catch {
        return {
            events: filterPortalEditorialEvents(cloneSeedEditorialEvents()),
            posts: filterPortalEditorialPosts(cloneSeedEditorialPosts()),
            usingSeedFallback: true,
        };
    }
}
