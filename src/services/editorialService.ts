// ==============================================================================
// ATELIER DIGITAL — SERVICIO EDITORIAL: THE JOURNAL (EVENTOS, NOTICIAS Y PRENSA)
// Archivo: src/services/editorialService.ts
// ==============================================================================
// Gestiona lectura pública (estrictamente contenido publicado), administración
// (admin/designer vía RLS + verificación de rol), importación de borradores desde
// URL y actualización manual de fuentes RSS/Atom/WP-JSON (siempre en borrador).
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
    EditorialSource,
    EditorialSourceType,
    ParsedFeedDraftItem,
    UrlDraftMetadata,
} from '../types/editorial';
import {
    cloneSeedEditorialEvents,
    cloneSeedEditorialPosts,
    cloneSeedEditorialSources,
} from '../data/editorialDefaults';
import {
    filterPublicEvents,
    filterPublicPosts,
    isSafeHttpsUrl,
    normalizeEditorialGallery,
    slugifyEditorialText,
    validateEditorialEventDraft,
    validateEditorialPostDraft,
    validateEditorialSourceDraft,
} from '../utils/editorialHelpers';

export interface EditorialServiceOptions {
    dbClient?: any;
}

const EVENT_SELECT_BASE_COLUMNS = [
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
    'seo_title_es',
    'seo_title_en',
    'seo_description_es',
    'seo_description_en',
    'created_at',
    'updated_at',
    'updated_by',
].join(', ');

const EVENT_SELECT_COLUMNS = `${EVENT_SELECT_BASE_COLUMNS}, vip_portal_only`;

const POST_SELECT_BASE_COLUMNS = [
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
    'seo_title_es',
    'seo_title_en',
    'seo_description_es',
    'seo_description_en',
    'created_at',
    'updated_at',
    'updated_by',
].join(', ');

const POST_SELECT_COLUMNS = `${POST_SELECT_BASE_COLUMNS}, vip_portal_only`;

const SOURCE_SELECT_COLUMNS = [
    'id',
    'name',
    'source_url',
    'source_type',
    'keyword_filter',
    'is_active',
    'last_checked_at',
    'last_status',
    'last_error',
    'created_at',
    'updated_at',
].join(', ');

function isMissingColumnError(error: { code?: string; message?: string } | null | undefined): boolean {
    if (!error) return false;
    const code = String(error.code || '').toUpperCase();
    const msg = String(error.message || '');
    return code === '42703' || /column .* does not exist/i.test(msg);
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
    if (!error) return false;
    const code = String(error.code || '').toUpperCase();
    const msg = String(error.message || '');
    return (
        code === '42P01' ||
        code === 'PGRST205' ||
        /relation .* does not exist/i.test(msg) ||
        /could not find the table/i.test(msg)
    );
}

function normalizeEventRow(raw: Record<string, unknown>): EditorialEvent {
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
        display_order: Number.isFinite(Number(raw.display_order)) ? Math.round(Number(raw.display_order)) : 0,
        seo_title_es: String(raw.seo_title_es || ''),
        seo_title_en: String(raw.seo_title_en || ''),
        seo_description_es: String(raw.seo_description_es || ''),
        seo_description_en: String(raw.seo_description_en || ''),
        created_at: raw.created_at ? String(raw.created_at) : undefined,
        updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
        updated_by: raw.updated_by ? String(raw.updated_by) : null,
    };
}

function normalizePostRow(raw: Record<string, unknown>): EditorialPost {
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
        published_date: String(raw.published_date || new Date().toISOString().slice(0, 10)).slice(0, 10),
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
        publication_status: (raw.publication_status as EditorialPublicationStatus) || 'draft',
        is_featured: Boolean(raw.is_featured),
        vip_portal_only: Boolean(raw.vip_portal_only),
        display_order: Number.isFinite(Number(raw.display_order)) ? Math.round(Number(raw.display_order)) : 0,
        seo_title_es: String(raw.seo_title_es || ''),
        seo_title_en: String(raw.seo_title_en || ''),
        seo_description_es: String(raw.seo_description_es || ''),
        seo_description_en: String(raw.seo_description_en || ''),
        created_at: raw.created_at ? String(raw.created_at) : undefined,
        updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
        updated_by: raw.updated_by ? String(raw.updated_by) : null,
    };
}

