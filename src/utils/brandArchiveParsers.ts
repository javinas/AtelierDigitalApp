// ==============================================================================
// ATELIER DIGITAL — PARSERS, DEDUP Y AUDITORÍA DEL ARCHIVO HISTÓRICO
// Archivo: src/utils/brandArchiveParsers.ts
// ==============================================================================
// Implementa:
//   · Método 1: Parser completo del archivo ZIP oficial de Meta / Instagram
//     (posts_*.json, reels.json, igtv_videos.json, archived_posts.json,
//      carruseles, multimedia binaria en ZIP y corrección UTF-8 Meta mojibake)
//   · Método 3D: Parser de archivos personales (JPG/PNG/WEBP/MP4/MOV, ZIP,
//     CSV y JSON de metadatos)
//   · Detección cruzada de duplicados entre Métodos 1, 2 y 3
//   · Auditoría de completitud (vacíos por período, sin imagen, sin fecha)
//   · Línea de tiempo cronológica y filtros parametrizables
// ==============================================================================

import {
    BrandArchiveCandidateMedia,
    BrandArchiveCompletenessAudit,
    BrandArchiveDatePrecision,
    BrandArchiveEntry,
    BrandArchiveFilterState,
    BrandArchiveImportCandidate,
    BrandArchiveMediaType,
    BrandArchivePeriod,
    BrandArchiveRecoveryStatus,
    ZipParsePreviewResult,
} from '../types/brandArchive';
import {
    decodeUtf8Bytes,
    ExtractedZipEntry,
    extractEntriesFromZipBuffer,
} from './zipReader';

export const DEFAULT_CONFIGURABLE_PERIODS: BrandArchivePeriod[] = [
    {
        id: 'period-2015-2018',
        slug: '2015-2018',
        label: 'Orígenes & Primeras Creaciones (2015–2018)',
        start_year: 2015,
        end_year: 2018,
        description: 'Primeras siluetas, formación artesanal y consolidación inicial de firma.',
        display_order: 1,
        is_active: true,
    },
    {
        id: 'period-2019-2022',
        slug: '2019-2022',
        label: 'Consolidación Atelier & Medida (2019–2022)',
        start_year: 2019,
        end_year: 2022,
        description: 'Vestidos de gala, ocasiones especiales y lenguaje estructural propio.',
        display_order: 2,
        is_active: true,
    },
    {
        id: 'period-2023-2026',
        slug: '2023-2026',
        label: 'Alta Costura & Proyección Internacional (2023–2026)',
        start_year: 2023,
        end_year: 2026,
        description: 'Colecciones contemporáneas, Runway 7 NYFW y Atelier Digital.',
        display_order: 3,
        is_active: true,
    },
];

/**
 * Meta/Instagram exporta cadenas UTF-8 como bytes latin1 escapados
 * (ej. "Dise\u00c3\u00b1o"). Esta función corrige ese encoding sin dañar texto ya limpio.
 */
export function fixMetaUtf8Mojibake(input?: string | null): string {
    if (!input) return '';
    const trimmed = String(input);
    if (!/[\u00c2-\u00f4][\u0080-\u00bf]/.test(trimmed)) {
        return trimmed;
    }
    try {
        const bytes = new Uint8Array(trimmed.length);
        for (let i = 0; i < trimmed.length; i += 1) {
            const code = trimmed.charCodeAt(i);
            if (code > 255) return trimmed;
            bytes[i] = code;
        }
        const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        return decoded;
    } catch {
        return trimmed;
    }
}

export async function computeBytesSha256(bytes: Uint8Array): Promise<string> {
    try {
        const subtle = (globalThis as any)?.crypto?.subtle;
        if (subtle && typeof subtle.digest === 'function') {
            const copy = new Uint8Array(bytes).buffer;
            const digest = await subtle.digest('SHA-256', copy);
            return Array.from(new Uint8Array(digest))
                .map((b) => b.toString(16).padStart(2, '0'))
                .join('');
        }
    } catch {
        // Fallback abajo
    }

    const proc = (globalThis as any)?.process;
    const nodeCrypto = proc?.getBuiltinModule?.('crypto');
    if (nodeCrypto && typeof nodeCrypto.createHash === 'function') {
        try {
            return nodeCrypto.createHash('sha256').update(bytes).digest('hex');
        } catch {
            // Fallback abajo
        }
    }

    // FNV-1a extendido 64-bit determinístico si WebCrypto no está disponible
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < bytes.length; i += 1) {
        h1 ^= bytes[i];
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= bytes[i] + i;
        h2 = Math.imul(h2, 0x85ebca6b);
    }
    return `fnv-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
        .toString(16)
        .padStart(8, '0')}-${bytes.byteLength}`;
}

