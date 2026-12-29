// ==============================================================================
// ATELIER DIGITAL — SERVICIO: ARCHIVO HISTÓRICO BY KATHERINE CARROLL
// Archivo: src/services/brandArchiveService.ts
// ==============================================================================
// Orquesta persistencia en Supabase (`brand_archive_*` + bucket dedicado
// `brand-historical-archive`) con respaldo local transparente (`AsyncStorage`)
// mientras la migración local esté pendiente de aplicar.
//
// Reglas estrictas:
//   · Nunca inventa registros ni fechas históricas.
//   · Jamás autopublica contenido importado (siempre inicia en `draft`).
//   · Mantiene separado `original_caption` de `editorial_description` / IA.
//   · Detecta duplicados cruzados entre Métodos 1, 2 y 3.
// ==============================================================================

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabase';
import {
    BRAND_ARCHIVE_BUCKET,
    BRAND_ARCHIVE_MAX_MEDIA_BYTES,
    BrandArchiveAiSuggestions,
    BrandArchiveEntry,
    BrandArchiveImportBatch,
    BrandArchiveImportCandidate,
    BrandArchiveMediaItem,
    BrandArchivePeriod,
    BrandArchivePublicationStatus,
    BrandArchiveReviewStatus,
    BrandArchiveSourceMethod,
    InstagramGraphSyncResponse,
    WebsiteScanResponse,
} from '../types/brandArchive';
import {
    checkDuplicateAgainstArchive,
    computeBytesSha256,
    computeContentFingerprint,
    DEFAULT_CONFIGURABLE_PERIODS,
    evaluateRecoveryStatus,
    sortArchiveEntriesChronologically,
} from '../utils/brandArchiveParsers';
import { fetchAdminEditorialBundle } from './editorialService';
import { resolveEditorialImageSource } from '../utils/editorialHelpers';

const LOCAL_STORAGE_KEY = 'atelier_brand_historical_archive_v1';

interface LocalArchiveStore {
    entries: BrandArchiveEntry[];
    periods: BrandArchivePeriod[];
    batches: BrandArchiveImportBatch[];
}

export interface BrandArchiveWorkspaceSnapshot {
    entries: BrandArchiveEntry[];
    periods: BrandArchivePeriod[];
    batches: BrandArchiveImportBatch[];
    persistenceMode: 'supabase' | 'local_pre_migration';
}

function isMissingTableError(err: any): boolean {
    const code = String(err?.code || '');
    const msg = String(err?.message || '').toLowerCase();
    return (
        code === 'PGRST205' ||
        code === '42P01' ||
        msg.includes('could not find the table') ||
        msg.includes('does not exist')
    );
}

function generateId(prefix: string): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

async function readLocalStore(): Promise<LocalArchiveStore> {
    try {
        const raw = await AsyncStorage.getItem(LOCAL_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as Partial<LocalArchiveStore>;
            return {
                entries: Array.isArray(parsed.entries) ? parsed.entries : [],
                periods:
                    Array.isArray(parsed.periods) && parsed.periods.length > 0
                        ? parsed.periods
                        : [...DEFAULT_CONFIGURABLE_PERIODS],
                batches: Array.isArray(parsed.batches) ? parsed.batches : [],
            };
        }
    } catch {
        // fallback store vacío
    }
    return {
        entries: [],
        periods: [...DEFAULT_CONFIGURABLE_PERIODS],
        batches: [],
    };
}

async function writeLocalStore(store: LocalArchiveStore): Promise<void> {
    // No serializar blobs binarios grandes en AsyncStorage (se conserva previewDataUrl si cabe)
    await AsyncStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(store));
}

function resolvePeriodSlugForEntry(
    year: number | null | undefined,
    explicitSlug: string | null | undefined,
    periods: BrandArchivePeriod[]
): string | null {
    if (explicitSlug) return explicitSlug;
    if (!year) return null;
    const match = periods.find(
        (p) =>
            (p.start_year === null || year >= p.start_year) &&
            (p.end_year === null || year <= p.end_year)
    );
    return match ? match.slug : null;
}

export async function loadBrandArchiveWorkspace(): Promise<BrandArchiveWorkspaceSnapshot> {
    try {
        const [entriesRes, mediaRes, periodsRes, batchesRes] = await Promise.all([
            supabase
                .from('brand_archive_entries')
                .select('*')
                .order('archive_year', { ascending: false, nullsFirst: false })
                .order('original_published_at', { ascending: false, nullsFirst: false }),
            supabase
                .from('brand_archive_media')
                .select('*')
                .order('carousel_index', { ascending: true }),
            supabase
                .from('brand_archive_periods')
                .select('*')
                .order('display_order', { ascending: true }),
            supabase
                .from('brand_archive_import_batches')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(40),
        ]);

        if (entriesRes.error && isMissingTableError(entriesRes.error)) {
            const local = await readLocalStore();
            return {
                entries: sortArchiveEntriesChronologically(local.entries, 'desc'),
                periods: local.periods,
                batches: local.batches,
                persistenceMode: 'local_pre_migration',
            };
        }

        if (entriesRes.error) {
            throw entriesRes.error;
        }

        const mediaByEntry = new Map<string, BrandArchiveMediaItem[]>();
        for (const m of (mediaRes.data || []) as BrandArchiveMediaItem[]) {
            if (!mediaByEntry.has(m.entry_id)) mediaByEntry.set(m.entry_id, []);
            mediaByEntry.get(m.entry_id)!.push(m);
        }

        const entries: BrandArchiveEntry[] = ((entriesRes.data || []) as any[]).map((row) => ({
            ...row,
            tags: Array.isArray(row.tags) ? row.tags : [],
            color_palette: Array.isArray(row.color_palette) ? row.color_palette : [],
            linked_archive_entry_ids: Array.isArray(row.linked_archive_entry_ids)
                ? row.linked_archive_entry_ids
                : [],
            pending_fields: Array.isArray(row.pending_fields) ? row.pending_fields : [],
            media: mediaByEntry.get(row.id) || [],
        }));

        const periods: BrandArchivePeriod[] =
            periodsRes.data && periodsRes.data.length > 0
                ? (periodsRes.data as BrandArchivePeriod[])
                : [...DEFAULT_CONFIGURABLE_PERIODS];

        return {
            entries: sortArchiveEntriesChronologically(entries, 'desc'),
            periods,
            batches: (batchesRes.data || []) as BrandArchiveImportBatch[],
            persistenceMode: 'supabase',
        };
    } catch (err: any) {
        if (isMissingTableError(err)) {
            const local = await readLocalStore();
            return {
                entries: sortArchiveEntriesChronologically(local.entries, 'desc'),
                periods: local.periods,
                batches: local.batches,
                persistenceMode: 'local_pre_migration',
            };
        }
        const local = await readLocalStore();
        return {
            entries: sortArchiveEntriesChronologically(local.entries, 'desc'),
            periods: local.periods,
            batches: local.batches,
            persistenceMode: 'local_pre_migration',
        };
    }
}

