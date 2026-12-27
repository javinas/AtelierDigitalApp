import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Linking,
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
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../src/context/AuthContext';
import { useAtelierSettings } from '../src/context/AtelierSettingsContext';
import { colors } from '../src/theme/colors';
import { typography } from '../src/theme/typography';
import PublicFooter from '../src/components/PublicFooter';
import { SERVICES, ServiceItem } from '../src/data/servicesData';
import {
    LandingLanguageProvider,
    useLandingLanguage,
} from '../src/context/LandingLanguageContext';
import { LanguageSelector } from '../src/components/LanguageSelector';
import { EditorialJournalSection } from '../src/components/journal/EditorialJournalSection';
import { SeasonalGreetingModal } from '../src/components/journal/SeasonalGreetingModal';
import { LandingBrandArchiveSection } from '../src/components/brandArchive/LandingBrandArchiveSection';
import {
    trackCollectionView,
    trackContactClick,
    trackSocialMediaClick,
} from '../src/services/webAnalyticsTracker';
import { resolveHomeContinueRoute } from '../src/utils/homeRoute';
import {
    cloneDefaultLandingConfig,
    resolveLandingImageSource,
} from '../src/data/landingDefaults';
import { fetchPublicLandingConfig } from '../src/services/landingConfigService';
import {
    LandingCraftItemParam,
    LandingShowcaseConfig,
} from '../src/types/landingConfig';