function normalizeSourceRow(raw: Record<string, unknown>): EditorialSource {
    return {
        id: String(raw.id || ''),
        name: String(raw.name || ''),
        source_url: String(raw.source_url || ''),
        source_type: (raw.source_type as EditorialSourceType) || 'rss',
        keyword_filter: String(raw.keyword_filter || ''),
        is_active: Boolean(raw.is_active),
        last_checked_at: raw.last_checked_at ? String(raw.last_checked_at) : null,
        last_status: String(raw.last_status || 'idle'),
        last_error: raw.last_error ? String(raw.last_error) : null,
        created_at: raw.created_at ? String(raw.created_at) : undefined,
        updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
    };
}

async function verifyAdminOrDesigner(
    client: any,
): Promise<{ ok: boolean; userId?: string; error?: string }> {
    const { data: authData, error: authErr } = await client.auth.getUser();
    if (authErr || !authData?.user) {
        return {
            ok: false,
            error: 'Sesión no válida o expirada. Vuelve a iniciar sesión.',
        };
    }
    const { data: profileRow, error: profileErr } = await client
        .from('profiles')
        .select('role')
        .eq('id', authData.user.id)
        .maybeSingle();

    if (profileErr || !profileRow || !['admin', 'designer'].includes(profileRow.role)) {
        return {
            ok: false,
            error: 'Acceso denegado: solo administración o la diseñadora pueden editar The Journal.',
        };
    }

    return { ok: true, userId: authData.user.id };
}

// ==============================================================================
// LECTURA PÚBLICA (ESTRICTAMENTE CONTENIDO PUBLICADO — CERO BORRADORES)
// ==============================================================================

export async function fetchPublicEditorialBundle(
    options?: EditorialServiceOptions,
): Promise<{
    events: EditorialEvent[];
    posts: EditorialPost[];
    usingSeedFallback: boolean;
    error: string | null;
}> {
    const client = options?.dbClient || supabase;
    try {
        let [eventsRes, postsRes] = await Promise.all([
            client
                .from('editorial_events')
                .select(EVENT_SELECT_COLUMNS)
                .eq('is_published', true)
                .order('is_featured', { ascending: false })
                .order('display_order', { ascending: true })
                .order('event_date', { ascending: false }),
            client
                .from('editorial_posts')
                .select(POST_SELECT_COLUMNS)
                .eq('publication_status', 'published')
                .order('is_featured', { ascending: false })
                .order('display_order', { ascending: true })
                .order('published_date', { ascending: false }),
        ]);

        if (isMissingColumnError(eventsRes.error) || isMissingColumnError(postsRes.error)) {
            [eventsRes, postsRes] = await Promise.all([
                client
                    .from('editorial_events')
                    .select(EVENT_SELECT_BASE_COLUMNS)
                    .eq('is_published', true)
                    .order('is_featured', { ascending: false })
                    .order('display_order', { ascending: true })
                    .order('event_date', { ascending: false }),
                client
                    .from('editorial_posts')
                    .select(POST_SELECT_BASE_COLUMNS)
                    .eq('publication_status', 'published')
                    .order('is_featured', { ascending: false })
                    .order('display_order', { ascending: true })
                    .order('published_date', { ascending: false }),
            ]);
        }

        if (isMissingTableError(eventsRes.error) || isMissingTableError(postsRes.error)) {
            return {
                events: filterPublicEvents(cloneSeedEditorialEvents()),
                posts: filterPublicPosts(cloneSeedEditorialPosts()),
                usingSeedFallback: true,
                error: null,
            };
        }

        if (eventsRes.error || postsRes.error) {
            return {
                events: filterPublicEvents(cloneSeedEditorialEvents()),
                posts: filterPublicPosts(cloneSeedEditorialPosts()),
                usingSeedFallback: true,
                error: eventsRes.error?.message || postsRes.error?.message || null,
            };
        }

        const events = filterPublicEvents(
            ((eventsRes.data || []) as Record<string, unknown>[]).map(normalizeEventRow),
        );
        const posts = filterPublicPosts(
            ((postsRes.data || []) as Record<string, unknown>[]).map(normalizePostRow),
        );

        return {
            events,
            posts,
            usingSeedFallback: false,
            error: null,
        };
    } catch {
        return {
            events: filterPublicEvents(cloneSeedEditorialEvents()),
            posts: filterPublicPosts(cloneSeedEditorialPosts()),
            usingSeedFallback: true,
            error: null,
        };
    }
}

