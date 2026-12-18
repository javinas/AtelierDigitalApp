// ==============================================================================
// ATELIER DIGITAL — UNIVERSO MAISON & JOURNAL EN SALÓN PRIVADO M09
// Archivo: src/components/portalClient/PortalMaisonJournalSection.tsx
// ==============================================================================
// Experiencia editorial inmersiva (estilo Maison Dior/Chanel/Hermès) para que
// la clienta descubra eventos, colecciones, logros, prensa y privilegios VIP
// exclusivos publicados desde The Journal Studio, sin salir de su Salón Privado.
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
import { useAtelierSettings } from '../../context/AtelierSettingsContext';
import { typography } from '../../theme/typography';
import {
    EDITORIAL_CATEGORIES,
    EDITORIAL_CATEGORY_LABELS,
    EDITORIAL_EVENT_STATUS_LABELS,
    EditorialCategory,
    EditorialEvent,
    EditorialPost,
} from '../../types/editorial';
import { PortalResponsiveMetrics } from '../../types/portal';
import {
    formatEditorialDate,
    isSafeHttpsUrl,
    resolveEditorialImageSource,
} from '../../utils/editorialHelpers';
import {
    openExternalSafely,
    resolveAtelierWhatsAppUrl,
} from './PortalConciergeModal';
import { PortalSalonIcon } from './PortalSalonIcons';

const ATELIER_STORY_IMAGE = require('../../../assets/editorial/legal_atelier_workspace.jpg');
const SALON_FALLBACK_IMAGE = require('../../../assets/editorial/portal_salon_hero.jpg');

export interface PortalMaisonJournalSectionProps {
    events: EditorialEvent[];
    posts: EditorialPost[];
    loading: boolean;
    responsive: PortalResponsiveMetrics;
    onRefresh?: () => void;
}

type ReaderTarget =
    | { kind: 'event'; item: EditorialEvent }
    | { kind: 'post'; item: EditorialPost };

function computeCountdownParts(isoDate?: string | null, nowMs?: number): {
    days: number;
    hours: number;
    minutes: number;
    isFuture: boolean;
} | null {
    if (!isoDate) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
    if (!match) return null;
    const targetMs = Date.UTC(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        19,
        0,
        0,
    );
    const refMs = typeof nowMs === 'number' ? nowMs : Date.now();
    const diff = targetMs - refMs;
    if (!Number.isFinite(diff) || diff <= 0) {
        return { days: 0, hours: 0, minutes: 0, isFuture: false };
    }
    const totalMinutes = Math.floor(diff / 60000);
    const days = Math.floor(totalMinutes / (60 * 24));
    const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
    const minutes = totalMinutes % 60;
    return { days, hours, minutes, isFuture: true };
}

