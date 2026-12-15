// ==============================================================================
// ATELIER DIGITAL — RUTA PÚBLICA INDEXABLE: /journal/[slug] (ARTÍCULO)
// Archivo: app/journal/[slug].tsx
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
import PublicHeader from '../../src/components/PublicHeader';
import PublicFooter from '../../src/components/PublicFooter';
import {
    LandingLanguageProvider,
    useLandingLanguage,
} from '../../src/context/LandingLanguageContext';
import { LanguageSelector } from '../../src/components/LanguageSelector';
import { EditorialLightboxModal } from '../../src/components/journal/EditorialLightboxModal';
import { fetchPublicPostBySlug } from '../../src/services/editorialService';
import {
    EDITORIAL_CATEGORY_LABELS,
    EditorialEvent,
    EditorialGalleryImage,
    EditorialPost,
} from '../../src/types/editorial';
import {
    formatEditorialDate,
    getEditorialImageAspectRatio,
    pickLocalizedText,
    resolveEditorialImagePublicUrl,
    resolveEditorialImageSource,
} from '../../src/utils/editorialHelpers';
import { applyEditorialSeoMetadata } from '../../src/utils/editorialSeo';
import {
    trackGalleryInteraction,
    trackImageInteraction,
    trackJournalArticleView,
} from '../../src/services/webAnalyticsTracker';
import { colors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';

function ArticleDetailContent() {
    const params = useLocalSearchParams<{ slug?: string }>();
    const slug = typeof params.slug === 'string' ? params.slug : '';
    const { language } = useLandingLanguage();
    const isEn = language === 'en';
    const { width } = useWindowDimensions();
    const isDesktop = width >= 960;

    const [post, setPost] = useState<EditorialPost | null>(null);
    const [relatedEvent, setRelatedEvent] = useState<EditorialEvent | null>(null);
    const [loading, setLoading] = useState(true);
    const [lightboxVisible, setLightboxVisible] = useState(false);
    const [lightboxIndex, setLightboxIndex] = useState(0);

    useEffect(() => {
        let active = true;
        (async () => {
            setLoading(true);
            const res = await fetchPublicPostBySlug(slug);
            if (!active) return;
            setPost(res.post);
            setRelatedEvent(res.relatedEvent);
            setLoading(false);
            if (res.post?.slug) {
                trackJournalArticleView(res.post.slug);
            }
        })();
        return () => {
            active = false;
        };
    }, [slug]);

    useEffect(() => {
        if (!post) return;
        const seoTitle =
            pickLocalizedText(language, post.seo_title_es, post.seo_title_en) ||
            `${pickLocalizedText(language, post.title_es, post.title_en)} | By Katherine Carroll`;
        const seoDesc =
            pickLocalizedText(language, post.seo_description_es, post.seo_description_en) ||
            pickLocalizedText(language, post.summary_es, post.summary_en);
        applyEditorialSeoMetadata({
            title: seoTitle,
            description: seoDesc,
            lang: language,
            path: `/journal/${post.slug}`,
            ogType: 'article',
            ogImageUrl: resolveEditorialImagePublicUrl(post.cover_image_path),
        });
    }, [post, language]);

    const paragraphs = useMemo(() => {
        if (!post) return [];
        const body = pickLocalizedText(language, post.content_es, post.content_en);
        return body
            .split(/\n{2,}/)
            .map((p) => p.trim())
            .filter(Boolean);
    }, [post, language]);

    const lightboxImages = useMemo<EditorialGalleryImage[]>(() => {
        if (!post) return [];
        const list: EditorialGalleryImage[] = [];
        if (post.cover_image_path) {
            list.push({
                id: `${post.id}-cover`,
                image_path: post.cover_image_path,
                alt_es: post.cover_image_alt_es || post.title_es,
                alt_en: post.cover_image_alt_en || post.title_en,
                caption_es: post.title_es,
                caption_en: post.title_en,
                aspect_ratio: getEditorialImageAspectRatio(post.cover_image_path),
                sort_order: 0,
            });
        }
        return [...list, ...post.gallery];
    }, [post]);

    const coverSrc = post ? resolveEditorialImageSource(post.cover_image_path) : null;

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
            ) : !post ? (
                <View style={styles.centerBox}>
                    <Text style={styles.notFoundTitle}>
                        {isEn ? 'Article not found' : 'Publicación no encontrada'}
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
                <View style={styles.articleWrap}>
                    <View style={styles.headerBlock}>
                        <View style={styles.metaRow}>
                            <Text style={styles.categoryLabel}>
                                {(isEn
                                    ? EDITORIAL_CATEGORY_LABELS[post.category].labelEn
                                    : EDITORIAL_CATEGORY_LABELS[post.category].labelEs
                                ).toUpperCase()}
                            </Text>
                            <Text style={styles.metaDot}>·</Text>
                            <Text style={styles.dateLabel}>
                                {formatEditorialDate(post.published_date, language)}
                            </Text>
                        </View>

                        <Text style={[styles.title, isDesktop && styles.titleDesktop]}>
                            {pickLocalizedText(language, post.title_es, post.title_en)}
                        </Text>

                        <Text style={styles.summary}>
                            {pickLocalizedText(language, post.summary_es, post.summary_en)}
                        </Text>

                        <View style={styles.goldRule} />
                    </View>

                    {coverSrc ? (
                        <TouchableOpacity
                            style={styles.coverStage}
                            onPress={() => {
                                trackImageInteraction(post.slug, 'article_cover');
                                setLightboxIndex(0);
                                setLightboxVisible(true);
                            }}
                            activeOpacity={0.92}
                        >
                            <View
                                style={{
                                    width: '100%',
                                    aspectRatio: getEditorialImageAspectRatio(
                                        post.cover_image_path,
                                    ),
                                    position: 'relative',
                                    overflow: 'hidden',
                                }}
                            >
                                <Image
                                    source={coverSrc}
                                    style={{ width: '100%', height: '100%' }}
                                    resizeMode="contain"
                                    accessibilityLabel={pickLocalizedText(
                                        language,
                                        post.cover_image_alt_es,
                                        post.cover_image_alt_en,
                                    )}
                                />
                            </View>
                        </TouchableOpacity>
                    ) : null}

                    <View style={styles.bodyCard}>
                        {paragraphs.map((para, idx) => (
                            <Text key={idx} style={styles.paragraph}>
                                {para}
                            </Text>
                        ))}

                        {post.external_source_url ? (
                            <View style={styles.sourceBox}>
                                <Text style={styles.sourceLabel}>
                                    {isEn ? 'OFFICIAL EXTERNAL SOURCE' : 'FUENTE EXTERNA VERIFICADA'}
                                </Text>
                                <TouchableOpacity
                                    style={styles.primaryBtn}
                                    onPress={() =>
                                        Linking.openURL(post.external_source_url!).catch(() => {})
                                    }
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.primaryBtnText}>
                                        {(post.external_source_name ||
                                            (isEn ? 'Open official source' : 'Abrir fuente oficial')) +
                                            ' ↗'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        ) : null}
                    </View>

                    {post.gallery.length > 0 ? (
                        <View style={styles.galleryBlock}>
                            <Text style={styles.galleryHeading}>
                                {isEn ? 'Photo Gallery' : 'Galería Fotográfica'}
                            </Text>
                            <View style={styles.galleryGrid}>
                                {post.gallery.map((item, idx) => {
                                    const src = resolveEditorialImageSource(item.image_path);
                                    if (!src) return null;
                                    return (
                                        <TouchableOpacity
                                            key={item.id}
                                            style={[
                                                styles.galleryCard,
                                                isDesktop && styles.galleryCardDesktop,
                                            ]}
                                            onPress={() => {
                                                trackGalleryInteraction(post.slug, idx);
                                                setLightboxIndex(
                                                    (post.cover_image_path ? 1 : 0) + idx,
                                                );
                                                setLightboxVisible(true);
                                            }}
                                            activeOpacity={0.9}
                                        >
                                            <View
                                                style={[
                                                    styles.galleryFrame,
                                                    {
                                                        width: '100%',
                                                        height: 360,
                                                        position: 'relative',
                                                        overflow: 'hidden',
                                                    },
                                                ]}
                                            >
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
                                            </View>
                                            {pickLocalizedText(
                                                language,
                                                item.caption_es,
                                                item.caption_en,
                                            ) ? (
                                                <Text style={styles.galleryCaption}>
                                                    {pickLocalizedText(
                                                        language,
                                                        item.caption_es,
                                                        item.caption_en,
                                                    )}
                                                </Text>
                                            ) : null}
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    ) : null}

                    {relatedEvent ? (
                        <View style={styles.relatedEventBanner}>
                            <Text style={styles.relatedEventEyebrow}>
                                {isEn ? 'FEATURED EVENT' : 'EVENTO RELACIONADO'}
                            </Text>
                            <Text style={styles.relatedEventTitle}>
                                {pickLocalizedText(
                                    language,
                                    relatedEvent.title_es,
                                    relatedEvent.title_en,
                                )}
                            </Text>
                            <Text style={styles.relatedEventSub}>
                                {pickLocalizedText(
                                    language,
                                    relatedEvent.subtitle_es,
                                    relatedEvent.subtitle_en,
                                )}
                            </Text>
                            <TouchableOpacity
                                style={styles.goldOutlineBtn}
                                onPress={() =>
                                    router.push(`/journal/evento/${relatedEvent.slug}` as any)
                                }
                            >
                                <Text style={styles.goldOutlineBtnText}>
                                    {pickLocalizedText(
                                        language,
                                        relatedEvent.cta_label_es,
                                        relatedEvent.cta_label_en,
                                    )}{' '}
                                    →
                                </Text>
                            </TouchableOpacity>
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

export default function ArticleDetailScreen() {
    return (
        <LandingLanguageProvider>
            <ArticleDetailContent />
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
        maxWidth: 940,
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
        gap: 16,
    },
    notFoundTitle: {
        fontSize: 22,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
    },
    articleWrap: {
        maxWidth: 940,
        width: '100%',
        alignSelf: 'center',
        paddingHorizontal: 20,
        paddingVertical: 40,
        gap: 28,
    },
    headerBlock: {
        gap: 12,
        alignItems: 'center',
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        justifyContent: 'center',
    },
    categoryLabel: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 2.2,
        color: colors.bronze,
        fontFamily: typography.sans,
    },
    metaDot: {
        color: colors.champagneGold,
    },
    dateLabel: {
        fontSize: 12,
        color: colors.textMuted,
        fontFamily: typography.sans,
    },
    title: {
        fontSize: 28,
        lineHeight: 38,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
        textAlign: 'center',
    },
    titleDesktop: {
        fontSize: 38,
        lineHeight: 48,
    },
    summary: {
        fontSize: 16,
        lineHeight: 26,
        color: colors.textSecondary,
        fontFamily: typography.serif,
        fontStyle: 'italic',
        textAlign: 'center',
        maxWidth: 740,
    },
    goldRule: {
        width: 56,
        height: 1.5,
        backgroundColor: colors.champagneGold,
        marginTop: 6,
    },
    coverStage: {
        backgroundColor: '#171411',
        borderRadius: 6,
        padding: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    coverImage: {
        width: '100%',
        maxWidth: 420,
        maxHeight: 540,
    },
    bodyCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 28,
        gap: 16,
    },
    paragraph: {
        fontSize: 16,
        lineHeight: 29,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
    },
    sourceBox: {
        marginTop: 12,
        paddingTop: 18,
        borderTopWidth: 1,
        borderTopColor: colors.sand,
        gap: 10,
    },
    sourceLabel: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        color: colors.bronze,
        fontFamily: typography.sans,
    },
    primaryBtn: {
        alignSelf: 'flex-start',
        backgroundColor: colors.atelierBlack,
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderRadius: 3,
    },
    primaryBtnText: {
        color: colors.ivoryWarm,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1.2,
        fontFamily: typography.sans,
    },
    galleryBlock: {
        gap: 14,
    },
    galleryHeading: {
        fontSize: 22,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    galleryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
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
        width: '31.5%',
    },
    galleryFrame: {
        backgroundColor: '#171411',
        padding: 10,
    },
    galleryImg: {
        width: '100%',
        maxHeight: 320,
    },
    galleryCaption: {
        padding: 10,
        fontSize: 12,
        color: colors.textSecondary,
    },
    relatedEventBanner: {
        backgroundColor: '#171411',
        borderRadius: 6,
        borderWidth: 1,
        borderColor: 'rgba(194, 161, 108, 0.35)',
        padding: 26,
        gap: 8,
    },
    relatedEventEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2.2,
        color: colors.champagneGold,
    },
    relatedEventTitle: {
        fontSize: 24,
        color: colors.ivoryWarm,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    relatedEventSub: {
        fontSize: 16,
        color: colors.champagneGold,
        fontFamily: typography.serif,
        fontStyle: 'italic',
    },
    goldOutlineBtn: {
        alignSelf: 'flex-start',
        marginTop: 10,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        paddingHorizontal: 18,
        paddingVertical: 11,
        borderRadius: 3,
    },
    goldOutlineBtnText: {
        color: colors.champagneGold,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1.5,
    },
});