export function normalizeTextForFingerprint(text?: string | null): string {
    return (text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/https?:\/\/\S+/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .slice(0, 140);
}

export function computeContentFingerprint(parts: {
    sourceExternalId?: string | null;
    instagramUrl?: string | null;
    websiteOrJournalUrl?: string | null;
    originalCaption?: string | null;
    originalPublishedAt?: string | null;
    mediaHashes?: string[];
}): string {
    if (parts.sourceExternalId && parts.sourceExternalId.trim()) {
        return `ext:${parts.sourceExternalId.trim()}`;
    }
    if (parts.instagramUrl && parts.instagramUrl.trim()) {
        return `igurl:${parts.instagramUrl.trim().replace(/\/+$/, '').toLowerCase()}`;
    }
    const dayKey = parts.originalPublishedAt
        ? parts.originalPublishedAt.slice(0, 10)
        : 'undated';
    const captionKey = normalizeTextForFingerprint(parts.originalCaption);
    const hashKey = (parts.mediaHashes || []).slice(0, 3).sort().join(',');
    if (parts.websiteOrJournalUrl && !captionKey && !hashKey) {
        return `web:${parts.websiteOrJournalUrl.trim().replace(/\/+$/, '').toLowerCase()}`;
    }
    return `fp:${dayKey}|${captionKey || 'notext'}|${hashKey || 'nomedia'}`;
}

export function detectMediaMimeFromFilename(
    filename: string
): { mimeType: string; mediaType: BrandArchiveMediaType; supported: boolean } {
    const lower = filename.toLowerCase();
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
        return { mimeType: 'image/jpeg', mediaType: 'image', supported: true };
    }
    if (lower.endsWith('.png')) {
        return { mimeType: 'image/png', mediaType: 'image', supported: true };
    }
    if (lower.endsWith('.webp')) {
        return { mimeType: 'image/webp', mediaType: 'image', supported: true };
    }
    if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) {
        return { mimeType: 'video/mp4', mediaType: 'video', supported: true };
    }
    if (lower.endsWith('.mov')) {
        return { mimeType: 'video/quicktime', mediaType: 'video', supported: true };
    }
    return { mimeType: 'application/octet-stream', mediaType: 'image', supported: false };
}

export function extractHashtagsFromText(text?: string | null): string[] {
    if (!text) return [];
    const matches = text.match(/#[a-zA-Z0-9_áéíóúÁÉÍÓÚñÑ]+/g) || [];
    const unique = new Set<string>();
    for (const raw of matches) {
        const clean = raw.slice(1).toLowerCase();
        if (clean.length >= 2) unique.add(clean);
    }
    return Array.from(unique).slice(0, 12);
}

export function deriveTitleFromCaption(caption?: string | null, fallback = 'Pieza de Archivo'): string {
    const clean = (caption || '').trim();
    if (!clean) return fallback;
    const firstLine = clean.split(/\r?\n/)[0].replace(/#[a-zA-Z0-9_áéíóúÁÉÍÓÚñÑ]+/g, '').trim();
    if (!firstLine) return fallback;
    return firstLine.length > 78 ? `${firstLine.slice(0, 75).trim()}...` : firstLine;
}

export function parseFlexibleTimestamp(raw?: unknown): {
    iso: string | null;
    year: number | null;
    precision: BrandArchiveDatePrecision;
} {
    if (raw === null || raw === undefined || raw === '') {
        return { iso: null, year: null, precision: 'unknown' };
    }
    if (typeof raw === 'number' && Number.isFinite(raw)) {
        const ms = raw > 1e12 ? raw : raw * 1000;
        const d = new Date(ms);
        if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 2005 && d.getUTCFullYear() <= 2035) {
            return { iso: d.toISOString(), year: d.getUTCFullYear(), precision: 'exact' };
        }
        if (raw >= 2005 && raw <= 2035 && Number.isInteger(raw)) {
            return { iso: null, year: raw, precision: 'year' };
        }
    }
    const str = String(raw).trim();
    if (/^\d{4}$/.test(str)) {
        const y = Number(str);
        if (y >= 2005 && y <= 2035) {
            return { iso: null, year: y, precision: 'year' };
        }
    }
    if (/^\d{4}-\d{2}$/.test(str)) {
        const y = Number(str.slice(0, 4));
        return { iso: `${str}-01T12:00:00.000Z`, year: y, precision: 'month' };
    }
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime()) && parsed.getUTCFullYear() >= 2005) {
        return {
            iso: parsed.toISOString(),
            year: parsed.getUTCFullYear(),
            precision: 'exact',
        };
    }
    return { iso: null, year: null, precision: 'unknown' };
}

export function evaluateRecoveryStatus(params: {
    mediaCount: number;
    hasDateOrPeriod: boolean;
    hasCollectionOrConcept: boolean;
}): {
    recoveryStatus: BrandArchiveRecoveryStatus;
    pendingFields: string[];
} {
    const pendingFields: string[] = [];
    if (params.mediaCount === 0) pendingFields.push('imagenes');
    if (!params.hasDateOrPeriod) pendingFields.push('fecha_o_periodo');
    if (!params.hasCollectionOrConcept) pendingFields.push('coleccion_o_concepto');

    if (params.mediaCount === 0) {
        return { recoveryStatus: 'partial_missing_media', pendingFields };
    }
    if (!params.hasDateOrPeriod) {
        return { recoveryStatus: 'partial_missing_date', pendingFields };
    }
    if (!params.hasCollectionOrConcept) {
        return { recoveryStatus: 'pending_enrichment', pendingFields };
    }
    return { recoveryStatus: 'complete', pendingFields: [] };
}

