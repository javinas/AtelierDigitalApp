// ==============================================================================
// ATELIER DIGITAL — BY KATHERINE CARROLL — ARCHIVO HISTÓRICO
// Archivo: src/components/brandArchive/BrandArchiveStudioScreen.tsx
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import * as XLSX from 'xlsx';
import {
    BrandArchiveEntry,
    BrandArchiveFilterState,
    BrandArchiveImportBatch,
    BrandArchivePeriod,
    BrandArchivePublicationStatus,
    BrandArchiveReviewStatus,
    BrandArchiveSourceMethod,
} from '../../types/brandArchive';
import {
    filterArchiveEntries,
    sortArchiveEntriesChronologically,
} from '../../utils/brandArchiveParsers';
import {
    batchUpdateBrandArchiveStatus,
    buildArchiveCatalogCsv,
    createJournalDraftFromArchiveEntry,
    deleteBrandArchiveEntries,
    generateAiArchiveSuggestion,
    loadBrandArchiveWorkspace,
    persistAiSuggestionOnEntry,
    saveConfigurablePeriod,
    saveManualArchiveEntry,
} from '../../services/brandArchiveService';
import { archiveStyles } from './brandArchiveStyles';
import { BrandArchiveImportHub } from './BrandArchiveImportHub';
import { BrandArchiveComplementaryPanel } from './BrandArchiveComplementaryPanel';
import { BrandArchiveDetailModal } from './BrandArchiveDetailModal';

type MainTab = 'timeline' | 'import' | 'complementary' | 'config';
type TimelineSubView = 'timeline' | 'gallery';

const SOURCE_LABELS: Record<BrandArchiveSourceMethod, string> = {
    instagram_export_zip: 'Instagram ZIP (Meta)',
    instagram_graph_api: 'Instagram Graph API',
    manual_legacy_instagram: 'IG Antiguo Manual',
    official_website: 'Website Oficial',
    atelier_journal: 'The Journal',
    personal_files: 'Archivos Personales',
    manual_assisted: 'Manual Asistido',
};

const REVIEW_BADGE_META: Record<
    BrandArchiveReviewStatus,
    { label: string; bg: string; border: string; color: string }
> = {
    validated: {
        label: '✓ Validado',
        bg: '#EEF7F0',
        border: '#B9DEC2',
        color: '#215B32',
    },
    in_review: {
        label: '👁 En revisión',
        bg: '#EEF4FF',
        border: '#B8CEF5',
        color: '#1E4688',
    },
    needs_correction: {
        label: '⚠ Corrección',
        bg: '#FDEEEE',
        border: '#F2B8B8',
        color: '#9C1C28',
    },
    pending_review: {
        label: '○ Pendiente revisión',
        bg: '#FDF6E9',
        border: '#E5CFA2',
        color: '#8D611E',
    },
};

const PUBLICATION_BADGE_META: Record<
    BrandArchivePublicationStatus,
    { label: string; bg: string; border: string; color: string } | null
> = {
    draft: null,
    ready_for_portfolio: {
        label: '✦ Portafolio',
        bg: '#171411',
        border: '#C8A870',
        color: '#F5E7CE',
    },
    published_internal: {
        label: '🏛 Confirmado',
        bg: '#2B2218',
        border: '#C8A870',
        color: '#E8CFA2',
    },
    archived: {
        label: '📦 Archivado',
        bg: '#F1EFEA',
        border: '#D4CEC3',
        color: '#6E6459',
    },
};