async function uploadCandidateMediaToSupabase(
    entryId: string,
    media: BrandArchiveImportCandidate['media'][number]
): Promise<{ storageBucket: string | null; storagePath: string | null; publicUrl: string | null }> {
    if (!media.localBlobBytes) {
        return {
            storageBucket: null,
            storagePath: null,
            publicUrl: media.sourceMediaUrl || media.previewDataUrl || null,
        };
    }
    if (media.localBlobBytes.byteLength > BRAND_ARCHIVE_MAX_MEDIA_BYTES) {
        return {
            storageBucket: null,
            storagePath: null,
            publicUrl: media.previewDataUrl || null,
        };
    }
    try {
        const cleanFile = media.originalFilename
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9._-]+/g, '-')
            .slice(-60);
        const path = `entries/${entryId}/${Date.now()}-${media.carouselIndex}-${cleanFile}`;
        const { error } = await supabase.storage
            .from(BRAND_ARCHIVE_BUCKET)
            .upload(path, media.localBlobBytes, {
                contentType: media.mimeType || 'image/jpeg',
                cacheControl: '31536000',
                upsert: false,
            });
        if (error) {
            return {
                storageBucket: null,
                storagePath: null,
                publicUrl: media.previewDataUrl || media.sourceMediaUrl || null,
            };
        }
        const { data: pub } = supabase.storage.from(BRAND_ARCHIVE_BUCKET).getPublicUrl(path);
        return {
            storageBucket: BRAND_ARCHIVE_BUCKET,
            storagePath: path,
            publicUrl: pub?.publicUrl || media.previewDataUrl || null,
        };
    } catch {
        return {
            storageBucket: null,
            storagePath: null,
            publicUrl: media.previewDataUrl || media.sourceMediaUrl || null,
        };
    }
}

/**
 * Confirma e importa un lote curado (previamente revisado) evitando duplicados
 * y guardando SIEMPRE con estado de publicación inicial `draft`.
 */
export async function commitArchiveImportCandidates(params: {
    sourceMethod: BrandArchiveSourceMethod;
    sourceLabel: string;
    fileName?: string | null;
    candidates: BrandArchiveImportCandidate[];
    existingEntries: BrandArchiveEntry[];
    periods: BrandArchivePeriod[];
    notes?: string | null;
}): Promise<{
    importedEntries: BrandArchiveEntry[];
    batch: BrandArchiveImportBatch;
    skippedDuplicates: number;
    persistenceMode: 'supabase' | 'local_pre_migration';
}> {
    const selected = params.candidates.filter((c) => c.selected);
    const toInsert: BrandArchiveImportCandidate[] = [];
    let skippedDuplicates = 0;

    for (const c of selected) {
        const dup = checkDuplicateAgainstArchive(
            {
                sourceExternalId: c.sourceExternalId,
                instagramUrl: c.instagramUrl,
                websiteOrJournalUrl: c.websiteOrJournalUrl,
                contentFingerprint: c.contentFingerprint,
                mediaHashes: c.media.map((m) => m.sha256Hash).filter(Boolean),
                linkedJournalPostId: c.linkedJournalPostId,
                linkedJournalEventId: c.linkedJournalEventId,
            },
            params.existingEntries
        );
        if (c.isDuplicate || dup.isDuplicate) {
            skippedDuplicates += 1;
            continue;
        }
        toInsert.push(c);
    }

    const nowIso = new Date().toISOString();
    const batchId = generateId('batch');
    const incompleteCount = toInsert.filter((c) => c.pendingFields.length > 0).length;

    const batchRecord: BrandArchiveImportBatch = {
        id: batchId,
        source_method: params.sourceMethod,
        source_label: params.sourceLabel,
        file_name: params.fileName || null,
        total_detected: params.candidates.length,
        imported_count: toInsert.length,
        duplicates_skipped: skippedDuplicates + (params.candidates.length - selected.length),
        incomplete_count: incompleteCount,
        manifest_metadata: {
            selected_count: selected.length,
            imported_at: nowIso,
        },
        notes: params.notes || null,
        created_at: nowIso,
    };

    const { data: authData } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    const ownerId = authData?.user?.id || null;

    // Intentar primero en Supabase si la tabla existe
    let useLocalFallback = false;
    try {
        const { error: batchErr } = await supabase.from('brand_archive_import_batches').insert({
            id: batchRecord.id,
            source_method: batchRecord.source_method,
            source_label: batchRecord.source_label,
            file_name: batchRecord.file_name,
            total_detected: batchRecord.total_detected,
            imported_count: batchRecord.imported_count,
            duplicates_skipped: batchRecord.duplicates_skipped,
            incomplete_count: batchRecord.incomplete_count,
            manifest_metadata: batchRecord.manifest_metadata,
            notes: batchRecord.notes,
            created_by: ownerId,
        });
        if (batchErr) {
            if (isMissingTableError(batchErr)) {
                useLocalFallback = true;
            } else {
                throw batchErr;
            }
        }
    } catch (err: any) {
        if (isMissingTableError(err)) {
            useLocalFallback = true;
        } else {
            useLocalFallback = true;
        }
    }

    const builtEntries: BrandArchiveEntry[] = [];

    for (const item of toInsert) {
        const entryId = generateId('arch');
        const periodSlug = resolvePeriodSlugForEntry(item.archiveYear, null, params.periods);
        const evalRes = evaluateRecoveryStatus({
            mediaCount: item.media.filter((m) => Boolean(m.localBlobBytes || m.sourceMediaUrl || m.previewDataUrl)).length,
            hasDateOrPeriod: Boolean(
                item.originalPublishedAt || item.archiveYear || item.approximatePeriodLabel
            ),
            hasCollectionOrConcept: Boolean(item.collectionName || item.concept),
        });

        const mediaItems: BrandArchiveMediaItem[] = [];
        for (let idx = 0; idx < item.media.length; idx += 1) {
            const m = item.media[idx];
            const uploaded = useLocalFallback
                ? {
                      storageBucket: null,
                      storagePath: null,
                      publicUrl: m.sourceMediaUrl || m.previewDataUrl || null,
                  }
                : await uploadCandidateMediaToSupabase(entryId, m);

            mediaItems.push({
                id: generateId('med'),
                entry_id: entryId,
                import_batch_id: batchId,
                media_type: m.mediaType,
                carousel_index: idx,
                storage_bucket: uploaded.storageBucket,
                storage_path: uploaded.storagePath,
                public_url: uploaded.publicUrl,
                source_media_url: m.sourceMediaUrl || null,
                original_filename: m.originalFilename,
                mime_type: m.mimeType,
                file_size_bytes: m.sizeBytes,
                sha256_hash: m.sha256Hash,
                captured_at: m.capturedAt || null,
                is_cover: idx === 0,
                preserved_original_metadata: m.preservedMetadata || {},
                created_at: nowIso,
            });
        }

        const entry: BrandArchiveEntry = {
            id: entryId,
            owner_user_id: ownerId,
            import_batch_id: batchId,
            original_published_at: item.originalPublishedAt || null,
            approximate_period_label: item.approximatePeriodLabel || null,
            archive_year: item.archiveYear || null,
            period_slug: periodSlug,
            date_precision: item.datePrecision,
            title: item.title,
            collection_name: item.collectionName || null,
            design_name: item.designName || null,
            concept: item.concept || null,
            creation_type: item.creationType || null,
            category: item.category || null,
            tags: item.tags || [],
            color_palette: [],
            silhouette_notes: null,
            original_caption: item.originalCaption || null,
            editorial_description: item.editorialDescription || null,
            ai_suggestions: null,
            source_method: item.sourceMethod,
            source_label: item.sourceLabel,
            source_external_id: item.sourceExternalId || null,
            instagram_url: item.instagramUrl || null,
            website_or_journal_url: item.websiteOrJournalUrl || null,
            linked_journal_post_id: item.linkedJournalPostId || null,
            linked_journal_event_id: item.linkedJournalEventId || null,
            linked_archive_entry_ids: [],
            content_fingerprint: item.contentFingerprint,
            recovery_status: evalRes.recoveryStatus,
            review_status: 'pending_review',
            publication_status: 'draft', // Nunca autopublica
            pending_fields: evalRes.pendingFields,
            raw_source_metadata: item.rawSourceMetadata || {},
            media: mediaItems,
            created_at: nowIso,
            updated_at: nowIso,
        };

        if (!useLocalFallback) {
            const { media: mediaRows, ...dbRow } = entry;
            const { error: insErr } = await supabase.from('brand_archive_entries').insert(dbRow);
            if (!insErr && mediaRows.length > 0) {
                await supabase.from('brand_archive_media').insert(mediaRows);
            }
        }
        builtEntries.push(entry);
    }

    if (useLocalFallback) {
        const local = await readLocalStore();
        local.batches = [batchRecord, ...local.batches];
        local.entries = sortArchiveEntriesChronologically(
            [...builtEntries, ...local.entries],
            'desc'
        );
        await writeLocalStore(local);
    }

    return {
        importedEntries: builtEntries,
        batch: batchRecord,
        skippedDuplicates,
        persistenceMode: useLocalFallback ? 'local_pre_migration' : 'supabase',
    };
}

