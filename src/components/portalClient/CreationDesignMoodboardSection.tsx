// ==============================================================================
// ATELIER DIGITAL — BOCETOS, ARQUITECTURA Y PALETA M04 -> M09 P2 (CONSULTIVO)
// Archivo: src/components/portalClient/CreationDesignMoodboardSection.tsx
// ==============================================================================
// Sección editorial consultiva (solo lectura) para una creación autorizada con
// permiso creations:view + sketches:view:
// - Agrupa tarjetas curadas por moodboard elegible (in_review / approved).
// - Muestra concepto editorial, códigos de silueta/escote/manga y paleta cromática.
// - Resuelve imágenes privadas exclusivamente vía portal-media-signer (TTL <= 600 s),
//   con fallback a assets editoriales locales por image_key seguro o color_hex.
// - Jamás expone artistic_notes, editorial_note, image_url (365d), storage_path
//   ni textos libres contaminados en fabric_swatch.
// - Cero acciones de aprobación (P4), descarga (P7) ni mensajería (P6).
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    ImageSourcePropType,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { PortalMediaSlotState } from '../../hooks/usePortalSignedMedia';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import {
    PortalCreationMoodboardView,
    PortalMediaSignerKind,
    PortalMoodboardItemView,
    PortalResponsiveMetrics,
    PortalViewReadResult,
} from '../../types/portal';
import {
    classifyPortalP2SectionState,
    formatPortalColorFinish,
    formatPortalColorRole,
    formatPortalMoodboardItemType,
    formatPortalMoodboardStatus,
    formatPortalNecklineLabel,
    formatPortalSilhouetteLabel,
    formatPortalSleeveLabel,
    groupPortalMoodboardData,
    isPortalSafeEditorialImageKey,
    isValidHexColor,
} from '../../utils/portalSketchesAndFabrics';

const PORTAL_EDITORIAL_GARMENT_IMAGES: Record<string, ImageSourcePropType> = {
    jacket: require('../../../assets/garments/jacket.jpg'),
    bodice: require('../../../assets/garments/bodice.jpg'),
    dress: require('../../../assets/garments/dress.jpg'),
    coat: require('../../../assets/garments/coat.jpg'),
    corset: require('../../../assets/garments/corset.jpg'),
    skirt: require('../../../assets/garments/skirt.jpg'),
    pants: require('../../../assets/garments/pants.jpg'),
    blouse: require('../../../assets/garments/blouse.jpg'),
    shirt: require('../../../assets/garments/shirt.jpg'),
    sleeve: require('../../../assets/garments/sleeve.jpg'),
};

export interface CreationDesignMoodboardSectionProps {
    moodboardsResult: PortalViewReadResult<PortalCreationMoodboardView[]> | null;
    itemsResult: PortalViewReadResult<PortalMoodboardItemView[]> | null;
    responsive: PortalResponsiveMetrics;
    isLoading?: boolean;
    onRetry?: () => void;
    getMediaSlot?: (
        mediaKind: PortalMediaSignerKind,
        entityId: string
    ) => PortalMediaSlotState | null;
    requestMediaUrl?: (
        mediaKind: PortalMediaSignerKind,
        entityId: string,
        opts?: { forceRefresh?: boolean }
    ) => void;
    handleImageLoadError?: (mediaKind: PortalMediaSignerKind, entityId: string) => void;
}

