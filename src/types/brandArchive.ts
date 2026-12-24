// ==============================================================================
// ATELIER DIGITAL — CONTRATOS Y TIPOS: ARCHIVO HISTÓRICO BY KATHERINE CARROLL
// Archivo: src/types/brandArchive.ts
// ==============================================================================

export const BRAND_ARCHIVE_BUCKET = 'brand-historical-archive';
export const BRAND_ARCHIVE_MAX_MEDIA_BYTES = 26_214_400; // 25 MB

export type BrandArchiveSourceMethod =
    | 'instagram_export_zip'
    | 'instagram_graph_api'
    | 'manual_legacy_instagram'
    | 'official_website'
    | 'atelier_journal'
    | 'personal_files'
    | 'manual_assisted';

export type BrandArchiveDatePrecision =
    | 'exact'
    | 'month'
    | 'year'
    | 'era_approximate'
    | 'unknown';

export type BrandArchiveRecoveryStatus =
    | 'complete'
    | 'partial_missing_media'
    | 'partial_missing_date'
    | 'pending_enrichment';

export type BrandArchiveReviewStatus =
    | 'pending_review'
    | 'in_review'
    | 'validated'
    | 'needs_correction';

export type BrandArchivePublicationStatus =
    | 'draft'
    | 'ready_for_portfolio'
    | 'published_internal'
    | 'archived';

export type BrandArchiveMediaType = 'image' | 'video';

export type BrandArchiveAiReviewState = 'pending' | 'accepted' | 'edited' | 'rejected';

export interface BrandArchiveAiSuggestions {
    suggested_title?: string | null;
    suggested_design_name?: string | null;
    suggested_category?: string | null;
    suggested_concept?: string | null;
    suggested_colors?: string[];
    suggested_silhouette?: string | null;
    suggested_collection?: string | null;
    suggested_editorial_description?: string | null;
    suggested_tags?: string[];
    suggested_era_group?: string | null;
    related_entry_ids?: string[];
    rationale?: string | null;
    provider?: string | null;
    generated_at: string;
    review_state: BrandArchiveAiReviewState;
}

export interface BrandArchivePeriod {
    id: string;
    slug: string;
    label: string;
    start_year: number | null;
    end_year: number | null;
    description?: string | null;
    display_order: number;
    is_active: boolean;
}

export interface BrandArchiveMediaItem {
    id: string;
    entry_id: string;
    import_batch_id?: string | null;
    media_type: BrandArchiveMediaType;
    carousel_index: number;
    storage_bucket?: string | null;
    storage_path?: string | null;
    public_url?: string | null;
    source_media_url?: string | null;
    original_filename?: string | null;
    mime_type?: string | null;
    file_size_bytes?: number | null;
    sha256_hash?: string | null;
    captured_at?: string | null;
    is_cover: boolean;
    preserved_original_metadata?: Record<string, unknown>;
    created_at: string;
}

export interface BrandArchiveEntry {
    id: string;
    owner_user_id?: string | null;
    import_batch_id?: string | null;
    original_published_at?: string | null;
    approximate_period_label?: string | null;
    archive_year?: number | null;
    period_slug?: string | null;
    date_precision: BrandArchiveDatePrecision;
    title: string;
    collection_name?: string | null;
    design_name?: string | null;
    concept?: string | null;
    creation_type?: string | null;
    category?: string | null;
    tags: string[];
    color_palette: string[];
    silhouette_notes?: string | null;
    original_caption?: string | null;
    editorial_description?: string | null;
    ai_suggestions?: BrandArchiveAiSuggestions | null;
    source_method: BrandArchiveSourceMethod;
    source_label?: string | null;
    source_external_id?: string | null;
    instagram_url?: string | null;
    website_or_journal_url?: string | null;
    linked_journal_post_id?: string | null;
    linked_journal_event_id?: string | null;
    linked_archive_entry_ids: string[];
    content_fingerprint?: string | null;
    recovery_status: BrandArchiveRecoveryStatus;
    review_status: BrandArchiveReviewStatus;
    publication_status: BrandArchivePublicationStatus;
    pending_fields: string[];
    raw_source_metadata?: Record<string, unknown>;
    media: BrandArchiveMediaItem[];
    created_at: string;
    updated_at: string;
}