export async function saveManualArchiveEntry(params: {
    entryId?: string;
    sourceMethod: BrandArchiveSourceMethod;
    sourceLabel: string;
    title: string;
    collectionName?: string | null;
    designName?: string | null;
    concept?: string | null;
    creationType?: string | null;
    category?: string | null;
    tags: string[];
    colorPalette?: string[];
    silhouetteNotes?: string | null;
    originalCaption?: string | null;
    editorialDescription?: string | null;
    originalPublishedAt?: string | null;
    approximatePeriodLabel?: string | null;
    archiveYear?: number | null;
    instagramUrl?: string | null;
    websiteOrJournalUrl?: string | null;
    reviewStatus?: BrandArchiveReviewStatus;
    publicationStatus?: BrandArchivePublicationStatus;
    linkedArchiveEntryIds?: string[];
    newMediaFiles?: {
        fileName: string;
        mimeType: string;
        bytes: Uint8Array;
        mediaType: 'image' | 'video';
        previewDataUrl?: string | null;
    }[];
    existingEntries: BrandArchiveEntry[];
    periods: BrandArchivePeriod[];
}): Promise<{ entry: BrandArchiveEntry; persistenceMode: 'supabase' | 'local_pre_migration' }> {
    const existing = params.entryId
        ? params.existingEntries.find((e) => e.id === params.entryId) || null
        : null;

    const nowIso = new Date().toISOString();
    const id = existing?.id || generateId('arch');
    const year =
        params.archiveYear ??
        (params.originalPublishedAt ? new Date(params.originalPublishedAt).getUTCFullYear() : null);

    const newMediaItems: BrandArchiveMediaItem[] = [];
    const existingMediaCount = existing?.media.length || 0;

    for (let i = 0; i < (params.newMediaFiles || []).length; i += 1) {
        const mf = params.newMediaFiles![i];
        const sha = await computeBytesSha256(mf.bytes);
        newMediaItems.push({
            id: generateId('med'),
            entry_id: id,
            media_type: mf.mediaType,
            carousel_index: existingMediaCount + i,
            public_url: mf.previewDataUrl || null,
            original_filename: mf.fileName,
            mime_type: mf.mimeType,
            file_size_bytes: mf.bytes.byteLength,
            sha256_hash: sha,
            is_cover: existingMediaCount === 0 && i === 0,
            created_at: nowIso,
        });
    }

    const mergedMedia = [...(existing?.media || []), ...newMediaItems];
    const evalRes = evaluateRecoveryStatus({
        mediaCount: mergedMedia.length,
        hasDateOrPeriod: Boolean(
            params.originalPublishedAt || year || params.approximatePeriodLabel
        ),
        hasCollectionOrConcept: Boolean(params.collectionName || params.concept),
    });

    const fingerprint = computeContentFingerprint({
        sourceExternalId: existing?.source_external_id,
        instagramUrl: params.instagramUrl,
        websiteOrJournalUrl: params.websiteOrJournalUrl,
        originalCaption: params.originalCaption ?? existing?.original_caption,
        originalPublishedAt: params.originalPublishedAt,
        mediaHashes: mergedMedia.map((m) => m.sha256_hash).filter(Boolean) as string[],
    });

    const datePrecision = params.originalPublishedAt
        ? 'exact'
        : year
        ? 'year'
        : params.approximatePeriodLabel
        ? 'era_approximate'
        : 'unknown';

    const updated: BrandArchiveEntry = {
        id,
        owner_user_id: existing?.owner_user_id || null,
        import_batch_id: existing?.import_batch_id || null,
        original_published_at: params.originalPublishedAt || null,
        approximate_period_label: params.approximatePeriodLabel || null,
        archive_year: year || null,
        period_slug: resolvePeriodSlugForEntry(year, existing?.period_slug, params.periods),
        date_precision: datePrecision,
        title: params.title.trim() || 'Registro Histórico',
        collection_name: params.collectionName || null,
        design_name: params.designName || null,
        concept: params.concept || null,
        creation_type: params.creationType || null,
        category: params.category || null,
        tags: params.tags,
        color_palette: params.colorPalette || existing?.color_palette || [],
        silhouette_notes: params.silhouetteNotes ?? existing?.silhouette_notes ?? null,
        original_caption: params.originalCaption ?? existing?.original_caption ?? null,
        editorial_description: params.editorialDescription ?? existing?.editorial_description ?? null,
        ai_suggestions: existing?.ai_suggestions || null,
        source_method: existing?.source_method || params.sourceMethod,
        source_label: existing?.source_label || params.sourceLabel,
        source_external_id: existing?.source_external_id || null,
        instagram_url: params.instagramUrl ?? existing?.instagram_url ?? null,
        website_or_journal_url: params.websiteOrJournalUrl ?? existing?.website_or_journal_url ?? null,
        linked_journal_post_id: existing?.linked_journal_post_id || null,
        linked_journal_event_id: existing?.linked_journal_event_id || null,
        linked_archive_entry_ids:
            params.linkedArchiveEntryIds || existing?.linked_archive_entry_ids || [],
        content_fingerprint: fingerprint,
        recovery_status: evalRes.recoveryStatus,
        review_status: params.reviewStatus || existing?.review_status || 'pending_review',
        publication_status: params.publicationStatus || existing?.publication_status || 'draft',
        pending_fields: evalRes.pendingFields,
        raw_source_metadata: existing?.raw_source_metadata || {},
        media: mergedMedia,
        created_at: existing?.created_at || nowIso,
        updated_at: nowIso,
    };

    let useLocalFallback = false;
    try {
        const { media: _media, ...rowWithoutMedia } = updated;
        const { error } = existing
            ? await supabase.from('brand_archive_entries').update(rowWithoutMedia).eq('id', id)
            : await supabase.from('brand_archive_entries').insert(rowWithoutMedia);

        if (error) {
            if (isMissingTableError(error)) {
                useLocalFallback = true;
            } else {
                useLocalFallback = true;
            }
        } else if (newMediaItems.length > 0 && params.newMediaFiles) {
            for (let i = 0; i < newMediaItems.length; i += 1) {
                const uploaded = await uploadCandidateMediaToSupabase(id, {
                    tempId: newMediaItems[i].id,
                    mediaType: params.newMediaFiles[i].mediaType,
                    carouselIndex: newMediaItems[i].carousel_index,
                    originalFilename: params.newMediaFiles[i].fileName,
                    mimeType: params.newMediaFiles[i].mimeType,
                    sizeBytes: params.newMediaFiles[i].bytes.byteLength,
                    sha256Hash: newMediaItems[i].sha256_hash || '',
                    localBlobBytes: params.newMediaFiles[i].bytes,
                    previewDataUrl: params.newMediaFiles[i].previewDataUrl || null,
                });
                newMediaItems[i].storage_bucket = uploaded.storageBucket;
                newMediaItems[i].storage_path = uploaded.storagePath;
                newMediaItems[i].public_url = uploaded.publicUrl;
            }
            await supabase.from('brand_archive_media').insert(newMediaItems);
        }
    } catch {
        useLocalFallback = true;
    }

    if (useLocalFallback) {
        const local = await readLocalStore();
        const others = local.entries.filter((e) => e.id !== id);
        local.entries = sortArchiveEntriesChronologically([updated, ...others], 'desc');
        await writeLocalStore(local);
    }

    return {
        entry: updated,
        persistenceMode: useLocalFallback ? 'local_pre_migration' : 'supabase',
    };
}