function getDistinctCardSubtitle(item: BrandArchiveEntry): string | null {
    const raw = (item.concept || item.editorial_description || item.original_caption || '').trim();
    if (!raw) return null;
    const normTitle = (item.title || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const normRaw = raw.toLowerCase().replace(/\s+/g, ' ');
    if (normRaw === normTitle) return null;
    return raw;
}

const INITIAL_FILTERS: BrandArchiveFilterState = {
    searchQuery: '',
    periodSlug: 'all',
    year: 'all',
    startYear: '',
    endYear: '',
    collectionName: 'all',
    category: 'all',
    sourceMethod: 'all',
    reviewStatus: 'all',
    publicationStatus: 'all',
    tag: 'all',
};

export interface BrandArchiveStudioScreenProps {
    backRoute?: string;
    backLabel?: string;
}

function renderEntryCardMedia(item: BrandArchiveEntry) {
    const firstImage = item.media.find(
        (m) => m.media_type === 'image' && Boolean(m.public_url || m.source_media_url)
    );
    const coverItem =
        firstImage || item.media.find((m) => Boolean(m.public_url || m.source_media_url)) || null;
    const coverUrl = coverItem?.public_url || coverItem?.source_media_url || null;

    if (coverItem?.media_type === 'video' && coverUrl) {
        if (Platform.OS === 'web') {
            return React.createElement('video', {
                src: `${coverUrl}#t=0.1`,
                preload: 'metadata',
                muted: true,
                playsInline: true,
                style: {
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                },
            });
        }
        return (
            <View style={archiveStyles.cardMediaPlaceholder}>
                <Text style={{ fontSize: 28 }}>🎬</Text>
                <Text style={{ color: '#EAD6B2', fontSize: 11 }}>Video / Reel archivado</Text>
            </View>
        );
    }

    if (coverUrl) {
        return (
            <Image
                source={{ uri: coverUrl }}
                style={archiveStyles.cardMediaImg}
                resizeMode="cover"
            />
        );
    }

    return (
        <View style={archiveStyles.cardMediaPlaceholder}>
            <Text style={{ fontSize: 26 }}>👗</Text>
            <Text style={{ color: '#EAD6B2', fontSize: 11 }}>Sin fotografía aún</Text>
        </View>
    );
}

export const BrandArchiveStudioScreen: React.FC<BrandArchiveStudioScreenProps> = ({
    backRoute = '/(designer)',
    backLabel = '← Volver al Atelier Diseñadora',
}) => {
    const { width } = useWindowDimensions();
    const isMobile = width < 640;
    const isTablet = width >= 640 && width < 960;
    const isWideTv = width >= 1380;

    const [loading, setLoading] = useState(true);
    const [entries, setEntries] = useState<BrandArchiveEntry[]>([]);
    const [periods, setPeriods] = useState<BrandArchivePeriod[]>([]);
    const [batches, setBatches] = useState<BrandArchiveImportBatch[]>([]);
    const [persistenceMode, setPersistenceMode] =
        useState<'supabase' | 'local_pre_migration'>('local_pre_migration');

    const [mainTab, setMainTab] = useState<MainTab>('timeline');
    const [subView, setSubView] = useState<TimelineSubView>('timeline');
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
    const [filters, setFilters] = useState<BrandArchiveFilterState>(INITIAL_FILTERS);
    const [showFilters, setShowFilters] = useState(width >= 1080);
    const [bannerMsg, setBannerMsg] = useState<string | null>(null);
    const [selectedEntry, setSelectedEntry] = useState<BrandArchiveEntry | null>(null);

    // Paginación y acciones en lote
    const ARCHIVE_PAGE_SIZE = 24;
    const [currentPage, setCurrentPage] = useState(1);
    const [showAllEntries, setShowAllEntries] = useState(false);
    const [selectionMode, setSelectionMode] = useState(false);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [batchBusy, setBatchBusy] = useState(false);
    const [batchProgressMsg, setBatchProgressMsg] = useState<string | null>(null);
    const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);

    // Formulario de nuevo período configurable
    const [newPeriodLabel, setNewPeriodLabel] = useState('');
    const [newPeriodStart, setNewPeriodStart] = useState('');
    const [newPeriodEnd, setNewPeriodEnd] = useState('');
    const [newPeriodDesc, setNewPeriodDesc] = useState('');

    const refreshArchive = useCallback(async () => {
        const snapshot = await loadBrandArchiveWorkspace();
        setEntries(snapshot.entries);
        setPeriods(snapshot.periods);
        setBatches(snapshot.batches);
        setPersistenceMode(snapshot.persistenceMode);
        setLoading(false);
    }, []);

    useEffect(() => {
        let active = true;
        loadBrandArchiveWorkspace().then((snapshot) => {
            if (!active) return;
            setEntries(snapshot.entries);
            setPeriods(snapshot.periods);
            setBatches(snapshot.batches);
            setPersistenceMode(snapshot.persistenceMode);
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, []);

    const distinctYears = useMemo(() => {
        const set = new Set<number>();
        entries.forEach((e) => {
            if (typeof e.archive_year === 'number') set.add(e.archive_year);
        });
        return Array.from(set).sort((a, b) => b - a);
    }, [entries]);

    const distinctCollections = useMemo(() => {
        const set = new Set<string>();
        entries.forEach((e) => {
            if (e.collection_name) set.add(e.collection_name);
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [entries]);

    const distinctCategories = useMemo(() => {
        const set = new Set<string>();
        entries.forEach((e) => {
            if (e.category) set.add(e.category);
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [entries]);

    const distinctTags = useMemo(() => {
        const set = new Set<string>();
        entries.forEach((e) => e.tags.forEach((t) => set.add(t)));
        return Array.from(set).slice(0, 20);
    }, [entries]);

    const filteredSortedEntries = useMemo(() => {
        const filtered = filterArchiveEntries(entries, filters, periods);
        return sortArchiveEntriesChronologically(filtered, sortDir);
    }, [entries, filters, periods, sortDir]);

    const totalPages = Math.max(1, Math.ceil(filteredSortedEntries.length / ARCHIVE_PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const pagedEntries = useMemo(() => {
        if (showAllEntries) return filteredSortedEntries;
        const start = (safePage - 1) * ARCHIVE_PAGE_SIZE;
        return filteredSortedEntries.slice(start, start + ARCHIVE_PAGE_SIZE);
    }, [filteredSortedEntries, safePage, showAllEntries]);

    const timelineGroups = useMemo(() => {
        const totalsMap = new Map<string, number>();
        for (const entry of filteredSortedEntries) {
            const key = entry.archive_year
                ? String(entry.archive_year)
                : entry.approximate_period_label || 'Sin fecha asignada (Pendiente de curaduría)';
            totalsMap.set(key, (totalsMap.get(key) || 0) + 1);
        }
        const map = new Map<string, BrandArchiveEntry[]>();
        for (const entry of pagedEntries) {
            const key = entry.archive_year
                ? String(entry.archive_year)
                : entry.approximate_period_label || 'Sin fecha asignada (Pendiente de curaduría)';
            if (!map.has(key)) map.set(key, []);
            map.get(key)!.push(entry);
        }
        return Array.from(map.entries()).map(([groupLabel, items]) => ({
            groupLabel,
            items,
            totalInGroup: totalsMap.get(groupLabel) || items.length,
        }));
    }, [filteredSortedEntries, pagedEntries]);

    const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

    const stats = useMemo(() => {
        const total = entries.length;
        const withMedia = entries.filter((e) => e.media.length > 0).length;
        const pendingReview = entries.filter(
            (e) => e.review_status === 'pending_review' || e.review_status === 'needs_correction'
        ).length;
        const inReview = entries.filter((e) => e.review_status === 'in_review').length;
        const validated = entries.filter((e) => e.review_status === 'validated').length;
        const markedPortfolio = entries.filter(
            (e) =>
                e.publication_status === 'ready_for_portfolio' ||
                e.publication_status === 'published_internal'
        ).length;
        const publishableWeb = entries.filter(
            (e) =>
                e.review_status === 'validated' &&
                (e.publication_status === 'ready_for_portfolio' ||
                    e.publication_status === 'published_internal')
        ).length;
        return {
            total,
            withMedia,
            pendingReview,
            inReview,
            validated,
            markedPortfolio,
            publishableWeb,
        };
    }, [entries]);

    const handleSaveEntryChanges = async (payload: {
        entryId: string;
        title: string;
        collectionName: string | null;
        designName: string | null;
        concept: string | null;
        category: string | null;
        tags: string[];
        colorPalette: string[];
        silhouetteNotes: string | null;
        editorialDescription: string | null;
        originalPublishedAt: string | null;
        approximatePeriodLabel: string | null;
        archiveYear: number | null;
        instagramUrl: string | null;
        websiteOrJournalUrl: string | null;
        reviewStatus: BrandArchiveReviewStatus;
        publicationStatus: BrandArchivePublicationStatus;
        linkedArchiveEntryIds: string[];
        newMediaFiles: {
            fileName: string;
            mimeType: string;
            bytes: Uint8Array;
            mediaType: 'image' | 'video';
            previewDataUrl?: string | null;
        }[];
    }) => {
        const current = entries.find((e) => e.id === payload.entryId);
        if (!current) return;
        await saveManualArchiveEntry({
            entryId: payload.entryId,
            sourceMethod: current.source_method,
            sourceLabel: current.source_label || SOURCE_LABELS[current.source_method],
            title: payload.title,
            collectionName: payload.collectionName,
            designName: payload.designName,
            concept: payload.concept,
            category: payload.category,
            tags: payload.tags,
            colorPalette: payload.colorPalette,
            silhouetteNotes: payload.silhouetteNotes,
            originalCaption: current.original_caption, // Inmutable
            editorialDescription: payload.editorialDescription,
            originalPublishedAt: payload.originalPublishedAt,
            approximatePeriodLabel: payload.approximatePeriodLabel,
            archiveYear: payload.archiveYear,
            instagramUrl: payload.instagramUrl,
            websiteOrJournalUrl: payload.websiteOrJournalUrl,
            reviewStatus: payload.reviewStatus,
            publicationStatus: payload.publicationStatus,
            linkedArchiveEntryIds: payload.linkedArchiveEntryIds,
            newMediaFiles: payload.newMediaFiles,
            existingEntries: entries,
            periods,
        });
        await refreshArchive();
        setBannerMsg('Ficha histórica actualizada correctamente.');
    };

    const handleRunAiAnalysis = async (entry: BrandArchiveEntry) => {
        const suggestion = await generateAiArchiveSuggestion(entry, entries);
        await refreshArchive();
        setSelectedEntry((prev) =>
            prev && prev.id === entry.id ? { ...prev, ai_suggestions: suggestion } : prev
        );
        setBannerMsg('Sugerencia editorial IA generada para revisión (el texto original no fue alterado).');
    };

    const handleApplyAiDecision = async (
        entry: BrandArchiveEntry,
        decision: 'accepted' | 'rejected' | 'edited'
    ) => {
        if (!entry.ai_suggestions) return;
        const ai = entry.ai_suggestions;
        const updatedSuggestion = { ...ai, review_state: decision };
        await persistAiSuggestionOnEntry(entry.id, updatedSuggestion);

        if (decision === 'accepted') {
            const isGenericTitle =
                !entry.title ||
                /^(publicaci[oó]n|historia|reel|foto)\s+de\s+(archivo\s+)?instagram/i.test(
                    entry.title.trim()
                ) ||
                /^pieza\s+sin\s+t[ií]tulo/i.test(entry.title.trim());

            const nextTitle =
                ai.suggested_title && (isGenericTitle || !entry.title.trim())
                    ? ai.suggested_title
                    : entry.title;
            const nextDesignName =
                entry.design_name ||
                ai.suggested_design_name ||
                (ai.suggested_title && ai.suggested_title !== entry.title ? ai.suggested_title : null);
            const nextCollection = entry.collection_name || ai.suggested_collection || null;
            const nextCategory = entry.category || ai.suggested_category || null;
            const nextConcept = entry.concept || ai.suggested_concept || null;
            const nextSilhouette = entry.silhouette_notes || ai.suggested_silhouette || null;
            const nextColors =
                entry.color_palette.length > 0
                    ? entry.color_palette
                    : ai.suggested_colors || [];

            const fallbackNarrative = [
                nextConcept,
                nextSilhouette ? `Silueta y confección: ${nextSilhouette}.` : null,
                nextColors.length > 0 ? `Paleta cromática: ${nextColors.join(', ')}.` : null,
            ]
                .filter(Boolean)
                .join(' ');

            const nextEditorialDesc =
                entry.editorial_description ||
                ai.suggested_editorial_description ||
                (fallbackNarrative || null);

            const mergedTags = Array.from(
                new Set([
                    ...(entry.tags || []),
                    ...((ai.suggested_tags || []).map((t) => t.trim().toLowerCase()).filter(Boolean)),
                    ...(nextCategory
                        ? [nextCategory.toLowerCase().split('&')[0].trim()].filter(Boolean)
                        : []),
                ])
            );

            const nextApproxPeriod =
                entry.approximate_period_label ||
                (!entry.original_published_at && ai.suggested_era_group
                    ? ai.suggested_era_group
                    : null);

            const nextReviewStatus: BrandArchiveReviewStatus =
                entry.review_status === 'validated' ? 'validated' : 'in_review';

            const mergedLinkedIds = Array.from(
                new Set([
                    ...(entry.linked_archive_entry_ids || []),
                    ...((ai.related_entry_ids || []).filter((id) => id && id !== entry.id)),
                ])
            );

            await saveManualArchiveEntry({
                entryId: entry.id,
                sourceMethod: entry.source_method,
                sourceLabel: entry.source_label || SOURCE_LABELS[entry.source_method],
                title: nextTitle,
                collectionName: nextCollection,
                designName: nextDesignName,
                concept: nextConcept,
                category: nextCategory,
                tags: mergedTags,
                colorPalette: nextColors,
                silhouetteNotes: nextSilhouette,
                originalCaption: entry.original_caption, // Nunca se sobrescribe
                editorialDescription: nextEditorialDesc,
                originalPublishedAt: entry.original_published_at,
                approximatePeriodLabel: nextApproxPeriod,
                archiveYear: entry.archive_year,
                instagramUrl: entry.instagram_url,
                websiteOrJournalUrl: entry.website_or_journal_url,
                reviewStatus: nextReviewStatus,
                publicationStatus: entry.publication_status,
                linkedArchiveEntryIds: mergedLinkedIds,
                existingEntries: entries,
                periods,
            });

            const refreshedEntry: BrandArchiveEntry = {
                ...entry,
                title: nextTitle,
                collection_name: nextCollection,
                design_name: nextDesignName,
                concept: nextConcept,
                category: nextCategory,
                tags: mergedTags,
                color_palette: nextColors,
                silhouette_notes: nextSilhouette,
                editorial_description: nextEditorialDesc,
                approximate_period_label: nextApproxPeriod,
                review_status: nextReviewStatus,
                linked_archive_entry_ids: mergedLinkedIds,
                ai_suggestions: updatedSuggestion,
            };

            setSelectedEntry((prev) => (prev && prev.id === entry.id ? refreshedEntry : prev));
            setBannerMsg(
                `✓ Propuesta IA aplicada a Curaduría & Diseño, Estado (${nextReviewStatus === 'validated' ? 'Validado' : 'En revisión'}) y Enlaces (${mergedLinkedIds.length}).`
            );
            await refreshArchive();
            return;
        }

        setSelectedEntry((prev) =>
            prev && prev.id === entry.id
                ? { ...prev, ai_suggestions: updatedSuggestion }
                : prev
        );
        setBannerMsg('Sugerencia IA descartada.');
        await refreshArchive();
    };

    const handleCreateJournalDraft = async (entry: BrandArchiveEntry) => {
        try {
            const res = await createJournalDraftFromArchiveEntry(entry);
            if (res.alreadyExists) {
                setBannerMsg(
                    `Esta pieza ya está vinculada a un borrador/artículo en The Journal (${res.websiteOrJournalUrl}).`
                );
                return;
            }
            setSelectedEntry((prev) =>
                prev && prev.id === entry.id
                    ? {
                          ...prev,
                          linked_journal_post_id: res.postId,
                          website_or_journal_url: res.websiteOrJournalUrl,
                          publication_status:
                              prev.publication_status === 'draft'
                                  ? 'ready_for_portfolio'
                                  : prev.publication_status,
                      }
                    : prev
            );
            setBannerMsg(
                res.usedFallbackCover
                    ? `✓ Borrador creado en The Journal (${res.websiteOrJournalUrl}). Como la pieza es video/sin foto fija, recuerda elegir la portada en The Journal Studio antes de publicar.`
                    : `✓ Borrador creado en The Journal (${res.websiteOrJournalUrl}). Ábrelo en The Journal Studio para traducir al inglés y publicar.`
            );
            await refreshArchive();
        } catch (err: any) {
            setBannerMsg(
                `Error creando borrador en The Journal: ${err?.message || 'verifica permisos o conexión.'}`
            );
        }
    };

    const handleOpenJournalStudio = () => {
        const target = (backRoute || '').includes('(admin)')
            ? '/(admin)/journal-admin'
            : '/(designer)/journal-studio';
        setSelectedEntry(null);
        router.push(target as any);
    };

    const handleAddConfigurablePeriod = async () => {
        if (!newPeriodLabel.trim()) return;
        const sYear = newPeriodStart.trim() ? Number(newPeriodStart.trim()) : null;
        const eYear = newPeriodEnd.trim() ? Number(newPeriodEnd.trim()) : null;
        const slug = newPeriodLabel
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');

        await saveConfigurablePeriod({
            slug: slug || `periodo-${Date.now()}`,
            label: newPeriodLabel.trim(),
            start_year: sYear && Number.isFinite(sYear) ? sYear : null,
            end_year: eYear && Number.isFinite(eYear) ? eYear : null,
            description: newPeriodDesc.trim() || null,
            display_order: periods.length + 1,
            is_active: true,
        });

        setNewPeriodLabel('');
        setNewPeriodStart('');
        setNewPeriodEnd('');
        setNewPeriodDesc('');
        await refreshArchive();
        setBannerMsg('Período histórico guardado.');
    };

    const handleExportExcel = () => {
        if (Platform.OS !== 'web' || typeof document === 'undefined') {
            const csv = buildArchiveCatalogCsv(filteredSortedEntries);
            setBannerMsg(`Catálogo preparado (${filteredSortedEntries.length} registros, ${csv.length} bytes).`);
            return;
        }
        const rows = filteredSortedEntries.map((e) => ({
            Año: e.archive_year ?? '',
            'Fecha Exacta': e.original_published_at ? e.original_published_at.slice(0, 10) : '',
            'Período / Época': e.approximate_period_label || '',
            Título: e.title || '',
            'Nombre Diseño': e.design_name || '',
            Categoría: e.category || '',
            Colección: e.collection_name || '',
            Colores: (e.color_palette || []).join(', '),
            Silueta: e.silhouette_notes || '',
            Concepto: e.concept || '',
            'Descripción Editorial': e.editorial_description || '',
            'Caption Original': e.original_caption || '',
            Etiquetas: (e.tags || []).join(', '),
            'Estado Revisión': REVIEW_BADGE_META[e.review_status]?.label || e.review_status,
            'Estado Portafolio':
                PUBLICATION_BADGE_META[e.publication_status]?.label || 'Borrador interno',
            Fuente: SOURCE_LABELS[e.source_method] || e.source_method,
            'Archivos Media': e.media.length,
            'URL Instagram': e.instagram_url || '',
            'URL Web / Journal': e.website_or_journal_url || '',
        }));

        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [
            { wch: 8 },
            { wch: 13 },
            { wch: 24 },
            { wch: 30 },
            { wch: 24 },
            { wch: 20 },
            { wch: 22 },
            { wch: 22 },
            { wch: 28 },
            { wch: 36 },
            { wch: 44 },
            { wch: 36 },
            { wch: 24 },
            { wch: 18 },
            { wch: 16 },
            { wch: 20 },
            { wch: 12 },
            { wch: 32 },
            { wch: 32 },
        ];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Archivo Histórico');
        const dateTag = new Date().toISOString().slice(0, 10);
        XLSX.writeFile(wb, `archivo-historico-katherine-carroll-${dateTag}.xlsx`);
        setBannerMsg(
            `Exportados ${filteredSortedEntries.length} registros a Excel (.xlsx) respetando los filtros activos.`
        );
    };

    const toggleSelectEntry = (id: string) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const handleDeleteSingleEntry = async (entry: BrandArchiveEntry) => {
        const res = await deleteBrandArchiveEntries([entry.id], entries);
        setSelectedEntry(null);
        setSelectedIds((prev) => prev.filter((x) => x !== entry.id));
        await refreshArchive();
        setBannerMsg(
            `Publicación eliminada (${res.deletedCount} registro y sus archivos multimedia removidos).`
        );
    };

    const handleBatchDelete = async () => {
        if (selectedIds.length === 0) return;
        setBatchBusy(true);
        setBatchProgressMsg(`Eliminando ${selectedIds.length} pieza(s)...`);
        try {
            const res = await deleteBrandArchiveEntries(selectedIds, entries);
            setSelectedIds([]);
            setConfirmBatchDelete(false);
            await refreshArchive();
            setBannerMsg(`Se eliminaron ${res.deletedCount} publicación(es) del Archivo Histórico.`);
        } finally {
            setBatchBusy(false);
            setBatchProgressMsg(null);
        }
    };

    const handleBatchStatusUpdate = async (params: {
        reviewStatus?: BrandArchiveReviewStatus;
        publicationStatus?: BrandArchivePublicationStatus;
        label: string;
    }) => {
        if (selectedIds.length === 0) return;
        setBatchBusy(true);
        setBatchProgressMsg(`Actualizando ${selectedIds.length} pieza(s)...`);
        try {
            const res = await batchUpdateBrandArchiveStatus({
                entryIds: selectedIds,
                reviewStatus: params.reviewStatus,
                publicationStatus: params.publicationStatus,
            });
            await refreshArchive();
            setBannerMsg(
                `${res.updatedCount} pieza(s) actualizadas a "${params.label}".`
            );
        } finally {
            setBatchBusy(false);
            setBatchProgressMsg(null);
        }
    };

    const handleBatchAiAnalysis = async () => {
        if (selectedIds.length === 0) return;
        const targets = entries.filter((e) => selectedIdSet.has(e.id));
        setBatchBusy(true);
        let okCount = 0;
        try {
            for (let i = 0; i < targets.length; i += 1) {
                const target = targets[i];
                setBatchProgressMsg(`Analizando con IA ${i + 1} de ${targets.length}...`);
                const suggestion = await generateAiArchiveSuggestion(target, entries);
                await persistAiSuggestionOnEntry(target.id, suggestion);
                okCount += 1;
            }
            await refreshArchive();
            setBannerMsg(`Análisis IA completado sobre ${okCount} pieza(s) seleccionadas.`);
        } finally {
            setBatchBusy(false);
            setBatchProgressMsg(null);
        }
    };

    const kpiTileWidth = isMobile ? '48.2%' : '23.6%';
    const cardWidth = isMobile
        ? '100%'
        : isTablet
          ? '48.4%'
          : isWideTv
            ? '23.8%'
            : '32.1%';

    if (loading) {
        return (
            <View style={{ flex: 1, backgroundColor: '#F8F2E9', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                <ActivityIndicator size="large" color="#A78350" />
                <Text style={{ fontSize: 15, color: '#171411', fontWeight: '700' }}>
                    Cargando Archivo Histórico By Katherine Carroll...
                </Text>
            </View>
        );
    }

    return (
        <View style={archiveStyles.root}>
            <ScrollView
                style={archiveStyles.scroll}
                contentContainerStyle={[
                    archiveStyles.scrollContent,
                    { maxWidth: 1600, alignSelf: 'center', width: '100%' },
                    isMobile && archiveStyles.scrollContentMobile,
                ]}
            >
                {/* 1. CABECERA OBSIDIAN */}
                <View style={archiveStyles.heroCard}>
                    <View style={archiveStyles.heroTopRow}>
                        <TouchableOpacity
                            style={archiveStyles.backBtn}
                            onPress={() => router.push(backRoute as any)}
                        >
                            <Text style={archiveStyles.backBtnText}>{backLabel}</Text>
                        </TouchableOpacity>

                        <View style={archiveStyles.heroRightBadges}>
                            <View style={archiveStyles.persistencePill}>
                                <Text style={archiveStyles.persistencePillText}>
                                    {persistenceMode === 'supabase'
                                        ? '● SUPABASE CONECTADO'
                                        : '● MODO LOCAL (MIGRACIÓN SQL LISTA)'}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={archiveStyles.exportCsvBtn}
                                onPress={handleExportExcel}
                            >
                                <Text style={archiveStyles.exportCsvBtnText}>
                                    ⬇ Exportar Excel ({filteredSortedEntries.length})
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <Text style={archiveStyles.heroEyebrow}>
                        ATELIER DIGITAL · MEMORIA EDITORIAL Y TRAYECTORIA DE AUTOR
                    </Text>
                    <Text
                        style={[
                            archiveStyles.heroTitle,
                            isMobile && archiveStyles.heroTitleMobile,
                        ]}
                    >
                        BY KATHERINE CARROLL — ARCHIVO HISTÓRICO
                    </Text>
                    <Text style={archiveStyles.heroSubtitle}>
                        Recuperación multifuente (Meta Export ZIP, Instagram Graph API, Website Oficial, The Journal y Archivos Personales), curaduría cronológica sin fechas inventadas y preparación editorial.
                    </Text>

                    <View style={archiveStyles.kpiRow}>
                        <TouchableOpacity
                            style={[archiveStyles.kpiTile, { width: kpiTileWidth }]}
                            onPress={() => {
                                setFilters(INITIAL_FILTERS);
                                setCurrentPage(1);
                                setMainTab('timeline');
                            }}
                        >
                            <Text style={archiveStyles.kpiValue}>{stats.total}</Text>
                            <Text style={archiveStyles.kpiLabel}>PIEZAS EN ARCHIVO</Text>
                            <Text style={archiveStyles.kpiHint}>
                                {stats.validated} validadas · {stats.inReview} en revisión
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[archiveStyles.kpiTile, { width: kpiTileWidth }]}
                            onPress={() => {
                                setFilters(INITIAL_FILTERS);
                                setCurrentPage(1);
                                setSubView('gallery');
                                setMainTab('timeline');
                            }}
                        >
                            <Text style={archiveStyles.kpiValue}>{stats.withMedia}</Text>
                            <Text style={archiveStyles.kpiLabel}>CON FOTOGRAFÍA / VIDEO</Text>
                            <Text style={archiveStyles.kpiHint}>Ver galería visual →</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                archiveStyles.kpiTile,
                                { width: kpiTileWidth },
                                filters.reviewStatus === 'pending_review' && {
                                    borderColor: '#C8A870',
                                    backgroundColor: 'rgba(200, 168, 112, 0.14)',
                                },
                            ]}
                            onPress={() => {
                                setFilters((f) => ({
                                    ...INITIAL_FILTERS,
                                    reviewStatus:
                                        f.reviewStatus === 'pending_review' ? 'all' : 'pending_review',
                                }));
                                setCurrentPage(1);
                                setMainTab('timeline');
                            }}
                        >
                            <Text style={archiveStyles.kpiValue}>{stats.pendingReview}</Text>
                            <Text style={archiveStyles.kpiLabel}>PENDIENTES DE REVISIÓN</Text>
                            <Text style={archiveStyles.kpiHint}>
                                {filters.reviewStatus === 'pending_review'
                                    ? '✓ Filtro activo · Quitar'
                                    : 'Filtrar pendientes →'}
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                archiveStyles.kpiTile,
                                { width: kpiTileWidth },
                                filters.reviewStatus === 'validated' &&
                                    filters.publicationStatus !== 'all' && {
                                        borderColor: '#C8A870',
                                        backgroundColor: 'rgba(200, 168, 112, 0.14)',
                                    },
                            ]}
                            onPress={() => {
                                const alreadyActive =
                                    filters.reviewStatus === 'validated' &&
                                    filters.publicationStatus === 'ready_for_portfolio';
                                setFilters(
                                    alreadyActive
                                        ? INITIAL_FILTERS
                                        : {
                                              ...INITIAL_FILTERS,
                                              reviewStatus: 'validated',
                                              publicationStatus: 'ready_for_portfolio',
                                          }
                                );
                                setCurrentPage(1);
                                setMainTab('timeline');
                            }}
                        >
                            <Text style={archiveStyles.kpiValue}>{stats.publishableWeb}</Text>
                            <Text style={archiveStyles.kpiLabel}>VISIBLES EN WEB (/legado)</Text>
                            <Text style={archiveStyles.kpiHint}>
                                {stats.markedPortfolio} en portafolio ·{' '}
                                {filters.reviewStatus === 'validated' &&
                                filters.publicationStatus === 'ready_for_portfolio'
                                    ? '✓ Activo'
                                    : 'Filtrar →'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* 2. BARRA DE PESTAÑAS PRINCIPALES */}
                <View style={archiveStyles.tabBar}>
                    {[
                        { id: 'timeline' as MainTab, label: '📜 Línea de Tiempo & Galería' },
                        { id: 'import' as MainTab, label: '📥 Importación (Métodos 1, 2 y 3)' },
                        { id: 'complementary' as MainTab, label: '🧩 Vacíos & Método 3' },
                        { id: 'config' as MainTab, label: '⚙ Períodos & Lotes' },
                    ].map((t) => {
                        const active = mainTab === t.id;
                        return (
                            <TouchableOpacity
                                key={t.id}
                                style={[
                                    archiveStyles.tabBtn,
                                    active && archiveStyles.tabBtnActive,
                                ]}
                                onPress={() => setMainTab(t.id)}
                            >
                                <Text
                                    style={[
                                        archiveStyles.tabBtnText,
                                        active && archiveStyles.tabBtnTextActive,
                                    ]}
                                >
                                    {t.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {bannerMsg && (
                    <View style={archiveStyles.noticeBanner}>
                        <Text style={archiveStyles.noticeText}>✦ {bannerMsg}</Text>
                        <TouchableOpacity onPress={() => setBannerMsg(null)}>
                            <Text style={{ fontWeight: '800', color: '#6E5125' }}>✕</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* ==============================================================
                    TAB 1: LÍNEA DE TIEMPO CRONOLÓGICA & GALERÍA VISUAL
                   ============================================================== */}
                {mainTab === 'timeline' && (
                    <View style={{ gap: 16 }}>
                        {/* Barra de Búsqueda, Subvista y Filtros Configurables */}
                        <View style={archiveStyles.card}>
                            <View style={screenLocal.searchRow}>
                                <TextInput
                                    style={[archiveStyles.input, { flex: 1, minWidth: 220 }]}
                                    value={filters.searchQuery}
                                    onChangeText={(val) =>
                                        setFilters((f) => ({ ...f, searchQuery: val }))
                                    }
                                    placeholder="Buscar por título, colección, concepto, caption, etiqueta..."
                                    placeholderTextColor="#8B7E6F"
                                />

                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                    <TouchableOpacity
                                        style={[
                                            archiveStyles.chip,
                                            subView === 'timeline' && archiveStyles.chipActiveDark,
                                        ]}
                                        onPress={() => setSubView('timeline')}
                                    >
                                        <Text
                                            style={[
                                                archiveStyles.chipText,
                                                subView === 'timeline' && archiveStyles.chipTextActive,
                                            ]}
                                        >
                                            🕒 Línea de Tiempo
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[
                                            archiveStyles.chip,
                                            subView === 'gallery' && archiveStyles.chipActiveDark,
                                        ]}
                                        onPress={() => setSubView('gallery')}
                                    >
                                        <Text
                                            style={[
                                                archiveStyles.chipText,
                                                subView === 'gallery' && archiveStyles.chipTextActive,
                                            ]}
                                        >
                                            🖼 Galería Visual
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={archiveStyles.chip}
                                        onPress={() =>
                                            setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
                                        }
                                    >
                                        <Text style={archiveStyles.chipText}>
                                            {sortDir === 'desc'
                                                ? '↓ Recientes primero'
                                                : '↑ Más antiguos primero'}
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[
                                            archiveStyles.chip,
                                            showFilters && archiveStyles.chipActiveGold,
                                        ]}
                                        onPress={() => setShowFilters((p) => !p)}
                                    >
                                        <Text
                                            style={[
                                                archiveStyles.chipText,
                                                showFilters && archiveStyles.chipTextActive,
                                            ]}
                                        >
                                            ⚙ Filtros {showFilters ? '▲' : '▼'}
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[
                                            archiveStyles.chip,
                                            (selectionMode || selectedIds.length > 0) &&
                                                archiveStyles.chipActiveDark,
                                        ]}
                                        onPress={() => setSelectionMode((s) => !s)}
                                    >
                                        <Text
                                            style={[
                                                archiveStyles.chipText,
                                                (selectionMode || selectedIds.length > 0) &&
                                                    archiveStyles.chipTextActive,
                                            ]}
                                        >
                                            ☑ Selección en lote{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {showFilters && (
                                <View style={{ gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#EDE2D0' }}>
                                    {/* Períodos configurables */}
                                    <Text style={screenLocal.filterLabel}>PERÍODOS CONFIGURABLES</Text>
                                    <View style={archiveStyles.chipsWrap}>
                                        <TouchableOpacity
                                            style={[
                                                archiveStyles.chip,
                                                filters.periodSlug === 'all' && archiveStyles.chipActiveDark,
                                            ]}
                                            onPress={() =>
                                                setFilters((f) => ({ ...f, periodSlug: 'all' }))
                                            }
                                        >
                                            <Text
                                                style={[
                                                    archiveStyles.chipText,
                                                    filters.periodSlug === 'all' &&
                                                        archiveStyles.chipTextActive,
                                                ]}
                                            >
                                                Toda la trayectoria
                                            </Text>
                                        </TouchableOpacity>
                                        {periods.map((p) => (
                                            <TouchableOpacity
                                                key={p.id}
                                                style={[
                                                    archiveStyles.chip,
                                                    filters.periodSlug === p.slug &&
                                                        archiveStyles.chipActiveDark,
                                                ]}
                                                onPress={() =>
                                                    setFilters((f) => ({ ...f, periodSlug: p.slug }))
                                                }
                                            >
                                                <Text
                                                    style={[
                                                        archiveStyles.chipText,
                                                        filters.periodSlug === p.slug &&
                                                            archiveStyles.chipTextActive,
                                                    ]}
                                                >
                                                    {p.label}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>

                                    {/* Rango personalizado de años y Año específico */}
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                                        <TextInput
                                            style={[archiveStyles.input, { width: 120 }]}
                                            value={filters.startYear}
                                            onChangeText={(v) =>
                                                setFilters((f) => ({ ...f, startYear: v }))
                                            }
                                            placeholder="Año desde"
                                            keyboardType="numeric"
                                        />
                                        <TextInput
                                            style={[archiveStyles.input, { width: 120 }]}
                                            value={filters.endYear}
                                            onChangeText={(v) =>
                                                setFilters((f) => ({ ...f, endYear: v }))
                                            }
                                            placeholder="Año hasta"
                                            keyboardType="numeric"
                                        />
                                        {distinctYears.map((yr) => (
                                            <TouchableOpacity
                                                key={yr}
                                                style={[
                                                    archiveStyles.chip,
                                                    filters.year === yr && archiveStyles.chipActiveGold,
                                                ]}
                                                onPress={() =>
                                                    setFilters((f) => ({
                                                        ...f,
                                                        year: f.year === yr ? 'all' : yr,
                                                    }))
                                                }
                                            >
                                                <Text
                                                    style={[
                                                        archiveStyles.chipText,
                                                        filters.year === yr &&
                                                            archiveStyles.chipTextActive,
                                                    ]}
                                                >
                                                    {yr}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>

                                    {/* Colecciones & Categorías */}
                                    {distinctCollections.length > 0 && (
                                        <>
                                            <Text style={screenLocal.filterLabel}>COLECCIÓN</Text>
                                            <View style={archiveStyles.chipsWrap}>
                                                <TouchableOpacity
                                                    style={[
                                                        archiveStyles.chip,
                                                        filters.collectionName === 'all' &&
                                                            archiveStyles.chipActiveGold,
                                                    ]}
                                                    onPress={() =>
                                                        setFilters((f) => ({
                                                            ...f,
                                                            collectionName: 'all',
                                                        }))
                                                    }
                                                >
                                                    <Text
                                                        style={[
                                                            archiveStyles.chipText,
                                                            filters.collectionName === 'all' &&
                                                                archiveStyles.chipTextActive,
                                                        ]}
                                                    >
                                                        Todas
                                                    </Text>
                                                </TouchableOpacity>
                                                {distinctCollections.map((col) => (
                                                    <TouchableOpacity
                                                        key={col}
                                                        style={[
                                                            archiveStyles.chip,
                                                            filters.collectionName === col &&
                                                                archiveStyles.chipActiveGold,
                                                        ]}
                                                        onPress={() =>
                                                            setFilters((f) => ({
                                                                ...f,
                                                                collectionName: col,
                                                            }))
                                                        }
                                                    >
                                                        <Text
                                                            style={[
                                                                archiveStyles.chipText,
                                                                filters.collectionName === col &&
                                                                    archiveStyles.chipTextActive,
                                                            ]}
                                                        >
                                                            {col}
                                                        </Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                        </>
                                    )}

                                    {distinctCategories.length > 0 && (
                                        <>
                                            <Text style={screenLocal.filterLabel}>CATEGORÍA</Text>
                                            <View style={archiveStyles.chipsWrap}>
                                                {distinctCategories.map((cat) => (
                                                    <TouchableOpacity
                                                        key={cat}
                                                        style={[
                                                            archiveStyles.chip,
                                                            filters.category === cat &&
                                                                archiveStyles.chipActiveDark,
                                                        ]}
                                                        onPress={() =>
                                                            setFilters((f) => ({
                                                                ...f,
                                                                category: f.category === cat ? 'all' : cat,
                                                            }))
                                                        }
                                                    >
                                                        <Text
                                                            style={[
                                                                archiveStyles.chipText,
                                                                filters.category === cat &&
                                                                    archiveStyles.chipTextActive,
                                                            ]}
                                                        >
                                                            {cat}
                                                        </Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                        </>
                                    )}

                                    {distinctTags.length > 0 && (
                                        <>
                                            <Text style={screenLocal.filterLabel}>ETIQUETAS</Text>
                                            <View style={archiveStyles.chipsWrap}>
                                                {distinctTags.map((tg) => (
                                                    <TouchableOpacity
                                                        key={tg}
                                                        style={[
                                                            archiveStyles.chip,
                                                            filters.tag === tg &&
                                                                archiveStyles.chipActiveGold,
                                                        ]}
                                                        onPress={() =>
                                                            setFilters((f) => ({
                                                                ...f,
                                                                tag: f.tag === tg ? 'all' : tg,
                                                            }))
                                                        }
                                                    >
                                                        <Text
                                                            style={[
                                                                archiveStyles.chipText,
                                                                filters.tag === tg &&
                                                                    archiveStyles.chipTextActive,
                                                            ]}
                                                        >
                                                            #{tg}
                                                        </Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                        </>
                                    )}

                                    <TouchableOpacity
                                        style={archiveStyles.secondaryBtn}
                                        onPress={() => {
                                            setFilters(INITIAL_FILTERS);
                                            setCurrentPage(1);
                                        }}
                                    >
                                        <Text style={archiveStyles.secondaryBtnText}>
                                            Limpiar filtros
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>

                        {/* BARRA DE SELECCIÓN Y ACCIONES EN LOTE */}
                        {(selectionMode || selectedIds.length > 0) && (
                            <View style={screenLocal.batchBar}>
                                <View style={screenLocal.batchTopRow}>
                                    <Text style={screenLocal.batchTitle}>
                                        ACCIONES EN LOTE · {selectedIds.length} SELECCIONADA(S)
                                    </Text>
                                    {batchProgressMsg && (
                                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#C8A870' }}>
                                            ⏳ {batchProgressMsg}
                                        </Text>
                                    )}
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                        <TouchableOpacity
                                            style={screenLocal.batchGhostBtn}
                                            disabled={batchBusy}
                                            onPress={() => {
                                                const pageIds = pagedEntries.map((e) => e.id);
                                                setSelectedIds((prev) =>
                                                    Array.from(new Set([...prev, ...pageIds]))
                                                );
                                            }}
                                        >
                                            <Text style={screenLocal.batchGhostBtnText}>
                                                ☑ Marcar página ({pagedEntries.length})
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={screenLocal.batchGhostBtn}
                                            disabled={batchBusy}
                                            onPress={() =>
                                                setSelectedIds(filteredSortedEntries.map((e) => e.id))
                                            }
                                        >
                                            <Text style={screenLocal.batchGhostBtnText}>
                                                ☑ Marcar filtrados ({filteredSortedEntries.length})
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={screenLocal.batchGhostBtn}
                                            disabled={batchBusy || selectedIds.length === 0}
                                            onPress={() => {
                                                setSelectedIds([]);
                                                setConfirmBatchDelete(false);
                                            }}
                                        >
                                            <Text style={screenLocal.batchGhostBtnText}>
                                                ☐ Desmarcar
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>

                                {selectedIds.length > 0 && (
                                    <View style={{ gap: 8 }}>
                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                                            <TouchableOpacity
                                                style={screenLocal.batchGoldBtn}
                                                disabled={batchBusy}
                                                onPress={handleBatchAiAnalysis}
                                            >
                                                <Text style={screenLocal.batchGoldBtnText}>
                                                    ✨ Analizar con IA ({selectedIds.length})
                                                </Text>
                                            </TouchableOpacity>

                                            <Text style={screenLocal.batchGroupLabel}>Revisión:</Text>
                                            {(
                                                [
                                                    ['pending_review', 'Pendiente'],
                                                    ['in_review', 'En revisión'],
                                                    ['validated', 'Validado'],
                                                    ['needs_correction', 'Corrección'],
                                                ] as [BrandArchiveReviewStatus, string][]
                                            ).map(([st, lbl]) => (
                                                <TouchableOpacity
                                                    key={st}
                                                    style={screenLocal.batchGhostBtn}
                                                    disabled={batchBusy}
                                                    onPress={() =>
                                                        handleBatchStatusUpdate({
                                                            reviewStatus: st,
                                                            label: lbl,
                                                        })
                                                    }
                                                >
                                                    <Text style={screenLocal.batchGhostBtnText}>
                                                        {lbl}
                                                    </Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>

                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                                            <Text style={screenLocal.batchGroupLabel}>
                                                Integración futura:
                                            </Text>
                                            {(
                                                [
                                                    ['draft', 'Borrador'],
                                                    ['ready_for_portfolio', 'Listo Portafolio / Journal'],
                                                    ['published_internal', 'Confirmado'],
                                                    ['archived', 'Archivado'],
                                                ] as [BrandArchivePublicationStatus, string][]
                                            ).map(([pst, lbl]) => (
                                                <TouchableOpacity
                                                    key={pst}
                                                    style={screenLocal.batchGhostBtn}
                                                    disabled={batchBusy}
                                                    onPress={() =>
                                                        handleBatchStatusUpdate({
                                                            publicationStatus: pst,
                                                            label: lbl,
                                                        })
                                                    }
                                                >
                                                    <Text style={screenLocal.batchGhostBtnText}>
                                                        {lbl}
                                                    </Text>
                                                </TouchableOpacity>
                                            ))}

                                            {!confirmBatchDelete ? (
                                                <TouchableOpacity
                                                    style={screenLocal.batchDangerBtn}
                                                    disabled={batchBusy}
                                                    onPress={() => setConfirmBatchDelete(true)}
                                                >
                                                    <Text style={screenLocal.batchDangerBtnText}>
                                                        🗑 Borrar ({selectedIds.length})
                                                    </Text>
                                                </TouchableOpacity>
                                            ) : (
                                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                                                    <Text style={{ color: '#FFD6DA', fontSize: 11, fontWeight: '800' }}>
                                                        ¿Borrar {selectedIds.length} pieza(s)?
                                                    </Text>
                                                    <TouchableOpacity
                                                        style={screenLocal.batchDangerConfirmBtn}
                                                        disabled={batchBusy}
                                                        onPress={handleBatchDelete}
                                                    >
                                                        <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>
                                                            Sí, borrar
                                                        </Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        style={screenLocal.batchGhostBtn}
                                                        disabled={batchBusy}
                                                        onPress={() => setConfirmBatchDelete(false)}
                                                    >
                                                        <Text style={screenLocal.batchGhostBtnText}>
                                                            Cancelar
                                                        </Text>
                                                    </TouchableOpacity>
                                                </View>
                                            )}
                                        </View>
                                    </View>
                                )}
                            </View>
                        )}

                        {/* BARRA DE PAGINACIÓN SUPERIOR */}
                        {filteredSortedEntries.length > 0 && (
                            <View style={screenLocal.paginationBar}>
                                <Text style={screenLocal.yearCount}>
                                    Mostrando{' '}
                                    {showAllEntries
                                        ? `1–${filteredSortedEntries.length}`
                                        : `${(safePage - 1) * ARCHIVE_PAGE_SIZE + 1}–${Math.min(safePage * ARCHIVE_PAGE_SIZE, filteredSortedEntries.length)}`}{' '}
                                    de {filteredSortedEntries.length} pieza(s)
                                </Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                                    {!showAllEntries && totalPages > 1 && (
                                        <>
                                            <TouchableOpacity
                                                style={archiveStyles.secondaryBtn}
                                                disabled={safePage <= 1}
                                                onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                            >
                                                <Text style={archiveStyles.secondaryBtnText}>← Anterior</Text>
                                            </TouchableOpacity>
                                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#171411' }}>
                                                Pág. {safePage} / {totalPages}
                                            </Text>
                                            <TouchableOpacity
                                                style={archiveStyles.secondaryBtn}
                                                disabled={safePage >= totalPages}
                                                onPress={() =>
                                                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                                                }
                                            >
                                                <Text style={archiveStyles.secondaryBtnText}>Siguiente →</Text>
                                            </TouchableOpacity>
                                        </>
                                    )}
                                    <TouchableOpacity
                                        style={archiveStyles.secondaryBtn}
                                        onPress={() => setShowAllEntries((s) => !s)}
                                    >
                                        <Text style={archiveStyles.secondaryBtnText}>
                                            {showAllEntries
                                                ? `Paginar (${ARCHIVE_PAGE_SIZE})`
                                                : `Ver todas (${filteredSortedEntries.length})`}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}

                        {/* Estado vacío limpio sin inventar registros ficticios */}
                        {filteredSortedEntries.length === 0 ? (
                            <View style={archiveStyles.card}>
                                <Text style={{ fontSize: 30, textAlign: 'center' }}>🏛️</Text>
                                <Text style={[archiveStyles.sectionTitle, { textAlign: 'center' }]}>
                                    Archivo Histórico listo para recibir tu trayectoria real
                                </Text>
                                <Text style={[archiveStyles.sectionSub, { textAlign: 'center' }]}>
                                    No se han fabricado registros ficticios. Inicia importando el ZIP oficial de Meta/Instagram (Método 1), conectando Graph API (Método 2) o recuperando desde el sitio oficial, The Journal y archivos personales (Método 3).
                                </Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
                                    <TouchableOpacity
                                        style={archiveStyles.primaryBtn}
                                        onPress={() => setMainTab('import')}
                                    >
                                        <Text style={archiveStyles.primaryBtnText}>
                                            📥 Ir al Centro de Importación
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ) : subView === 'timeline' ? (
                            /* VISTA LÍNEA DE TIEMPO CRONOLÓGICA AGRUPADA */
                            <View style={{ gap: 18 }}>
                                {timelineGroups.map((grp) => (
                                    <View key={grp.groupLabel} style={screenLocal.timelineGroup}>
                                        <View style={screenLocal.yearHeader}>
                                            <View style={screenLocal.yearBadge}>
                                                <Text style={screenLocal.yearBadgeText}>
                                                    {grp.groupLabel}
                                                </Text>
                                            </View>
                                            <Text style={screenLocal.yearCount}>
                                                {!showAllEntries && grp.items.length < grp.totalInGroup
                                                    ? `${grp.items.length} en esta página · ${grp.totalInGroup} totales`
                                                    : `${grp.totalInGroup} pieza(s)`}
                                            </Text>
                                        </View>

                                        <View style={archiveStyles.galleryGrid}>
                                            {grp.items.map((item) => {
                                                const hasVideo = item.media.some(
                                                    (m) => m.media_type === 'video'
                                                );
                                                const isSel = selectedIdSet.has(item.id);
                                                const revMeta =
                                                    REVIEW_BADGE_META[item.review_status] ||
                                                    REVIEW_BADGE_META.pending_review;
                                                const pubMeta = PUBLICATION_BADGE_META[item.publication_status];
                                                const subtitleText = getDistinctCardSubtitle(item);
                                                const metaLine = [
                                                    item.category || null,
                                                    item.collection_name || SOURCE_LABELS[item.source_method],
                                                ]
                                                    .filter(Boolean)
                                                    .join(' · ');
                                                return (
                                                    <TouchableOpacity
                                                        key={item.id}
                                                        style={[
                                                            archiveStyles.archiveCard,
                                                            { width: cardWidth },
                                                            isSel && { borderColor: '#A78350', borderWidth: 2 },
                                                        ]}
                                                        activeOpacity={0.9}
                                                        onPress={() =>
                                                            selectionMode
                                                                ? toggleSelectEntry(item.id)
                                                                : setSelectedEntry(item)
                                                        }
                                                    >
                                                        <View style={archiveStyles.cardMediaWrap}>
                                                            {renderEntryCardMedia(item)}
                                                            <View style={archiveStyles.cardTopOverlayRow}>
                                                                <View style={archiveStyles.darkBadge}>
                                                                    <Text style={archiveStyles.darkBadgeText}>
                                                                        {item.original_published_at
                                                                            ? item.original_published_at.slice(0, 10)
                                                                            : item.approximate_period_label ||
                                                                              (item.archive_year
                                                                                  ? String(item.archive_year)
                                                                                  : 'Sin fecha')}
                                                                    </Text>
                                                                </View>
                                                                <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
                                                                    {hasVideo && (
                                                                        <View style={archiveStyles.darkBadge}>
                                                                            <Text style={archiveStyles.darkBadgeText}>
                                                                                🎬 Reel
                                                                            </Text>
                                                                        </View>
                                                                    )}
                                                                    {item.media.length > 1 && (
                                                                        <View style={archiveStyles.darkBadge}>
                                                                            <Text style={archiveStyles.darkBadgeText}>
                                                                                ◫ {item.media.length}
                                                                            </Text>
                                                                        </View>
                                                                    )}
                                                                    <TouchableOpacity
                                                                        style={[
                                                                            screenLocal.cardSelectCheck,
                                                                            isSel && screenLocal.cardSelectCheckActive,
                                                                        ]}
                                                                        onPress={(ev: any) => {
                                                                            ev?.stopPropagation?.();
                                                                            toggleSelectEntry(item.id);
                                                                        }}
                                                                    >
                                                                        <Text style={{ fontSize: 13, fontWeight: '800', color: isSel ? '#171411' : '#FFF' }}>
                                                                            {isSel ? '☑' : '☐'}
                                                                        </Text>
                                                                    </TouchableOpacity>
                                                                </View>
                                                            </View>
                                                        </View>

                                                        <View style={archiveStyles.cardBody}>
                                                            <Text style={archiveStyles.cardMetaText} numberOfLines={1}>
                                                                {metaLine}
                                                            </Text>
                                                            <Text style={archiveStyles.cardTitle} numberOfLines={2}>
                                                                {item.title}
                                                            </Text>
                                                            {subtitleText && (
                                                                <Text style={archiveStyles.cardCaption} numberOfLines={3}>
                                                                    {subtitleText}
                                                                </Text>
                                                            )}
                                                        </View>

                                                        <View style={[archiveStyles.cardFooter, { flexWrap: 'wrap', gap: 6 }]}>
                                                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center', flex: 1 }}>
                                                                <View
                                                                    style={[
                                                                        archiveStyles.statusTag,
                                                                        {
                                                                            backgroundColor: revMeta.bg,
                                                                            borderColor: revMeta.border,
                                                                        },
                                                                    ]}
                                                                >
                                                                    <Text
                                                                        style={[
                                                                            archiveStyles.statusTagText,
                                                                            { color: revMeta.color },
                                                                        ]}
                                                                    >
                                                                        {revMeta.label}
                                                                    </Text>
                                                                </View>
                                                                {pubMeta && (
                                                                    <View
                                                                        style={[
                                                                            archiveStyles.statusTag,
                                                                            {
                                                                                backgroundColor: pubMeta.bg,
                                                                                borderColor: pubMeta.border,
                                                                            },
                                                                        ]}
                                                                    >
                                                                        <Text
                                                                            style={[
                                                                                archiveStyles.statusTagText,
                                                                                { color: pubMeta.color },
                                                                            ]}
                                                                        >
                                                                            {pubMeta.label}
                                                                        </Text>
                                                                    </View>
                                                                )}
                                                                {item.ai_suggestions &&
                                                                    item.ai_suggestions.review_state !== 'rejected' && (
                                                                        <View
                                                                            style={[
                                                                                archiveStyles.statusTag,
                                                                                {
                                                                                    backgroundColor: '#F6F0E4',
                                                                                    borderColor: '#D6BE93',
                                                                                },
                                                                            ]}
                                                                        >
                                                                            <Text
                                                                                style={[
                                                                                    archiveStyles.statusTagText,
                                                                                    { color: '#6E5125' },
                                                                                ]}
                                                                            >
                                                                                ✨ IA
                                                                            </Text>
                                                                        </View>
                                                                    )}
                                                            </View>
                                                            <Text style={{ fontSize: 11, fontWeight: '800', color: '#8D6A35' }}>
                                                                Ver / Curar →
                                                            </Text>
                                                        </View>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </View>
                                ))}
                            </View>
                        ) : (
                            /* VISTA GALERÍA VISUAL CONTINUA */
                            <View style={archiveStyles.galleryGrid}>
                                {pagedEntries.map((item) => {
                                    const hasVideo = item.media.some(
                                        (m) => m.media_type === 'video'
                                    );
                                    const isSel = selectedIdSet.has(item.id);
                                    const revMeta =
                                        REVIEW_BADGE_META[item.review_status] ||
                                        REVIEW_BADGE_META.pending_review;
                                    const pubMeta = PUBLICATION_BADGE_META[item.publication_status];
                                    return (
                                        <TouchableOpacity
                                            key={item.id}
                                            style={[
                                                archiveStyles.archiveCard,
                                                { width: cardWidth },
                                                isSel && { borderColor: '#A78350', borderWidth: 2 },
                                            ]}
                                            activeOpacity={0.9}
                                            onPress={() =>
                                                selectionMode
                                                    ? toggleSelectEntry(item.id)
                                                    : setSelectedEntry(item)
                                            }
                                        >
                                            <View style={archiveStyles.cardMediaWrap}>
                                                {renderEntryCardMedia(item)}
                                                <View style={archiveStyles.cardTopOverlayRow}>
                                                    <View style={archiveStyles.darkBadge}>
                                                        <Text style={archiveStyles.darkBadgeText}>
                                                            {item.archive_year || 'S/F'} · {SOURCE_LABELS[item.source_method]}
                                                        </Text>
                                                    </View>
                                                    <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
                                                        {hasVideo && (
                                                            <View style={archiveStyles.darkBadge}>
                                                                <Text style={archiveStyles.darkBadgeText}>
                                                                    🎬 Reel
                                                                </Text>
                                                            </View>
                                                        )}
                                                        <TouchableOpacity
                                                            style={[
                                                                screenLocal.cardSelectCheck,
                                                                isSel && screenLocal.cardSelectCheckActive,
                                                            ]}
                                                            onPress={(ev: any) => {
                                                                ev?.stopPropagation?.();
                                                                toggleSelectEntry(item.id);
                                                            }}
                                                        >
                                                            <Text style={{ fontSize: 13, fontWeight: '800', color: isSel ? '#171411' : '#FFF' }}>
                                                                {isSel ? '☑' : '☐'}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                </View>
                                            </View>
                                            <View style={archiveStyles.cardBody}>
                                                <Text style={archiveStyles.cardTitle} numberOfLines={2}>
                                                    {item.title}
                                                </Text>
                                                <Text style={archiveStyles.cardMetaText} numberOfLines={1}>
                                                    {[item.category, item.collection_name].filter(Boolean).join(' · ') ||
                                                        'Sin colección asignada'}
                                                </Text>
                                            </View>
                                            <View style={[archiveStyles.cardFooter, { flexWrap: 'wrap', gap: 6 }]}>
                                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center', flex: 1 }}>
                                                    <View
                                                        style={[
                                                            archiveStyles.statusTag,
                                                            {
                                                                backgroundColor: revMeta.bg,
                                                                borderColor: revMeta.border,
                                                            },
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                archiveStyles.statusTagText,
                                                                { color: revMeta.color },
                                                            ]}
                                                        >
                                                            {revMeta.label}
                                                        </Text>
                                                    </View>
                                                    {pubMeta && (
                                                        <View
                                                            style={[
                                                                archiveStyles.statusTag,
                                                                {
                                                                    backgroundColor: pubMeta.bg,
                                                                    borderColor: pubMeta.border,
                                                                },
                                                            ]}
                                                        >
                                                            <Text
                                                                style={[
                                                                    archiveStyles.statusTagText,
                                                                    { color: pubMeta.color },
                                                                ]}
                                                            >
                                                                {pubMeta.label}
                                                            </Text>
                                                        </View>
                                                    )}
                                                </View>
                                                <Text style={{ fontSize: 11, fontWeight: '800', color: '#8D6A35' }}>
                                                    Ver →
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}

                        {/* BARRA DE PAGINACIÓN INFERIOR */}
                        {filteredSortedEntries.length > 0 && !showAllEntries && totalPages > 1 && (
                            <View style={screenLocal.paginationBar}>
                                <TouchableOpacity
                                    style={archiveStyles.secondaryBtn}
                                    disabled={safePage <= 1}
                                    onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                >
                                    <Text style={archiveStyles.secondaryBtnText}>← Anterior</Text>
                                </TouchableOpacity>
                                <Text style={{ fontSize: 12, fontWeight: '800', color: '#171411' }}>
                                    Página {safePage} de {totalPages} ({filteredSortedEntries.length} piezas)
                                </Text>
                                <TouchableOpacity
                                    style={archiveStyles.secondaryBtn}
                                    disabled={safePage >= totalPages}
                                    onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                >
                                    <Text style={archiveStyles.secondaryBtnText}>Siguiente →</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>
                )}

                {/* ==============================================================
                    TAB 2: IMPORTACIÓN (MÉTODOS 1, 2 Y 3)
                   ============================================================== */}
                {mainTab === 'import' && (
                    <BrandArchiveImportHub
                        existingEntries={entries}
                        periods={periods}
                        onImportCompleted={async (msg) => {
                            await refreshArchive();
                            setBannerMsg(msg);
                            setMainTab('timeline');
                        }}
                        onGoToComplementary={() => setMainTab('complementary')}
                    />
                )}

                {/* ==============================================================
                    TAB 3: RECUPERACIÓN COMPLEMENTARIA Y VACÍOS
                   ============================================================== */}
                {mainTab === 'complementary' && (
                    <BrandArchiveComplementaryPanel
                        entries={entries}
                        periods={periods}
                        onOpenEntry={(entry) => setSelectedEntry(entry)}
                        onGoToImporter={() => setMainTab('import')}
                    />
                )}

                {/* ==============================================================
                    TAB 4: PERÍODOS CONFIGURABLES, LOTES Y PREPARACIÓN FUTURA
                   ============================================================== */}
                {mainTab === 'config' && (
                    <View style={{ gap: 16 }}>
                        <View style={archiveStyles.card}>
                            <Text style={archiveStyles.sectionEyebrow}>
                                RANGOS HISTÓRICOS PARAMETRIZABLES
                            </Text>
                            <Text style={archiveStyles.sectionTitle}>
                                Configurar Períodos y Etapas de Trayectoria
                            </Text>
                            <View style={archiveStyles.chipsWrap}>
                                {periods.map((p) => (
                                    <View key={p.id} style={archiveStyles.chip}>
                                        <Text style={archiveStyles.chipText}>
                                            {p.label} ({p.start_year ?? '...'}–{p.end_year ?? '...'})
                                        </Text>
                                    </View>
                                ))}
                            </View>

                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                                <TextInput
                                    style={[archiveStyles.input, { flex: 2, minWidth: 200 }]}
                                    value={newPeriodLabel}
                                    onChangeText={setNewPeriodLabel}
                                    placeholder="Nombre de etapa (ej. Debut Internacional 2026–2027)"
                                    placeholderTextColor="#8B7E6F"
                                />
                                <TextInput
                                    style={[archiveStyles.input, { width: 110 }]}
                                    value={newPeriodStart}
                                    onChangeText={setNewPeriodStart}
                                    placeholder="Año inicio"
                                    keyboardType="numeric"
                                />
                                <TextInput
                                    style={[archiveStyles.input, { width: 110 }]}
                                    value={newPeriodEnd}
                                    onChangeText={setNewPeriodEnd}
                                    placeholder="Año fin"
                                    keyboardType="numeric"
                                />
                            </View>
                            <TextInput
                                style={archiveStyles.input}
                                value={newPeriodDesc}
                                onChangeText={setNewPeriodDesc}
                                placeholder="Descripción breve de esta etapa creativa"
                                placeholderTextColor="#8B7E6F"
                            />
                            <TouchableOpacity
                                style={archiveStyles.primaryBtn}
                                onPress={handleAddConfigurablePeriod}
                            >
                                <Text style={archiveStyles.primaryBtnText}>
                                    + Agregar Período Configurable
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {/* Integración editorial futura (sin autopublicación ni cambios a M11/M13) */}
                        <View style={archiveStyles.card}>
                            <Text style={archiveStyles.sectionEyebrow}>
                                PREPARACIÓN EDITORIAL (SIN AUTOPUBLICACIÓN)
                            </Text>
                            <Text style={archiveStyles.sectionTitle}>
                                Integración Futura con Atelier Digital
                            </Text>
                            <Text style={archiveStyles.sectionSub}>
                                Las fichas marcadas como &ldquo;Listo para Portafolio / Journal&rdquo; quedan preparadas para reutilizarse en Portafolio de la diseñadora, The Journal, presentación de colecciones y línea histórica de la marca previa confirmación manual.
                            </Text>
                            <Text style={archiveStyles.sectionSub}>
                                • Visibles en Web (/legado · Validado + Portafolio): {stats.publishableWeb} · Marcados en portafolio: {stats.markedPortfolio} · En borrador/revisión: {entries.length - stats.markedPortfolio}
                            </Text>
                        </View>

                        {/* Bitácora de lotes de importación */}
                        <View style={archiveStyles.card}>
                            <Text style={archiveStyles.sectionEyebrow}>
                                TRAZABILIDAD DE IMPORTACIONES ({batches.length})
                            </Text>
                            <Text style={archiveStyles.sectionTitle}>
                                Bitácora de Lotes Ejecutados
                            </Text>
                            {batches.length === 0 ? (
                                <Text style={archiveStyles.sectionSub}>
                                    Aún no se han ejecutado lotes de importación.
                                </Text>
                            ) : (
                                batches.map((b) => (
                                    <View
                                        key={b.id}
                                        style={{
                                            padding: 10,
                                            borderRadius: 8,
                                            backgroundColor: '#FAF6EE',
                                            borderWidth: 1,
                                            borderColor: '#E4D8C4',
                                        }}
                                    >
                                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#171411' }}>
                                            {b.source_label} {b.file_name ? `(${b.file_name})` : ''}
                                        </Text>
                                        <Text style={{ fontSize: 11, color: '#6E6254' }}>
                                            {b.created_at.slice(0, 16).replace('T', ' ')} · Detectados: {b.total_detected} · Importados: {b.imported_count} · Duplicados omitidos: {b.duplicates_skipped}
                                        </Text>
                                    </View>
                                ))
                            )}
                        </View>
                    </View>
                )}
            </ScrollView>

            <BrandArchiveDetailModal
                key={selectedEntry?.id || 'closed'}
                entry={selectedEntry}
                allEntries={entries}
                periods={periods}
                onClose={() => setSelectedEntry(null)}
                onSaveChanges={handleSaveEntryChanges}
                onRunAiAnalysis={handleRunAiAnalysis}
                onApplyAiDecision={handleApplyAiDecision}
                onCreateJournalDraft={handleCreateJournalDraft}
                onOpenJournalStudio={handleOpenJournalStudio}
                onDeleteEntry={handleDeleteSingleEntry}
            />
        </View>
    );
};

const screenLocal = StyleSheet.create({
    searchRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    filterLabel: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#7A6B5A',
    },
    timelineGroup: {
        gap: 12,
    },
    yearHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: 1,
        borderBottomColor: '#DECBA8',
        paddingBottom: 8,
    },
    yearBadge: {
        backgroundColor: '#171411',
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#C8A870',
    },
    yearBadgeText: {
        fontSize: 14,
        fontWeight: '800',
        color: '#FBF8F3',
    },
    yearCount: {
        fontSize: 12,
        fontWeight: '700',
        color: '#8D6A35',
    },
    paginationBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        backgroundColor: '#FFFDF9',
        borderWidth: 1,
        borderColor: '#E0D4BF',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    batchBar: {
        backgroundColor: '#171411',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#C8A870',
        padding: 14,
        gap: 10,
    },
    batchTopRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    batchTitle: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#C8A870',
    },
    batchGroupLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#D5C7B2',
    },
    batchGhostBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: '#4E4132',
        backgroundColor: '#251F19',
    },
    batchGhostBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    batchGoldBtn: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 7,
        backgroundColor: '#C8A870',
    },
    batchGoldBtnText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#171411',
    },
    batchDangerBtn: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: '#B84A55',
        backgroundColor: '#471B20',
    },
    batchDangerBtnText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#FFD6DA',
    },
    batchDangerConfirmBtn: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 7,
        backgroundColor: '#B82534',
    },
    cardSelectCheck: {
        width: 26,
        height: 26,
        borderRadius: 6,
        backgroundColor: 'rgba(23, 20, 17, 0.72)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.45)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardSelectCheckActive: {
        backgroundColor: '#C8A870',
        borderColor: '#C8A870',
    },
});