export async function fetchPublicEventBySlug(
    slug: string,
    options?: EditorialServiceOptions,
): Promise<{ event: EditorialEvent | null; relatedPosts: EditorialPost[]; usingSeedFallback: boolean }> {
    const bundle = await fetchPublicEditorialBundle(options);
    const cleanSlug = (slug || '').trim().toLowerCase();
    const found = bundle.events.find((e) => e.slug.toLowerCase() === cleanSlug) || null;
    const relatedPosts = found
        ? bundle.posts.filter(
              (p) => p.related_event_id === found.id || p.category === found.category,
          )
        : [];
    return {
        event: found,
        relatedPosts,
        usingSeedFallback: bundle.usingSeedFallback,
    };
}

export async function fetchPublicPostBySlug(
    slug: string,
    options?: EditorialServiceOptions,
): Promise<{ post: EditorialPost | null; relatedEvent: EditorialEvent | null; usingSeedFallback: boolean }> {
    const bundle = await fetchPublicEditorialBundle(options);
    const cleanSlug = (slug || '').trim().toLowerCase();
    const found = bundle.posts.find((p) => p.slug.toLowerCase() === cleanSlug) || null;
    const relatedEvent =
        found?.related_event_id
            ? bundle.events.find((e) => e.id === found.related_event_id) || null
            : bundle.events[0] || null;
    return {
        post: found,
        relatedEvent,
        usingSeedFallback: bundle.usingSeedFallback,
    };
}

// ==============================================================================
// LECTURA Y ESCRITURA ADMINISTRATIVA (ADMIN + DESIGNER)
// ==============================================================================

export async function fetchAdminEditorialBundle(
    options?: EditorialServiceOptions,
): Promise<{
    events: EditorialEvent[];
    posts: EditorialPost[];
    sources: EditorialSource[];
    schemaPendingMigration: boolean;
    error: string | null;
}> {
    const client = options?.dbClient || supabase;
    try {
        let [eventsRes, postsRes, sourcesRes] = await Promise.all([
            client
                .from('editorial_events')
                .select(EVENT_SELECT_COLUMNS)
                .order('is_featured', { ascending: false })
                .order('display_order', { ascending: true })
                .order('created_at', { ascending: false }),
            client
                .from('editorial_posts')
                .select(POST_SELECT_COLUMNS)
                .order('is_featured', { ascending: false })
                .order('display_order', { ascending: true })
                .order('published_date', { ascending: false }),
            client
                .from('editorial_sources')
                .select(SOURCE_SELECT_COLUMNS)
                .order('created_at', { ascending: true }),
        ]);

        if (isMissingColumnError(eventsRes.error) || isMissingColumnError(postsRes.error)) {
            [eventsRes, postsRes] = await Promise.all([
                client
                    .from('editorial_events')
                    .select(EVENT_SELECT_BASE_COLUMNS)
                    .order('is_featured', { ascending: false })
                    .order('display_order', { ascending: true })
                    .order('created_at', { ascending: false }),
                client
                    .from('editorial_posts')
                    .select(POST_SELECT_BASE_COLUMNS)
                    .order('is_featured', { ascending: false })
                    .order('display_order', { ascending: true })
                    .order('published_date', { ascending: false }),
            ]);
        }

        if (
            isMissingTableError(eventsRes.error) ||
            isMissingTableError(postsRes.error) ||
            isMissingTableError(sourcesRes.error)
        ) {
            return {
                events: cloneSeedEditorialEvents(),
                posts: cloneSeedEditorialPosts(),
                sources: cloneSeedEditorialSources(),
                schemaPendingMigration: true,
                error: null,
            };
        }

        if (eventsRes.error || postsRes.error || sourcesRes.error) {
            return {
                events: [],
                posts: [],
                sources: [],
                schemaPendingMigration: false,
                error:
                    eventsRes.error?.message ||
                    postsRes.error?.message ||
                    sourcesRes.error?.message ||
                    'Error consultando contenido editorial.',
            };
        }

        return {
            events: ((eventsRes.data || []) as Record<string, unknown>[]).map(normalizeEventRow),
            posts: ((postsRes.data || []) as Record<string, unknown>[]).map(normalizePostRow),
            sources: ((sourcesRes.data || []) as Record<string, unknown>[]).map(normalizeSourceRow),
            schemaPendingMigration: false,
            error: null,
        };
    } catch (err: unknown) {
        return {
            events: [],
            posts: [],
            sources: [],
            schemaPendingMigration: false,
            error: err instanceof Error ? err.message : 'Error consultando el gestor editorial.',
        };
    }
}