export function checkDuplicateAgainstArchive(
    candidate: {
        sourceExternalId?: string | null;
        instagramUrl?: string | null;
        websiteOrJournalUrl?: string | null;
        contentFingerprint: string;
        mediaHashes: string[];
        linkedJournalPostId?: string | null;
        linkedJournalEventId?: string | null;
    },
    existingEntries: BrandArchiveEntry[]
): { isDuplicate: boolean; reason: string | null; matchedExistingId: string | null } {
    for (const existing of existingEntries) {
        if (
            candidate.sourceExternalId &&
            existing.source_external_id &&
            candidate.sourceExternalId.trim() === existing.source_external_id.trim()
        ) {
            return {
                isDuplicate: true,
                reason: `Mismo ID externo (${candidate.sourceExternalId})`,
                matchedExistingId: existing.id,
            };
        }
        if (
            candidate.instagramUrl &&
            existing.instagram_url &&
            candidate.instagramUrl.trim().replace(/\/+$/, '').toLowerCase() ===
                existing.instagram_url.trim().replace(/\/+$/, '').toLowerCase()
        ) {
            return {
                isDuplicate: true,
                reason: 'Misma URL de Instagram ya importada',
                matchedExistingId: existing.id,
            };
        }
        if (
            candidate.linkedJournalPostId &&
            existing.linked_journal_post_id === candidate.linkedJournalPostId
        ) {
            return {
                isDuplicate: true,
                reason: 'Artículo de The Journal ya enlazado al archivo',
                matchedExistingId: existing.id,
            };
        }
        if (
            candidate.linkedJournalEventId &&
            existing.linked_journal_event_id === candidate.linkedJournalEventId
        ) {
            return {
                isDuplicate: true,
                reason: 'Evento de The Journal ya enlazado al archivo',
                matchedExistingId: existing.id,
            };
        }
        if (
            candidate.contentFingerprint &&
            existing.content_fingerprint &&
            candidate.contentFingerprint === existing.content_fingerprint
        ) {
            return {
                isDuplicate: true,
                reason: 'Huella de contenido idéntica (texto/fecha/medios)',
                matchedExistingId: existing.id,
            };
        }
        if (candidate.mediaHashes.length > 0 && existing.media.length > 0) {
            const existingHashes = new Set(
                existing.media.map((m) => m.sha256_hash).filter(Boolean) as string[]
            );
            const matchedHash = candidate.mediaHashes.find((h) => existingHashes.has(h));
            if (matchedHash) {
                return {
                    isDuplicate: true,
                    reason: 'Imagen/archivo binario idéntico ya archivado (SHA-256)',
                    matchedExistingId: existing.id,
                };
            }
        }
    }
    return { isDuplicate: false, reason: null, matchedExistingId: null };
}

function buildInlinePreviewDataUrl(bytes: Uint8Array, mimeType: string): string | null {
    if (mimeType.startsWith('image/') && bytes.byteLength <= 2_500_000) {
        try {
            const NodeBuffer = (globalThis as any)?.Buffer;
            if (NodeBuffer && typeof NodeBuffer.from === 'function') {
                return `data:${mimeType};base64,${NodeBuffer.from(bytes).toString('base64')}`;
            }
            let binary = '';
            const chunk = 0x8000;
            for (let i = 0; i < bytes.length; i += chunk) {
                binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
            }
            if (typeof btoa === 'function') {
                return `data:${mimeType};base64,${btoa(binary)}`;
            }
        } catch {
            // Continuar a objectURL en web si falla base64
        }
    }

    // En web, generar blob URL instantáneo para imágenes grandes (>2.5MB) o videos/reels
    if (
        (mimeType.startsWith('image/') || mimeType.startsWith('video/')) &&
        typeof URL !== 'undefined' &&
        typeof URL.createObjectURL === 'function' &&
        typeof Blob !== 'undefined'
    ) {
        try {
            const copy = new Uint8Array(bytes.byteLength);
            copy.set(bytes);
            return URL.createObjectURL(new Blob([copy], { type: mimeType }));
        } catch {
            return null;
        }
    }
    return null;
}

function findMediaEntryInZipMap(
    uri: string,
    zipByLowerPath: Map<string, ExtractedZipEntry>,
    zipByBasename: Map<string, ExtractedZipEntry>
): ExtractedZipEntry | null {
    const normalized = uri.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
    if (zipByLowerPath.has(normalized)) {
        return zipByLowerPath.get(normalized)!;
    }
    // Algunas exportaciones anidan una carpeta raíz (ej. instagram-user-date/media/posts/...)
    for (const [k, entry] of zipByLowerPath.entries()) {
        if (k.endsWith(`/${normalized}`) || k.endsWith(normalized)) {
            return entry;
        }
    }
    const base = normalized.split('/').pop() || '';
    if (base && zipByBasename.has(base)) {
        return zipByBasename.get(base)!;
    }
    return null;
}

