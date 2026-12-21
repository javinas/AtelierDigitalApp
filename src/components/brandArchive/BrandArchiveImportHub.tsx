// ==============================================================================
// ATELIER DIGITAL — IMPORTADOR MULTIFUENTE: MÉTODOS 1, 2 Y 3 (ARCHIVO HISTÓRICO)
// Archivo: src/components/brandArchive/BrandArchiveImportHub.tsx
// ==============================================================================

import React, { useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Linking,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
    BrandArchiveEntry,
    BrandArchiveImportCandidate,
    BrandArchivePeriod,
    BrandArchiveSourceMethod,
    InstagramGraphSyncResponse,
    WebsiteScanResponse,
    ZipParsePreviewResult,
} from '../../types/brandArchive';
import {
    buildPersonalZipPreview,
    checkDuplicateAgainstArchive,
    computeBytesSha256,
    computeContentFingerprint,
    detectMediaMimeFromFilename,
    evaluateRecoveryStatus,
    extractHashtagsFromText,
    parseCsvManifestRows,
    parseFlexibleTimestamp,
    parseInstagramExportZip,
    parseJsonManifestRows,
} from '../../utils/brandArchiveParsers';
import {
    commitArchiveImportCandidates,
    fetchJournalCandidatesForArchive,
    saveManualArchiveEntry,
    scanOfficialWebsiteForArchive,
    syncInstagramGraphApi,
} from '../../services/brandArchiveService';
import { archiveStyles } from './brandArchiveStyles';

type ImportMethodTab =
    | 'm1_zip'
    | 'm2_graph_api'
    | 'm3a_legacy_ig'
    | 'm3b_website'
    | 'm3c_journal'
    | 'm3d_personal'
    | 'm3e_manual';

type PreviewFilterMode =
    | 'all'
    | 'fashion'
    | 'personal'
    | 'photos'
    | 'videos'
    | 'carousel'
    | 'new_only'
    | 'duplicates'
    | 'selected_only';

const PREVIEW_PAGE_SIZE = 36;

const FASHION_KEYWORDS = [
    'vestido',
    'novia',
    'bridal',
    'gala',
    'costura',
    'diseñ',
    'coleccion',
    'colección',
    'atelier',
    'pasarela',
    'runway',
    'desfile',
    'tela',
    'seda',
    'encaje',
    'corsé',
    'corset',
    'traje',
    'sastrería',
    'haute',
    'couture',
    'fashion',
    'moda',
    'look',
    'outfit',
    'carnaval',
    'coronación',
    'reina',
    'alta costura',
    'boda',
    'ceremonia',
];

const PERSONAL_KEYWORDS = [
    'cumpleaños',
    'feliz cumple',
    'feliz día',
    'amor mio',
    'amor mío',
    'aniversario',
    'familia',
    'papá',
    'mamá',
    'sobrin',
    'navidad',
    'año nuevo',
    'vacaciones',
    'bendiciones',
];

function candidateTextCorpus(cand: BrandArchiveImportCandidate): string {
    return `${cand.title || ''} ${cand.originalCaption || ''} ${cand.editorialDescription || ''} ${cand.collectionName || ''} ${(cand.tags || []).join(' ')}`.toLowerCase();
}

function isLikelyPersonalCandidate(cand: BrandArchiveImportCandidate): boolean {
    const corpus = candidateTextCorpus(cand);
    return PERSONAL_KEYWORDS.some((kw) => corpus.includes(kw));
}

function isLikelyFashionCandidate(cand: BrandArchiveImportCandidate): boolean {
    const corpus = candidateTextCorpus(cand);
    return FASHION_KEYWORDS.some((kw) => corpus.includes(kw));
}

function getCandidateCoverInfo(cand: BrandArchiveImportCandidate): {
    imageUri: string | null;
    hasVideo: boolean;
    mediaCount: number;
} {
    const firstImage = cand.media.find(
        (m) => m.mediaType === 'image' && Boolean(m.previewDataUrl || m.sourceMediaUrl)
    );
    const hasVideo = cand.media.some((m) => m.mediaType === 'video');
    return {
        imageUri: firstImage ? firstImage.previewDataUrl || firstImage.sourceMediaUrl || null : null,
        hasVideo,
        mediaCount: cand.media.length,
    };
}

interface BrandArchiveImportHubProps {
    existingEntries: BrandArchiveEntry[];
    periods: BrandArchivePeriod[];
    onImportCompleted: (message: string) => Promise<void>;
    onGoToComplementary: () => void;
}