export interface BrandArchiveImportBatch {
    id: string;
    source_method: BrandArchiveSourceMethod;
    source_label: string;
    file_name?: string | null;
    total_detected: number;
    imported_count: number;
    duplicates_skipped: number;
    incomplete_count: number;
    manifest_metadata?: Record<string, unknown>;
    notes?: string | null;
    created_at: string;
}

export interface BrandArchiveCandidateMedia {
    tempId: string;
    mediaType: BrandArchiveMediaType;
    carouselIndex: number;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    sha256Hash: string;
    capturedAt?: string | null;
    sourceMediaUrl?: string | null;
    localBlobBytes?: Uint8Array | null;
    previewDataUrl?: string | null;
    preservedMetadata?: Record<string, unknown>;
}

export interface BrandArchiveImportCandidate {
    tempId: string;
    selected: boolean;
    sourceMethod: BrandArchiveSourceMethod;
    sourceLabel: string;
    sourceExternalId?: string | null;
    instagramUrl?: string | null;
    websiteOrJournalUrl?: string | null;
    linkedJournalPostId?: string | null;
    linkedJournalEventId?: string | null;
    title: string;
    collectionName?: string | null;
    designName?: string | null;
    concept?: string | null;
    creationType?: string | null;
    category?: string | null;
    tags: string[];
    originalCaption?: string | null;
    editorialDescription?: string | null;
    originalPublishedAt?: string | null;
    approximatePeriodLabel?: string | null;
    archiveYear?: number | null;
    datePrecision: BrandArchiveDatePrecision;
    media: BrandArchiveCandidateMedia[];
    pendingFields: string[];
    contentFingerprint: string;
    isDuplicate: boolean;
    duplicateReason?: string | null;
    matchedExistingId?: string | null;
    rawSourceMetadata?: Record<string, unknown>;
}

export interface ZipParsePreviewResult {
    fileName: string;
    totalFilesInZip: number;
    jsonFilesCount: number;
    mediaFilesCount: number;
    candidates: BrandArchiveImportCandidate[];
    unlinkedMediaCount: number;
    warnings: string[];
}

export interface BrandArchiveFilterState {
    searchQuery: string;
    periodSlug: string;
    year: number | 'all';
    startYear: string;
    endYear: string;
    collectionName: string;
    category: string;
    sourceMethod: BrandArchiveSourceMethod | 'all';
    reviewStatus: BrandArchiveReviewStatus | 'all';
    publicationStatus: BrandArchivePublicationStatus | 'all';
    tag: string;
}

export interface InstagramGraphSyncResponse {
    ok: boolean;
    configured: boolean;
    requiredCredentials: string[];
    limitationNote?: string | null;
    totalFetched: number;
    pagesScanned: number;
    candidates: Omit<BrandArchiveImportCandidate, 'selected' | 'tempId'>[];
    error?: string | null;
}

export interface WebsiteScanResponse {
    ok: boolean;
    baseUrl: string;
    pagesScanned: number;
    candidates: Omit<BrandArchiveImportCandidate, 'selected' | 'tempId'>[];
    warnings: string[];
    error?: string | null;
}

export interface BrandArchiveCompletenessAudit {
    entriesMissingMedia: BrandArchiveEntry[];
    entriesMissingDateOrCollection: BrandArchiveEntry[];
    entriesPendingReview: BrandArchiveEntry[];
    incompletePeriods: {
        period: BrandArchivePeriod;
        count: number;
        incompleteCount: number;
    }[];
    duplicateImageGroups: {
        sha256Hash: string;
        entryIds: string[];
        filenames: string[];
    }[];
}