export const CreationDesignMoodboardSection: React.FC<CreationDesignMoodboardSectionProps> = ({
    moodboardsResult,
    itemsResult,
    responsive,
    isLoading = false,
    onRetry,
    getMediaSlot,
    requestMediaUrl,
    handleImageLoadError,
}) => {
    const [selectedItem, setSelectedItem] = useState<PortalMoodboardItemView | null>(null);

    const boardState = classifyPortalP2SectionState(moodboardsResult, isLoading);
    const itemsState = classifyPortalP2SectionState(itemsResult, isLoading);

    const gallery = useMemo(() => {
        return groupPortalMoodboardData({
            moodboards: moodboardsResult?.ok ? moodboardsResult.data : [],
            items: itemsResult?.ok ? itemsResult.data : [],
        });
    }, [itemsResult, moodboardsResult]);

    useEffect(() => {
        if (!requestMediaUrl || boardState !== 'ready') return;
        for (const group of gallery.groups) {
            for (const item of group.items) {
                if (item.has_storage_image) {
                    requestMediaUrl('moodboard_item', item.id);
                }
            }
        }
    }, [boardState, gallery.groups, requestMediaUrl]);

    useEffect(() => {
        if (!selectedItem || Platform.OS !== 'web' || typeof window === 'undefined') return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setSelectedItem(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedItem]);

    const handleOpenItem = (item: PortalMoodboardItemView) => {
        if (item.has_storage_image && requestMediaUrl) {
            requestMediaUrl('moodboard_item', item.id);
        }
        setSelectedItem(item);
    };

    const gridWidthPercent = responsive.isMobile ? '100%' : '48.5%';

    const renderMoodboardMedia = (
        item: PortalMoodboardItemView,
        height: number,
        resizeMode: 'cover' | 'contain' = 'cover'
    ) => {
        const safeHex = isValidHexColor(item.color_hex);
        const containCanvasStyle =
            resizeMode === 'contain' ? { backgroundColor: '#FAF8F4' } : null;

        if (item.has_storage_image) {
            const slot = getMediaSlot ? getMediaSlot('moodboard_item', item.id) : null;
            if (slot?.signedUrl) {
                return (
                    <Image
                        source={{ uri: slot.signedUrl }}
                        style={[styles.mediaImage, containCanvasStyle, { height }]}
                        resizeMode={resizeMode}
                        onError={() =>
                            handleImageLoadError && handleImageLoadError('moodboard_item', item.id)
                        }
                    />
                );
            }

            if (slot?.loading || !slot) {
                return (
                    <View style={[styles.mediaPlaceholder, { height }]}>
                        <ActivityIndicator size="small" color={colors.champagneGold} />
                        <Text style={styles.mediaPlaceholderText}>
                            Preparando vista segura...
                        </Text>
                    </View>
                );
            }

            if (
                slot.status === 'forbidden' ||
                slot.status === 'unauthorized'
            ) {
                return (
                    <View style={[styles.mediaFallbackDenied, { height }]}>
                        <Text style={styles.mediaFallbackTitle}>Vista Protegida</Text>
                        <Text style={styles.mediaPlaceholderText}>
                            Sin autorización vigente para visualizar esta imagen.
                        </Text>
                    </View>
                );
            }

            if (
                slot.status === 'backend_unavailable' ||
                slot.status === 'not_available' ||
                slot.status === 'error'
            ) {
                return (
                    <View style={[styles.mediaPlaceholder, { height }]}>
                        <Text style={styles.mediaFallbackTitle}>Imagen No Disponible</Text>
                        <Text style={styles.mediaPlaceholderText}>
                            {slot.errorMessage ||
                                'No fue posible cargar la imagen en este instante.'}
                        </Text>
                        {requestMediaUrl && (
                            <TouchableOpacity
                                style={styles.inlineRetryButton}
                                onPress={() =>
                                    requestMediaUrl('moodboard_item', item.id, {
                                        forceRefresh: true,
                                    })
                                }
                                activeOpacity={0.8}
                                accessibilityRole="button"
                                accessibilityLabel={`Reintentar imagen de ${item.title}`}
                            >
                                <Text style={styles.inlineRetryButtonText}>Reintentar imagen</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                );
            }
        }

        if (isPortalSafeEditorialImageKey(item.image_key) && item.image_key) {
            const localAsset =
                PORTAL_EDITORIAL_GARMENT_IMAGES[item.image_key.trim().toLowerCase()];
            if (localAsset) {
                return (
                    <Image
                        source={localAsset}
                        style={[styles.mediaImage, containCanvasStyle, { height }]}
                        resizeMode={resizeMode}
                    />
                );
            }
        }

        return (
            <View
                style={[
                    styles.colorTileFallback,
                    { height, backgroundColor: safeHex },
                ]}
            >
                <View style={styles.colorTileBadge}>
                    <Text style={styles.colorTileBadgeText}>
                        {formatPortalMoodboardItemType(item.item_type)}
                    </Text>
                </View>
            </View>
        );
    };

    return (
        <View style={[styles.containerCard, { padding: responsive.cardPadding }]}>
            <View style={styles.headerRow}>
                <View style={styles.headerTextWrap}>
                    <Text style={styles.sectionEyebrow}>
                        DIRECCIÓN CREATIVA, BOCETOS Y PALETA
                    </Text>
                    <Text style={styles.sectionTitle}>Moodboard de Diseño</Text>
                </View>
            </View>

            {boardState === 'loading' ? (
                <View style={styles.stateBox}>
                    <ActivityIndicator size="small" color={colors.champagneGold} />
                    <Text style={styles.stateText}>
                        Cargando bocetos y armonía cromática autorizados...
                    </Text>
                </View>
            ) : boardState === 'unauthorized' ? (
                <View style={styles.errorBox}>
                    <Text style={styles.errorTitle}>Visualización de Bocetos Restringida</Text>
                    <Text style={styles.errorText}>
                        Tu sesión o los permisos de bocetos para esta creación no autorizan esta lectura en este momento.
                    </Text>
                    {onRetry && (
                        <TouchableOpacity
                            style={styles.retryButton}
                            onPress={onRetry}
                            activeOpacity={0.85}
                            accessibilityRole="button"
                            accessibilityLabel="Reintentar verificación de bocetos"
                        >
                            <Text style={styles.retryButtonText}>REINTENTAR VERIFICACIÓN</Text>
                        </TouchableOpacity>
                    )}
                </View>
            ) : boardState === 'view_unavailable' ? (
                <View style={styles.noticeBox}>
                    <Text style={styles.noticeText}>
                        La galería de bocetos se encuentra en preparación técnica dentro del portal y estará disponible próximamente.
                    </Text>
                </View>
            ) : boardState === 'recoverable_error' ? (
                <View style={styles.errorBox}>
                    <Text style={styles.errorTitle}>No Fue Posible Consultar el Moodboard</Text>
                    <Text style={styles.errorText}>
                        {moodboardsResult?.errorMessage ||
                            'Ocurrió un inconveniente temporal al consultar la dirección creativa.'}
                    </Text>
                    {onRetry && (
                        <TouchableOpacity
                            style={styles.retryButton}
                            onPress={onRetry}
                            activeOpacity={0.85}
                            accessibilityRole="button"
                            accessibilityLabel="Reintentar carga del moodboard"
                        >
                            <Text style={styles.retryButtonText}>REINTENTAR</Text>
                        </TouchableOpacity>
                    )}
                </View>
            ) : boardState === 'empty' || gallery.totalMoodboards === 0 ? (
                <View style={styles.emptyBox}>
                    <Text style={styles.emptyTitle}>Bocetos en Curaduría del Atelier</Text>
                    <Text style={styles.emptyText}>
                        Katherine Carroll está preparando y curando los bocetos y paleta cromática para compartirlos en tu dossier.
                    </Text>
                </View>
            ) : (
                <View style={styles.boardsList}>
                    {gallery.groups.map(({ moodboard, items }) => {
                        const silhouette = formatPortalSilhouetteLabel(moodboard.silhouette_code);
                        const neckline = formatPortalNecklineLabel(moodboard.neckline_code);
                        const sleeve = formatPortalSleeveLabel(moodboard.sleeve_code);
                        const isApproved = moodboard.status === 'approved';

                        return (
                            <View key={moodboard.id} style={styles.boardBlock}>
                                <View style={styles.boardMetaHeader}>
                                    <View style={styles.boardTitleWrap}>
                                        <Text style={styles.boardTitle}>{moodboard.title}</Text>
                                        <View
                                            style={[
                                                styles.statusChip,
                                                isApproved && styles.statusChipApproved,
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.statusChipText,
                                                    isApproved && styles.statusChipTextApproved,
                                                ]}
                                            >
                                                {formatPortalMoodboardStatus(moodboard.status)}
                                            </Text>
                                        </View>
                                    </View>

                                    {moodboard.theme_concept && (
                                        <Text style={styles.conceptText}>
                                            {moodboard.theme_concept}
                                        </Text>
                                    )}
                                </View>

                                {(silhouette || neckline || sleeve) && (
                                    <View style={styles.archSection}>
                                        <Text style={styles.subLabel}>ARQUITECTURA DE PRENDA</Text>
                                        <View style={styles.chipsWrap}>
                                            {silhouette && (
                                                <View style={styles.archChip}>
                                                    <Text style={styles.archChipLabel}>SILUETA</Text>
                                                    <Text style={styles.archChipValue}>
                                                        {silhouette}
                                                    </Text>
                                                </View>
                                            )}
                                            {neckline && (
                                                <View style={styles.archChip}>
                                                    <Text style={styles.archChipLabel}>ESCOTE</Text>
                                                    <Text style={styles.archChipValue}>
                                                        {neckline}
                                                    </Text>
                                                </View>
                                            )}
                                            {sleeve && (
                                                <View style={styles.archChip}>
                                                    <Text style={styles.archChipLabel}>MANGA</Text>
                                                    <Text style={styles.archChipValue}>
                                                        {sleeve}
                                                    </Text>
                                                </View>
                                            )}
                                        </View>
                                    </View>
                                )}

                                {moodboard.color_palette.length > 0 && (
                                    <View style={styles.paletteSection}>
                                        <Text style={styles.subLabel}>PALETA CROMÁTICA</Text>
                                        <View style={styles.paletteGrid}>
                                            {moodboard.color_palette.map((sw) => (
                                                <View key={sw.id} style={styles.swatchCard}>
                                                    <View
                                                        style={[
                                                            styles.swatchCircle,
                                                            {
                                                                backgroundColor: isValidHexColor(
                                                                    sw.hex
                                                                ),
                                                            },
                                                        ]}
                                                    />
                                                    <View style={styles.swatchInfo}>
                                                        <Text style={styles.swatchName}>
                                                            {sw.name}
                                                        </Text>
                                                        <Text style={styles.swatchMeta}>
                                                            {formatPortalColorRole(sw.role)} ·{' '}
                                                            {formatPortalColorFinish(sw.finish)}
                                                        </Text>
                                                    </View>
                                                </View>
                                            ))}
                                        </View>
                                    </View>
                                )}

                                <View style={styles.gallerySection}>
                                    <Text style={styles.subLabel}>
                                        GALERÍA CURADA ({items.length})
                                    </Text>

                                    {itemsState === 'unauthorized' ? (
                                        <View style={styles.errorBox}>
                                            <Text style={styles.errorText}>
                                                Acceso restringido a los elementos del moodboard.
                                            </Text>
                                            {onRetry && (
                                                <TouchableOpacity
                                                    style={styles.retryButton}
                                                    onPress={onRetry}
                                                    activeOpacity={0.85}
                                                    accessibilityRole="button"
                                                    accessibilityLabel="Reintentar verificación de elementos del moodboard"
                                                >
                                                    <Text style={styles.retryButtonText}>
                                                        REINTENTAR VERIFICACIÓN
                                                    </Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                    ) : itemsState === 'view_unavailable' ? (
                                        <View style={styles.noticeBox}>
                                            <Text style={styles.noticeText}>
                                                Los ítems visuales estarán disponibles en cuanto el servicio esté publicado.
                                            </Text>
                                        </View>
                                    ) : itemsState === 'recoverable_error' ? (
                                        <View style={styles.errorBox}>
                                            <Text style={styles.errorText}>
                                                {itemsResult?.errorMessage ||
                                                    'No fue posible cargar las tarjetas del moodboard.'}
                                            </Text>
                                            {onRetry && (
                                                <TouchableOpacity
                                                    style={styles.retryButton}
                                                    onPress={onRetry}
                                                    activeOpacity={0.85}
                                                    accessibilityRole="button"
                                                    accessibilityLabel="Reintentar carga de tarjetas del moodboard"
                                                >
                                                    <Text style={styles.retryButtonText}>
                                                        REINTENTAR
                                                    </Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                    ) : items.length === 0 ? (
                                        <View style={styles.emptyBox}>
                                            <Text style={styles.emptyText}>
                                                Aún no hay bocetos publicados en este tablero.
                                            </Text>
                                        </View>
                                    ) : (
                                        <View style={styles.galleryGrid}>
                                            {items.map((item) => (
                                                <TouchableOpacity
                                                    key={item.id}
                                                    style={[
                                                        styles.itemCard,
                                                        { width: gridWidthPercent as any },
                                                    ]}
                                                    onPress={() => handleOpenItem(item)}
                                                    activeOpacity={0.88}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`Ampliar referencia: ${item.title}`}
                                                >
                                                    {renderMoodboardMedia(item, 170)}
                                                    <View style={styles.itemBody}>
                                                        <Text style={styles.itemTypeBadge}>
                                                            {formatPortalMoodboardItemType(
                                                                item.item_type
                                                            )}
                                                        </Text>
                                                        <Text style={styles.itemTitle}>
                                                            {item.title}
                                                        </Text>
                                                        {item.subtitle && (
                                                            <Text style={styles.itemSubtitle}>
                                                                {item.subtitle}
                                                            </Text>
                                                        )}
                                                        {item.description && (
                                                            <Text
                                                                style={styles.itemDescription}
                                                                numberOfLines={3}
                                                            >
                                                                {item.description}
                                                            </Text>
                                                        )}
                                                        <Text style={styles.inspectHint}>
                                                            Ampliar referencia →
                                                        </Text>
                                                    </View>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    )}
                                </View>
                            </View>
                        );
                    })}
                </View>
            )}

            <Modal
                visible={selectedItem !== null}
                transparent
                animationType="fade"
                onRequestClose={() => setSelectedItem(null)}
            >
                <Pressable
                    style={styles.modalBackdrop}
                    onPress={() => setSelectedItem(null)}
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar vista ampliada"
                >
                    <Pressable
                        style={[
                            styles.modalCard,
                            { maxWidth: responsive.isMobile ? '94%' : 640 },
                        ]}
                        onPress={(e) => e.stopPropagation()}
                        accessible={false}
                    >
                        {selectedItem && (
                            <ScrollView
                                contentContainerStyle={styles.modalScrollContent}
                                showsVerticalScrollIndicator={false}
                            >
                                <View style={styles.modalHeader}>
                                    <View style={styles.modalHeaderTitleWrap}>
                                        <Text style={styles.itemTypeBadge}>
                                            {formatPortalMoodboardItemType(selectedItem.item_type)}
                                        </Text>
                                        <Text style={styles.modalTitle}>
                                            {selectedItem.title}
                                        </Text>
                                    </View>
                                    <TouchableOpacity
                                        style={styles.modalCloseBtn}
                                        onPress={() => setSelectedItem(null)}
                                        activeOpacity={0.8}
                                        accessibilityRole="button"
                                        accessibilityLabel="Cerrar vista ampliada"
                                    >
                                        <Text style={styles.modalCloseText}>Cerrar</Text>
                                    </TouchableOpacity>
                                </View>

                                {renderMoodboardMedia(
                                    selectedItem,
                                    responsive.isMobile ? 340 : 460,
                                    'contain'
                                )}

                                {selectedItem.subtitle && (
                                    <Text style={styles.modalSubtitle}>
                                        {selectedItem.subtitle}
                                    </Text>
                                )}
                                {selectedItem.description && (
                                    <Text style={styles.modalDescription}>
                                        {selectedItem.description}
                                    </Text>
                                )}
                                <Text style={styles.modalFootnote}>
                                    Vista consultiva protegida · By Katherine Carroll
                                </Text>
                            </ScrollView>
                        )}
                    </Pressable>
                </Pressable>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    containerCard: {
        backgroundColor: colors.surface,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 16,
        marginBottom: 20,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    headerTextWrap: {
        flexShrink: 1,
        minWidth: 0,
        gap: 4,
    },
    sectionEyebrow: {
        fontFamily: typography.sans,
        fontSize: 10,
        letterSpacing: 1.5,
        fontWeight: '700',
        color: colors.champagneGold,
    },
    sectionTitle: {
        fontFamily: typography.serif,
        fontSize: 22,
        color: colors.atelierBlack,
    },
    stateBox: {
        paddingVertical: 20,
        alignItems: 'center',
        gap: 8,
    },
    stateText: {
        fontFamily: typography.sans,
        fontSize: 13,
        color: colors.textSecondary,
        textAlign: 'center',
    },
    emptyBox: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 16,
        gap: 6,
    },
    emptyTitle: {
        fontFamily: typography.serif,
        fontSize: 17,
        color: colors.atelierBlack,
    },
    emptyText: {
        fontFamily: typography.sans,
        fontSize: 13,
        lineHeight: 20,
        color: colors.textSecondary,
    },
    noticeBox: {
        backgroundColor: colors.ivoryWarm,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 14,
    },
    noticeText: {
        fontFamily: typography.sans,
        fontSize: 13,
        lineHeight: 19,
        color: colors.textSecondary,
    },
    errorBox: {
        backgroundColor: colors.errorBg,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.errorBorder,
        padding: 14,
        gap: 8,
        alignItems: 'flex-start',
    },
    errorTitle: {
        fontFamily: typography.sans,
        fontSize: 13,
        fontWeight: '700',
        color: colors.error,
    },
    errorText: {
        fontFamily: typography.sans,
        fontSize: 13,
        lineHeight: 19,
        color: colors.textPrimary,
    },
    retryButton: {
        backgroundColor: colors.atelierBlack,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
    },
    retryButtonText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1,
        color: colors.surface,
    },
    boardsList: {
        gap: 20,
    },
    boardBlock: {
        gap: 16,
    },
    boardMetaHeader: {
        gap: 8,
    },
    boardTitleWrap: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        minWidth: 0,
    },
    boardTitle: {
        fontFamily: typography.serif,
        fontSize: 19,
        color: colors.atelierBlack,
        flexShrink: 1,
    },
    statusChip: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    statusChipApproved: {
        backgroundColor: colors.successBg,
        borderColor: colors.successBorder,
    },
    statusChipText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        color: colors.bronze,
    },
    statusChipTextApproved: {
        color: colors.success,
    },
    conceptText: {
        fontFamily: typography.sans,
        fontSize: 14,
        lineHeight: 21,
        color: colors.textSecondary,
    },
    archSection: {
        gap: 8,
    },
    subLabel: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.3,
        color: colors.textMuted,
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    archChip: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 7,
        gap: 2,
        maxWidth: '100%',
    },
    archChipLabel: {
        fontFamily: typography.sans,
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1,
        color: colors.champagneGold,
    },
    archChipValue: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: colors.atelierBlack,
        fontWeight: '500',
    },
    paletteSection: {
        gap: 8,
    },
    paletteGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    swatchCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 8,
        minWidth: 160,
        flexGrow: 1,
    },
    swatchCircle: {
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    swatchInfo: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    swatchName: {
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    swatchMeta: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: colors.textSecondary,
    },
    gallerySection: {
        gap: 10,
    },
    galleryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    itemCard: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 12,
        overflow: 'hidden',
    },
    mediaImage: {
        width: '100%',
        backgroundColor: colors.surfaceSubtle,
    },
    mediaPlaceholder: {
        width: '100%',
        backgroundColor: colors.surfaceSubtle,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
        gap: 6,
    },
    mediaFallbackDenied: {
        width: '100%',
        backgroundColor: colors.errorBg,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
        gap: 4,
    },
    mediaFallbackTitle: {
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
        textAlign: 'center',
    },
    mediaPlaceholderText: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: colors.textSecondary,
        textAlign: 'center',
    },
    inlineRetryButton: {
        marginTop: 4,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 6,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: colors.surface,
    },
    inlineRetryButtonText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    colorTileFallback: {
        width: '100%',
        justifyContent: 'flex-end',
        padding: 12,
    },
    colorTileBadge: {
        alignSelf: 'flex-start',
        backgroundColor: 'rgba(255, 255, 255, 0.92)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    colorTileBadgeText: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    itemBody: {
        padding: 12,
        gap: 4,
    },
    itemTypeBadge: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: colors.champagneGold,
        textTransform: 'uppercase',
    },
    itemTitle: {
        fontFamily: typography.serif,
        fontSize: 16,
        color: colors.atelierBlack,
    },
    itemSubtitle: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: colors.bronze,
        fontWeight: '500',
    },
    itemDescription: {
        fontFamily: typography.sans,
        fontSize: 12,
        lineHeight: 18,
        color: colors.textSecondary,
    },
    inspectHint: {
        marginTop: 4,
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        color: colors.champagneGold,
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.72)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    modalCard: {
        width: '100%',
        maxHeight: '88%',
        backgroundColor: colors.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 18,
    },
    modalScrollContent: {
        gap: 12,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
    },
    modalHeaderTitleWrap: {
        flex: 1,
        minWidth: 0,
        gap: 4,
    },
    modalTitle: {
        fontFamily: typography.serif,
        fontSize: 20,
        color: colors.atelierBlack,
    },
    modalCloseBtn: {
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 6,
        backgroundColor: colors.ivoryWarm,
    },
    modalCloseText: {
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    modalSubtitle: {
        fontFamily: typography.sans,
        fontSize: 14,
        fontWeight: '600',
        color: colors.bronze,
    },
    modalDescription: {
        fontFamily: typography.sans,
        fontSize: 14,
        lineHeight: 21,
        color: colors.textSecondary,
    },
    modalFootnote: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 4,
    },
});
