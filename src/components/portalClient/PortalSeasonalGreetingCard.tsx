// ==============================================================================
// ATELIER DIGITAL — SALUDO PRIVADO DE LA MAISON EN PORTAL DE CLIENTAS VIP (M09)
// Archivo: src/components/portalClient/PortalSeasonalGreetingCard.tsx
// ==============================================================================
// Muestra un saludo editorial personalizado con el nombre de la clienta cuando
// existe un post destacado de categoría 'backstage_experiences' en The Journal.
// Respeta el formato vertical sin recortes (resizeMode="contain") e incluye
// descarga, compartir y acceso directo al Concierge VIP.
// ==============================================================================

import React, { useState } from 'react';
import {
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { typography } from '../../theme/typography';
import { EditorialPost } from '../../types/editorial';
import { PortalResponsiveMetrics } from '../../types/portal';
import { resolveEditorialImageSource } from '../../utils/editorialHelpers';
import {
    downloadEditorialPostcard,
    shareEditorialPost,
} from '../../utils/editorialShareActions';

export interface PortalSeasonalGreetingCardProps {
    post: EditorialPost;
    clientFirstName?: string | null;
    responsive: PortalResponsiveMetrics;
    onOpenConcierge: () => void;
    onOpenMaisonJournal: () => void;
}

export const PortalSeasonalGreetingCard: React.FC<PortalSeasonalGreetingCardProps> = ({
    post,
    clientFirstName,
    responsive,
    onOpenConcierge,
    onOpenMaisonJournal,
}) => {
    const [dismissed, setDismissed] = useState(false);
    const [feedback, setFeedback] = useState<string | null>(null);

    if (dismissed) return null;

    const coverSrc = resolveEditorialImageSource(post.cover_image_path);
    const greetingHeadline = clientFirstName
        ? `Querida ${clientFirstName}, un mensaje especial de Katherine Carroll para ti`
        : 'Un mensaje especial de Katherine Carroll para ti';

    const handleDownload = async () => {
        const ok = await downloadEditorialPostcard(post);
        if (ok) {
            setFeedback('Postal guardada.');
            setTimeout(() => setFeedback(null), 2600);
        }
    };

    const handleShare = async () => {
        const res = await shareEditorialPost(post, 'es');
        if (res === 'copied') {
            setFeedback('Enlace copiado para compartir.');
            setTimeout(() => setFeedback(null), 2600);
        } else if (res === 'shared') {
            setFeedback('¡Compartido!');
            setTimeout(() => setFeedback(null), 2600);
        }
    };

    const wide = !responsive.isMobile;

    return (
        <View style={styles.shell}>
            <View style={styles.topStrip}>
                <Text style={styles.eyebrow}>✦ CARTA PRIVADA DE LA MAISON · SALÓN VIP</Text>
                <TouchableOpacity
                    onPress={() => setDismissed(true)}
                    style={styles.dismissBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Ocultar saludo temporalmente"
                >
                    <Text style={styles.dismissText}>Ocultar ✕</Text>
                </TouchableOpacity>
            </View>

            <View style={[styles.body, wide && styles.bodyWide]}>
                {coverSrc ? (
                    <View style={[styles.mediaFrame, wide && styles.mediaFrameWide]}>
                        <Image
                            source={coverSrc}
                            style={[styles.postcardImg, { height: wide ? 360 : 340 }]}
                            resizeMode="contain"
                            accessibilityLabel={post.cover_image_alt_es || post.title_es}
                        />
                    </View>
                ) : null}

                <View style={[styles.copyCol, wide && styles.copyColWide]}>
                    <Text style={styles.personalGreeting}>{greetingHeadline}</Text>
                    <Text style={styles.title}>{post.title_es}</Text>
                    <View style={styles.goldRule} />
                    <Text style={styles.content}>
                        {post.content_es || post.summary_es}
                    </Text>

                    {feedback ? (
                        <View style={styles.feedbackPill}>
                            <Text style={styles.feedbackText}>✓ {feedback}</Text>
                        </View>
                    ) : null}

                    <View style={styles.actionsRow}>
                        <TouchableOpacity
                            style={styles.primaryBtn}
                            onPress={onOpenConcierge}
                            activeOpacity={0.86}
                        >
                            <Text style={styles.primaryBtnText}>✦ Escribir al Atelier</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.secondaryBtn}
                            onPress={handleDownload}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.secondaryBtnText}>⬇ Guardar postal</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.secondaryBtn}
                            onPress={handleShare}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.secondaryBtnText}>↗ Compartir</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.linkBtn}
                            onPress={onOpenMaisonJournal}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.linkBtnText}>Ver en Maison & Journal →</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    shell: {
        backgroundColor: '#FBF8F3',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#D6BE93',
        overflow: 'hidden',
        marginBottom: 18,
    },
    topStrip: {
        backgroundColor: '#171411',
        paddingHorizontal: 18,
        paddingVertical: 10,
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
    dismissBtn: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.45)',
    },
    dismissText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#E6D6BC',
    },
    body: {
        padding: 16,
        gap: 16,
    },
    bodyWide: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 20,
        gap: 22,
    },
    mediaFrame: {
        width: '100%',
        backgroundColor: '#F3ECE1',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E3D5BD',
        padding: 8,
    },
    mediaFrameWide: {
        width: 245,
    },
    postcardImg: {
        width: '100%',
        borderRadius: 8,
    },
    copyCol: {
        gap: 8,
    },
    copyColWide: {
        flex: 1,
    },
    personalGreeting: {
        fontSize: 12,
        fontWeight: '800',
        color: '#8D6A35',
        letterSpacing: 0.4,
    },
    title: {
        fontSize: 21,
        lineHeight: 27,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.serif,
    },
    goldRule: {
        width: 44,
        height: 2,
        backgroundColor: '#C8A870',
        marginVertical: 2,
    },
    content: {
        fontSize: 13.5,
        lineHeight: 21,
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
    actionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        marginTop: 6,
    },
    primaryBtn: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C8A870',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
    },
    primaryBtnText: {
        fontSize: 11.5,
        fontWeight: '800',
        color: '#F5E7CE',
    },
    secondaryBtn: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D6C2A3',
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 8,
    },
    secondaryBtnText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#171411',
    },
    linkBtn: {
        paddingHorizontal: 6,
        paddingVertical: 8,
    },
    linkBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#8D6A35',
    },
});