export async function saveConfigurablePeriod(
    period: Omit<BrandArchivePeriod, 'id'> & { id?: string }
): Promise<BrandArchivePeriod> {
    const record: BrandArchivePeriod = {
        id: period.id || generateId('period'),
        slug: period.slug,
        label: period.label,
        start_year: period.start_year,
        end_year: period.end_year,
        description: period.description || null,
        display_order: period.display_order || 99,
        is_active: period.is_active ?? true,
    };

    try {
        const { error } = await supabase.from('brand_archive_periods').upsert(record, {
            onConflict: 'slug',
        });
        if (!error) return record;
    } catch {
        // Fallback local
    }

    const local = await readLocalStore();
    const filtered = local.periods.filter((p) => p.slug !== record.slug && p.id !== record.id);
    local.periods = [...filtered, record].sort((a, b) => a.display_order - b.display_order);
    await writeLocalStore(local);
    return record;
}

/**
 * MÉTODO 2 — INVOCAR EDGE FUNCTION INSTAGRAM GRAPH API
 */
export async function syncInstagramGraphApi(
    existingEntries: BrandArchiveEntry[],
    maxPages = 6
): Promise<InstagramGraphSyncResponse> {
    const existingIds = existingEntries
        .map((e) => e.source_external_id)
        .filter(Boolean) as string[];

    try {
        const { data, error } = await supabase.functions.invoke('instagram-archive-sync', {
            body: { maxPages, existingIds },
        });
        if (error) {
            return {
                ok: false,
                configured: false,
                requiredCredentials: [
                    'INSTAGRAM_GRAPH_ACCESS_TOKEN (secreto en Supabase Edge Functions)',
                    'INSTAGRAM_IG_USER_ID (ID de cuenta profesional en secretos de Supabase)',
                ],
                limitationNote:
                    'La función de servidor `instagram-archive-sync` requiere estar desplegada con los secretos oficiales de Meta Graph API.',
                totalFetched: 0,
                pagesScanned: 0,
                candidates: [],
                error: error.message,
            };
        }
        return data as InstagramGraphSyncResponse;
    } catch (err: any) {
        return {
            ok: false,
            configured: false,
            requiredCredentials: [
                'INSTAGRAM_GRAPH_ACCESS_TOKEN',
                'INSTAGRAM_IG_USER_ID',
            ],
            limitationNote: err?.message || 'Error al invocar Edge Function Graph API.',
            totalFetched: 0,
            pagesScanned: 0,
            candidates: [],
            error: err?.message || 'Error de conexión.',
        };
    }
}

/**
 * MÉTODO 3B — ESCANEAR WEBSITE OFICIAL https://www.bykatherinecarroll.com
 */
