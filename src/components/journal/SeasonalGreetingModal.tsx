// ==============================================================================
// ATELIER DIGITAL — MODAL DE SALUDO ESTACIONAL / CARTA DE LA MAISON (OPCIÓN 3)
// Archivo: src/components/journal/SeasonalGreetingModal.tsx
// ==============================================================================
// Se muestra 1 sola vez por sesión en la Landing Page mientras exista un artículo
// publicado y marcado como 'is_featured = true' en categoría 'backstage_experiences'
// con imagen de portada (ej. Postal de Feliz Navidad By Katherine Carroll).
// Al archivar la nota o quitar 'Destacado' en The Journal Studio, desaparece solo.
// ==============================================================================

import React, { useEffect, useState } from 'react';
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
import { SupportedLandingLanguage } from '../../i18n/landingTranslations';
import { fetchPublicEditorialBundle } from '../../services/editorialService';
import { typography } from '../../theme/typography';
import { EditorialPost } from '../../types/editorial';
import {
    pickLocalizedText,
    resolveEditorialImageSource,
} from '../../utils/editorialHelpers';
import {
    downloadEditorialPostcard,
    findActiveMaisonGreetingPost,
    shareEditorialPost,
} from '../../utils/editorialShareActions';

export interface SeasonalGreetingModalProps {
    lang: SupportedLandingLanguage;
}

function getSessionSeenKey(slug: string): string {
    return `atelier_maison_greeting_seen_${slug}`;
}

