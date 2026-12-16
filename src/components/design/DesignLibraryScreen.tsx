// ==============================================================================
// ATELIER DIGITAL — MÓDULO 04: BIBLIOTECA DE DISEÑO, LOOKBOOK & ARCHIVO DE AUTOR
// Archivo: src/components/design/DesignLibraryScreen.tsx
// ==============================================================================
// Estética Obsidian & Champagne Gold con:
//   1. Archivo Visual & Textil (Lookbook con Lightbox, Sello de Autor claro y Modal 2 cols)
//   2. Armonías Cromáticas de Firma (Muestrario Pantone editable + copiar HEX en 1 clic)
//   3. Guía Visual de Siluetas, Escotes & Mangas (sin códigos técnicos en inglés + editable)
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
    View,
    useWindowDimensions,
} from 'react-native';
import {
    archiveDesignLibraryItem,
    fetchDesignLibrary,
    toggleDesignLibrarySignature,
} from '../../services/designService';
import {
    NECKLINE_OPTIONS,
    SIGNATURE_COLOR_PALETTES,
    SILHOUETTE_OPTIONS,
    SLEEVE_OPTIONS,
} from '../../services/designMockData';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import type {
    ColorFinishType,
    ColorRoleType,
    DesignLibraryCategory,
    DesignLibraryItem,
} from '../../types/design';
import {
    CREATION_EDITORIAL_IMAGES,
    DEFAULT_CREATION_IMAGE,
} from '../creations/creationsModel';
import {
    DesignPaletteEditorModal,
    DuplicatePalettePreset,
} from './DesignPaletteEditorModal';
import { DesignResourceEditorModal } from './DesignResourceEditorModal';
import { DesignResourceLightboxModal } from './DesignResourceLightboxModal';

export interface DesignLibraryScreenProps {
    onBack: () => void;
    onOpenCreations?: () => void;
}

const CATEGORY_LABELS: Record<DesignLibraryCategory, string> = {
    silhouette: 'Siluetas Maestras',
    neckline: 'Escotes & Cuellos',
    sleeve: 'Mangas & Puños',
    fabric_drape: 'Caídas Textiles',
    embroidery_finish: 'Bordados & Acabados',
    color_palette: 'Armonía Cromática',
    historical_archive: 'Archivo Insignia KC',
};

const CATEGORIES: { key: DesignLibraryCategory | 'all'; label: string }[] = [
    { key: 'all', label: 'Todo el Archivo' },
    { key: 'silhouette', label: '👗 Siluetas' },
    { key: 'neckline', label: '💎 Escotes & Cuellos' },
    { key: 'sleeve', label: '✂ Mangas & Puños' },
    { key: 'fabric_drape', label: '🧶 Caídas Textiles' },
    { key: 'embroidery_finish', label: '✦ Bordados & Acabados' },
    { key: 'historical_archive', label: '🏛 Piezas Insignia' },
];

const FINISH_LABELS_ES: Record<ColorFinishType, string> = {
    silk_sheen: 'Brillo Seda',
    satin: 'Satén Duchesse',
    matte: 'Crepé Mate',
    metallic: 'Hilo Metálico',
    translucent: 'Tul Ilusión',
    velvet: 'Terciopelo',
};

const ROLE_LABELS_ES: Record<ColorRoleType, string> = {
    primary: 'Tela Principal',
    secondary: 'Contraste',
    accent: 'Acento Sastre',
    lining: 'Forrería Seda',
    embroidery: 'Bordado',
};

const ARCHITECTURE_VISUAL_IMAGE_MAP: Record<string, string> = {
    hourglass_corset: 'corset',
    evase_imperial: 'dress',
    mermaid_bias: 'dress',
    tailored_bespoke: 'jacket',
    column_draped: 'dress',
    princess_volume: 'skirt',
    sweetheart_deep: 'corset',
    bateau_royal: 'bodice',
    peak_lapel: 'jacket',
    asymmetric_moulage: 'bodice',
    halter_couture: 'bodice',
    portrait_off_shoulder: 'blouse',
    sleeveless_clean: 'bodice',
    tailored_two_piece: 'jacket',
    bishop_silk: 'sleeve',
    juliet_structured: 'sleeve',
    cape_draped: 'coat',
    french_three_quarter: 'blouse',
};

