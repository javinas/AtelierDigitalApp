// ==============================================================================
// ATELIER DIGITAL — COMPONENTE: BIBLIOTECA DE RECURSOS DE AUTOR (M04)
// Archivo: src/components/design/DesignLibraryModal.tsx
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import {
    fetchDesignLibrary,
    importLibraryItemToCreation,
} from '../../services/designService';
import {
    DesignLibraryCategory,
    DesignLibraryItem,
    MoodboardItem,
} from '../../types/design';
import {
    CREATION_EDITORIAL_IMAGES,
    DEFAULT_CREATION_IMAGE,
} from '../creations/creationsModel';
import { DesignResourceEditorModal } from './DesignResourceEditorModal';
import { designStyles as styles } from './designStyles';

export interface DesignLibraryModalProps {
    visible: boolean;
    creationId?: string;
    creationName?: string;
    existingLibraryItemIds?: string[];
    onClose: () => void;
    onImportedToMoodboard?: (item: MoodboardItem) => void;
}

type SortMode = 'recent' | 'signature' | 'alpha';

const LIBRARY_CATEGORIES: { id: DesignLibraryCategory | 'all'; label: string }[] = [
    { id: 'all', label: 'Todo el Archivo' },
    { id: 'silhouette', label: '👗 Siluetas' },
    { id: 'neckline', label: '💎 Escotes & Cuellos' },
    { id: 'sleeve', label: '✂ Mangas & Puños' },
    { id: 'fabric_drape', label: '🧶 Caídas Textiles' },
    { id: 'embroidery_finish', label: '✦ Bordados & Acabados' },
    { id: 'historical_archive', label: '🏛 Piezas Insignia' },
];

const SORT_OPTIONS: { id: SortMode; label: string }[] = [
    { id: 'recent', label: 'Recientes' },
    { id: 'signature', label: 'Sello ★' },
    { id: 'alpha', label: 'A–Z' },
];

const NEW_BADGE_WINDOW_MS = 48 * 60 * 60 * 1000;

function parseCreatedAtMs(value?: string | null): number {
    if (!value) return 0;
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? 0 : ms;
}

