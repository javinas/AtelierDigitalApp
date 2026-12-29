// ==============================================================================
// ATELIER DIGITAL — MODAL DE DETALLE, CURADURÍA Y EDICIÓN DEL ARCHIVO HISTÓRICO
// Archivo: src/components/brandArchive/BrandArchiveDetailModal.tsx
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
    BrandArchiveEntry,
    BrandArchivePeriod,
    BrandArchivePublicationStatus,
    BrandArchiveReviewStatus,
} from '../../types/brandArchive';
import { typography } from '../../theme/typography';
import { computeBytesSha256, detectMediaMimeFromFilename } from '../../utils/brandArchiveParsers';
import { archiveStyles } from './brandArchiveStyles';

interface BrandArchiveDetailModalProps {
    entry: BrandArchiveEntry | null;
    allEntries: BrandArchiveEntry[];
    periods: BrandArchivePeriod[];
    onClose: () => void;
    onSaveChanges: (payload: {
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
    }) => Promise<void>;
    onRunAiAnalysis: (entry: BrandArchiveEntry) => Promise<void>;
    onApplyAiDecision: (
        entry: BrandArchiveEntry,
        decision: 'accepted' | 'rejected' | 'edited'
    ) => Promise<void>;
    onCreateJournalDraft?: (entry: BrandArchiveEntry) => Promise<void>;
    onOpenJournalStudio?: () => void;
    onDeleteEntry?: (entry: BrandArchiveEntry) => Promise<void>;
}

const REVIEW_OPTIONS: { value: BrandArchiveReviewStatus; label: string }[] = [
    { value: 'pending_review', label: 'Pendiente revisión' },
    { value: 'in_review', label: 'En revisión' },
    { value: 'validated', label: 'Validado' },
    { value: 'needs_correction', label: 'Requiere corrección' },
];

const PUBLICATION_OPTIONS: { value: BrandArchivePublicationStatus; label: string }[] = [
    { value: 'draft', label: 'Borrador interno' },
    { value: 'ready_for_portfolio', label: 'Listo para Portafolio / Journal' },
    { value: 'published_internal', label: 'Confirmado en Archivo' },
    { value: 'archived', label: 'Archivado' },
];