export async function saveEditorialEvent(
    draft: EditorialEvent,
    options?: EditorialServiceOptions,
): Promise<{ success: boolean; data?: EditorialEvent; error: string | null }> {
    const preparedSlug = draft.slug.trim() || slugifyEditorialText(draft.title_es);
    const normalizedDraft: EditorialEvent = {
        ...draft,
        slug: preparedSlug,
        gallery: normalizeEditorialGallery(draft.gallery),
    };
    const check = validateEditorialEventDraft(normalizedDraft);
    if (!check.isValid) {
        return { success: false, error: Object.values(check.errors)[0] };
    }

    const client = options?.dbClient || supabase;
    const authCheck = await verifyAdminOrDesigner(client);
    if (!authCheck.ok) {
        return { success: false, error: authCheck.error || 'Acceso denegado.' };
    }

    const isExistingUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        normalizedDraft.id,
    );

    const payload: Record<string, unknown> = {
        slug: normalizedDraft.slug.trim(),
        title_es: normalizedDraft.title_es.trim(),
        title_en: normalizedDraft.title_en.trim(),
        subtitle_es: normalizedDraft.subtitle_es.trim(),
        subtitle_en: normalizedDraft.subtitle_en.trim(),
        summary_es: normalizedDraft.summary_es.trim(),
        summary_en: normalizedDraft.summary_en.trim(),
        content_es: normalizedDraft.content_es.trim(),
        content_en: normalizedDraft.content_en.trim(),
        cta_label_es: normalizedDraft.cta_label_es.trim() || 'CONOCE EL EVENTO',
        cta_label_en: normalizedDraft.cta_label_en.trim() || 'DISCOVER THE EVENT',
        collection_name: normalizedDraft.collection_name.trim(),
        organizer_name: normalizedDraft.organizer_name.trim(),
        event_date: normalizedDraft.event_date?.trim() || null,
        event_time_label: normalizedDraft.event_time_label.trim(),
        location_name: normalizedDraft.location_name.trim(),
        location_address: normalizedDraft.location_address.trim(),
        category: normalizedDraft.category,
        event_status: normalizedDraft.event_status,
        hero_image_path: normalizedDraft.hero_image_path.trim(),
        hero_image_alt_es: normalizedDraft.hero_image_alt_es.trim(),
        hero_image_alt_en: normalizedDraft.hero_image_alt_en.trim(),
        gallery: normalizedDraft.gallery,
        external_url: normalizedDraft.external_url?.trim() || null,
        is_published: Boolean(normalizedDraft.is_published),
        is_featured: Boolean(normalizedDraft.is_featured),
        vip_portal_only: Boolean(normalizedDraft.vip_portal_only),
        display_order: Math.round(Number(normalizedDraft.display_order || 0)),
        seo_title_es: normalizedDraft.seo_title_es.trim(),
        seo_title_en: normalizedDraft.seo_title_en.trim(),
        seo_description_es: normalizedDraft.seo_description_es.trim(),
        seo_description_en: normalizedDraft.seo_description_en.trim(),
        updated_at: new Date().toISOString(),
        updated_by: authCheck.userId || null,
    };

    try {
        const executeWrite = (targetPayload: Record<string, unknown>, cols: string) =>
            isExistingUuid
                ? client
                      .from('editorial_events')
                      .update(targetPayload)
                      .eq('id', normalizedDraft.id)
                      .select(cols)
                      .single()
                : client
                      .from('editorial_events')
                      .insert(targetPayload)
                      .select(cols)
                      .single();

        let { data, error } = await executeWrite(payload, EVENT_SELECT_COLUMNS);
        if (error && isMissingColumnError(error)) {
            if (normalizedDraft.vip_portal_only || normalizedDraft.category === 'vip_privileges') {
                return {
                    success: false,
                    error: 'Para guardar Privilegios/Visibilidad VIP M09 falta aplicar la migración SQL de Opción B en Supabase.',
                };
            }
            const legacyPayload = { ...payload };
            delete legacyPayload.vip_portal_only;
            ({ data, error } = await executeWrite(legacyPayload, EVENT_SELECT_BASE_COLUMNS));
        }

        if (error) {
            if (isMissingTableError(error)) {
                return {
                    success: false,
                    error: 'La migración SQL de The Journal aún no ha sido aplicada en Supabase Producción.',
                };
            }
            return { success: false, error: error.message };
        }

        return {
            success: true,
            data: normalizeEventRow(data as Record<string, unknown>),
            error: null,
        };
    } catch (err: unknown) {
        return {
            success: false,
            error: err instanceof Error ? err.message : 'Error guardando evento.',
        };
    }
}

