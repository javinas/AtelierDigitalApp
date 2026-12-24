// ==============================================================================
// ATELIER DIGITAL — SECCIÓN EDITORIAL PÚBLICA: THE JOURNAL / EL JOURNAL
// Archivo: src/components/journal/EditorialJournalSection.tsx
// ==============================================================================
// Revista digital de moda de autor integrada en la landing de By Katherine Carroll
// y en /journal sin alterar el hero ni las secciones aprobadas por Runway 7.
// Incluye:
//   1. Hero Editorial Destacado (Runway 7 – New York · Barranquilla: Alma del Caribe)
//   2. Galería Editorial Curada con proporción exacta y Lightbox interactivo
//   3. Línea de tiempo manual del evento (6 estados configurables)
//   4. Noticias y publicaciones filtrables por 5 categorías editoriales
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Linking,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import {
    EDITORIAL_CATEGORIES,
    EDITORIAL_CATEGORY_LABELS,
    EDITORIAL_EVENT_STATUS_LABELS,
    EditorialCategory,
    EditorialEvent,
    EditorialGalleryImage,
    EditorialPost,
} from '../../types/editorial';
import { fetchPublicEditorialBundle } from '../../services/editorialService';
import {
    filterPublicPosts,
    formatEditorialDate,
    getEditorialImageAspectRatio,
    pickLocalizedText,
    resolveEditorialImageSource,
} from '../../utils/editorialHelpers';
import { cloneSeedEditorialEvents, cloneSeedEditorialPosts } from '../../data/editorialDefaults';
import { SupportedLandingLanguage } from '../../i18n/landingTranslations';
import { EditorialLightboxModal } from './EditorialLightboxModal';
import { EventTimelineBar } from './EventTimelineBar';
import {
    downloadEditorialPostcard,
    findActiveMaisonGreetingPost,
    shareEditorialPost,
} from '../../utils/editorialShareActions';

export interface EditorialJournalSectionProps {
    lang: SupportedLandingLanguage;
    /** En la landing mostramos un número acotado de noticias con botón a /journal */
    mode?: 'landing' | 'full_journal';
}