function normalizeRawMetaPostArray(parsed: unknown): any[] {
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        for (const key of [
            'ig_reels_media',
            'ig_igtv_media',
            'ig_stories',
            'ig_archived_post_media',
            'posts',
            'items',
        ]) {
            if (Array.isArray(obj[key])) return obj[key] as any[];
        }
    }
    return [];
}

/**
 * MÉTODO 1 — PARSER OFICIAL DEL ARCHIVO ZIP DE INSTAGRAM (META)
 */
export async function parseInstagramExportZip(
    zipBuffer: ArrayBuffer | Uint8Array,
    fileName: string,
    existingEntries: BrandArchiveEntry[] = []
): Promise<ZipParsePreviewResult> {
    const entries = await extractEntriesFromZipBuffer(zipBuffer);
    const warnings: string[] = [];

    const zipByLowerPath = new Map<string, ExtractedZipEntry>();
    const zipByBasename = new Map<string, ExtractedZipEntry>();
    const mediaEntries: ExtractedZipEntry[] = [];
    const postJsonEntries: ExtractedZipEntry[] = [];

    for (const entry of entries) {
        const lower = entry.path.toLowerCase();
        zipByLowerPath.set(lower, entry);
        const base = lower.split('/').pop() || lower;
        if (!zipByBasename.has(base)) {
            zipByBasename.set(base, entry);
        }

        const mediaInfo = detectMediaMimeFromFilename(lower);
        if (mediaInfo.supported) {
            mediaEntries.push(entry);
        }

        if (
            lower.endsWith('.json') &&
            (lower.includes('posts') ||
                lower.includes('reels') ||
                lower.includes('igtv') ||
                lower.includes('archived_post') ||
                lower.includes('stories') ||
                lower.includes('content/'))
        ) {
            postJsonEntries.push(entry);
        }
    }

    if (postJsonEntries.length === 0) {
        warnings.push(
            'No se encontraron JSON estándar de publicaciones (posts_*.json / reels.json) en este ZIP. Asegúrate de descargar la exportación en formato JSON desde el Centro de Cuentas de Meta.'
        );
    }

    const candidates: BrandArchiveImportCandidate[] = [];
    const usedZipMediaPaths = new Set<string>();
    const seenBatchFingerprints = new Set<string>();
    let candidateSeq = 1;

    for (const jsonEntry of postJsonEntries) {
        let parsed: unknown;
        try {
            parsed = JSON.parse(decodeUtf8Bytes(jsonEntry.bytes));
        } catch {
            warnings.push(`No se pudo leer el JSON ${jsonEntry.path}.`);
            continue;
        }

        const items = normalizeRawMetaPostArray(parsed);
        for (const item of items) {
            if (!item || typeof item !== 'object') continue;

            // Meta estructura publicaciones como { media: [...], title?, creation_timestamp? }
            // o bien directamente cada nodo media con { uri, creation_timestamp, title }
            const rawMediaNodes: any[] = Array.isArray(item.media) && item.media.length > 0
                ? item.media
                : item.uri
                ? [item]
                : [];

            if (rawMediaNodes.length === 0 && !item.title && !item.caption) {
                continue;
            }

            const rawTitle = fixMetaUtf8Mojibake(
                item.title ||
                    item.caption ||
                    rawMediaNodes.find((m) => m?.title || m?.caption)?.title ||
                    rawMediaNodes.find((m) => m?.title || m?.caption)?.caption ||
                    ''
            ).trim();

            const rawTimestamp =
                item.creation_timestamp ??
                rawMediaNodes.find((m) => m?.creation_timestamp)?.creation_timestamp ??
                item.taken_at;

            const timeInfo = parseFlexibleTimestamp(rawTimestamp);
            const candidateMedia: BrandArchiveCandidateMedia[] = [];
            const mediaHashes: string[] = [];

            for (let mIdx = 0; mIdx < rawMediaNodes.length; mIdx += 1) {
                const node = rawMediaNodes[mIdx];
                const uri = typeof node?.uri === 'string' ? node.uri : '';
                const matchedZipFile = uri
                    ? findMediaEntryInZipMap(uri, zipByLowerPath, zipByBasename)
                    : null;

                const resolvedName =
                    matchedZipFile?.path.split('/').pop() ||
                    uri.split('/').pop() ||
                    `media-${candidateSeq}-${mIdx + 1}.jpg`;
                const mimeInfo = detectMediaMimeFromFilename(resolvedName);
                const fileBytes = matchedZipFile?.bytes || null;
                const sha256Hash = fileBytes
                    ? await computeBytesSha256(fileBytes)
                    : `missing:${uri || resolvedName}:${candidateSeq}:${mIdx}`;

                if (matchedZipFile) {
                    usedZipMediaPaths.add(matchedZipFile.path.toLowerCase());
                }
                if (fileBytes) {
                    mediaHashes.push(sha256Hash);
                }

                const nodeTime = parseFlexibleTimestamp(node?.creation_timestamp ?? rawTimestamp);
                candidateMedia.push({
                    tempId: `zip-media-${candidateSeq}-${mIdx}`,
                    mediaType: mimeInfo.mediaType,
                    carouselIndex: mIdx,
                    originalFilename: resolvedName,
                    mimeType: mimeInfo.mimeType,
                    sizeBytes: fileBytes?.byteLength || 0,
                    sha256Hash,
                    capturedAt: nodeTime.iso,
                    localBlobBytes: fileBytes,
                    previewDataUrl: fileBytes
                        ? buildInlinePreviewDataUrl(fileBytes, mimeInfo.mimeType)
                        : null,
                    preservedMetadata: {
                        zip_uri: uri || null,
                        media_found_in_zip: Boolean(matchedZipFile),
                        media_metadata: node?.media_metadata || null,
                    },
                });
            }

            const linkedFileMedia = candidateMedia.filter((m) => Boolean(m.localBlobBytes));
            const title = deriveTitleFromCaption(
                rawTitle,
                candidateMedia.length > 1
                    ? `Carrusel histórico (${candidateMedia.length} piezas)`
                    : 'Publicación de archivo Instagram'
            );

            const contentFingerprint = computeContentFingerprint({
                originalCaption: rawTitle,
                originalPublishedAt: timeInfo.iso,
                mediaHashes,
            });

            let dupCheck = checkDuplicateAgainstArchive(
                {
                    contentFingerprint,
                    mediaHashes,
                },
                existingEntries
            );
            if (!dupCheck.isDuplicate && seenBatchFingerprints.has(contentFingerprint)) {
                dupCheck = {
                    isDuplicate: true,
                    reason: 'Publicación repetida dentro del mismo archivo ZIP',
                    matchedExistingId: null,
                };
            }
            seenBatchFingerprints.add(contentFingerprint);

            const tags = extractHashtagsFromText(rawTitle);
            const { pendingFields } = evaluateRecoveryStatus({
                mediaCount: linkedFileMedia.length,
                hasDateOrPeriod: Boolean(timeInfo.iso || timeInfo.year),
                hasCollectionOrConcept: false,
            });

            candidates.push({
                tempId: `ig-zip-${candidateSeq}`,
                selected: !dupCheck.isDuplicate,
                sourceMethod: 'instagram_export_zip',
                sourceLabel: `Exportación oficial Meta ZIP (${jsonEntry.path.split('/').pop()})`,
                title,
                tags,
                originalCaption: rawTitle || null,
                originalPublishedAt: timeInfo.iso,
                archiveYear: timeInfo.year,
                datePrecision: timeInfo.precision,
                media: candidateMedia,
                pendingFields,
                contentFingerprint,
                isDuplicate: dupCheck.isDuplicate,
                duplicateReason: dupCheck.reason,
                matchedExistingId: dupCheck.matchedExistingId,
                rawSourceMetadata: {
                    json_path: jsonEntry.path,
                    carousel_count: rawMediaNodes.length,
                    creation_timestamp: rawTimestamp ?? null,
                },
            });
            candidateSeq += 1;
        }
    }

    const unlinkedMedia = mediaEntries.filter(
        (m) => !usedZipMediaPaths.has(m.path.toLowerCase())
    );

    if (unlinkedMedia.length > 0 && candidates.length === 0) {
        // ZIP contiene imágenes históricas de IG o galería sin JSON indexador: exponerlas para recuperación asistida
        for (const m of unlinkedMedia) {
            const mimeInfo = detectMediaMimeFromFilename(m.path);
            const sha256 = await computeBytesSha256(m.bytes);
            const dupCheck = checkDuplicateAgainstArchive(
                { contentFingerprint: `file:${sha256}`, mediaHashes: [sha256] },
                existingEntries
            );
            candidates.push({
                tempId: `zip-raw-${candidateSeq}`,
                selected: !dupCheck.isDuplicate,
                sourceMethod: 'instagram_export_zip',
                sourceLabel: `Multimedia en ZIP (${m.path})`,
                title: m.path.split('/').pop()?.replace(/\.[^.]+$/, '') || 'Imagen recuperada',
                tags: [],
                originalCaption: null,
                originalPublishedAt: null,
                archiveYear: null,
                datePrecision: 'unknown',
                media: [
                    {
                        tempId: `zip-raw-m-${candidateSeq}`,
                        mediaType: mimeInfo.mediaType,
                        carouselIndex: 0,
                        originalFilename: m.path.split('/').pop() || 'archivo',
                        mimeType: mimeInfo.mimeType,
                        sizeBytes: m.bytes.byteLength,
                        sha256Hash: sha256,
                        localBlobBytes: m.bytes,
                        previewDataUrl: buildInlinePreviewDataUrl(m.bytes, mimeInfo.mimeType),
                        preservedMetadata: { zip_path: m.path },
                    },
                ],
                pendingFields: ['fecha_o_periodo', 'coleccion_o_concepto'],
                contentFingerprint: `file:${sha256}`,
                isDuplicate: dupCheck.isDuplicate,
                duplicateReason: dupCheck.reason,
                matchedExistingId: dupCheck.matchedExistingId,
                rawSourceMetadata: { zip_path: m.path, unindexed_in_json: true },
            });
            candidateSeq += 1;
        }
    }

    return {
        fileName,
        totalFilesInZip: entries.length,
        jsonFilesCount: postJsonEntries.length,
        mediaFilesCount: mediaEntries.length,
        candidates,
        unlinkedMediaCount: unlinkedMedia.length,
        warnings,
    };
}