export const SeasonalGreetingModal: React.FC<SeasonalGreetingModalProps> = ({ lang }) => {
    const { width, height } = useWindowDimensions();
    const isWide = width >= 780;
    const isEn = lang === 'en';

    const [greetingPost, setGreetingPost] = useState<EditorialPost | null>(null);
    const [visible, setVisible] = useState<boolean>(false);
    const [shareFeedback, setShareFeedback] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        fetchPublicEditorialBundle()
            .then((bundle) => {
                if (!active) return;
                const match = findActiveMaisonGreetingPost(bundle.posts || []);
                if (!match) return;

                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                    try {
                        if (window.sessionStorage.getItem(getSessionSeenKey(match.slug)) === '1') {
                            return;
                        }
                    } catch {
                        // ignorar restricción de sessionStorage
                    }
                }
                setGreetingPost(match);
                setVisible(true);
            })
            .catch(() => {
                // silencioso: nunca bloquea la landing page
            });

        return () => {
            active = false;
        };
    }, []);

    if (!greetingPost || !visible) return null;

    const coverSrc = resolveEditorialImageSource(greetingPost.cover_image_path);
    const title = pickLocalizedText(lang, greetingPost.title_es, greetingPost.title_en);
    const content = pickLocalizedText(
        lang,
        greetingPost.content_es || greetingPost.summary_es,
        greetingPost.content_en || greetingPost.summary_en,
    );
    const alt =
        pickLocalizedText(
            lang,
            greetingPost.cover_image_alt_es,
            greetingPost.cover_image_alt_en,
        ) || title;

    const handleClose = () => {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
            try {
                window.sessionStorage.setItem(getSessionSeenKey(greetingPost.slug), '1');
            } catch {
                // ignorar
            }
        }
        setVisible(false);
    };

    const handleDownload = async () => {
        const ok = await downloadEditorialPostcard(greetingPost);
        if (ok) {
            setShareFeedback(isEn ? 'Postcard saved.' : 'Postal descargada.');
            setTimeout(() => setShareFeedback(null), 2600);
        }
    };

    const handleShare = async () => {
        const outcome = await shareEditorialPost(greetingPost, lang);
        if (outcome === 'copied') {
            setShareFeedback(isEn ? 'Link copied to clipboard.' : 'Enlace copiado para compartir.');
            setTimeout(() => setShareFeedback(null), 2600);
        } else if (outcome === 'shared') {
            setShareFeedback(isEn ? 'Shared!' : '¡Compartido!');
            setTimeout(() => setShareFeedback(null), 2600);
        }
    };

    const handleOpenJournal = () => {
        handleClose();
        router.push(`/journal/${greetingPost.slug}` as any);
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={handleClose}
        >
            <View style={styles.backdrop}>
                <View
                    style={[
                        styles.card,
                        {
                            maxWidth: isWide ? 860 : 440,
                            maxHeight: Math.min(height * 0.92, 740),
                        },
                    ]}
                >
                    {/* Cabecera Obsidian & Oro Champagne */}
                    <View style={styles.header}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.eyebrow}>
                                ✦ {isEn ? 'MESSAGE FROM THE MAISON' : 'MENSAJE DE LA MAISON · THE JOURNAL'}
                            </Text>
                            <Text style={styles.headerTitle} numberOfLines={2}>
                                {title}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.closeCircle}
                            onPress={handleClose}
                            accessibilityRole="button"
                            accessibilityLabel={isEn ? 'Close greeting' : 'Cerrar saludo'}
                        >
                            <Text style={styles.closeText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Contenido responsive 2 columnas en PC / apilado en móvil */}
                    <ScrollView
                        style={{ flexShrink: 1 }}
                        contentContainerStyle={[styles.body, isWide && styles.bodyWide]}
                    >
                        {coverSrc ? (
                            <View style={[styles.imageCol, isWide && styles.imageColWide]}>
                                <View style={styles.imageFrame}>
                                    <Image
                                        source={coverSrc}
                                        style={[
                                            styles.cardImage,
                                            { height: isWide ? 470 : 380 },
                                        ]}
                                        resizeMode="contain"
                                        accessibilityLabel={alt}
                                    />
                                </View>
                            </View>
                        ) : null}

                        <View style={[styles.copyCol, isWide && styles.copyColWide]}>
                            <Text style={styles.copyKicker}>
                                {isEn ? 'FROM BARRANQUILLA TO THE WORLD' : 'DESDE EL CARIBE COLOMBIANO'}
                            </Text>
                            <Text style={styles.copyHeading}>{title}</Text>
                            <View style={styles.goldRule} />
                            <Text style={styles.copyBody}>{content}</Text>

                            {shareFeedback ? (
                                <View style={styles.feedbackPill}>
                                    <Text style={styles.feedbackText}>✓ {shareFeedback}</Text>
                                </View>
                            ) : null}

                            <View style={styles.utilityRow}>
                                <TouchableOpacity
                                    style={styles.utilityBtn}
                                    onPress={handleDownload}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.utilityBtnText}>
                                        ⬇ {isEn ? 'Save Postcard' : 'Guardar postal'}
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.utilityBtn}
                                    onPress={handleShare}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.utilityBtnText}>
                                        ↗ {isEn ? 'Share' : 'Compartir'}
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.ctaRow}>
                                <TouchableOpacity
                                    style={styles.primaryCta}
                                    onPress={handleClose}
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.primaryCtaText}>
                                        {isEn ? 'ENTER THE ATELIER →' : 'ENTRAR AL ATELIER →'}
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.secondaryCta}
                                    onPress={handleOpenJournal}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.secondaryCtaText}>
                                        {isEn ? 'Read in The Journal' : 'Ver en The Journal'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(17, 14, 11, 0.78)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    card: {
        width: '100%',
        backgroundColor: '#FBF8F3',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#C8A870',
        overflow: 'hidden',
    },
    header: {
        backgroundColor: '#171411',
        paddingHorizontal: 20,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#362D24',
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.4,
        color: '#C8A870',
        marginBottom: 2,
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: '#FAF6EE',
        fontFamily: typography.serif,
    },
    closeCircle: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: 'rgba(255, 255, 255, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.5)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#FAF6EE',
    },
    body: {
        padding: 18,
        gap: 18,
    },
    bodyWide: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 22,
        gap: 24,
    },
    imageCol: {
        width: '100%',
    },
    imageColWide: {
        flex: 0.95,
    },
    imageFrame: {
        backgroundColor: '#F2EAE0',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2D4BC',
        padding: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardImage: {
        width: '100%',
        borderRadius: 8,
    },
    copyCol: {
        gap: 10,
    },
    copyColWide: {
        flex: 1.05,
    },
    copyKicker: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.4,
        color: '#9A7846',
    },
    copyHeading: {
        fontSize: 22,
        lineHeight: 28,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.serif,
    },
    goldRule: {
        width: 48,
        height: 2,
        backgroundColor: '#C8A870',
        marginVertical: 2,
    },
    copyBody: {
        fontSize: 14,
        lineHeight: 22,
        color: '#3F372F',
    },
    feedbackPill: {
        alignSelf: 'flex-start',
        backgroundColor: '#EEF7F0',
        borderWidth: 1,
        borderColor: '#B9DEC2',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    feedbackText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#215B32',
    },
    utilityRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 4,
    },
    utilityBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#D6C2A3',
        backgroundColor: '#FFFFFF',
    },
    utilityBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
    },
    ctaRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 8,
    },
    primaryCta: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C8A870',
        paddingHorizontal: 18,
        paddingVertical: 12,
        borderRadius: 8,
    },
    primaryCtaText: {
        fontSize: 11.5,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#F5E7CE',
    },
    secondaryCta: {
        backgroundColor: '#FAF2E4',
        borderWidth: 1,
        borderColor: '#C8A870',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 8,
    },
    secondaryCtaText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#6E5125',
    },
});