export async function deleteEditorialEvent(
    eventId: string,
    options?: EditorialServiceOptions,
): Promise<{ success: boolean; error: string | null }> {
    const client = options?.dbClient || supabase;
    const authCheck = await verifyAdminOrDesigner(client);
    if (!authCheck.ok) {
        return { success: false, error: authCheck.error || 'Acceso denegado.' };
    }
    const { error } = await client.from('editorial_events').delete().eq('id', eventId);
    if (error) return { success: false, error: error.message };
    return { success: true, error: null };
}

export async function saveEditorialPost(
    draft: EditorialPost,
    options?: EditorialServiceOptions,
): Promise<{ success: boolean; data?: EditorialPost; error: string | null }> {
    const preparedSlug = draft.slug.trim() || slugifyEditorialText(draft.title_es);
    const normalizedDraft: EditorialPost = {
        ...draft,
        slug: preparedSlug,
        gallery: normalizeEditorialGallery(draft.gallery),
    };
    const check = validateEditorialPostDraft(normalizedDraft);
    if (!check.isValid) {
        return { success: false, error: Object.values(check.errors)[0] };
    }

    const client = options?.dbClient || supabase;
    const authCheck = await verifyAdminOrDesigner(client);
    if (!authCheck.ok) {
        return { success: false, error: authCheck.error || 'Acceso denegado.' };
    }

    const isExistingUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        normalizedDraft.id,
    );

    const payload: Record<string, unknown> = {
        slug: normalizedDraft.slug.trim(),
        title_es: normalizedDraft.title_es.trim(),
        title_en: normalizedDraft.title_en.trim(),
        summary_es: normalizedDraft.summary_es.trim(),
        summary_en: normalizedDraft.summary_en.trim(),
        content_es: normalizedDraft.content_es.trim(),
        content_en: normalizedDraft.content_en.trim(),
        category: normalizedDraft.category,
        primary_language: normalizedDraft.primary_language,
        published_date: normalizedDraft.published_date || new Date().toISOString().slice(0, 10),
        cover_image_path: normalizedDraft.cover_image_path.trim(),
        cover_image_alt_es: normalizedDraft.cover_image_alt_es.trim(),
        cover_image_alt_en: normalizedDraft.cover_image_alt_en.trim(),
        gallery: normalizedDraft.gallery,
        external_source_url: normalizedDraft.external_source_url?.trim() || null,
        external_source_name: normalizedDraft.external_source_name.trim(),
        related_event_id: normalizedDraft.related_event_id || null,
        origin_type: normalizedDraft.origin_type || 'manual',
        publication_status: normalizedDraft.publication_status || 'draft',
        is_featured: Boolean(normalizedDraft.is_featured),
        vip_portal_only: Boolean(normalizedDraft.vip_portal_only),
        display_order: Math.round(Number(normalizedDraft.display_order || 0)),
        seo_title_es: normalizedDraft.seo_title_es.trim(),
        seo_title_en: normalizedDraft.seo_title_en.trim(),
        seo_description_es: normalizedDraft.seo_description_es.trim(),
        seo_description_en: normalizedDraft.seo_description_en.trim(),
        updated_at: new Date().toISOString(),
        updated_by: authCheck.userId || null,
    };

    try {
        const executeWrite = (targetPayload: Record<string, unknown>, cols: string) =>
            isExistingUuid
                ? client
                      .from('editorial_posts')
                      .update(targetPayload)
                      .eq('id', normalizedDraft.id)
                      .select(cols)
                      .single()
                : client
                      .from('editorial_posts')
                      .insert(targetPayload)
                      .select(cols)
                      .single();

        let { data, error } = await executeWrite(payload, POST_SELECT_COLUMNS);
        if (error && isMissingColumnError(error)) {
            if (normalizedDraft.vip_portal_only || normalizedDraft.category === 'vip_privileges') {
                return {
                    success: false,
                    error: 'Para guardar Privilegios/Visibilidad VIP M09 falta aplicar la migración SQL de Opción B en Supabase.',
                };
            }
            const legacyPayload = { ...payload };
            delete legacyPayload.vip_portal_only;
            ({ data, error } = await executeWrite(legacyPayload, POST_SELECT_BASE_COLUMNS));
        }

        if (error) {
            if (isMissingTableError(error)) {
                return {
                    success: false,
                    error: 'La migración SQL de The Journal aún no ha sido aplicada en Supabase Producción.',
                };
            }
            return { success: false, error: error.message };
        }

        return {
            success: true,
            data: normalizePostRow(data as Record<string, unknown>),
            error: null,
        };
    } catch (err: unknown) {
        return {
            success: false,
            error: err instanceof Error ? err.message : 'Error guardando publicación.',
        };
    }
}

