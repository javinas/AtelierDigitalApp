// ==============================================================================
// ATELIER DIGITAL — MODAL FICHA DE MUSEO (PÚBLICO · LANDING Y /legado)
// Archivo: src/components/brandArchive/PublicArchiveMuseumModal.tsx
// ==============================================================================

import React, { useState } from 'react';
import {
    Image,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { PublicBrandArchiveEntry } from '../../services/publicBrandArchiveService';
import { LandingBrandArchiveConfig } from '../../types/landingConfig';
import { typography } from '../../theme/typography';

interface PublicArchiveMuseumModalProps {
    entry: PublicBrandArchiveEntry | null;
    config: LandingBrandArchiveConfig;
    isEn: boolean;
    onClose: () => void;
    onPrev?: () => void;
    onNext?: () => void;
    hasPrev?: boolean;
    hasNext?: boolean;
}

export const PublicArchiveMuseumModal: React.FC<PublicArchiveMuseumModalProps> = ({
    entry,
    config,
    isEn,
    onClose,
    onPrev,
    onNext,
    hasPrev = false,
    hasNext = false,
}) => {
    const { width } = useWindowDimensions();
    const isWide = width >= 880;
    const [slideIdx, setSlideIdx] = useState(0);

    if (!entry) return null;

    const mediaList = entry.media || [];
    const safeIdx = Math.min(slideIdx, Math.max(0, mediaList.length - 1));
    const currentMedia = mediaList[safeIdx] || null;

    const periodLabel = entry.original_published_at
        ? entry.original_published_at.slice(0, 4)
        : entry.archive_year
          ? String(entry.archive_year)
          : entry.approximate_period_label || null;

    const storyText = entry.editorial_description || entry.concept || entry.original_caption || null;

    const handleInquire = () => {
        const pieceRef = encodeURIComponent(entry.title);
        onClose();
        router.push(`/contacto?servicio=alta-costura&referencia=${pieceRef}` as any);
    };

    return (
        <Modal visible transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <View style={[styles.card, { maxWidth: isWide ? 1040 : 680 }]}>
                    {/* Cabecera Obsidian */}
                    <View style={styles.header}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                            <Text style={styles.eyebrow}>
                                {isEn ? 'HOUSE ARCHIVE · MUSEUM RECORD' : 'ARCHIVO DE LA CASA · FICHA DE MUSEO'}
                                {config.show_year && periodLabel ? ` · ${periodLabel}` : ''}
                            </Text>
                            <Text style={styles.title} numberOfLines={2}>
                                {entry.title}
                            </Text>
                        </View>
                        <View style={styles.headerActions}>
                            {onPrev && (
                                <TouchableOpacity
                                    style={[styles.navBtn, !hasPrev && styles.navBtnDisabled]}
                                    disabled={!hasPrev}
                                    onPress={() => {
                                        setSlideIdx(0);
                                        onPrev();
                                    }}
                                >
                                    <Text style={styles.navBtnText}>←</Text>
                                </TouchableOpacity>
                            )}
                            {onNext && (
                                <TouchableOpacity
                                    style={[styles.navBtn, !hasNext && styles.navBtnDisabled]}
                                    disabled={!hasNext}
                                    onPress={() => {
                                        setSlideIdx(0);
                                        onNext();
                                    }}
                                >
                                    <Text style={styles.navBtnText}>→</Text>
                                </TouchableOpacity>
                            )}
                            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                                <Text style={styles.navBtnText}>✕</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Cuerpo en 2 columnas (PC/Portátil) o apilado (Móvil/Tableta) */}
                    <View style={[styles.bodySplit, isWide && styles.bodySplitWide]}>
                        {/* Escenario Multimedia */}
                        <View style={[styles.mediaPane, isWide && styles.mediaPaneWide]}>
                            <View style={styles.stage}>
                                {currentMedia?.media_type === 'video' &&
                                currentMedia.public_url &&
                                Platform.OS === 'web' ? (
                                    React.createElement('video', {
                                        src: currentMedia.public_url,
                                        controls: true,
                                        playsInline: true,
                                        style: {
                                            width: '100%',
                                            height: isWide ? 420 : 300,
                                            backgroundColor: '#0E0C0A',
                                            objectFit: 'contain',
                                        },
                                    })
                                ) : currentMedia?.media_type === 'video' ? (
                                    <View style={styles.emptyStage}>
                                        <Text style={{ fontSize: 34 }}>🎬</Text>
                                        <Text style={styles.emptyStageText}>
                                            {isEn ? 'Archived Runway / Reel Video' : 'Video / Reel del Archivo Histórico'}
                                        </Text>
                                    </View>
                                ) : currentMedia?.public_url ? (
                                    <Image
                                        source={{ uri: currentMedia.public_url }}
                                        style={[styles.heroImg, { height: isWide ? 420 : 300 }]}
                                        resizeMode="contain"
                                    />
                                ) : (
                                    <View style={styles.emptyStage}>
                                        <Text style={{ fontSize: 32 }}>✦</Text>
                                        <Text style={styles.emptyStageText}>
                                            {isEn ? 'Editorial record without media' : 'Ficha editorial del archivo'}
                                        </Text>
                                    </View>
                                )}
                            </View>

                            {mediaList.length > 1 && (
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.thumbStrip}
                                >
                                    {mediaList.map((m, idx) => (
                                        <TouchableOpacity
                                            key={m.id}
                                            style={[
                                                styles.thumbBtn,
                                                idx === safeIdx && styles.thumbBtnActive,
                                            ]}
                                            onPress={() => setSlideIdx(idx)}
                                        >
                                            {m.media_type === 'video' ? (
                                                <Text style={{ fontSize: 16 }}>🎬</Text>
                                            ) : (
                                                <Image
                                                    source={{ uri: m.public_url }}
                                                    style={styles.thumbImg}
                                                    resizeMode="cover"
                                                />
                                            )}
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            )}
                        </View>

                        {/* Ficha Editorial */}
                        <ScrollView
                            style={[styles.infoPane, isWide && styles.infoPaneWide]}
                            contentContainerStyle={styles.infoContent}
                        >
                            {/* Metadatos clave */}
                            <View style={styles.metaGrid}>
                                {config.show_year && periodLabel && (
                                    <View style={styles.metaChip}>
                                        <Text style={styles.metaLabel}>
                                            {isEn ? 'YEAR / ERA' : 'AÑO / ÉPOCA'}
                                        </Text>
                                        <Text style={styles.metaValue}>{periodLabel}</Text>
                                    </View>
                                )}
                                {config.show_collection && entry.collection_name && (
                                    <View style={styles.metaChip}>
                                        <Text style={styles.metaLabel}>
                                            {isEn ? 'COLLECTION' : 'COLECCIÓN'}
                                        </Text>
                                        <Text style={styles.metaValue}>{entry.collection_name}</Text>
                                    </View>
                                )}
                                {config.show_category && entry.category && (
                                    <View style={styles.metaChip}>
                                        <Text style={styles.metaLabel}>
                                            {isEn ? 'CATEGORY' : 'CATEGORÍA'}
                                        </Text>
                                        <Text style={styles.metaValue}>{entry.category}</Text>
                                    </View>
                                )}
                            </View>

                            {entry.design_name ? (
                                <View style={styles.block}>
                                    <Text style={styles.blockLabel}>
                                        {isEn ? 'DESIGN NAME' : 'NOMBRE DEL DISEÑO'}
                                    </Text>
                                    <Text style={styles.blockTextStrong}>{entry.design_name}</Text>
                                </View>
                            ) : null}

                            {config.show_description && storyText ? (
                                <View style={styles.block}>
                                    <Text style={styles.blockLabel}>
                                        {isEn ? 'EDITORIAL NOTE' : 'HISTORIA & NOTA EDITORIAL'}
                                    </Text>
                                    <Text style={styles.blockText}>{storyText}</Text>
                                </View>
                            ) : null}

                            {entry.silhouette_notes ? (
                                <View style={styles.block}>
                                    <Text style={styles.blockLabel}>
                                        {isEn ? 'SILHOUETTE & CRAFT' : 'SILUETA & CONFECCIÓN'}
                                    </Text>
                                    <Text style={styles.blockText}>{entry.silhouette_notes}</Text>
                                </View>
                            ) : null}

                            {config.show_palette && entry.color_palette.length > 0 && (
                                <View style={styles.block}>
                                    <Text style={styles.blockLabel}>
                                        {isEn ? 'COLOR PALETTE' : 'PALETA CROMÁTICA'}
                                    </Text>
                                    <View style={styles.paletteRow}>
                                        {entry.color_palette.map((colorName) => (
                                            <View key={colorName} style={styles.palettePill}>
                                                <Text style={styles.palettePillText}>{colorName}</Text>
                                            </View>
                                        ))}
                                    </View>
                                </View>
                            )}

                            {entry.tags.length > 0 && (
                                <View style={styles.paletteRow}>
                                    {entry.tags.slice(0, 8).map((tag) => (
                                        <Text key={tag} style={styles.tagText}>
                                            #{tag}
                                        </Text>
                                    ))}
                                </View>
                            )}

                            {config.show_inquiry_cta && (
                                <TouchableOpacity style={styles.ctaBtn} onPress={handleInquire}>
                                    <Text style={styles.ctaBtnText}>
                                        {isEn
                                            ? config.modal_inquiry_cta_en
                                            : config.modal_inquiry_cta_es}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </ScrollView>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(14, 11, 8, 0.84)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 14,
    },
    card: {
        width: '100%',
        maxHeight: '92%',
        backgroundColor: '#FAF5EC',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.5)',
        overflow: 'hidden',
    },
    header: {
        backgroundColor: '#171411',
        paddingHorizontal: 18,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.4,
        color: '#C8A870',
    },
    title: {
        fontFamily: typography.serif,
        fontSize: 20,
        fontWeight: '700',
        color: '#FBF8F3',
        marginTop: 3,
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    navBtn: {
        width: 34,
        height: 34,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.45)',
        backgroundColor: '#25201A',
        alignItems: 'center',
        justifyContent: 'center',
    },
    navBtnDisabled: {
        opacity: 0.35,
    },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 8,
        backgroundColor: '#3A2F24',
        alignItems: 'center',
        justifyContent: 'center',
    },
    navBtnText: {
        color: '#FBF8F3',
        fontSize: 14,
        fontWeight: '800',
    },
    bodySplit: {
        flexShrink: 1,
    },
    bodySplitWide: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    mediaPane: {
        backgroundColor: '#110E0B',
    },
    mediaPaneWide: {
        flex: 1.15,
        justifyContent: 'center',
    },
    stage: {
        width: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#110E0B',
    },
    heroImg: {
        width: '100%',
    },
    emptyStage: {
        height: 260,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    emptyStageText: {
        color: '#D5C7B2',
        fontSize: 12,
    },
    thumbStrip: {
        padding: 10,
        gap: 8,
    },
    thumbBtn: {
        width: 54,
        height: 54,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.2)',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#221C16',
    },
    thumbBtnActive: {
        borderColor: '#C8A870',
    },
    thumbImg: {
        width: '100%',
        height: '100%',
    },
    infoPane: {
        maxHeight: 420,
    },
    infoPaneWide: {
        flex: 0.95,
        maxHeight: 500,
    },
    infoContent: {
        padding: 18,
        gap: 14,
    },
    metaGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    metaChip: {
        backgroundColor: '#EFE6D7',
        borderWidth: 1,
        borderColor: '#DFD0B5',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    metaLabel: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.9,
        color: '#7E6B53',
    },
    metaValue: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
        marginTop: 1,
    },
    block: {
        gap: 4,
    },
    blockLabel: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#8D6A35',
    },
    blockTextStrong: {
        fontSize: 15,
        fontWeight: '700',
        color: '#171411',
    },
    blockText: {
        fontSize: 13,
        lineHeight: 20,
        color: '#3F352C',
    },
    paletteRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    palettePill: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#C8A870',
        backgroundColor: '#FFFDF9',
    },
    palettePillText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#5C4420',
    },
    tagText: {
        fontSize: 11,
        color: '#8B7963',
    },
    ctaBtn: {
        marginTop: 6,
        backgroundColor: '#171411',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#C8A870',
        paddingVertical: 12,
        paddingHorizontal: 16,
        alignItems: 'center',
    },
    ctaBtnText: {
        color: '#FBF8F3',
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
    },
});