/**
 * MÉTODO 3D — PARSER DE ZIP DE ARCHIVOS PERSONALES DE KATHERINE
 */
export async function buildPersonalZipPreview(
    zipBuffer: ArrayBuffer | Uint8Array,
    fileName: string,
    existingEntries: BrandArchiveEntry[] = []
): Promise<ZipParsePreviewResult> {
    const entries = await extractEntriesFromZipBuffer(zipBuffer);
    const warnings: string[] = [];
    const mediaEntries: ExtractedZipEntry[] = [];
    const metadataFiles: ExtractedZipEntry[] = [];

    for (const entry of entries) {
        const lower = entry.path.toLowerCase();
        if (lower.includes('__macosx') || lower.endsWith('.ds_store')) continue;
        const mimeInfo = detectMediaMimeFromFilename(lower);
        if (mimeInfo.supported) {
            mediaEntries.push(entry);
        } else if (lower.endsWith('.csv') || lower.endsWith('.json')) {
            metadataFiles.push(entry);
        }
    }

    const mediaByBase = new Map<string, ExtractedZipEntry>();
    for (const m of mediaEntries) {
        const base = (m.path.split('/').pop() || m.path).toLowerCase();
        mediaByBase.set(base, m);
    }

    const candidates: BrandArchiveImportCandidate[] = [];
    const usedBases = new Set<string>();
    let seq = 1;

    // Procesar manifiestos CSV / JSON si vienen dentro del ZIP
    for (const meta of metadataFiles) {
        const rawText = decodeUtf8Bytes(meta.bytes);
        const isJson = meta.path.toLowerCase().endsWith('.json');
        const rows = isJson ? parseJsonManifestRows(rawText) : parseCsvManifestRows(rawText);
        for (const row of rows) {
            const linkedFileKey = String(row.filename || row.archivo || row.image || '')
                .split('/')
                .pop()
                ?.toLowerCase();
            const matchedMedia = linkedFileKey ? mediaByBase.get(linkedFileKey) : undefined;
            if (matchedMedia && linkedFileKey) {
                usedBases.add(linkedFileKey);
            }
            const candidate = await buildPersonalRowCandidate(
                row,
                matchedMedia ? [matchedMedia] : [],
                `Archivo personal (${meta.path.split('/').pop()})`,
                seq,
                existingEntries
            );
            candidates.push(candidate);
            seq += 1;
        }
    }

    // Archivos sueltos de imagen/video en el ZIP que no estaban referenciados en CSV/JSON
    for (const media of mediaEntries) {
        const base = (media.path.split('/').pop() || media.path).toLowerCase();
        if (usedBases.has(base)) continue;

        const yearMatch = media.path.match(/(?:^|[^0-9])(20[0-3]\d)(?:[^0-9]|$)/);
        const inferredYear = yearMatch ? Number(yearMatch[1]) : null;
        const folderParts = media.path.split('/').filter(Boolean);
        const inferredCollection =
            folderParts.length >= 2 ? folderParts[folderParts.length - 2] : null;

        const candidate = await buildPersonalRowCandidate(
            {
                title: base.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
                year: inferredYear ?? undefined,
                collection: inferredCollection ?? undefined,
            },
            [media],
            `Archivo personal ZIP (${fileName})`,
            seq,
            existingEntries
        );
        candidates.push(candidate);
        seq += 1;
    }

    if (candidates.length === 0) {
        warnings.push(
            'El ZIP no contiene imágenes JPG/PNG/WebP, videos MP4/MOV ni metadatos CSV/JSON reconocibles.'
        );
    }

    return {
        fileName,
        totalFilesInZip: entries.length,
        jsonFilesCount: metadataFiles.length,
        mediaFilesCount: mediaEntries.length,
        candidates,
        unlinkedMediaCount: 0,
        warnings,
    };
}