export async function deleteEditorialPost(
    postId: string,
    options?: EditorialServiceOptions,
): Promise<{ success: boolean; error: string | null }> {
    const client = options?.dbClient || supabase;
    const authCheck = await verifyAdminOrDesigner(client);
    if (!authCheck.ok) {
        return { success: false, error: authCheck.error || 'Acceso denegado.' };
    }
    const { error } = await client.from('editorial_posts').delete().eq('id', postId);
    if (error) return { success: false, error: error.message };
    return { success: true, error: null };
}

export async function saveEditorialSource(
    draft: Partial<EditorialSource>,
    options?: EditorialServiceOptions,
): Promise<{ success: boolean; data?: EditorialSource; error: string | null }> {
    const check = validateEditorialSourceDraft(draft);
    if (!check.isValid) {
        return { success: false, error: Object.values(check.errors)[0] };
    }

    const client = options?.dbClient || supabase;
    const authCheck = await verifyAdminOrDesigner(client);
    if (!authCheck.ok) {
        return { success: false, error: authCheck.error || 'Acceso denegado.' };
    }

    const payload = {
        name: (draft.name || '').trim(),
        source_url: (draft.source_url || '').trim(),
        source_type: draft.source_type || 'rss',
        keyword_filter: (draft.keyword_filter || '').trim(),
        is_active: draft.is_active ?? true,
        updated_at: new Date().toISOString(),
    };

    const isExistingUuid =
        typeof draft.id === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(draft.id);

    const query = isExistingUuid
        ? client
              .from('editorial_sources')
              .update(payload)
              .eq('id', draft.id)
              .select(SOURCE_SELECT_COLUMNS)
              .single()
        : client
              .from('editorial_sources')
              .insert(payload)
              .select(SOURCE_SELECT_COLUMNS)
              .single();

    const { data, error } = await query;
    if (error) {
        if (isMissingTableError(error)) {
            return {
                success: false,
                error: 'La migración SQL de The Journal aún no ha sido aplicada en Supabase Producción.',
            };
        }
        return { success: false, error: error.message };
    }
    return { success: true, data: normalizeSourceRow(data as Record<string, unknown>), error: null };
}

export async function deleteEditorialSource(
    sourceId: string,
    options?: EditorialServiceOptions,
): Promise<{ success: boolean; error: string | null }> {
    const client = options?.dbClient || supabase;
    const authCheck = await verifyAdminOrDesigner(client);
    if (!authCheck.ok) {
        return { success: false, error: authCheck.error || 'Acceso denegado.' };
    }
    const { error } = await client.from('editorial_sources').delete().eq('id', sourceId);
    if (error) return { success: false, error: error.message };
    return { success: true, error: null };
}

// ==============================================================================
// IMPORTACIÓN DESDE URL Y ACTUALIZACIÓN DE FUENTES (SIEMPRE EN BORRADOR)
// ==============================================================================