export const DesignLibraryModal: React.FC<DesignLibraryModalProps> = ({
    visible,
    creationId,
    creationName,
    existingLibraryItemIds = [],
    onClose,
    onImportedToMoodboard,
}) => {
    const { width: windowWidth, height: windowHeight } = useWindowDimensions();
    const isWide = windowWidth >= 760;
    const modalHeight = Math.min(windowHeight * 0.9, 840);

    const [items, setItems] = useState<DesignLibraryItem[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [activeCategory, setActiveCategory] = useState<DesignLibraryCategory | 'all'>('all');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [onlySignature, setOnlySignature] = useState<boolean>(false);
    const [sortMode, setSortMode] = useState<SortMode>('recent');
    const [importingId, setImportingId] = useState<string | null>(null);
    const [editorOpen, setEditorOpen] = useState<boolean>(false);
    const [referenceNowMs, setReferenceNowMs] = useState<number>(() => Date.now());
    const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const loadLibrary = useCallback(async () => {
        setLoading(true);
        const { data, error } = await fetchDesignLibrary({});
        const visualResources = data.filter((d) => d.category !== 'color_palette');
        setItems(visualResources);
        setReferenceNowMs(Date.now());
        if (error) {
            setBanner({
                type: 'error',
                text: `No se pudo sincronizar la biblioteca completa (${error}). Mostrando catálogo disponible.`,
            });
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        let cancelled = false;
        if (!visible) {
            Promise.resolve().then(() => {
                if (cancelled) return;
                setEditorOpen(false);
                setBanner(null);
            });
            return () => {
                cancelled = true;
            };
        }

        Promise.resolve().then(() => {
            if (cancelled) return;
            setBanner(null);
            void loadLibrary();
        });
        return () => {
            cancelled = true;
        };
    }, [visible, loadLibrary]);

    const sortedItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const filtered = items.filter((item) => {
            if (activeCategory !== 'all' && item.category !== activeCategory) return false;
            if (onlySignature && !item.is_signature) return false;
            if (!q) return true;
            return (
                item.title.toLowerCase().includes(q) ||
                item.code.toLowerCase().includes(q) ||
                item.description.toLowerCase().includes(q) ||
                (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
                (item.tags || []).some((t) => t.toLowerCase().includes(q))
            );
        });

        const copy = [...filtered];
        copy.sort((a, b) => {
            if (sortMode === 'alpha') {
                return a.title.localeCompare(b.title, 'es', { sensitivity: 'base' });
            }
            if (sortMode === 'signature') {
                if (a.is_signature !== b.is_signature) {
                    return a.is_signature ? -1 : 1;
                }
            }
            const timeDiff = parseCreatedAtMs(b.created_at) - parseCreatedAtMs(a.created_at);
            if (timeDiff !== 0) return timeDiff;
            return a.title.localeCompare(b.title, 'es', { sensitivity: 'base' });
        });
        return copy;
    }, [items, activeCategory, onlySignature, searchQuery, sortMode]);

    const hasActiveFilters =
        activeCategory !== 'all' || onlySignature || searchQuery.trim().length > 0;

    const handleClearFilters = () => {
        setActiveCategory('all');
        setOnlySignature(false);
        setSearchQuery('');
    };

    const handleImport = async (libItem: DesignLibraryItem) => {
        if (!creationId) return;
        setImportingId(libItem.id);
        setBanner(null);
        const { data, error } = await importLibraryItemToCreation(libItem, creationId);
        setImportingId(null);
        if (error || !data) {
            setBanner({
                type: 'error',
                text: error || 'No fue posible fijar el recurso en el moodboard.',
            });
            return;
        }
        if (onImportedToMoodboard) {
            onImportedToMoodboard(data);
            onClose();
        }
    };

    const handleResourceSaved = (savedItem: DesignLibraryItem) => {
        if (savedItem.category !== 'color_palette') {
            setItems((prev) => [savedItem, ...prev.filter((p) => p.id !== savedItem.id)]);
        }
        setReferenceNowMs(Date.now());
        setActiveCategory('all');
        setOnlySignature(false);
        setSearchQuery('');
        setSortMode('recent');
        setEditorOpen(false);
        setBanner({
            type: 'success',
            text: `Recurso "${savedItem.title}" catalogado y listo para fijar en el Moodboard.`,
        });
    };

    return (
        <>
            <Modal
                visible={visible && !editorOpen}
                transparent
                animationType="fade"
                onRequestClose={onClose}
            >
                <View style={styles.modalOverlay}>
                    <View
                        style={[
                            styles.modalBox,
                            {
                                maxWidth: 960,
                                height: modalHeight,
                                maxHeight: '92%',
                            },
                        ]}
                    >
                        {/* Cabecera */}
                        <View
                            style={[
                                styles.modalHeader,
                                { flexWrap: 'wrap', gap: 10 },
                            ]}
                        >
                            <View style={{ flex: 1, minWidth: 240 }}>
                                <Text style={styles.eyebrowGold}>
                                    ✦ ARCHIVO PERMANENTE DE ALTA COSTURA
                                </Text>
                                <Text style={styles.titleSerif}>
                                    Biblioteca de Diseño & Recursos de Autor
                                </Text>
                                <Text style={styles.subtitleMuted}>
                                    Siluetas maestras, escotes, mangas, bordados Luneville y técnicas
                                    de la Casa Carroll
                                </Text>
                            </View>
                            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                                <TouchableOpacity
                                    style={styles.outlineBtn}
                                    onPress={() => setEditorOpen(true)}
                                >
                                    <Text style={styles.outlineBtnText}>
                                        + Nuevo Recurso de Autor
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    testID="close-library-modal"
                                    style={styles.closeCircleBtn}
                                    onPress={onClose}
                                >
                                    <Text
                                        style={{
                                            fontSize: 13,
                                            fontWeight: '700',
                                            color: '#171411',
                                        }}
                                    >
                                        ✕
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        {/* Banner inline de estado / confirmación */}
                        {banner && (
                            <View
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 10,
                                    paddingHorizontal: 12,
                                    paddingVertical: 9,
                                    borderRadius: 8,
                                    marginBottom: 10,
                                    borderWidth: 1,
                                    backgroundColor:
                                        banner.type === 'success' ? '#F1F7F2' : '#FDF2F2',
                                    borderColor:
                                        banner.type === 'success' ? '#C2DFCA' : '#E7B9B9',
                                }}
                            >
                                <Text
                                    style={{
                                        flex: 1,
                                        fontSize: 12,
                                        fontWeight: '600',
                                        color:
                                            banner.type === 'success' ? '#2F5738' : '#8B2E2E',
                                    }}
                                >
                                    {banner.type === 'success' ? '✓ ' : '⚠ '}
                                    {banner.text}
                                </Text>
                                <TouchableOpacity onPress={() => setBanner(null)}>
                                    <Text
                                        style={{
                                            fontSize: 12,
                                            fontWeight: '700',
                                            color:
                                                banner.type === 'success' ? '#2F5738' : '#8B2E2E',
                                        }}
                                    >
                                        ✕
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        )}

                        {/* Buscador, categorías y barra de ordenamiento */}
                        <View style={{ marginBottom: 10 }}>
                            <TextInput
                                style={[styles.formInput, { marginBottom: 8 }]}
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                                placeholder="🔍 Buscar en la biblioteca por código (SIL-KC), silueta, escote, bordado Luneville, seda..."
                                placeholderTextColor="#8A7E72"
                            />

                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                style={{ marginBottom: 10 }}
                            >
                                <View style={{ flexDirection: 'row', gap: 8 }}>
                                    {LIBRARY_CATEGORIES.map((cat) => {
                                        const active = activeCategory === cat.id;
                                        return (
                                            <TouchableOpacity
                                                key={cat.id}
                                                style={[
                                                    styles.archOptionChip,
                                                    active && styles.archOptionChipActive,
                                                ]}
                                                onPress={() => setActiveCategory(cat.id)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.archOptionChipText,
                                                        active && styles.archOptionChipTextActive,
                                                    ]}
                                                >
                                                    {cat.label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </ScrollView>

                            {/* Barra compacta: contador + ordenamiento + Solo Sello */}
                            <View
                                style={{
                                    flexDirection: 'row',
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 8,
                                    paddingTop: 6,
                                    borderTopWidth: 1,
                                    borderTopColor: '#F2EFE9',
                                }}
                            >
                                <Text style={{ fontSize: 12, fontWeight: '600', color: '#766B62' }}>
                                    Mostrando {sortedItems.length} recursos
                                    {sortedItems.length !== items.length
                                        ? ` (de ${items.length} en archivo)`
                                        : ' · Más recientes primero'}
                                </Text>

                                <View
                                    style={{
                                        flexDirection: 'row',
                                        flexWrap: 'wrap',
                                        alignItems: 'center',
                                        gap: 6,
                                    }}
                                >
                                    {SORT_OPTIONS.map((opt) => {
                                        const active = sortMode === opt.id;
                                        return (
                                            <TouchableOpacity
                                                key={opt.id}
                                                style={[
                                                    styles.archOptionChip,
                                                    { paddingHorizontal: 10, paddingVertical: 5 },
                                                    active && styles.archOptionChipActive,
                                                ]}
                                                onPress={() => setSortMode(opt.id)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.archOptionChipText,
                                                        { fontSize: 11 },
                                                        active && styles.archOptionChipTextActive,
                                                    ]}
                                                >
                                                    {opt.label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}

                                    <TouchableOpacity
                                        style={[
                                            styles.archOptionChip,
                                            {
                                                paddingHorizontal: 10,
                                                paddingVertical: 5,
                                                borderColor: onlySignature ? '#A78350' : '#E2D9CC',
                                                backgroundColor: onlySignature ? '#FAF3E6' : '#FAF8F5',
                                            },
                                        ]}
                                        onPress={() => setOnlySignature((prev) => !prev)}
                                    >
                                        <Text
                                            style={[
                                                styles.archOptionChipText,
                                                {
                                                    fontSize: 11,
                                                    color: onlySignature ? '#8A6A4A' : '#5C5248',
                                                    fontWeight: onlySignature ? '700' : '600',
                                                },
                                            ]}
                                        >
                                            ★ Solo Sello
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>

                        {/* Cuadrícula de Recursos de la Biblioteca */}
                        <ScrollView
                            style={{ flex: 1 }}
                            showsVerticalScrollIndicator={true}
                            contentContainerStyle={{ paddingBottom: 20 }}
                        >
                            {loading ? (
                                <View style={{ padding: 36, alignItems: 'center' }}>
                                    <ActivityIndicator size="small" color="#C5A880" />
                                    <Text style={{ marginTop: 8, color: '#8A7E72', fontSize: 12 }}>
                                        Consultando Biblioteca de Autor...
                                    </Text>
                                </View>
                            ) : sortedItems.length === 0 ? (
                                <View
                                    style={{
                                        padding: 32,
                                        alignItems: 'center',
                                        backgroundColor: '#FAF8F5',
                                        borderRadius: 12,
                                        borderWidth: 1,
                                        borderColor: '#E6D9C8',
                                        marginTop: 8,
                                    }}
                                >
                                    <Text
                                        style={{
                                            fontFamily: 'serif',
                                            fontSize: 16,
                                            fontWeight: '700',
                                            color: '#171411',
                                            marginBottom: 6,
                                        }}
                                    >
                                        Sin recursos coincidentes
                                    </Text>
                                    <Text
                                        style={{
                                            fontSize: 12,
                                            color: '#766B62',
                                            textAlign: 'center',
                                            marginBottom: 14,
                                        }}
                                    >
                                        No hay piezas que coincidan con la búsqueda o filtros actuales.
                                    </Text>
                                    {hasActiveFilters && (
                                        <TouchableOpacity
                                            style={styles.goldBtn}
                                            onPress={handleClearFilters}
                                        >
                                            <Text style={styles.goldBtnText}>Limpiar filtros</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            ) : (
                                <View style={styles.pinboardGrid}>
                                    {sortedItems.map((item) => {
                                        const imgSource = item.image_url
                                            ? { uri: item.image_url }
                                            : (item.image_key &&
                                                  CREATION_EDITORIAL_IMAGES[item.image_key]) ||
                                              DEFAULT_CREATION_IMAGE;

                                        const createdMs = parseCreatedAtMs(item.created_at);
                                        const isRecentNew =
                                            createdMs > 0 &&
                                            referenceNowMs - createdMs <= NEW_BADGE_WINDOW_MS;

                                        const alreadyInMoodboard = existingLibraryItemIds.includes(
                                            item.id
                                        );
                                        const tags = item.tags || [];

                                        return (
                                            <View
                                                key={item.id}
                                                style={[
                                                    styles.pinCard,
                                                    {
                                                        width: isWide ? '48.5%' : '100%',
                                                        flexBasis: undefined,
                                                        minWidth: 0,
                                                        flexGrow: 0,
                                                        justifyContent: 'space-between',
                                                    },
                                                ]}
                                            >
                                                <View>
                                                    <View style={styles.pinImageWrap}>
                                                        <Image
                                                            source={imgSource}
                                                            style={styles.pinImage}
                                                            resizeMode="cover"
                                                        />
                                                        <View style={styles.pinTypeBadge}>
                                                            <Text style={styles.pinTypeBadgeText}>
                                                                {item.code}
                                                            </Text>
                                                        </View>

                                                        <View
                                                            style={{
                                                                position: 'absolute',
                                                                top: 10,
                                                                right: 10,
                                                                flexDirection: 'row',
                                                                gap: 6,
                                                            }}
                                                        >
                                                            {isRecentNew && (
                                                                <View
                                                                    style={{
                                                                        backgroundColor: '#171411',
                                                                        borderWidth: 1,
                                                                        borderColor: '#C5A880',
                                                                        paddingHorizontal: 8,
                                                                        paddingVertical: 3,
                                                                        borderRadius: 6,
                                                                    }}
                                                                >
                                                                    <Text
                                                                        style={{
                                                                            fontSize: 9,
                                                                            fontWeight: '800',
                                                                            color: '#F8F2E9',
                                                                        }}
                                                                    >
                                                                        ✦ NUEVO
                                                                    </Text>
                                                                </View>
                                                            )}
                                                            {item.is_signature && (
                                                                <View
                                                                    style={{
                                                                        backgroundColor: '#C5A880',
                                                                        paddingHorizontal: 8,
                                                                        paddingVertical: 3,
                                                                        borderRadius: 6,
                                                                    }}
                                                                >
                                                                    <Text
                                                                        style={{
                                                                            fontSize: 9,
                                                                            fontWeight: '800',
                                                                            color: '#171411',
                                                                        }}
                                                                    >
                                                                        ✦ SELLO BY KC
                                                                    </Text>
                                                                </View>
                                                            )}
                                                        </View>
                                                    </View>

                                                    <View style={[styles.pinBody, { paddingBottom: 6 }]}>
                                                        <View
                                                            style={{
                                                                flexDirection: 'row',
                                                                justifyContent: 'space-between',
                                                                alignItems: 'flex-start',
                                                                gap: 6,
                                                            }}
                                                        >
                                                            <Text style={[styles.pinTitle, { flex: 1 }]}>
                                                                {item.title}
                                                            </Text>
                                                            {alreadyInMoodboard && (
                                                                <View
                                                                    style={{
                                                                        backgroundColor: '#F1F7F2',
                                                                        borderWidth: 1,
                                                                        borderColor: '#C2DFCA',
                                                                        borderRadius: 6,
                                                                        paddingHorizontal: 7,
                                                                        paddingVertical: 2,
                                                                    }}
                                                                >
                                                                    <Text
                                                                        style={{
                                                                            fontSize: 10,
                                                                            fontWeight: '700',
                                                                            color: '#3D6346',
                                                                        }}
                                                                    >
                                                                        ✓ Ya en este Moodboard
                                                                    </Text>
                                                                </View>
                                                            )}
                                                        </View>

                                                        {item.subtitle && (
                                                            <Text style={styles.pinSubtitle}>
                                                                {item.subtitle}
                                                            </Text>
                                                        )}

                                                        <Text style={styles.pinDescription}>
                                                            {item.description}
                                                        </Text>

                                                        {item.technical_notes && (
                                                            <View
                                                                style={{
                                                                    backgroundColor: '#FAF8F5',
                                                                    borderLeftWidth: 3,
                                                                    borderLeftColor: '#C5A880',
                                                                    padding: 8,
                                                                    borderRadius: 6,
                                                                    marginTop: 8,
                                                                }}
                                                            >
                                                                <Text
                                                                    style={{
                                                                        fontSize: 10,
                                                                        fontWeight: '700',
                                                                        color: '#8A6A4A',
                                                                    }}
                                                                >
                                                                    DIRECTRIZ TÉCNICA & CAD:
                                                                </Text>
                                                                <Text
                                                                    style={{
                                                                        fontSize: 11,
                                                                        color: '#4A4036',
                                                                        marginTop: 2,
                                                                    }}
                                                                >
                                                                    {item.technical_notes}
                                                                </Text>
                                                            </View>
                                                        )}

                                                        {tags.length > 0 && (
                                                            <View style={styles.pinTagsRow}>
                                                                {tags.map((t) => (
                                                                    <View
                                                                        key={t}
                                                                        style={styles.pinTagPill}
                                                                    >
                                                                        <Text
                                                                            style={
                                                                                styles.pinTagText
                                                                            }
                                                                        >
                                                                            {t}
                                                                        </Text>
                                                                    </View>
                                                                ))}
                                                            </View>
                                                        )}
                                                    </View>
                                                </View>

                                                {creationId && (
                                                    <View
                                                        style={[
                                                            styles.pinFooterActions,
                                                            {
                                                                paddingHorizontal: 14,
                                                                paddingBottom: 14,
                                                                marginTop: 6,
                                                                flexWrap: 'wrap',
                                                                gap: 8,
                                                            },
                                                        ]}
                                                    >
                                                        {alreadyInMoodboard ? (
                                                            <View
                                                                style={{
                                                                    backgroundColor: '#F1F7F2',
                                                                    borderWidth: 1,
                                                                    borderColor: '#C2DFCA',
                                                                    borderRadius: 6,
                                                                    paddingHorizontal: 8,
                                                                    paddingVertical: 3,
                                                                }}
                                                            >
                                                                <Text
                                                                    style={{
                                                                        fontSize: 10,
                                                                        fontWeight: '700',
                                                                        color: '#3D6346',
                                                                    }}
                                                                >
                                                                    ✓ Ya en este Moodboard
                                                                </Text>
                                                            </View>
                                                        ) : (
                                                            <Text
                                                                style={{
                                                                    fontSize: 10,
                                                                    color: '#8A7E72',
                                                                    flexShrink: 1,
                                                                }}
                                                            >
                                                                Destino:{' '}
                                                                {creationName || 'Creación activa'}
                                                            </Text>
                                                        )}
                                                        <TouchableOpacity
                                                            style={styles.goldBtn}
                                                            onPress={() => handleImport(item)}
                                                            disabled={importingId === item.id}
                                                        >
                                                            <Text style={styles.goldBtnText}>
                                                                {importingId === item.id
                                                                    ? 'Fijando...'
                                                                    : alreadyInMoodboard
                                                                      ? '+ Duplicar Ficha'
                                                                      : '✦ Fijar en Moodboard'}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                )}
                                            </View>
                                        );
                                    })}
                                </View>
                            )}
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            <DesignResourceEditorModal
                visible={visible && editorOpen}
                editingItem={null}
                defaultCategory={activeCategory === 'all' ? 'silhouette' : activeCategory}
                onClose={() => setEditorOpen(false)}
                onSaved={handleResourceSaved}
            />
        </>
    );
};