export const BrandArchiveDetailModal: React.FC<BrandArchiveDetailModalProps> = ({
    entry,
    allEntries,
    onClose,
    onSaveChanges,
    onRunAiAnalysis,
    onApplyAiDecision,
    onCreateJournalDraft,
    onOpenJournalStudio,
    onDeleteEntry,
}) => {
    const { width } = useWindowDimensions();
    const isWideModal = width >= 900;
    const [activeTab, setActiveTab] = useState<'curation' | 'status' | 'links'>('curation');
    const [creatingJournalDraft, setCreatingJournalDraft] = useState(false);
    const [activeSlide, setActiveSlide] = useState(0);
    const [title, setTitle] = useState(entry?.title || '');
    const [collectionName, setCollectionName] = useState(entry?.collection_name || '');
    const [designName, setDesignName] = useState(entry?.design_name || '');
    const [concept, setConcept] = useState(entry?.concept || '');
    const [category, setCategory] = useState(entry?.category || '');
    const [tagsInput, setTagsInput] = useState((entry?.tags || []).join(', '));
    const [colorsInput, setColorsInput] = useState((entry?.color_palette || []).join(', '));
    const [silhouetteNotes, setSilhouetteNotes] = useState(entry?.silhouette_notes || '');
    const [editorialDescription, setEditorialDescription] = useState(
        entry?.editorial_description || ''
    );
    const [dateIso, setDateIso] = useState(
        entry?.original_published_at ? entry.original_published_at.slice(0, 10) : ''
    );
    const [archiveYear, setArchiveYear] = useState(
        entry?.archive_year ? String(entry.archive_year) : ''
    );
    const [approxPeriod, setApproxPeriod] = useState(entry?.approximate_period_label || '');
    const [instagramUrl, setInstagramUrl] = useState(entry?.instagram_url || '');
    const [websiteUrl, setWebsiteUrl] = useState(entry?.website_or_journal_url || '');
    const [reviewStatus, setReviewStatus] = useState<BrandArchiveReviewStatus>(
        entry?.review_status || 'pending_review'
    );
    const [publicationStatus, setPublicationStatus] = useState<BrandArchivePublicationStatus>(
        entry?.publication_status || 'draft'
    );
    const [linkedIds, setLinkedIds] = useState<string[]>(entry?.linked_archive_entry_ids || []);
    const [pendingMedia, setPendingMedia] = useState<
        {
            fileName: string;
            mimeType: string;
            bytes: Uint8Array;
            mediaType: 'image' | 'video';
            previewDataUrl?: string | null;
        }[]
    >([]);
    const [saving, setSaving] = useState(false);
    const [aiLoading, setAiLoading] = useState(false);
    const [aiApplying, setAiApplying] = useState(false);
    const [aiAppliedBanner, setAiAppliedBanner] = useState<string | null>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);

    // Sincronizar campos editables cuando el registro padre se actualiza (ej. al aceptar propuesta IA)
    useEffect(() => {
        if (!entry) return;
        let cancelled = false;
        Promise.resolve().then(() => {
            if (cancelled) return;
            setTitle(entry.title || '');
            setCollectionName(entry.collection_name || '');
            setDesignName(entry.design_name || '');
            setConcept(entry.concept || '');
            setCategory(entry.category || '');
            setTagsInput((entry.tags || []).join(', '));
            setColorsInput((entry.color_palette || []).join(', '));
            setSilhouetteNotes(entry.silhouette_notes || '');
            setEditorialDescription(entry.editorial_description || '');
            setDateIso(entry.original_published_at ? entry.original_published_at.slice(0, 10) : '');
            setArchiveYear(entry.archive_year ? String(entry.archive_year) : '');
            setApproxPeriod(entry.approximate_period_label || '');
            setInstagramUrl(entry.instagram_url || '');
            setWebsiteUrl(entry.website_or_journal_url || '');
            setReviewStatus(entry.review_status || 'pending_review');
            setPublicationStatus(entry.publication_status || 'draft');
            setLinkedIds(entry.linked_archive_entry_ids || []);
        });
        return () => {
            cancelled = true;
        };
    }, [entry]);

    if (!entry) return null;

    const currentMedia = entry.media[activeSlide] || entry.media[0] || null;
    const otherEntries = allEntries.filter((e) => e.id !== entry.id).slice(0, 20);

    const handlePickExtraImage = async () => {
        try {
            const res = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsMultipleSelection: true,
                base64: true,
                quality: 0.78,
            });
            if (res.canceled || !res.assets) return;

            const additions: typeof pendingMedia = [];
            for (const asset of res.assets) {
                const name = asset.fileName || `archivo-${Date.now()}.jpg`;
                const mime = detectMediaMimeFromFilename(name).mimeType;
                let bytes = new Uint8Array();
                if (asset.base64) {
                    const binStr = atob(asset.base64);
                    bytes = new Uint8Array(binStr.length);
                    for (let i = 0; i < binStr.length; i += 1) {
                        bytes[i] = binStr.charCodeAt(i);
                    }
                } else {
                    const fallback = await computeBytesSha256(
                        new TextEncoder().encode(`${name}:${asset.uri}`)
                    );
                    bytes = new TextEncoder().encode(fallback);
                }
                additions.push({
                    fileName: name,
                    mimeType: mime,
                    bytes,
                    mediaType: 'image',
                    previewDataUrl: asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri,
                });
            }
            setPendingMedia((prev) => [...prev, ...additions]);
        } catch {
            // ignorar cancelación
        }
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const parsedYear = archiveYear.trim() ? Number(archiveYear.trim()) : null;
            const parsedIso =
                dateIso.trim().length >= 10
                    ? `${dateIso.trim().slice(0, 10)}T12:00:00.000Z`
                    : null;

            await onSaveChanges({
                entryId: entry.id,
                title: title.trim() || entry.title,
                collectionName: collectionName.trim() || null,
                designName: designName.trim() || null,
                concept: concept.trim() || null,
                category: category.trim() || null,
                tags: tagsInput
                    .split(',')
                    .map((t) => t.trim().toLowerCase())
                    .filter(Boolean),
                colorPalette: colorsInput
                    .split(',')
                    .map((c) => c.trim())
                    .filter(Boolean),
                silhouetteNotes: silhouetteNotes.trim() || null,
                editorialDescription: editorialDescription.trim() || null,
                originalPublishedAt: parsedIso,
                approximatePeriodLabel: approxPeriod.trim() || null,
                archiveYear: parsedYear && Number.isFinite(parsedYear) ? parsedYear : null,
                instagramUrl: instagramUrl.trim() || null,
                websiteOrJournalUrl: websiteUrl.trim() || null,
                reviewStatus,
                publicationStatus,
                linkedArchiveEntryIds: linkedIds,
                newMediaFiles: pendingMedia,
            });
            onClose();
        } finally {
            setSaving(false);
        }
    };

    const toggleLinkedEntry = (targetId: string) => {
        setLinkedIds((prev) =>
            prev.includes(targetId) ? prev.filter((id) => id !== targetId) : [...prev, targetId]
        );
    };

    const handleTriggerAi = async () => {
        setAiLoading(true);
        setAiAppliedBanner(null);
        try {
            await onRunAiAnalysis(entry);
        } finally {
            setAiLoading(false);
        }
    };

    const handleDecisionClick = async (decision: 'accepted' | 'rejected') => {
        setAiApplying(true);
        setAiAppliedBanner(null);
        try {
            await onApplyAiDecision(entry, decision);
            if (decision === 'accepted') {
                setAiAppliedBanner(
                    '✓ Propuesta aplicada y guardada en las 3 pestañas (Curaduría & Diseño, Estado → En revisión y Enlaces relacionados). Puedes afinar cualquier campo y guardar de nuevo.'
                );
            } else {
                setAiAppliedBanner('Sugerencia marcada como descartada.');
            }
        } finally {
            setAiApplying(false);
        }
    };

    return (
        <Modal visible={Boolean(entry)} animationType="fade" transparent>
            <View style={modalStyles.overlay}>
                <View style={[modalStyles.container, { maxWidth: isWideModal ? 1140 : 840 }]}>
                    <View style={modalStyles.header}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                            <Text style={modalStyles.eyebrow}>
                                ARCHIVO HISTÓRICO · TRAZABILIDAD ({entry.source_label || entry.source_method})
                            </Text>
                            <Text style={modalStyles.title} numberOfLines={2}>
                                {entry.title}
                            </Text>
                        </View>
                        <TouchableOpacity style={modalStyles.closeBtn} onPress={onClose}>
                            <Text style={modalStyles.closeText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={[modalStyles.splitWrap, isWideModal && modalStyles.splitWrapWide]}>
                    <ScrollView
                        style={[modalStyles.body, isWideModal && modalStyles.leftColScroll]}
                        contentContainerStyle={modalStyles.bodyContent}
                    >
                        {/* Visor de Carrusel / Multimedia */}
                        <View style={modalStyles.galleryBox}>
                            {currentMedia?.media_type === 'video' &&
                            currentMedia?.public_url &&
                            Platform.OS === 'web' ? (
                                React.createElement('video', {
                                    src: currentMedia.public_url,
                                    controls: true,
                                    playsInline: true,
                                    style: {
                                        width: '100%',
                                        height: 280,
                                        borderRadius: 10,
                                        backgroundColor: '#000',
                                    },
                                })
                            ) : currentMedia?.media_type === 'video' && currentMedia?.public_url ? (
                                <View style={modalStyles.emptyMedia}>
                                    <Text style={{ fontSize: 30 }}>🎬</Text>
                                    <Text style={modalStyles.emptyMediaText}>
                                        Video / Reel archivado ({currentMedia.original_filename || 'MP4'})
                                    </Text>
                                </View>
                            ) : currentMedia?.public_url ? (
                                <Image
                                    source={{ uri: currentMedia.public_url }}
                                    style={modalStyles.heroImage}
                                    resizeMode="contain"
                                />
                            ) : (
                                <View style={modalStyles.emptyMedia}>
                                    <Text style={{ fontSize: 28 }}>🖼️</Text>
                                    <Text style={modalStyles.emptyMediaText}>
                                        Sin fotografía vinculada aún (pendiente de recuperación complementaria)
                                    </Text>
                                </View>
                            )}

                            {entry.media.length > 1 && (
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={modalStyles.thumbsRow}
                                >
                                    {entry.media.map((m, idx) => (
                                        <TouchableOpacity
                                            key={m.id}
                                            style={[
                                                modalStyles.thumbBtn,
                                                idx === activeSlide && modalStyles.thumbBtnActive,
                                            ]}
                                            onPress={() => setActiveSlide(idx)}
                                        >
                                            {m.media_type === 'video' ? (
                                                <Text style={{ fontSize: 16 }}>🎬</Text>
                                            ) : m.public_url ? (
                                                <Image
                                                    source={{ uri: m.public_url }}
                                                    style={modalStyles.thumbImg}
                                                    resizeMode="cover"
                                                />
                                            ) : (
                                                <Text style={{ fontSize: 10, color: '#FFF' }}>
                                                    #{idx + 1}
                                                </Text>
                                            )}
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            )}

                            <View style={modalStyles.mediaToolbar}>
                                <Text style={modalStyles.mediaMetaText}>
                                    {entry.media.length} archivo(s) archivados ·{' '}
                                    {pendingMedia.length > 0
                                        ? `+ ${pendingMedia.length} por adjuntar`
                                        : 'Integridad verificada'}
                                </Text>
                                <TouchableOpacity
                                    style={archiveStyles.secondaryBtn}
                                    onPress={handlePickExtraImage}
                                >
                                    <Text style={archiveStyles.secondaryBtnText}>
                                        + Adjuntar Fotografía
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        {/* Texto Original Protegido vs Sugerencias IA */}
                        <View style={modalStyles.originalBox}>
                            <Text style={modalStyles.originalLabel}>
                                📜 TEXTO / CAPTION ORIGINAL DE LA FUENTE (INMUTABLE · NO SOBRESCRIBIBLE)
                            </Text>
                            <Text style={modalStyles.originalText}>
                                {entry.original_caption ||
                                    'Sin caption original registrado en esta fuente.'}
                            </Text>
                        </View>

                        {/* Asistencia IA para este registro */}
                        <View style={modalStyles.aiBox}>
                            <View style={modalStyles.aiHeader}>
                                <View style={{ flex: 1 }}>
                                    <Text style={modalStyles.aiEyebrow}>✦ ASISTENCIA IA DE CURADURÍA</Text>
                                    <Text style={modalStyles.aiSub}>
                                        Propone categoría, concepto, colores y colección sin inventar fechas ni sobrescribir el caption original.
                                    </Text>
                                </View>
                                <TouchableOpacity
                                    style={archiveStyles.goldBtn}
                                    onPress={handleTriggerAi}
                                    disabled={aiLoading}
                                >
                                    {aiLoading ? (
                                        <ActivityIndicator size="small" color="#171411" />
                                    ) : (
                                        <Text style={archiveStyles.goldBtnText}>
                                            ✨ Analizar con IA
                                        </Text>
                                    )}
                                </TouchableOpacity>
                            </View>

                            {entry.ai_suggestions && (
                                <View style={modalStyles.aiProposal}>
                                    <Text style={modalStyles.aiField}>
                                        Título sugerido: {entry.ai_suggestions.suggested_title || '—'}
                                        {entry.ai_suggestions.suggested_design_name
                                            ? ` · Diseño: ${entry.ai_suggestions.suggested_design_name}`
                                            : ''}
                                    </Text>
                                    <Text style={modalStyles.aiField}>
                                        Categoría: {entry.ai_suggestions.suggested_category || '—'} · Silueta:{' '}
                                        {entry.ai_suggestions.suggested_silhouette || '—'}
                                    </Text>
                                    <Text style={modalStyles.aiField}>
                                        Colección: {entry.ai_suggestions.suggested_collection || 'Sin evidencia'} ·
                                        Colores: {(entry.ai_suggestions.suggested_colors || []).join(', ') || '—'}
                                    </Text>
                                    <Text style={modalStyles.aiField}>
                                        Concepto: {entry.ai_suggestions.suggested_concept || '—'}
                                    </Text>
                                    {entry.ai_suggestions.suggested_editorial_description ? (
                                        <Text style={modalStyles.aiField}>
                                            Descripción editorial: {entry.ai_suggestions.suggested_editorial_description}
                                        </Text>
                                    ) : null}
                                    {(entry.ai_suggestions.suggested_tags?.length || 0) > 0 ? (
                                        <Text style={modalStyles.aiField}>
                                            Etiquetas: {entry.ai_suggestions.suggested_tags?.join(', ')}
                                        </Text>
                                    ) : null}
                                    {(entry.ai_suggestions.related_entry_ids?.length || 0) > 0 ? (
                                        <Text style={modalStyles.aiField}>
                                            Relaciones detectadas: {entry.ai_suggestions.related_entry_ids?.length} pieza(s) del mismo año/colección
                                        </Text>
                                    ) : null}
                                    {entry.ai_suggestions.rationale ? (
                                        <Text style={modalStyles.aiField}>
                                            Evidencia / nota IA: {entry.ai_suggestions.rationale}
                                        </Text>
                                    ) : null}
                                    <Text style={modalStyles.aiField}>
                                        Estado sugerencia: {entry.ai_suggestions.review_state.toUpperCase()} ({entry.ai_suggestions.provider || 'Atelier IA'})
                                    </Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                                        <TouchableOpacity
                                            style={archiveStyles.primaryBtn}
                                            onPress={() => handleDecisionClick('accepted')}
                                            disabled={aiApplying || aiLoading}
                                        >
                                            {aiApplying ? (
                                                <ActivityIndicator size="small" color="#FBF8F3" />
                                            ) : (
                                                <Text style={archiveStyles.primaryBtnText}>
                                                    ✓ Aceptar y llenar las 3 pestañas
                                                </Text>
                                            )}
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={archiveStyles.secondaryBtn}
                                            onPress={() => handleDecisionClick('rejected')}
                                            disabled={aiApplying || aiLoading}
                                        >
                                            <Text style={archiveStyles.secondaryBtnText}>
                                                Descartar sugerencia
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                    {aiAppliedBanner && (
                                        <View
                                            style={{
                                                marginTop: 8,
                                                padding: 8,
                                                borderRadius: 8,
                                                backgroundColor: 'rgba(200, 168, 112, 0.18)',
                                                borderWidth: 1,
                                                borderColor: '#C8A870',
                                            }}
                                        >
                                            <Text style={{ fontSize: 11.5, color: '#F5E7CE', fontWeight: '600', lineHeight: 16 }}>
                                                {aiAppliedBanner}
                                            </Text>
                                        </View>
                                    )}
                                </View>
                            )}
                        </View>

                        {/* Formulario Editable de Curaduría (en columna derecha en PC/Portátil) */}
                        {isWideModal ? null : (
                            <View style={modalStyles.tabRow}>
                                {(
                                    [
                                        ['curation', '1. Curaduría & Diseño'],
                                        ['status', '2. Estado & Portafolio'],
                                        ['links', `3. Enlaces & Relación${linkedIds.length > 0 ? ` (${linkedIds.length})` : ''}`],
                                    ] as const
                                ).map(([tabKey, tabLabel]) => (
                                    <TouchableOpacity
                                        key={tabKey}
                                        style={[
                                            modalStyles.tabBtn,
                                            activeTab === tabKey && modalStyles.tabBtnActive,
                                        ]}
                                        onPress={() => setActiveTab(tabKey)}
                                    >
                                        <Text
                                            style={[
                                                modalStyles.tabBtnText,
                                                activeTab === tabKey && modalStyles.tabBtnTextActive,
                                            ]}
                                        >
                                            {tabLabel}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                    </ScrollView>

                    <ScrollView
                        style={[modalStyles.body, isWideModal && modalStyles.rightColScroll]}
                        contentContainerStyle={modalStyles.bodyContent}
                    >
                        {isWideModal && (
                            <View style={modalStyles.tabRow}>
                                {(
                                    [
                                        ['curation', '1. Curaduría & Diseño'],
                                        ['status', '2. Estado & Portafolio'],
                                        ['links', `3. Enlaces & Relación${linkedIds.length > 0 ? ` (${linkedIds.length})` : ''}`],
                                    ] as const
                                ).map(([tabKey, tabLabel]) => (
                                    <TouchableOpacity
                                        key={tabKey}
                                        style={[
                                            modalStyles.tabBtn,
                                            activeTab === tabKey && modalStyles.tabBtnActive,
                                        ]}
                                        onPress={() => setActiveTab(tabKey)}
                                    >
                                        <Text
                                            style={[
                                                modalStyles.tabBtnText,
                                                activeTab === tabKey && modalStyles.tabBtnTextActive,
                                            ]}
                                        >
                                            {tabLabel}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}

                        <View style={archiveStyles.card}>
                            <Text style={archiveStyles.sectionEyebrow}>
                                CURADURÍA & CLASIFICACIÓN MANUAL
                            </Text>

                            {activeTab === 'curation' && (
                            <>
                            <Text style={modalStyles.fieldLabel}>Título histórico / de pieza</Text>
                            <TextInput style={archiveStyles.input} value={title} onChangeText={setTitle} />

                            <View style={modalStyles.twoCol}>
                                <View style={modalStyles.col}>
                                    <Text style={modalStyles.fieldLabel}>Fecha exacta (YYYY-MM-DD)</Text>
                                    <TextInput
                                        style={archiveStyles.input}
                                        value={dateIso}
                                        onChangeText={setDateIso}
                                        placeholder="Opcional si se desconoce"
                                    />
                                </View>
                                <View style={modalStyles.col}>
                                    <Text style={modalStyles.fieldLabel}>Año</Text>
                                    <TextInput
                                        style={archiveStyles.input}
                                        value={archiveYear}
                                        onChangeText={setArchiveYear}
                                        keyboardType="numeric"
                                        placeholder="Ej. 2019"
                                    />
                                </View>
                            </View>

                            <Text style={modalStyles.fieldLabel}>Período aproximado / época (si no hay fecha exacta)</Text>
                            <TextInput
                                style={archiveStyles.input}
                                value={approxPeriod}
                                onChangeText={setApproxPeriod}
                                placeholder="Ej. Etapa inicial 2016–2017 · Carnaval de Barranquilla"
                            />

                            <View style={modalStyles.twoCol}>
                                <View style={modalStyles.col}>
                                    <Text style={modalStyles.fieldLabel}>Colección</Text>
                                    <TextInput
                                        style={archiveStyles.input}
                                        value={collectionName}
                                        onChangeText={setCollectionName}
                                        placeholder="Ej. Barranquilla: Alma del Caribe"
                                    />
                                </View>
                                <View style={modalStyles.col}>
                                    <Text style={modalStyles.fieldLabel}>Categoría</Text>
                                    <TextInput
                                        style={archiveStyles.input}
                                        value={category}
                                        onChangeText={setCategory}
                                        placeholder="Alta Costura / Novias / Gala / Carnaval..."
                                    />
                                </View>
                            </View>

                            <View style={modalStyles.twoCol}>
                                <View style={modalStyles.col}>
                                    <Text style={modalStyles.fieldLabel}>Nombre del diseño</Text>
                                    <TextInput
                                        style={archiveStyles.input}
                                        value={designName}
                                        onChangeText={setDesignName}
                                    />
                                </View>
                                <View style={modalStyles.col}>
                                    <Text style={modalStyles.fieldLabel}>Colores (separados por coma)</Text>
                                    <TextInput
                                        style={archiveStyles.input}
                                        value={colorsInput}
                                        onChangeText={setColorsInput}
                                    />
                                </View>
                            </View>

                            <Text style={modalStyles.fieldLabel}>Concepto & Silueta</Text>
                            <TextInput
                                style={archiveStyles.input}
                                value={concept}
                                onChangeText={setConcept}
                                placeholder="Concepto creativo..."
                            />
                            <TextInput
                                style={archiveStyles.input}
                                value={silhouetteNotes}
                                onChangeText={setSilhouetteNotes}
                                placeholder="Notas de silueta y patronaje..."
                            />

                            <Text style={modalStyles.fieldLabel}>Descripción Editorial (curada por Katherine / Atelier)</Text>
                            <TextInput
                                style={[archiveStyles.input, archiveStyles.textArea]}
                                multiline
                                value={editorialDescription}
                                onChangeText={setEditorialDescription}
                                placeholder="Narrativa histórica para Portafolio, The Journal o Línea de Tiempo..."
                            />

                            <Text style={modalStyles.fieldLabel}>Etiquetas (separadas por coma)</Text>
                            <TextInput
                                style={archiveStyles.input}
                                value={tagsInput}
                                onChangeText={setTagsInput}
                            />
                            </>
                            )}

                            {activeTab === 'links' && (
                            <>
                            <View style={modalStyles.twoCol}>
                                <View style={modalStyles.col}>
                                    <Text style={modalStyles.fieldLabel}>URL original Instagram</Text>
                                    <TextInput
                                        style={archiveStyles.input}
                                        value={instagramUrl}
                                        onChangeText={setInstagramUrl}
                                        placeholder="https://www.instagram.com/p/..."
                                    />
                                </View>
                                <View style={modalStyles.col}>
                                    <Text style={modalStyles.fieldLabel}>URL Website / The Journal</Text>
                                    <TextInput
                                        style={archiveStyles.input}
                                        value={websiteUrl}
                                        onChangeText={setWebsiteUrl}
                                        placeholder="https://www.bykatherinecarroll.com/..."
                                    />
                                </View>
                            </View>
                            {onCreateJournalDraft && (
                                <View style={modalStyles.journalPromoCard}>
                                    <Text style={modalStyles.fieldLabel}>
                                        PROMOCIÓN A THE JOURNAL (SIEMPRE BORRADOR)
                                    </Text>
                                    <Text style={{ fontSize: 12, color: '#5E5144', lineHeight: 17 }}>
                                        {entry.linked_journal_post_id
                                            ? `Esta pieza ya está vinculada en The Journal (${entry.website_or_journal_url || '/journal'}).`
                                            : 'Crea una noticia en borrador con la curaduría actual sin modificar el caption original. Nunca autopublica.'}
                                    </Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                                        {!entry.linked_journal_post_id ? (
                                            <TouchableOpacity
                                                style={archiveStyles.goldBtn}
                                                disabled={creatingJournalDraft}
                                                onPress={async () => {
                                                    setCreatingJournalDraft(true);
                                                    try {
                                                        await onCreateJournalDraft(entry);
                                                    } finally {
                                                        setCreatingJournalDraft(false);
                                                    }
                                                }}
                                            >
                                                {creatingJournalDraft ? (
                                                    <ActivityIndicator size="small" color="#171411" />
                                                ) : (
                                                    <Text style={archiveStyles.goldBtnText}>
                                                        📰 Crear borrador en The Journal
                                                    </Text>
                                                )}
                                            </TouchableOpacity>
                                        ) : onOpenJournalStudio ? (
                                            <TouchableOpacity
                                                style={archiveStyles.primaryBtn}
                                                onPress={onOpenJournalStudio}
                                            >
                                                <Text style={archiveStyles.primaryBtnText}>
                                                    ✓ Abrir The Journal Studio →
                                                </Text>
                                            </TouchableOpacity>
                                        ) : null}
                                    </View>
                                </View>
                            )}
                            </>
                            )}

                            {activeTab === 'status' && (
                            <>
                            {onCreateJournalDraft && (
                                <View style={modalStyles.journalPromoCard}>
                                    <Text style={modalStyles.fieldLabel}>
                                        THE JOURNAL · CREAR NOTICIA DESDE ESTA PIEZA
                                    </Text>
                                    <Text style={{ fontSize: 12, color: '#5E5144', lineHeight: 17 }}>
                                        {entry.linked_journal_post_id
                                            ? `Ya existe un borrador/artículo vinculado (${entry.website_or_journal_url || '/journal'}).`
                                            : 'Envía el título, narrativa curada y portada a The Journal como borrador (draft) para traducir al inglés y revisar antes de publicar.'}
                                    </Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                                        {!entry.linked_journal_post_id ? (
                                            <TouchableOpacity
                                                style={archiveStyles.goldBtn}
                                                disabled={creatingJournalDraft}
                                                onPress={async () => {
                                                    setCreatingJournalDraft(true);
                                                    try {
                                                        await onCreateJournalDraft(entry);
                                                    } finally {
                                                        setCreatingJournalDraft(false);
                                                    }
                                                }}
                                            >
                                                {creatingJournalDraft ? (
                                                    <ActivityIndicator size="small" color="#171411" />
                                                ) : (
                                                    <Text style={archiveStyles.goldBtnText}>
                                                        📰 Crear borrador en The Journal
                                                    </Text>
                                                )}
                                            </TouchableOpacity>
                                        ) : onOpenJournalStudio ? (
                                            <TouchableOpacity
                                                style={archiveStyles.primaryBtn}
                                                onPress={onOpenJournalStudio}
                                            >
                                                <Text style={archiveStyles.primaryBtnText}>
                                                    ✓ Abrir The Journal Studio →
                                                </Text>
                                            </TouchableOpacity>
                                        ) : null}
                                    </View>
                                </View>
                            )}
                            <Text style={modalStyles.fieldLabel}>Estado de Revisión</Text>
                            <View style={archiveStyles.chipsWrap}>
                                {REVIEW_OPTIONS.map((opt) => (
                                    <TouchableOpacity
                                        key={opt.value}
                                        style={[
                                            archiveStyles.chip,
                                            reviewStatus === opt.value && archiveStyles.chipActiveDark,
                                        ]}
                                        onPress={() => setReviewStatus(opt.value)}
                                    >
                                        <Text
                                            style={[
                                                archiveStyles.chipText,
                                                reviewStatus === opt.value && archiveStyles.chipTextActive,
                                            ]}
                                        >
                                            {opt.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <Text style={modalStyles.fieldLabel}>
                                Preparación e Integración Futura (nunca autopublica sin confirmación)
                            </Text>
                            <View style={archiveStyles.chipsWrap}>
                                {PUBLICATION_OPTIONS.map((opt) => (
                                    <TouchableOpacity
                                        key={opt.value}
                                        style={[
                                            archiveStyles.chip,
                                            publicationStatus === opt.value && archiveStyles.chipActiveGold,
                                        ]}
                                        onPress={() => setPublicationStatus(opt.value)}
                                    >
                                        <Text
                                            style={[
                                                archiveStyles.chipText,
                                                publicationStatus === opt.value && archiveStyles.chipTextActive,
                                            ]}
                                        >
                                            {opt.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                            </>
                            )}

                            {activeTab === 'links' && otherEntries.length > 0 && (
                                <View style={{ gap: 6, marginTop: 4 }}>
                                    <Text style={modalStyles.fieldLabel}>
                                        Relacionar fuentes/piezas de una misma creación ({linkedIds.length})
                                    </Text>
                                    <View style={archiveStyles.chipsWrap}>
                                        {otherEntries.map((other) => {
                                            const active = linkedIds.includes(other.id);
                                            return (
                                                <TouchableOpacity
                                                    key={other.id}
                                                    style={[
                                                        archiveStyles.chip,
                                                        active && archiveStyles.chipActiveDark,
                                                    ]}
                                                    onPress={() => toggleLinkedEntry(other.id)}
                                                >
                                                    <Text
                                                        style={[
                                                            archiveStyles.chipText,
                                                            active && archiveStyles.chipTextActive,
                                                        ]}
                                                    >
                                                        {active ? '🔗 ' : ''}{other.title.slice(0, 28)}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                </View>
                            )}
                        </View>
                    </ScrollView>
                    </View>

                    <View style={modalStyles.footer}>
                        {onDeleteEntry && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 'auto' as any }}>
                                {!confirmDelete ? (
                                    <TouchableOpacity
                                        style={modalStyles.deleteBtn}
                                        onPress={() => setConfirmDelete(true)}
                                        disabled={saving || deleting}
                                    >
                                        <Text style={modalStyles.deleteBtnText}>🗑 Eliminar</Text>
                                    </TouchableOpacity>
                                ) : (
                                    <>
                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#9C1C28' }}>
                                            ¿Eliminar definitivamente?
                                        </Text>
                                        <TouchableOpacity
                                            style={modalStyles.deleteConfirmBtn}
                                            disabled={deleting}
                                            onPress={async () => {
                                                setDeleting(true);
                                                try {
                                                    await onDeleteEntry(entry);
                                                } finally {
                                                    setDeleting(false);
                                                    setConfirmDelete(false);
                                                }
                                            }}
                                        >
                                            <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFF' }}>
                                                {deleting ? 'Eliminando...' : 'Sí, eliminar'}
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={archiveStyles.secondaryBtn}
                                            onPress={() => setConfirmDelete(false)}
                                            disabled={deleting}
                                        >
                                            <Text style={archiveStyles.secondaryBtnText}>No</Text>
                                        </TouchableOpacity>
                                    </>
                                )}
                            </View>
                        )}
                        <TouchableOpacity style={archiveStyles.secondaryBtn} onPress={onClose}>
                            <Text style={archiveStyles.secondaryBtnText}>Cancelar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={archiveStyles.primaryBtn}
                            onPress={handleSave}
                            disabled={saving || deleting}
                        >
                            {saving ? (
                                <ActivityIndicator size="small" color="#FBF8F3" />
                            ) : (
                                <Text style={archiveStyles.primaryBtnText}>
                                    💾 Guardar Ficha Histórica
                                </Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const modalStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(17, 14, 11, 0.78)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 12,
    },
    container: {
        width: '100%',
        maxWidth: 860,
        maxHeight: '94%',
        backgroundColor: '#F8F2E9',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.45)',
        overflow: 'hidden',
    },
    header: {
        backgroundColor: '#171411',
        padding: 16,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(200, 168, 112, 0.35)',
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.2,
        color: '#C8A870',
    },
    title: {
        fontFamily: typography.serif,
        fontSize: 20,
        color: '#FBF8F3',
        marginTop: 2,
    },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: 'rgba(255,255,255,0.1)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeText: {
        color: '#F5EFE6',
        fontSize: 15,
        fontWeight: '700',
    },
    body: {
        flexShrink: 1,
    },
    bodyContent: {
        padding: 16,
        gap: 14,
    },
    galleryBox: {
        backgroundColor: '#FFFDF9',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E0D4BF',
        overflow: 'hidden',
    },
    heroImage: {
        width: '100%',
        height: 290,
        backgroundColor: '#171411',
    },
    emptyMedia: {
        height: 160,
        backgroundColor: '#171411',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        gap: 6,
    },
    emptyMediaText: {
        color: '#D5C7B2',
        fontSize: 12,
        textAlign: 'center',
    },
    thumbsRow: {
        padding: 10,
        gap: 8,
        backgroundColor: '#1F1B17',
    },
    thumbBtn: {
        width: 56,
        height: 56,
        borderRadius: 8,
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: 'transparent',
    },
    thumbBtnActive: {
        borderColor: '#C8A870',
    },
    thumbImg: {
        width: '100%',
        height: '100%',
    },
    mediaToolbar: {
        padding: 12,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    mediaMetaText: {
        fontSize: 12,
        color: '#5B4E41',
        fontWeight: '600',
    },
    originalBox: {
        backgroundColor: '#F3EBDD',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#D6C4A7',
        padding: 12,
        gap: 4,
    },
    originalLabel: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.9,
        color: '#6E5125',
    },
    originalText: {
        fontSize: 12,
        color: '#2B231C',
        lineHeight: 18,
    },
    aiBox: {
        backgroundColor: '#171411',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.4)',
        padding: 14,
        gap: 10,
    },
    aiHeader: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    aiEyebrow: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.2,
        color: '#C8A870',
    },
    aiSub: {
        fontSize: 11,
        color: '#D5C7B2',
        marginTop: 2,
    },
    aiProposal: {
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderRadius: 8,
        padding: 12,
        gap: 5,
    },
    aiField: {
        fontSize: 12,
        color: '#F5EFE6',
        lineHeight: 17,
    },
    fieldLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#5B4E41',
        marginTop: 4,
    },
    twoCol: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    col: {
        flex: 1,
        minWidth: Platform.OS === 'web' ? 220 : 180,
        gap: 4,
    },
    footer: {
        backgroundColor: '#FFFDF9',
        borderTopWidth: 1,
        borderTopColor: '#E0D4BF',
        padding: 14,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 10,
    },
    splitWrap: {
        flex: 1,
        minHeight: 0,
    },
    splitWrapWide: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    leftColScroll: {
        flex: 0.95,
        borderRightWidth: 1,
        borderRightColor: '#E5DAC6',
    },
    rightColScroll: {
        flex: 1.15,
    },
    tabRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    tabBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#D6C4A7',
        backgroundColor: '#FFFDF9',
    },
    tabBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    tabBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#4B4035',
    },
    tabBtnTextActive: {
        color: '#F8F2E9',
    },
    deleteBtn: {
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#E5B2B7',
        backgroundColor: '#FDF0F1',
    },
    deleteBtnText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#9C1C28',
    },
    deleteConfirmBtn: {
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: '#9C1C28',
    },
    journalPromoCard: {
        backgroundColor: '#FBF5E8',
        borderWidth: 1,
        borderColor: '#DEC696',
        borderRadius: 10,
        padding: 12,
        gap: 6,
    },
});