export const BrandArchiveImportHub: React.FC<BrandArchiveImportHubProps> = ({
    existingEntries,
    periods,
    onImportCompleted,
    onGoToComplementary,
}) => {
    const [activeTab, setActiveTab] = useState<ImportMethodTab>('m1_zip');
    const [busy, setBusy] = useState(false);
    const [statusNotice, setStatusNotice] = useState<string | null>(null);

    // Previsualización compartida antes de confirmar importación
    const [previewSourceMethod, setPreviewSourceMethod] =
        useState<BrandArchiveSourceMethod>('instagram_export_zip');
    const [previewSourceLabel, setPreviewSourceLabel] = useState('');
    const [previewFileName, setPreviewFileName] = useState<string | null>(null);
    const [zipSummary, setZipSummary] = useState<ZipParsePreviewResult | null>(null);
    const [candidates, setCandidates] = useState<BrandArchiveImportCandidate[]>([]);
    const [graphResponse, setGraphResponse] = useState<InstagramGraphSyncResponse | null>(null);
    const [websiteResponse, setWebsiteResponse] = useState<WebsiteScanResponse | null>(null);

    // Filtros, paginación y modal de previsualización en grande
    const [previewSearch, setPreviewSearch] = useState('');
    const [previewFilterMode, setPreviewFilterMode] = useState<PreviewFilterMode>('all');
    const [previewYearFilter, setPreviewYearFilter] = useState<number | 'all'>('all');
    const [previewShowAll, setPreviewShowAll] = useState(false);
    const [previewPage, setPreviewPage] = useState(1);
    const [lightboxCandidateId, setLightboxCandidateId] = useState<string | null>(null);
    const [lightboxMediaIndex, setLightboxMediaIndex] = useState(0);

    const resetPreviewControls = () => {
        setPreviewSearch('');
        setPreviewFilterMode('all');
        setPreviewYearFilter('all');
        setPreviewShowAll(false);
        setPreviewPage(1);
        setLightboxCandidateId(null);
        setLightboxMediaIndex(0);
    };

    // Inputs web file hidden
    const igZipInputRef = useRef<HTMLInputElement | null>(null);
    const personalFilesInputRef = useRef<HTMLInputElement | null>(null);

    // Campos Método 3A (Publicación antigua IG) & Método 3E (Manual asistida)
    const [manualTitle, setManualTitle] = useState('');
    const [manualInstagramUrl, setManualInstagramUrl] = useState('');
    const [manualWebsiteUrl, setManualWebsiteUrl] = useState('');
    const [manualDate, setManualDate] = useState('');
    const [manualApproxPeriod, setManualApproxPeriod] = useState('');
    const [manualCollection, setManualCollection] = useState('');
    const [manualDesignType, setManualDesignType] = useState('');
    const [manualConcept, setManualConcept] = useState('');
    const [manualCaption, setManualCaption] = useState('');
    const [manualDescription, setManualDescription] = useState('');
    const [manualTags, setManualTags] = useState('');
    const [manualPublishAsConfirmed, setManualPublishAsConfirmed] = useState(false);
    const [manualFiles, setManualFiles] = useState<
        {
            fileName: string;
            mimeType: string;
            bytes: Uint8Array;
            mediaType: 'image' | 'video';
            previewDataUrl?: string | null;
        }[]
    >([]);

    const handleSelectZipWeb = async (file: File) => {
        setBusy(true);
        setStatusNotice(null);
        try {
            const buffer = await file.arrayBuffer();
            const parsed = await parseInstagramExportZip(buffer, file.name, existingEntries);
            setZipSummary(parsed);
            setCandidates(parsed.candidates);
            resetPreviewControls();
            setPreviewSourceMethod('instagram_export_zip');
            setPreviewSourceLabel('Exportación Oficial de Meta / Instagram');
            setPreviewFileName(file.name);
            setStatusNotice(
                `ZIP analizado: ${parsed.candidates.length} publicaciones detectadas, ${parsed.mediaFilesCount} archivos multimedia, ${parsed.candidates.filter((c) => c.isDuplicate).length} duplicado(s) omitibles.`
            );
        } catch (err: any) {
            setStatusNotice(err?.message || 'Error al analizar el archivo ZIP de Instagram.');
        } finally {
            setBusy(false);
        }
    };

    const handleSyncGraphApi = async () => {
        setBusy(true);
        setStatusNotice(null);
        try {
            const res = await syncInstagramGraphApi(existingEntries, 6);
            setGraphResponse(res);
            if (res.configured && res.candidates.length > 0) {
                const hydrated: BrandArchiveImportCandidate[] = res.candidates.map((c, idx) => {
                    const dup = checkDuplicateAgainstArchive(
                        {
                            sourceExternalId: c.sourceExternalId,
                            instagramUrl: c.instagramUrl,
                            contentFingerprint: c.contentFingerprint,
                            mediaHashes: c.media.map((m) => m.sha256Hash).filter(Boolean),
                        },
                        existingEntries
                    );
                    return {
                        ...c,
                        tempId: `graph-${idx}-${Date.now()}`,
                        isDuplicate: c.isDuplicate || dup.isDuplicate,
                        duplicateReason: c.duplicateReason || dup.reason,
                        matchedExistingId: dup.matchedExistingId,
                        selected: !(c.isDuplicate || dup.isDuplicate),
                    };
                });
                setCandidates(hydrated);
                setZipSummary(null);
                setPreviewSourceMethod('instagram_graph_api');
                setPreviewSourceLabel('Instagram Graph API Oficial');
                setPreviewFileName(null);
            }
            if (!res.configured) {
                setStatusNotice(
                    'Instagram Graph API no tiene credenciales activas en servidor aún. Revisa los requisitos documentados abajo o utiliza el Método 1 / Método 3.'
                );
            } else {
                setStatusNotice(
                    `Graph API consultó ${res.pagesScanned} página(s) y recuperó ${res.totalFetched} publicaciones.`
                );
            }
        } finally {
            setBusy(false);
        }
    };

    const handleScanWebsite = async () => {
        setBusy(true);
        setStatusNotice(null);
        try {
            const res = await scanOfficialWebsiteForArchive('https://www.bykatherinecarroll.com');
            setWebsiteResponse(res);
            if (res.ok && res.candidates.length > 0) {
                const hydrated: BrandArchiveImportCandidate[] = res.candidates.map((c, idx) => {
                    const dup = checkDuplicateAgainstArchive(
                        {
                            websiteOrJournalUrl: c.websiteOrJournalUrl,
                            contentFingerprint: c.contentFingerprint,
                            mediaHashes: [],
                        },
                        existingEntries
                    );
                    return {
                        ...c,
                        tempId: `web-${idx}-${Date.now()}`,
                        isDuplicate: dup.isDuplicate,
                        duplicateReason: dup.reason,
                        matchedExistingId: dup.matchedExistingId,
                        selected: !dup.isDuplicate,
                    };
                });
                setCandidates(hydrated);
                setZipSummary(null);
                setPreviewSourceMethod('official_website');
                setPreviewSourceLabel('Website Oficial https://www.bykatherinecarroll.com');
                setPreviewFileName(null);
                setStatusNotice(
                    `Website oficial consultado: ${res.pagesScanned} páginas analizadas y ${hydrated.length} elementos editoriales listos para revisión.`
                );
            } else {
                setStatusNotice(
                    res.error ||
                        'No se obtuvieron elementos del sitio oficial (verifica despliegue de brand-archive-curate).'
                );
            }
        } finally {
            setBusy(false);
        }
    };

    const handleLoadFromJournal = async () => {
        setBusy(true);
        setStatusNotice(null);
        try {
            const list = await fetchJournalCandidatesForArchive(existingEntries);
            setCandidates(list);
            setZipSummary(null);
            setPreviewSourceMethod('atelier_journal');
            setPreviewSourceLabel('The Journal · Atelier Digital');
            setPreviewFileName(null);
            setStatusNotice(
                `The Journal consultado: ${list.length} registros editoriales detectados (${list.filter((c) => c.isDuplicate).length} ya vinculados en el archivo).`
            );
        } finally {
            setBusy(false);
        }
    };

    const handlePersonalFilesSelected = async (files: FileList) => {
        setBusy(true);
        setStatusNotice(null);
        try {
            const built: BrandArchiveImportCandidate[] = [];
            let seq = 1;

            for (let i = 0; i < files.length; i += 1) {
                const file = files[i];
                const lower = file.name.toLowerCase();
                if (lower.endsWith('.zip')) {
                    const buf = await file.arrayBuffer();
                    const parsed = await buildPersonalZipPreview(buf, file.name, existingEntries);
                    setZipSummary(parsed);
                    built.push(...parsed.candidates);
                } else if (lower.endsWith('.csv') || lower.endsWith('.json')) {
                    const text = await file.text();
                    const rows = lower.endsWith('.json')
                        ? parseJsonManifestRows(text)
                        : parseCsvManifestRows(text);
                    for (const row of rows) {
                        const rawDate = row.fecha || row.date || row.year || row.ano;
                        const timeInfo = parseFlexibleTimestamp(rawDate);
                        const approx = String(row.periodo || row.epoca || '').trim() || null;
                        const captionOrDesc = String(row.descripcion || row.description || row.caption || '').trim();
                        const fp = computeContentFingerprint({
                            originalCaption: captionOrDesc || String(row.titulo || row.title || ''),
                            originalPublishedAt: timeInfo.iso,
                        });
                        const dup = checkDuplicateAgainstArchive(
                            { contentFingerprint: fp, mediaHashes: [] },
                            existingEntries
                        );
                        const ev = evaluateRecoveryStatus({
                            mediaCount: 0,
                            hasDateOrPeriod: Boolean(timeInfo.iso || timeInfo.year || approx),
                            hasCollectionOrConcept: Boolean(row.coleccion || row.collection || row.concepto),
                        });
                        built.push({
                            tempId: `pers-meta-${seq}`,
                            selected: !dup.isDuplicate,
                            sourceMethod: 'personal_files',
                            sourceLabel: `Metadatos personales (${file.name})`,
                            title: String(row.titulo || row.title || row.diseno || 'Registro personal').trim(),
                            collectionName: String(row.coleccion || row.collection || '').trim() || null,
                            designName: String(row.diseno || row.design || '').trim() || null,
                            concept: String(row.concepto || row.concept || '').trim() || null,
                            category: String(row.categoria || row.category || '').trim() || null,
                            tags: String(row.etiquetas || row.tags || '')
                                .split(/[,;|]/)
                                .map((t) => t.trim().toLowerCase())
                                .filter(Boolean),
                            editorialDescription: captionOrDesc || null,
                            originalPublishedAt: timeInfo.iso,
                            approximatePeriodLabel: approx,
                            archiveYear: timeInfo.year,
                            datePrecision: approx && !timeInfo.iso ? 'era_approximate' : timeInfo.precision,
                            media: [],
                            pendingFields: ev.pendingFields,
                            contentFingerprint: fp,
                            isDuplicate: dup.isDuplicate,
                            duplicateReason: dup.reason,
                            matchedExistingId: dup.matchedExistingId,
                            rawSourceMetadata: row,
                        });
                        seq += 1;
                    }
                } else {
                    const mimeInfo = detectMediaMimeFromFilename(file.name);
                    if (!mimeInfo.supported) continue;
                    const bytes = new Uint8Array(await file.arrayBuffer());
                    const sha = await computeBytesSha256(bytes);
                    const previewUrl =
                        mimeInfo.mediaType === 'image' && bytes.byteLength <= 3_500_000
                            ? URL.createObjectURL(file)
                            : null;
                    const fp = `file:${sha}`;
                    const dup = checkDuplicateAgainstArchive(
                        { contentFingerprint: fp, mediaHashes: [sha] },
                        existingEntries
                    );
                    built.push({
                        tempId: `pers-file-${seq}`,
                        selected: !dup.isDuplicate,
                        sourceMethod: 'personal_files',
                        sourceLabel: `Archivo personal de Katherine (${file.name})`,
                        title: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
                        tags: [],
                        originalPublishedAt: null,
                        archiveYear: null,
                        datePrecision: 'unknown',
                        media: [
                            {
                                tempId: `pers-media-${seq}`,
                                mediaType: mimeInfo.mediaType,
                                carouselIndex: 0,
                                originalFilename: file.name,
                                mimeType: mimeInfo.mimeType,
                                sizeBytes: bytes.byteLength,
                                sha256Hash: sha,
                                localBlobBytes: bytes,
                                previewDataUrl: previewUrl,
                            },
                        ],
                        pendingFields: ['fecha_o_periodo', 'coleccion_o_concepto'],
                        contentFingerprint: fp,
                        isDuplicate: dup.isDuplicate,
                        duplicateReason: dup.reason,
                        matchedExistingId: dup.matchedExistingId,
                    });
                    seq += 1;
                }
            }

            setCandidates(built);
            setPreviewSourceMethod('personal_files');
            setPreviewSourceLabel('Archivos personales de la diseñadora');
            setPreviewFileName(files.length === 1 ? files[0].name : `${files.length} archivos`);
            setStatusNotice(
                `Archivos procesados: ${built.length} elementos listos para revisar fechas, colecciones y confirmar.`
            );
        } catch (err: any) {
            setStatusNotice(err?.message || 'Error leyendo archivos personales.');
        } finally {
            setBusy(false);
        }
    };

    const handleConfirmCandidatesImport = async () => {
        if (candidates.length === 0) return;
        setBusy(true);
        try {
            const res = await commitArchiveImportCandidates({
                sourceMethod: previewSourceMethod,
                sourceLabel: previewSourceLabel || previewSourceMethod,
                fileName: previewFileName,
                candidates,
                existingEntries,
                periods,
            });
            setCandidates([]);
            setZipSummary(null);
            await onImportCompleted(
                `Importación confirmada: ${res.importedEntries.length} registros guardados en borrador (${res.skippedDuplicates} duplicados/no seleccionados omitidos).`
            );
        } finally {
            setBusy(false);
        }
    };

    const handlePickManualImage = async () => {
        const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsMultipleSelection: true,
            base64: true,
            quality: 0.8,
        });
        if (res.canceled || !res.assets) return;
        const added: typeof manualFiles = [];
        for (const asset of res.assets) {
            const fileName = asset.fileName || `katherine-${Date.now()}.jpg`;
            const mime = detectMediaMimeFromFilename(fileName).mimeType;
            let bytes = new Uint8Array();
            if (asset.base64) {
                const binStr = atob(asset.base64);
                bytes = new Uint8Array(binStr.length);
                for (let i = 0; i < binStr.length; i += 1) bytes[i] = binStr.charCodeAt(i);
            } else {
                bytes = new TextEncoder().encode(`${fileName}:${asset.uri}`);
            }
            added.push({
                fileName,
                mimeType: mime,
                bytes,
                mediaType: 'image',
                previewDataUrl: asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri,
            });
        }
        setManualFiles((prev) => [...prev, ...added]);
    };

    const handleSaveManualEntry = async (mode: 'm3a_legacy_ig' | 'm3e_manual') => {
        setBusy(true);
        try {
            const timeInfo = parseFlexibleTimestamp(manualDate);
            const sourceMethod: BrandArchiveSourceMethod =
                mode === 'm3a_legacy_ig' ? 'manual_legacy_instagram' : 'manual_assisted';
            const sourceLabel =
                mode === 'm3a_legacy_ig'
                    ? 'Recuperación manual de publicación antigua IG'
                    : 'Recuperación manual asistida';

            const autoTags = Array.from(
                new Set([
                    ...manualTags
                        .split(',')
                        .map((t) => t.trim().toLowerCase())
                        .filter(Boolean),
                    ...extractHashtagsFromText(manualCaption),
                ])
            );

            await saveManualArchiveEntry({
                sourceMethod,
                sourceLabel,
                title:
                    manualTitle.trim() ||
                    (manualCaption
                        ? manualCaption.split('\n')[0].slice(0, 70)
                        : 'Registro Histórico By Katherine Carroll'),
                collectionName: manualCollection.trim() || null,
                designName: manualDesignType.trim() || null,
                creationType: manualDesignType.trim() || null,
                concept: manualConcept.trim() || null,
                category: manualDesignType.trim() || null,
                tags: autoTags,
                originalCaption: manualCaption.trim() || null,
                editorialDescription: manualDescription.trim() || null,
                originalPublishedAt: timeInfo.iso,
                approximatePeriodLabel: manualApproxPeriod.trim() || null,
                archiveYear: timeInfo.year,
                instagramUrl: manualInstagramUrl.trim() || null,
                websiteOrJournalUrl: manualWebsiteUrl.trim() || null,
                reviewStatus: manualPublishAsConfirmed ? 'validated' : 'pending_review',
                publicationStatus: manualPublishAsConfirmed ? 'published_internal' : 'draft',
                newMediaFiles: manualFiles,
                existingEntries,
                periods,
            });

            setManualTitle('');
            setManualInstagramUrl('');
            setManualWebsiteUrl('');
            setManualDate('');
            setManualApproxPeriod('');
            setManualCollection('');
            setManualDesignType('');
            setManualConcept('');
            setManualCaption('');
            setManualDescription('');
            setManualTags('');
            setManualFiles([]);

            await onImportCompleted(
                manualPublishAsConfirmed
                    ? 'Registro histórico guardado y confirmado en el Archivo Histórico.'
                    : 'Registro histórico guardado como pendiente de revisión.'
            );
        } finally {
            setBusy(false);
        }
    };

    const toggleCandidate = (tempId: string) => {
        setCandidates((prev) =>
            prev.map((c) => (c.tempId === tempId ? { ...c, selected: !c.selected } : c))
        );
    };

    const selectedCount = candidates.filter((c) => c.selected).length;
    const duplicateCount = candidates.filter((c) => c.isDuplicate).length;

    const previewAvailableYears = useMemo(() => {
        const set = new Set<number>();
        for (const c of candidates) {
            if (c.archiveYear) set.add(c.archiveYear);
        }
        return Array.from(set).sort((a, b) => b - a);
    }, [candidates]);

    const previewCounts = useMemo(() => {
        let fashion = 0;
        let personal = 0;
        let photos = 0;
        let videos = 0;
        let carousel = 0;
        let newOnly = 0;
        for (const c of candidates) {
            if (isLikelyFashionCandidate(c)) fashion += 1;
            if (isLikelyPersonalCandidate(c)) personal += 1;
            if (c.media.some((m) => m.mediaType === 'image')) photos += 1;
            if (c.media.some((m) => m.mediaType === 'video')) videos += 1;
            if (c.media.length > 1) carousel += 1;
            if (!c.isDuplicate) newOnly += 1;
        }
        return { fashion, personal, photos, videos, carousel, newOnly };
    }, [candidates]);

    const filteredCandidates = useMemo(() => {
        const q = previewSearch.trim().toLowerCase();
        return candidates.filter((c) => {
            if (previewYearFilter !== 'all' && c.archiveYear !== previewYearFilter) return false;
            if (previewFilterMode === 'fashion' && !isLikelyFashionCandidate(c)) return false;
            if (previewFilterMode === 'personal' && !isLikelyPersonalCandidate(c)) return false;
            if (previewFilterMode === 'photos' && !c.media.some((m) => m.mediaType === 'image')) return false;
            if (previewFilterMode === 'videos' && !c.media.some((m) => m.mediaType === 'video')) return false;
            if (previewFilterMode === 'carousel' && c.media.length <= 1) return false;
            if (previewFilterMode === 'new_only' && c.isDuplicate) return false;
            if (previewFilterMode === 'duplicates' && !c.isDuplicate) return false;
            if (previewFilterMode === 'selected_only' && !c.selected) return false;
            if (q && !candidateTextCorpus(c).includes(q)) return false;
            return true;
        });
    }, [candidates, previewFilterMode, previewSearch, previewYearFilter]);

    const totalPreviewPages = Math.max(1, Math.ceil(filteredCandidates.length / PREVIEW_PAGE_SIZE));
    const safePreviewPage = Math.min(previewPage, totalPreviewPages);
    const pagedCandidates = useMemo(() => {
        if (previewShowAll) return filteredCandidates;
        const start = (safePreviewPage - 1) * PREVIEW_PAGE_SIZE;
        return filteredCandidates.slice(start, start + PREVIEW_PAGE_SIZE);
    }, [filteredCandidates, previewShowAll, safePreviewPage]);

    const lightboxIndexInFiltered = useMemo(
        () =>
            lightboxCandidateId
                ? filteredCandidates.findIndex((c) => c.tempId === lightboxCandidateId)
                : -1,
        [filteredCandidates, lightboxCandidateId]
    );
    const lightboxCandidate =
        lightboxIndexInFiltered >= 0 ? filteredCandidates[lightboxIndexInFiltered] : null;

    const openCandidateLightbox = (tempId: string) => {
        setLightboxCandidateId(tempId);
        setLightboxMediaIndex(0);
    };

    const setFilteredSelection = (selected: boolean) => {
        const filteredIds = new Set(filteredCandidates.map((c) => c.tempId));
        setCandidates((prev) =>
            prev.map((c) => (filteredIds.has(c.tempId) ? { ...c, selected } : c))
        );
    };

    return (
        <View style={{ gap: 16 }}>
            {/* Selector de los 3 Métodos y sus 5 sub-fuentes */}
            <View style={archiveStyles.card}>
                <Text style={archiveStyles.sectionEyebrow}>
                    MÉTODOS OFICIALES DE RECUPERACIÓN E IMPORTACIÓN
                </Text>
                <Text style={archiveStyles.sectionTitle}>
                    Centro de Recuperación del Archivo Histórico
                </Text>
                <View style={archiveStyles.chipsWrap}>
                    {[
                        { id: 'm1_zip' as ImportMethodTab, label: '1. Exportación Oficial IG (ZIP)' },
                        { id: 'm2_graph_api' as ImportMethodTab, label: '2. Instagram Graph API' },
                        { id: 'm3a_legacy_ig' as ImportMethodTab, label: '3A. IG Antiguos' },
                        { id: 'm3b_website' as ImportMethodTab, label: '3B. Website Oficial' },
                        { id: 'm3c_journal' as ImportMethodTab, label: '3C. The Journal' },
                        { id: 'm3d_personal' as ImportMethodTab, label: '3D. Archivos Personales' },
                        { id: 'm3e_manual' as ImportMethodTab, label: '3E. Registro Manual' },
                    ].map((t) => {
                        const active = activeTab === t.id;
                        return (
                            <TouchableOpacity
                                key={t.id}
                                style={[
                                    archiveStyles.chip,
                                    active && archiveStyles.chipActiveDark,
                                ]}
                                onPress={() => setActiveTab(t.id)}
                            >
                                <Text
                                    style={[
                                        archiveStyles.chipText,
                                        active && archiveStyles.chipTextActive,
                                    ]}
                                >
                                    {t.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {statusNotice && (
                    <View style={archiveStyles.noticeBanner}>
                        <Text style={archiveStyles.noticeText}>{statusNotice}</Text>
                    </View>
                )}
            </View>

            {/* ====================================================================
                MÉTODO 1 — EXPORTACIÓN OFICIAL DE INSTAGRAM (.ZIP META)
               ==================================================================== */}
            {activeTab === 'm1_zip' && (
                <View style={archiveStyles.card}>
                    <Text style={archiveStyles.sectionEyebrow}>
                        MÉTODO 1 · EXPORTACIÓN OFICIAL DE META (SIN SCRAPING)
                    </Text>
                    <Text style={archiveStyles.sectionTitle}>
                        Importador de Archivo ZIP Oficial de Instagram
                    </Text>
                    <Text style={archiveStyles.sectionSub}>
                        Carga el archivo `.zip` descargado desde Centro de Cuentas de Meta en formato JSON. Examina `posts_*.json`, `reels.json`, `igtv` y `archived_posts`, reconstruye carruseles y captions originales, preserva metadatos, detecta duplicados y registra los campos faltantes sin inventar fechas.
                    </Text>

                    {Platform.OS === 'web' && (
                        <input
                            ref={igZipInputRef as any}
                            type="file"
                            accept=".zip,application/zip"
                            style={{ display: 'none' }}
                            onChange={(e: any) => {
                                const file = e?.target?.files?.[0];
                                if (file) handleSelectZipWeb(file);
                                e.target.value = '';
                            }}
                        />
                    )}

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                        <TouchableOpacity
                            style={archiveStyles.primaryBtn}
                            disabled={busy}
                            onPress={() => {
                                if (Platform.OS === 'web') {
                                    igZipInputRef.current?.click();
                                } else {
                                    setStatusNotice(
                                        'Para cargar paquetes ZIP completos de Meta usa la versión Web de escritorio/tableta.'
                                    );
                                }
                            }}
                        >
                            {busy ? (
                                <ActivityIndicator size="small" color="#FBF8F3" />
                            ) : (
                                <Text style={archiveStyles.primaryBtnText}>
                                    📦 Seleccionar ZIP Oficial de Instagram
                                </Text>
                            )}
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={archiveStyles.secondaryBtn}
                            onPress={onGoToComplementary}
                        >
                            <Text style={archiveStyles.secondaryBtnText}>
                                Ver Vacíos en Método 3 →
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {zipSummary && (
                        <View style={localStyles.summaryBox}>
                            <Text style={localStyles.summaryTitle}>
                                Resumen del paquete: {zipSummary.fileName}
                            </Text>
                            <Text style={localStyles.summaryLine}>
                                • Entradas en ZIP: {zipSummary.totalFilesInZip} ({zipSummary.jsonFilesCount} JSON · {zipSummary.mediaFilesCount} archivos multimedia)
                            </Text>
                            <Text style={localStyles.summaryLine}>
                                • Publicaciones/piezas identificadas: {zipSummary.candidates.length} · Multimedia huérfana sin JSON: {zipSummary.unlinkedMediaCount}
                            </Text>
                            {zipSummary.warnings.map((w, idx) => (
                                <Text key={idx} style={[localStyles.summaryLine, { color: '#9D451D' }]}>
                                    ⚠ {w}
                                </Text>
                            ))}
                        </View>
                    )}
                </View>
            )}

            {/* ====================================================================
                MÉTODO 2 — INSTAGRAM GRAPH API
               ==================================================================== */}
            {activeTab === 'm2_graph_api' && (
                <View style={archiveStyles.card}>
                    <Text style={archiveStyles.sectionEyebrow}>
                        MÉTODO 2 · SINCRONIZACIÓN AUTORIZADA EN SERVIDOR
                    </Text>
                    <Text style={archiveStyles.sectionTitle}>
                        Instagram Graph API (Solo Lectura)
                    </Text>
                    <Text style={archiveStyles.sectionSub}>
                        Consulta publicaciones, fechas, captions, enlaces permanentes y carruseles de la cuenta profesional @carrollkatherine mediante la Edge Function `instagram-archive-sync`. Las credenciales viven exclusivamente en Supabase Secrets (nunca pide contraseña ni publica contenido).
                    </Text>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                        <TouchableOpacity
                            style={archiveStyles.primaryBtn}
                            onPress={handleSyncGraphApi}
                            disabled={busy}
                        >
                            {busy ? (
                                <ActivityIndicator size="small" color="#FBF8F3" />
                            ) : (
                                <Text style={archiveStyles.primaryBtnText}>
                                    🔄 Consultar Instagram Graph API
                                </Text>
                            )}
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={archiveStyles.secondaryBtn}
                            onPress={() => Linking.openURL('https://www.instagram.com/carrollkatherine/')}
                        >
                            <Text style={archiveStyles.secondaryBtnText}>
                                📸 Perfil @carrollkatherine ↗
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={archiveStyles.secondaryBtn}
                            onPress={() => setActiveTab('m3a_legacy_ig')}
                        >
                            <Text style={archiveStyles.secondaryBtnText}>
                                Ir a Método 3A (Publicaciones antiguas) →
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {graphResponse && (
                        <View style={localStyles.summaryBox}>
                            <Text style={localStyles.summaryTitle}>
                                Estado del Conector Graph API:{' '}
                                {graphResponse.configured ? 'Configurado' : 'Pendiente de Credenciales'}
                            </Text>
                            {graphResponse.requiredCredentials.length > 0 && (
                                <View style={{ gap: 4 }}>
                                    <Text style={[localStyles.summaryLine, { fontWeight: '700' }]}>
                                        Requisitos concretos para activar sincronización Graph API:
                                    </Text>
                                    {graphResponse.requiredCredentials.map((req, idx) => (
                                        <Text key={idx} style={localStyles.summaryLine}>
                                            • {req}
                                        </Text>
                                    ))}
                                </View>
                            )}
                            {graphResponse.limitationNote && (
                                <Text style={localStyles.summaryLine}>
                                    ℹ {graphResponse.limitationNote}
                                </Text>
                            )}
                            {graphResponse.error && (
                                <Text style={[localStyles.summaryLine, { color: '#9C1C28' }]}>
                                    ⚠ {graphResponse.error}
                                </Text>
                            )}
                        </View>
                    )}
                </View>
            )}

            {/* ====================================================================
                MÉTODO 3B — WEBSITE OFICIAL
               ==================================================================== */}
            {activeTab === 'm3b_website' && (
                <View style={archiveStyles.card}>
                    <Text style={archiveStyles.sectionEyebrow}>
                        MÉTODO 3B · FUENTE OFICIAL AUTORIZADA
                    </Text>
                    <Text style={archiveStyles.sectionTitle}>
                        Website Oficial (https://www.bykatherinecarroll.com)
                    </Text>
                    <Text style={archiveStyles.sectionSub}>
                        Recupera diseños publicados, colecciones, textos institucionales y fotografías editoriales accesibles desde el sitio oficial conservando siempre la URL exacta de origen.
                    </Text>
                    <TouchableOpacity
                        style={archiveStyles.primaryBtn}
                        onPress={handleScanWebsite}
                        disabled={busy}
                    >
                        {busy ? (
                            <ActivityIndicator size="small" color="#FBF8F3" />
                        ) : (
                            <Text style={archiveStyles.primaryBtnText}>
                                🌐 Consultar Material en bykatherinecarroll.com
                            </Text>
                        )}
                    </TouchableOpacity>
                    {websiteResponse?.warnings && websiteResponse.warnings.length > 0 && (
                        <View style={localStyles.summaryBox}>
                            {websiteResponse.warnings.map((w, i) => (
                                <Text key={i} style={localStyles.summaryLine}>
                                    ⚠ {w}
                                </Text>
                            ))}
                        </View>
                    )}
                </View>
            )}

            {/* ====================================================================
                MÉTODO 3C — THE JOURNAL DE ATELIER DIGITAL
               ==================================================================== */}
            {activeTab === 'm3c_journal' && (
                <View style={archiveStyles.card}>
                    <Text style={archiveStyles.sectionEyebrow}>
                        MÉTODO 3C · FUENTE INTERNA EDITORIAL
                    </Text>
                    <Text style={archiveStyles.sectionTitle}>
                        The Journal de Atelier Digital (Runway 7, Prensa & Eventos)
                    </Text>
                    <Text style={archiveStyles.sectionSub}>
                        Identifica eventos, colecciones y artículos ya documentados en The Journal para relacionarlos con el Archivo Histórico evitando duplicados automáticos.
                    </Text>
                    <TouchableOpacity
                        style={archiveStyles.primaryBtn}
                        onPress={handleLoadFromJournal}
                        disabled={busy}
                    >
                        <Text style={archiveStyles.primaryBtnText}>
                            ✦ Cargar Catálogo de The Journal para Revisión
                        </Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* ====================================================================
                MÉTODO 3D — ARCHIVOS PERSONALES DE KATHERINE
               ==================================================================== */}
            {activeTab === 'm3d_personal' && (
                <View style={archiveStyles.card}>
                    <Text style={archiveStyles.sectionEyebrow}>
                        MÉTODO 3D · ARCHIVOS PERSONALES DE LA DISEÑADORA
                    </Text>
                    <Text style={archiveStyles.sectionTitle}>
                        Cargar Fotografías, Videos, ZIP, CSV o JSON
                    </Text>
                    <Text style={archiveStyles.sectionSub}>
                        Acepta JPG, PNG, WebP, MP4/MOV, ZIP de carpetas históricas y planillas CSV/JSON con columnas como `titulo`, `fecha`, `periodo`, `coleccion`, `diseno`, `concepto`, `descripcion`, `fuente` y `etiquetas`.
                    </Text>

                    {Platform.OS === 'web' && (
                        <input
                            ref={personalFilesInputRef as any}
                            type="file"
                            multiple
                            accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.zip,.csv,.json"
                            style={{ display: 'none' }}
                            onChange={(e: any) => {
                                const files = e?.target?.files;
                                if (files && files.length > 0) {
                                    handlePersonalFilesSelected(files);
                                }
                                e.target.value = '';
                            }}
                        />
                    )}

                    <TouchableOpacity
                        style={archiveStyles.primaryBtn}
                        disabled={busy}
                        onPress={() => {
                            if (Platform.OS === 'web') {
                                personalFilesInputRef.current?.click();
                            } else {
                                handlePickManualImage();
                            }
                        }}
                    >
                        <Text style={archiveStyles.primaryBtnText}>
                            📂 Seleccionar Archivos Personales (Imágenes / ZIP / CSV / JSON)
                        </Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* ====================================================================
                MÉTODO 3A & 3E — RECUPERACIÓN MANUAL (IG ANTIGUOS O PIEZAS HISTÓRICAS)
               ==================================================================== */}
            {(activeTab === 'm3a_legacy_ig' || activeTab === 'm3e_manual') && (
                <View style={archiveStyles.card}>
                    <Text style={archiveStyles.sectionEyebrow}>
                        {activeTab === 'm3a_legacy_ig'
                            ? 'MÉTODO 3A · PUBLICACIONES ANTIGUAS DE INSTAGRAM'
                            : 'MÉTODO 3E · RECUPERACIÓN MANUAL ASISTIDA'}
                    </Text>
                    <Text style={archiveStyles.sectionTitle}>
                        {activeTab === 'm3a_legacy_ig'
                            ? 'Rescatar Publicación Antigua de Instagram'
                            : 'Crear Registro Histórico Manualmente'}
                    </Text>
                    <Text style={archiveStyles.sectionSub}>
                        Ningún campo desconocido es obligatorio. Puedes registrar fecha exacta o una época/período aproximado sin inventar fechas ficticias.
                    </Text>
                    {activeTab === 'm3a_legacy_ig' && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                            <TouchableOpacity
                                style={archiveStyles.secondaryBtn}
                                onPress={() => Linking.openURL('https://www.instagram.com/carrollkatherine/')}
                            >
                                <Text style={archiveStyles.secondaryBtnText}>
                                    📸 Abrir @carrollkatherine en Instagram ↗
                                </Text>
                            </TouchableOpacity>
                            <Text style={localStyles.candMeta}>
                                Abre el perfil oficial para copiar la URL o caption de publicaciones antiguas.
                            </Text>
                        </View>
                    )}

                    <TextInput
                        style={archiveStyles.input}
                        value={manualTitle}
                        onChangeText={setManualTitle}
                        placeholder="Título del diseño o publicación histórica"
                        placeholderTextColor="#8B7E6F"
                    />

                    <View style={localStyles.twoCol}>
                        <TextInput
                            style={[archiveStyles.input, { flex: 1, minWidth: 200 }]}
                            value={manualInstagramUrl}
                            onChangeText={setManualInstagramUrl}
                            placeholder="URL original de Instagram (opcional)"
                            placeholderTextColor="#8B7E6F"
                        />
                        <TextInput
                            style={[archiveStyles.input, { flex: 1, minWidth: 200 }]}
                            value={manualWebsiteUrl}
                            onChangeText={setManualWebsiteUrl}
                            placeholder="URL Website o The Journal (opcional)"
                            placeholderTextColor="#8B7E6F"
                        />
                    </View>

                    <View style={localStyles.twoCol}>
                        <TextInput
                            style={[archiveStyles.input, { flex: 1, minWidth: 180 }]}
                            value={manualDate}
                            onChangeText={setManualDate}
                            placeholder="Fecha exacta YYYY-MM-DD o Año (ej. 2017)"
                            placeholderTextColor="#8B7E6F"
                        />
                        <TextInput
                            style={[archiveStyles.input, { flex: 1, minWidth: 180 }]}
                            value={manualApproxPeriod}
                            onChangeText={setManualApproxPeriod}
                            placeholder="Período o época estimada (si se desconoce fecha)"
                            placeholderTextColor="#8B7E6F"
                        />
                    </View>

                    <View style={localStyles.twoCol}>
                        <TextInput
                            style={[archiveStyles.input, { flex: 1, minWidth: 180 }]}
                            value={manualCollection}
                            onChangeText={setManualCollection}
                            placeholder="Nombre de colección (opcional)"
                            placeholderTextColor="#8B7E6F"
                        />
                        <TextInput
                            style={[archiveStyles.input, { flex: 1, minWidth: 180 }]}
                            value={manualDesignType}
                            onChangeText={setManualDesignType}
                            placeholder="Tipo de diseño (Novia, Gala, Sastrería, Carnaval...)"
                            placeholderTextColor="#8B7E6F"
                        />
                    </View>

                    <TextInput
                        style={archiveStyles.input}
                        value={manualConcept}
                        onChangeText={setManualConcept}
                        placeholder="Concepto creativo (opcional)"
                        placeholderTextColor="#8B7E6F"
                    />

                    <TextInput
                        style={[archiveStyles.input, archiveStyles.textArea]}
                        multiline
                        value={manualCaption}
                        onChangeText={setManualCaption}
                        placeholder="Caption o texto original preservado de la publicación (opcional)"
                        placeholderTextColor="#8B7E6F"
                    />

                    <TextInput
                        style={[archiveStyles.input, archiveStyles.textArea]}
                        multiline
                        value={manualDescription}
                        onChangeText={setManualDescription}
                        placeholder="Descripción editorial adicional o notas de recuperación (opcional)"
                        placeholderTextColor="#8B7E6F"
                    />

                    <TextInput
                        style={archiveStyles.input}
                        value={manualTags}
                        onChangeText={setManualTags}
                        placeholder="Etiquetas separadas por coma (ej. gala, mikado, barranquilla)"
                        placeholderTextColor="#8B7E6F"
                    />

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                        <TouchableOpacity
                            style={archiveStyles.secondaryBtn}
                            onPress={handlePickManualImage}
                        >
                            <Text style={archiveStyles.secondaryBtnText}>
                                🖼 Subir Fotografías ({manualFiles.length})
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                archiveStyles.chip,
                                manualPublishAsConfirmed && archiveStyles.chipActiveGold,
                            ]}
                            onPress={() => setManualPublishAsConfirmed((p) => !p)}
                        >
                            <Text
                                style={[
                                    archiveStyles.chipText,
                                    manualPublishAsConfirmed && archiveStyles.chipTextActive,
                                ]}
                            >
                                {manualPublishAsConfirmed
                                    ? '✓ Confirmar en Archivo al guardar'
                                    : 'Guardar como Pendiente de Revisión'}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={archiveStyles.primaryBtn}
                            disabled={busy}
                            onPress={() =>
                                handleSaveManualEntry(
                                    activeTab === 'm3a_legacy_ig' ? 'm3a_legacy_ig' : 'm3e_manual'
                                )
                            }
                        >
                            <Text style={archiveStyles.primaryBtnText}>
                                💾 Guardar en Archivo Histórico
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* ====================================================================
                PREVISUALIZACIÓN INTERACTIVA ANTES DE CONFIRMAR IMPORTACIÓN
               ==================================================================== */}
            {candidates.length > 0 && (
                <View style={archiveStyles.card}>
                    <View style={localStyles.previewHeader}>
                        <View style={{ flex: 1, minWidth: 220 }}>
                            <Text style={archiveStyles.sectionEyebrow}>
                                REVISIÓN PREVIA A LA IMPORTACIÓN · {previewSourceLabel.toUpperCase()}
                            </Text>
                            <Text style={archiveStyles.sectionTitle}>
                                {candidates.length} elemento(s) detectados · {selectedCount} seleccionados ·{' '}
                                {duplicateCount} duplicados
                            </Text>
                        </View>

                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                            <TouchableOpacity
                                style={archiveStyles.secondaryBtn}
                                onPress={() =>
                                    setCandidates((prev) =>
                                        prev.map((c) => ({ ...c, selected: !c.isDuplicate }))
                                    )
                                }
                            >
                                <Text style={archiveStyles.secondaryBtnText}>
                                    Seleccionar solo nuevos
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={archiveStyles.secondaryBtn}
                                onPress={() => setCandidates([])}
                            >
                                <Text style={archiveStyles.secondaryBtnText}>Descartar lote</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={archiveStyles.goldBtn}
                                onPress={handleConfirmCandidatesImport}
                                disabled={busy || selectedCount === 0}
                            >
                                <Text style={archiveStyles.goldBtnText}>
                                    ✓ Confirmar Importación ({selectedCount})
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Barra de búsqueda, filtros rápidos y selección masiva */}
                    <View style={localStyles.filterBox}>
                        <TextInput
                            style={archiveStyles.input}
                            value={previewSearch}
                            onChangeText={(txt) => {
                                setPreviewSearch(txt);
                                setPreviewPage(1);
                            }}
                            placeholder="Filtrar por palabra clave, título o #hashtag (ej. cumpleaños, novia, gala, runway)..."
                            placeholderTextColor="#8B7E6F"
                        />

                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                            {(
                                [
                                    ['all', `Todos (${candidates.length})`],
                                    ['fashion', `✦ Posible Moda / Atelier (${previewCounts.fashion})`],
                                    ['personal', `🎂 Personal / Cumpleaños (${previewCounts.personal})`],
                                    ['photos', `📷 Fotos (${previewCounts.photos})`],
                                    ['videos', `🎬 Videos / Reels (${previewCounts.videos})`],
                                    ['carousel', `🖼 Carruseles (${previewCounts.carousel})`],
                                    ['new_only', `🆕 Nuevos (${previewCounts.newOnly})`],
                                    ['duplicates', `⚠ Duplicados (${duplicateCount})`],
                                    ['selected_only', `☑ Seleccionados (${selectedCount})`],
                                ] as [PreviewFilterMode, string][]
                            ).map(([mode, label]) => {
                                const active = previewFilterMode === mode;
                                return (
                                    <TouchableOpacity
                                        key={mode}
                                        style={[
                                            localStyles.filterChip,
                                            active && localStyles.filterChipActive,
                                        ]}
                                        onPress={() => {
                                            setPreviewFilterMode(mode);
                                            setPreviewPage(1);
                                        }}
                                    >
                                        <Text
                                            style={[
                                                localStyles.filterChipText,
                                                active && localStyles.filterChipTextActive,
                                            ]}
                                        >
                                            {label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {previewAvailableYears.length > 1 && (
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                                <Text style={localStyles.candMeta}>Año:</Text>
                                <TouchableOpacity
                                    style={[
                                        localStyles.filterChip,
                                        previewYearFilter === 'all' && localStyles.filterChipActive,
                                    ]}
                                    onPress={() => {
                                        setPreviewYearFilter('all');
                                        setPreviewPage(1);
                                    }}
                                >
                                    <Text
                                        style={[
                                            localStyles.filterChipText,
                                            previewYearFilter === 'all' && localStyles.filterChipTextActive,
                                        ]}
                                    >
                                        Todos
                                    </Text>
                                </TouchableOpacity>
                                {previewAvailableYears.map((yr) => {
                                    const active = previewYearFilter === yr;
                                    return (
                                        <TouchableOpacity
                                            key={yr}
                                            style={[
                                                localStyles.filterChip,
                                                active && localStyles.filterChipActive,
                                            ]}
                                            onPress={() => {
                                                setPreviewYearFilter(yr);
                                                setPreviewPage(1);
                                            }}
                                        >
                                            <Text
                                                style={[
                                                    localStyles.filterChipText,
                                                    active && localStyles.filterChipTextActive,
                                                ]}
                                            >
                                                {yr}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}

                        <View style={localStyles.paginationBar}>
                            <Text style={localStyles.candMeta}>
                                Mostrando{' '}
                                {filteredCandidates.length === 0
                                    ? 0
                                    : previewShowAll
                                      ? `1–${filteredCandidates.length}`
                                      : `${(safePreviewPage - 1) * PREVIEW_PAGE_SIZE + 1}–${Math.min(safePreviewPage * PREVIEW_PAGE_SIZE, filteredCandidates.length)}`}{' '}
                                de {filteredCandidates.length} filtrados (Total lote: {candidates.length})
                            </Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                <TouchableOpacity
                                    style={archiveStyles.secondaryBtn}
                                    onPress={() => setFilteredSelection(true)}
                                    disabled={filteredCandidates.length === 0}
                                >
                                    <Text style={archiveStyles.secondaryBtnText}>
                                        ☑ Seleccionar filtrados ({filteredCandidates.length})
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={archiveStyles.secondaryBtn}
                                    onPress={() => setFilteredSelection(false)}
                                    disabled={filteredCandidates.length === 0}
                                >
                                    <Text style={archiveStyles.secondaryBtnText}>
                                        ☐ Deseleccionar filtrados ({filteredCandidates.length})
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={archiveStyles.secondaryBtn}
                                    onPress={() => setPreviewShowAll((prev) => !prev)}
                                >
                                    <Text style={archiveStyles.secondaryBtnText}>
                                        {previewShowAll
                                            ? `Paginar (${PREVIEW_PAGE_SIZE})`
                                            : `Ver todos (${filteredCandidates.length})`}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>

                    <View style={{ gap: 10 }}>
                        {pagedCandidates.length === 0 ? (
                            <Text style={localStyles.candMeta}>
                                Ningún elemento coincide con los filtros actuales.
                            </Text>
                        ) : (
                            pagedCandidates.map((cand) => {
                                const cover = getCandidateCoverInfo(cand);
                                const personalHint = isLikelyPersonalCandidate(cand);
                                return (
                                    <View
                                        key={cand.tempId}
                                        style={[
                                            localStyles.candRow,
                                            cand.selected && localStyles.candRowSelected,
                                            cand.isDuplicate && localStyles.candRowDuplicate,
                                        ]}
                                    >
                                        <TouchableOpacity
                                            style={localStyles.candCheckTap}
                                            onPress={() => toggleCandidate(cand.tempId)}
                                            accessibilityLabel="Seleccionar o deseleccionar elemento"
                                        >
                                            <Text style={localStyles.candCheckIcon}>
                                                {cand.selected ? '☑' : '☐'}
                                            </Text>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            onPress={() => openCandidateLightbox(cand.tempId)}
                                            activeOpacity={0.85}
                                        >
                                            {cover.imageUri ? (
                                                <Image
                                                    source={{ uri: cover.imageUri }}
                                                    style={localStyles.candThumb}
                                                    resizeMode="cover"
                                                />
                                            ) : (
                                                <View style={[localStyles.candThumb, localStyles.candNoThumb]}>
                                                    <Text style={{ fontSize: 18 }}>
                                                        {cover.hasVideo ? '🎬' : '📄'}
                                                    </Text>
                                                    {cover.hasVideo && (
                                                        <Text style={localStyles.videoBadgeMini}>VIDEO</Text>
                                                    )}
                                                </View>
                                            )}
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={{ flex: 1, gap: 3 }}
                                            onPress={() => openCandidateLightbox(cand.tempId)}
                                            activeOpacity={0.85}
                                        >
                                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                                                <Text style={localStyles.candTitle}>{cand.title}</Text>
                                                {cover.mediaCount > 1 && (
                                                    <View style={localStyles.miniPill}>
                                                        <Text style={localStyles.miniPillText}>
                                                            Carrusel ({cover.mediaCount})
                                                        </Text>
                                                    </View>
                                                )}
                                                {cover.hasVideo && (
                                                    <View style={localStyles.miniPill}>
                                                        <Text style={localStyles.miniPillText}>🎬 Video/Reel</Text>
                                                    </View>
                                                )}
                                                {personalHint && (
                                                    <View style={[localStyles.miniPill, { backgroundColor: '#FFF4E5', borderColor: '#E6C28A' }]}>
                                                        <Text style={[localStyles.miniPillText, { color: '#8C5400' }]}>
                                                            🎂 Posible personal
                                                        </Text>
                                                    </View>
                                                )}
                                                {cand.isDuplicate && (
                                                    <View style={[localStyles.miniPill, { backgroundColor: '#FDF0F1', borderColor: '#EFC2C6' }]}>
                                                        <Text style={[localStyles.miniPillText, { color: '#9C1C28' }]}>
                                                            Duplicado: {cand.duplicateReason}
                                                        </Text>
                                                    </View>
                                                )}
                                            </View>
                                            <Text style={localStyles.candMeta}>
                                                Fecha:{' '}
                                                {cand.originalPublishedAt
                                                    ? cand.originalPublishedAt.slice(0, 10)
                                                    : cand.approximatePeriodLabel ||
                                                      (cand.archiveYear ? String(cand.archiveYear) : 'Sin fecha (se registrará pendiente)')}
                                                {cand.collectionName ? ` · Colección: ${cand.collectionName}` : ''}
                                                {cand.pendingFields.length > 0
                                                    ? ` · Pendiente: ${cand.pendingFields.join(', ')}`
                                                    : ''}
                                            </Text>
                                            {(cand.websiteOrJournalUrl || cand.instagramUrl) && (
                                                <Text style={[localStyles.candMeta, { color: '#8D6A35' }]} numberOfLines={1}>
                                                    🔗 {cand.websiteOrJournalUrl || cand.instagramUrl}
                                                </Text>
                                            )}
                                            {(cand.originalCaption || cand.editorialDescription) && (
                                                <Text style={localStyles.candCaption} numberOfLines={3}>
                                                    {cand.originalCaption || cand.editorialDescription}
                                                </Text>
                                            )}
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={localStyles.inspectBtn}
                                            onPress={() => openCandidateLightbox(cand.tempId)}
                                        >
                                            <Text style={localStyles.inspectBtnText}>🔍 Ver grande</Text>
                                        </TouchableOpacity>
                                    </View>
                                );
                            })
                        )}

                        {!previewShowAll && totalPreviewPages > 1 && (
                            <View style={localStyles.paginationBar}>
                                <TouchableOpacity
                                    style={archiveStyles.secondaryBtn}
                                    onPress={() => setPreviewPage((p) => Math.max(1, p - 1))}
                                    disabled={safePreviewPage <= 1}
                                >
                                    <Text style={archiveStyles.secondaryBtnText}>← Anterior</Text>
                                </TouchableOpacity>
                                <Text style={localStyles.candTitle}>
                                    Página {safePreviewPage} de {totalPreviewPages}
                                </Text>
                                <TouchableOpacity
                                    style={archiveStyles.secondaryBtn}
                                    onPress={() => setPreviewPage((p) => Math.min(totalPreviewPages, p + 1))}
                                    disabled={safePreviewPage >= totalPreviewPages}
                                >
                                    <Text style={archiveStyles.secondaryBtnText}>Siguiente →</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>
                </View>
            )}

            {/* ====================================================================
                MODAL LIGHTBOX: PREVISUALIZACIÓN EN GRANDE ANTES DE IMPORTAR
               ==================================================================== */}
            <Modal
                visible={Boolean(lightboxCandidate)}
                transparent
                animationType="fade"
                onRequestClose={() => setLightboxCandidateId(null)}
            >
                <View style={localStyles.lightboxBackdrop}>
                    {lightboxCandidate && (
                        <View style={localStyles.lightboxCard}>
                            <View style={localStyles.lightboxHeader}>
                                <View style={{ flex: 1 }}>
                                    <Text style={localStyles.lightboxEyebrow}>
                                        PREVISUALIZACIÓN PREVIA · ELEMENTO {lightboxIndexInFiltered + 1} DE{' '}
                                        {filteredCandidates.length}
                                    </Text>
                                    <Text style={localStyles.lightboxTitle} numberOfLines={2}>
                                        {lightboxCandidate.title}
                                    </Text>
                                </View>
                                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                                    <TouchableOpacity
                                        style={localStyles.lightboxNavBtn}
                                        disabled={lightboxIndexInFiltered <= 0}
                                        onPress={() => {
                                            const prev = filteredCandidates[lightboxIndexInFiltered - 1];
                                            if (prev) openCandidateLightbox(prev.tempId);
                                        }}
                                    >
                                        <Text style={localStyles.lightboxNavBtnText}>← Ant.</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={localStyles.lightboxNavBtn}
                                        disabled={lightboxIndexInFiltered >= filteredCandidates.length - 1}
                                        onPress={() => {
                                            const next = filteredCandidates[lightboxIndexInFiltered + 1];
                                            if (next) openCandidateLightbox(next.tempId);
                                        }}
                                    >
                                        <Text style={localStyles.lightboxNavBtnText}>Sig. →</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={localStyles.lightboxCloseBtn}
                                        onPress={() => setLightboxCandidateId(null)}
                                    >
                                        <Text style={localStyles.lightboxNavBtnText}>✕</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            <ScrollView style={{ maxHeight: 540 }} contentContainerStyle={{ padding: 16, gap: 12 }}>
                                {(() => {
                                    const mediaList = lightboxCandidate.media || [];
                                    const safeIdx = Math.min(lightboxMediaIndex, Math.max(0, mediaList.length - 1));
                                    const currentMedia = mediaList[safeIdx];
                                    const mediaUri =
                                        currentMedia?.previewDataUrl || currentMedia?.sourceMediaUrl || null;

                                    return (
                                        <View style={{ gap: 8 }}>
                                            <View style={localStyles.lightboxMediaStage}>
                                                {currentMedia?.mediaType === 'video' &&
                                                mediaUri &&
                                                Platform.OS === 'web' ? (
                                                    React.createElement('video', {
                                                        src: mediaUri,
                                                        controls: true,
                                                        style: {
                                                            width: '100%',
                                                            maxHeight: 380,
                                                            borderRadius: 8,
                                                            backgroundColor: '#000',
                                                        },
                                                    })
                                                ) : mediaUri ? (
                                                    <Image
                                                        source={{ uri: mediaUri }}
                                                        style={{ width: '100%', height: 360, borderRadius: 8 }}
                                                        resizeMode="contain"
                                                    />
                                                ) : (
                                                    <View style={{ alignItems: 'center', padding: 32, gap: 6 }}>
                                                        <Text style={{ fontSize: 32 }}>
                                                            {currentMedia?.mediaType === 'video' ? '🎬' : '📄'}
                                                        </Text>
                                                        <Text style={{ color: '#F8F2E9', fontSize: 12, textAlign: 'center' }}>
                                                            {currentMedia
                                                                ? `Archivo multimedia sin vista previa embebida (${currentMedia.originalFilename})`
                                                                : 'Esta publicación no contiene archivos multimedia vinculados.'}
                                                        </Text>
                                                    </View>
                                                )}
                                            </View>

                                            {mediaList.length > 1 && (
                                                <View style={localStyles.paginationBar}>
                                                    <TouchableOpacity
                                                        style={archiveStyles.secondaryBtn}
                                                        disabled={safeIdx <= 0}
                                                        onPress={() => setLightboxMediaIndex((i) => Math.max(0, i - 1))}
                                                    >
                                                        <Text style={archiveStyles.secondaryBtnText}>‹ Pieza anterior</Text>
                                                    </TouchableOpacity>
                                                    <Text style={localStyles.candMeta}>
                                                        Pieza {safeIdx + 1} de {mediaList.length} (
                                                        {currentMedia?.originalFilename})
                                                    </Text>
                                                    <TouchableOpacity
                                                        style={archiveStyles.secondaryBtn}
                                                        disabled={safeIdx >= mediaList.length - 1}
                                                        onPress={() =>
                                                            setLightboxMediaIndex((i) =>
                                                                Math.min(mediaList.length - 1, i + 1)
                                                            )
                                                        }
                                                    >
                                                        <Text style={archiveStyles.secondaryBtnText}>Siguiente pieza ›</Text>
                                                    </TouchableOpacity>
                                                </View>
                                            )}
                                        </View>
                                    );
                                })()}

                                <View style={localStyles.summaryBox}>
                                    <Text style={localStyles.summaryLine}>
                                        <Text style={{ fontWeight: '800' }}>Fecha original: </Text>
                                        {lightboxCandidate.originalPublishedAt
                                            ? lightboxCandidate.originalPublishedAt.slice(0, 19).replace('T', ' ')
                                            : lightboxCandidate.approximatePeriodLabel ||
                                              (lightboxCandidate.archiveYear
                                                  ? String(lightboxCandidate.archiveYear)
                                                  : 'Sin fecha')}
                                    </Text>
                                    <Text style={localStyles.summaryLine}>
                                        <Text style={{ fontWeight: '800' }}>Fuente: </Text>
                                        {lightboxCandidate.sourceLabel}
                                    </Text>
                                    {lightboxCandidate.tags && lightboxCandidate.tags.length > 0 && (
                                        <Text style={localStyles.summaryLine}>
                                            <Text style={{ fontWeight: '800' }}>Etiquetas: </Text>
                                            {lightboxCandidate.tags.map((t) => `#${t}`).join(' ')}
                                        </Text>
                                    )}
                                    {lightboxCandidate.originalCaption ? (
                                        <Text style={[localStyles.summaryLine, { marginTop: 4 }]}>
                                            <Text style={{ fontWeight: '800' }}>Texto original (caption):{'\n'}</Text>
                                            {lightboxCandidate.originalCaption}
                                        </Text>
                                    ) : (
                                        <Text style={localStyles.candMeta}>Sin caption original en este registro.</Text>
                                    )}
                                </View>
                            </ScrollView>

                            <View style={localStyles.lightboxFooter}>
                                <TouchableOpacity
                                    style={
                                        lightboxCandidate.selected
                                            ? archiveStyles.goldBtn
                                            : archiveStyles.secondaryBtn
                                    }
                                    onPress={() => toggleCandidate(lightboxCandidate.tempId)}
                                >
                                    <Text
                                        style={
                                            lightboxCandidate.selected
                                                ? archiveStyles.goldBtnText
                                                : archiveStyles.secondaryBtnText
                                        }
                                    >
                                        {lightboxCandidate.selected
                                            ? '☑ Incluido en importación (clic para excluir)'
                                            : '☐ Excluido (clic para incluir)'}
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={archiveStyles.secondaryBtn}
                                    onPress={() => setLightboxCandidateId(null)}
                                >
                                    <Text style={archiveStyles.secondaryBtnText}>Cerrar</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}
                </View>
            </Modal>
        </View>
    );
};

const localStyles = StyleSheet.create({
    summaryBox: {
        backgroundColor: '#FAF6EE',
        borderWidth: 1,
        borderColor: '#E2D4BC',
        borderRadius: 10,
        padding: 12,
        gap: 5,
    },
    summaryTitle: {
        fontSize: 13,
        fontWeight: '800',
        color: '#171411',
    },
    summaryLine: {
        fontSize: 12,
        color: '#4B4035',
        lineHeight: 17,
    },
    twoCol: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    previewHeader: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    candRow: {
        flexDirection: 'row',
        gap: 12,
        padding: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E4D8C4',
        backgroundColor: '#FBF8F3',
    },
    candRowSelected: {
        borderColor: '#A78350',
        backgroundColor: '#FFFDF9',
    },
    candRowDuplicate: {
        opacity: 0.72,
    },
    candThumb: {
        width: 68,
        height: 68,
        borderRadius: 8,
        backgroundColor: '#171411',
    },
    candNoThumb: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    candTitle: {
        fontSize: 13,
        fontWeight: '800',
        color: '#171411',
    },
    candMeta: {
        fontSize: 11,
        color: '#6E6254',
    },
    candCaption: {
        fontSize: 11,
        color: '#4B4035',
    },
    miniPill: {
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 5,
        backgroundColor: '#F3EBDD',
        borderWidth: 1,
        borderColor: '#D6C4A7',
    },
    miniPillText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#6E5125',
    },
    filterBox: {
        backgroundColor: '#FAF6EE',
        borderWidth: 1,
        borderColor: '#E2D4BC',
        borderRadius: 10,
        padding: 12,
        gap: 10,
    },
    filterChip: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#D6C4A7',
        backgroundColor: '#FFFDF9',
    },
    filterChipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    filterChipText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#4B4035',
    },
    filterChipTextActive: {
        color: '#F8F2E9',
    },
    paginationBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingTop: 4,
    },
    candCheckTap: {
        justifyContent: 'center',
        paddingHorizontal: 4,
    },
    candCheckIcon: {
        fontSize: 20,
        color: '#171411',
    },
    videoBadgeMini: {
        fontSize: 9,
        fontWeight: '800',
        color: '#C8A870',
        marginTop: 2,
    },
    inspectBtn: {
        alignSelf: 'center',
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#D6C4A7',
        backgroundColor: '#FAF6EE',
    },
    inspectBtnText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#171411',
    },
    lightboxBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(17, 14, 11, 0.78)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    lightboxCard: {
        width: '100%',
        maxWidth: 780,
        backgroundColor: '#FFFDF9',
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#C8A870',
    },
    lightboxHeader: {
        backgroundColor: '#171411',
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    lightboxEyebrow: {
        fontSize: 10,
        fontWeight: '800',
        color: '#C8A870',
        letterSpacing: 0.7,
    },
    lightboxTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#F8F2E9',
        marginTop: 2,
    },
    lightboxNavBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#4E4132',
        backgroundColor: '#251F19',
    },
    lightboxCloseBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
        backgroundColor: '#3A2E22',
    },
    lightboxNavBtnText: {
        color: '#F8F2E9',
        fontSize: 12,
        fontWeight: '700',
    },
    lightboxMediaStage: {
        backgroundColor: '#171411',
        borderRadius: 10,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 220,
    },
    lightboxFooter: {
        padding: 12,
        borderTopWidth: 1,
        borderTopColor: '#E4D8C4',
        backgroundColor: '#FAF6EE',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 8,
    },
});