export async function scanOfficialWebsiteForArchive(
    baseUrl = 'https://www.bykatherinecarroll.com'
): Promise<WebsiteScanResponse> {
    try {
        const { data, error } = await supabase.functions.invoke('brand-archive-curate', {
            body: { action: 'scan_official_website', baseUrl },
        });
        if (error) {
            return {
                ok: false,
                baseUrl,
                pagesScanned: 0,
                candidates: [],
                warnings: [
                    `No se pudo invocar la Edge Function brand-archive-curate: ${error.message}`,
                ],
                error: error.message,
            };
        }
        return data as WebsiteScanResponse;
    } catch (err: any) {
        return {
            ok: false,
            baseUrl,
            pagesScanned: 0,
            candidates: [],
            warnings: [err?.message || 'Error consultando el sitio oficial.'],
            error: err?.message,
        };
    }
}

/**
 * MÉTODO 3C — LEER THE JOURNAL DE ATELIER DIGITAL SIN DUPLICAR
 */
export async function fetchJournalCandidatesForArchive(
    existingEntries: BrandArchiveEntry[]
): Promise<BrandArchiveImportCandidate[]> {
    const bundle = await fetchAdminEditorialBundle();
    const candidates: BrandArchiveImportCandidate[] = [];

    for (const ev of bundle.events || []) {
        const year = ev.event_date ? Number(ev.event_date.slice(0, 4)) : null;
        const resolvedImg = resolveEditorialImageSource(ev.hero_image_path);
        const uri =
            resolvedImg && typeof resolvedImg === 'object' && !Array.isArray(resolvedImg) && resolvedImg.uri
                ? String(resolvedImg.uri)
                : null;
        const fp = computeContentFingerprint({
            sourceExternalId: `journal-event:${ev.id}`,
            websiteOrJournalUrl: `/journal`,
            originalCaption: ev.summary_es || ev.title_es,
            originalPublishedAt: ev.event_date ? `${ev.event_date}T12:00:00.000Z` : null,
        });
        const dup = checkDuplicateAgainstArchive(
            {
                sourceExternalId: `journal-event:${ev.id}`,
                contentFingerprint: fp,
                mediaHashes: [],
                linkedJournalEventId: ev.id,
            },
            existingEntries
        );

        candidates.push({
            tempId: `j-ev-${ev.id}`,
            selected: !dup.isDuplicate,
            sourceMethod: 'atelier_journal',
            sourceLabel: `The Journal · Evento (${ev.category})`,
            sourceExternalId: `journal-event:${ev.id}`,
            websiteOrJournalUrl: ev.external_url || `/journal#${ev.slug}`,
            linkedJournalEventId: ev.id,
            title: ev.title_es,
            collectionName: ev.collection_name || null,
            concept: ev.subtitle_es || null,
            category: ev.category === 'runway_events' ? 'Pasarela & Runway 7' : 'Eventos de Marca',
            tags: ['the-journal', ev.category, ...(ev.collection_name ? [ev.collection_name.toLowerCase()] : [])],
            editorialDescription: ev.content_es || ev.summary_es,
            originalPublishedAt: ev.event_date ? `${ev.event_date}T12:00:00.000Z` : null,
            archiveYear: year && Number.isFinite(year) ? year : null,
            datePrecision: ev.event_date ? 'exact' : 'unknown',
            media: uri
                ? [
                      {
                          tempId: `j-ev-m-${ev.id}`,
                          mediaType: 'image',
                          carouselIndex: 0,
                          originalFilename: `journal_event_${ev.slug}.jpg`,
                          mimeType: 'image/jpeg',
                          sizeBytes: 0,
                          sha256Hash: `journal:${ev.hero_image_path}`,
                          sourceMediaUrl: uri,
                          previewDataUrl: uri,
                      },
                  ]
                : [],
            pendingFields: uri ? [] : ['imagenes'],
            contentFingerprint: fp,
            isDuplicate: dup.isDuplicate,
            duplicateReason: dup.reason,
            matchedExistingId: dup.matchedExistingId,
            rawSourceMetadata: {
                journal_type: 'event',
                journal_id: ev.id,
                location: ev.location_name,
                organizer: ev.organizer_name,
            },
        });
    }

    for (const post of bundle.posts || []) {
        const pubIso = post.published_date || null;
        const year = pubIso ? Number(pubIso.slice(0, 4)) : null;
        const resolvedImg = resolveEditorialImageSource(post.cover_image_path);
        const uri =
            resolvedImg && typeof resolvedImg === 'object' && !Array.isArray(resolvedImg) && resolvedImg.uri
                ? String(resolvedImg.uri)
                : null;
        const fp = computeContentFingerprint({
            sourceExternalId: `journal-post:${post.id}`,
            websiteOrJournalUrl: `/journal`,
            originalCaption: post.summary_es || post.title_es,
            originalPublishedAt: pubIso,
        });
        const dup = checkDuplicateAgainstArchive(
            {
                sourceExternalId: `journal-post:${post.id}`,
                contentFingerprint: fp,
                mediaHashes: [],
                linkedJournalPostId: post.id,
            },
            existingEntries
        );

        candidates.push({
            tempId: `j-post-${post.id}`,
            selected: !dup.isDuplicate,
            sourceMethod: 'atelier_journal',
            sourceLabel: `The Journal · Artículo (${post.category})`,
            sourceExternalId: `journal-post:${post.id}`,
            websiteOrJournalUrl: post.external_source_url || `/journal#${post.slug}`,
            linkedJournalPostId: post.id,
            title: post.title_es,
            collectionName: null,
            concept: post.summary_es || null,
            category: 'Publicación Editorial',
            tags: ['the-journal', post.category],
            editorialDescription: post.content_es || post.summary_es,
            originalPublishedAt: pubIso,
            archiveYear: year && Number.isFinite(year) ? year : null,
            datePrecision: pubIso ? 'exact' : 'unknown',
            media: uri
                ? [
                      {
                          tempId: `j-post-m-${post.id}`,
                          mediaType: 'image',
                          carouselIndex: 0,
                          originalFilename: `journal_post_${post.slug}.jpg`,
                          mimeType: 'image/jpeg',
                          sizeBytes: 0,
                          sha256Hash: `journal:${post.cover_image_path}`,
                          sourceMediaUrl: uri,
                          previewDataUrl: uri,
                      },
                  ]
                : [],
            pendingFields: uri ? [] : ['imagenes'],
            contentFingerprint: fp,
            isDuplicate: dup.isDuplicate,
            duplicateReason: dup.reason,
            matchedExistingId: dup.matchedExistingId,
            rawSourceMetadata: {
                journal_type: 'post',
                journal_id: post.id,
                source_name: post.external_source_name || null,
            },
        });
    }

    return candidates;
}