export async function fetchUrlMetadataDraft(
    url: string,
    options?: EditorialServiceOptions,
): Promise<{ data: UrlDraftMetadata | null; error: string | null }> {
    const cleanUrl = (url || '').trim();
    if (!isSafeHttpsUrl(cleanUrl)) {
        return {
            data: null,
            error: 'Ingresa una URL pública segura con https:// para consultar metadatos.',
        };
    }

    const client = options?.dbClient || supabase;
    try {
        const { data, error } = await client.functions.invoke('editorial-source-sync', {
            body: { action: 'fetch_url_metadata', url: cleanUrl },
        });
        if (error) {
            return {
                data: null,
                error:
                    'No fue posible obtener metadatos automáticos (verifica que la Edge Function editorial-source-sync esté desplegada). Puedes completar el borrador manualmente.',
            };
        }
        if (data?.error) {
            return { data: null, error: String(data.error) };
        }
        return {
            data: {
                title: String(data?.title || ''),
                summary: String(data?.summary || ''),
                imageUrl: typeof data?.imageUrl === 'string' ? data.imageUrl : null,
                sourceName: String(data?.sourceName || ''),
                sourceUrl: cleanUrl,
            },
            error: null,
        };
    } catch {
        return {
            data: null,
            error:
                'El lector automático de metadatos requiere la Edge Function editorial-source-sync desplegada. Puedes continuar redactando manualmente.',
        };
    }
}

/**
 * Consulta una fuente oficial configurada (RSS/Atom/WP-JSON) y crea borradores
 * editables (publication_status = 'draft') sin duplicar URLs ya registradas.
 * JAMÁS publica contenido externo automáticamente.
 */
export async function syncEditorialSourceToDrafts(
    source: EditorialSource,
    existingSourceUrls: readonly string[],
    options?: EditorialServiceOptions,
): Promise<{ importedCount: number; skippedCount: number; error: string | null }> {
    const client = options?.dbClient || supabase;
    const authCheck = await verifyAdminOrDesigner(client);
    if (!authCheck.ok) {
        return { importedCount: 0, skippedCount: 0, error: authCheck.error || 'Acceso denegado.' };
    }

    try {
        const { data, error } = await client.functions.invoke('editorial-source-sync', {
            body: {
                action: 'sync_feed',
                url: source.source_url,
                keywordFilter: source.keyword_filter || '',
            },
        });

        if (error || data?.error) {
            return {
                importedCount: 0,
                skippedCount: 0,
                error:
                    data?.error ||
                    'La función editorial-source-sync no está desplegada o no pudo consultar el feed oficial.',
            };
        }

        const items: ParsedFeedDraftItem[] = Array.isArray(data?.items) ? data.items : [];
        const existingSet = new Set(existingSourceUrls.map((u) => u.trim().toLowerCase()));
        let importedCount = 0;
        let skippedCount = 0;

        for (const item of items) {
            const normUrl = item.link.trim().toLowerCase();
            if (existingSet.has(normUrl)) {
                skippedCount += 1;
                continue;
            }
            const slug = slugifyEditorialText(`${item.title}-${item.publishedDate}`);
            const saveRes = await saveEditorialPost(
                {
                    id: '',
                    slug,
                    title_es: item.title,
                    title_en: item.title,
                    summary_es: item.summary,
                    summary_en: item.summary,
                    content_es: item.summary,
                    content_en: item.summary,
                    category: 'press_interviews',
                    primary_language: 'both',
                    published_date: item.publishedDate || new Date().toISOString().slice(0, 10),
                    cover_image_path: '',
                    cover_image_alt_es: item.title,
                    cover_image_alt_en: item.title,
                    gallery: [],
                    external_source_url: item.link,
                    external_source_name: source.name,
                    related_event_id: null,
                    origin_type: 'feed_import',
                    // REGLA INQUEBRANTABLE: las novedades importadas SIEMPRE quedan como borrador
                    publication_status: 'draft',
                    is_featured: false,
                    display_order: 99,
                    seo_title_es: '',
                    seo_title_en: '',
                    seo_description_es: '',
                    seo_description_en: '',
                },
                { dbClient: client },
            );

            if (saveRes.success) {
                importedCount += 1;
                existingSet.add(normUrl);
            } else {
                skippedCount += 1;
            }
        }

        if (/^[0-9a-f-]{36}$/i.test(source.id)) {
            await client
                .from('editorial_sources')
                .update({
                    last_checked_at: new Date().toISOString(),
                    last_status: 'ok',
                    last_error: null,
                })
                .eq('id', source.id);
        }

        return { importedCount, skippedCount, error: null };
    } catch (err: unknown) {
        return {
            importedCount: 0,
            skippedCount: 0,
            error: err instanceof Error ? err.message : 'Error consultando fuentes oficiales.',
        };
    }
}
