// ==============================================================================
// ATELIER DIGITAL — SELECCIÓN TEXTIL CURADA M05 -> M09 P2 (CONSULTIVO)
// Archivo: src/components/portalClient/CreationFabricSelectionSection.tsx
// ==============================================================================
// Sección editorial consultiva (solo lectura) para una creación autorizada con
// permiso creations:view + fabrics:view:
// - Consume exclusivamente la proyección curada de v_portal_creation_materials
//   (deduplicada por (creation_id, material_id)).
// - Muestra únicamente atributos técnicos/sensoriales aptos para la clienta:
//   nombre, categoría, composición, color, caída, gramaje, ancho y cuidados.
// - Cero precios, stock, SKU, proveedores, cantidades ni notas internas.
// - Resuelve fotografías privadas exclusivamente vía portal-media-signer.
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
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
    PortalCreationMaterialView,
    PortalMediaSignerKind,
    PortalResponsiveMetrics,
    PortalViewReadResult,
} from '../../types/portal';
import {
    classifyPortalP2SectionState,
    deduplicatePortalCreationMaterials,
    formatPortalDrapeProfile,
    formatPortalMaterialCategory,
    isValidHexColor,
} from '../../utils/portalSketchesAndFabrics';

export interface CreationFabricSelectionSectionProps {
    materialsResult: PortalViewReadResult<PortalCreationMaterialView[]> | null;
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

export const CreationFabricSelectionSection: React.FC<CreationFabricSelectionSectionProps> = ({
    materialsResult,
    responsive,
    isLoading = false,
    onRetry,
    getMediaSlot,
    requestMediaUrl,
    handleImageLoadError,
}) => {
    const [selectedMaterial, setSelectedMaterial] =
        useState<PortalCreationMaterialView | null>(null);
    const sectionState = classifyPortalP2SectionState(materialsResult, isLoading);

    const materials = useMemo(() => {
        if (!materialsResult?.ok) return [];
        return deduplicatePortalCreationMaterials(materialsResult.data);
    }, [materialsResult]);

    useEffect(() => {
        if (!requestMediaUrl || sectionState !== 'ready') return;
        for (const mat of materials) {
            if (mat.has_storage_image) {
                requestMediaUrl('material_swatch', mat.material_id);
            }
        }
    }, [materials, requestMediaUrl, sectionState]);

    useEffect(() => {
        if (!selectedMaterial || Platform.OS !== 'web' || typeof window === 'undefined') return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setSelectedMaterial(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedMaterial]);

    const handleOpenMaterial = (mat: PortalCreationMaterialView) => {
        if (mat.has_storage_image && requestMediaUrl) {
            requestMediaUrl('material_swatch', mat.material_id);
        }
        setSelectedMaterial(mat);
    };

    const cardWidthPercent = responsive.isMobile ? '100%' : '48.5%';

    const renderSwatchMedia = (
        mat: PortalCreationMaterialView,
        options?: { interactive?: boolean; height?: number; resizeMode?: 'cover' | 'contain' }
    ) => {
        const interactive = options?.interactive ?? true;
        const photoHeight = options?.height ?? 148;
        const resizeMode = options?.resizeMode ?? 'cover';
        const containCanvasStyle =
            resizeMode === 'contain' ? { backgroundColor: '#FAF8F4' } : null;

        if (mat.has_storage_image) {
            const slot = getMediaSlot ? getMediaSlot('material_swatch', mat.material_id) : null;
            if (slot?.signedUrl) {
                const imgElement = (
                    <Image
                        source={{ uri: slot.signedUrl }}
                        style={[styles.swatchPhoto, containCanvasStyle, { height: photoHeight }]}
                        resizeMode={resizeMode}
                        onError={() =>
                            handleImageLoadError &&
                            handleImageLoadError('material_swatch', mat.material_id)
                        }
                    />
                );
                if (!interactive) {
                    return imgElement;
                }
                return (
                    <TouchableOpacity
                        onPress={() => handleOpenMaterial(mat)}
                        activeOpacity={0.9}
                        accessibilityRole="button"
                        accessibilityLabel={`Ampliar muestra textil: ${mat.material_name}`}
                    >
                        {imgElement}
                    </TouchableOpacity>
                );
            }
            if (slot?.loading || !slot) {
                return (
                    <View style={styles.swatchLoadingBox}>
                        <ActivityIndicator size="small" color={colors.champagneGold} />
                        <Text style={styles.swatchLoadingText}>Preparando muestra...</Text>
                    </View>
                );
            }
            if (slot.status === 'forbidden' || slot.status === 'unauthorized') {
                return (
                    <View style={styles.swatchDeniedBox}>
                        <Text style={styles.swatchLoadingText}>
                            Sin autorización vigente para la foto textil.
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
                    <View style={styles.swatchLoadingBox}>
                        <Text style={styles.swatchLoadingText}>
                            {slot.errorMessage || 'Foto textil temporalmente no disponible.'}
                        </Text>
                        {requestMediaUrl && (
                            <TouchableOpacity
                                style={styles.inlineRetryBtn}
                                onPress={() =>
                                    requestMediaUrl('material_swatch', mat.material_id, {
                                        forceRefresh: true,
                                    })
                                }
                                activeOpacity={0.8}
                                accessibilityRole="button"
                                accessibilityLabel={`Reintentar foto textil de ${mat.material_name}`}
                            >
                                <Text style={styles.inlineRetryBtnText}>Reintentar foto</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                );
            }
        }

        return null;
    };

    return (
        <View style={[styles.containerCard, { padding: responsive.cardPadding }]}>
            <View style={styles.headerWrap}>
                <Text style={styles.sectionEyebrow}>SELECCIÓN TEXTIL DE ATELIER</Text>
                <Text style={styles.sectionTitle}>Telas y Materiales Seleccionados</Text>
            </View>

            {sectionState === 'loading' ? (
                <View style={styles.stateBox}>
                    <ActivityIndicator size="small" color={colors.champagneGold} />
                    <Text style={styles.stateText}>
                        Cargando selección textil curada...
                    </Text>
                </View>
            ) : sectionState === 'unauthorized' ? (
                <View style={styles.errorBox}>
                    <Text style={styles.errorTitle}>Selección Textil Restringida</Text>
                    <Text style={styles.errorText}>
                        Tus permisos actuales no autorizan la consulta de telas para esta prenda.
                    </Text>
                    {onRetry && (
                        <TouchableOpacity
                            style={styles.retryButton}
                            onPress={onRetry}
                            activeOpacity={0.85}
                            accessibilityRole="button"
                            accessibilityLabel="Reintentar verificación de selección textil"
                        >
                            <Text style={styles.retryButtonText}>REINTENTAR VERIFICACIÓN</Text>
                        </TouchableOpacity>
                    )}
                </View>
            ) : sectionState === 'view_unavailable' ? (
                <View style={styles.noticeBox}>
                    <Text style={styles.noticeText}>
                        La ficha textil del portal se encuentra en preparación técnica y estará disponible próximamente.
                    </Text>
                </View>
            ) : sectionState === 'recoverable_error' ? (
                <View style={styles.errorBox}>
                    <Text style={styles.errorTitle}>No Fue Posible Consultar las Telas</Text>
                    <Text style={styles.errorText}>
                        {materialsResult?.errorMessage ||
                            'Ocurrió un inconveniente temporal al cargar la selección textil.'}
                    </Text>
                    {onRetry && (
                        <TouchableOpacity
                            style={styles.retryButton}
                            onPress={onRetry}
                            activeOpacity={0.85}
                            accessibilityRole="button"
                            accessibilityLabel="Reintentar carga de telas y materiales"
                        >
                            <Text style={styles.retryButtonText}>REINTENTAR</Text>
                        </TouchableOpacity>
                    )}
                </View>
            ) : sectionState === 'empty' || materials.length === 0 ? (
                <View style={styles.emptyBox}>
                    <Text style={styles.emptyTitle}>Selección Textil en Curaduría</Text>
                    <Text style={styles.emptyText}>
                        El atelier aún no ha vinculado muestras textiles publicadas para esta creación.
                    </Text>
                </View>
            ) : (
                <View style={styles.cardsGrid}>
                    {materials.map((mat) => {
                        const drapeLabel = formatPortalDrapeProfile(mat.drape_profile);
                        const hasColor = Boolean(mat.color_name || mat.color_code);

                        return (
                            <View
                                key={`${mat.creation_id}:${mat.material_id}`}
                                style={[styles.materialCard, { width: cardWidthPercent as any }]}
                            >
                                {renderSwatchMedia(mat)}

                                <View style={styles.cardBody}>
                                    <View style={styles.topRow}>
                                        <Text style={styles.categoryBadge}>
                                            {formatPortalMaterialCategory(mat.category)}
                                        </Text>
                                        {hasColor && (
                                            <View style={styles.colorPill}>
                                                <View
                                                    style={[
                                                        styles.colorDot,
                                                        {
                                                            backgroundColor: isValidHexColor(
                                                                mat.color_code
                                                            ),
                                                        },
                                                    ]}
                                                />
                                                <Text style={styles.colorNameText}>
                                                    {mat.color_name || mat.color_code}
                                                </Text>
                                            </View>
                                        )}
                                    </View>

                                    <Text style={styles.materialName}>{mat.material_name}</Text>

                                    {mat.composition && (
                                        <View style={styles.specRow}>
                                            <Text style={styles.specLabel}>Composición</Text>
                                            <Text style={styles.specValue}>{mat.composition}</Text>
                                        </View>
                                    )}

                                    {drapeLabel && (
                                        <View style={styles.specRow}>
                                            <Text style={styles.specLabel}>Caída</Text>
                                            <Text style={styles.specValue}>{drapeLabel}</Text>
                                        </View>
                                    )}

                                    {mat.weight_gsm !== null && (
                                        <View style={styles.specRow}>
                                            <Text style={styles.specLabel}>Gramaje</Text>
                                            <Text style={styles.specValue}>
                                                {mat.weight_gsm} g/m²
                                            </Text>
                                        </View>
                                    )}

                                    {mat.width_cm !== null && (
                                        <View style={styles.specRow}>
                                            <Text style={styles.specLabel}>Ancho de tejido</Text>
                                            <Text style={styles.specValue}>{mat.width_cm} cm</Text>
                                        </View>
                                    )}

                                    {mat.care_instructions && (
                                        <View style={styles.careBox}>
                                            <Text style={styles.careLabel}>
                                                CUIDADO RECOMENDADO
                                            </Text>
                                            <Text style={styles.careText}>
                                                {mat.care_instructions}
                                            </Text>
                                        </View>
                                    )}

                                    {mat.has_storage_image &&
                                        Boolean(
                                            getMediaSlot?.('material_swatch', mat.material_id)
                                                ?.signedUrl
                                        ) && (
                                            <TouchableOpacity
                                                onPress={() => handleOpenMaterial(mat)}
                                                activeOpacity={0.8}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Ampliar fotografía textil de ${mat.material_name}`}
                                            >
                                                <Text style={styles.inspectHint}>
                                                    Ampliar muestra textil →
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                </View>
                            </View>
                        );
                    })}
                </View>
            )}

            <Modal
                visible={selectedMaterial !== null}
                transparent
                animationType="fade"
                onRequestClose={() => setSelectedMaterial(null)}
            >
                <Pressable
                    style={styles.modalBackdrop}
                    onPress={() => setSelectedMaterial(null)}
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar vista ampliada de muestra textil"
                >
                    <Pressable
                        style={[
                            styles.modalCard,
                            { maxWidth: responsive.isMobile ? '94%' : 620 },
                        ]}
                        onPress={(e) => e.stopPropagation()}
                        accessible={false}
                    >
                        {selectedMaterial && (
                            <ScrollView
                                contentContainerStyle={styles.modalScrollContent}
                                showsVerticalScrollIndicator={false}
                            >
                                <View style={styles.modalHeader}>
                                    <View style={styles.modalHeaderTitleWrap}>
                                        <Text style={styles.categoryBadge}>
                                            {formatPortalMaterialCategory(
                                                selectedMaterial.category
                                            )}
                                        </Text>
                                        <Text style={styles.modalTitle}>
                                            {selectedMaterial.material_name}
                                        </Text>
                                    </View>
                                    <TouchableOpacity
                                        style={styles.modalCloseBtn}
                                        onPress={() => setSelectedMaterial(null)}
                                        activeOpacity={0.8}
                                        accessibilityRole="button"
                                        accessibilityLabel="Cerrar vista ampliada"
                                    >
                                        <Text style={styles.modalCloseText}>Cerrar</Text>
                                    </TouchableOpacity>
                                </View>

                                {renderSwatchMedia(selectedMaterial, {
                                    interactive: false,
                                    height: responsive.isMobile ? 300 : 420,
                                    resizeMode: 'contain',
                                })}

                                {selectedMaterial.composition && (
                                    <Text style={styles.modalSubtitle}>
                                        Composición: {selectedMaterial.composition}
                                    </Text>
                                )}
                                {selectedMaterial.care_instructions && (
                                    <Text style={styles.modalDescription}>
                                        {selectedMaterial.care_instructions}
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
    headerWrap: {
        gap: 4,
        minWidth: 0,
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
    cardsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    materialCard: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 12,
        overflow: 'hidden',
    },
    swatchPhoto: {
        width: '100%',
        height: 148,
        backgroundColor: colors.surfaceSubtle,
    },
    swatchLoadingBox: {
        width: '100%',
        height: 112,
        backgroundColor: colors.surfaceSubtle,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
        gap: 6,
    },
    swatchDeniedBox: {
        width: '100%',
        height: 92,
        backgroundColor: colors.errorBg,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
    },
    swatchLoadingText: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: colors.textSecondary,
        textAlign: 'center',
    },
    inlineRetryBtn: {
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 6,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: colors.surface,
    },
    inlineRetryBtnText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    cardBody: {
        padding: 14,
        gap: 8,
    },
    topRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
        minWidth: 0,
    },
    categoryBadge: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: colors.champagneGold,
        textTransform: 'uppercase',
    },
    colorPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    colorDot: {
        width: 11,
        height: 11,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.border,
    },
    colorNameText: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: colors.atelierBlack,
    },
    materialName: {
        fontFamily: typography.serif,
        fontSize: 17,
        color: colors.atelierBlack,
    },
    specRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 8,
        borderBottomWidth: 1,
        borderBottomColor: colors.sand,
        paddingBottom: 5,
    },
    specLabel: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: colors.textMuted,
    },
    specValue: {
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '500',
        color: colors.atelierBlack,
        flexShrink: 1,
        minWidth: 0,
        textAlign: 'right',
    },
    careBox: {
        backgroundColor: colors.surface,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 10,
        gap: 4,
        marginTop: 2,
    },
    careLabel: {
        fontFamily: typography.sans,
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: colors.champagneGold,
    },
    careText: {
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