/**
 * Extrae fotogramas clave (JPEG ligero) desde un video en navegador Web para análisis multimodal.
 * No sube el video completo ni requiere ffmpeg en servidor.
 */
async function extractVideoFramesAsBase64(
    videoUrl: string,
    maxFrames = 3
): Promise<Array<{ mimeType: string; base64: string }>> {
    if (
        typeof document === 'undefined' ||
        typeof window === 'undefined' ||
        !videoUrl ||
        !videoUrl.startsWith('http')
    ) {
        return [];
    }

    return new Promise((resolve) => {
        const frames: Array<{ mimeType: string; base64: string }> = [];
        const video = document.createElement('video');
        let finished = false;
        let attached = false;

        const finish = () => {
            if (finished) return;
            finished = true;
            clearTimeout(timeoutId);
            try {
                video.pause();
                video.removeAttribute('src');
                video.load();
                if (attached && video.parentNode) {
                    video.parentNode.removeChild(video);
                }
            } catch {
                // ignorar limpieza
            }
            resolve(frames);
        };

        const timeoutId = setTimeout(finish, 12_000);

        video.crossOrigin = 'anonymous';
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.style.position = 'fixed';
        video.style.left = '-9999px';
        video.style.top = '-9999px';
        video.style.width = '1px';
        video.style.height = '1px';
        video.style.opacity = '0';
        video.style.pointerEvents = 'none';
        try {
            document.body.appendChild(video);
            attached = true;
        } catch {
            // continuar off-DOM
        }

        const captureCurrentFrame = () => {
            const vw = video.videoWidth || 0;
            const vh = video.videoHeight || 0;
            if (vw === 0 || vh === 0) return;
            const maxDim = 512;
            const scale = Math.min(1, maxDim / Math.max(vw, vh));
            const width = Math.max(1, Math.round(vw * scale));
            const height = Math.max(1, Math.round(vh * scale));
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            try {
                ctx.drawImage(video, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
                const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '').trim();
                if (base64.length > 200) {
                    frames.push({ mimeType: 'image/jpeg', base64 });
                }
            } catch {
                // Canvas tainted por CORS u otro bloqueo
            }
        };

        let started = false;
        const startSeeking = () => {
            if (started || finished) return;
            started = true;
            const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
            const targets =
                duration > 1.2
                    ? [0.18, 0.52, 0.85].slice(0, maxFrames).map((ratio) => Math.max(0.1, duration * ratio))
                    : [0];
            let index = 0;

            const seekNext = () => {
                if (finished || index >= targets.length) {
                    finish();
                    return;
                }
                try {
                    video.currentTime = targets[index];
                } catch {
                    finish();
                }
            };

            video.onseeked = () => {
                setTimeout(() => {
                    captureCurrentFrame();
                    index += 1;
                    seekNext();
                }, 80);
            };

            seekNext();
        };

        video.onerror = () => finish();
        video.onloadeddata = startSeeking;
        video.oncanplay = startSeeking;

        video.src = videoUrl;
        video.load();
    });
}

/**
 * ASISTENCIA IA — GENERAR PROPUESTAS PARA UN REGISTRO SIN ALTERAR TEXTO ORIGINAL
 */
export async function generateAiArchiveSuggestion(
    entry: BrandArchiveEntry,
    existingEntries: BrandArchiveEntry[]
): Promise<BrandArchiveAiSuggestions> {
    const existingCollections = Array.from(
        new Set(existingEntries.map((e) => e.collection_name).filter(Boolean) as string[])
    );

    const primaryImageMedia =
        entry.media.find((m) => m.media_type === 'image' && m.public_url) ||
        entry.media.find((m) => m.media_type === 'image' && m.source_media_url) ||
        null;
    const primaryImageUrl =
        primaryImageMedia?.public_url || primaryImageMedia?.source_media_url || null;

    const primaryVideoMedia = !primaryImageUrl
        ? entry.media.find((m) => m.media_type === 'video' && m.public_url) ||
          entry.media.find((m) => m.media_type === 'video' && m.source_media_url) ||
          null
        : null;
    const primaryVideoUrl =
        primaryVideoMedia?.public_url || primaryVideoMedia?.source_media_url || null;

    const inlineFrames = primaryVideoUrl
        ? await extractVideoFramesAsBase64(primaryVideoUrl, 3)
        : [];
    const videoExtractionFailed = Boolean(primaryVideoUrl) && inlineFrames.length === 0;

    let suggestion: BrandArchiveAiSuggestions | null = null;
    try {
        const { data, error } = await supabase.functions.invoke('brand-archive-curate', {
            body: {
                action: 'analyze_archive_entry',
                entry: {
                    id: entry.id,
                    title: entry.title,
                    originalCaption: entry.original_caption,
                    editorialDescription: entry.editorial_description,
                    collectionName: entry.collection_name,
                    archiveYear: entry.archive_year,
                    sourceMethod: entry.source_method,
                    tags: entry.tags,
                    imageUrl: primaryImageUrl,
                    videoUrl: primaryVideoUrl,
                    inlineFrames: inlineFrames.length > 0 ? inlineFrames : undefined,
                },
                existingCollections,
            },
        });
        if (!error && data?.ok && data?.suggestion) {
            suggestion = data.suggestion as BrandArchiveAiSuggestions;
        }
    } catch {
        // Fallback local limpio abajo
    }

    if (!suggestion) {
        const text = `${entry.title} ${entry.original_caption || ''} ${entry.editorial_description || ''}`.toLowerCase();
        let cat = entry.category || 'Diseño de Autor';
        if (text.includes('novia') || text.includes('bridal')) cat = 'Novias & Ceremonia';
        else if (text.includes('carnaval') || text.includes('mardi gras')) cat = 'Carnaval & Fantasía';
        else if (text.includes('runway') || text.includes('gala')) cat = 'Gala & Pasarela';
        else if (text.includes('sastre') || text.includes('chaqueta')) cat = 'Sastrería de Autor';

        const isGenericTitle =
            /^(publicaci[oó]n de archivo instagram|historia de instagram|archivo instagram)$/i.test(
                (entry.title || '').trim()
            );
        const conceptFallback = entry.collection_name
            ? `Pieza documentada dentro de ${entry.collection_name}.`
            : 'Propuesta sartorial By Katherine Carroll basada en evidencia de archivo.';

        suggestion = {
            suggested_title: isGenericTitle ? null : entry.title,
            suggested_design_name: isGenericTitle ? null : entry.design_name || entry.title,
            suggested_category: cat,
            suggested_concept: conceptFallback,
            suggested_colors: ['Sin evidencia visual'],
            suggested_silhouette: 'Silueta estructurada a medida',
            suggested_collection: entry.collection_name || null,
            suggested_editorial_description: entry.original_caption
                ? entry.original_caption.slice(0, 260)
                : entry.editorial_description ||
                  `Pieza de archivo histórico en categoría ${cat}. ${conceptFallback}`,
            suggested_tags: [
                cat.toLowerCase().split('&')[0].trim(),
                'archivo-historico',
                'by-katherine-carroll',
            ].filter(Boolean),
            suggested_era_group: entry.archive_year ? `Etapa ${entry.archive_year}` : null,
            rationale: videoExtractionFailed
                ? 'No se pudieron extraer fotogramas de este video (posible bloqueo CORS o códec); adjunta una captura de pantalla para análisis visual real.'
                : 'Análisis estructurado local sin inventar fechas ni sobrescribir el texto original.',
            provider: 'Asistente Atelier Local',
            generated_at: new Date().toISOString(),
            review_state: 'pending',
        };
    } else if (videoExtractionFailed && suggestion.provider && !suggestion.provider.includes('Vision')) {
        suggestion.rationale = `${suggestion.rationale || ''} (Nota: no fue posible extraer fotogramas del video en el navegador; si adjuntas una captura se analizará visualmente.)`.trim();
    }

    // Buscar posibles relaciones con otras piezas del mismo año/colección o tags compartidos
    const relatedIds = existingEntries
        .filter((other) => other.id !== entry.id)
        .filter((other) => {
            if (entry.collection_name && other.collection_name === entry.collection_name) return true;
            if (entry.archive_year && other.archive_year === entry.archive_year) return true;
            return entry.tags.some((t) => other.tags.includes(t));
        })
        .slice(0, 4)
        .map((r) => r.id);

    suggestion.related_entry_ids = relatedIds;

    // Persistir sugerencia en el registro SIN tocar original_caption
    await persistAiSuggestionOnEntry(entry.id, suggestion);
    return suggestion;
}