export function parseCsvManifestRows(csvText: string): Record<string, string>[] {
    const lines = csvText
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];

    const delimiter = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
    const parseLine = (line: string): string[] => {
        const cells: string[] = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i += 1) {
            const ch = line[i];
            if (ch === '"') {
                if (inQuotes && line[i + 1] === '"') {
                    cur += '"';
                    i += 1;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch === delimiter && !inQuotes) {
                cells.push(cur.trim());
                cur = '';
            } else {
                cur += ch;
            }
        }
        cells.push(cur.trim());
        return cells;
    };

    const headers = parseLine(lines[0]).map((h) =>
        h
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/\s+/g, '_')
    );

    const rows: Record<string, string>[] = [];
    for (let r = 1; r < lines.length; r += 1) {
        const vals = parseLine(lines[r]);
        const obj: Record<string, string> = {};
        headers.forEach((h, idx) => {
            if (vals[idx] !== undefined && vals[idx] !== '') {
                obj[h] = vals[idx];
            }
        });
        if (Object.keys(obj).length > 0) rows.push(obj);
    }
    return rows;
}

export function parseJsonManifestRows(jsonText: string): Record<string, any>[] {
    try {
        const parsed = JSON.parse(jsonText.replace(/^\uFEFF/, ''));
        if (Array.isArray(parsed)) return parsed.filter((x) => x && typeof x === 'object');
        if (parsed && typeof parsed === 'object') {
            for (const k of ['items', 'records', 'entries', 'archive', 'posts']) {
                if (Array.isArray((parsed as any)[k])) return (parsed as any)[k];
            }
            return [parsed];
        }
    } catch {
        // Ignorar JSON inválido
    }
    return [];
}

