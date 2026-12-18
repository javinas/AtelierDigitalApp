// ==============================================================================
// ATELIER DIGITAL — TIPOS CANÓNICOS: THE JOURNAL (EVENTOS, NOTICIAS Y PRENSA)
// Archivo: src/types/editorial.ts
// ==============================================================================
// Contrato 1:1 con supabase/migrations/20261207000000_editorial_journal_events_press.sql.
// Sin dependencias de Storage ni cliente Supabase (seguro para cualquier grafo).
// ==============================================================================

export type EditorialCategory =
    | 'runway_events'
    | 'press_interviews'
    | 'collections_launches'
    | 'backstage_experiences'
    | 'awards_trajectory'
    | 'vip_privileges';

export type EditorialEventStatus =
    | 'upcoming'
    | 'preparing'
    | 'live'
    | 'completed'
    | 'gallery_published'
    | 'press_coverage';

export type EditorialPublicationStatus = 'draft' | 'published' | 'archived';

export type EditorialPostLanguage = 'es' | 'en' | 'both';

export type EditorialPostOrigin = 'manual' | 'url_import' | 'feed_import';

export type EditorialSourceType = 'rss' | 'atom' | 'wp_json';

export const EDITORIAL_CATEGORIES: readonly EditorialCategory[] = [
    'runway_events',
    'press_interviews',
    'collections_launches',
    'backstage_experiences',
    'awards_trajectory',
    'vip_privileges',
];

export const EDITORIAL_EVENT_STATUSES: readonly EditorialEventStatus[] = [
    'upcoming',
    'preparing',
    'live',
    'completed',
    'gallery_published',
    'press_coverage',
];

export const EDITORIAL_MEDIA_BUCKET = 'editorial-media';
export const EDITORIAL_MEDIA_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
export const EDITORIAL_MEDIA_ALLOWED_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
] as const;
export const EDITORIAL_MEDIA_ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
export const EDITORIAL_GALLERY_MAX_ITEMS = 24;

export interface EditorialGalleryImage {
    id: string;
    image_path: string;
    alt_es: string;
    alt_en: string;
    caption_es: string;
    caption_en: string;
    aspect_ratio?: number;
    sort_order: number;
}

export interface EditorialEvent {
    id: string;
    slug: string;
    title_es: string;
    title_en: string;
    subtitle_es: string;
    subtitle_en: string;
    summary_es: string;
    summary_en: string;
    content_es: string;
    content_en: string;
    cta_label_es: string;
    cta_label_en: string;
    collection_name: string;
    organizer_name: string;
    event_date: string | null;
    event_time_label: string;
    location_name: string;
    location_address: string;
    category: EditorialCategory;
    event_status: EditorialEventStatus;
    hero_image_path: string;
    hero_image_alt_es: string;
    hero_image_alt_en: string;
    gallery: EditorialGalleryImage[];
    external_url: string | null;
    is_published: boolean;
    is_featured: boolean;
    vip_portal_only?: boolean;
    display_order: number;
    seo_title_es: string;
    seo_title_en: string;
    seo_description_es: string;
    seo_description_en: string;
    created_at?: string;
    updated_at?: string;
    updated_by?: string | null;
}

export interface EditorialPost {
    id: string;
    slug: string;
    title_es: string;
    title_en: string;
    summary_es: string;
    summary_en: string;
    content_es: string;
    content_en: string;
    category: EditorialCategory;
    primary_language: EditorialPostLanguage;
    published_date: string;
    cover_image_path: string;
    cover_image_alt_es: string;
    cover_image_alt_en: string;
    gallery: EditorialGalleryImage[];
    external_source_url: string | null;
    external_source_name: string;
    related_event_id: string | null;
    origin_type: EditorialPostOrigin;
    publication_status: EditorialPublicationStatus;
    is_featured: boolean;
    vip_portal_only?: boolean;
    display_order: number;
    seo_title_es: string;
    seo_title_en: string;
    seo_description_es: string;
    seo_description_en: string;
    created_at?: string;
    updated_at?: string;
    updated_by?: string | null;
}

export interface EditorialSource {
    id: string;
    name: string;
    source_url: string;
    source_type: EditorialSourceType;
    keyword_filter: string;
    is_active: boolean;
    last_checked_at: string | null;
    last_status: string;
    last_error: string | null;
    created_at?: string;
    updated_at?: string;
}

export interface EditorialCategoryMeta {
    code: EditorialCategory;
    labelEs: string;
    labelEn: string;
}

export const EDITORIAL_CATEGORY_LABELS: Record<EditorialCategory, EditorialCategoryMeta> = {
    runway_events: {
        code: 'runway_events',
        labelEs: 'Pasarelas y eventos',
        labelEn: 'Runway & Events',
    },
    press_interviews: {
        code: 'press_interviews',
        labelEs: 'Prensa y entrevistas',
        labelEn: 'Press & Interviews',
    },
    collections_launches: {
        code: 'collections_launches',
        labelEs: 'Colecciones y lanzamientos',
        labelEn: 'Collections & Launches',
    },
    backstage_experiences: {
        code: 'backstage_experiences',
        labelEs: 'Backstage y experiencias',
        labelEn: 'Backstage & Experiences',
    },
    awards_trajectory: {
        code: 'awards_trajectory',
        labelEs: 'Reconocimientos y trayectoria',
        labelEn: 'Awards & Trajectory',
    },
    vip_privileges: {
        code: 'vip_privileges',
        labelEs: 'Privilegios y ofertas VIP',
        labelEn: 'VIP Privileges & Offers',
    },
};

export interface EditorialEventStatusMeta {
    code: EditorialEventStatus;
    labelEs: string;
    labelEn: string;
    stepIndex: number;
}

export const EDITORIAL_EVENT_STATUS_LABELS: Record<EditorialEventStatus, EditorialEventStatusMeta> = {
    upcoming: {
        code: 'upcoming',
        labelEs: 'Próximamente',
        labelEn: 'Upcoming',
        stepIndex: 0,
    },
    preparing: {
        code: 'preparing',
        labelEs: 'En preparación',
        labelEn: 'In Preparation',
        stepIndex: 1,
    },
    live: {
        code: 'live',
        labelEs: 'En desarrollo',
        labelEn: 'Happening Now',
        stepIndex: 2,
    },
    completed: {
        code: 'completed',
        labelEs: 'Evento realizado',
        labelEn: 'Event Completed',
        stepIndex: 3,
    },
    gallery_published: {
        code: 'gallery_published',
        labelEs: 'Galería publicada',
        labelEn: 'Gallery Published',
        stepIndex: 4,
    },
    press_coverage: {
        code: 'press_coverage',
        labelEs: 'Cobertura de prensa',
        labelEn: 'Press Coverage',
        stepIndex: 5,
    },
};

export interface UrlDraftMetadata {
    title: string;
    summary: string;
    imageUrl: string | null;
    sourceName: string;
    sourceUrl: string;
}

export interface ParsedFeedDraftItem {
    title: string;
    summary: string;
    link: string;
    publishedDate: string;
    imageUrl: string | null;
}
