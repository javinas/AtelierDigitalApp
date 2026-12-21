// ==============================================================================
// ATELIER DIGITAL — SERVICIO PÚBLICO DE SOLO LECTURA: ARCHIVO HISTÓRICO VALIDADO
// Archivo: src/services/publicBrandArchiveService.ts
// ==============================================================================
// Consulta exclusivamente la función RPC SECURITY DEFINER `get_public_brand_archive`
// que devuelve únicamente registros validados según el modo parametrizado:
//   · mode_a (default): review_status='validated' AND publication_status IN ('ready_for_portfolio', 'published_internal')
//   · mode_b: review_status='validated'
// ==============================================================================

import { supabase } from '../supabase';
import { BrandArchivePublicFilterMode } from '../types/landingConfig';

export interface PublicBrandArchiveMedia {
    id: string;
    media_type: 'image' | 'video';
    carousel_index: number;
    public_url: string;
    is_cover: boolean;
}

export interface PublicBrandArchiveEntry {
    id: string;
    title: string;
    archive_year: number | null;
    original_published_at: string | null;
    approximate_period_label: string | null;
    period_slug: string | null;
    date_precision: string;
    collection_name: string | null;
    design_name: string | null;
    category: string | null;
    concept: string | null;
    silhouette_notes: string | null;
    editorial_description: string | null;
    original_caption: string | null;
    color_palette: string[];
    tags: string[];
    instagram_url: string | null;
    website_or_journal_url: string | null;
    media: PublicBrandArchiveMedia[];
}

export interface PublicBrandArchivePeriod {
    slug: string;
    label: string;
    start_year: number | null;
    end_year: number | null;
    description: string | null;
}

export interface PublicBrandArchiveFacets {
    years: number[];
    categories: string[];
    collections: string[];
}

export interface PublicBrandArchiveResponse {
    mode: BrandArchivePublicFilterMode;
    total_count: number;
    items: PublicBrandArchiveEntry[];
    periods: PublicBrandArchivePeriod[];
    facets: PublicBrandArchiveFacets;
    rpcPendingMigration?: boolean;
    error?: string | null;
}

export interface FetchPublicBrandArchiveParams {
    mode?: BrandArchivePublicFilterMode;
    includeVideos?: boolean;
    year?: number | null;
    periodSlug?: string | null;
    category?: string | null;
    collection?: string | null;
    search?: string | null;
    sortDir?: 'desc' | 'asc';
    limit?: number;
    offset?: number;
}

const EMPTY_RESPONSE: PublicBrandArchiveResponse = {
    mode: 'mode_a',
    total_count: 0,
    items: [],
    periods: [],
    facets: { years: [], categories: [], collections: [] },
};

export async function fetchPublicBrandArchive(
    params: FetchPublicBrandArchiveParams = {},
): Promise<PublicBrandArchiveResponse> {
    const mode: BrandArchivePublicFilterMode = params.mode === 'mode_b' ? 'mode_b' : 'mode_a';

    try {
        const { data, error } = await supabase.rpc('get_public_brand_archive', {
            p_mode: mode,
            p_include_videos: params.includeVideos !== false,
            p_year: typeof params.year === 'number' ? params.year : null,
            p_period_slug: params.periodSlug || null,
            p_category: params.category || null,
            p_collection: params.collection || null,
            p_search: params.search?.trim() || null,
            p_sort_dir: params.sortDir === 'asc' ? 'asc' : 'desc',
            p_limit: Math.max(1, Math.min(params.limit ?? 6, 100)),
            p_offset: Math.max(0, params.offset ?? 0),
        });

        if (error) {
            const msg = String(error.message || '').toLowerCase();
            const code = String(error.code || '').toUpperCase();
            const pending =
                code === 'PGRST202' ||
                code === '42883' ||
                (msg.includes('get_public_brand_archive') && msg.includes('could not find'));
            return {
                ...EMPTY_RESPONSE,
                mode,
                rpcPendingMigration: pending,
                error: error.message,
            };
        }

        const payload = (data || {}) as Partial<PublicBrandArchiveResponse>;
        return {
            mode: payload.mode === 'mode_b' ? 'mode_b' : 'mode_a',
            total_count: Number(payload.total_count || 0),
            items: Array.isArray(payload.items) ? payload.items : [],
            periods: Array.isArray(payload.periods) ? payload.periods : [],
            facets: {
                years: Array.isArray(payload.facets?.years) ? payload.facets!.years : [],
                categories: Array.isArray(payload.facets?.categories)
                    ? payload.facets!.categories
                    : [],
                collections: Array.isArray(payload.facets?.collections)
                    ? payload.facets!.collections
                    : [],
            },
            rpcPendingMigration: false,
            error: null,
        };
    } catch (err: any) {
        return {
            ...EMPTY_RESPONSE,
            mode,
            error: err?.message || 'Error consultando el Archivo Histórico público.',
        };
    }
}
