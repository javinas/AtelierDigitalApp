// ==============================================================================
// ATELIER DIGITAL — MÓDULO 04: LIGHTBOX EDITORIAL DE RECURSO
// Archivo: src/components/design/DesignResourceLightboxModal.tsx
// ==============================================================================

import React from 'react';
import {
    Image,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import type { DesignLibraryCategory, DesignLibraryItem } from '../../types/design';
import {
    CREATION_EDITORIAL_IMAGES,
    DEFAULT_CREATION_IMAGE,
} from '../creations/creationsModel';

export interface DesignResourceLightboxModalProps {
    visible: boolean;
    item: DesignLibraryItem | null;
    onClose: () => void;
    onEdit: (item: DesignLibraryItem) => void;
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

export const DesignResourceLightboxModal: React.FC<DesignResourceLightboxModalProps> = ({
    visible,
    item,
    onClose,
    onEdit,
}) => {
    if (!visible || !item) return null;

    const imageSource = item.image_url
        ? { uri: item.image_url }
        : item.image_key && CREATION_EDITORIAL_IMAGES[item.image_key]
          ? CREATION_EDITORIAL_IMAGES[item.image_key]
          : DEFAULT_CREATION_IMAGE;

    return (
        <Modal visible transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.overlay}>
                <View style={styles.card}>
                    <View style={styles.header}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.eyebrow}>
                                {(CATEGORY_LABELS[item.category] || item.category).toUpperCase()} ·{' '}
                                {item.code}
                            </Text>
                            <Text style={styles.title}>{item.title}</Text>
                        </View>
                        {item.is_signature ? (
                            <View style={styles.signaturePill}>
                                <Text style={styles.signaturePillText}>★ Sello de Autor</Text>
                            </View>
                        ) : null}
                        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                            <Text style={styles.closeBtnText}>✕ Cerrar</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView contentContainerStyle={styles.body}>
                        <View style={styles.imageStage}>
                            <Image
                                source={imageSource}
                                style={styles.fullImage}
                                resizeMode="contain"
                            />
                        </View>

                        {item.subtitle ? (
                            <Text style={styles.subtitle}>{item.subtitle}</Text>
                        ) : null}

                        <Text style={styles.description}>{item.description}</Text>

                        {item.technical_notes ? (
                            <View style={styles.techBox}>
                                <Text style={styles.techLabel}>
                                    DIRECTRIZ TÉCNICA DE TALLER
                                </Text>
                                <Text style={styles.techText}>{item.technical_notes}</Text>
                            </View>
                        ) : null}

                        {item.tags && item.tags.length > 0 ? (
                            <View style={styles.tagsRow}>
                                {item.tags.map((tag, idx) => (
                                    <View key={`${tag}-${idx}`} style={styles.tag}>
                                        <Text style={styles.tagText}>#{tag}</Text>
                                    </View>
                                ))}
                            </View>
                        ) : null}
                    </ScrollView>

                    <View style={styles.footer}>
                        <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
                            <Text style={styles.cancelBtnText}>Cerrar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => {
                                onClose();
                                onEdit(item);
                            }}
                            style={styles.editBtn}
                        >
                            <Text style={styles.editBtnText}>✎ Editar Recurso</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.78)',
        justifyContent: 'center',
        padding: 16,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.sand,
        maxWidth: 760,
        width: '100%',
        maxHeight: '94%',
        alignSelf: 'center',
        overflow: 'hidden',
    },
    header: {
        backgroundColor: '#171411',
        paddingHorizontal: 18,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(167, 131, 80, 0.35)',
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.3,
        color: '#A78350',
        fontFamily: typography.sans,
    },
    title: {
        fontSize: 19,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.serif,
        marginTop: 2,
    },
    signaturePill: {
        backgroundColor: '#DFBD83',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    signaturePillText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#171411',
    },
    closeBtn: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.35)',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    closeBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    body: {
        padding: 18,
        gap: 12,
    },
    imageStage: {
        width: '100%',
        height: 340,
        borderRadius: 12,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: colors.sand,
        overflow: 'hidden',
    },
    fullImage: {
        width: '100%',
        height: '100%',
    },
    subtitle: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.bronze,
        fontFamily: typography.sans,
    },
    description: {
        fontSize: 14,
        color: colors.atelierBlack,
        lineHeight: 21,
        fontFamily: typography.sans,
    },
    techBox: {
        backgroundColor: '#FAF6EE',
        borderLeftWidth: 3,
        borderLeftColor: '#A78350',
        borderRadius: 8,
        padding: 12,
        gap: 4,
    },
    techLabel: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#8A6A4A',
    },
    techText: {
        fontSize: 13,
        color: '#3F352C',
        lineHeight: 19,
    },
    tagsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    tag: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },
    tagText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    footer: {
        paddingHorizontal: 18,
        paddingVertical: 13,
        borderTopWidth: 1,
        borderTopColor: colors.sand,
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        backgroundColor: colors.surface,
    },
    cancelBtn: {
        paddingVertical: 9,
        paddingHorizontal: 15,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.ivoryWarm,
    },
    cancelBtnText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    editBtn: {
        paddingVertical: 9,
        paddingHorizontal: 16,
        borderRadius: 8,
        backgroundColor: '#171411',
    },
    editBtnText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#F8F2E9',
    },
});