export const DesignLibraryScreen: React.FC<DesignLibraryScreenProps> = ({
    onBack,
    onOpenCreations,
}) => {
    const { width } = useWindowDimensions();
    const isDesktop = width >= 1040;
    const isTablet = width >= 720 && width < 1040;
    const isMobile = width < 720;

    const [allItems, setAllItems] = useState<DesignLibraryItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedCategory, setSelectedCategory] = useState<DesignLibraryCategory | 'all'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [onlySignature, setOnlySignature] = useState(false);
    const [activeSection, setActiveSection] = useState<'catalog' | 'palettes' | 'architecture'>(
        'catalog'
    );

    const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);

    // Modales
    const [resourceModalOpen, setResourceModalOpen] = useState(false);
    const [editingResource, setEditingResource] = useState<DesignLibraryItem | null>(null);
    const [defaultModalCategory, setDefaultModalCategory] =
        useState<DesignLibraryCategory>('silhouette');

    const [paletteModalOpen, setPaletteModalOpen] = useState(false);
    const [editingPalette, setEditingPalette] = useState<DesignLibraryItem | null>(null);
    const [duplicatePalettePreset, setDuplicatePalettePreset] =
        useState<DuplicatePalettePreset | null>(null);

    const [lightboxItem, setLightboxItem] = useState<DesignLibraryItem | null>(null);

    const loadAllLibrary = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await fetchDesignLibrary({});
            setAllItems(data);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        fetchDesignLibrary({}).then(({ data }) => {
            if (!active) return;
            setAllItems(data);
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, []);

    const visualItems = useMemo(
        () => allItems.filter((i) => i.category !== 'color_palette'),
        [allItems]
    );

    const customPalettes = useMemo(
        () => allItems.filter((i) => i.category === 'color_palette'),
        [allItems]
    );

    const filteredVisualItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return visualItems.filter((item) => {
            if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
            if (onlySignature && !item.is_signature) return false;
            if (!q) return true;
            return (
                item.title.toLowerCase().includes(q) ||
                item.code.toLowerCase().includes(q) ||
                item.description.toLowerCase().includes(q) ||
                (item.subtitle || '').toLowerCase().includes(q) ||
                item.tags.some((t) => t.toLowerCase().includes(q))
            );
        });
    }, [visualItems, selectedCategory, onlySignature, searchQuery]);

    const guideCustomCounts = useMemo(() => {
        const customSilhouettes = visualItems.filter((i) => i.category === 'silhouette');
        const customNecklines = visualItems.filter((i) => i.category === 'neckline');
        const customSleeves = visualItems.filter((i) => i.category === 'sleeve');
        return {
            customSilhouettes,
            customNecklines,
            customSleeves,
            totalGuides:
                SILHOUETTE_OPTIONS.length +
                NECKLINE_OPTIONS.length +
                SLEEVE_OPTIONS.length +
                customSilhouettes.length +
                customNecklines.length +
                customSleeves.length,
        };
    }, [visualItems]);

    const stats = useMemo(
        () => ({
            totalVisual: visualItems.length,
            signatureCount: visualItems.filter((i) => i.is_signature).length,
            palettesCount: SIGNATURE_COLOR_PALETTES.length + customPalettes.length,
            guidesCount: guideCustomCounts.totalGuides,
        }),
        [visualItems, customPalettes.length, guideCustomCounts.totalGuides]
    );

    const openCreateResourceModal = (cat: DesignLibraryCategory = 'silhouette') => {
        setEditingResource(null);
        setDefaultModalCategory(cat);
        setResourceModalOpen(true);
    };

    const openEditResourceModal = (item: DesignLibraryItem) => {
        setEditingResource(item);
        setDefaultModalCategory(item.category);
        setResourceModalOpen(true);
    };

    const openCreatePaletteModal = (preset?: DuplicatePalettePreset) => {
        setEditingPalette(null);
        setDuplicatePalettePreset(preset || null);
        setPaletteModalOpen(true);
    };

    const openEditPaletteModal = (item: DesignLibraryItem) => {
        setEditingPalette(item);
        setDuplicatePalettePreset(null);
        setPaletteModalOpen(true);
    };

    const handleToggleSignature = async (item: DesignLibraryItem) => {
        const nextVal = !item.is_signature;
        const { error } = await toggleDesignLibrarySignature(item.id, nextVal);
        if (error) {
            setBanner({ type: 'error', text: error });
            return;
        }
        setBanner({
            type: 'success',
            text: nextVal
                ? `★ "${item.title}" marcado como Sello de Autor.`
                : `"${item.title}" actualizado sin distintivo de Sello de Autor.`,
        });
        await loadAllLibrary();
    };

    const handleArchiveItem = async (item: DesignLibraryItem) => {
        const { success, error } = await archiveDesignLibraryItem(item.id);
        setConfirmArchiveId(null);
        if (!success || error) {
            setBanner({
                type: 'error',
                text: error || 'No fue posible archivar el elemento.',
            });
            return;
        }
        setBanner({
            type: 'success',
            text: `✓ "${item.title}" archivado del catálogo activo.`,
        });
        await loadAllLibrary();
    };

    const handleCopyHex = async (hex: string) => {
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
            try {
                await navigator.clipboard.writeText(hex);
                setBanner({
                    type: 'success',
                    text: `✓ Código cromático ${hex} copiado al portapapeles.`,
                });
                return;
            } catch {
                // Fallback
            }
        }
        setBanner({ type: 'success', text: `Código de color: ${hex}` });
    };

    const gridColsWebStyle =
        Platform.OS === 'web'
            ? ({
                  display: 'grid',
                  gridTemplateColumns: isDesktop
                      ? 'repeat(3, minmax(0, 1fr))'
                      : isTablet
                        ? 'repeat(2, minmax(0, 1fr))'
                        : 'minmax(0, 1fr)',
                  gap: 16,
              } as any)
            : undefined;

    const twoColsWebStyle =
        Platform.OS === 'web'
            ? ({
                  display: 'grid',
                  gridTemplateColumns: isDesktop || isTablet ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
                  gap: 16,
              } as any)
            : undefined;

    return (
        <View style={s.screen}>
            {/* CABECERA EDITORIAL OBSIDIAN & CHAMPAGNE GOLD */}
            <View style={s.headerBar}>
                <View style={s.headerInner}>
                    <View style={s.headerTopRow}>
                        <TouchableOpacity onPress={onBack} style={s.backBtn} activeOpacity={0.8}>
                            <Text style={s.backBtnText}>← Volver al Atelier Diseñadora</Text>
                        </TouchableOpacity>

                        <View style={s.topActions}>
                            {onOpenCreations ? (
                                <TouchableOpacity
                                    style={s.secondaryTopBtn}
                                    onPress={onOpenCreations}
                                    activeOpacity={0.85}
                                >
                                    <Text style={s.secondaryTopBtnText}>Ir a Creaciones (M03)</Text>
                                </TouchableOpacity>
                            ) : null}

                            <TouchableOpacity
                                style={s.primaryTopBtn}
                                onPress={() =>
                                    activeSection === 'palettes'
                                        ? openCreatePaletteModal()
                                        : openCreateResourceModal(
                                              activeSection === 'architecture'
                                                  ? 'silhouette'
                                                  : 'silhouette'
                                          )
                                }
                                activeOpacity={0.85}
                            >
                                <Text style={s.primaryTopBtnText}>
                                    {activeSection === 'palettes'
                                        ? '+ Nueva Armonía Cromática'
                                        : activeSection === 'architecture'
                                          ? '+ Agregar a la Guía'
                                          : '+ Catalogar Recurso de Autor'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View style={s.headerTitleBlock}>
                        <Text style={s.eyebrow}>
                            ✦ MÓDULO 04 · ATELIER DE AUTOR BY KATHERINE CARROLL
                        </Text>
                        <Text style={s.heroTitle}>
                            Biblioteca de Diseño, Lookbook & Archivo Creativo
                        </Text>
                        <Text style={s.heroSub}>
                            Curaduría permanente de siluetas, caídas textiles, bordados, armonías
                            cromáticas editables y guías técnicas conectadas a tus Moodboards M03.
                        </Text>
                    </View>

                    {/* 4 KPIs CON BORDE SUPERIOR DORADO */}
                    <View
                        style={[
                            s.statsRow,
                            Platform.OS === 'web' &&
                                ({
                                    display: 'grid',
                                    gridTemplateColumns: isMobile
                                        ? 'repeat(2, minmax(0, 1fr))'
                                        : 'repeat(4, minmax(0, 1fr))',
                                    gap: 12,
                                } as any),
                        ]}
                    >
                        <View style={s.statCard}>
                            <Text style={s.statVal}>{stats.totalVisual}</Text>
                            <Text style={s.statLbl}>RECURSOS VISUALES</Text>
                        </View>
                        <View style={s.statCard}>
                            <Text style={[s.statVal, { color: '#DFBD83' }]}>
                                {stats.signatureCount}
                            </Text>
                            <Text style={s.statLbl}>SELLO DE AUTOR ★</Text>
                        </View>
                        <View style={s.statCard}>
                            <Text style={s.statVal}>{stats.palettesCount}</Text>
                            <Text style={s.statLbl}>ARMONÍAS CROMÁTICAS</Text>
                        </View>
                        <View style={s.statCard}>
                            <Text style={s.statVal}>{stats.guidesCount}</Text>
                            <Text style={s.statLbl}>GUÍAS DE ARQUITECTURA</Text>
                        </View>
                    </View>
                </View>
            </View>

            <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
                {/* BANNERS INLINE */}
                {banner ? (
                    <View
                        style={
                            banner.type === 'error' ? s.bannerError : s.bannerSuccess
                        }
                    >
                        <Text
                            style={
                                banner.type === 'error'
                                    ? s.bannerErrorText
                                    : s.bannerSuccessText
                            }
                        >
                            {banner.text}
                        </Text>
                        <TouchableOpacity onPress={() => setBanner(null)}>
                            <Text style={s.dismissText}>✕</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}

                {/* PESTAÑAS PRINCIPALES */}
                <View style={s.sectionTabsRow}>
                    <TouchableOpacity
                        style={[
                            s.sectionTab,
                            activeSection === 'catalog' && s.sectionTabActive,
                        ]}
                        onPress={() => setActiveSection('catalog')}
                    >
                        <Text
                            style={[
                                s.sectionTabText,
                                activeSection === 'catalog' && s.sectionTabTextActive,
                            ]}
                        >
                            1. Archivo Visual & Textil ({stats.totalVisual})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[
                            s.sectionTab,
                            activeSection === 'palettes' && s.sectionTabActive,
                        ]}
                        onPress={() => setActiveSection('palettes')}
                    >
                        <Text
                            style={[
                                s.sectionTabText,
                                activeSection === 'palettes' && s.sectionTabTextActive,
                            ]}
                        >
                            2. Armonías Cromáticas de Firma ({stats.palettesCount})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[
                            s.sectionTab,
                            activeSection === 'architecture' && s.sectionTabActive,
                        ]}
                        onPress={() => setActiveSection('architecture')}
                    >
                        <Text
                            style={[
                                s.sectionTabText,
                                activeSection === 'architecture' && s.sectionTabTextActive,
                            ]}
                        >
                            3. Guía Visual de Siluetas, Escotes & Mangas ({stats.guidesCount})
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* ================================================================= */}
                {/* PESTAÑA 1: LOOKBOOK VISUAL & TEXTIL                               */}
                {/* ================================================================= */}
                {activeSection === 'catalog' ? (
                    <>
                        <View style={s.filterCard}>
                            <View style={s.searchRow}>
                                <TextInput
                                    style={s.searchInput}
                                    placeholder="Buscar por código, título, técnica o etiqueta..."
                                    placeholderTextColor="#8C827A"
                                    value={searchQuery}
                                    onChangeText={setSearchQuery}
                                />
                                <TouchableOpacity
                                    style={[
                                        s.sigFilterBtn,
                                        onlySignature && s.sigFilterBtnActive,
                                    ]}
                                    onPress={() => setOnlySignature(!onlySignature)}
                                >
                                    <Text
                                        style={[
                                            s.sigFilterText,
                                            onlySignature && s.sigFilterTextActive,
                                        ]}
                                    >
                                        ★ Solo Sello de Autor
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={s.chipsRow}
                            >
                                {CATEGORIES.map((c) => {
                                    const active = selectedCategory === c.key;
                                    return (
                                        <TouchableOpacity
                                            key={c.key}
                                            style={[s.catChip, active && s.catChipActive]}
                                            onPress={() => setSelectedCategory(c.key)}
                                        >
                                            <Text
                                                style={[
                                                    s.catChipText,
                                                    active && s.catChipTextActive,
                                                ]}
                                            >
                                                {c.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>

                        {loading ? (
                            <View style={s.centerBox}>
                                <ActivityIndicator size="large" color="#A78350" />
                                <Text style={s.centerText}>
                                    Abriendo archivo creativo de autor...
                                </Text>
                            </View>
                        ) : filteredVisualItems.length === 0 ? (
                            <View style={s.emptyBox}>
                                <Text style={s.emptyTitle}>
                                    Sin recursos para los filtros aplicados
                                </Text>
                                <Text style={s.emptySub}>
                                    Prueba limpiando el buscador o cataloga una nueva pieza de autor.
                                </Text>
                                <TouchableOpacity
                                    style={s.darkBtn}
                                    onPress={() => openCreateResourceModal('silhouette')}
                                >
                                    <Text style={s.darkBtnText}>
                                        + Catalogar Nuevo Recurso
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={[s.lookbookGrid, gridColsWebStyle]}>
                                {filteredVisualItems.map((item) => {
                                    const imgSource = item.image_url
                                        ? { uri: item.image_url }
                                        : item.image_key &&
                                            CREATION_EDITORIAL_IMAGES[item.image_key]
                                          ? CREATION_EDITORIAL_IMAGES[item.image_key]
                                          : DEFAULT_CREATION_IMAGE;

                                    const isConfirmingArchive = confirmArchiveId === item.id;

                                    return (
                                        <View key={item.id} style={s.itemCard}>
                                            <TouchableOpacity
                                                onPress={() => setLightboxItem(item)}
                                                activeOpacity={0.9}
                                                style={s.itemPhotoWrap}
                                            >
                                                <Image
                                                    source={imgSource}
                                                    style={s.itemPhoto}
                                                    resizeMode="cover"
                                                />
                                                <View style={s.photoOverlayRow}>
                                                    <View style={s.zoomBadge}>
                                                        <Text style={s.zoomBadgeText}>
                                                            🔍 Ampliar
                                                        </Text>
                                                    </View>
                                                </View>
                                            </TouchableOpacity>

                                            <View style={s.itemBody}>
                                                <View style={s.itemTopMetaRow}>
                                                    <Text style={s.itemCode}>
                                                        {(
                                                            CATEGORY_LABELS[item.category] ||
                                                            item.category
                                                        ).toUpperCase()}{' '}
                                                        · {item.code}
                                                    </Text>

                                                    <TouchableOpacity
                                                        onPress={() =>
                                                            void handleToggleSignature(item)
                                                        }
                                                        style={[
                                                            s.signatureTogglePill,
                                                            item.is_signature &&
                                                                s.signatureTogglePillActive,
                                                        ]}
                                                        activeOpacity={0.8}
                                                    >
                                                        <Text
                                                            style={[
                                                                s.signatureToggleText,
                                                                item.is_signature &&
                                                                    s.signatureToggleTextActive,
                                                            ]}
                                                        >
                                                            {item.is_signature
                                                                ? '★ Sello de Autor'
                                                                : '☆ Marcar Sello'}
                                                        </Text>
                                                    </TouchableOpacity>
                                                </View>

                                                <Text style={s.itemTitle}>{item.title}</Text>
                                                {item.subtitle ? (
                                                    <Text style={s.itemSub}>{item.subtitle}</Text>
                                                ) : null}

                                                <Text style={s.itemDesc} numberOfLines={3}>
                                                    {item.description}
                                                </Text>

                                                {item.technical_notes ? (
                                                    <View style={s.techBox}>
                                                        <Text style={s.techLabel}>
                                                            NOTA TÉCNICA DE TALLER
                                                        </Text>
                                                        <Text
                                                            style={s.techText}
                                                            numberOfLines={3}
                                                        >
                                                            {item.technical_notes}
                                                        </Text>
                                                    </View>
                                                ) : null}

                                                {item.tags && item.tags.length > 0 ? (
                                                    <View style={s.tagsRow}>
                                                        {item.tags.slice(0, 4).map((t, idx) => (
                                                            <View key={idx} style={s.tagBadge}>
                                                                <Text style={s.tagText}>#{t}</Text>
                                                            </View>
                                                        ))}
                                                    </View>
                                                ) : null}

                                                <View style={s.cardFooterActions}>
                                                    <TouchableOpacity
                                                        style={s.editPillBtn}
                                                        onPress={() => openEditResourceModal(item)}
                                                        activeOpacity={0.85}
                                                    >
                                                        <Text style={s.editPillBtnText}>
                                                            ✎ Editar
                                                        </Text>
                                                    </TouchableOpacity>

                                                    {isConfirmingArchive ? (
                                                        <View style={s.confirmInlineRow}>
                                                            <TouchableOpacity
                                                                style={s.confirmDeleteBtn}
                                                                onPress={() =>
                                                                    void handleArchiveItem(item)
                                                                }
                                                            >
                                                                <Text style={s.confirmDeleteText}>
                                                                    Confirmar
                                                                </Text>
                                                            </TouchableOpacity>
                                                            <TouchableOpacity
                                                                style={s.cancelInlineBtn}
                                                                onPress={() =>
                                                                    setConfirmArchiveId(null)
                                                                }
                                                            >
                                                                <Text style={s.cancelInlineText}>
                                                                    No
                                                                </Text>
                                                            </TouchableOpacity>
                                                        </View>
                                                    ) : (
                                                        <TouchableOpacity
                                                            style={s.archivePillBtn}
                                                            onPress={() =>
                                                                setConfirmArchiveId(item.id)
                                                            }
                                                            activeOpacity={0.85}
                                                        >
                                                            <Text style={s.archivePillBtnText}>
                                                                Archivar
                                                            </Text>
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </>
                ) : null}

                {/* ================================================================= */}
                {/* PESTAÑA 2: ARMONÍAS CROMÁTICAS (PANTONE ATELIER EDITABLE)         */}
                {/* ================================================================= */}
                {activeSection === 'palettes' ? (
                    <View style={{ gap: 16 }}>
                        <View style={s.sectionIntroCard}>
                            <View style={{ flex: 1, minWidth: 220 }}>
                                <Text style={s.eyebrowDark}>
                                    MUESTRARIO CROMÁTICO DE LA CASA
                                </Text>
                                <Text style={s.sectionIntroTitle}>
                                    Armonías Cromáticas de Firma & Personalizadas
                                </Text>
                                <Text style={s.sectionIntroSub}>
                                    Crea o edita tus propias paletas de colección. Cualquier armonía
                                    nueva queda disponible al instante dentro del Moodboard de tus
                                    Creaciones (M03). Toca cualquier código HEX para copiarlo.
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={s.darkBtn}
                                onPress={() => openCreatePaletteModal()}
                                activeOpacity={0.85}
                            >
                                <Text style={s.darkBtnText}>+ Nueva Armonía Cromática</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Paletas Personalizadas Guardadas en Supabase */}
                        {customPalettes.length > 0 ? (
                            <View style={{ gap: 10 }}>
                                <Text style={s.groupHeading}>
                                    ✦ TUS ARMONÍAS PERSONALIZADAS ({customPalettes.length})
                                </Text>
                                <View style={[s.twoColGrid, twoColsWebStyle]}>
                                    {customPalettes.map((pal) => {
                                        const swatches = Array.isArray(pal.palette_swatches)
                                            ? pal.palette_swatches
                                            : [];
                                        const isConfirming = confirmArchiveId === pal.id;
                                        return (
                                            <View key={pal.id} style={s.paletteCard}>
                                                <View style={s.paletteHeaderRow}>
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={s.paletteSeason}>
                                                            {(
                                                                pal.subtitle ||
                                                                'ARMONÍA PERSONALIZADA'
                                                            ).toUpperCase()}
                                                        </Text>
                                                        <Text style={s.paletteTitle}>
                                                            {pal.title}
                                                        </Text>
                                                    </View>
                                                    <View style={s.paletteActionsRow}>
                                                        <TouchableOpacity
                                                            style={s.editPillBtn}
                                                            onPress={() =>
                                                                openEditPaletteModal(pal)
                                                            }
                                                        >
                                                            <Text style={s.editPillBtnText}>
                                                                ✎ Editar
                                                            </Text>
                                                        </TouchableOpacity>
                                                        {isConfirming ? (
                                                            <View style={s.confirmInlineRow}>
                                                                <TouchableOpacity
                                                                    style={s.confirmDeleteBtn}
                                                                    onPress={() =>
                                                                        void handleArchiveItem(pal)
                                                                    }
                                                                >
                                                                    <Text
                                                                        style={s.confirmDeleteText}
                                                                    >
                                                                        Sí
                                                                    </Text>
                                                                </TouchableOpacity>
                                                                <TouchableOpacity
                                                                    style={s.cancelInlineBtn}
                                                                    onPress={() =>
                                                                        setConfirmArchiveId(null)
                                                                    }
                                                                >
                                                                    <Text style={s.cancelInlineText}>
                                                                        No
                                                                    </Text>
                                                                </TouchableOpacity>
                                                            </View>
                                                        ) : (
                                                            <TouchableOpacity
                                                                style={s.archivePillBtn}
                                                                onPress={() =>
                                                                    setConfirmArchiveId(pal.id)
                                                                }
                                                            >
                                                                <Text style={s.archivePillBtnText}>
                                                                    Archivar
                                                                </Text>
                                                            </TouchableOpacity>
                                                        )}
                                                    </View>
                                                </View>

                                                <View style={s.pantoneGrid}>
                                                    {swatches.map((sw, idx) => (
                                                        <TouchableOpacity
                                                            key={sw.id || idx}
                                                            onPress={() =>
                                                                void handleCopyHex(sw.hex)
                                                            }
                                                            style={s.pantoneCard}
                                                            activeOpacity={0.85}
                                                        >
                                                            <View
                                                                style={[
                                                                    s.pantoneColorTop,
                                                                    { backgroundColor: sw.hex },
                                                                ]}
                                                            />
                                                            <View style={s.pantoneCardBody}>
                                                                <Text style={s.pantoneName}>
                                                                    {sw.name}
                                                                </Text>
                                                                <Text style={s.pantoneMeta}>
                                                                    {ROLE_LABELS_ES[sw.role] ||
                                                                        sw.role}{' '}
                                                                    ·{' '}
                                                                    {FINISH_LABELS_ES[sw.finish] ||
                                                                        sw.finish}
                                                                </Text>
                                                                <Text style={s.pantoneHex}>
                                                                    {sw.hex} · Copiar
                                                                </Text>
                                                            </View>
                                                        </TouchableOpacity>
                                                    ))}
                                                </View>
                                            </View>
                                        );
                                    })}
                                </View>
                            </View>
                        ) : null}

                        {/* 4 Armonías Base de la Casa */}
                        <View style={{ gap: 10 }}>
                            <Text style={s.groupHeading}>
                                COLECCIÓN PERMANENTE DE LA CASA ({SIGNATURE_COLOR_PALETTES.length})
                            </Text>
                            <View style={[s.twoColGrid, twoColsWebStyle]}>
                                {SIGNATURE_COLOR_PALETTES.map((pal) => (
                                    <View key={pal.id} style={s.paletteCard}>
                                        <View style={s.paletteHeaderRow}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={s.paletteSeason}>
                                                    {pal.season.toUpperCase()}
                                                </Text>
                                                <Text style={s.paletteTitle}>{pal.name}</Text>
                                            </View>
                                            <TouchableOpacity
                                                style={s.editPillBtn}
                                                onPress={() =>
                                                    openCreatePaletteModal({
                                                        title: `${pal.name} (Personalizada)`,
                                                        subtitle: pal.season,
                                                        description: `Variación personalizada basada en ${pal.name}.`,
                                                        swatches: pal.swatches,
                                                    })
                                                }
                                            >
                                                <Text style={s.editPillBtnText}>
                                                    ✎ Duplicar y Editar
                                                </Text>
                                            </TouchableOpacity>
                                        </View>

                                        <View style={s.pantoneGrid}>
                                            {pal.swatches.map((sw) => (
                                                <TouchableOpacity
                                                    key={sw.id}
                                                    onPress={() => void handleCopyHex(sw.hex)}
                                                    style={s.pantoneCard}
                                                    activeOpacity={0.85}
                                                >
                                                    <View
                                                        style={[
                                                            s.pantoneColorTop,
                                                            { backgroundColor: sw.hex },
                                                        ]}
                                                    />
                                                    <View style={s.pantoneCardBody}>
                                                        <Text style={s.pantoneName}>{sw.name}</Text>
                                                        <Text style={s.pantoneMeta}>
                                                            {ROLE_LABELS_ES[sw.role] || sw.role} ·{' '}
                                                            {FINISH_LABELS_ES[sw.finish] ||
                                                                sw.finish}
                                                        </Text>
                                                        <Text style={s.pantoneHex}>
                                                            {sw.hex} · Copiar
                                                        </Text>
                                                    </View>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    </View>
                                ))}
                            </View>
                        </View>
                    </View>
                ) : null}

                {/* ================================================================= */}
                {/* PESTAÑA 3: GUÍA VISUAL DE SILUETAS, ESCOTES & MANGAS (EDITABLE)   */}
                {/* ================================================================= */}
                {activeSection === 'architecture' ? (
                    <View style={{ gap: 18 }}>
                        <View style={s.sectionIntroCard}>
                            <View style={{ flex: 1, minWidth: 220 }}>
                                <Text style={s.eyebrowDark}>
                                    ARQUITECTURA SARTORIAL BY KATHERINE CARROLL
                                </Text>
                                <Text style={s.sectionIntroTitle}>
                                    Guía Visual de Siluetas, Escotes & Mangas
                                </Text>
                                <Text style={s.sectionIntroSub}>
                                    Referencia visual de construcción sin códigos técnicos crudos.
                                    Agrega o edita tus propias siluetas, escotes o mangas con
                                    fotografía para tenerlas disponibles al definir cualquier Creación.
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={s.darkBtn}
                                onPress={() => openCreateResourceModal('silhouette')}
                                activeOpacity={0.85}
                            >
                                <Text style={s.darkBtnText}>+ Agregar a la Guía</Text>
                            </TouchableOpacity>
                        </View>

                        {(
                            [
                                {
                                    category: 'silhouette' as DesignLibraryCategory,
                                    heading: '1. Catálogo de Siluetas de Alta Costura',
                                    badge: 'SILUETA BASE',
                                    customItems: guideCustomCounts.customSilhouettes,
                                    baseOptions: SILHOUETTE_OPTIONS,
                                },
                                {
                                    category: 'neckline' as DesignLibraryCategory,
                                    heading: '2. Tipologías de Escote & Construcción Superior',
                                    badge: 'ESCOTE / CUELLO',
                                    customItems: guideCustomCounts.customNecklines,
                                    baseOptions: NECKLINE_OPTIONS,
                                },
                                {
                                    category: 'sleeve' as DesignLibraryCategory,
                                    heading: '3. Tipologías de Manga & Hombro',
                                    badge: 'MANGA & HOMBRO',
                                    customItems: guideCustomCounts.customSleeves,
                                    baseOptions: SLEEVE_OPTIONS,
                                },
                            ] as const
                        ).map((group) => (
                            <View key={group.category} style={s.guideSectionBox}>
                                <View style={s.guideGroupHeader}>
                                    <Text style={s.guideHeading}>{group.heading}</Text>
                                    <TouchableOpacity
                                        style={s.editPillBtn}
                                        onPress={() => openCreateResourceModal(group.category)}
                                    >
                                        <Text style={s.editPillBtnText}>
                                            + Nueva en {CATEGORY_LABELS[group.category]}
                                        </Text>
                                    </TouchableOpacity>
                                </View>

                                <View style={[s.lookbookGrid, gridColsWebStyle]}>
                                    {/* Ítems reales de la BD (con foto editable) */}
                                    {group.customItems.map((item) => {
                                        const imgSrc = item.image_url
                                            ? { uri: item.image_url }
                                            : item.image_key &&
                                                CREATION_EDITORIAL_IMAGES[item.image_key]
                                              ? CREATION_EDITORIAL_IMAGES[item.image_key]
                                              : DEFAULT_CREATION_IMAGE;
                                        return (
                                            <View key={item.id} style={s.guideCard}>
                                                <TouchableOpacity
                                                    onPress={() => setLightboxItem(item)}
                                                    style={s.guideThumbWrap}
                                                >
                                                    <Image
                                                        source={imgSrc}
                                                        style={s.guideThumb}
                                                        resizeMode="cover"
                                                    />
                                                </TouchableOpacity>
                                                <View style={s.guideCardBody}>
                                                    <Text style={s.guideBadge}>
                                                        ✦ ARCHIVO ATELIER · {item.code}
                                                    </Text>
                                                    <Text style={s.guideTitle}>{item.title}</Text>
                                                    <Text style={s.guideDesc} numberOfLines={2}>
                                                        {item.description}
                                                    </Text>
                                                    <TouchableOpacity
                                                        style={[s.editPillBtn, { alignSelf: 'flex-start', marginTop: 6 }]}
                                                        onPress={() => openEditResourceModal(item)}
                                                    >
                                                        <Text style={s.editPillBtnText}>
                                                            ✎ Editar & Foto
                                                        </Text>
                                                    </TouchableOpacity>
                                                </View>
                                            </View>
                                        );
                                    })}

                                    {/* Opciones estructurales base de la casa (visual limpio) */}
                                    {group.baseOptions.map((opt) => {
                                        const imgKey =
                                            ARCHITECTURE_VISUAL_IMAGE_MAP[opt.code] || 'dress';
                                        const thumb =
                                            CREATION_EDITORIAL_IMAGES[imgKey] ||
                                            DEFAULT_CREATION_IMAGE;
                                        return (
                                            <View key={opt.code} style={s.guideCard}>
                                                <View style={s.guideThumbWrap}>
                                                    <Image
                                                        source={thumb}
                                                        style={s.guideThumb}
                                                        resizeMode="cover"
                                                    />
                                                </View>
                                                <View style={s.guideCardBody}>
                                                    <Text style={s.guideBadge}>{group.badge}</Text>
                                                    <Text style={s.guideTitle}>{opt.label}</Text>
                                                    <Text style={s.guideSub}>
                                                        Estándar de estructura disponible en el
                                                        selector de Creaciones (M03).
                                                    </Text>
                                                </View>
                                            </View>
                                        );
                                    })}
                                </View>
                            </View>
                        ))}
                    </View>
                ) : null}
            </ScrollView>

            {/* MODALES CENTRALIZADOS */}
            <DesignResourceEditorModal
                visible={resourceModalOpen}
                editingItem={editingResource}
                defaultCategory={defaultModalCategory}
                onClose={() => {
                    setResourceModalOpen(false);
                    setEditingResource(null);
                }}
                onSaved={(saved, wasEdit) => {
                    setResourceModalOpen(false);
                    setEditingResource(null);
                    setBanner({
                        type: 'success',
                        text: wasEdit
                            ? `✓ Recurso "${saved.title}" actualizado correctamente.`
                            : `✓ Recurso "${saved.title}" catalogado en la Biblioteca de Autor.`,
                    });
                    void loadAllLibrary();
                }}
            />

            <DesignPaletteEditorModal
                visible={paletteModalOpen}
                editingItem={editingPalette}
                duplicatePreset={duplicatePalettePreset}
                onClose={() => {
                    setPaletteModalOpen(false);
                    setEditingPalette(null);
                    setDuplicatePalettePreset(null);
                }}
                onSaved={(saved, wasEdit) => {
                    setPaletteModalOpen(false);
                    setEditingPalette(null);
                    setDuplicatePalettePreset(null);
                    setBanner({
                        type: 'success',
                        text: wasEdit
                            ? `✓ Armonía "${saved.title}" actualizada.`
                            : `✓ Armonía "${saved.title}" guardada y disponible para tus Moodboards M03.`,
                    });
                    void loadAllLibrary();
                }}
            />

            <DesignResourceLightboxModal
                visible={Boolean(lightboxItem)}
                item={lightboxItem}
                onClose={() => setLightboxItem(null)}
                onEdit={(item) => openEditResourceModal(item)}
            />
        </View>
    );
};

const s = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: colors.background,
    },
    headerBar: {
        backgroundColor: '#171411',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(167, 131, 80, 0.38)',
        paddingHorizontal: 20,
        paddingTop: Platform.OS === 'web' ? 18 : 44,
        paddingBottom: 20,
    },
    headerInner: {
        maxWidth: 1280,
        width: '100%',
        alignSelf: 'center',
        gap: 16,
    },
    headerTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
    },
    backBtn: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.35)',
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
    },
    backBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.sans,
    },
    topActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    secondaryTopBtn: {
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.35)',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
    },
    secondaryTopBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    primaryTopBtn: {
        backgroundColor: '#A78350',
        paddingHorizontal: 16,
        paddingVertical: 9,
        borderRadius: 8,
    },
    primaryTopBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
    },
    headerTitleBlock: {
        gap: 4,
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
        color: '#A78350',
        fontFamily: typography.sans,
    },
    heroTitle: {
        fontFamily: typography.serif,
        fontSize: 24,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    heroSub: {
        fontSize: 13,
        color: '#D7C7B2',
        lineHeight: 19,
        maxWidth: 820,
    },
    statsRow: {
        gap: 12,
    },
    statCard: {
        backgroundColor: '#1E1A16',
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.25)',
        borderTopWidth: 3,
        borderTopColor: '#A78350',
        borderRadius: 10,
        padding: 12,
    },
    statVal: {
        fontFamily: typography.serif,
        fontSize: 22,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    statLbl: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: '#A89F94',
        marginTop: 2,
    },
    body: {
        padding: 20,
        maxWidth: 1280,
        width: '100%',
        alignSelf: 'center',
        gap: 16,
        paddingBottom: 40,
    },
    bannerSuccess: {
        backgroundColor: '#EAF5EC',
        borderWidth: 1,
        borderColor: '#A7D3B0',
        borderRadius: 10,
        padding: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    bannerSuccessText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
        color: '#255B34',
    },
    bannerError: {
        backgroundColor: colors.errorBg,
        borderWidth: 1,
        borderColor: colors.errorBorder,
        borderRadius: 10,
        padding: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    bannerErrorText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
        color: '#9E3B3B',
    },
    dismissText: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textSecondary,
        paddingHorizontal: 4,
    },
    sectionTabsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    sectionTab: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        paddingHorizontal: 15,
        paddingVertical: 10,
        borderRadius: 10,
    },
    sectionTabActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    sectionTabText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#5C5248',
    },
    sectionTabTextActive: {
        color: '#F8F2E9',
    },
    filterCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 14,
        padding: 14,
        gap: 10,
    },
    searchRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        alignItems: 'center',
    },
    searchInput: {
        flex: 1,
        minWidth: 220,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 9,
        paddingHorizontal: 14,
        paddingVertical: 10,
        fontSize: 13.5,
        color: '#171411',
    },
    sigFilterBtn: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 9,
    },
    sigFilterBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#A78350',
    },
    sigFilterText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#5C5248',
    },
    sigFilterTextActive: {
        color: '#DFBD83',
    },
    chipsRow: {
        gap: 8,
    },
    catChip: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        paddingHorizontal: 13,
        paddingVertical: 7,
        borderRadius: 999,
    },
    catChipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    catChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#5C5248',
    },
    catChipTextActive: {
        color: '#F8F2E9',
        fontWeight: '700',
    },
    centerBox: {
        padding: 40,
        alignItems: 'center',
        gap: 10,
    },
    centerText: {
        fontSize: 13,
        color: colors.textSecondary,
    },
    emptyBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 32,
        alignItems: 'center',
        gap: 8,
    },
    emptyTitle: {
        fontFamily: typography.serif,
        fontSize: 18,
        fontWeight: '700',
        color: '#171411',
    },
    emptySub: {
        fontSize: 13,
        color: colors.textSecondary,
        textAlign: 'center',
    },
    lookbookGrid: {
        gap: 16,
    },
    itemCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        overflow: 'hidden',
    },
    itemPhotoWrap: {
        height: 205,
        backgroundColor: '#171411',
        position: 'relative',
    },
    itemPhoto: {
        width: '100%',
        height: '100%',
    },
    photoOverlayRow: {
        position: 'absolute',
        bottom: 10,
        right: 10,
    },
    zoomBadge: {
        backgroundColor: 'rgba(23, 20, 17, 0.78)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.35)',
    },
    zoomBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    itemBody: {
        padding: 16,
        gap: 8,
    },
    itemTopMetaRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    itemCode: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: '#8A6A4A',
    },
    signatureTogglePill: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        backgroundColor: '#FAF7F2',
    },
    signatureTogglePillActive: {
        backgroundColor: '#171411',
        borderColor: '#A78350',
    },
    signatureToggleText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#766B62',
    },
    signatureToggleTextActive: {
        color: '#DFBD83',
    },
    itemTitle: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '700',
        color: '#171411',
    },
    itemSub: {
        fontSize: 12,
        fontWeight: '600',
        color: '#8A6A4A',
    },
    itemDesc: {
        fontSize: 12.5,
        color: '#4A4036',
        lineHeight: 19,
    },
    techBox: {
        backgroundColor: '#FAF6EE',
        borderRadius: 8,
        padding: 10,
        borderLeftWidth: 3,
        borderLeftColor: '#A78350',
        gap: 2,
    },
    techLabel: {
        fontSize: 9.5,
        fontWeight: '800',
        letterSpacing: 0.8,
        color: '#8A6A4A',
    },
    techText: {
        fontSize: 12,
        color: '#3F352C',
        lineHeight: 17,
    },
    tagsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    tagBadge: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    tagText: {
        fontSize: 10.5,
        fontWeight: '600',
        color: '#766B62',
    },
    cardFooterActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 6,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#F1E9DC',
    },
    editPillBtn: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#D6C7B2',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    editPillBtnText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#171411',
    },
    archivePillBtn: {
        backgroundColor: '#FDF4F4',
        borderWidth: 1,
        borderColor: '#E8C5C5',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    archivePillBtnText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#9E3B3B',
    },
    confirmInlineRow: {
        flexDirection: 'row',
        gap: 6,
    },
    confirmDeleteBtn: {
        backgroundColor: '#9E3B3B',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    confirmDeleteText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    cancelInlineBtn: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    cancelInlineText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#4A4036',
    },
    sectionIntroCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 18,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
    },
    eyebrowDark: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.3,
        color: '#A78350',
    },
    sectionIntroTitle: {
        fontFamily: typography.serif,
        fontSize: 19,
        fontWeight: '700',
        color: '#171411',
        marginTop: 2,
    },
    sectionIntroSub: {
        fontSize: 12.5,
        color: '#766B62',
        marginTop: 4,
        lineHeight: 18,
    },
    darkBtn: {
        backgroundColor: '#171411',
        borderRadius: 9,
        paddingVertical: 10,
        paddingHorizontal: 16,
    },
    darkBtnText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    groupHeading: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.2,
        color: '#8A6A4A',
    },
    twoColGrid: {
        gap: 16,
    },
    paletteCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 18,
        gap: 14,
    },
    paletteHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 10,
    },
    paletteSeason: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: '#A78350',
    },
    paletteTitle: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '700',
        color: '#171411',
        marginTop: 2,
    },
    paletteActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    pantoneGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    pantoneCard: {
        flex: 1,
        minWidth: 132,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        backgroundColor: '#FAF7F2',
        overflow: 'hidden',
    },
    pantoneColorTop: {
        height: 54,
        width: '100%',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(23, 20, 17, 0.08)',
    },
    pantoneCardBody: {
        padding: 10,
        gap: 3,
    },
    pantoneName: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#171411',
    },
    pantoneMeta: {
        fontSize: 10.5,
        color: '#766B62',
    },
    pantoneHex: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#8A6A4A',
        marginTop: 2,
    },
    guideSectionBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 18,
        gap: 14,
    },
    guideGroupHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
    },
    guideHeading: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '700',
        color: '#171411',
    },
    guideCard: {
        backgroundColor: '#FAF7F2',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        overflow: 'hidden',
    },
    guideThumbWrap: {
        height: 120,
        backgroundColor: '#171411',
    },
    guideThumb: {
        width: '100%',
        height: '100%',
    },
    guideCardBody: {
        padding: 12,
        gap: 4,
    },
    guideBadge: {
        fontSize: 9.5,
        fontWeight: '800',
        letterSpacing: 0.9,
        color: '#A78350',
    },
    guideTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#171411',
    },
    guideDesc: {
        fontSize: 12,
        color: '#4A4036',
        lineHeight: 17,
    },
    guideSub: {
        fontSize: 11.5,
        color: '#766B62',
        lineHeight: 16,
    },
});