function HomeScreenContent() {
    const { session, role, loading, signOut } = useAuth();
    const { publicSettings } = useAtelierSettings();
    const { width, height: windowHeight } = useWindowDimensions();
    const isDesktop = width >= 940;
    const isWideDesktop = width >= 1080;
    const isTablet = width >= 680 && width < 940;
    const { language, t } = useLandingLanguage();
    const isEn = language === 'en';

    const [landingConfig, setLandingConfig] = useState<LandingShowcaseConfig>(() =>
        cloneDefaultLandingConfig(),
    );
    const [selectedCraftItem, setSelectedCraftItem] = useState<LandingCraftItemParam | null>(
        null,
    );
    const [openFaqId, setOpenFaqId] = useState<string | null>('faq-appointment');

    useEffect(() => {
        let active = true;
        (async () => {
            const res = await fetchPublicLandingConfig();
            if (active && res.config) {
                setLandingConfig(res.config);
            }
        })();
        return () => {
            active = false;
        };
    }, []);

    const pickL = (esText: string, enText: string) => (isEn ? enText || esText : esText || enText);

    const visibleAuthorFacts = useMemo(
        () => landingConfig.authorAtelier.facts.filter((f) => f.visible),
        [landingConfig.authorAtelier.facts],
    );
    const visibleBespokeActs = useMemo(
        () => landingConfig.bespokeJourney.acts.filter((a) => a.visible),
        [landingConfig.bespokeJourney.acts],
    );
    const visibleModalities = useMemo(
        () => landingConfig.bespokeJourney.modalities.filter((m) => m.visible),
        [landingConfig.bespokeJourney.modalities],
    );
    const visibleCraftItems = useMemo(
        () => landingConfig.materialCraft.items.filter((i) => i.visible),
        [landingConfig.materialCraft.items],
    );
    const visiblePortalBenefits = useMemo(
        () => landingConfig.portalPreview.benefits.filter((b) => b.visible),
        [landingConfig.portalPreview.benefits],
    );
    const visibleVoices = useMemo(
        () => landingConfig.atelierVoices.items.filter((v) => v.visible),
        [landingConfig.atelierVoices.items],
    );
    const visibleFaqItems = useMemo(
        () => landingConfig.faqSection.items.filter((f) => f.visible),
        [landingConfig.faqSection.items],
    );

    // Propuesta F: Inyección/sincronización dinámica de JSON-LD FAQPage en Web
    useEffect(() => {
        if (Platform.OS !== 'web' || typeof document === 'undefined') return;
        try {
            const scriptId = 'atelier-faq-jsonld';
            const existing = document.getElementById(scriptId);
            if (!landingConfig.sections.showFaqSection || visibleFaqItems.length === 0) {
                if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
                return;
            }
            const schemaPayload = {
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                mainEntity: visibleFaqItems.map((item) => ({
                    '@type': 'Question',
                    name: isEn ? item.question_en || item.question_es : item.question_es,
                    acceptedAnswer: {
                        '@type': 'Answer',
                        text: isEn ? item.answer_en || item.answer_es : item.answer_es,
                    },
                })),
            };
            const scriptEl =
                existing ||
                Object.assign(document.createElement('script'), {
                    id: scriptId,
                    type: 'application/ld+json',
                });
            scriptEl.textContent = JSON.stringify(schemaPayload);
            if (!existing && document.head) {
                document.head.appendChild(scriptEl);
            }
        } catch {
            // Entornos sin DOM estándar
        }
    }, [isEn, landingConfig.sections.showFaqSection, visibleFaqItems]);

    const openWhatsAppConcierge = (source: string) => {
        trackContactClick(`whatsapp_${source}`);
        trackSocialMediaClick('whatsapp', source);
        const rawPhone = (
            publicSettings.whatsapp_number ||
            publicSettings.contact_phone ||
            '+573052430400'
        ).trim();
        const digits = rawPhone.replace(/[^\d]/g, '') || '573052430400';
        const prefill = pickL(
            landingConfig.concierge.whatsapp_prefill_es,
            landingConfig.concierge.whatsapp_prefill_en,
        );
        const waUrl = `https://wa.me/${digits}?text=${encodeURIComponent(prefill)}`;
        if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.open === 'function') {
            window.open(waUrl, '_blank', 'noopener,noreferrer');
            return;
        }
        Linking.openURL(waUrl).catch((err) => console.warn('Error al abrir WhatsApp:', err));
    };

    const authorDisplayName = landingConfig.authorAtelier.syncIdentityFromAtelierSettings
        ? publicSettings.creative_director_name ||
          landingConfig.authorAtelier.portrait_name_fallback
        : landingConfig.authorAtelier.portrait_name_fallback;

    const locationBadgeLabel = `${(publicSettings.city || 'BARRANQUILLA').toUpperCase()}, ${(
        publicSettings.country || 'COLOMBIA'
    ).toUpperCase()}`;

    const handleContinue = () => {
        router.push(resolveHomeContinueRoute(role));
    };

    // 4 servicios destacados para la portada comercial
    const featuredServices = [
        SERVICES.find((s) => s.id === 'alta-costura')!,
        SERVICES.find((s) => s.id === 'carnaval')!,
        SERVICES.find((s) => s.id === 'uniformes')!,
        SERVICES.find((s) => s.id === 'hogar')!,
    ];

    const getServiceCopy = (idx: number, service: ServiceItem) => {
        switch (idx) {
            case 0:
                return {
                    title: t.featuredServices.service1Title,
                    subtitle: t.featuredServices.service1Subtitle,
                    desc: t.featuredServices.service1Desc,
                };
            case 1:
                return {
                    title: t.featuredServices.service2Title,
                    subtitle: t.featuredServices.service2Subtitle,
                    desc: t.featuredServices.service2Desc,
                };
            case 2:
                return {
                    title: t.featuredServices.service3Title,
                    subtitle: t.featuredServices.service3Subtitle,
                    desc: t.featuredServices.service3Desc,
                };
            case 3:
                return {
                    title: t.featuredServices.service4Title,
                    subtitle: t.featuredServices.service4Subtitle,
                    desc: t.featuredServices.service4Desc,
                };
            default:
                return {
                    title: service.title,
                    subtitle: service.subtitle,
                    desc: service.shortDescription,
                };
        }
    };

    // En escritorio bloqueamos la altura del hero exactamente al alto de pantalla (100vh)
    const heroHeight = isDesktop
        ? Platform.select({
              web: '100vh' as any,
              default: Math.max(windowHeight, 660),
          })
        : undefined;

    return (
        <View style={styles.root}>
            {session && (role === 'designer' || role === 'admin') ? (
                <View style={styles.atelierPreviewBar}>
                    <View style={styles.atelierPreviewInner}>
                        <Text style={styles.atelierPreviewLabel}>
                            ✦ {role === 'admin' ? 'VISTA PÚBLICA (ADMIN)' : 'VISTA PÚBLICA (DISEÑADORA)'}
                        </Text>
                        <View style={styles.atelierPreviewActions}>
                            <TouchableOpacity
                                style={styles.atelierPreviewBtnPrimary}
                                onPress={() =>
                                    router.push(
                                        (role === 'admin' ? '/(admin)' : '/(designer)') as any,
                                    )
                                }
                                activeOpacity={0.85}
                            >
                                <Text style={styles.atelierPreviewBtnPrimaryText}>
                                    ← {role === 'admin' ? 'Volver al Panel Admin' : 'Volver al Atelier'}
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.atelierPreviewBtnGhost}
                                onPress={() =>
                                    router.push(
                                        (role === 'admin'
                                            ? '/(admin)/settings'
                                            : '/(designer)/settings') as any,
                                    )
                                }
                                activeOpacity={0.85}
                            >
                                <Text style={styles.atelierPreviewBtnGhostText}>
                                    ⚙ Configurar Portada
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.atelierPreviewBtnGhost}
                                onPress={() => router.push('/legado' as any)}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.atelierPreviewBtnGhostText}>✦ Legado</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            ) : null}

            <ScrollView
                style={styles.root}
                contentContainerStyle={styles.rootContent}
                showsVerticalScrollIndicator={false}
                bounces={false}
            >
            <StatusBar style="light" />

            {/* ============================================================== */}
            {/* HERO PRINCIPAL: COMPOSICIÓN EDITORIAL DE DOS PANELES (100VH)   */}
            {/* ============================================================== */}
            <View
                style={[
                    styles.mainContainer,
                    isDesktop && styles.desktopContainer,
                    isDesktop && { height: heroHeight, maxHeight: heroHeight },
                ]}
            >
                {/* ============================================================== */}
                {/* PANEL IZQUIERDO: DISEÑO DE AUTOR EDITORIAL (~70% EN ESCRITORIO)  */}
                {/* ============================================================== */}
                <View style={[styles.leftPanel, isDesktop && styles.leftPanelDesktop]}>
                    {/* Fotografía de la modelo y maniquí integrada en el fondo */}
                    <View style={[styles.modelImageWrapper, isDesktop && styles.modelImageWrapperDesktop]}>
                        <Image
                            source={require('../assets/editorial_model_smooth.png')}
                            style={styles.modelImage}
                            resizeMode={isDesktop ? 'cover' : 'contain'}
                        />
                    </View>

                    {/* Capa de contenido editorial sobre el fondo oscuro */}
                    <View style={styles.leftContent}>
                        {/* Cabecera superior: Logotipo + Navegación editorial + Selector de Idioma */}
                        <View style={styles.topHeader}>
                            <View style={styles.brandBox}>
                                <View style={styles.logoPlaque}>
                                    <Image
                                        source={require('../assets/logo_transparent.png')}
                                        style={styles.logoImage}
                                        resizeMode="contain"
                                    />
                                </View>
                                <Text style={styles.brandSubtitle}>{t.nav.brandSubtitle}</Text>
                            </View>

                            <View style={styles.headerRightGroup}>
                                {/* Navegación editorial */}
                                <View style={styles.topNav}>
                                    <TouchableOpacity
                                        onPress={() => router.push('/diseno')}
                                        activeOpacity={0.7}
                                        style={styles.navTouch}
                                    >
                                        <Text style={styles.topNavText}>{t.nav.design}</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.topNavBullet}>·</Text>
                                    <TouchableOpacity
                                        onPress={() => router.push('/creacion')}
                                        activeOpacity={0.7}
                                        style={styles.navTouch}
                                    >
                                        <Text style={styles.topNavText}>{t.nav.creation}</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.topNavBullet}>·</Text>
                                    <TouchableOpacity
                                        onPress={() => router.push('/exclusividad')}
                                        activeOpacity={0.7}
                                        style={styles.navTouch}
                                    >
                                        <Text style={styles.topNavText}>{t.nav.exclusivity}</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.topNavBullet}>·</Text>
                                    <TouchableOpacity
                                        onPress={() => router.push('/journal' as any)}
                                        activeOpacity={0.82}
                                        style={styles.topNavJournalPill}
                                        accessibilityRole="link"
                                        accessibilityLabel="The Journal — Eventos, noticias y prensa"
                                    >
                                        <Text style={styles.topNavJournalStar}>✦</Text>
                                        <Text style={styles.topNavJournalText}>{t.nav.journal}</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.topNavBullet}>·</Text>
                                    <TouchableOpacity
                                        onPress={() => router.push('/legado' as any)}
                                        activeOpacity={0.75}
                                        style={styles.navTouch}
                                    >
                                        <Text style={styles.topNavText}>
                                            {isEn ? 'Archive' : 'Legado'}
                                        </Text>
                                    </TouchableOpacity>
                                </View>

                                {/* Selector bilingüe ES / EN */}
                                <LanguageSelector compact={!isDesktop} />
                            </View>
                        </View>

                        {/* Titular Principal y Mensaje de Marca */}
                        <View style={styles.heroTextContainer}>
                            <Text style={styles.mainHeadline}>
                                {t.hero.headline}
                            </Text>

                            <Text style={styles.mainDescription}>
                                {t.hero.description}
                            </Text>

                            {/* Separador de ornamento dorado */}
                            <View style={styles.flourishRow}>
                                <View style={styles.flourishLine} />
                                <Image
                                    source={require('../assets/flourish.png')}
                                    style={styles.flourishIcon}
                                    resizeMode="contain"
                                />
                                <View style={styles.flourishLine} />
                            </View>

                            {/* Insignia Editorial de Lujo — The Journal / Runway 7 NYFW */}
                            <TouchableOpacity
                                onPress={() => router.push('/journal' as any)}
                                activeOpacity={0.86}
                                style={[
                                    styles.heroJournalCard,
                                    !isDesktop && styles.heroJournalCardMobile,
                                ]}
                                accessibilityRole="link"
                                accessibilityLabel={t.hero.journalKicker}
                            >
                                <View style={styles.heroJournalCopy}>
                                    <View style={styles.heroJournalKickerRow}>
                                        <Text style={styles.heroJournalStar}>✦</Text>
                                        <Text style={styles.heroJournalKicker}>
                                            {t.hero.journalKicker}
                                        </Text>
                                    </View>
                                    <Text style={styles.heroJournalTitle}>
                                        {t.hero.journalTitle}
                                    </Text>
                                </View>
                                <View style={styles.heroJournalCtaBadge}>
                                    <Text style={styles.heroJournalCtaText}>
                                        {t.hero.journalCta}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        </View>

                        {/* Tres Líneas de Especialidad con Iconos Lineales Dorados */}
                        <View style={styles.specialtiesContainer}>
                            <TouchableOpacity
                                style={styles.specialtyCol}
                                onPress={() => router.push('/diseno')}
                                activeOpacity={0.8}
                            >
                                <Image
                                    source={require('../assets/icon_mannequin.png')}
                                    style={styles.specialtyIcon}
                                    resizeMode="contain"
                                />
                                <Text style={styles.specialtyLabel}>
                                    {t.hero.specialty1}
                                </Text>
                            </TouchableOpacity>

                            <View style={styles.colDivider} />

                            <TouchableOpacity
                                style={styles.specialtyCol}
                                onPress={() => router.push('/creacion')}
                                activeOpacity={0.8}
                            >
                                <Image
                                    source={require('../assets/icon_dress.png')}
                                    style={styles.specialtyIcon}
                                    resizeMode="contain"
                                />
                                <Text style={styles.specialtyLabel}>
                                    {t.hero.specialty2}
                                </Text>
                            </TouchableOpacity>

                            <View style={styles.colDivider} />

                            <TouchableOpacity
                                style={styles.specialtyCol}
                                onPress={() => router.push('/exclusividad')}
                                activeOpacity={0.8}
                            >
                                <Image
                                    source={require('../assets/icon_sewing.png')}
                                    style={styles.specialtyIcon}
                                    resizeMode="contain"
                                />
                                <Text style={styles.specialtyLabel}>
                                    {t.hero.specialty3}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {/* Pie editorial izquierdo */}
                        <View style={styles.leftFooter}>
                            <View style={styles.leftFooterLine} />
                            <Text style={styles.leftFooterText}>
                                {t.hero.locationBar}
                            </Text>
                        </View>
                    </View>

                    {/* Divisor curvo dorado hacia el panel derecho (en escritorio) */}
                    {isDesktop && (
                        <View style={styles.curvedDividerContainer} pointerEvents="none">
                            <Image
                                source={require('../assets/curved_edge.png')}
                                style={styles.curvedDividerImage}
                                resizeMode="stretch"
                            />
                        </View>
                    )}
                </View>

                {/* ============================================================== */}
                {/* PANEL DERECHO: ACCESO ATELIER DIGITAL (~30% EN ESCRITORIO)     */}
                {/* ============================================================== */}
                <View style={[styles.rightPanel, isDesktop && styles.rightPanelDesktop]}>
                    <View style={styles.rightContent}>
                        <Text style={styles.welcomeTitle}>
                            {t.accessCard.welcomeTitle}
                        </Text>

                        <Text style={styles.welcomeSubtitle}>
                            {t.accessCard.welcomeSubtitle}
                        </Text>

                        {/* Separador de ornamento dorado */}
                        <View style={styles.rightFlourishRow}>
                            <View style={styles.rightFlourishLine} />
                            <Image
                                source={require('../assets/flourish.png')}
                                style={styles.rightFlourishIcon}
                                resizeMode="contain"
                            />
                            <View style={styles.rightFlourishLine} />
                        </View>

                        {/* Acciones de Entrada */}
                        {loading ? (
                            <View style={styles.loadingBox}>
                                <ActivityIndicator color={colors.champagneGold} size="small" />
                                <Text style={styles.loadingText}>{t.accessCard.connecting}</Text>
                            </View>
                        ) : session ? (
                            <View style={styles.authContainer}>
                                <View style={styles.sessionBox}>
                                    <Text style={styles.sessionRole}>
                                        {t.accessCard.sessionActive} ·{' '}
                                        {role === 'admin'
                                            ? t.accessCard.adminRole
                                            : role === 'designer'
                                              ? t.accessCard.designerRole
                                              : t.accessCard.clientRole}
                                    </Text>
                                    <Text style={styles.sessionEmail}>{session.user.email}</Text>
                                </View>

                                <TouchableOpacity
                                    style={styles.primaryButton}
                                    onPress={handleContinue}
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.primaryButtonText}>
                                        {role === 'admin'
                                            ? t.accessCard.continueAdmin
                                            : role === 'designer'
                                              ? t.accessCard.continueDesigner
                                              : t.accessCard.continueClient}
                                    </Text>
                                    <Text style={styles.buttonArrow}>→</Text>
                                </TouchableOpacity>

                                {(role === 'admin' || role === 'designer') && (
                                    <View style={styles.quickShortcutsRow}>
                                        <TouchableOpacity
                                            style={styles.quickShortcutBtn}
                                            onPress={() =>
                                                router.push(
                                                    role === 'admin'
                                                        ? '/(admin)/settings'
                                                        : '/(designer)/settings',
                                                )
                                            }
                                            activeOpacity={0.85}
                                        >
                                            <Text style={styles.quickShortcutBtnText}>
                                                ⚙ Configuración
                                            </Text>
                                        </TouchableOpacity>

                                        {role === 'admin' && (
                                            <TouchableOpacity
                                                style={styles.quickShortcutBtn}
                                                onPress={() =>
                                                    router.push('/(admin)/communications')
                                                }
                                                activeOpacity={0.85}
                                            >
                                                <Text style={styles.quickShortcutBtnText}>
                                                    ✉ Comunicaciones SMTP
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                )}

                                <TouchableOpacity
                                    style={styles.logoutLink}
                                    onPress={() => signOut()}
                                    activeOpacity={0.7}
                                >
                                    <Text style={styles.logoutLinkText}>{t.accessCard.logout}</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={styles.buttonsContainer}>
                                <TouchableOpacity
                                    style={styles.primaryButton}
                                    onPress={() => router.push('/(auth)/login')}
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.primaryButtonText}>{t.accessCard.login}</Text>
                                    <Text style={styles.buttonArrow}>→</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.secondaryButton}
                                    onPress={() => router.push('/(auth)/register')}
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.secondaryButtonText}>{t.accessCard.register}</Text>
                                    <Text style={styles.secondaryButtonArrow}>→</Text>
                                </TouchableOpacity>

                                <View style={styles.heroLegalLinksRow}>
                                    <Text style={styles.heroLegalNote}>{t.accessCard.ageNotice}</Text>
                                    <TouchableOpacity
                                        onPress={() => router.push('/terminos-condiciones' as any)}
                                    >
                                        <Text style={styles.heroLegalLink}>{t.accessCard.termsLink}</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.heroLegalNote}> · </Text>
                                    <TouchableOpacity
                                        onPress={() => router.push('/politica-privacidad' as any)}
                                    >
                                        <Text style={styles.heroLegalLink}>{t.accessCard.privacyLink}</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.heroLegalNote}> · </Text>
                                    <TouchableOpacity
                                        onPress={() => router.push('/ia-transparencia' as any)}
                                    >
                                        <Text style={styles.heroLegalLink}>{t.accessCard.aiTransparencyLink}</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}

                        {/* Remate inferior: 'Diseño que inspira' con satén original */}
                        <View style={styles.footerSignatureWrapper}>
                            <Image
                                source={require('../assets/diseno_inspira_footer.jpg')}
                                style={styles.signatureImage}
                                resizeMode="contain"
                            />
                        </View>
                    </View>
                </View>
            </View>

            {/* ============================================================== */}
            {/* EXPANSIÓN EDITORIAL: VISIBLE AL HACER SCROLL HACIA ABAJO        */}
            {/* ============================================================== */}
            <View style={styles.editorialIntroSection}>
                <View style={styles.editorialIntroContent}>
                    <Text style={styles.sectionOverline}>{t.editorialIntro.overline}</Text>
                    <Text style={styles.editorialHeadline}>
                        {t.editorialIntro.headline}
                    </Text>
                    <Text style={styles.editorialLeadText}>
                        {t.editorialIntro.leadText}
                    </Text>

                    <View style={styles.flourishRowCenter}>
                        <View style={styles.flourishLine} />
                        <Image
                            source={require('../assets/flourish.png')}
                            style={styles.flourishIcon}
                            resizeMode="contain"
                        />
                        <View style={styles.flourishLine} />
                    </View>
                </View>
            </View>

            {/* TRES PILARES: DISEÑO, CREACIÓN, EXCLUSIVIDAD */}
            <View style={styles.pillarsSection}>
                <View style={[styles.pillarsGrid, isDesktop && styles.pillarsGridDesktop]}>
                    {/* Pilar 1: Diseño */}
                    <View style={[styles.pillarBox, isDesktop && styles.pillarBoxDesktop]}>
                        <Text style={styles.pillarNumber}>01</Text>
                        <Text style={styles.pillarTitle}>{t.pillars.pillar1Title}</Text>
                        <View style={styles.pillarGoldLine} />
                        <Text style={styles.pillarText}>
                            {t.pillars.pillar1Text}
                        </Text>
                        <TouchableOpacity
                            style={styles.pillarLink}
                            onPress={() => router.push('/diseno')}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.pillarLinkText}>{t.pillars.pillar1Link}</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Pilar 2: Creación */}
                    <View style={[styles.pillarBox, isDesktop && styles.pillarBoxDesktop]}>
                        <Text style={styles.pillarNumber}>02</Text>
                        <Text style={styles.pillarTitle}>{t.pillars.pillar2Title}</Text>
                        <View style={styles.pillarGoldLine} />
                        <Text style={styles.pillarText}>
                            {t.pillars.pillar2Text}
                        </Text>
                        <TouchableOpacity
                            style={styles.pillarLink}
                            onPress={() => router.push('/creacion')}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.pillarLinkText}>{t.pillars.pillar2Link}</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Pilar 3: Exclusividad */}
                    <View style={[styles.pillarBox, isDesktop && styles.pillarBoxDesktop]}>
                        <Text style={styles.pillarNumber}>03</Text>
                        <Text style={styles.pillarTitle}>{t.pillars.pillar3Title}</Text>
                        <View style={styles.pillarGoldLine} />
                        <Text style={styles.pillarText}>
                            {t.pillars.pillar3Text}
                        </Text>
                        <TouchableOpacity
                            style={styles.pillarLink}
                            onPress={() => router.push('/exclusividad')}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.pillarLinkText}>{t.pillars.pillar3Link}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            {/* LA AUTORA & EL ATELIER (OPCIÓN A · PARAMETRIZABLE) */}
            {landingConfig.sections.showAuthorAtelier ? (
                <View style={styles.authorAtelierSection}>
                    <View
                        style={[
                            styles.authorAtelierContainer,
                            isDesktop && styles.authorAtelierContainerDesktop,
                        ]}
                    >
                        {/* Columna Visual: Retrato Oficial */}
                        <View
                            style={[
                                styles.authorPortraitColumn,
                                isDesktop && styles.authorPortraitColumnDesktop,
                            ]}
                        >
                            <View style={styles.authorPortraitCard}>
                                <Image
                                    source={resolveLandingImageSource(
                                        landingConfig.authorAtelier.portrait_image_path,
                                        'local:editorial/katherine-portrait',
                                    )}
                                    style={styles.authorPortraitImage}
                                    resizeMode="cover"
                                />
                                <View style={styles.authorPortraitBadge}>
                                    <Text style={styles.authorPortraitBadgeText}>
                                        {pickL(
                                            landingConfig.authorAtelier.portrait_badge_es,
                                            landingConfig.authorAtelier.portrait_badge_en,
                                        )}
                                    </Text>
                                </View>
                                <View style={styles.authorPortraitCaption}>
                                    <Text style={styles.authorPortraitName}>
                                        {authorDisplayName}
                                    </Text>
                                    <Text style={styles.authorPortraitRole}>
                                        {pickL(
                                            landingConfig.authorAtelier.portrait_role_es,
                                            landingConfig.authorAtelier.portrait_role_en,
                                        )}
                                    </Text>
                                </View>
                            </View>
                        </View>

                        {/* Columna Narrativa + Escena del Atelier + Credenciales */}
                        <View
                            style={[
                                styles.authorNarrativeColumn,
                                isDesktop && styles.authorNarrativeColumnDesktop,
                            ]}
                        >
                            <View>
                                <Text style={styles.authorOverline}>
                                    {landingConfig.authorAtelier.syncIdentityFromAtelierSettings
                                        ? `${
                                              isEn
                                                  ? 'THE DESIGNER & ATELIER'
                                                  : 'LA AUTORA & EL ATELIER'
                                          } · ${locationBadgeLabel}`
                                        : pickL(
                                              landingConfig.authorAtelier.overline_es,
                                              landingConfig.authorAtelier.overline_en,
                                          )}
                                </Text>
                                <Text style={styles.authorHeadline}>
                                    {pickL(
                                        landingConfig.authorAtelier.headline_es,
                                        landingConfig.authorAtelier.headline_en,
                                    )}
                                </Text>
                                <View style={styles.authorGoldRule} />
                                <Text style={styles.authorBioText}>
                                    {pickL(
                                        landingConfig.authorAtelier.paragraph1_es,
                                        landingConfig.authorAtelier.paragraph1_en,
                                    )}
                                </Text>
                                <Text style={styles.authorBioText}>
                                    {pickL(
                                        landingConfig.authorAtelier.paragraph2_es,
                                        landingConfig.authorAtelier.paragraph2_en,
                                    )}
                                </Text>
                            </View>

                            {/* Escena Editorial del Atelier */}
                            <View style={styles.authorWorkspaceCard}>
                                <Image
                                    source={resolveLandingImageSource(
                                        landingConfig.authorAtelier.workspace_image_path,
                                        'local:editorial/atelier-workspace',
                                    )}
                                    style={styles.authorWorkspaceImage}
                                    resizeMode="cover"
                                />
                                <View style={styles.authorWorkspaceTopTag}>
                                    <Text style={styles.authorWorkspaceTopTagText}>
                                        {pickL(
                                            landingConfig.authorAtelier.workspace_badge_es,
                                            landingConfig.authorAtelier.workspace_badge_en,
                                        )}
                                    </Text>
                                </View>
                                <View style={styles.authorWorkspaceOverlay}>
                                    <Text style={styles.authorWorkspaceTitle}>
                                        {pickL(
                                            landingConfig.authorAtelier.workspace_title_es,
                                            landingConfig.authorAtelier.workspace_title_en,
                                        )}
                                    </Text>
                                    {landingConfig.authorAtelier.workspace_is_ai_assisted ? (
                                        <Text style={styles.authorWorkspaceAiNote}>
                                            {pickL(
                                                landingConfig.authorAtelier.workspace_ai_note_es,
                                                landingConfig.authorAtelier.workspace_ai_note_en,
                                            )}
                                        </Text>
                                    ) : null}
                                </View>
                            </View>

                            {/* Credenciales Verificadas Configurables */}
                            {visibleAuthorFacts.length > 0 ? (
                                <View
                                    style={[
                                        styles.authorFactsGrid,
                                        (isDesktop || isTablet) && styles.authorFactsGridRow,
                                    ]}
                                >
                                    {visibleAuthorFacts.map((fact) => (
                                        <View
                                            key={fact.id}
                                            style={[
                                                styles.authorFactCard,
                                                (isDesktop || isTablet) &&
                                                    styles.authorFactCardFlex,
                                            ]}
                                        >
                                            <Text style={styles.authorFactValue}>
                                                {pickL(fact.value_es, fact.value_en)}
                                            </Text>
                                            <Text style={styles.authorFactLabel}>
                                                {pickL(fact.label_es, fact.label_en)}
                                            </Text>
                                        </View>
                                    ))}
                                </View>
                            ) : null}

                            {/* Acciones Editoriales Suaves */}
                            <View style={styles.authorActionsRow}>
                                <TouchableOpacity
                                    style={styles.authorPrimaryBtn}
                                    onPress={() => router.push('/journal')}
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.authorPrimaryBtnText}>
                                        {pickL(
                                            landingConfig.authorAtelier.primary_cta_es,
                                            landingConfig.authorAtelier.primary_cta_en,
                                        )}
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.authorSecondaryBtn}
                                    onPress={() => {
                                        trackContactClick('home_author_atelier');
                                        router.push('/contacto');
                                    }}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.authorSecondaryBtnText}>
                                        {pickL(
                                            landingConfig.authorAtelier.secondary_cta_es,
                                            landingConfig.authorAtelier.secondary_cta_en,
                                        )}
                                    </Text>
                                </TouchableOpacity>

                                {landingConfig.authorAtelier.runway_profile_url ? (
                                    <TouchableOpacity
                                        style={styles.authorRunwayLinkBtn}
                                        onPress={() =>
                                            Linking.openURL(
                                                landingConfig.authorAtelier.runway_profile_url,
                                            ).catch((err) =>
                                                console.warn('Error al abrir Runway 7:', err),
                                            )
                                        }
                                        activeOpacity={0.75}
                                    >
                                        <Text style={styles.authorRunwayLinkText}>
                                            {pickL(
                                                landingConfig.authorAtelier
                                                    .runway_profile_label_es,
                                                landingConfig.authorAtelier
                                                    .runway_profile_label_en,
                                            )}
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        </View>
                    </View>
                </View>
            ) : null}

            {/* EL VIAJE BESPOKE EN 4 ACTOS (PROPUESTA B · PARAMETRIZABLE) */}
            {landingConfig.sections.showBespokeJourney ? (
                <View style={styles.bespokeJourneySection}>
                    <View style={styles.bespokeJourneyContainer}>
                        <View style={styles.featuredHeader}>
                            <Text style={styles.sectionOverline}>
                                {pickL(
                                    landingConfig.bespokeJourney.overline_es,
                                    landingConfig.bespokeJourney.overline_en,
                                )}
                            </Text>
                            <Text style={styles.featuredSectionTitle}>
                                {pickL(
                                    landingConfig.bespokeJourney.title_es,
                                    landingConfig.bespokeJourney.title_en,
                                )}
                            </Text>
                            <Text style={styles.featuredSectionSubtitle}>
                                {pickL(
                                    landingConfig.bespokeJourney.subtitle_es,
                                    landingConfig.bespokeJourney.subtitle_en,
                                )}
                            </Text>
                        </View>

                        {/* Grilla de los Actos Configurables */}
                        <View
                            style={[
                                styles.bespokeActsGrid,
                                (isTablet || isDesktop) && styles.bespokeActsGridWrap,
                            ]}
                        >
                            {visibleBespokeActs.map((act) => {
                                const tags = isEn ? act.tags_en : act.tags_es;
                                return (
                                    <View
                                        key={act.id}
                                        style={[
                                            styles.bespokeActCard,
                                            isWideDesktop
                                                ? styles.bespokeActCardDesktop
                                                : isTablet || isDesktop
                                                ? styles.bespokeActCardTablet
                                                : undefined,
                                        ]}
                                    >
                                        <View style={styles.bespokeActHeader}>
                                            <Text style={styles.bespokeActNum}>
                                                {pickL(act.code_es, act.code_en)}
                                            </Text>
                                            <View style={styles.bespokeActBadge}>
                                                <Text style={styles.bespokeActBadgeText}>
                                                    {pickL(act.badge_es, act.badge_en)}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.bespokeActProgressTrack}>
                                            <View
                                                style={[
                                                    styles.bespokeActProgressFill,
                                                    {
                                                        width: `${Math.min(
                                                            100,
                                                            Math.max(10, act.progress_pct),
                                                        )}%` as `${number}%`,
                                                    },
                                                ]}
                                            />
                                        </View>

                                        <Text style={styles.bespokeActTitle}>
                                            {pickL(act.title_es, act.title_en)}
                                        </Text>
                                        <Text style={styles.bespokeActDesc}>
                                            {pickL(act.desc_es, act.desc_en)}
                                        </Text>

                                        <View style={styles.bespokeActTagsRow}>
                                            {tags.map((tag) => (
                                                <View key={tag} style={styles.bespokeActTagPill}>
                                                    <Text style={styles.bespokeActTagText}>
                                                        ✦ {tag}
                                                    </Text>
                                                </View>
                                            ))}
                                        </View>
                                    </View>
                                );
                            })}
                        </View>

                        {/* Modalidades de Atención Configurables */}
                        {visibleModalities.length > 0 ? (
                            <View
                                style={[
                                    styles.modalitiesGrid,
                                    (isTablet || isDesktop) && styles.modalitiesGridRow,
                                ]}
                            >
                                {visibleModalities.map((mod) => (
                                    <View
                                        key={mod.id}
                                        style={[
                                            styles.modalityCard,
                                            (isTablet || isDesktop) && styles.modalityCardFlex,
                                        ]}
                                    >
                                        <Text style={styles.modalityEyebrow}>
                                            {pickL(mod.eyebrow_es, mod.eyebrow_en)}
                                        </Text>
                                        <Text style={styles.modalityTitle}>
                                            {pickL(mod.title_es, mod.title_en)}
                                        </Text>
                                        <Text style={styles.modalityDesc}>
                                            {pickL(mod.desc_es, mod.desc_en)}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        ) : null}

                        {/* Nota suave de exclusividad + CTAs */}
                        <View style={styles.bespokeFooterBox}>
                            <Text style={styles.bespokeExclusivityText}>
                                ✦{' '}
                                {pickL(
                                    landingConfig.bespokeJourney.exclusivity_note_es,
                                    landingConfig.bespokeJourney.exclusivity_note_en,
                                )}
                            </Text>

                            <View style={styles.bespokeActionsRow}>
                                <TouchableOpacity
                                    style={styles.authorPrimaryBtn}
                                    onPress={() => {
                                        trackContactClick('home_bespoke_journey');
                                        router.push({
                                            pathname: '/contacto',
                                            params: { servicio: 'alta-costura' },
                                        });
                                    }}
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.authorPrimaryBtnText}>
                                        {pickL(
                                            landingConfig.bespokeJourney.primary_cta_es,
                                            landingConfig.bespokeJourney.primary_cta_en,
                                        )}
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.authorSecondaryBtn}
                                    onPress={() => router.push('/exclusividad')}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.authorSecondaryBtnText}>
                                        {pickL(
                                            landingConfig.bespokeJourney.secondary_cta_es,
                                            landingConfig.bespokeJourney.secondary_cta_en,
                                        )}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </View>
            ) : null}

            {/* VITRINA VERDAD MATERIAL & EL OFICIO (PROPUESTA C1 · PARAMETRIZABLE) */}
            {landingConfig.sections.showMaterialCraft && visibleCraftItems.length > 0 ? (
                <View style={styles.materialCraftSection}>
                    <View style={styles.materialCraftContainer}>
                        <View style={styles.featuredHeader}>
                            <Text style={styles.sectionOverline}>
                                {pickL(
                                    landingConfig.materialCraft.overline_es,
                                    landingConfig.materialCraft.overline_en,
                                )}
                            </Text>
                            <Text style={styles.featuredSectionTitle}>
                                {pickL(
                                    landingConfig.materialCraft.title_es,
                                    landingConfig.materialCraft.title_en,
                                )}
                            </Text>
                            <Text style={styles.featuredSectionSubtitle}>
                                {pickL(
                                    landingConfig.materialCraft.subtitle_es,
                                    landingConfig.materialCraft.subtitle_en,
                                )}
                            </Text>
                        </View>

                        <View
                            style={[
                                styles.craftGrid,
                                (isTablet || isDesktop) && styles.craftGridTwoCol,
                            ]}
                        >
                            {visibleCraftItems.map((item) => (
                                <TouchableOpacity
                                    key={item.id}
                                    style={[
                                        styles.craftCard,
                                        (isTablet || isDesktop) && styles.craftCardTwoCol,
                                    ]}
                                    onPress={() => setSelectedCraftItem(item)}
                                    activeOpacity={0.9}
                                >
                                    <View style={styles.craftImageWrapper}>
                                        <Image
                                            source={resolveLandingImageSource(
                                                item.image_path,
                                                'local:garments/corset',
                                            )}
                                            style={styles.craftImage}
                                            resizeMode="cover"
                                        />
                                        <View style={styles.craftTopRow}>
                                            <View style={styles.craftCodeBadge}>
                                                <Text style={styles.craftCodeBadgeText}>
                                                    {item.code}
                                                </Text>
                                            </View>
                                            <View style={styles.craftZoomBadge}>
                                                <Text style={styles.craftZoomBadgeText}>
                                                    ⊕ {isEn ? 'Inspect' : 'Ampliar'}
                                                </Text>
                                            </View>
                                        </View>
                                        {item.is_ai_assisted_photo ? (
                                            <View style={styles.craftAiBar}>
                                                <Text style={styles.craftAiBarText}>
                                                    {t.trustGovernance.aiPhotoCaption}
                                                </Text>
                                            </View>
                                        ) : null}
                                    </View>

                                    <View style={styles.craftCardBody}>
                                        <View style={styles.craftCategoryRow}>
                                            <Text style={styles.craftCategoryText}>
                                                {pickL(item.category_es, item.category_en)}
                                            </Text>
                                            <Text style={styles.craftOriginBadge}>
                                                {pickL(item.badge_es, item.badge_en)}
                                            </Text>
                                        </View>
                                        <Text style={styles.craftTitle}>
                                            {pickL(item.title_es, item.title_en)}
                                        </Text>
                                        <View style={styles.cardGoldLine} />
                                        <Text style={styles.craftDetail}>
                                            {pickL(item.detail_es, item.detail_en)}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <View style={styles.viewAllContainer}>
                            <TouchableOpacity
                                style={styles.viewAllButton}
                                onPress={() => router.push('/creacion')}
                                activeOpacity={0.88}
                            >
                                <Text style={styles.viewAllButtonText}>
                                    {pickL(
                                        landingConfig.materialCraft.cta_es,
                                        landingConfig.materialCraft.cta_en,
                                    )}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            ) : null}

            {/* SECCIÓN DE SERVICIOS DESTACADOS */}
            <View style={styles.featuredSection}>
                <View style={styles.featuredHeader}>
                    <Text style={styles.sectionOverline}>{t.featuredServices.overline}</Text>
                    <Text style={styles.featuredSectionTitle}>
                        {t.featuredServices.title}
                    </Text>
                    <Text style={styles.featuredSectionSubtitle}>
                        {t.featuredServices.subtitle}
                    </Text>
                </View>

                <View style={[styles.featuredGrid, isDesktop && styles.featuredGridDesktop]}>
                    {featuredServices.map((service, idx) => {
                        const sText = getServiceCopy(idx, service);
                        return (
                            <View
                                key={service.id}
                                style={[styles.featuredCard, isDesktop && styles.featuredCardDesktop]}
                            >
                                <View style={styles.featuredImageWrapper}>
                                    <Image
                                        source={service.image}
                                        style={styles.featuredImage}
                                        resizeMode="cover"
                                    />
                                    <View style={styles.featuredImageTag}>
                                        <Text style={styles.featuredImageTagText}>0{idx + 1}</Text>
                                    </View>
                                </View>

                                <View style={styles.featuredBody}>
                                    <Text style={styles.featuredCardTitle}>{sText.title}</Text>
                                    {sText.subtitle ? (
                                        <Text style={styles.featuredCardSubtitle}>{sText.subtitle}</Text>
                                    ) : null}
                                    <View style={styles.cardGoldLine} />
                                    <Text style={styles.featuredCardDesc}>{sText.desc}</Text>

                                    <TouchableOpacity
                                        style={styles.featuredCta}
                                        onPress={() => {
                                            trackCollectionView(service.id, sText.title);
                                            router.push({
                                                pathname: '/contacto',
                                                params: { servicio: service.id },
                                            });
                                        }}
                                        activeOpacity={0.88}
                                    >
                                        <Text style={styles.featuredCtaText}>{t.featuredServices.ctaCard}</Text>
                                        <Text style={styles.featuredCtaArrow}>→</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        );
                    })}
                </View>

                {/* Botón para ver el catálogo completo */}
                <View style={styles.viewAllContainer}>
                    <TouchableOpacity
                        style={styles.viewAllButton}
                        onPress={() => router.push('/servicios')}
                        activeOpacity={0.88}
                    >
                        <Text style={styles.viewAllButtonText}>
                            {t.featuredServices.viewAllBtn}
                        </Text>
                        <Text style={styles.viewAllButtonArrow}>→</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* THE JOURNAL / EL JOURNAL — EVENTOS, NOTICIAS Y PRENSA */}
            <EditorialJournalSection lang={language} mode="landing" />

            {/* ARCHIVO HISTÓRICO & LEGADO (OPCIÓN 1 + 2 · PARAMETRIZABLE · MODO A) */}
            {landingConfig.sections.showBrandArchive ? (
                <LandingBrandArchiveSection
                    config={landingConfig.brandArchive}
                    isEn={isEn}
                />
            ) : null}

            {/* ANTICIPO DEL SALÓN PRIVADO M09 (PROPUESTA C2 · PARAMETRIZABLE) */}
            {landingConfig.sections.showPortalPreview ? (
                <View style={styles.portalPreviewSection}>
                    <View style={styles.portalPreviewContainer}>
                        <View
                            style={[
                                styles.portalPreviewCard,
                                isDesktop && styles.portalPreviewCardDesktop,
                            ]}
                        >
                            {/* Lado Visual del Salón M09 */}
                            <View
                                style={[
                                    styles.portalPreviewVisualCol,
                                    isDesktop && styles.portalPreviewVisualColDesktop,
                                ]}
                            >
                                <Image
                                    source={resolveLandingImageSource(
                                        landingConfig.portalPreview.hero_image_path,
                                        'local:editorial/portal-salon-hero',
                                    )}
                                    style={styles.portalPreviewHeroImg}
                                    resizeMode="cover"
                                />
                                <View style={styles.portalPreviewTopBadge}>
                                    <Text style={styles.portalPreviewTopBadgeText}>
                                        {pickL(
                                            landingConfig.portalPreview.hero_badge_es,
                                            landingConfig.portalPreview.hero_badge_en,
                                        )}
                                    </Text>
                                </View>
                                {landingConfig.portalPreview.hero_is_ai_assisted ? (
                                    <View style={styles.portalPreviewAiBar}>
                                        <Text style={styles.craftAiBarText}>
                                            {pickL(
                                                landingConfig.portalPreview.hero_ai_note_es,
                                                landingConfig.portalPreview.hero_ai_note_en,
                                            )}
                                        </Text>
                                    </View>
                                ) : null}
                            </View>

                            {/* Lado Informativo & 4 Beneficios */}
                            <View
                                style={[
                                    styles.portalPreviewBodyCol,
                                    isDesktop && styles.portalPreviewBodyColDesktop,
                                ]}
                            >
                                <Text style={styles.authorOverline}>
                                    {pickL(
                                        landingConfig.portalPreview.overline_es,
                                        landingConfig.portalPreview.overline_en,
                                    )}
                                </Text>
                                <Text style={styles.portalPreviewTitle}>
                                    {pickL(
                                        landingConfig.portalPreview.title_es,
                                        landingConfig.portalPreview.title_en,
                                    )}
                                </Text>
                                <Text style={styles.portalPreviewSubtitle}>
                                    {pickL(
                                        landingConfig.portalPreview.subtitle_es,
                                        landingConfig.portalPreview.subtitle_en,
                                    )}
                                </Text>

                                <View
                                    style={[
                                        styles.portalBenefitsGrid,
                                        (isTablet || isDesktop) && styles.portalBenefitsGridTwoCol,
                                    ]}
                                >
                                    {visiblePortalBenefits.map((benefit) => (
                                        <View
                                            key={benefit.id}
                                            style={[
                                                styles.portalBenefitCard,
                                                (isTablet || isDesktop) &&
                                                    styles.portalBenefitCardTwoCol,
                                            ]}
                                        >
                                            <Text style={styles.portalBenefitCode}>
                                                {benefit.code} ·{' '}
                                                {pickL(benefit.title_es, benefit.title_en)}
                                            </Text>
                                            <Text style={styles.portalBenefitDesc}>
                                                {pickL(benefit.desc_es, benefit.desc_en)}
                                            </Text>
                                        </View>
                                    ))}
                                </View>

                                <Text style={styles.portalPrivacyLockText}>
                                    🔒{' '}
                                    {pickL(
                                        landingConfig.portalPreview.privacy_note_es,
                                        landingConfig.portalPreview.privacy_note_en,
                                    )}
                                </Text>

                                <View style={styles.authorActionsRow}>
                                    {session ? (
                                        <TouchableOpacity
                                            style={styles.authorPrimaryBtn}
                                            onPress={handleContinue}
                                            activeOpacity={0.88}
                                        >
                                            <Text style={styles.authorPrimaryBtnText}>
                                                {pickL(
                                                    landingConfig.portalPreview
                                                        .cta_client_portal_es,
                                                    landingConfig.portalPreview
                                                        .cta_client_portal_en,
                                                )}
                                            </Text>
                                        </TouchableOpacity>
                                    ) : (
                                        <>
                                            <TouchableOpacity
                                                style={styles.authorPrimaryBtn}
                                                onPress={() => router.push('/(auth)/register')}
                                                activeOpacity={0.88}
                                            >
                                                <Text style={styles.authorPrimaryBtnText}>
                                                    {pickL(
                                                        landingConfig.portalPreview.cta_register_es,
                                                        landingConfig.portalPreview.cta_register_en,
                                                    )}
                                                </Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={styles.authorSecondaryBtn}
                                                onPress={() => router.push('/(auth)/login')}
                                                activeOpacity={0.85}
                                            >
                                                <Text style={styles.authorSecondaryBtnText}>
                                                    {pickL(
                                                        landingConfig.portalPreview.cta_login_es,
                                                        landingConfig.portalPreview.cta_login_en,
                                                    )}
                                                </Text>
                                            </TouchableOpacity>
                                        </>
                                    )}
                                </View>
                            </View>
                        </View>
                    </View>
                </View>
            ) : null}

            {/* SECCIÓN EDITORIAL DE CONFIDENCIALIDAD, PRIVACIDAD Y TRANSPARENCIA IA */}
            <View style={styles.trustGovernanceSection}>
                <View style={styles.trustGovernanceContainer}>
                    <View style={styles.featuredHeader}>
                        <Text style={styles.sectionOverline}>
                            {t.trustGovernance.overline}
                        </Text>
                        <Text style={styles.featuredSectionTitle}>
                            {t.trustGovernance.sectionTitle}
                        </Text>
                        <Text style={styles.featuredSectionSubtitle}>
                            {t.trustGovernance.sectionSubtitle}
                        </Text>
                    </View>

                    <View style={[styles.trustGrid, isDesktop && styles.trustGridDesktop]}>
                        {/* Tarjeta 1: Custodia de Datos y Medidas */}
                        <View style={[styles.trustCard, isDesktop && styles.trustCardDesktop]}>
                            <View style={styles.trustImageWrapper}>
                                <Image
                                    source={require('../assets/editorial/legal_privacy_custody.jpg')}
                                    style={styles.trustImage}
                                    resizeMode="cover"
                                />
                                <View style={styles.trustAiCaption}>
                                    <Text style={styles.trustAiCaptionText}>
                                        {t.trustGovernance.aiPhotoCaption}
                                    </Text>
                                </View>
                            </View>
                            <View style={styles.trustCardBody}>
                                <Text style={styles.trustCardEyebrow}>
                                    {t.trustGovernance.card1Eyebrow}
                                </Text>
                                <Text style={styles.trustCardTitle}>
                                    {t.trustGovernance.card1Title}
                                </Text>
                                <View style={styles.cardGoldLine} />
                                <Text style={styles.trustCardText}>
                                    {t.trustGovernance.card1Text}
                                </Text>
                                <View style={styles.trustLinksRow}>
                                    <TouchableOpacity
                                        style={styles.trustLinkBtn}
                                        onPress={() => router.push('/politica-privacidad' as any)}
                                    >
                                        <Text style={styles.trustLinkBtnText}>
                                            {t.trustGovernance.card1PrivacyLink}
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.trustLinkBtn}
                                        onPress={() => router.push('/aviso-privacidad' as any)}
                                    >
                                        <Text style={styles.trustLinkBtnText}>
                                            {t.trustGovernance.card1NoticeLink}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>

                        {/* Tarjeta 2: Transparencia en IA y Términos de Servicio */}
                        <View style={[styles.trustCard, isDesktop && styles.trustCardDesktop]}>
                            <View style={styles.trustImageWrapper}>
                                <Image
                                    source={require('../assets/editorial/legal_atelier_workspace.jpg')}
                                    style={styles.trustImage}
                                    resizeMode="cover"
                                />
                                <View style={styles.trustAiCaption}>
                                    <Text style={styles.trustAiCaptionText}>
                                        {t.trustGovernance.aiPhotoCaption}
                                    </Text>
                                </View>
                            </View>
                            <View style={styles.trustCardBody}>
                                <Text style={styles.trustCardEyebrow}>
                                    {t.trustGovernance.card2Eyebrow}
                                </Text>
                                <Text style={styles.trustCardTitle}>
                                    {t.trustGovernance.card2Title}
                                </Text>
                                <View style={styles.cardGoldLine} />
                                <Text style={styles.trustCardText}>
                                    {t.trustGovernance.card2Text}
                                </Text>
                                <View style={styles.trustLinksRow}>
                                    <TouchableOpacity
                                        style={styles.trustLinkBtn}
                                        onPress={() => router.push('/ia-transparencia' as any)}
                                    >
                                        <Text style={styles.trustLinkBtnText}>
                                            {t.trustGovernance.card2AiPolicyLink}
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.trustLinkBtn}
                                        onPress={() => router.push('/terminos-condiciones' as any)}
                                    >
                                        <Text style={styles.trustLinkBtnText}>
                                            {t.trustGovernance.card2TermsLink}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </View>
                </View>
            </View>

            {/* VOCES DEL ATELIER (PROPUESTA D1 · PARAMETRIZABLE) */}
            {landingConfig.sections.showAtelierVoices && visibleVoices.length > 0 ? (
                <View style={styles.voicesSection}>
                    <View style={styles.voicesContainer}>
                        <View style={styles.featuredHeader}>
                            <Text style={styles.sectionOverline}>
                                {pickL(
                                    landingConfig.atelierVoices.overline_es,
                                    landingConfig.atelierVoices.overline_en,
                                )}
                            </Text>
                            <Text style={styles.featuredSectionTitle}>
                                {pickL(
                                    landingConfig.atelierVoices.title_es,
                                    landingConfig.atelierVoices.title_en,
                                )}
                            </Text>
                            <Text style={styles.featuredSectionSubtitle}>
                                {pickL(
                                    landingConfig.atelierVoices.subtitle_es,
                                    landingConfig.atelierVoices.subtitle_en,
                                )}
                            </Text>
                        </View>

                        <View
                            style={[
                                styles.voicesGrid,
                                (isDesktop || isTablet) && styles.voicesGridRow,
                            ]}
                        >
                            {visibleVoices.map((voice) => (
                                <View
                                    key={voice.id}
                                    style={[
                                        styles.voiceCard,
                                        (isDesktop || isTablet) && styles.voiceCardFlex,
                                    ]}
                                >
                                    <Text style={styles.voiceQuoteMark}>“</Text>
                                    <Text style={styles.voiceQuoteText}>
                                        {pickL(voice.quote_es, voice.quote_en)}
                                    </Text>
                                    <View style={styles.voiceFooter}>
                                        <View style={styles.voiceGoldDivider} />
                                        <Text style={styles.voiceAuthor}>
                                            {pickL(voice.author_es, voice.author_en)}
                                        </Text>
                                        <Text style={styles.voiceOccasion}>
                                            {pickL(voice.occasion_es, voice.occasion_en)}
                                        </Text>
                                    </View>
                                </View>
                            ))}
                        </View>

                        <View style={styles.pressStripBox}>
                            <Text style={styles.pressStripText}>
                                ✦{' '}
                                {pickL(
                                    landingConfig.atelierVoices.press_strip_es,
                                    landingConfig.atelierVoices.press_strip_en,
                                )}
                            </Text>
                        </View>
                    </View>
                </View>
            ) : null}

            {/* PREGUNTAS FRECUENTES VIP · ACORDEÓN + SCHEMA SEO (PROPUESTA D2) */}
            {landingConfig.sections.showFaqSection && visibleFaqItems.length > 0 ? (
                <View style={styles.faqSection}>
                    <View style={styles.faqContainer}>
                        <View style={styles.featuredHeader}>
                            <Text style={styles.sectionOverline}>
                                {pickL(
                                    landingConfig.faqSection.overline_es,
                                    landingConfig.faqSection.overline_en,
                                )}
                            </Text>
                            <Text style={styles.featuredSectionTitle}>
                                {pickL(
                                    landingConfig.faqSection.title_es,
                                    landingConfig.faqSection.title_en,
                                )}
                            </Text>
                            <Text style={styles.featuredSectionSubtitle}>
                                {pickL(
                                    landingConfig.faqSection.subtitle_es,
                                    landingConfig.faqSection.subtitle_en,
                                )}
                            </Text>
                        </View>

                        <View style={styles.faqList}>
                            {visibleFaqItems.map((item, idx) => {
                                const isOpen = openFaqId === item.id;
                                return (
                                    <TouchableOpacity
                                        key={item.id}
                                        style={[styles.faqItemCard, isOpen && styles.faqItemCardOpen]}
                                        onPress={() => setOpenFaqId(isOpen ? null : item.id)}
                                        activeOpacity={0.88}
                                    >
                                        <View style={styles.faqQuestionRow}>
                                            <Text style={styles.faqIndexCode}>
                                                0{idx + 1}
                                            </Text>
                                            <Text style={styles.faqQuestionText}>
                                                {pickL(item.question_es, item.question_en)}
                                            </Text>
                                            <Text style={styles.faqToggleSymbol}>
                                                {isOpen ? '−' : '+'}
                                            </Text>
                                        </View>
                                        {isOpen ? (
                                            <View style={styles.faqAnswerBox}>
                                                <Text style={styles.faqAnswerText}>
                                                    {pickL(item.answer_es, item.answer_en)}
                                                </Text>
                                            </View>
                                        ) : null}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={styles.viewAllContainer}>
                            <TouchableOpacity
                                style={styles.authorSecondaryBtn}
                                onPress={() => {
                                    trackContactClick('home_faq_cta');
                                    router.push('/contacto');
                                }}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.authorSecondaryBtnText}>
                                    {pickL(
                                        landingConfig.faqSection.cta_es,
                                        landingConfig.faqSection.cta_en,
                                    )}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            ) : null}

            {/* BANNER DE INVITACIÓN DIRECTA + CONCIERGE WHATSAPP (PROPUESTA E) */}
            <View style={styles.finalHomeBanner}>
                <View style={styles.finalHomeContent}>
                    <Text style={styles.finalHomeTitle}>
                        {t.contactBanner.title}
                    </Text>
                    <Text style={styles.finalHomeDesc}>
                        {t.contactBanner.description}
                    </Text>
                    <View style={styles.finalBannerActionsRow}>
                        <TouchableOpacity
                            style={styles.finalHomeBtn}
                            onPress={() => {
                                trackContactClick('home_final_banner');
                                router.push('/contacto');
                            }}
                            activeOpacity={0.88}
                        >
                            <Text style={styles.finalHomeBtnText}>{t.contactBanner.cta}</Text>
                            <Text style={styles.finalHomeBtnArrow}>→</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.finalWhatsappBtn}
                            onPress={() => openWhatsAppConcierge('home_final_banner')}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.finalWhatsappBtnText}>
                                ✦{' '}
                                {pickL(
                                    landingConfig.concierge.banner_whatsapp_cta_es,
                                    landingConfig.concierge.banner_whatsapp_cta_en,
                                )}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            {/* PIE DE PÁGINA EDITORIAL COMPARTIDO */}
            <PublicFooter />

            {/* POSTAL ESTACIONAL / CARTA DE LA MAISON (1 VEZ POR SESIÓN · CONTROLADA DESDE THE JOURNAL) */}
            <SeasonalGreetingModal lang={language} />

            {/* LIGHTBOX INTERACTIVO PARA INSPECCIÓN DE TÉCNICAS & TEXTILES (PROPUESTA C1) */}
            <Modal
                visible={Boolean(selectedCraftItem)}
                transparent
                animationType="fade"
                onRequestClose={() => setSelectedCraftItem(null)}
            >
                <View style={styles.craftModalBackdrop}>
                    <View style={styles.craftModalCard}>
                        {selectedCraftItem ? (
                            <>
                                <View style={styles.craftModalImageBox}>
                                    <Image
                                        source={resolveLandingImageSource(
                                            selectedCraftItem.image_path,
                                            'local:garments/corset',
                                        )}
                                        style={styles.craftModalImage}
                                        resizeMode="cover"
                                    />
                                    <TouchableOpacity
                                        style={styles.craftModalCloseBtn}
                                        onPress={() => setSelectedCraftItem(null)}
                                    >
                                        <Text style={styles.craftModalCloseText}>✕</Text>
                                    </TouchableOpacity>
                                </View>
                                <View style={styles.craftModalBody}>
                                    <Text style={styles.authorOverline}>
                                        {selectedCraftItem.code} ·{' '}
                                        {pickL(
                                            selectedCraftItem.category_es,
                                            selectedCraftItem.category_en,
                                        )}
                                    </Text>
                                    <Text style={styles.craftModalTitle}>
                                        {pickL(
                                            selectedCraftItem.title_es,
                                            selectedCraftItem.title_en,
                                        )}
                                    </Text>
                                    <View style={styles.authorGoldRule} />
                                    <Text style={styles.craftModalDesc}>
                                        {pickL(
                                            selectedCraftItem.detail_es,
                                            selectedCraftItem.detail_en,
                                        )}
                                    </Text>
                                    {selectedCraftItem.is_ai_assisted_photo ? (
                                        <Text style={styles.craftModalAiNote}>
                                            {t.trustGovernance.aiPhotoCaption}
                                        </Text>
                                    ) : null}
                                    <View style={styles.craftModalActions}>
                                        <TouchableOpacity
                                            style={styles.authorPrimaryBtn}
                                            onPress={() => {
                                                setSelectedCraftItem(null);
                                                trackContactClick('home_material_craft_modal');
                                                router.push({
                                                    pathname: '/contacto',
                                                    params: { servicio: 'alta-costura' },
                                                });
                                            }}
                                        >
                                            <Text style={styles.authorPrimaryBtnText}>
                                                {isEn
                                                    ? 'CONSULT ABOUT THIS CRAFT →'
                                                    : 'CONSULTAR SOBRE ESTE OFICIO →'}
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.authorSecondaryBtn}
                                            onPress={() => setSelectedCraftItem(null)}
                                        >
                                            <Text style={styles.authorSecondaryBtnText}>
                                                {isEn ? 'CLOSE' : 'CERRAR'}
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            </>
                        ) : null}
                    </View>
                </View>
            </Modal>
            </ScrollView>

            {/* BOTÓN FLOTANTE DISCRETO CONCIERGE WHATSAPP (PROPUESTA E · PARAMETRIZABLE) */}
            {landingConfig.sections.showConciergeFab ? (
                <TouchableOpacity
                    style={[styles.conciergeFab, !isDesktop && styles.conciergeFabCompact]}
                    onPress={() => openWhatsAppConcierge('home_floating_fab')}
                    activeOpacity={0.9}
                    accessibilityLabel={pickL(
                        landingConfig.concierge.fab_label_es,
                        landingConfig.concierge.fab_label_en,
                    )}
                >
                    <Text style={styles.conciergeFabDot}>✦</Text>
                    <Text style={styles.conciergeFabText}>
                        {pickL(
                            landingConfig.concierge.fab_label_es,
                            landingConfig.concierge.fab_label_en,
                        )}
                    </Text>
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

export default function HomeScreen() {
    return (
        <LandingLanguageProvider>
            <HomeScreenContent />
        </LandingLanguageProvider>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: '#171411',
    },
    atelierPreviewBar: {
        backgroundColor: '#120F0D',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(200, 168, 112, 0.45)',
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    atelierPreviewInner: {
        maxWidth: 1280,
        width: '100%',
        alignSelf: 'center',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    atelierPreviewLabel: {
        fontSize: 10.5,
        fontWeight: '800',
        letterSpacing: 1.3,
        color: colors.champagneGold,
        fontFamily: typography.sans,
    },
    atelierPreviewActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    atelierPreviewBtnPrimary: {
        backgroundColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 5,
    },
    atelierPreviewBtnPrimaryText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#171411',
        fontFamily: typography.sans,
    },
    atelierPreviewBtnGhost: {
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.45)',
        backgroundColor: '#231D18',
        paddingHorizontal: 11,
        paddingVertical: 5,
    },
    atelierPreviewBtnGhostText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#FBF8F3',
        fontFamily: typography.sans,
    },
    rootContent: {
        flexGrow: 1,
    },
    mainContainer: {
        width: '100%',
        flexDirection: 'column',
    },
    desktopContainer: {
        flexDirection: 'row',
        minHeight: 640,
        overflow: 'hidden',
    },

    /* ================= PANEL IZQUIERDO ================= */
    leftPanel: {
        backgroundColor: '#171411',
        position: 'relative',
        overflow: 'hidden',
        minHeight: 560,
    },
    leftPanelDesktop: {
        flex: 2.3, // ~70% del ancho
        height: '100%',
        maxHeight: '100%',
    },
    modelImageWrapper: {
        position: 'absolute',
        right: 0,
        top: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        alignItems: 'flex-end',
        justifyContent: 'flex-end',
        opacity: 0.95,
        overflow: 'hidden',
    },
    modelImageWrapperDesktop: {
        width: '56%',
        height: '100%',
    },
    modelImage: {
        width: '100%',
        height: '100%',
    },
    leftContent: {
        flex: 1,
        zIndex: 2,
        paddingHorizontal: 36,
        paddingTop: 32,
        paddingBottom: 24,
        justifyContent: 'space-between',
        maxWidth: 720,
        height: '100%',
    },
    topHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 16,
        flexWrap: 'wrap',
        marginBottom: 20,
    },
    brandBox: {
        alignItems: 'flex-start',
    },
    logoPlaque: {
        backgroundColor: '#171411',
        borderWidth: 1.2,
        borderColor: '#C8A870',
        borderRadius: 8,
        paddingHorizontal: 18,
        paddingVertical: 10,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.35,
        shadowRadius: 8,
        elevation: 4,
    },
    logoImage: {
        width: 175,
        height: 48,
    },
    brandSubtitle: {
        color: '#C8A870',
        fontSize: 10,
        letterSpacing: 4,
        fontWeight: '700',
        marginTop: 8,
        marginLeft: 4,
        fontFamily: typography.sans,
    },
    headerRightGroup: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingTop: 8,
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        flexShrink: 1,
    },
    topNav: {
        paddingRight: 2,
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    navTouch: {
        paddingVertical: 4,
        paddingHorizontal: 2,
    },
    topNavText: {
        color: '#D8CDC0',
        fontSize: 12,
        letterSpacing: 1.5,
        fontWeight: '400',
        fontFamily: typography.sans,
        opacity: 0.85,
    },
    topNavBullet: {
        color: '#C8A870',
        fontSize: 12,
        opacity: 0.7,
    },
    topNavJournalPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 5,
        paddingHorizontal: 13,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 106, 0.78)',
        backgroundColor: 'rgba(197, 160, 89, 0.16)',
        shadowColor: '#C5A059',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.25,
        shadowRadius: 10,
        elevation: 2,
    },
    topNavJournalStar: {
        color: '#E6C98B',
        fontSize: 10,
        lineHeight: 12,
    },
    topNavJournalText: {
        color: '#F6E8CC',
        fontSize: 12,
        letterSpacing: 1.2,
        fontWeight: '600',
        fontFamily: typography.serif,
    },
    heroJournalCard: {
        marginTop: 18,
        maxWidth: 472,
        paddingVertical: 13,
        paddingHorizontal: 16,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 106, 0.62)',
        backgroundColor: 'rgba(30, 24, 18, 0.90)',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 14,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.34,
        shadowRadius: 18,
        elevation: 4,
    },
    heroJournalCardMobile: {
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 10,
    },
    heroJournalCopy: {
        flex: 1,
        gap: 4,
    },
    heroJournalKickerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    heroJournalStar: {
        color: '#E6C98B',
        fontSize: 10,
    },
    heroJournalKicker: {
        color: '#DFC28D',
        fontSize: 10,
        letterSpacing: 2,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    heroJournalTitle: {
        color: '#F9F6F0',
        fontSize: 14,
        lineHeight: 20,
        fontFamily: typography.serif,
    },
    heroJournalCtaBadge: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 4,
        backgroundColor: '#C5A059',
        alignSelf: 'center',
    },
    heroJournalCtaText: {
        color: '#171411',
        fontSize: 10.5,
        fontWeight: '700',
        letterSpacing: 1.4,
        fontFamily: typography.sans,
    },
    heroTextContainer: {
        marginVertical: 10,
        maxWidth: 480,
    },
    mainHeadline: {
        color: '#F8F2E9',
        fontSize: 38,
        lineHeight: 46,
        fontWeight: '300',
        fontFamily: typography.serif,
        marginBottom: 14,
        letterSpacing: 0.3,
    },
    mainDescription: {
        color: '#D0C4B6',
        fontSize: 13,
        lineHeight: 21,
        fontFamily: typography.sans,
        maxWidth: 390,
        marginBottom: 18,
    },
    flourishRow: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '100%',
        maxWidth: 320,
    },
    flourishLine: {
        flex: 1,
        height: 1,
        backgroundColor: 'rgba(200, 168, 112, 0.45)',
    },
    flourishIcon: {
        width: 44,
        height: 20,
        marginHorizontal: 10,
        opacity: 0.9,
    },
    specialtiesContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: 'rgba(23, 20, 17, 0.55)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.25)',
        borderRadius: 4,
        paddingVertical: 12,
        paddingHorizontal: 12,
        maxWidth: 480,
        marginVertical: 10,
    },
    specialtyCol: {
        flex: 1,
        alignItems: 'center',
        paddingHorizontal: 4,
    },
    specialtyIcon: {
        width: 38,
        height: 42,
        marginBottom: 8,
    },
    specialtyLabel: {
        color: '#E6D9C8',
        fontSize: 11,
        lineHeight: 15,
        textAlign: 'center',
        fontFamily: typography.sans,
    },
    colDivider: {
        width: 1,
        height: 44,
        backgroundColor: 'rgba(200, 168, 112, 0.3)',
    },
    leftFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 10,
        gap: 12,
    },
    leftFooterLine: {
        width: 32,
        height: 1,
        backgroundColor: '#C8A870',
        opacity: 0.7,
    },
    leftFooterText: {
        color: '#C8A870',
        fontSize: 10,
        letterSpacing: 2,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    curvedDividerContainer: {
        position: 'absolute',
        right: -1,
        top: 0,
        bottom: 0,
        width: 60,
        height: '100%',
        zIndex: 10,
    },
    curvedDividerImage: {
        width: '100%',
        height: '100%',
    },

    /* ================= PANEL DERECHO ================= */
    rightPanel: {
        backgroundColor: '#FAF1E8',
        paddingHorizontal: 32,
        paddingVertical: 36,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
        overflow: 'hidden',
    },
    rightPanelDesktop: {
        flex: 1, // ~30% del ancho
        height: '100%',
        maxHeight: '100%',
    },
    rightContent: {
        width: '100%',
        maxWidth: 320,
        alignItems: 'center',
        zIndex: 2,
    },
    welcomeTitle: {
        color: '#171411',
        fontSize: 27,
        lineHeight: 34,
        fontWeight: '400',
        fontFamily: typography.serif,
        textAlign: 'center',
        marginBottom: 12,
    },
    welcomeSubtitle: {
        color: '#766B62',
        fontSize: 13,
        lineHeight: 20,
        textAlign: 'center',
        fontFamily: typography.sans,
        marginBottom: 18,
    },
    rightFlourishRow: {
        flexDirection: 'row',
        alignItems: 'center',
        width: 180,
        marginBottom: 24,
    },
    rightFlourishLine: {
        flex: 1,
        height: 1,
        backgroundColor: 'rgba(200, 168, 112, 0.5)',
    },
    rightFlourishIcon: {
        width: 36,
        height: 16,
        marginHorizontal: 8,
        opacity: 0.9,
    },
    buttonsContainer: {
        width: '100%',
        gap: 14,
        marginBottom: 18,
    },
    primaryButton: {
        backgroundColor: '#171411',
        borderWidth: 1.2,
        borderColor: '#C8A870',
        borderRadius: 8,
        height: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
        shadowColor: '#171411',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
        elevation: 2,
    },
    primaryButtonText: {
        color: '#F8F2E9',
        fontSize: 12,
        letterSpacing: 2,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    buttonArrow: {
        color: '#C8A870',
        fontSize: 14,
        marginLeft: 10,
        fontWeight: '600',
    },
    secondaryButton: {
        backgroundColor: '#FAF1E8',
        borderWidth: 1.2,
        borderColor: '#7A6046',
        borderRadius: 8,
        height: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
    secondaryButtonText: {
        color: '#171411',
        fontSize: 12,
        letterSpacing: 2,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    secondaryButtonArrow: {
        color: '#7A6046',
        fontSize: 14,
        marginLeft: 10,
        fontWeight: '600',
    },
    heroLegalLinksRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 2,
    },
    heroLegalNote: {
        color: '#968A7E',
        fontSize: 10.5,
        fontFamily: typography.sans,
    },
    heroLegalLink: {
        color: '#7A6046',
        fontSize: 10.5,
        fontWeight: '600',
        textDecorationLine: 'underline',
        fontFamily: typography.sans,
    },
    loadingBox: {
        paddingVertical: 20,
        alignItems: 'center',
        gap: 10,
    },
    loadingText: {
        color: '#766B62',
        fontSize: 12,
        fontFamily: typography.sans,
    },
    authContainer: {
        width: '100%',
        alignItems: 'center',
        gap: 12,
    },
    sessionBox: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 6,
        paddingVertical: 10,
        paddingHorizontal: 14,
        width: '100%',
        alignItems: 'center',
        marginBottom: 6,
    },
    sessionRole: {
        color: '#C8A870',
        fontSize: 9,
        letterSpacing: 2,
        fontWeight: '700',
        marginBottom: 2,
        fontFamily: typography.sans,
    },
    sessionEmail: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '500',
        fontFamily: typography.sans,
    },
    logoutLink: {
        paddingVertical: 6,
    },
    quickShortcutsRow: {
        width: '100%',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 8,
    },
    quickShortcutBtn: {
        borderWidth: 1,
        borderColor: colors.champagneGold,
        backgroundColor: '#FAF5EC',
        borderRadius: 4,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    quickShortcutBtnText: {
        color: colors.atelierBlack,
        fontSize: 11.5,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    logoutLinkText: {
        color: '#968A7E',
        fontSize: 11,
        textDecorationLine: 'underline',
        fontFamily: typography.sans,
    },
    footerSignatureWrapper: {
        width: '100%',
        alignItems: 'center',
        marginTop: 14,
    },
    signatureImage: {
        width: 240,
        height: 90,
    },

    /* ================= EXPANSIÓN EDITORIAL ================= */
    editorialIntroSection: {
        backgroundColor: '#191512',
        paddingVertical: 56,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.25)',
        alignItems: 'center',
    },
    editorialIntroContent: {
        maxWidth: 820,
        alignItems: 'center',
        textAlign: 'center',
    },
    sectionOverline: {
        color: colors.champagneGold,
        fontSize: 10.5,
        letterSpacing: 3,
        fontWeight: '700',
        marginBottom: 12,
        fontFamily: typography.sans,
        textAlign: 'center',
    },
    editorialHeadline: {
        color: '#FFFFFF',
        fontSize: 26,
        lineHeight: 34,
        fontFamily: typography.serif,
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: 14,
    },
    editorialLeadText: {
        color: '#D4C8B8',
        fontSize: 14.5,
        lineHeight: 23,
        fontFamily: typography.sans,
        textAlign: 'center',
        marginBottom: 22,
    },
    flourishRowCenter: {
        flexDirection: 'row',
        alignItems: 'center',
        width: 240,
    },

    /* ================= PILARES ================= */
    pillarsSection: {
        backgroundColor: '#14110E',
        paddingVertical: 52,
        paddingHorizontal: 24,
    },
    pillarsGrid: {
        maxWidth: 1200,
        marginHorizontal: 'auto',
        width: '100%',
        gap: 24,
    },
    pillarsGridDesktop: {
        flexDirection: 'row',
    },
    pillarBox: {
        backgroundColor: '#1B1713',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.25)',
        padding: 26,
    },
    pillarBoxDesktop: {
        flex: 1,
    },
    pillarNumber: {
        color: colors.champagneGold,
        fontSize: 18,
        fontWeight: '700',
        fontFamily: typography.serif,
        marginBottom: 8,
    },
    pillarTitle: {
        color: '#FFFFFF',
        fontSize: 19,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 10,
    },
    pillarGoldLine: {
        width: 32,
        height: 1.5,
        backgroundColor: colors.champagneGold,
        marginBottom: 12,
    },
    pillarText: {
        color: '#B5A99B',
        fontSize: 13,
        lineHeight: 20,
        marginBottom: 18,
        fontFamily: typography.sans,
    },
    pillarLink: {
        alignSelf: 'flex-start',
    },
    pillarLinkText: {
        color: colors.champagneGold,
        fontSize: 11.5,
        letterSpacing: 1,
        fontWeight: '700',
        fontFamily: typography.sans,
    },

    /* ================= LA AUTORA & EL ATELIER (OPCIÓN A) ================= */
    authorAtelierSection: {
        backgroundColor: '#1B1612',
        paddingVertical: 60,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.25)',
    },
    authorAtelierContainer: {
        maxWidth: 1200,
        marginHorizontal: 'auto',
        width: '100%',
        flexDirection: 'column',
        gap: 32,
        alignItems: 'center',
    },
    authorAtelierContainerDesktop: {
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: 40,
    },
    authorPortraitColumn: {
        width: '100%',
        maxWidth: 380,
        alignItems: 'center',
    },
    authorPortraitColumnDesktop: {
        flex: 0.85,
        maxWidth: 420,
    },
    authorPortraitCard: {
        width: '100%',
        aspectRatio: 1024 / 1536,
        borderRadius: 10,
        overflow: 'hidden',
        borderWidth: 1.5,
        borderColor: '#C8A870',
        backgroundColor: '#120F0D',
        position: 'relative',
    },
    authorPortraitImage: {
        width: '100%',
        height: '100%',
    },
    authorPortraitBadge: {
        position: 'absolute',
        top: 14,
        left: 14,
        backgroundColor: 'rgba(23, 20, 17, 0.88)',
        borderWidth: 1,
        borderColor: '#C8A870',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 4,
    },
    authorPortraitBadgeText: {
        color: '#E5C890',
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1.6,
        fontFamily: typography.sans,
    },
    authorPortraitCaption: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'rgba(20, 17, 14, 0.90)',
        paddingVertical: 14,
        paddingHorizontal: 18,
        borderTopWidth: 1,
        borderTopColor: 'rgba(200, 168, 112, 0.45)',
    },
    authorPortraitName: {
        color: '#FFFFFF',
        fontSize: 20,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 2,
    },
    authorPortraitRole: {
        color: '#D4C8B8',
        fontSize: 11.5,
        fontFamily: typography.sans,
        letterSpacing: 0.4,
    },
    authorNarrativeColumn: {
        width: '100%',
        gap: 20,
    },
    authorNarrativeColumnDesktop: {
        flex: 1.25,
        justifyContent: 'space-between',
    },
    authorOverline: {
        color: colors.champagneGold,
        fontSize: 10.5,
        letterSpacing: 2.8,
        fontWeight: '700',
        marginBottom: 8,
        fontFamily: typography.sans,
    },
    authorHeadline: {
        color: '#FFFFFF',
        fontSize: 26,
        lineHeight: 33,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 12,
    },
    authorGoldRule: {
        width: 48,
        height: 1.5,
        backgroundColor: colors.champagneGold,
        marginBottom: 14,
    },
    authorBioText: {
        color: '#D4C8B8',
        fontSize: 14.5,
        lineHeight: 22.5,
        fontFamily: typography.sans,
        marginBottom: 10,
    },
    authorWorkspaceCard: {
        width: '100%',
        height: 196,
        borderRadius: 8,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.35)',
        backgroundColor: '#120F0D',
        position: 'relative',
    },
    authorWorkspaceImage: {
        width: '100%',
        height: '100%',
    },
    authorWorkspaceTopTag: {
        position: 'absolute',
        top: 10,
        left: 12,
        backgroundColor: 'rgba(23, 20, 17, 0.84)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.5)',
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 4,
    },
    authorWorkspaceTopTagText: {
        color: colors.champagneGold,
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.5,
        fontFamily: typography.sans,
    },
    authorWorkspaceOverlay: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'rgba(20, 17, 14, 0.88)',
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.3)',
    },
    authorWorkspaceTitle: {
        color: '#FAF6F0',
        fontSize: 12.5,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 2,
    },
    authorWorkspaceAiNote: {
        color: '#B5A99B',
        fontSize: 9.5,
        fontStyle: 'italic',
        fontFamily: typography.sans,
    },
    authorFactsGrid: {
        flexDirection: 'column',
        gap: 10,
    },
    authorFactsGridRow: {
        flexDirection: 'row',
    },
    authorFactCard: {
        backgroundColor: '#14110E',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.28)',
        borderRadius: 6,
        paddingVertical: 12,
        paddingHorizontal: 14,
    },
    authorFactCardFlex: {
        flex: 1,
    },
    authorFactValue: {
        color: '#E5C890',
        fontSize: 15,
        fontFamily: typography.serif,
        fontWeight: '700',
        marginBottom: 3,
    },
    authorFactLabel: {
        color: '#B5A99B',
        fontSize: 11.5,
        lineHeight: 16,
        fontFamily: typography.sans,
    },
    authorActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 12,
        marginTop: 2,
    },
    authorPrimaryBtn: {
        backgroundColor: colors.champagneGold,
        paddingVertical: 11,
        paddingHorizontal: 20,
        borderRadius: 4,
    },
    authorPrimaryBtnText: {
        color: '#171411',
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.5,
        fontFamily: typography.sans,
    },
    authorSecondaryBtn: {
        backgroundColor: 'transparent',
        borderWidth: 1,
        borderColor: '#C8A870',
        paddingVertical: 10,
        paddingHorizontal: 18,
        borderRadius: 4,
    },
    authorSecondaryBtnText: {
        color: '#E5C890',
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.3,
        fontFamily: typography.sans,
    },
    authorRunwayLinkBtn: {
        paddingVertical: 6,
        paddingHorizontal: 4,
    },
    authorRunwayLinkText: {
        color: '#D4C8B8',
        fontSize: 11.5,
        fontWeight: '600',
        textDecorationLine: 'underline',
        fontFamily: typography.sans,
    },

    /* ================= VIAJE BESPOKE EN 4 ACTOS (PROPUESTA B) ================= */
    bespokeJourneySection: {
        backgroundColor: '#14110E',
        paddingVertical: 58,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.25)',
    },
    bespokeJourneyContainer: {
        maxWidth: 1200,
        marginHorizontal: 'auto',
        width: '100%',
    },
    bespokeActsGrid: {
        flexDirection: 'column',
        gap: 18,
        marginBottom: 22,
    },
    bespokeActsGridWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    bespokeActCard: {
        backgroundColor: '#1B1713',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.28)',
        borderRadius: 8,
        padding: 20,
        justifyContent: 'space-between',
    },
    bespokeActCardTablet: {
        width: '48.6%',
    },
    bespokeActCardDesktop: {
        width: '23.6%',
    },
    bespokeActHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
    },
    bespokeActNum: {
        color: '#E5C890',
        fontSize: 13,
        fontFamily: typography.serif,
        fontWeight: '700',
        letterSpacing: 1.5,
    },
    bespokeActBadge: {
        backgroundColor: 'rgba(200, 168, 112, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.35)',
        borderRadius: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    bespokeActBadgeText: {
        color: '#C8A870',
        fontSize: 8.5,
        fontWeight: '700',
        letterSpacing: 1.2,
        fontFamily: typography.sans,
    },
    bespokeActProgressTrack: {
        width: '100%',
        height: 2,
        backgroundColor: 'rgba(200, 168, 112, 0.18)',
        borderRadius: 2,
        marginBottom: 14,
        overflow: 'hidden',
    },
    bespokeActProgressFill: {
        height: '100%',
        backgroundColor: '#C8A870',
    },
    bespokeActTitle: {
        color: '#FFFFFF',
        fontSize: 17.5,
        lineHeight: 23,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 8,
    },
    bespokeActDesc: {
        color: '#C6B9AA',
        fontSize: 13,
        lineHeight: 20,
        fontFamily: typography.sans,
        marginBottom: 14,
        flex: 1,
    },
    bespokeActTagsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    bespokeActTagPill: {
        backgroundColor: '#120F0D',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.25)',
        borderRadius: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    bespokeActTagText: {
        color: '#D4C8B8',
        fontSize: 10.5,
        fontFamily: typography.sans,
        fontWeight: '600',
    },
    modalitiesGrid: {
        flexDirection: 'column',
        gap: 16,
        marginBottom: 24,
    },
    modalitiesGridRow: {
        flexDirection: 'row',
    },
    modalityCard: {
        backgroundColor: '#191512',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.28)',
        borderRadius: 8,
        padding: 18,
    },
    modalityCardFlex: {
        flex: 1,
    },
    modalityEyebrow: {
        color: colors.champagneGold,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 2,
        marginBottom: 5,
        fontFamily: typography.sans,
    },
    modalityTitle: {
        color: '#FFFFFF',
        fontSize: 16,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 5,
    },
    modalityDesc: {
        color: '#B5A99B',
        fontSize: 12.5,
        lineHeight: 19,
        fontFamily: typography.sans,
    },
    bespokeFooterBox: {
        alignItems: 'center',
        gap: 14,
        paddingTop: 6,
    },
    bespokeExclusivityText: {
        color: '#D4C8B8',
        fontSize: 12.5,
        fontStyle: 'italic',
        textAlign: 'center',
        fontFamily: typography.sans,
    },
    bespokeActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
    },

    /* ================= VERDAD MATERIAL & EL OFICIO (PROPUESTA C1) ================= */
    materialCraftSection: {
        backgroundColor: '#1B1612',
        paddingVertical: 58,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.25)',
    },
    materialCraftContainer: {
        maxWidth: 1200,
        marginHorizontal: 'auto',
        width: '100%',
    },
    craftGrid: {
        flexDirection: 'column',
        gap: 22,
    },
    craftGridTwoCol: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    craftCard: {
        backgroundColor: '#14110E',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.28)',
        borderRadius: 10,
        overflow: 'hidden',
    },
    craftCardTwoCol: {
        width: '48.6%',
    },
    craftImageWrapper: {
        height: 230,
        backgroundColor: '#0F0D0B',
        position: 'relative',
    },
    craftImage: {
        width: '100%',
        height: '100%',
    },
    craftTopRow: {
        position: 'absolute',
        top: 12,
        left: 12,
        right: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    craftCodeBadge: {
        backgroundColor: 'rgba(23, 20, 17, 0.90)',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 4,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },
    craftCodeBadgeText: {
        color: colors.champagneGold,
        fontSize: 11,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    craftZoomBadge: {
        backgroundColor: 'rgba(23, 20, 17, 0.84)',
        borderWidth: 1,
        borderColor: 'rgba(229, 200, 144, 0.45)',
        borderRadius: 4,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },
    craftZoomBadgeText: {
        color: '#FAF6F0',
        fontSize: 10,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    craftAiBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'rgba(20, 17, 14, 0.84)',
        paddingVertical: 5,
        paddingHorizontal: 12,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.25)',
    },
    craftAiBarText: {
        color: '#C6B9AA',
        fontSize: 9.5,
        fontStyle: 'italic',
        fontFamily: typography.sans,
    },
    craftCardBody: {
        padding: 20,
    },
    craftCategoryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 6,
    },
    craftCategoryText: {
        color: colors.champagneGold,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1.8,
        fontFamily: typography.sans,
    },
    craftOriginBadge: {
        color: '#E5C890',
        fontSize: 10,
        fontWeight: '600',
        backgroundColor: 'rgba(200, 168, 112, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.35)',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 4,
        fontFamily: typography.sans,
    },
    craftTitle: {
        color: '#FFFFFF',
        fontSize: 18,
        lineHeight: 24,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 10,
    },
    craftDetail: {
        color: '#C6B9AA',
        fontSize: 13,
        lineHeight: 20,
        fontFamily: typography.sans,
    },

    /* ================= ANTICIPO SALÓN PRIVADO M09 (PROPUESTA C2) ================= */
    portalPreviewSection: {
        backgroundColor: '#191512',
        paddingVertical: 58,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.25)',
    },
    portalPreviewContainer: {
        maxWidth: 1200,
        marginHorizontal: 'auto',
        width: '100%',
    },
    portalPreviewCard: {
        backgroundColor: '#14110E',
        borderWidth: 1.2,
        borderColor: 'rgba(200, 168, 112, 0.4)',
        borderRadius: 12,
        overflow: 'hidden',
        flexDirection: 'column',
    },
    portalPreviewCardDesktop: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    portalPreviewVisualCol: {
        width: '100%',
        height: 240,
        position: 'relative',
        backgroundColor: '#0F0D0B',
    },
    portalPreviewVisualColDesktop: {
        width: '42%',
        height: 'auto',
        minHeight: 420,
    },
    portalPreviewHeroImg: {
        width: '100%',
        height: '100%',
    },
    portalPreviewTopBadge: {
        position: 'absolute',
        top: 14,
        left: 14,
        backgroundColor: 'rgba(23, 20, 17, 0.90)',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 4,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    portalPreviewTopBadgeText: {
        color: '#E5C890',
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1.5,
        fontFamily: typography.sans,
    },
    portalPreviewAiBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'rgba(20, 17, 14, 0.88)',
        paddingVertical: 7,
        paddingHorizontal: 14,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.3)',
    },
    portalPreviewBodyCol: {
        padding: 24,
        gap: 14,
    },
    portalPreviewBodyColDesktop: {
        flex: 1,
        padding: 30,
        justifyContent: 'center',
    },
    portalPreviewTitle: {
        color: '#FFFFFF',
        fontSize: 23,
        lineHeight: 30,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    portalPreviewSubtitle: {
        color: '#D4C8B8',
        fontSize: 13.5,
        lineHeight: 21,
        fontFamily: typography.sans,
    },
    portalBenefitsGrid: {
        flexDirection: 'column',
        gap: 10,
        marginVertical: 4,
    },
    portalBenefitsGridTwoCol: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    portalBenefitCard: {
        backgroundColor: '#1B1713',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.25)',
        borderRadius: 8,
        padding: 13,
    },
    portalBenefitCardTwoCol: {
        width: '48.6%',
    },
    portalBenefitCode: {
        color: '#E5C890',
        fontSize: 12.5,
        fontFamily: typography.serif,
        fontWeight: '700',
        marginBottom: 4,
    },
    portalBenefitDesc: {
        color: '#B5A99B',
        fontSize: 12,
        lineHeight: 18,
        fontFamily: typography.sans,
    },
    portalPrivacyLockText: {
        color: '#C8A870',
        fontSize: 11.5,
        fontStyle: 'italic',
        fontFamily: typography.sans,
    },

    /* ================= LIGHTBOX OFICIO C1 ================= */
    craftModalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(12, 10, 8, 0.86)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    craftModalCard: {
        width: '100%',
        maxWidth: 660,
        backgroundColor: '#171411',
        borderRadius: 12,
        borderWidth: 1.2,
        borderColor: '#C8A870',
        overflow: 'hidden',
    },
    craftModalImageBox: {
        width: '100%',
        height: 300,
        backgroundColor: '#0F0D0B',
        position: 'relative',
    },
    craftModalImage: {
        width: '100%',
        height: '100%',
    },
    craftModalCloseBtn: {
        position: 'absolute',
        top: 12,
        right: 12,
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: 'rgba(20, 17, 14, 0.88)',
        borderWidth: 1,
        borderColor: '#C8A870',
        alignItems: 'center',
        justifyContent: 'center',
    },
    craftModalCloseText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
    },
    craftModalBody: {
        padding: 22,
    },
    craftModalTitle: {
        color: '#FFFFFF',
        fontSize: 21,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 10,
    },
    craftModalDesc: {
        color: '#D4C8B8',
        fontSize: 14,
        lineHeight: 22,
        fontFamily: typography.sans,
        marginBottom: 12,
    },
    craftModalAiNote: {
        color: '#9F9284',
        fontSize: 11,
        fontStyle: 'italic',
        marginBottom: 14,
        fontFamily: typography.sans,
    },
    craftModalActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginTop: 4,
    },

    /* ================= SERVICIOS DESTACADOS ================= */
    featuredSection: {
        backgroundColor: '#191512',
        paddingVertical: 56,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.2)',
    },
    featuredHeader: {
        maxWidth: 820,
        marginHorizontal: 'auto',
        width: '100%',
        alignItems: 'center',
        marginBottom: 36,
    },
    featuredSectionTitle: {
        color: '#FFFFFF',
        fontSize: 24,
        fontFamily: typography.serif,
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: 8,
    },
    featuredSectionSubtitle: {
        color: '#B5A99B',
        fontSize: 14,
        textAlign: 'center',
        fontFamily: typography.sans,
    },
    featuredGrid: {
        maxWidth: 1200,
        marginHorizontal: 'auto',
        width: '100%',
        gap: 24,
    },
    featuredGridDesktop: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    featuredCard: {
        backgroundColor: '#14110E',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.22)',
        overflow: 'hidden',
    },
    featuredCardDesktop: {
        width: '48.5%',
    },
    featuredImageWrapper: {
        height: 200,
        position: 'relative',
        backgroundColor: '#0F0D0B',
    },
    featuredImage: {
        width: '100%',
        height: '100%',
    },
    featuredImageTag: {
        position: 'absolute',
        top: 12,
        right: 12,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 4,
    },
    featuredImageTagText: {
        color: colors.champagneGold,
        fontSize: 11,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    featuredBody: {
        padding: 22,
        flex: 1,
        justifyContent: 'space-between',
    },
    featuredCardTitle: {
        color: '#FFFFFF',
        fontSize: 18,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 4,
    },
    featuredCardSubtitle: {
        color: colors.champagneGold,
        fontSize: 12,
        letterSpacing: 0.5,
        marginBottom: 10,
        fontFamily: typography.sans,
    },
    cardGoldLine: {
        width: 32,
        height: 1.5,
        backgroundColor: colors.champagneGold,
        marginBottom: 10,
    },
    featuredCardDesc: {
        color: '#D4C8B8',
        fontSize: 13,
        lineHeight: 19,
        marginBottom: 18,
        fontFamily: typography.sans,
    },
    featuredCta: {
        backgroundColor: colors.champagneGold,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 10,
        borderRadius: 4,
    },
    featuredCtaText: {
        color: '#171411',
        fontSize: 10.5,
        fontWeight: '700',
        letterSpacing: 1.2,
        fontFamily: typography.sans,
    },
    featuredCtaArrow: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
    },
    viewAllContainer: {
        maxWidth: 1200,
        marginHorizontal: 'auto',
        width: '100%',
        alignItems: 'center',
        marginTop: 36,
    },
    viewAllButton: {
        borderWidth: 1.2,
        borderColor: colors.champagneGold,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 28,
        borderRadius: 4,
        backgroundColor: 'rgba(167, 131, 80, 0.08)',
    },
    viewAllButtonText: {
        color: '#F8F2E9',
        fontSize: 11.5,
        letterSpacing: 2,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    viewAllButtonArrow: {
        color: colors.champagneGold,
        fontSize: 13,
        fontWeight: '700',
    },

    /* ================= SECCIÓN CONFIDENCIALIDAD Y GOBERNANZA IA ================= */
    trustGovernanceSection: {
        backgroundColor: '#14110E',
        paddingVertical: 56,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.22)',
    },
    trustGovernanceContainer: {
        maxWidth: 1200,
        marginHorizontal: 'auto',
        width: '100%',
    },
    trustGrid: {
        flexDirection: 'column',
        gap: 24,
    },
    trustGridDesktop: {
        flexDirection: 'row',
    },
    trustCard: {
        backgroundColor: '#1B1713',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.25)',
        overflow: 'hidden',
    },
    trustCardDesktop: {
        flex: 1,
    },
    trustImageWrapper: {
        height: 210,
        backgroundColor: '#0F0D0B',
        position: 'relative',
    },
    trustImage: {
        width: '100%',
        height: '100%',
    },
    trustAiCaption: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'rgba(23, 20, 17, 0.85)',
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.35)',
    },
    trustAiCaptionText: {
        color: '#D4C8B8',
        fontSize: 10,
        fontStyle: 'italic',
        fontFamily: typography.sans,
    },
    trustCardBody: {
        padding: 24,
    },
    trustCardEyebrow: {
        color: colors.champagneGold,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 2,
        marginBottom: 6,
        fontFamily: typography.sans,
    },
    trustCardTitle: {
        color: '#FFFFFF',
        fontSize: 19,
        lineHeight: 25,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 10,
    },
    trustCardText: {
        color: '#D4C8B8',
        fontSize: 13,
        lineHeight: 20,
        fontFamily: typography.sans,
        marginBottom: 18,
    },
    trustLinksRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
    },
    trustLinkBtn: {
        paddingVertical: 4,
    },
    trustLinkBtnText: {
        color: colors.champagneGold,
        fontSize: 11.5,
        fontWeight: '700',
        letterSpacing: 0.8,
        fontFamily: typography.sans,
    },

    /* ================= BANNER FINAL HOME ================= */
    finalHomeBanner: {
        backgroundColor: '#120F0D',
        paddingVertical: 56,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.25)',
        alignItems: 'center',
    },
    finalHomeContent: {
        maxWidth: 720,
        alignItems: 'center',
        textAlign: 'center',
    },
    finalHomeTitle: {
        color: '#FFFFFF',
        fontSize: 22,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 10,
        textAlign: 'center',
    },
    finalHomeDesc: {
        color: '#B5A99B',
        fontSize: 14,
        lineHeight: 22,
        textAlign: 'center',
        marginBottom: 22,
        fontFamily: typography.sans,
    },
    finalHomeBtn: {
        backgroundColor: colors.champagneGold,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 12,
        paddingHorizontal: 28,
        borderRadius: 4,
    },
    finalHomeBtnText: {
        color: '#171411',
        fontSize: 11.5,
        letterSpacing: 1.8,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    finalHomeBtnArrow: {
        color: '#171411',
        fontSize: 13,
        fontWeight: '700',
    },
    finalBannerActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
    },
    finalWhatsappBtn: {
        borderWidth: 1,
        borderColor: colors.champagneGold,
        backgroundColor: 'rgba(200, 168, 112, 0.12)',
        paddingVertical: 12,
        paddingHorizontal: 22,
        borderRadius: 4,
    },
    finalWhatsappBtnText: {
        color: '#E5C890',
        fontSize: 11.5,
        letterSpacing: 1.5,
        fontWeight: '700',
        fontFamily: typography.sans,
    },

    /* ================= VOCES DEL ATELIER (PROPUESTA D1) ================= */
    voicesSection: {
        backgroundColor: '#1B1612',
        paddingVertical: 56,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.22)',
    },
    voicesContainer: {
        maxWidth: 1200,
        marginHorizontal: 'auto',
        width: '100%',
    },
    voicesGrid: {
        flexDirection: 'column',
        gap: 20,
        marginBottom: 24,
    },
    voicesGridRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    voiceCard: {
        backgroundColor: '#14110E',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.28)',
        borderRadius: 10,
        padding: 22,
        justifyContent: 'space-between',
    },
    voiceCardFlex: {
        flex: 1,
        minWidth: 260,
    },
    voiceQuoteMark: {
        color: colors.champagneGold,
        fontSize: 34,
        lineHeight: 34,
        fontFamily: typography.serif,
        marginBottom: 6,
    },
    voiceQuoteText: {
        color: '#EFE7DC',
        fontSize: 13.5,
        lineHeight: 22,
        fontFamily: typography.serif,
        fontStyle: 'italic',
        marginBottom: 16,
        flex: 1,
    },
    voiceFooter: {
        gap: 3,
    },
    voiceGoldDivider: {
        width: 28,
        height: 1.5,
        backgroundColor: colors.champagneGold,
        marginBottom: 6,
    },
    voiceAuthor: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    voiceOccasion: {
        color: '#B5A99B',
        fontSize: 11.5,
        fontFamily: typography.sans,
    },
    pressStripBox: {
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.24)',
        paddingVertical: 12,
        paddingHorizontal: 16,
        alignItems: 'center',
    },
    pressStripText: {
        color: '#D5B885',
        fontSize: 10.5,
        fontWeight: '700',
        letterSpacing: 2.2,
        textAlign: 'center',
        fontFamily: typography.sans,
    },

    /* ================= FAQ VIP (PROPUESTA D2) ================= */
    faqSection: {
        backgroundColor: '#16120F',
        paddingVertical: 56,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.22)',
    },
    faqContainer: {
        maxWidth: 920,
        marginHorizontal: 'auto',
        width: '100%',
    },
    faqList: {
        gap: 12,
    },
    faqItemCard: {
        backgroundColor: '#1D1814',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.25)',
        borderRadius: 8,
        paddingHorizontal: 18,
        paddingVertical: 15,
    },
    faqItemCardOpen: {
        borderColor: '#C8A870',
        backgroundColor: '#211B16',
    },
    faqQuestionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    faqIndexCode: {
        color: colors.champagneGold,
        fontSize: 12,
        fontWeight: '700',
        fontFamily: typography.serif,
    },
    faqQuestionText: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 14.5,
        lineHeight: 21,
        fontWeight: '600',
        fontFamily: typography.serif,
    },
    faqToggleSymbol: {
        color: '#E5C890',
        fontSize: 19,
        fontWeight: '600',
        paddingLeft: 8,
    },
    faqAnswerBox: {
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.2)',
        paddingLeft: 26,
    },
    faqAnswerText: {
        color: '#D4C8B8',
        fontSize: 13.5,
        lineHeight: 21,
        fontFamily: typography.sans,
    },

    /* ================= CONCIERGE FAB FLOTANTE (PROPUESTA E) ================= */
    conciergeFab: {
        position: 'absolute',
        bottom: 22,
        right: 22,
        zIndex: 40,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#171411',
        borderWidth: 1.4,
        borderColor: '#C8A870',
        borderRadius: 999,
        paddingVertical: 11,
        paddingHorizontal: 18,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.45,
        shadowRadius: 12,
        elevation: 8,
    },
    conciergeFabCompact: {
        bottom: 16,
        right: 16,
        paddingVertical: 9,
        paddingHorizontal: 14,
    },
    conciergeFabDot: {
        color: '#E5C890',
        fontSize: 12,
    },
    conciergeFabText: {
        color: '#FAF6F0',
        fontSize: 11.5,
        fontWeight: '700',
        letterSpacing: 0.8,
        fontFamily: typography.sans,
    },
});
