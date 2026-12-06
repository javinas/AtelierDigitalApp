// ==============================================================================
// ATELIER DIGITAL — LIGHTBOX EDITORIAL DE GALERÍA (THE JOURNAL)
// Archivo: src/components/journal/EditorialLightboxModal.tsx
// ==============================================================================
// Visualizador a pantalla completa con proporción exacta (sin recortar textos
// ni logotipos de piezas promocionales), navegación anterior/siguiente y soporte
// de teclado en web.
// ==============================================================================

import React, { useEffect } from 'react';
import {
    Image,
    Modal,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { EditorialGalleryImage } from '../../types/editorial';
import {
    pickLocalizedText,
    resolveEditorialImageSource,
} from '../../utils/editorialHelpers';
import { SupportedLandingLanguage } from '../../i18n/landingTranslations';

export interface EditorialLightboxModalProps {
    visible: boolean;
    images: EditorialGalleryImage[];
    activeIndex: number;
    lang: SupportedLandingLanguage;
    onClose: () => void;
    onChangeIndex: (nextIndex: number) => void;
}

export function EditorialLightboxModal({
    visible,
    images,
    activeIndex,
    lang,
    onClose,
    onChangeIndex,
}: EditorialLightboxModalProps) {
    const { width, height } = useWindowDimensions();
    const total = images.length;
    const safeIndex = total > 0 ? Math.max(0, Math.min(activeIndex, total - 1)) : 0;
    const current = total > 0 ? images[safeIndex] : null;

    useEffect(() => {
        if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            } else if (e.key === 'ArrowRight' && total > 1) {
                onChangeIndex((safeIndex + 1) % total);
            } else if (e.key === 'ArrowLeft' && total > 1) {
                onChangeIndex((safeIndex - 1 + total) % total);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [visible, safeIndex, total, onClose, onChangeIndex]);

    if (!visible || !current) return null;

    const imgSource = resolveEditorialImageSource(current.image_path);
    const caption = pickLocalizedText(lang, current.caption_es, current.caption_en);
    const alt = pickLocalizedText(lang, current.alt_es, current.alt_en) || caption;

    const frameMaxHeight = Math.max(260, Math.min(height * 0.74, 780));
    const frameMaxWidth = Math.max(280, Math.min(width - 48, 920));

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onClose}
        >
            <View style={styles.backdrop}>
                {/* Barra superior */}
                <View style={styles.topBar}>
                    <Text style={styles.counterText}>
                        {String(safeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
                    </Text>
                    <Text style={styles.brandMark}>BY KATHERINE CARROLL · THE JOURNAL</Text>
                    <TouchableOpacity
                        style={styles.closeBtn}
                        onPress={onClose}
                        activeOpacity={0.8}
                        accessibilityLabel={lang === 'en' ? 'Close gallery' : 'Cerrar galería'}
                    >
                        <Text style={styles.closeBtnText}>✕</Text>
                    </TouchableOpacity>
                </View>

                {/* Imagen principal sin recortes */}
                <View style={styles.stage}>
                    {total > 1 ? (
                        <TouchableOpacity
                            style={styles.navBtn}
                            onPress={() => onChangeIndex((safeIndex - 1 + total) % total)}
                            activeOpacity={0.85}
                            accessibilityLabel={lang === 'en' ? 'Previous photo' : 'Fotografía anterior'}
                        >
                            <Text style={styles.navBtnText}>‹</Text>
                        </TouchableOpacity>
                    ) : null}

                    <View
                        style={[
                            styles.imageFrame,
                            { width: frameMaxWidth, height: frameMaxHeight },
                        ]}
                    >
                        {imgSource ? (
                            <Image
                                source={imgSource}
                                style={styles.fullImage}
                                resizeMode="contain"
                                accessibilityLabel={alt}
                            />
                        ) : (
                            <View style={styles.emptyImage}>
                                <Text style={styles.emptyImageText}>
                                    {lang === 'en' ? 'Image unavailable' : 'Imagen no disponible'}
                                </Text>
                            </View>
                        )}
                    </View>

                    {total > 1 ? (
                        <TouchableOpacity
                            style={styles.navBtn}
                            onPress={() => onChangeIndex((safeIndex + 1) % total)}
                            activeOpacity={0.85}
                            accessibilityLabel={lang === 'en' ? 'Next photo' : 'Siguiente fotografía'}
                        >
                            <Text style={styles.navBtnText}>›</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>

                {/* Pie editorial */}
                <View style={styles.captionBar}>
                    {caption ? <Text style={styles.captionText}>{caption}</Text> : null}
                    {total > 1 ? (
                        <View style={styles.dotsRow}>
                            {images.map((item, idx) => (
                                <TouchableOpacity
                                    key={item.id}
                                    onPress={() => onChangeIndex(idx)}
                                    style={[
                                        styles.dot,
                                        idx === safeIndex && styles.dotActive,
                                    ]}
                                    accessibilityLabel={`${idx + 1}`}
                                />
                            ))}
                        </View>
                    ) : null}
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(16, 13, 10, 0.96)',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 18,
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        maxWidth: 1120,
        width: '100%',
        alignSelf: 'center',
    },
    counterText: {
        color: colors.champagneGold,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 2,
        fontFamily: typography.sans,
    },
    brandMark: {
        color: 'rgba(249, 246, 240, 0.72)',
        fontSize: 10,
        letterSpacing: 2.5,
        fontWeight: '600',
        fontFamily: typography.sans,
        textAlign: 'center',
        flex: 1,
    },
    closeBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        borderWidth: 1,
        borderColor: 'rgba(194, 161, 108, 0.45)',
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeBtnText: {
        color: colors.ivoryWarm,
        fontSize: 16,
        fontWeight: '600',
    },
    stage: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        marginVertical: 12,
    },
    navBtn: {
        width: 42,
        height: 42,
        borderRadius: 21,
        borderWidth: 1,
        borderColor: 'rgba(194, 161, 108, 0.45)',
        backgroundColor: 'rgba(23, 20, 17, 0.85)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    navBtnText: {
        color: colors.champagneGold,
        fontSize: 26,
        lineHeight: 28,
        fontWeight: '300',
    },
    imageFrame: {
        flexShrink: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    fullImage: {
        width: '100%',
        height: '100%',
    },
    emptyImage: {
        padding: 24,
        borderWidth: 1,
        borderColor: 'rgba(194, 161, 108, 0.3)',
        borderRadius: 4,
    },
    emptyImageText: {
        color: colors.sand,
        fontSize: 13,
    },
    captionBar: {
        maxWidth: 780,
        width: '100%',
        alignSelf: 'center',
        alignItems: 'center',
        gap: 10,
        paddingBottom: 6,
    },
    captionText: {
        color: colors.ivoryWarm,
        fontSize: 13,
        lineHeight: 20,
        textAlign: 'center',
        fontFamily: typography.sans,
    },
    dotsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    dot: {
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: 'rgba(229, 217, 200, 0.32)',
    },
    dotActive: {
        width: 22,
        backgroundColor: colors.champagneGold,
    },
});