export function EditorialJournalSection({
    lang,
    mode = 'landing',
}: EditorialJournalSectionProps) {
    const { width } = useWindowDimensions();
    const isDesktop = width >= 960;
    const isTablet = width >= 680 && width < 960;
    const isEn = lang === 'en';

    const [events, setEvents] = useState<EditorialEvent[]>(() => cloneSeedEditorialEvents());
    const [posts, setPosts] = useState<EditorialPost[]>(() => cloneSeedEditorialPosts());
    const [loading, setLoading] = useState(true);
    const [selectedCategory, setSelectedCategory] = useState<EditorialCategory | 'all'>('all');
    const [lightboxVisible, setLightboxVisible] = useState(false);
    const [lightboxIndex, setLightboxIndex] = useState(0);
    const [greetingShareFeedback, setGreetingShareFeedback] = useState<string | null>(null);

    const maisonGreetingPost = useMemo(() => findActiveMaisonGreetingPost(posts), [posts]);

    useEffect(() => {
        let active = true;
        (async () => {
            const res = await fetchPublicEditorialBundle();
            if (!active) return;
            setEvents(res.events);
            setPosts(res.posts);
            setLoading(false);
        })();
        return () => {
            active = false;
        };
    }, []);

    const featuredEvent = useMemo(() => events[0] || null, [events]);
    const otherEvents = useMemo(() => events.slice(1), [events]);

    const allEventLightboxImages = useMemo<EditorialGalleryImage[]>(() => {
        if (!featuredEvent) return [];
        const heroEntry: EditorialGalleryImage = {
            id: `${featuredEvent.id}-hero`,
            image_path: featuredEvent.hero_image_path,
            alt_es: featuredEvent.hero_image_alt_es || featuredEvent.title_es,
            alt_en: featuredEvent.hero_image_alt_en || featuredEvent.title_en,
            caption_es: `${featuredEvent.title_es} · ${featuredEvent.subtitle_es}`,
            caption_en: `${featuredEvent.title_en} · ${featuredEvent.subtitle_en}`,
            aspect_ratio: getEditorialImageAspectRatio(featuredEvent.hero_image_path),
            sort_order: 0,
        };
        return [heroEntry, ...featuredEvent.gallery];
    }, [featuredEvent]);

    const filteredPosts = useMemo(() => {
        const list = filterPublicPosts(posts, selectedCategory);
        return mode === 'landing' ? list.slice(0, 4) : list;
    }, [posts, selectedCategory, mode]);

    const openLightboxAt = (index: number) => {
        setLightboxIndex(index);
        setLightboxVisible(true);
    };

    const handleOpenExternal = (url?: string | null) => {
        if (!url) return;
        Linking.openURL(url).catch(() => {});
    };

    if (!featuredEvent && posts.length === 0 && !loading) {
        return null;
    }

    const heroImgSource = featuredEvent
        ? resolveEditorialImageSource(featuredEvent.hero_image_path)
        : null;
    const heroRatio = featuredEvent
        ? getEditorialImageAspectRatio(featuredEvent.hero_image_path)
        : 0.5625;
    const eventStatusMeta = featuredEvent
        ? EDITORIAL_EVENT_STATUS_LABELS[featuredEvent.event_status]
        : null;

    return (
        <View style={styles.sectionRoot} nativeID="the-journal">
            <View style={styles.container}>
                {/* ============================================================== */}
                {/* CABECERA EDITORIAL: EL JOURNAL / THE JOURNAL                   */}
                {/* ============================================================== */}
                <View style={styles.masthead}>
                    <Text style={styles.mastheadOverline}>
                        {isEn
                            ? 'THE JOURNAL · EVENTS, NEWS & PRESS'
                            : 'EL JOURNAL · EVENTOS, NOTICIAS Y PRENSA'}
                    </Text>
                    <Text style={[styles.mastheadTitle, isDesktop && styles.mastheadTitleDesktop]}>
                        {isEn ? 'THE JOURNAL' : 'EL JOURNAL'}
                    </Text>
                    <Text style={styles.mastheadSubtitle}>
                        {isEn
                            ? 'Stories, Events & Moments'
                            : 'Historias, eventos y momentos'}
                    </Text>
                    <View style={styles.mastheadRule} />
                </View>

                {/* ============================================================== */}
                {/* 1. HERO EDITORIAL DESTACADO: RUNWAY 7 – NEW YORK               */}
                {/* ============================================================== */}
                {featuredEvent ? (
                    <View style={[styles.heroSpread, isDesktop && styles.heroSpreadDesktop]}>
                        {/* Fotografía protagonista con proporción preservada (0% recorte) */}
                        <TouchableOpacity
                            style={[styles.heroMediaCol, isDesktop && styles.heroMediaColDesktop]}
                            onPress={() => openLightboxAt(0)}
                            activeOpacity={0.92}
                            accessibilityLabel={pickLocalizedText(
                                lang,
                                featuredEvent.hero_image_alt_es,
                                featuredEvent.hero_image_alt_en,
                            )}
                        >
                            <View style={[styles.heroFrame, { aspectRatio: heroRatio }]}>
                                {heroImgSource ? (
                                    <Image
                                        source={heroImgSource}
                                        style={styles.heroImage}
                                        resizeMode="contain"
                                        accessibilityLabel={pickLocalizedText(
                                            lang,
                                            featuredEvent.hero_image_alt_es,
                                            featuredEvent.hero_image_alt_en,
                                        )}
                                    />
                                ) : null}
                            </View>
                            <View style={styles.zoomHintPill}>
                                <Text style={styles.zoomHintText}>
                                    {isEn ? '✦ Tap to view full poster' : '✦ Toca para ampliar pieza'}
                                </Text>
                            </View>
                        </TouchableOpacity>

                        {/* Narrativa editorial de pasarela */}
                        <View style={[styles.heroCopyCol, isDesktop && styles.heroCopyColDesktop]}>
                            <View style={styles.heroBadgeRow}>
                                {featuredEvent.organizer_name ? (
                                    <View style={styles.organizerPill}>
                                        <Text style={styles.organizerPillText}>
                                            {featuredEvent.organizer_name.toUpperCase()} ·{' '}
                                            {isEn ? 'NYFW SEASON' : 'TEMPORADA NYFW'}
                                        </Text>
                                    </View>
                                ) : null}
                                {eventStatusMeta ? (
                                    <View style={styles.statusPill}>
                                        <Text style={styles.statusPillText}>
                                            ● {isEn ? eventStatusMeta.labelEn : eventStatusMeta.labelEs}
                                        </Text>
                                    </View>
                                ) : null}
                            </View>

                            <Text style={[styles.heroTitle, isDesktop && styles.heroTitleDesktop]}>
                                {pickLocalizedText(lang, featuredEvent.title_es, featuredEvent.title_en)}
                            </Text>

                            <Text style={styles.heroSubtitle}>
                                {pickLocalizedText(
                                    lang,
                                    featuredEvent.subtitle_es,
                                    featuredEvent.subtitle_en,
                                )}
                            </Text>

                            <View style={styles.goldAccentBar} />

                            <Text style={styles.heroSummary}>
                                {pickLocalizedText(
                                    lang,
                                    featuredEvent.summary_es,
                                    featuredEvent.summary_en,
                                )}
                            </Text>

                            {/* Ficha técnica de fecha, hora y sede */}
                            <View style={styles.metaGrid}>
                                {featuredEvent.event_date ? (
                                    <View style={styles.metaBlock}>
                                        <Text style={styles.metaLabel}>
                                            {isEn ? 'DATE' : 'FECHA'}
                                        </Text>
                                        <Text style={styles.metaValue}>
                                            {formatEditorialDate(featuredEvent.event_date, lang)}
                                        </Text>
                                    </View>
                                ) : null}

                                {featuredEvent.event_time_label ? (
                                    <View style={styles.metaBlock}>
                                        <Text style={styles.metaLabel}>
                                            {isEn ? 'SCHEDULED TIME' : 'HORA ANUNCIADA'}
                                        </Text>
                                        <Text style={styles.metaValue}>
                                            {featuredEvent.event_time_label}
                                        </Text>
                                    </View>
                                ) : null}

                                {featuredEvent.location_address ? (
                                    <View style={[styles.metaBlock, styles.metaBlockWide]}>
                                        <Text style={styles.metaLabel}>
                                            {isEn ? 'VENUE' : 'LUGAR'}
                                        </Text>
                                        <Text style={styles.metaValue}>
                                            {featuredEvent.location_address}
                                        </Text>
                                    </View>
                                ) : null}
                            </View>

                            {/* Línea de tiempo configurable del evento */}
                            <View style={styles.timelineWrapper}>
                                <EventTimelineBar
                                    status={featuredEvent.event_status}
                                    lang={lang}
                                    variant="dark"
                                />
                            </View>

                            {/* Botones de acción */}
                            <View style={styles.heroActionsRow}>
                                <TouchableOpacity
                                    style={styles.primaryCtaBtn}
                                    onPress={() =>
                                        router.push(`/journal/evento/${featuredEvent.slug}` as any)
                                    }
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.primaryCtaText}>
                                        {pickLocalizedText(
                                            lang,
                                            featuredEvent.cta_label_es,
                                            featuredEvent.cta_label_en,
                                        )}
                                    </Text>
                                    <Text style={styles.primaryCtaArrow}>→</Text>
                                </TouchableOpacity>

                                {featuredEvent.external_url ? (
                                    <TouchableOpacity
                                        style={styles.secondaryCtaBtn}
                                        onPress={() => handleOpenExternal(featuredEvent.external_url)}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.secondaryCtaText}>
                                            {isEn
                                                ? 'Official Runway 7 Profile ↗'
                                                : 'Ficha oficial Runway 7 ↗'}
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>

                            <Text style={styles.editorialClarityNote}>
                                {isEn
                                    ? 'Official showcase within Runway 7 programming during the New York Fashion Week season · Made in Colombia.'
                                    : 'Participación oficial dentro de la programación de Runway 7 durante la temporada de New York Fashion Week · Made in Colombia.'}
                            </Text>
                        </View>
                    </View>
                ) : null}

                {/* ============================================================== */}
                {/* 2. GALERÍA EDITORIAL DEL EVENTO (PIEZAS ORIGINALES + LIGHTBOX) */}
                {/* ============================================================== */}
                {featuredEvent && featuredEvent.gallery.length > 0 ? (
                    <View style={styles.galleryBlock}>
                        <View style={styles.subHeaderRow}>
                            <View>
                                <Text style={styles.subEyebrow}>
                                    {isEn ? 'EVENT VISUAL ARCHIVE' : 'GALERÍA EDITORIAL DEL EVENTO'}
                                </Text>
                                <Text style={styles.subTitle}>
                                    {isEn
                                        ? 'Runway 7 · Official Campaign Pieces'
                                        : 'Runway 7 · Piezas Oficiales de Campaña'}
                                </Text>
                            </View>
                            <Text style={styles.subHint}>
                                {isEn
                                    ? 'Select any piece to inspect full resolution'
                                    : 'Selecciona cualquier pieza para verla en detalle'}
                            </Text>
                        </View>

                        <View style={[styles.galleryGrid, isDesktop && styles.galleryGridDesktop]}>
                            {featuredEvent.gallery.map((item, idx) => {
                                const src = resolveEditorialImageSource(item.image_path);
                                const isLead = idx === 0;
                                const caption = pickLocalizedText(
                                    lang,
                                    item.caption_es,
                                    item.caption_en,
                                );
                                const alt = pickLocalizedText(lang, item.alt_es, item.alt_en) || caption;

                                return (
                                    <TouchableOpacity
                                        key={item.id}
                                        style={[
                                            styles.galleryCard,
                                            isDesktop &&
                                                (isLead
                                                    ? styles.galleryCardLeadDesktop
                                                    : styles.galleryCardRegularDesktop),
                                            isTablet && styles.galleryCardTablet,
                                        ]}
                                        onPress={() => openLightboxAt(idx + 1)}
                                        activeOpacity={0.9}
                                        accessibilityLabel={alt}
                                    >
                                        <View style={styles.galleryImageStage}>
                                            {src ? (
                                                <Image
                                                    source={src}
                                                    style={styles.galleryImage}
                                                    resizeMode="contain"
                                                    accessibilityLabel={alt}
                                                />
                                            ) : null}
                                        </View>
                                        <View style={styles.galleryCaptionBox}>
                                            <Text style={styles.galleryIndex}>
                                                0{idx + 1}
                                            </Text>
                                            <Text style={styles.galleryCaption} numberOfLines={2}>
                                                {caption}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                ) : null}

                {/* Otros eventos adicionales si existen en modo full_journal */}
                {mode === 'full_journal' && otherEvents.length > 0 ? (
                    <View style={styles.secondaryEventsBlock}>
                        <Text style={styles.subEyebrow}>
                            {isEn ? 'MORE EVENTS & MILESTONES' : 'MÁS EVENTOS Y HITOS'}
                        </Text>
                        <View style={styles.postsGrid}>
                            {otherEvents.map((ev) => {
                                const evSrc = resolveEditorialImageSource(ev.hero_image_path);
                                const st = EDITORIAL_EVENT_STATUS_LABELS[ev.event_status];
                                return (
                                    <TouchableOpacity
                                        key={ev.id}
                                        style={[styles.postCard, isDesktop && styles.postCardDesktop]}
                                        onPress={() => router.push(`/journal/evento/${ev.slug}` as any)}
                                        activeOpacity={0.9}
                                    >
                                        {evSrc ? (
                                            <View style={styles.postImageWrap}>
                                                <Image
                                                    source={evSrc}
                                                    style={styles.postImage}
                                                    resizeMode="contain"
                                                    accessibilityLabel={pickLocalizedText(
                                                        lang,
                                                        ev.hero_image_alt_es,
                                                        ev.hero_image_alt_en,
                                                    )}
                                                />
                                            </View>
                                        ) : null}
                                        <View style={styles.postBody}>
                                            <View style={styles.postMetaRow}>
                                                <Text style={styles.postCategory}>
                                                    {isEn ? st.labelEn : st.labelEs}
                                                </Text>
                                                {ev.event_date ? (
                                                    <Text style={styles.postDate}>
                                                        {formatEditorialDate(ev.event_date, lang)}
                                                    </Text>
                                                ) : null}
                                            </View>
                                            <Text style={styles.postTitle}>
                                                {pickLocalizedText(lang, ev.title_es, ev.title_en)}
                                            </Text>
                                            <Text style={styles.postSummary} numberOfLines={3}>
                                                {pickLocalizedText(lang, ev.summary_es, ev.summary_en)}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                ) : null}

                {/* ============================================================== */}
                {/* 3. NOTICIAS Y PUBLICACIONES EDITORIALES                        */}
                {/* ============================================================== */}
                <View style={styles.newsBlock}>
                    <View style={styles.subHeaderRow}>
                        <View>
                            <Text style={styles.subEyebrow}>
                                {isEn ? 'NEWS, PRESS & STORIES' : 'NOTICIAS Y PUBLICACIONES'}
                            </Text>
                            <Text style={styles.subTitle}>
                                {isEn
                                    ? 'Press Room & Editorial Dispatches'
                                    : 'Sala de Prensa y Crónicas del Atelier'}
                            </Text>
                        </View>
                    </View>

                    {/* Filtro por categorías editoriales */}
                    <View style={styles.categoryFilterRow}>
                        <TouchableOpacity
                            style={[
                                styles.filterChip,
                                selectedCategory === 'all' && styles.filterChipActive,
                            ]}
                            onPress={() => setSelectedCategory('all')}
                            activeOpacity={0.85}
                        >
                            <Text
                                style={[
                                    styles.filterChipText,
                                    selectedCategory === 'all' && styles.filterChipTextActive,
                                ]}
                            >
                                {isEn ? 'All' : 'Todas'}
                            </Text>
                        </TouchableOpacity>
                        {EDITORIAL_CATEGORIES.map((cat) => {
                            const meta = EDITORIAL_CATEGORY_LABELS[cat];
                            const active = selectedCategory === cat;
                            return (
                                <TouchableOpacity
                                    key={cat}
                                    style={[styles.filterChip, active && styles.filterChipActive]}
                                    onPress={() => setSelectedCategory(cat)}
                                    activeOpacity={0.85}
                                >
                                    <Text
                                        style={[
                                            styles.filterChipText,
                                            active && styles.filterChipTextActive,
                                        ]}
                                    >
                                        {isEn ? meta.labelEn : meta.labelEs}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {/* CARTA PROTAGONISTA DE LA MAISON (2 COLUMNAS · SIN RECORTES) */}
                    {maisonGreetingPost &&
                    (selectedCategory === 'all' ||
                        selectedCategory === maisonGreetingPost.category) ? (() => {
                        const gSrc = resolveEditorialImageSource(
                            maisonGreetingPost.cover_image_path,
                        );
                        const gTitle = pickLocalizedText(
                            lang,
                            maisonGreetingPost.title_es,
                            maisonGreetingPost.title_en,
                        );
                        const gContent = pickLocalizedText(
                            lang,
                            maisonGreetingPost.content_es || maisonGreetingPost.summary_es,
                            maisonGreetingPost.content_en || maisonGreetingPost.summary_en,
                        );
                        const gAlt =
                            pickLocalizedText(
                                lang,
                                maisonGreetingPost.cover_image_alt_es,
                                maisonGreetingPost.cover_image_alt_en,
                            ) || gTitle;
                        return (
                            <View
                                style={[
                                    styles.maisonLetterCard,
                                    isDesktop && styles.maisonLetterCardDesktop,
                                ]}
                            >
                                {gSrc ? (
                                    <View
                                        style={[
                                            styles.maisonLetterMediaCol,
                                            isDesktop && styles.maisonLetterMediaColDesktop,
                                        ]}
                                    >
                                        <View style={styles.maisonLetterFrame}>
                                            <Image
                                                source={gSrc}
                                                style={[
                                                    styles.maisonLetterImg,
                                                    { height: isDesktop ? 440 : 380 },
                                                ]}
                                                resizeMode="contain"
                                                accessibilityLabel={gAlt}
                                            />
                                        </View>
                                    </View>
                                ) : null}
                                <View
                                    style={[
                                        styles.maisonLetterCopyCol,
                                        isDesktop && styles.maisonLetterCopyColDesktop,
                                    ]}
                                >
                                    <Text style={styles.maisonLetterEyebrow}>
                                        ✦{' '}
                                        {isEn
                                            ? 'FEATURED NOTE FROM THE MAISON'
                                            : 'CARTA DESTACADA DE LA MAISON'}
                                    </Text>
                                    <Text style={styles.maisonLetterTitle}>{gTitle}</Text>
                                    <Text style={styles.maisonLetterDate}>
                                        {formatEditorialDate(maisonGreetingPost.published_date, lang)} ·{' '}
                                        {maisonGreetingPost.external_source_name ||
                                            'Atelier By Katherine Carroll'}
                                    </Text>
                                    <View style={styles.postGoldRule} />
                                    <Text style={styles.maisonLetterText}>{gContent}</Text>

                                    {greetingShareFeedback ? (
                                        <Text style={styles.maisonFeedbackText}>
                                            ✓ {greetingShareFeedback}
                                        </Text>
                                    ) : null}

                                    <View style={styles.maisonLetterActions}>
                                        <TouchableOpacity
                                            style={styles.maisonPrimaryBtn}
                                            onPress={() => router.push('/contacto' as any)}
                                            activeOpacity={0.86}
                                        >
                                            <Text style={styles.maisonPrimaryBtnText}>
                                                {isEn
                                                    ? 'Book an Atelier Appointment →'
                                                    : 'Agendar cita en el Atelier →'}
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.maisonSecondaryBtn}
                                            onPress={async () => {
                                                const ok = await downloadEditorialPostcard(
                                                    maisonGreetingPost,
                                                );
                                                if (ok) {
                                                    setGreetingShareFeedback(
                                                        isEn
                                                            ? 'Postcard downloaded.'
                                                            : 'Postal guardada.',
                                                    );
                                                    setTimeout(
                                                        () => setGreetingShareFeedback(null),
                                                        2600,
                                                    );
                                                }
                                            }}
                                            activeOpacity={0.85}
                                        >
                                            <Text style={styles.maisonSecondaryBtnText}>
                                                ⬇ {isEn ? 'Save Postcard' : 'Guardar postal'}
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.maisonSecondaryBtn}
                                            onPress={async () => {
                                                const res = await shareEditorialPost(
                                                    maisonGreetingPost,
                                                    lang,
                                                );
                                                if (res === 'copied') {
                                                    setGreetingShareFeedback(
                                                        isEn
                                                            ? 'Link copied to clipboard.'
                                                            : 'Enlace copiado.',
                                                    );
                                                    setTimeout(
                                                        () => setGreetingShareFeedback(null),
                                                        2600,
                                                    );
                                                }
                                            }}
                                            activeOpacity={0.85}
                                        >
                                            <Text style={styles.maisonSecondaryBtnText}>
                                                ↗ {isEn ? 'Share' : 'Compartir'}
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={() =>
                                                router.push(
                                                    `/journal/${maisonGreetingPost.slug}` as any,
                                                )
                                            }
                                            activeOpacity={0.85}
                                            style={{ paddingVertical: 8, paddingHorizontal: 4 }}
                                        >
                                            <Text style={styles.postReadMore}>
                                                {isEn ? 'Open full page →' : 'Abrir página completa →'}
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            </View>
                        );
                    })() : null}

                    {loading ? (
                        <View style={styles.loadingRow}>
                            <ActivityIndicator size="small" color={colors.champagneGold} />
                        </View>
                    ) : filteredPosts.length === 0 ? (
                        <View style={styles.emptyNewsBox}>
                            <Text style={styles.emptyNewsTitle}>
                                {isEn
                                    ? 'New dispatches coming soon'
                                    : 'Próximamente nuevas publicaciones en esta categoría'}
                            </Text>
                            <Text style={styles.emptyNewsDesc}>
                                {isEn
                                    ? 'Our editorial archive is curated directly by Katherine Carroll\'s atelier.'
                                    : 'Nuestro archivo editorial se actualiza directamente desde el atelier de Katherine Carroll.'}
                            </Text>
                        </View>
                    ) : (
                        <View style={[styles.postsGrid, isDesktop && styles.postsGridDesktop]}>
                            {filteredPosts
                                .filter((p) => !maisonGreetingPost || p.id !== maisonGreetingPost.id)
                                .map((post) => {
                                const coverSrc = resolveEditorialImageSource(post.cover_image_path);
                                const catMeta = EDITORIAL_CATEGORY_LABELS[post.category];
                                const title = pickLocalizedText(lang, post.title_es, post.title_en);
                                const summary = pickLocalizedText(
                                    lang,
                                    post.summary_es,
                                    post.summary_en,
                                );
                                const alt =
                                    pickLocalizedText(
                                        lang,
                                        post.cover_image_alt_es,
                                        post.cover_image_alt_en,
                                    ) || title;

                                return (
                                    <TouchableOpacity
                                        key={post.id}
                                        style={[styles.postCard, isDesktop && styles.postCardDesktop]}
                                        onPress={() => router.push(`/journal/${post.slug}` as any)}
                                        activeOpacity={0.9}
                                    >
                                        {coverSrc ? (
                                            <View style={styles.postImageWrap}>
                                                <Image
                                                    source={coverSrc}
                                                    style={styles.postImage}
                                                    resizeMode="contain"
                                                    accessibilityLabel={alt}
                                                />
                                            </View>
                                        ) : null}
                                        <View style={styles.postBody}>
                                            <View style={styles.postMetaRow}>
                                                <Text style={styles.postCategory}>
                                                    {(isEn ? catMeta.labelEn : catMeta.labelEs).toUpperCase()}
                                                </Text>
                                                <Text style={styles.postDate}>
                                                    {formatEditorialDate(post.published_date, lang)}
                                                </Text>
                                            </View>
                                            <Text style={styles.postTitle}>{title}</Text>
                                            <View style={styles.postGoldRule} />
                                            <Text style={styles.postSummary} numberOfLines={3}>
                                                {summary}
                                            </Text>
                                            <View style={styles.postFooterRow}>
                                                <Text style={styles.postReadMore}>
                                                    {isEn ? 'Read article →' : 'Leer publicación →'}
                                                </Text>
                                                {post.external_source_name ? (
                                                    <Text style={styles.postSourceTag}>
                                                        {post.external_source_name}
                                                    </Text>
                                                ) : null}
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}

                    {mode === 'landing' ? (
                        <View style={styles.exploreAllWrap}>
                            <TouchableOpacity
                                style={styles.exploreAllBtn}
                                onPress={() => router.push('/journal' as any)}
                                activeOpacity={0.88}
                            >
                                <Text style={styles.exploreAllText}>
                                    {isEn
                                        ? 'EXPLORE THE FULL JOURNAL'
                                        : 'EXPLORAR EL JOURNAL COMPLETO'}
                                </Text>
                                <Text style={styles.exploreAllArrow}>→</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}
                </View>
            </View>

            <EditorialLightboxModal
                visible={lightboxVisible}
                images={allEventLightboxImages}
                activeIndex={lightboxIndex}
                lang={lang}
                onClose={() => setLightboxVisible(false)}
                onChangeIndex={setLightboxIndex}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    sectionRoot: {
        width: '100%',
        backgroundColor: colors.ivoryWarm,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.sand,
        paddingVertical: 76,
        paddingHorizontal: 20,
    },
    container: {
        maxWidth: 1220,
        width: '100%',
        alignSelf: 'center',
        gap: 48,
    },
    masthead: {
        alignItems: 'center',
        gap: 8,
    },
    mastheadOverline: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 3.4,
        color: colors.bronze,
        fontFamily: typography.sans,
        textAlign: 'center',
    },
    mastheadTitle: {
        fontSize: 34,
        letterSpacing: 5,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
        textAlign: 'center',
    },
    mastheadTitleDesktop: {
        fontSize: 44,
        letterSpacing: 7,
    },
    mastheadSubtitle: {
        fontSize: 16,
        color: colors.textSecondary,
        fontFamily: typography.serif,
        fontStyle: 'italic',
        textAlign: 'center',
    },
    mastheadRule: {
        width: 72,
        height: 1.5,
        backgroundColor: colors.champagneGold,
        marginTop: 10,
    },

    /* HERO EDITORIAL DESTACADO */
    heroSpread: {
        backgroundColor: '#171411',
        borderRadius: 6,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(194, 161, 108, 0.32)',
        flexDirection: 'column',
    },
    heroSpreadDesktop: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    heroMediaCol: {
        backgroundColor: '#110E0C',
        padding: 20,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
    },
    heroMediaColDesktop: {
        width: '40%',
        padding: 28,
        borderRightWidth: 1,
        borderRightColor: 'rgba(194, 161, 108, 0.2)',
    },
    heroFrame: {
        width: '100%',
        maxWidth: 340,
        position: 'relative',
        borderRadius: 4,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(194, 161, 108, 0.35)',
        backgroundColor: '#0E0B09',
    },
    heroImage: {
        width: '100%',
        height: '100%',
    },
    zoomHintPill: {
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(194, 161, 108, 0.32)',
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
    },
    zoomHintText: {
        color: colors.champagneGold,
        fontSize: 11,
        letterSpacing: 0.6,
        fontFamily: typography.sans,
    },
    heroCopyCol: {
        padding: 24,
        gap: 16,
        justifyContent: 'center',
    },
    heroCopyColDesktop: {
        flex: 1,
        padding: 40,
        gap: 18,
    },
    heroBadgeRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        alignItems: 'center',
    },
    organizerPill: {
        backgroundColor: 'rgba(194, 161, 108, 0.16)',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 5,
    },
    organizerPillText: {
        color: colors.champagneGold,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.8,
        fontFamily: typography.sans,
    },
    statusPill: {
        backgroundColor: 'rgba(249, 246, 240, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(249, 246, 240, 0.22)',
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 5,
    },
    statusPillText: {
        color: colors.ivoryWarm,
        fontSize: 11,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    heroTitle: {
        color: colors.ivoryWarm,
        fontSize: 28,
        lineHeight: 35,
        letterSpacing: 1.4,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    heroTitleDesktop: {
        fontSize: 38,
        lineHeight: 46,
    },
    heroSubtitle: {
        color: colors.champagneGold,
        fontSize: 19,
        fontFamily: typography.serif,
        fontStyle: 'italic',
    },
    goldAccentBar: {
        width: 52,
        height: 1.5,
        backgroundColor: colors.champagneGold,
    },
    heroSummary: {
        color: 'rgba(249, 246, 240, 0.86)',
        fontSize: 15,
        lineHeight: 24,
        fontFamily: typography.sans,
    },
    metaGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 14,
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
        borderWidth: 1,
        borderColor: 'rgba(194, 161, 108, 0.22)',
        borderRadius: 4,
        padding: 16,
    },
    metaBlock: {
        minWidth: 150,
        flex: 1,
        gap: 3,
    },
    metaBlockWide: {
        minWidth: 240,
        flexBasis: '100%',
    },
    metaLabel: {
        color: colors.champagneGold,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.8,
        fontFamily: typography.sans,
    },
    metaValue: {
        color: colors.ivoryWarm,
        fontSize: 14,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    timelineWrapper: {
        paddingTop: 4,
    },
    heroActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginTop: 6,
    },
    primaryCtaBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: colors.champagneGold,
        paddingHorizontal: 22,
        paddingVertical: 14,
        borderRadius: 3,
    },
    primaryCtaText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1.8,
        fontFamily: typography.sans,
    },
    primaryCtaArrow: {
        color: '#171411',
        fontSize: 15,
        fontWeight: '700',
    },
    secondaryCtaBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(194, 161, 108, 0.55)',
        paddingHorizontal: 18,
        paddingVertical: 14,
        borderRadius: 3,
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
    },
    secondaryCtaText: {
        color: colors.ivoryWarm,
        fontSize: 12,
        fontWeight: '600',
        letterSpacing: 0.6,
        fontFamily: typography.sans,
    },
    editorialClarityNote: {
        color: 'rgba(229, 217, 200, 0.65)',
        fontSize: 11,
        lineHeight: 16,
        fontFamily: typography.sans,
    },

    /* GALERÍA EDITORIAL */
    galleryBlock: {
        gap: 20,
    },
    subHeaderRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        gap: 10,
    },
    subEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2.6,
        color: colors.bronze,
        fontFamily: typography.sans,
        marginBottom: 4,
    },
    subTitle: {
        fontSize: 24,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    subHint: {
        fontSize: 12,
        color: colors.textMuted,
        fontFamily: typography.sans,
    },
    galleryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 18,
    },
    galleryGridDesktop: {
        alignItems: 'stretch',
    },
    galleryCard: {
        width: '100%',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 5,
        overflow: 'hidden',
    },
    galleryCardTablet: {
        width: '48%',
    },
    galleryCardLeadDesktop: {
        width: '23.4%',
    },
    galleryCardRegularDesktop: {
        width: '23.4%',
    },
    galleryImageStage: {
        width: '100%',
        height: 380,
        backgroundColor: '#171411',
        padding: 10,
        position: 'relative',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    galleryImage: {
        width: '100%',
        height: '100%',
    },
    galleryCaptionBox: {
        padding: 12,
        gap: 4,
    },
    galleryIndex: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
        color: colors.champagneGold,
        fontFamily: typography.sans,
    },
    galleryCaption: {
        fontSize: 12,
        lineHeight: 18,
        color: colors.textSecondary,
        fontFamily: typography.sans,
    },

    /* NOTICIAS Y PUBLICACIONES */
    secondaryEventsBlock: {
        gap: 16,
    },
    newsBlock: {
        gap: 20,
    },
    categoryFilterRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    filterChip: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.surface,
    },
    filterChipActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.atelierBlack,
    },
    filterChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
        fontFamily: typography.sans,
    },
    filterChipTextActive: {
        color: colors.ivoryWarm,
    },
    loadingRow: {
        paddingVertical: 24,
        alignItems: 'center',
    },
    emptyNewsBox: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 5,
        padding: 28,
        alignItems: 'center',
        gap: 6,
    },
    emptyNewsTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.atelierBlack,
        fontFamily: typography.serif,
    },
    emptyNewsDesc: {
        fontSize: 13,
        color: colors.textSecondary,
        textAlign: 'center',
        fontFamily: typography.sans,
    },
    postsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 22,
    },
    postsGridDesktop: {
        justifyContent: 'space-between',
    },
    postCard: {
        width: '100%',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 5,
        overflow: 'hidden',
    },
    postCardDesktop: {
        width: '48.8%',
    },
    postImageWrap: {
        width: '100%',
        height: 290,
        backgroundColor: '#171411',
        padding: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    postImage: {
        width: '100%',
        height: '100%',
    },
    postBody: {
        padding: 22,
        gap: 10,
    },
    postMetaRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    postCategory: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.8,
        color: colors.bronze,
        fontFamily: typography.sans,
    },
    postDate: {
        fontSize: 11,
        color: colors.textMuted,
        fontFamily: typography.sans,
    },
    postTitle: {
        fontSize: 20,
        lineHeight: 28,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    postGoldRule: {
        width: 36,
        height: 1.5,
        backgroundColor: colors.champagneGold,
    },
    postSummary: {
        fontSize: 14,
        lineHeight: 22,
        color: colors.textSecondary,
        fontFamily: typography.sans,
    },
    postFooterRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 6,
    },
    postReadMore: {
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    postSourceTag: {
        fontSize: 11,
        color: colors.bronze,
        fontStyle: 'italic',
        fontFamily: typography.sans,
    },
    exploreAllWrap: {
        alignItems: 'center',
        marginTop: 10,
    },
    exploreAllBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderWidth: 1,
        borderColor: colors.atelierBlack,
        backgroundColor: colors.atelierBlack,
        paddingHorizontal: 26,
        paddingVertical: 14,
        borderRadius: 3,
    },
    exploreAllText: {
        color: colors.ivoryWarm,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 2,
        fontFamily: typography.sans,
    },
    exploreAllArrow: {
        color: colors.champagneGold,
        fontSize: 15,
        fontWeight: '700',
    },
    maisonLetterCard: {
        backgroundColor: '#FBF8F3',
        borderWidth: 1,
        borderColor: '#D6BE93',
        borderRadius: 12,
        padding: 18,
        gap: 18,
        marginBottom: 24,
    },
    maisonLetterCardDesktop: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 26,
        gap: 28,
    },
    maisonLetterMediaCol: {
        width: '100%',
    },
    maisonLetterMediaColDesktop: {
        flex: 0.9,
    },
    maisonLetterFrame: {
        backgroundColor: '#F2EAE0',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2D4BC',
        padding: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    maisonLetterImg: {
        width: '100%',
        borderRadius: 6,
    },
    maisonLetterCopyCol: {
        gap: 10,
    },
    maisonLetterCopyColDesktop: {
        flex: 1.1,
    },
    maisonLetterEyebrow: {
        fontSize: 10.5,
        fontWeight: '800',
        letterSpacing: 1.8,
        color: colors.bronze,
        fontFamily: typography.sans,
    },
    maisonLetterTitle: {
        fontSize: 26,
        lineHeight: 33,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    maisonLetterDate: {
        fontSize: 12,
        color: colors.textMuted,
        fontFamily: typography.sans,
    },
    maisonLetterText: {
        fontSize: 14.5,
        lineHeight: 23,
        color: colors.textSecondary,
        fontFamily: typography.sans,
    },
    maisonFeedbackText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#215B32',
    },
    maisonLetterActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
        marginTop: 6,
    },
    maisonPrimaryBtn: {
        backgroundColor: colors.atelierBlack,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        paddingHorizontal: 18,
        paddingVertical: 11,
        borderRadius: 6,
    },
    maisonPrimaryBtnText: {
        color: colors.ivoryWarm,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.7,
    },
    maisonSecondaryBtn: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D6C2A3',
        paddingHorizontal: 13,
        paddingVertical: 10,
        borderRadius: 6,
    },
    maisonSecondaryBtnText: {
        color: colors.atelierBlack,
        fontSize: 12,
        fontWeight: '700',
    },
});