export async function persistAiSuggestionOnEntry(
    entryId: string,
    suggestion: BrandArchiveAiSuggestions
): Promise<void> {
    try {
        const { error } = await supabase
            .from('brand_archive_entries')
            .update({ ai_suggestions: suggestion, updated_at: new Date().toISOString() })
            .eq('id', entryId);
        if (!error) return;
    } catch {
        // fallback local
    }
    const local = await readLocalStore();
    local.entries = local.entries.map((e) =>
        e.id === entryId ? { ...e, ai_suggestions: suggestion, updated_at: new Date().toISOString() } : e
    );
    await writeLocalStore(local);
}

export async function deleteBrandArchiveEntries(
    entryIds: string[],
    existingEntries: BrandArchiveEntry[]
): Promise<{ deletedCount: number; persistenceMode: 'supabase' | 'local_pre_migration' }> {
    const uniqueIds = Array.from(new Set(entryIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
        return { deletedCount: 0, persistenceMode: 'supabase' };
    }

    const idSet = new Set(uniqueIds);
    const storagePaths: string[] = [];
    for (const entry of existingEntries) {
        if (!idSet.has(entry.id)) continue;
        for (const m of entry.media || []) {
            if (m.storage_bucket === BRAND_ARCHIVE_BUCKET && m.storage_path) {
                storagePaths.push(m.storage_path);
            }
        }
    }

    let useLocalFallback = false;
    try {
        // 1. Limpiar archivos binarios en Storage (lotes de 100)
        for (let i = 0; i < storagePaths.length; i += 100) {
            const chunk = storagePaths.slice(i, i + 100);
            await supabase.storage.from(BRAND_ARCHIVE_BUCKET).remove(chunk);
        }

        // 2. Eliminar filas de brand_archive_entries (cascadea brand_archive_media)
        for (let i = 0; i < uniqueIds.length; i += 100) {
            const chunk = uniqueIds.slice(i, i + 100);
            const { error } = await supabase
                .from('brand_archive_entries')
                .delete()
                .in('id', chunk);
            if (error) {
                if (isMissingTableError(error)) {
                    useLocalFallback = true;
                    break;
                }
                throw error;
            }
        }
    } catch (err: any) {
        if (isMissingTableError(err)) {
            useLocalFallback = true;
        } else {
            throw err;
        }
    }

    if (useLocalFallback) {
        const local = await readLocalStore();
        local.entries = local.entries.filter((e) => !idSet.has(e.id));
        await writeLocalStore(local);
        return { deletedCount: uniqueIds.length, persistenceMode: 'local_pre_migration' };
    }

    return { deletedCount: uniqueIds.length, persistenceMode: 'supabase' };
}

export async function batchUpdateBrandArchiveStatus(params: {
    entryIds: string[];
    reviewStatus?: BrandArchiveReviewStatus;
    publicationStatus?: BrandArchivePublicationStatus;
}): Promise<{ updatedCount: number; persistenceMode: 'supabase' | 'local_pre_migration' }> {
    const uniqueIds = Array.from(new Set(params.entryIds.filter(Boolean)));
    if (uniqueIds.length === 0 || (!params.reviewStatus && !params.publicationStatus)) {
        return { updatedCount: 0, persistenceMode: 'supabase' };
    }

    const nowIso = new Date().toISOString();
    const patch: Record<string, unknown> = { updated_at: nowIso };
    if (params.reviewStatus) patch.review_status = params.reviewStatus;
    if (params.publicationStatus) patch.publication_status = params.publicationStatus;

    let useLocalFallback = false;
    try {
        for (let i = 0; i < uniqueIds.length; i += 100) {
            const chunk = uniqueIds.slice(i, i + 100);
            const { error } = await supabase
                .from('brand_archive_entries')
                .update(patch)
                .in('id', chunk);
            if (error) {
                if (isMissingTableError(error)) {
                    useLocalFallback = true;
                    break;
                }
                throw error;
            }
        }
    } catch (err: any) {
        if (isMissingTableError(err)) {
            useLocalFallback = true;
        } else {
            throw err;
        }
    }

    if (useLocalFallback) {
        const idSet = new Set(uniqueIds);
        const local = await readLocalStore();
        local.entries = local.entries.map((e) =>
            idSet.has(e.id)
                ? {
                      ...e,
                      ...(params.reviewStatus ? { review_status: params.reviewStatus } : {}),
                      ...(params.publicationStatus
                          ? { publication_status: params.publicationStatus }
                          : {}),
                      updated_at: nowIso,
                  }
                : e
        );
        await writeLocalStore(local);
        return { updatedCount: uniqueIds.length, persistenceMode: 'local_pre_migration' };
    }

    return { updatedCount: uniqueIds.length, persistenceMode: 'supabase' };
}

export function buildArchiveCatalogCsv(entries: BrandArchiveEntry[]): string {
    const esc = (v: unknown) => {
        const s = String(v ?? '').replace(/"/g, '""');
        return `"${s}"`;
    };
    const headers = [
        'ID',
        'Año',
        'Fecha_Original',
        'Periodo',
        'Titulo',
        'Coleccion',
        'Diseno',
        'Categoria',
        'Concepto',
        'Fuente',
        'URL_Instagram',
        'URL_Website_Journal',
        'Estado_Recuperacion',
        'Estado_Revision',
        'Estado_Publicacion',
        'Caption_Original',
        'Descripcion_Editorial',
    ];
    const rows = entries.map((e) =>
        [
            e.id,
            e.archive_year ?? '',
            e.original_published_at ?? '',
            e.approximate_period_label ?? e.period_slug ?? '',
            e.title,
            e.collection_name ?? '',
            e.design_name ?? '',
            e.category ?? '',
            e.concept ?? '',
            e.source_label ?? e.source_method,
            e.instagram_url ?? '',
            e.website_or_journal_url ?? '',
            e.recovery_status,
            e.review_status,
            e.publication_status,
            e.original_caption ?? '',
            e.editorial_description ?? '',
        ]
            .map(esc)
            .join(',')
    );
    return `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
}

function slugifyForJournal(raw: string): string {
    return (raw || 'archivo-by-katherine-carroll')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 72) || 'archivo-by-katherine-carroll';
}

function mapArchiveCategoryToJournalCategory(rawCategory?: string | null): string {
    const c = (rawCategory || '').toLowerCase();
    if (c.includes('runway') || c.includes('pasarela') || c.includes('nyfw') || c.includes('desfile')) {
        return 'runway_events';
    }
    if (c.includes('prensa') || c.includes('entrevista') || c.includes('press')) {
        return 'press_interviews';
    }
    if (c.includes('colecci') || c.includes('carnaval') || c.includes('gala') || c.includes('novia') || c.includes('lanzamiento')) {
        return 'collections_launches';
    }
    return 'backstage_experiences';
}

export interface CreateJournalDraftResult {
    postId: string;
    slug: string;
    alreadyExists: boolean;
    usedFallbackCover: boolean;
    websiteOrJournalUrl: string;
}

/**
 * Crea un borrador (`draft`) en `public.editorial_posts` a partir de una pieza
 * curada del Archivo Histórico SIN modificar `original_caption` y guardando
 * el vínculo (`linked_journal_post_id`) para evitar duplicados.
 */
export async function createJournalDraftFromArchiveEntry(
    entry: BrandArchiveEntry
): Promise<CreateJournalDraftResult> {
    if (entry.linked_journal_post_id) {
        return {
            postId: entry.linked_journal_post_id,
            slug: (entry.website_or_journal_url || '').split('#')[1] || '',
            alreadyExists: true,
            usedFallbackCover: false,
            websiteOrJournalUrl: entry.website_or_journal_url || '/journal',
        };
    }

    const baseTitle = (
        entry.design_name ||
        entry.ai_suggestions?.suggested_title ||
        entry.title ||
        'Pieza de archivo By Katherine Carroll'
    ).trim();

    const bodyEs = (
        entry.editorial_description ||
        entry.ai_suggestions?.suggested_editorial_description ||
        entry.concept ||
        entry.original_caption ||
        `Pieza destacada del archivo documental de By Katherine Carroll · Atelier de Autor (${entry.archive_year || 'Archivo histórico'}).`
    ).trim();

    const summaryEs =
        bodyEs.length > 210 ? `${bodyEs.slice(0, 207).trim()}...` : bodyEs;

    const imageMedia =
        entry.media.find((m) => m.media_type === 'image' && (m.public_url || m.source_media_url)) ||
        null;
    const rawCover = (imageMedia?.public_url || imageMedia?.source_media_url || '').trim();
    const isSafeRemoteCover = /^https:\/\/[^\s]+$/i.test(rawCover);
    const coverImagePath = isSafeRemoteCover ? rawCover : 'local:editorial/atelier-workspace';
    const usedFallbackCover = !isSafeRemoteCover;

    const uniqueSuffix = entry.id.replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase() || Date.now().toString(36);
    const slug = `${slugifyForJournal(baseTitle)}-${uniqueSuffix}`;
    const journalCategory = mapArchiveCategoryToJournalCategory(
        entry.category || entry.ai_suggestions?.suggested_category
    );

    const publishedDate =
        entry.original_published_at && /^\d{4}-\d{2}-\d{2}/.test(entry.original_published_at)
            ? entry.original_published_at.slice(0, 10)
            : new Date().toISOString().slice(0, 10);

    const { data: inserted, error: insertErr } = await supabase
        .from('editorial_posts')
        .insert({
            slug,
            title_es: baseTitle,
            title_en: baseTitle,
            summary_es: summaryEs,
            summary_en: summaryEs,
            content_es: bodyEs,
            content_en: bodyEs,
            category: journalCategory,
            primary_language: 'both',
            published_date: publishedDate,
            cover_image_path: coverImagePath,
            cover_image_alt_es: `${baseTitle} · By Katherine Carroll Atelier de Autor`,
            cover_image_alt_en: `${baseTitle} · By Katherine Carroll Bespoke Atelier`,
            gallery: [],
            external_source_url: entry.instagram_url || null,
            external_source_name: entry.instagram_url ? 'Instagram Archivo' : 'Archivo Histórico Atelier',
            related_event_id: null,
            origin_type: 'manual',
            publication_status: 'draft',
            is_featured: false,
            display_order: 50,
            seo_title_es: `${baseTitle} · By Katherine Carroll`,
            seo_title_en: `${baseTitle} · By Katherine Carroll`,
            seo_description_es: summaryEs.slice(0, 160),
            seo_description_en: summaryEs.slice(0, 160),
            vip_portal_only: false,
        })
        .select('id, slug')
        .single();

    if (insertErr || !inserted?.id) {
        throw new Error(
            insertErr?.message || 'No se pudo crear el borrador en The Journal.'
        );
    }

    const journalUrl = `/journal#${inserted.slug}`;
    await supabase
        .from('brand_archive_entries')
        .update({
            linked_journal_post_id: inserted.id,
            website_or_journal_url: journalUrl,
            publication_status:
                entry.publication_status === 'draft'
                    ? 'ready_for_portfolio'
                    : entry.publication_status,
            updated_at: new Date().toISOString(),
        })
        .eq('id', entry.id);

    return {
        postId: String(inserted.id),
        slug: String(inserted.slug),
        alreadyExists: false,
        usedFallbackCover,
        websiteOrJournalUrl: journalUrl,
    };
}
