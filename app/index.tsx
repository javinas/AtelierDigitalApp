import React from 'react';
import {
    ActivityIndicator,
    Image,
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
import {
    trackCollectionView,
    trackContactClick,
} from '../src/services/webAnalyticsTracker';
import { resolveHomeContinueRoute } from '../src/utils/homeRoute';

function HomeScreenContent() {
    const { session, role, loading, signOut } = useAuth();
    const { width, height: windowHeight } = useWindowDimensions();
    const isDesktop = width >= 940;
    const { language, t } = useLandingLanguage();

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
                {/* PANEL IZQUIERDO: ALTA COSTURA EDITORIAL (~70% EN ESCRITORIO)  */}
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

            {/* BANNER DE INVITACIÓN DIRECTA */}
            <View style={styles.finalHomeBanner}>
                <View style={styles.finalHomeContent}>
                    <Text style={styles.finalHomeTitle}>
                        {t.contactBanner.title}
                    </Text>
                    <Text style={styles.finalHomeDesc}>
                        {t.contactBanner.description}
                    </Text>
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
                </View>
            </View>

            {/* PIE DE PÁGINA EDITORIAL COMPARTIDO */}
            <PublicFooter />
        </ScrollView>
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
});
