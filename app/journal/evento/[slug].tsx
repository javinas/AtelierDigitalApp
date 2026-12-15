// ==============================================================================
// ATELIER DIGITAL — RUTA PÚBLICA INDEXABLE: /journal/evento/[slug]
// Archivo: app/journal/evento/[slug].tsx
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Linking,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import PublicHeader from '../../../src/components/PublicHeader';
import PublicFooter from '../../../src/components/PublicFooter';
import {
    LandingLanguageProvider,
    useLandingLanguage,
} from '../../../src/context/LandingLanguageContext';
import { LanguageSelector } from '../../../src/components/LanguageSelector';
import { EditorialLightboxModal } from '../../../src/components/journal/EditorialLightboxModal';
import { EventTimelineBar } from '../../../src/components/journal/EventTimelineBar';
import { fetchPublicEventBySlug } from '../../../src/services/editorialService';
import {
    EDITORIAL_CATEGORY_LABELS,
    EDITORIAL_EVENT_STATUS_LABELS,
    EditorialEvent,
    EditorialGalleryImage,
    EditorialPost,
} from '../../../src/types/editorial';
import {
    formatEditorialDate,
    getEditorialImageAspectRatio,
    pickLocalizedText,
    resolveEditorialImagePublicUrl,
    resolveEditorialImageSource,
} from '../../../src/utils/editorialHelpers';
import { applyEditorialSeoMetadata } from '../../../src/utils/editorialSeo';
import {
    trackGalleryInteraction,
    trackImageInteraction,
    trackRunway7ContentView,
} from '../../../src/services/webAnalyticsTracker';
import { colors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';

function EventDetailContent() {
    const params = useLocalSearchParams<{ slug?: string }>();
    const slug = typeof params.slug === 'string' ? params.slug : '';
    const { language } = useLandingLanguage();
    const isEn = language === 'en';
    const { width } = useWindowDimensions();
    const isDesktop = width >= 960;

    const [event, setEvent] = useState<EditorialEvent | null>(null);
    const [relatedPosts, setRelatedPosts] = useState<EditorialPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [lightboxVisible, setLightboxVisible] = useState(false);
    const [lightboxIndex, setLightboxIndex] = useState(0);

    useEffect(() => {
        let active = true;
        (async () => {
            setLoading(true);
            const res = await fetchPublicEventBySlug(slug);
            if (!active) return;
            setEvent(res.event);
            setRelatedPosts(res.relatedPosts);
            setLoading(false);
            if (res.event?.slug) {
                trackRunway7ContentView(res.event.slug);
            }
        })();
        return () => {
            active = false;
        };
    }, [slug]);

    useEffect(() => {
        if (!event) return;
        const seoTitle =
            pickLocalizedText(language, event.seo_title_es, event.seo_title_en) ||
            `${pickLocalizedText(language, event.title_es, event.title_en)} | By Katherine Carroll`;
        const seoDesc =
            pickLocalizedText(language, event.seo_description_es, event.seo_description_en) ||
            pickLocalizedText(language, event.summary_es, event.summary_en);
        applyEditorialSeoMetadata({
            title: seoTitle,
            description: seoDesc,
            lang: language,
            path: `/journal/evento/${event.slug}`,
            ogType: 'article',
            ogImageUrl: resolveEditorialImagePublicUrl(event.hero_image_path),
        });
    }, [event, language]);

    const lightboxImages = useMemo<EditorialGalleryImage[]>(() => {
        if (!event) return [];
        const hero: EditorialGalleryImage = {
            id: `${event.id}-hero`,
            image_path: event.hero_image_path,
            alt_es: event.hero_image_alt_es || event.title_es,
            alt_en: event.hero_image_alt_en || event.title_en,
            caption_es: `${event.title_es} · ${event.subtitle_es}`,
            caption_en: `${event.title_en} · ${event.subtitle_en}`,
            aspect_ratio: getEditorialImageAspectRatio(event.hero_image_path),
            sort_order: 0,
        };
        return [hero, ...event.gallery];
    }, [event]);

    const paragraphs = useMemo(() => {
        if (!event) return [];
        const body = pickLocalizedText(language, event.content_es, event.content_en);
        return body
            .split(/\n{2,}/)
            .map((p) => p.trim())
            .filter(Boolean);
    }, [event, language]);

    return (
        <ScrollView
            style={styles.root}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
        >
            <StatusBar style="light" />
            <PublicHeader currentRoute="journal" />

            <View style={styles.topUtilityBar}>
                <View style={styles.topUtilityInner}>
                    <TouchableOpacity
                        style={styles.backLink}
                        onPress={() => router.push('/journal' as any)}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.backLinkText}>
                            ← {isEn ? 'Back to The Journal' : 'Volver a El Journal'}
                        </Text>
                    </TouchableOpacity>
                    <LanguageSelector />
                </View>
            </View>

            {loading ? (
                <View style={styles.centerBox}>
                    <ActivityIndicator size="large" color={colors.champagneGold} />
                </View>
            ) : !event ? (
                <View style={styles.centerBox}>
                    <Text style={styles.notFoundTitle}>
                        {isEn ? 'Event not found' : 'Evento no encontrado'}
                    </Text>
                    <TouchableOpacity
                        style={styles.primaryBtn}
                        onPress={() => router.push('/journal' as any)}
                    >
                        <Text style={styles.primaryBtnText}>
                            {isEn ? 'RETURN TO THE JOURNAL' : 'VOLVER A EL JOURNAL'}
                        </Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <View style={styles.articleContainer}>
                    {/* Cabecera oscura editorial */}
                    <View style={[styles.heroCard, isDesktop && styles.heroCardDesktop]}>
                        <TouchableOpacity
                            style={[styles.heroPosterCol, isDesktop && styles.heroPosterColDesktop]}
                            onPress={() => {
                                trackImageInteraction(event.slug, 'event_poster');
                                setLightboxIndex(0);
                                setLightboxVisible(true);
                            }}
                            activeOpacity={0.92}
                        >
                            {resolveEditorialImageSource(event.hero_image_path) ? (
                                <View
                                    style={{
                                        width: '100%',
                                        aspectRatio: getEditorialImageAspectRatio(
                                            event.hero_image_path,
                                        ),
                                        position: 'relative',
                                        overflow: 'hidden',
                                    }}
                                >
                                    <Image
                                        source={resolveEditorialImageSource(event.hero_image_path)!}
                                        style={{ width: '100%', height: '100%' }}
                                        resizeMode="contain"
                                        accessibilityLabel={pickLocalizedText(
                                            language,
                                            event.hero_image_alt_es,
                                            event.hero_image_alt_en,
                                        )}
                                    />
                                </View>
                            ) : null}
                        </TouchableOpacity>

                        <View style={styles.heroInfoCol}>
                            <View style={styles.pillsRow}>
                                {event.organizer_name ? (
                                    <View style={styles.goldPill}>
                                        <Text style={styles.goldPillText}>
                                            {event.organizer_name.toUpperCase()}
                                        </Text>
                                    </View>
                                ) : null}
                                <View style={styles.darkPill}>
                                    <Text style={styles.darkPillText}>
                                        {isEn
                                            ? EDITORIAL_EVENT_STATUS_LABELS[event.event_status].labelEn
                                            : EDITORIAL_EVENT_STATUS_LABELS[event.event_status].labelEs}
                                    </Text>
                                </View>
                            </View>

                            <Text style={[styles.eventTitle, isDesktop && styles.eventTitleDesktop]}>
                                {pickLocalizedText(language, event.title_es, event.title_en)}
                            </Text>
                            <Text style={styles.eventSubtitle}>
                                {pickLocalizedText(language, event.subtitle_es, event.subtitle_en)}
                            </Text>
                            <View style={styles.goldRule} />

                            <View style={styles.factsBox}>
                                {event.collection_name ? (
                                    <Text style={styles.factRow}>
                                        <Text style={styles.factLabel}>
                                            {isEn ? 'Collection: ' : 'Colección: '}
                                        </Text>
                                        {event.collection_name}
                                    </Text>
                                ) : null}
                                {event.event_date ? (
                                    <Text style={styles.factRow}>
                                        <Text style={styles.factLabel}>
                                            {isEn ? 'Date: ' : 'Fecha: '}
                                        </Text>
                                        {formatEditorialDate(event.event_date, language)}
                                    </Text>
                                ) : null}
                                {event.event_time_label ? (
                                    <Text style={styles.factRow}>
                                        <Text style={styles.factLabel}>
                                            {isEn ? 'Time: ' : 'Hora: '}
                                        </Text>
                                        {event.event_time_label}
                                    </Text>
                                ) : null}
                                {event.location_address ? (
                                    <Text style={styles.factRow}>
                                        <Text style={styles.factLabel}>
                                            {isEn ? 'Address: ' : 'Lugar: '}
                                        </Text>
                                        {event.location_address}
                                    </Text>
                                ) : null}
                            </View>

                            <EventTimelineBar
                                status={event.event_status}
                                lang={language}
                                variant="dark"
                            />

                            {event.external_url ? (
                                <TouchableOpacity
                                    style={styles.primaryBtn}
                                    onPress={() => Linking.openURL(event.external_url!).catch(() => {})}
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.primaryBtnText}>
                                        {isEn
                                            ? 'VISIT OFFICIAL EVENT PAGE ↗'
                                            : 'VISITAR ENLACE OFICIAL DEL EVENTO ↗'}
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>

                    {/* Narrativa completa */}
                    <View style={styles.narrativeCard}>
                        <Text style={styles.narrativeEyebrow}>
                            {isEn ? 'EDITORIAL NOTE' : 'CRÓNICA EDITORIAL'}
                        </Text>
                        {paragraphs.map((para, idx) => (
                            <Text key={idx} style={styles.narrativeParagraph}>
                                {para}
                            </Text>
                        ))}
                    </View>

                    {/* Galería completa */}
                    {event.gallery.length > 0 ? (
                        <View style={styles.gallerySection}>
                            <Text style={styles.sectionHeading}>
                                {isEn ? 'Campaign & Event Gallery' : 'Galería Oficial del Evento'}
                            </Text>
                            <View style={styles.galleryGrid}>
                                {event.gallery.map((item, idx) => {
                                    const src = resolveEditorialImageSource(item.image_path);
                                    return (
                                        <TouchableOpacity
                                            key={item.id}
                                            style={[
                                                styles.galleryCard,
                                                isDesktop && styles.galleryCardDesktop,
                                            ]}
                                            onPress={() => {
                                                trackGalleryInteraction(event.slug, idx);
                                                setLightboxIndex(idx + 1);
                                                setLightboxVisible(true);
                                            }}
                                            activeOpacity={0.9}
                                        >
                                            <View
                                                style={[
                                                    styles.galleryFrame,
                                                    {
                                                        width: '100%',
                                                        height: 380,
                                                        position: 'relative',
                                                        overflow: 'hidden',
                                                    },
                                                ]}
                                            >
                                                {src ? (
                                                    <Image
                                                        source={src}
                                                        style={{ width: '100%', height: '100%' }}
                                                        resizeMode="contain"
                                                        accessibilityLabel={pickLocalizedText(
                                                            language,
                                                            item.alt_es,
                                                            item.alt_en,
                                                        )}
                                                    />
                                                ) : null}
                                            </View>
                                            <Text style={styles.galleryCaption}>
                                                {pickLocalizedText(
                                                    language,
                                                    item.caption_es,
                                                    item.caption_en,
                                                )}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    ) : null}

                    {/* Artículos relacionados */}
                    {relatedPosts.length > 0 ? (
                        <View style={styles.relatedSection}>
                            <Text style={styles.sectionHeading}>
                                {isEn ? 'Related Dispatches' : 'Publicaciones Relacionadas'}
                            </Text>
                            <View style={styles.relatedList}>
                                {relatedPosts.map((post) => (
                                    <TouchableOpacity
                                        key={post.id}
                                        style={styles.relatedCard}
                                        onPress={() => router.push(`/journal/${post.slug}` as any)}
                                        activeOpacity={0.88}
                                    >
                                        <Text style={styles.relatedCat}>
                                            {isEn
                                                ? EDITORIAL_CATEGORY_LABELS[post.category].labelEn
                                                : EDITORIAL_CATEGORY_LABELS[post.category].labelEs}
                                        </Text>
                                        <Text style={styles.relatedTitle}>
                                            {pickLocalizedText(
                                                language,
                                                post.title_es,
                                                post.title_en,
                                            )}
                                        </Text>
                                        <Text style={styles.relatedRead}>
                                            {isEn ? 'Read article →' : 'Leer publicación →'}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    ) : null}
                </View>
            )}

            <EditorialLightboxModal
                visible={lightboxVisible}
                images={lightboxImages}
                activeIndex={lightboxIndex}
                lang={language}
                onClose={() => setLightboxVisible(false)}
                onChangeIndex={setLightboxIndex}
            />

            <PublicFooter />
        </ScrollView>
    );
}

export default function EventDetailScreen() {
    return (
        <LandingLanguageProvider>
            <EventDetailContent />
        </LandingLanguageProvider>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: colors.ivoryWarm,
    },
    content: {
        flexGrow: 1,
    },
    topUtilityBar: {
        backgroundColor: '#171411',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(194, 161, 108, 0.25)',
        paddingVertical: 12,
        paddingHorizontal: 20,
    },
    topUtilityInner: {
        maxWidth: 1180,
        width: '100%',
        alignSelf: 'center',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
    },
    backLink: {
        paddingVertical: 6,
    },
    backLinkText: {
        color: colors.champagneGold,
        fontSize: 13,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    centerBox: {
        paddingVertical: 80,
        alignItems: 'center',
        gap: 18,
    },
    notFoundTitle: {
        fontSize: 22,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
    },
    articleContainer: {
        maxWidth: 1180,
        width: '100%',
        alignSelf: 'center',
        paddingHorizontal: 20,
        paddingVertical: 36,
        gap: 36,
    },
    heroCard: {
        backgroundColor: '#171411',
        borderRadius: 6,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(194, 161, 108, 0.3)',
        flexDirection: 'column',
    },
    heroCardDesktop: {
        flexDirection: 'row',
    },
    heroPosterCol: {
        backgroundColor: '#100D0B',
        padding: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroPosterColDesktop: {
        width: '38%',
        padding: 28,
        borderRightWidth: 1,
        borderRightColor: 'rgba(194, 161, 108, 0.2)',
    },
    heroPosterImg: {
        width: '100%',
        maxWidth: 340,
        borderRadius: 4,
    },
    heroInfoCol: {
        flex: 1,
        padding: 28,
        gap: 16,
        justifyContent: 'center',
    },
    pillsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    goldPill: {
        backgroundColor: 'rgba(194, 161, 108, 0.16)',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 5,
    },
    goldPillText: {
        color: colors.champagneGold,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.8,
        fontFamily: typography.sans,
    },
    darkPill: {
        backgroundColor: 'rgba(249, 246, 240, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(249, 246, 240, 0.2)',
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 5,
    },
    darkPillText: {
        color: colors.ivoryWarm,
        fontSize: 11,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    eventTitle: {
        color: colors.ivoryWarm,
        fontSize: 28,
        lineHeight: 36,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    eventTitleDesktop: {
        fontSize: 38,
        lineHeight: 46,
    },
    eventSubtitle: {
        color: colors.champagneGold,
        fontSize: 20,
        fontFamily: typography.serif,
        fontStyle: 'italic',
    },
    goldRule: {
        width: 48,
        height: 1.5,
        backgroundColor: colors.champagneGold,
    },
    factsBox: {
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
        borderWidth: 1,
        borderColor: 'rgba(194, 161, 108, 0.2)',
        borderRadius: 4,
        padding: 14,
        gap: 6,
    },
    factRow: {
        color: colors.ivoryWarm,
        fontSize: 14,
        lineHeight: 20,
        fontFamily: typography.sans,
    },
    factLabel: {
        color: colors.champagneGold,
        fontWeight: '700',
    },
    primaryBtn: {
        alignSelf: 'flex-start',
        backgroundColor: colors.champagneGold,
        paddingHorizontal: 22,
        paddingVertical: 13,
        borderRadius: 3,
    },
    primaryBtnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1.5,
        fontFamily: typography.sans,
    },
    narrativeCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 28,
        gap: 14,
    },
    narrativeEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2.5,
        color: colors.bronze,
        fontFamily: typography.sans,
    },
    narrativeParagraph: {
        fontSize: 16,
        lineHeight: 28,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
    },
    gallerySection: {
        gap: 18,
    },
    sectionHeading: {
        fontSize: 24,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    galleryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 18,
    },
    galleryCard: {
        width: '100%',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 5,
        overflow: 'hidden',
    },
    galleryCardDesktop: {
        width: '23.4%',
    },
    galleryFrame: {
        backgroundColor: '#171411',
        padding: 10,
    },
    galleryImg: {
        width: '100%',
        maxHeight: 360,
    },
    galleryCaption: {
        padding: 12,
        fontSize: 12,
        lineHeight: 18,
        color: colors.textSecondary,
        fontFamily: typography.sans,
    },
    relatedSection: {
        gap: 16,
    },
    relatedList: {
        gap: 12,
    },
    relatedCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 5,
        padding: 20,
        gap: 6,
    },
    relatedCat: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.8,
        color: colors.bronze,
        fontFamily: typography.sans,
    },
    relatedTitle: {
        fontSize: 18,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    relatedRead: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginTop: 4,
    },
});