async function buildPersonalRowCandidate(
    row: Record<string, any>,
    mediaFiles: ExtractedZipEntry[],
    sourceLabel: string,
    seq: number,
    existingEntries: BrandArchiveEntry[]
): Promise<BrandArchiveImportCandidate> {
    const rawDate = row.fecha || row.date || row.published_at || row.year || row.ano;
    const timeInfo = parseFlexibleTimestamp(rawDate);
    const approxPeriod =
        String(row.periodo || row.period || row.epoca || row.approximate_period || '').trim() ||
        null;

    const title = String(
        row.titulo || row.title || row.diseno || row.design || row.design_name || 'Registro personal'
    ).trim();
    const collectionName =
        String(row.coleccion || row.collection || row.collection_name || '').trim() || null;
    const concept = String(row.concepto || row.concept || '').trim() || null;
    const description =
        String(row.descripcion || row.description || row.notas || row.notes || '').trim() || null;
    const rawTags = String(row.etiquetas || row.tags || '')
        .split(/[,;|]/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);

    const media: BrandArchiveCandidateMedia[] = [];
    const hashes: string[] = [];

    for (let i = 0; i < mediaFiles.length; i += 1) {
        const file = mediaFiles[i];
        const mimeInfo = detectMediaMimeFromFilename(file.path);
        const sha = await computeBytesSha256(file.bytes);
        hashes.push(sha);
        media.push({
            tempId: `pers-m-${seq}-${i}`,
            mediaType: mimeInfo.mediaType,
            carouselIndex: i,
            originalFilename: file.path.split('/').pop() || 'archivo',
            mimeType: mimeInfo.mimeType,
            sizeBytes: file.bytes.byteLength,
            sha256Hash: sha,
            localBlobBytes: file.bytes,
            previewDataUrl: buildInlinePreviewDataUrl(file.bytes, mimeInfo.mimeType),
            preservedMetadata: { original_path: file.path },
        });
    }

    const contentFingerprint = computeContentFingerprint({
        originalCaption: description || title,
        originalPublishedAt: timeInfo.iso,
        mediaHashes: hashes,
    });

    const dupCheck = checkDuplicateAgainstArchive(
        {
            contentFingerprint,
            mediaHashes: hashes,
        },
        existingEntries
    );

    const { pendingFields } = evaluateRecoveryStatus({
        mediaCount: media.length,
        hasDateOrPeriod: Boolean(timeInfo.iso || timeInfo.year || approxPeriod),
        hasCollectionOrConcept: Boolean(collectionName || concept),
    });

    return {
        tempId: `personal-${seq}`,
        selected: !dupCheck.isDuplicate,
        sourceMethod: 'personal_files',
        sourceLabel: String(row.fuente || row.source || sourceLabel).trim(),
        title,
        collectionName,
        designName: String(row.diseno || row.design || row.design_name || '').trim() || null,
        concept,
        category: String(row.categoria || row.category || '').trim() || null,
        tags: rawTags,
        originalCaption: null,
        editorialDescription: description,
        originalPublishedAt: timeInfo.iso,
        approximatePeriodLabel: approxPeriod,
        archiveYear: timeInfo.year,
        datePrecision: approxPeriod && !timeInfo.iso && !timeInfo.year ? 'era_approximate' : timeInfo.precision,
        media,
        pendingFields,
        contentFingerprint,
        isDuplicate: dupCheck.isDuplicate,
        duplicateReason: dupCheck.reason,
        matchedExistingId: dupCheck.matchedExistingId,
        rawSourceMetadata: row,
    };
}

/**
 * Ordenamiento cronológico de entradas: más recientes primero o más antiguas primero,
 * colocando siempre los registros sin fecha al final o en sección específica.
 */
export function sortArchiveEntriesChronologically(
    entries: BrandArchiveEntry[],
    direction: 'asc' | 'desc' = 'desc'
): BrandArchiveEntry[] {
    return [...entries].sort((a, b) => {
        const score = (e: BrandArchiveEntry): number | null => {
            if (e.original_published_at) {
                const t = new Date(e.original_published_at).getTime();
                if (!Number.isNaN(t)) return t;
            }
            if (e.archive_year) {
                return new Date(`${e.archive_year}-06-15T12:00:00.000Z`).getTime();
            }
            return null;
        };
        const sa = score(a);
        const sb = score(b);
        if (sa === null && sb === null) {
            return b.created_at.localeCompare(a.created_at);
        }
        if (sa === null) return 1;
        if (sb === null) return -1;
        return direction === 'asc' ? sa - sb : sb - sa;
    });
}