function buildGoogleCalendarEventUrl(ev: EditorialEvent): string | null {
    if (!ev.event_date) return null;
    const cleanDate = ev.event_date.replace(/-/g, '').slice(0, 8);
    if (!/^\d{8}$/.test(cleanDate)) return null;
    const y = Number(cleanDate.slice(0, 4));
    const m = Number(cleanDate.slice(4, 6)) - 1;
    const d = Number(cleanDate.slice(6, 8));
    const nextDay = new Date(Date.UTC(y, m, d + 1));
    const endClean = `${nextDay.getUTCFullYear()}${String(nextDay.getUTCMonth() + 1).padStart(2, '0')}${String(nextDay.getUTCDate()).padStart(2, '0')}`;
    const title = encodeURIComponent(ev.title_es || 'Evento By Katherine Carroll');
    const details = encodeURIComponent(
        [ev.subtitle_es, ev.summary_es].filter(Boolean).join(' — '),
    );
    const location = encodeURIComponent(
        [ev.location_name, ev.location_address].filter(Boolean).join(', '),
    );
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${cleanDate}/${endClean}&details=${details}&location=${location}`;
}

function buildTopicWhatsAppUrl(
    whatsappNumber: string | undefined | null,
    contactPhone: string | undefined | null,
    subjectText: string,
): string | null {
    const base = resolveAtelierWhatsAppUrl(whatsappNumber, contactPhone);
    if (!base) return null;
    const cleanBase = base.split('?')[0];
    const msg = encodeURIComponent(
        `Hola Atelier By Katherine Carroll, te escribo desde mi Salón Privado sobre: ${subjectText}.`,
    );
    return `${cleanBase}?text=${msg}`;
}

export const PortalMaisonJournalSection: React.FC<PortalMaisonJournalSectionProps> = ({
    events,
    posts,
    loading,
    responsive,
    onRefresh,
}) => {
    const { publicSettings } = useAtelierSettings();
    const [selectedCategory, setSelectedCategory] = useState<EditorialCategory | 'all'>('all');
    const [readerTarget, setReaderTarget] = useState<ReaderTarget | null>(null);
    const [selectedGalleryIdx, setSelectedGalleryIdx] = useState<number>(0);
    const [nowMs, setNowMs] = useState<number>(() => Date.now());

    useEffect(() => {
        const timer = setInterval(() => setNowMs(Date.now()), 60000);
        return () => clearInterval(timer);
    }, []);

    const featuredEvent = useMemo(() => {
        if (events.length === 0) return null;
        return events.find((e) => e.is_featured) || events[0];
    }, [events]);

    const countdown = useMemo(
        () => computeCountdownParts(featuredEvent?.event_date, nowMs),
        [featuredEvent?.event_date, nowMs],
    );

    const vipItems = useMemo(() => {
        const vipEvents = events
            .filter((e) => e.category === 'vip_privileges' || e.vip_portal_only)
            .map((item) => ({ kind: 'event' as const, item }));
        const vipPosts = posts
            .filter((p) => p.category === 'vip_privileges' || p.vip_portal_only)
            .map((item) => ({ kind: 'post' as const, item }));
        return [...vipEvents, ...vipPosts];
    }, [events, posts]);

    const awardPosts = useMemo(
        () => posts.filter((p) => p.category === 'awards_trajectory'),
        [posts],
    );

    const filteredPosts = useMemo(() => {
        if (selectedCategory === 'all') return posts;
        return posts.filter((p) => p.category === selectedCategory);
    }, [posts, selectedCategory]);

    const openReader = (target: ReaderTarget) => {
        setSelectedGalleryIdx(0);
        setReaderTarget(target);
    };

    const directorName = (publicSettings.creative_director_name || 'Katherine Carroll').trim();
    const commercialName = (publicSettings.commercial_name || 'By Katherine Carroll').trim();
    const cityCountry = [publicSettings.city, publicSettings.country].filter(Boolean).join(', ');

    const handleConsultConcierge = (subject: string) => {
        const wa = buildTopicWhatsAppUrl(
            publicSettings.whatsapp_number,
            publicSettings.contact_phone,
            subject,
        );
        if (wa) {
            openExternalSafely(wa);
            return;
        }
        const email = (publicSettings.contact_email || 'info@bykatherinecarroll.com').trim();
        openExternalSafely(`mailto:${email}?subject=${encodeURIComponent(subject)}`);
    };

    const featuredHeroImg = featuredEvent
        ? resolveEditorialImageSource(featuredEvent.hero_image_path) || SALON_FALLBACK_IMAGE
        : SALON_FALLBACK_IMAGE;

    const categoryFilters: { key: EditorialCategory | 'all'; label: string; count: number }[] =
        useMemo(() => {
            const list: { key: EditorialCategory | 'all'; label: string; count: number }[] = [
                { key: 'all', label: 'Todo el Journal', count: posts.length },
            ];
            for (const cat of EDITORIAL_CATEGORIES) {
                const count = posts.filter((p) => p.category === cat).length;
                if (count > 0 || cat === 'vip_privileges') {
                    list.push({
                        key: cat,
                        label: EDITORIAL_CATEGORY_LABELS[cat].labelEs,
                        count,
                    });
                }
            }
            return list;
        }, [posts]);

    const readerGalleryUrls = useMemo(() => {
        if (!readerTarget) return [];
        const imgs: { source: any; caption?: string }[] = [];
        const mainPath =
            readerTarget.kind === 'event'
                ? readerTarget.item.hero_image_path
                : readerTarget.item.cover_image_path;
        const mainSrc = resolveEditorialImageSource(mainPath);
        if (mainSrc) {
            imgs.push({
                source: mainSrc,
                caption:
                    readerTarget.kind === 'event'
                        ? readerTarget.item.hero_image_alt_es
                        : readerTarget.item.cover_image_alt_es,
            });
        }
        for (const g of readerTarget.item.gallery || []) {
            const gSrc = resolveEditorialImageSource(g.image_path);
            if (gSrc) {
                imgs.push({ source: gSrc, caption: g.caption_es || g.alt_es });
            }
        }
        if (imgs.length === 0) {
            imgs.push({ source: SALON_FALLBACK_IMAGE });
        }
        return imgs;
    }, [readerTarget]);

    const gridStyleWeb3 =
        Platform.OS === 'web' && !responsive.isMobile
            ? ({
                  display: 'grid',
                  gridTemplateColumns: responsive.isDesktop
                      ? 'repeat(3, minmax(0, 1fr))'
                      : 'repeat(2, minmax(0, 1fr))',
                  gap: 16,
                  alignItems: 'stretch',
              } as any)
            : undefined;

    if (loading && events.length === 0 && posts.length === 0) {
        return (
            <View style={styles.loadingCard}>
                <ActivityIndicator size="large" color="#A78350" />
                <Text style={styles.loadingText}>
                    Preparando edición privada de Maison & The Journal...
                </Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* 1. HERO SPOTLIGHT DEL EVENTO DESTACADO + CUENTA REGRESIVA */}
            {featuredEvent ? (
                <View style={styles.spotlightCard}>
                    <Image
                        source={featuredHeroImg}
                        style={styles.spotlightBgImg}
                        resizeMode="cover"
                    />
                    <View style={styles.spotlightScrim} />

                    <View
                        style={[
                            styles.spotlightInner,
                            { padding: responsive.isMobile ? 18 : 26 },
                        ]}
                    >
                        <View style={styles.spotlightTopRow}>
                            <View style={styles.goldPill}>
                                <PortalSalonIcon
                                    name="spark"
                                    size={13}
                                    color="#DFBD83"
                                    fillAccent="transparent"
                                />
                                <Text style={styles.goldPillText}>
                                    THE JOURNAL ·{' '}
                                    {EDITORIAL_EVENT_STATUS_LABELS[
                                        featuredEvent.event_status
                                    ].labelEs.toUpperCase()}
                                </Text>
                            </View>
                            {featuredEvent.vip_portal_only ? (
                                <View style={styles.vipExclusiveBadge}>
                                    <Text style={styles.vipExclusiveText}>
                                        ✦ EXCLUSIVO SALÓN M09
                                    </Text>
                                </View>
                            ) : null}
                        </View>

                        <View
                            style={[
                                styles.spotlightSplit,
                                !responsive.isMobile && styles.spotlightSplitDesktop,
                            ]}
                        >
                            <View style={styles.spotlightPosterFrame}>
                                <Image
                                    source={featuredHeroImg}
                                    style={styles.spotlightPosterImg}
                                    resizeMode="cover"
                                />
                            </View>

                            <View style={styles.spotlightContentCol}>
                                {featuredEvent.collection_name ? (
                                    <Text style={styles.spotlightCollection}>
                                        COLECCIÓN {featuredEvent.collection_name.toUpperCase()}
                                    </Text>
                                ) : null}
                                <Text
                                    style={[
                                        styles.spotlightTitle,
                                        responsive.isMobile && styles.spotlightTitleMobile,
                                    ]}
                                >
                                    {featuredEvent.title_es}
                                </Text>
                                {featuredEvent.subtitle_es ? (
                                    <Text style={styles.spotlightSubtitle}>
                                        {featuredEvent.subtitle_es}
                                    </Text>
                                ) : null}
                                <Text style={styles.spotlightSummary} numberOfLines={3}>
                                    {featuredEvent.summary_es}
                                </Text>

                                <View style={styles.spotlightMetaRow}>
                                    {featuredEvent.event_date ? (
                                        <View style={styles.darkMetaChip}>
                                            <Text style={styles.darkMetaChipText}>
                                                📅 {formatEditorialDate(featuredEvent.event_date, 'es')}
                                                {featuredEvent.event_time_label
                                                    ? ` · ${featuredEvent.event_time_label}`
                                                    : ''}
                                            </Text>
                                        </View>
                                    ) : null}
                                    {featuredEvent.location_name ? (
                                        <View style={styles.darkMetaChip}>
                                            <Text style={styles.darkMetaChipText}>
                                                📍 {featuredEvent.location_name}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>

                                {countdown && countdown.isFuture ? (
                                    <View style={styles.countdownStrip}>
                                        <View style={styles.countdownCell}>
                                            <Text style={styles.countdownNum}>
                                                {String(countdown.days).padStart(2, '0')}
                                            </Text>
                                            <Text style={styles.countdownUnit}>DÍAS</Text>
                                        </View>
                                        <View style={styles.countdownCell}>
                                            <Text style={styles.countdownNum}>
                                                {String(countdown.hours).padStart(2, '0')}
                                            </Text>
                                            <Text style={styles.countdownUnit}>HORAS</Text>
                                        </View>
                                        <View style={styles.countdownCell}>
                                            <Text style={styles.countdownNum}>
                                                {String(countdown.minutes).padStart(2, '0')}
                                            </Text>
                                            <Text style={styles.countdownUnit}>MIN</Text>
                                        </View>
                                    </View>
                                ) : null}

                                <View style={styles.spotlightActionsRow}>
                                    <TouchableOpacity
                                        style={styles.goldActionBtn}
                                        onPress={() =>
                                            openReader({ kind: 'event', item: featuredEvent })
                                        }
                                        activeOpacity={0.86}
                                    >
                                        <Text style={styles.goldActionBtnText}>
                                            Leer Dossier del Evento →
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.ghostGoldBtn}
                                        onPress={() =>
                                            handleConsultConcierge(
                                                `Invitación / Información sobre ${featuredEvent.title_es}`,
                                            )
                                        }
                                        activeOpacity={0.84}
                                    >
                                        <PortalSalonIcon
                                            name="whatsapp"
                                            size={14}
                                            color="#DFBD83"
                                            fillAccent="transparent"
                                        />
                                        <Text style={styles.ghostGoldBtnText}>
                                            Atención VIP Concierge ↗
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </View>
                </View>
            ) : null}

            {/* 2. PRIVILEGIOS & OFERTAS EXCLUSIVAS DEL SALÓN M09 (OPCIÓN B) */}
            <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderSpread}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.sectionEyebrow}>
                            ✦ OPCIÓN B · EXCLUSIVO PARA CLIENTAS DEL SALÓN
                        </Text>
                        <Text style={styles.sectionTitle}>
                            Privilegios, Preventas & Ofertas VIP
                        </Text>
                    </View>
                    {onRefresh ? (
                        <TouchableOpacity
                            style={styles.refreshMiniBtn}
                            onPress={onRefresh}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.refreshMiniBtnText}>Actualizar</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>

                {vipItems.length > 0 ? (
                    <View style={[styles.cardsGrid, gridStyleWeb3]}>
                        {vipItems.map((entry) => {
                            const isEvent = entry.kind === 'event';
                            const item = entry.item;
                            const imgSrc =
                                resolveEditorialImageSource(
                                    isEvent
                                        ? (item as EditorialEvent).hero_image_path
                                        : (item as EditorialPost).cover_image_path,
                                ) || SALON_FALLBACK_IMAGE;
                            const dateStr = isEvent
                                ? (item as EditorialEvent).event_date
                                : (item as EditorialPost).published_date;

                            return (
                                <View key={`${entry.kind}-${item.id}`} style={styles.vipCard}>
                                    <View style={styles.vipPhotoWrap}>
                                        <Image
                                            source={imgSrc}
                                            style={styles.cardPhoto}
                                            resizeMode="cover"
                                        />
                                        <View style={styles.cardPhotoScrim} />
                                        <View style={styles.vipTagOverlay}>
                                            <Text style={styles.vipTagOverlayText}>
                                                ✦ PRIVILEGIO SALÓN M09
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={styles.vipCardBody}>
                                        {dateStr ? (
                                            <Text style={styles.vipDateText}>
                                                {formatEditorialDate(dateStr, 'es')}
                                            </Text>
                                        ) : null}
                                        <Text style={styles.vipCardTitle} numberOfLines={2}>
                                            {item.title_es}
                                        </Text>
                                        <Text style={styles.vipCardSummary} numberOfLines={3}>
                                            {item.summary_es}
                                        </Text>
                                        <View style={styles.vipActionsRow}>
                                            <TouchableOpacity
                                                style={styles.vipReserveBtn}
                                                onPress={() =>
                                                    handleConsultConcierge(
                                                        `Privilegio VIP: ${item.title_es}`,
                                                    )
                                                }
                                                activeOpacity={0.85}
                                            >
                                                <Text style={styles.vipReserveBtnText}>
                                                    Solicitar Privilegio ↗
                                                </Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={styles.vipReadBtn}
                                                onPress={() => openReader(entry)}
                                                activeOpacity={0.84}
                                            >
                                                <Text style={styles.vipReadBtnText}>Ver detalle</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                </View>
                            );
                        })}
                    </View>
                ) : (
                    <View style={styles.evergreenVipCard}>
                        <View style={styles.evergreenLeft}>
                            <Text style={styles.evergreenEyebrow}>
                                ✦ MEMBRESÍA PRIVADA DEL ATELIER
                            </Text>
                            <Text style={styles.evergreenTitle}>
                                Acceso Anticipado de Temporada & Asesoría de {directorName}
                            </Text>
                            <Text style={styles.evergreenText}>
                                Como clienta vinculada al Salón Privado, cuentas con prioridad para agendar pruebas privadas, solicitar avances de nuevas cápsulas y recibir propuestas curadas antes de su publicación abierta.
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.goldActionBtn}
                            onPress={() =>
                                handleConsultConcierge(
                                    'Consulta sobre privilegios y preventas vigentes para clientas VIP',
                                )
                            }
                            activeOpacity={0.85}
                        >
                            <Text style={styles.goldActionBtnText}>
                                Consultar con Concierge ↗
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>

            {/* 3. LA MAISON & KATHERINE CARROLL (IDENTIDAD, MARCA Y LOGROS) */}
            <View
                style={[
                    styles.maisonCard,
                    !responsive.isMobile && styles.maisonCardDesktop,
                ]}
            >
                <View
                    style={[
                        styles.maisonPhotoCol,
                        !responsive.isMobile && styles.maisonPhotoColDesktop,
                    ]}
                >
                    <Image
                        source={ATELIER_STORY_IMAGE}
                        style={styles.cardPhoto}
                        resizeMode="cover"
                    />
                    <View style={styles.maisonPhotoBadge}>
                        <Text style={styles.maisonPhotoBadgeText}>
                            {cityCountry ? cityCountry.toUpperCase() : 'ATELIER DE AUTOR'}
                        </Text>
                    </View>
                </View>

                <View style={styles.maisonBodyCol}>
                    <Text style={styles.sectionEyebrow}>LA MAISON & LA DISEÑADORA</Text>
                    <Text style={styles.maisonTitle}>
                        {directorName} · {commercialName}
                    </Text>
                    <Text style={styles.maisonDesc}>
                        Alta costura y sastrería arquitectónica hecha sobre medidas anatómicas únicas. Cada pieza une técnica artesanal del Caribe colombiano con escenarios internacionales como New York Fashion Week.
                    </Text>

                    <View style={styles.pillarsRow}>
                        <View style={styles.pillarChip}>
                            <Text style={styles.pillarChipText}>✦ Confección a Medida</Text>
                        </View>
                        <View style={styles.pillarChip}>
                            <Text style={styles.pillarChipText}>✦ Textiles de Autor</Text>
                        </View>
                        <View style={styles.pillarChip}>
                            <Text style={styles.pillarChipText}>✦ Proyección Internacional</Text>
                        </View>
                    </View>

                    {awardPosts.length > 0 ? (
                        <View style={styles.awardsMiniBox}>
                            <Text style={styles.awardsMiniLabel}>
                                LOGROS & HITOS DESTACADOS
                            </Text>
                            {awardPosts.slice(0, 2).map((aw) => (
                                <TouchableOpacity
                                    key={aw.id}
                                    style={styles.awardLinkRow}
                                    onPress={() => openReader({ kind: 'post', item: aw })}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.awardLinkText} numberOfLines={1}>
                                        ✦ {aw.title_es}
                                    </Text>
                                    <Text style={styles.awardArrow}>Leer →</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    ) : null}
                </View>
            </View>

            {/* 4. REVISTA INTERACTIVA THE JOURNAL (FILTROS POR CATEGORÍA) */}
            <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderSpread}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.sectionEyebrow}>REVISTA EDITORIAL DEL ATELIER</Text>
                        <Text style={styles.sectionTitle}>
                            Publicaciones, Prensa, Colecciones & Backstage
                        </Text>
                    </View>
                </View>

                {responsive.isMobile ? (
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.filtersHorizontalRow}
                    >
                        {categoryFilters.map((cat) => {
                            const active = selectedCategory === cat.key;
                            return (
                                <TouchableOpacity
                                    key={cat.key}
                                    style={[styles.catPill, active && styles.catPillActive]}
                                    onPress={() => setSelectedCategory(cat.key)}
                                >
                                    <Text
                                        style={[
                                            styles.catPillText,
                                            active && styles.catPillTextActive,
                                        ]}
                                    >
                                        {cat.label} ({cat.count})
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                ) : (
                    <View style={styles.filtersWrap}>
                        {categoryFilters.map((cat) => {
                            const active = selectedCategory === cat.key;
                            return (
                                <TouchableOpacity
                                    key={cat.key}
                                    style={[styles.catPill, active && styles.catPillActive]}
                                    onPress={() => setSelectedCategory(cat.key)}
                                >
                                    <Text
                                        style={[
                                            styles.catPillText,
                                            active && styles.catPillTextActive,
                                        ]}
                                    >
                                        {cat.label} ({cat.count})
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                )}

                {filteredPosts.length === 0 ? (
                    <View style={styles.emptyEditorialBox}>
                        <Text style={styles.emptyEditorialTitle}>
                            Sin publicaciones en esta categoría por ahora
                        </Text>
                        <Text style={styles.emptyEditorialSub}>
                            Explora otra categoría arriba o consulta con tu Concierge las próximas entregas de la Maison.
                        </Text>
                    </View>
                ) : (
                    <View style={[styles.cardsGrid, gridStyleWeb3]}>
                        {filteredPosts.map((post) => {
                            const coverSrc =
                                resolveEditorialImageSource(post.cover_image_path) ||
                                SALON_FALLBACK_IMAGE;
                            return (
                                <TouchableOpacity
                                    key={post.id}
                                    style={styles.postCard}
                                    onPress={() => openReader({ kind: 'post', item: post })}
                                    activeOpacity={0.86}
                                >
                                    <View style={styles.postCoverWrap}>
                                        <Image
                                            source={coverSrc}
                                            style={styles.cardPhoto}
                                            resizeMode="cover"
                                        />
                                        <View style={styles.cardPhotoScrim} />
                                        <View style={styles.postCatTag}>
                                            <Text style={styles.postCatTagText}>
                                                {EDITORIAL_CATEGORY_LABELS[post.category].labelEs}
                                            </Text>
                                        </View>
                                        {post.vip_portal_only ? (
                                            <View style={styles.postVipDot}>
                                                <Text style={styles.postVipDotText}>✦ VIP</Text>
                                            </View>
                                        ) : null}
                                    </View>

                                    <View style={styles.postCardBody}>
                                        <Text style={styles.postDateText}>
                                            {formatEditorialDate(post.published_date, 'es')}
                                            {post.external_source_name
                                                ? ` · ${post.external_source_name}`
                                                : ''}
                                        </Text>
                                        <Text style={styles.postCardTitle} numberOfLines={2}>
                                            {post.title_es}
                                        </Text>
                                        <Text style={styles.postCardSummary} numberOfLines={3}>
                                            {post.summary_es}
                                        </Text>
                                        <Text style={styles.postReadMore}>Leer artículo →</Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                )}
            </View>

            {/* 5. AGENDA DE PASARELAS Y EVENTOS PUBLICADOS */}
            {events.length > 0 ? (
                <View style={styles.sectionBlock}>
                    <Text style={styles.sectionEyebrow}>CALENDARIO DE LA MAISON</Text>
                    <Text style={styles.sectionTitle}>Pasarelas, Exhibiciones & Eventos</Text>

                    <View style={styles.eventsList}>
                        {events.map((ev) => {
                            const gcalUrl = buildGoogleCalendarEventUrl(ev);
                            const imgSrc =
                                resolveEditorialImageSource(ev.hero_image_path) ||
                                SALON_FALLBACK_IMAGE;
                            return (
                                <View key={ev.id} style={styles.eventRowCard}>
                                    <Image
                                        source={imgSrc}
                                        style={styles.eventRowThumb}
                                        resizeMode="cover"
                                    />
                                    <View style={styles.eventRowBody}>
                                        <View style={styles.eventRowBadges}>
                                            <Text style={styles.eventRowStatus}>
                                                {EDITORIAL_EVENT_STATUS_LABELS[
                                                    ev.event_status
                                                ].labelEs.toUpperCase()}
                                            </Text>
                                            {ev.vip_portal_only ? (
                                                <Text style={styles.eventVipInline}>
                                                    · ✦ EXCLUSIVO M09
                                                </Text>
                                            ) : null}
                                        </View>
                                        <Text style={styles.eventRowTitle}>{ev.title_es}</Text>
                                        <Text style={styles.eventRowMeta}>
                                            {ev.event_date
                                                ? formatEditorialDate(ev.event_date, 'es')
                                                : 'Fecha por confirmar'}
                                            {ev.location_name ? ` · ${ev.location_name}` : ''}
                                        </Text>
                                        <View style={styles.eventRowActions}>
                                            <TouchableOpacity
                                                style={styles.eventPrimaryMini}
                                                onPress={() => openReader({ kind: 'event', item: ev })}
                                            >
                                                <Text style={styles.eventPrimaryMiniText}>
                                                    Leer Dossier
                                                </Text>
                                            </TouchableOpacity>
                                            {gcalUrl ? (
                                                <TouchableOpacity
                                                    style={styles.eventOutlineMini}
                                                    onPress={() => openExternalSafely(gcalUrl)}
                                                >
                                                    <Text style={styles.eventOutlineMiniText}>
                                                        Google Calendar ↗
                                                    </Text>
                                                </TouchableOpacity>
                                            ) : null}
                                            {ev.external_url && isSafeHttpsUrl(ev.external_url) ? (
                                                <TouchableOpacity
                                                    style={styles.eventOutlineMini}
                                                    onPress={() =>
                                                        openExternalSafely(ev.external_url as string)
                                                    }
                                                >
                                                    <Text style={styles.eventOutlineMiniText}>
                                                        Sitio Oficial ↗
                                                    </Text>
                                                </TouchableOpacity>
                                            ) : null}
                                        </View>
                                    </View>
                                </View>
                            );
                        })}
                    </View>
                </View>
            ) : null}

            {/* LECTOR EDITORIAL INMERSIVO EN MODAL (SIN SALIR DEL SALÓN PRIVADO) */}
            <Modal
                visible={Boolean(readerTarget)}
                transparent
                animationType="fade"
                onRequestClose={() => setReaderTarget(null)}
            >
                <View style={styles.readerBackdrop}>
                    <Pressable
                        style={styles.readerDismissHitbox}
                        onPress={() => setReaderTarget(null)}
                    />
                    {readerTarget ? (
                        <View style={styles.readerShell}>
                            <View style={styles.readerHeader}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.readerEyebrow}>
                                        {EDITORIAL_CATEGORY_LABELS[
                                            readerTarget.item.category
                                        ].labelEs.toUpperCase()}
                                        {readerTarget.item.vip_portal_only
                                            ? ' · ✦ EXCLUSIVO SALÓN M09'
                                            : ''}
                                    </Text>
                                    <Text style={styles.readerTitle} numberOfLines={2}>
                                        {readerTarget.item.title_es}
                                    </Text>
                                </View>
                                <TouchableOpacity
                                    style={styles.readerCloseBtn}
                                    onPress={() => setReaderTarget(null)}
                                >
                                    <Text style={styles.readerCloseBtnText}>✕</Text>
                                </TouchableOpacity>
                            </View>

                            <ScrollView style={styles.readerBodyScroll}>
                                {readerGalleryUrls[selectedGalleryIdx] ? (
                                    <View style={styles.readerPhotoStage}>
                                        <Image
                                            source={readerGalleryUrls[selectedGalleryIdx].source}
                                            style={styles.readerMainImg}
                                            resizeMode="contain"
                                        />
                                        {readerGalleryUrls[selectedGalleryIdx].caption ? (
                                            <Text style={styles.readerCaption}>
                                                {readerGalleryUrls[selectedGalleryIdx].caption}
                                            </Text>
                                        ) : null}
                                    </View>
                                ) : null}

                                {readerGalleryUrls.length > 1 ? (
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={styles.readerThumbsRow}
                                    >
                                        {readerGalleryUrls.map((gItem, idx) => (
                                            <TouchableOpacity
                                                key={idx}
                                                style={[
                                                    styles.readerThumbFrame,
                                                    selectedGalleryIdx === idx &&
                                                        styles.readerThumbFrameActive,
                                                ]}
                                                onPress={() => setSelectedGalleryIdx(idx)}
                                            >
                                                <Image
                                                    source={gItem.source}
                                                    style={styles.cardPhoto}
                                                    resizeMode="cover"
                                                />
                                            </TouchableOpacity>
                                        ))}
                                    </ScrollView>
                                ) : null}

                                <View style={styles.readerArticleBox}>
                                    <Text style={styles.readerMetaDate}>
                                        {readerTarget.kind === 'event'
                                            ? formatEditorialDate(
                                                  readerTarget.item.event_date,
                                                  'es',
                                              ) || 'Evento de la Maison'
                                            : formatEditorialDate(
                                                  readerTarget.item.published_date,
                                                  'es',
                                              )}
                                        {readerTarget.kind === 'event' &&
                                        readerTarget.item.location_name
                                            ? ` · ${readerTarget.item.location_name}`
                                            : ''}
                                    </Text>
                                    {readerTarget.item.summary_es ? (
                                        <Text style={styles.readerLeadText}>
                                            {readerTarget.item.summary_es}
                                        </Text>
                                    ) : null}
                                    <Text style={styles.readerContentText}>
                                        {readerTarget.item.content_es ||
                                            readerTarget.item.summary_es}
                                    </Text>

                                    <View style={styles.readerFooterActions}>
                                        <TouchableOpacity
                                            style={styles.goldActionBtn}
                                            onPress={() =>
                                                handleConsultConcierge(
                                                    readerTarget.item.title_es,
                                                )
                                            }
                                        >
                                            <Text style={styles.goldActionBtnText}>
                                                Consultar con Concierge ↗
                                            </Text>
                                        </TouchableOpacity>

                                        {readerTarget.kind === 'event' &&
                                        readerTarget.item.external_url &&
                                        isSafeHttpsUrl(readerTarget.item.external_url) ? (
                                            <TouchableOpacity
                                                style={styles.vipReadBtn}
                                                onPress={() =>
                                                    openExternalSafely(
                                                        readerTarget.item.external_url as string,
                                                    )
                                                }
                                            >
                                                <Text style={styles.vipReadBtnText}>
                                                    Enlace Oficial ↗
                                                </Text>
                                            </TouchableOpacity>
                                        ) : null}

                                        {readerTarget.kind === 'post' &&
                                        readerTarget.item.external_source_url &&
                                        isSafeHttpsUrl(
                                            readerTarget.item.external_source_url,
                                        ) ? (
                                            <TouchableOpacity
                                                style={styles.vipReadBtn}
                                                onPress={() =>
                                                    openExternalSafely(
                                                        readerTarget.item
                                                            .external_source_url as string,
                                                    )
                                                }
                                            >
                                                <Text style={styles.vipReadBtnText}>
                                                    Fuente Original ↗
                                                </Text>
                                            </TouchableOpacity>
                                        ) : null}
                                    </View>
                                </View>
                            </ScrollView>
                        </View>
                    ) : null}
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        gap: 22,
        marginBottom: 14,
    },
    loadingCard: {
        backgroundColor: '#FBF7F1',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 36,
        alignItems: 'center',
        gap: 10,
    },
    loadingText: {
        color: '#766B62',
        fontSize: 13,
        fontFamily: typography.sans,
    },
    spotlightCard: {
        backgroundColor: '#171411',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.42)',
        overflow: 'hidden',
        position: 'relative',
    },
    spotlightBgImg: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        width: '100%',
        height: '100%',
        opacity: 0.28,
    },
    spotlightScrim: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(23, 20, 17, 0.78)',
    },
    spotlightInner: {
        position: 'relative',
        zIndex: 1,
        gap: 14,
    },
    spotlightTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    goldPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(223, 189, 131, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.42)',
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 5,
    },
    goldPillText: {
        color: '#DFBD83',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.1,
    },
    vipExclusiveBadge: {
        backgroundColor: '#DFBD83',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    vipExclusiveText: {
        color: '#171411',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.8,
    },
    spotlightSplit: {
        gap: 18,
    },
    spotlightSplitDesktop: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    spotlightPosterFrame: {
        width: '100%',
        maxWidth: 230,
        height: 280,
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.42)',
        backgroundColor: '#1E1A16',
        alignSelf: 'center',
    },
    spotlightPosterImg: {
        width: '100%',
        height: '100%',
    },
    spotlightContentCol: {
        flex: 1,
        gap: 8,
    },
    spotlightCollection: {
        color: '#DFBD83',
        fontSize: 10.5,
        fontWeight: '700',
        letterSpacing: 1.3,
    },
    spotlightTitle: {
        fontFamily: typography.serif,
        fontSize: 27,
        fontWeight: '700',
        color: '#F8F2E9',
        lineHeight: 33,
    },
    spotlightTitleMobile: {
        fontSize: 22,
        lineHeight: 28,
    },
    spotlightSubtitle: {
        color: '#E6D9C8',
        fontSize: 14,
        fontStyle: 'italic',
        fontFamily: typography.serif,
    },
    spotlightSummary: {
        color: '#C9BFB3',
        fontSize: 13,
        lineHeight: 19,
    },
    spotlightMetaRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 2,
    },
    darkMetaChip: {
        backgroundColor: 'rgba(248, 242, 233, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.22)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    darkMetaChipText: {
        color: '#E6D9C8',
        fontSize: 11,
        fontWeight: '500',
    },
    countdownStrip: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 4,
    },
    countdownCell: {
        backgroundColor: 'rgba(223, 189, 131, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.35)',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 7,
        alignItems: 'center',
        minWidth: 62,
    },
    countdownNum: {
        fontFamily: typography.serif,
        fontSize: 19,
        fontWeight: '700',
        color: '#DFBD83',
    },
    countdownUnit: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: '#C9BFB3',
    },
    spotlightActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 6,
    },
    goldActionBtn: {
        backgroundColor: '#DFBD83',
        borderRadius: 999,
        paddingHorizontal: 16,
        paddingVertical: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    goldActionBtnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
    },
    ghostGoldBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.48)',
        backgroundColor: 'rgba(248, 242, 233, 0.06)',
        borderRadius: 999,
        paddingHorizontal: 15,
        paddingVertical: 10,
    },
    ghostGoldBtnText: {
        color: '#DFBD83',
        fontSize: 12,
        fontWeight: '600',
    },
    sectionBlock: {
        gap: 12,
    },
    sectionHeaderSpread: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        flexWrap: 'wrap',
        gap: 10,
    },
    sectionEyebrow: {
        color: '#8A6A4A',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.3,
        marginBottom: 2,
    },
    sectionTitle: {
        fontFamily: typography.serif,
        fontSize: 21,
        fontWeight: '700',
        color: '#171411',
    },
    refreshMiniBtn: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#EFE4D3',
        borderWidth: 1,
        borderColor: '#D6C3A9',
    },
    refreshMiniBtnText: {
        color: '#171411',
        fontSize: 11.5,
        fontWeight: '600',
    },
    cardsGrid: {
        gap: 14,
    },
    vipCard: {
        backgroundColor: '#171411',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.45)',
        overflow: 'hidden',
        justifyContent: 'space-between',
    },
    vipPhotoWrap: {
        width: '100%',
        height: 165,
        position: 'relative',
        backgroundColor: '#241F1A',
    },
    cardPhoto: {
        width: '100%',
        height: '100%',
    },
    cardPhotoScrim: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(23, 20, 17, 0.25)',
    },
    vipTagOverlay: {
        position: 'absolute',
        top: 10,
        left: 10,
        backgroundColor: '#DFBD83',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    vipTagOverlayText: {
        color: '#171411',
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 0.7,
    },
    vipCardBody: {
        padding: 16,
        gap: 7,
        flex: 1,
        justifyContent: 'space-between',
    },
    vipDateText: {
        color: '#A78350',
        fontSize: 11,
        fontWeight: '600',
    },
    vipCardTitle: {
        fontFamily: typography.serif,
        fontSize: 18,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    vipCardSummary: {
        color: '#C9BFB3',
        fontSize: 12.5,
        lineHeight: 18,
    },
    vipActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 6,
    },
    vipReserveBtn: {
        backgroundColor: '#DFBD83',
        borderRadius: 999,
        paddingHorizontal: 13,
        paddingVertical: 8,
    },
    vipReserveBtnText: {
        color: '#171411',
        fontSize: 11.5,
        fontWeight: '700',
    },
    vipReadBtn: {
        borderWidth: 1,
        borderColor: '#D6C3A9',
        backgroundColor: '#EFE4D3',
        borderRadius: 999,
        paddingHorizontal: 13,
        paddingVertical: 8,
    },
    vipReadBtnText: {
        color: '#171411',
        fontSize: 11.5,
        fontWeight: '600',
    },
    evergreenVipCard: {
        backgroundColor: '#1E1A16',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.42)',
        padding: 20,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
    },
    evergreenLeft: {
        flex: 1,
        minWidth: 230,
        gap: 5,
    },
    evergreenEyebrow: {
        color: '#DFBD83',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.1,
    },
    evergreenTitle: {
        fontFamily: typography.serif,
        fontSize: 19,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    evergreenText: {
        color: '#C9BFB3',
        fontSize: 12.5,
        lineHeight: 18,
    },
    maisonCard: {
        backgroundColor: '#FBF7F1',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        overflow: 'hidden',
    },
    maisonCardDesktop: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    maisonPhotoCol: {
        width: '100%',
        height: 200,
        position: 'relative',
    },
    maisonPhotoColDesktop: {
        width: '36%',
        height: 'auto' as any,
        minHeight: 240,
    },
    maisonPhotoBadge: {
        position: 'absolute',
        bottom: 10,
        left: 10,
        backgroundColor: 'rgba(23, 20, 17, 0.85)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.45)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    maisonPhotoBadgeText: {
        color: '#DFBD83',
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 0.9,
    },
    maisonBodyCol: {
        flex: 1,
        padding: 20,
        gap: 8,
    },
    maisonTitle: {
        fontFamily: typography.serif,
        fontSize: 21,
        fontWeight: '700',
        color: '#171411',
    },
    maisonDesc: {
        color: '#4F453D',
        fontSize: 13,
        lineHeight: 19.5,
    },
    pillarsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 7,
        marginTop: 2,
    },
    pillarChip: {
        backgroundColor: '#EFE6D9',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    pillarChipText: {
        color: '#5C4735',
        fontSize: 11,
        fontWeight: '600',
    },
    awardsMiniBox: {
        marginTop: 6,
        backgroundColor: '#F3EADF',
        borderRadius: 12,
        padding: 12,
        gap: 6,
        borderLeftWidth: 3,
        borderLeftColor: '#A78350',
    },
    awardsMiniLabel: {
        color: '#8A6A4A',
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 0.9,
    },
    awardLinkRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    awardLinkText: {
        flex: 1,
        color: '#171411',
        fontSize: 12.5,
        fontWeight: '600',
    },
    awardArrow: {
        color: '#8A6A4A',
        fontSize: 11.5,
        fontWeight: '700',
    },
    filtersHorizontalRow: {
        flexDirection: 'row',
        gap: 8,
        paddingRight: 8,
    },
    filtersWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    catPill: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F5EDE2',
        borderWidth: 1,
        borderColor: '#E0D2BE',
    },
    catPillActive: {
        backgroundColor: '#171411',
        borderColor: '#A78350',
    },
    catPillText: {
        color: '#6E5544',
        fontSize: 11.5,
        fontWeight: '600',
    },
    catPillTextActive: {
        color: '#DFBD83',
    },
    emptyEditorialBox: {
        backgroundColor: '#FBF7F1',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 22,
        alignItems: 'center',
        gap: 6,
    },
    emptyEditorialTitle: {
        fontFamily: typography.serif,
        fontSize: 16,
        fontWeight: '700',
        color: '#171411',
    },
    emptyEditorialSub: {
        color: '#766B62',
        fontSize: 12.5,
        textAlign: 'center',
    },
    postCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        overflow: 'hidden',
        justifyContent: 'space-between',
    },
    postCoverWrap: {
        width: '100%',
        height: 165,
        position: 'relative',
        backgroundColor: '#171411',
    },
    postCatTag: {
        position: 'absolute',
        top: 10,
        left: 10,
        backgroundColor: 'rgba(23, 20, 17, 0.85)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.45)',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },
    postCatTagText: {
        color: '#DFBD83',
        fontSize: 9.5,
        fontWeight: '700',
    },
    postVipDot: {
        position: 'absolute',
        top: 10,
        right: 10,
        backgroundColor: '#DFBD83',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    postVipDotText: {
        color: '#171411',
        fontSize: 9.5,
        fontWeight: '700',
    },
    postCardBody: {
        padding: 15,
        gap: 6,
        flex: 1,
        justifyContent: 'space-between',
    },
    postDateText: {
        color: '#8A6A4A',
        fontSize: 11,
        fontWeight: '600',
    },
    postCardTitle: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '700',
        color: '#171411',
        lineHeight: 22,
    },
    postCardSummary: {
        color: '#5B5149',
        fontSize: 12.5,
        lineHeight: 18,
    },
    postReadMore: {
        color: '#8A6A4A',
        fontSize: 12,
        fontWeight: '700',
        marginTop: 4,
    },
    eventsList: {
        gap: 12,
    },
    eventRowCard: {
        backgroundColor: '#FBF7F1',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 14,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 14,
        alignItems: 'center',
    },
    eventRowThumb: {
        width: 82,
        height: 98,
        borderRadius: 12,
        backgroundColor: '#171411',
    },
    eventRowBody: {
        flex: 1,
        minWidth: 210,
        gap: 4,
    },
    eventRowBadges: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 4,
    },
    eventRowStatus: {
        color: '#8A6A4A',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
    },
    eventVipInline: {
        color: '#6E4F24',
        fontSize: 10,
        fontWeight: '700',
    },
    eventRowTitle: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '700',
        color: '#171411',
    },
    eventRowMeta: {
        color: '#6E5544',
        fontSize: 12,
    },
    eventRowActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 4,
    },
    eventPrimaryMini: {
        backgroundColor: '#171411',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    eventPrimaryMiniText: {
        color: '#DFBD83',
        fontSize: 11.5,
        fontWeight: '700',
    },
    eventOutlineMini: {
        backgroundColor: '#EFE4D3',
        borderWidth: 1,
        borderColor: '#D6C3A9',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    eventOutlineMiniText: {
        color: '#171411',
        fontSize: 11.5,
        fontWeight: '600',
    },
    readerBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.78)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    readerDismissHitbox: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
    },
    readerShell: {
        width: '100%',
        maxWidth: 760,
        maxHeight: '90%',
        backgroundColor: '#F8F2E9',
        borderRadius: 20,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.45)',
    },
    readerHeader: {
        backgroundColor: '#171411',
        padding: 18,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(223, 189, 131, 0.25)',
    },
    readerEyebrow: {
        color: '#DFBD83',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.1,
        marginBottom: 4,
    },
    readerTitle: {
        color: '#F8F2E9',
        fontFamily: typography.serif,
        fontSize: 20,
        fontWeight: '700',
    },
    readerCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(248, 242, 233, 0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    readerCloseBtnText: {
        color: '#F8F2E9',
        fontSize: 15,
        fontWeight: '600',
    },
    readerBodyScroll: {
        flex: 1,
    },
    readerPhotoStage: {
        backgroundColor: '#171411',
        width: '100%',
        padding: 14,
        alignItems: 'center',
        gap: 8,
    },
    readerMainImg: {
        width: '100%',
        height: 290,
        borderRadius: 10,
    },
    readerCaption: {
        color: '#C9BFB3',
        fontSize: 11.5,
        textAlign: 'center',
    },
    readerThumbsRow: {
        flexDirection: 'row',
        gap: 8,
        padding: 12,
        backgroundColor: '#EFE6D9',
    },
    readerThumbFrame: {
        width: 58,
        height: 58,
        borderRadius: 8,
        overflow: 'hidden',
        borderWidth: 1.5,
        borderColor: 'transparent',
    },
    readerThumbFrameActive: {
        borderColor: '#A78350',
    },
    readerArticleBox: {
        padding: 20,
        gap: 12,
    },
    readerMetaDate: {
        color: '#8A6A4A',
        fontSize: 12,
        fontWeight: '600',
    },
    readerLeadText: {
        fontFamily: typography.serif,
        fontSize: 16,
        color: '#171411',
        lineHeight: 24,
        fontStyle: 'italic',
    },
    readerContentText: {
        color: '#3A322C',
        fontSize: 13.5,
        lineHeight: 21,
    },
    readerFooterActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 6,
    },
});