export function filterArchiveEntries(
    entries: BrandArchiveEntry[],
    filters: BrandArchiveFilterState,
    periods: BrandArchivePeriod[]
): BrandArchiveEntry[] {
    const q = filters.searchQuery.trim().toLowerCase();
    const selectedPeriod =
        filters.periodSlug !== 'all'
            ? periods.find((p) => p.slug === filters.periodSlug)
            : null;
    const minY = filters.startYear.trim() ? Number(filters.startYear.trim()) : null;
    const maxY = filters.endYear.trim() ? Number(filters.endYear.trim()) : null;

    return entries.filter((e) => {
        if (selectedPeriod) {
            const matchesSlug = e.period_slug === selectedPeriod.slug;
            const matchesRange =
                typeof e.archive_year === 'number' &&
                (selectedPeriod.start_year === null || e.archive_year >= selectedPeriod.start_year) &&
                (selectedPeriod.end_year === null || e.archive_year <= selectedPeriod.end_year);
            if (!matchesSlug && !matchesRange) return false;
        }

        if (filters.year !== 'all' && e.archive_year !== filters.year) {
            return false;
        }

        if (minY && Number.isFinite(minY)) {
            if (!e.archive_year || e.archive_year < minY) return false;
        }
        if (maxY && Number.isFinite(maxY)) {
            if (!e.archive_year || e.archive_year > maxY) return false;
        }

        if (filters.collectionName !== 'all' && (e.collection_name || '') !== filters.collectionName) {
            return false;
        }
        if (filters.category !== 'all' && (e.category || '') !== filters.category) {
            return false;
        }
        if (filters.sourceMethod !== 'all' && e.source_method !== filters.sourceMethod) {
            return false;
        }
        if (filters.reviewStatus !== 'all' && e.review_status !== filters.reviewStatus) {
            return false;
        }
        if (filters.publicationStatus !== 'all' && e.publication_status !== filters.publicationStatus) {
            return false;
        }
        if (
            filters.tag !== 'all' &&
            !e.tags.some((t) => t.toLowerCase() === filters.tag.toLowerCase())
        ) {
            return false;
        }

        if (q.length > 0) {
            const haystack = [
                e.title,
                e.collection_name || '',
                e.design_name || '',
                e.concept || '',
                e.original_caption || '',
                e.editorial_description || '',
                e.category || '',
                e.approximate_period_label || '',
                e.tags.join(' '),
                e.source_label || '',
            ]
                .join(' ')
                .toLowerCase();
            if (!haystack.includes(q)) return false;
        }
        return true;
    });
}

/**
 * Auditoría de completitud para el Módulo de Recuperación Complementaria (Método 3).
 */
export function computeCompletenessAudit(
    entries: BrandArchiveEntry[],
    periods: BrandArchivePeriod[]
): BrandArchiveCompletenessAudit {
    const entriesMissingMedia = entries.filter((e) => e.media.length === 0);
    const entriesMissingDateOrCollection = entries.filter(
        (e) =>
            (!e.original_published_at && !e.archive_year && !e.approximate_period_label) ||
            !e.collection_name
    );
    const entriesPendingReview = entries.filter(
        (e) => e.review_status === 'pending_review' || e.review_status === 'needs_correction'
    );

    const incompletePeriods = periods.map((period) => {
        const matching = entries.filter(
            (e) =>
                e.period_slug === period.slug ||
                (typeof e.archive_year === 'number' &&
                    (period.start_year === null || e.archive_year >= period.start_year) &&
                    (period.end_year === null || e.archive_year <= period.end_year))
        );
        const incompleteCount = matching.filter(
            (e) => e.recovery_status !== 'complete' || e.media.length === 0
        ).length;
        return { period, count: matching.length, incompleteCount };
    });

    const hashMap = new Map<string, { entryIds: Set<string>; filenames: Set<string> }>();
    for (const entry of entries) {
        for (const m of entry.media) {
            if (!m.sha256_hash || m.sha256_hash.startsWith('missing:')) continue;
            if (!hashMap.has(m.sha256_hash)) {
                hashMap.set(m.sha256_hash, { entryIds: new Set(), filenames: new Set() });
            }
            const bucket = hashMap.get(m.sha256_hash)!;
            bucket.entryIds.add(entry.id);
            if (m.original_filename) bucket.filenames.add(m.original_filename);
        }
    }

    const duplicateImageGroups = Array.from(hashMap.entries())
        .filter(([, val]) => val.entryIds.size > 1)
        .map(([sha256Hash, val]) => ({
            sha256Hash,
            entryIds: Array.from(val.entryIds),
            filenames: Array.from(val.filenames),
        }));

    return {
        entriesMissingMedia,
        entriesMissingDateOrCollection,
        entriesPendingReview,
        incompletePeriods,
        duplicateImageGroups,
    };
}
