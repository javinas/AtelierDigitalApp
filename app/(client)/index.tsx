// ==============================================================================
// ATELIER DIGITAL — PORTAL WEB DE CLIENTA AUTENTICADA (M09-B.3 / B.6 / B.7)
// Archivo: app/(client)/index.tsx
// ==============================================================================
// Experiencia editorial de alta costura para clientas autenticadas de By Katherine Carroll.
// Gobierna:
// 1. Lectura exclusiva desde las 6 vistas canónicas SECURITY BARRIER (v_portal_*).
// 2. Control de ciclo de vida de acceso (invited/active/suspended/revoked).
// 3. Gobernanza Zero Trust sobre public.client_portal_permissions (Única Fuente de Verdad).
// 4. Doble Candado por Creación: Nivel 1 (global) + Nivel 2 (granular por prenda).
// 5. Cero ampliación ni fabricación de datos (sin medidas hardcodeadas ni muestras locales).
// 6. Telemetría no bloqueante vía public.log_portal_event (jamás simulada en MODO DEMO).
// 7. Transparencia de entorno y cumplimiento Ley 1581 de 2012 (Habeas Data).
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Linking,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAtelierSettings } from '../../src/context/AtelierSettingsContext';
import { useAuth } from '../../src/context/AuthContext';
import { useClientPortal } from '../../src/context/ClientPortalContext';
import { resolvePortalGarmentPhoto } from '../../src/utils/portalGarmentMedia';
import { fetchPortalEditorialBundle } from '../../src/services/portalEditorialService';
import { resolveEditorialImageSource } from '../../src/utils/editorialHelpers';
import { EditorialEvent, EditorialPost } from '../../src/types/editorial';
import { PortalSalonIcon } from '../../src/components/portalClient/PortalSalonIcons';
import { PortalSeasonalGreetingCard } from '../../src/components/portalClient/PortalSeasonalGreetingCard';
import { findActiveMaisonGreetingPost } from '../../src/utils/editorialShareActions';
import {
    openExternalSafely,
    resolveAtelierWhatsAppUrl,
} from '../../src/components/portalClient/PortalConciergeModal';
import { colors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import {
    PortalAppointmentView,
    PortalCommercialQuoteView,
    PortalCreationView,
    PortalFittingSessionView,
    PortalMeasurementSessionView,
    PortalPaymentView,
} from '../../src/types/portal';
import { usePortalResponsive } from '../../src/hooks/usePortalResponsive';
import {
    formatBogotaDate,
    formatCreationStatusLabel,
    formatCreationTypeLabel,
    formatGarmentTypeLabel,
    formatMeasurementStatusLabel,
} from '../../src/utils/portalFormatters';
import {
    buildAvailablePortalSections,
    PortalSectionKey,
    PortalSectionNavItem,
} from '../../src/utils/portalCreationProgress';
import {
    classifyPortalSectionError,
    groupPortalAppointments,
} from '../../src/utils/portalFittingsAndAgenda';
import {
    CreationFinancialSection,
    CreationFittingTracker,
    PortalAccessRestrictedCard,
    PortalAppointmentCard,
    PortalDemoModeBanner,
    PortalEmailPreferencesCard,
    PortalErrorBanner,
    PortalLegalCard,
    PortalMaisonJournalSection,
    PortalProfileCard,
    PortalSectionNav,
    PortalTopBar,
} from '../../src/components/portalClient';

export default function ClientHomeScreen() {
    const { user, profile } = useAuth();
    const { publicSettings } = useAtelierSettings();
    const responsive = usePortalResponsive();
    const {
        dashboard,
        loading,
        refreshing,
        uiError,
        reloadDashboard,
        refreshDashboard,
        signOutPortal,
        logTelemetryOnce,
    } = useClientPortal();

    const [activeSection, setActiveSection] = useState<PortalSectionKey>('creations');
    const [hasUserPickedSection, setHasUserPickedSection] = useState<boolean>(false);
    const [permissionsModalOpen, setPermissionsModalOpen] = useState<boolean>(false);
    const [showPastAppointments, setShowPastAppointments] = useState<boolean>(false);

    const [editorialLoading, setEditorialLoading] = useState<boolean>(true);
    const [portalEditorialEvents, setPortalEditorialEvents] = useState<EditorialEvent[]>([]);
    const [portalEditorialPosts, setPortalEditorialPosts] = useState<EditorialPost[]>([]);

    const loadEditorialFeed = useCallback(async () => {
        setEditorialLoading(true);
        try {
            const bundle = await fetchPortalEditorialBundle();
            setPortalEditorialEvents(bundle.events);
            setPortalEditorialPosts(bundle.posts);
        } finally {
            setEditorialLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        fetchPortalEditorialBundle()
            .then((bundle) => {
                if (!active) return;
                setPortalEditorialEvents(bundle.events);
                setPortalEditorialPosts(bundle.posts);
            })
            .finally(() => {
                if (active) setEditorialLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const loadClientDashboard = reloadDashboard;
    const onRefresh = refreshDashboard;
    const handleSignOut = signOutPortal;

    const access = dashboard?.access ?? null;
    const projection = dashboard?.projection ?? null;
    const viewProfile = dashboard?.profile ?? null;
    const creations: PortalCreationView[] = useMemo(
        () => dashboard?.creations ?? [],
        [dashboard?.creations]
    );
    const measurementSessions: PortalMeasurementSessionView[] =
        dashboard?.measurementSessions ?? [];
    const commercialQuotes: PortalCommercialQuoteView[] = useMemo(
        () => dashboard?.commercialQuotes ?? [],
        [dashboard?.commercialQuotes]
    );
    const payments: PortalPaymentView[] = useMemo(
        () => dashboard?.payments ?? [],
        [dashboard?.payments]
    );
    const appointments: PortalAppointmentView[] = useMemo(
        () => dashboard?.appointments ?? [],
        [dashboard?.appointments]
    );
    const fittingSessions: PortalFittingSessionView[] = useMemo(
        () => dashboard?.fittingSessions ?? [],
        [dashboard?.fittingSessions]
    );

    const authorizedCreationNameMap = useMemo(() => {
        const map = new Map<string, string>();
        for (const cr of creations) {
            map.set(cr.id, cr.name);
        }
        return map;
    }, [creations]);

    const groupedAppointments = useMemo(
        () =>
            groupPortalAppointments(appointments, {
                authorizedCreationIds: Array.from(authorizedCreationNameMap.keys()),
            }),
        [appointments, authorizedCreationNameMap]
    );

    const creationsWithFittingsPerm = useMemo(
        () => creations.filter((cr) => cr.can_view_fittings),
        [creations]
    );
    const creationsWithQuotationsPerm = useMemo(
        () => creations.filter((cr) => cr.can_view_budget),
        [creations]
    );

    const appointmentsSectionError = classifyPortalSectionError(
        dashboard?.viewErrors?.appointments
    );
    const fittingsSectionError = classifyPortalSectionError(
        dashboard?.viewErrors?.fittingSessions
    );
    const quotesSectionError = classifyPortalSectionError(
        dashboard?.viewErrors?.commercialQuotes
    );
    const paymentsSectionError = classifyPortalSectionError(
        dashboard?.viewErrors?.payments
    );

    const displayName =
        viewProfile?.full_name ||
        profile?.full_name ||
        user?.user_metadata?.full_name ||
        'Clienta de Alta Costura';
    const displayEmail = viewProfile?.email || profile?.email || user?.email || '';
    const displayCity = viewProfile?.city || null;

    const isRestricted = access?.status === 'suspended' || access?.status === 'revoked';
    const isPendingActivation = access?.status === 'invited';
    const isActiveAccess = access?.status === 'active';
    const hasUnauthorizedFailure = dashboard?.status === 'unauthorized';
    const hasTechnicalReadError = dashboard?.status === 'error' || Boolean(uiError);

    const hasQuotationsSection =
        Boolean(projection?.globalModules.quotationsView) ||
        creationsWithQuotationsPerm.length > 0 ||
        commercialQuotes.length > 0 ||
        payments.length > 0;

    const hasAnySectionToShow = Boolean(
        projection?.hasAnyAuthorizedModule || hasQuotationsSection
    );

    const availableSections = useMemo(
        () =>
            buildAvailablePortalSections({
                projection,
                creationsCount: creations.length,
                measurementsCount: measurementSessions.length,
                quotesCount: commercialQuotes.length,
                appointmentsCount: appointments.length,
                fittingsCount: fittingSessions.length,
                hasAnyVisibleQuotations: creationsWithQuotationsPerm.length > 0,
                paymentsCount: payments.length,
            }),
        [
            appointments.length,
            commercialQuotes.length,
            creations.length,
            creationsWithQuotationsPerm.length,
            fittingSessions.length,
            measurementSessions.length,
            payments.length,
            projection,
        ]
    );

    const orderedSections: PortalSectionNavItem[] = useMemo(() => {
        const specific = availableSections.filter((item) => item.key !== 'all');
        const allTab = availableSections.find((item) => item.key === 'all');
        const maisonTab: PortalSectionNavItem = {
            key: 'maison',
            label: 'Maison & Journal',
            count: portalEditorialEvents.length + portalEditorialPosts.length,
        };
        const result: PortalSectionNavItem[] = [...specific, maisonTab];
        if (allTab && specific.length > 1) {
            result.push(allTab);
        }
        return result;
    }, [availableSections, portalEditorialEvents.length, portalEditorialPosts.length]);

    const featuredMaisonEvent = useMemo(
        () =>
            portalEditorialEvents.find((e) => e.is_featured) ||
            portalEditorialEvents[0] ||
            null,
        [portalEditorialEvents],
    );

    const activeMaisonGreetingPost = useMemo(
        () => findActiveMaisonGreetingPost(portalEditorialPosts),
        [portalEditorialPosts],
    );

    const clientFirstName = useMemo(() => {
        const clean = (displayName || '').trim();
        if (!clean || clean === 'Clienta de Alta Costura') return null;
        return clean.split(/\s+/)[0] || null;
    }, [displayName]);

    const vipPrivilegesCount = useMemo(
        () =>
            portalEditorialEvents.filter((e) => e.category === 'vip_privileges' || e.vip_portal_only)
                .length +
            portalEditorialPosts.filter((p) => p.category === 'vip_privileges' || p.vip_portal_only)
                .length,
        [portalEditorialEvents, portalEditorialPosts],
    );

    const firstSpecificSection: PortalSectionKey =
        orderedSections.find((item) => item.key !== 'all')?.key ?? 'all';

    const effectiveSection: PortalSectionKey = !hasUserPickedSection
        ? firstSpecificSection
        : activeSection === 'all' ||
            orderedSections.some((item) => item.key === activeSection)
          ? activeSection
          : firstSpecificSection;

    const financialSummaryChip: string | null = useMemo(() => {
        if (!hasQuotationsSection) return null;
        if (commercialQuotes.length === 0) {
            return payments.length > 0
                ? `${payments.length} abono${payments.length === 1 ? '' : 's'}`
                : 'Sin cotización';
        }
        const activeQuotes = commercialQuotes.filter(
            (q) => q.status === 'accepted' || q.status === 'sent',
        );
        const refList = activeQuotes.length > 0 ? activeQuotes : commercialQuotes;
        const hasPendingBalance = refList.some(
            (q) => typeof q.balance_pending_amount === 'number' && q.balance_pending_amount > 0,
        );
        if (!hasPendingBalance && refList.some((q) => q.status === 'accepted')) {
            return 'Paz y Salvo';
        }
        return `${commercialQuotes.length} ${
            commercialQuotes.length === 1 ? 'cotización' : 'cotizaciones'
        }`;
    }, [commercialQuotes, hasQuotationsSection, payments.length]);

    useEffect(() => {
        if (!isActiveAccess || dashboard?.isDemoMode) return;

        if (effectiveSection === 'quotations' && hasQuotationsSection) {
            logTelemetryOnce('view_quotation', 'portal_section', {
                source: 'portal_section',
            });
        }

        if (
            effectiveSection === 'appointments' &&
            projection?.globalModules.appointmentsView
        ) {
            logTelemetryOnce('view_appointment', 'portal_section', {
                source: 'portal_section',
            });
        }

        if (
            effectiveSection === 'fittings' &&
            projection?.creationModules.hasAnyVisibleFittings
        ) {
            logTelemetryOnce('view_fittings', 'portal_section', {
                source: 'portal_section',
            });
        }
    }, [
        dashboard?.isDemoMode,
        effectiveSection,
        hasQuotationsSection,
        isActiveAccess,
        logTelemetryOnce,
        projection?.creationModules.hasAnyVisibleFittings,
        projection?.globalModules.appointmentsView,
    ]);

    return (
        <View style={styles.container}>
            <StatusBar style="dark" />

            {/* Barra Superior Editorial (Modular & Responsive) */}
            <PortalTopBar
                responsive={responsive}
                onExploreAtelier={() => router.push('/diseno' as any)}
                onSignOut={handleSignOut}
            />

            <ScrollView
                contentContainerStyle={[
                    styles.scrollContent,
                    {
                        maxWidth: responsive.contentMaxWidth,
                        paddingHorizontal: responsive.horizontalPadding,
                    },
                ]}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={colors.accent}
                        colors={[colors.accent]}
                    />
                }
            >
                {/* Banner Explícito y Aislado de MODO DEMO */}
                {dashboard?.isDemoMode && !hasUnauthorizedFailure && <PortalDemoModeBanner />}

                {/* Estado de Carga */}
                {loading && (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color={colors.accent} />
                        <Text style={styles.loadingText}>
                            Verificando credenciales de clienta y permisos del dossier...
                        </Text>
                    </View>
                )}

                {/* Error de Autorización RLS o Sesión Inválida (Zero Data Leak; sin DEMO) */}
                {!loading && hasUnauthorizedFailure && (
                    <PortalErrorBanner
                        message="No fue posible verificar tu autorización vigente sobre el dossier protegido. Si tu acceso fue modificado recientemente, vuelve a intentarlo o contacta al atelier."
                        retryLabel="Reintentar Verificación"
                        onRetry={loadClientDashboard}
                    />
                )}

                {/* Error Técnico Sanitizado */}
                {!loading && !hasUnauthorizedFailure && hasTechnicalReadError && (
                    <PortalErrorBanner
                        message={
                            uiError ||
                            'Ocurrió una interrupción temporal al consultar tu dossier protegido. Tus datos permanecen resguardados.'
                        }
                        retryLabel="Reintentar Carga"
                        onRetry={loadClientDashboard}
                    />
                )}

                {!loading && (
                    <>
                        {/* Tarjeta de Identidad y Bienvenida — Salón Privado VIP */}
                        <PortalProfileCard
                            access={access}
                            displayName={displayName}
                            displayEmail={displayEmail}
                            displayCity={displayCity}
                            responsive={responsive}
                            onPressHighlight={(section) => {
                                setHasUserPickedSection(true);
                                setActiveSection(section);
                            }}
                            onOpenPermissions={() => setPermissionsModalOpen(true)}
                            salonHighlights={
                                isActiveAccess || dashboard?.isDemoMode
                                    ? {
                                          creationsCount: projection?.creationModules
                                              .hasAnyVisibleCreation
                                              ? creations.length
                                              : null,
                                          measurementsCount: projection?.globalModules
                                              .measurementsView
                                              ? measurementSessions.length
                                              : null,
                                          financialSummary: financialSummaryChip,
                                          fittingsCount: projection?.creationModules
                                              .hasAnyVisibleFittings
                                              ? fittingSessions.length
                                              : null,
                                          quotesCount: hasQuotationsSection
                                              ? commercialQuotes.length
                                              : null,
                                          nextAppointmentLabel:
                                              projection?.globalModules.appointmentsView &&
                                              groupedAppointments.upcoming[0]?.starts_at
                                                  ? formatBogotaDate(
                                                        groupedAppointments.upcoming[0].starts_at,
                                                    )
                                                  : null,
                                      }
                                    : null
                            }
                        />

                        {/* ESTADOS NO ACTIVOS (suspended/revoked, invited, o sin vinculación) */}
                        {isRestricted ? (
                            <PortalAccessRestrictedCard
                                variant="restricted"
                                responsive={responsive}
                                onContactAtelier={() => router.push('/contacto' as any)}
                            />
                        ) : isPendingActivation ? (
                            <PortalAccessRestrictedCard
                                variant="pending_activation"
                                responsive={responsive}
                                onContactAtelier={() => router.push('/contacto' as any)}
                            />
                        ) : !isActiveAccess && !dashboard?.isDemoMode ? (
                            <PortalAccessRestrictedCard
                                variant="unlinked"
                                responsive={responsive}
                                onContactAtelier={() => router.push('/contacto' as any)}
                            />
                        ) : (
                            /* ESTADO 4: PORTAL ACTIVO (o vista DEMO explícita sin datos simulados) */
                            <>
                                {/* ESTADO VACÍO ZERO TRUST (Si no hay módulos habilitados) */}
                                {!hasAnySectionToShow && (
                                    <View style={styles.preparationCard}>
                                        <Text style={styles.preparationEyebrow}>
                                            EXPEDIENTE EN CURADURÍA
                                        </Text>
                                        <Text style={styles.preparationTitle}>
                                            Tu Espacio Digital está en Preparación
                                        </Text>
                                        <Text style={styles.preparationText}>
                                            Katherine Carroll se encuentra curando tu dossier de alta costura y habilitando tus permisos exclusivos. Conforme avancen las etapas en el atelier, se liberarán aquí tus piezas, sesiones de medidas verificadas, propuestas y citas.
                                        </Text>

                                        <View style={styles.preparationFeatures}>
                                            <View style={styles.prepFeatureItem}>
                                                <Text style={styles.prepBullet}>✦</Text>
                                                <Text style={styles.prepFeatureText}>
                                                    Creaciones autorizadas con visibilidad granular por prenda.
                                                </Text>
                                            </View>
                                            <View style={styles.prepFeatureItem}>
                                                <Text style={styles.prepBullet}>✦</Text>
                                                <Text style={styles.prepFeatureText}>
                                                    Registro verificado de tus sesiones de medidas en el taller.
                                                </Text>
                                            </View>
                                            <View style={styles.prepFeatureItem}>
                                                <Text style={styles.prepBullet}>✦</Text>
                                                <Text style={styles.prepFeatureText}>
                                                    Coordinación de pruebas de calce, citas y cotizaciones formales.
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                )}

                                {/* SALUDO PERSONALIZADO DE LA MAISON (CONTROLADO DESDE THE JOURNAL) */}
                                {activeMaisonGreetingPost && (
                                    <PortalSeasonalGreetingCard
                                        post={activeMaisonGreetingPost}
                                        clientFirstName={clientFirstName}
                                        responsive={responsive}
                                        onOpenConcierge={() => {
                                            const waUrl = resolveAtelierWhatsAppUrl(
                                                publicSettings.whatsapp_number,
                                                publicSettings.contact_phone,
                                            );
                                            if (waUrl) {
                                                openExternalSafely(waUrl);
                                            } else {
                                                router.push('/contacto' as any);
                                            }
                                        }}
                                        onOpenMaisonJournal={() => {
                                            setHasUserPickedSection(true);
                                            setActiveSection('maison');
                                        }}
                                    />
                                )}

                                {/* NAVEGACIÓN MODULAR DE SECCIONES AUTORIZADAS (M09 P1.3) */}
                                <PortalSectionNav
                                    sections={orderedSections}
                                    activeSection={effectiveSection}
                                    onSelectSection={(sec) => {
                                        setHasUserPickedSection(true);
                                        setActiveSection(sec);
                                    }}
                                    responsive={responsive}
                                />

                                {/* MÓDULO 1: CREACIONES DE ALTA COSTURA (v_portal_creations) */}
                                {projection?.creationModules.hasAnyVisibleCreation &&
                                    (effectiveSection === 'all' ||
                                        effectiveSection === 'creations') && (
                                    <View style={styles.moduleSection}>
                                        <View style={styles.moduleHeaderRow}>
                                            <Text style={styles.moduleSectionTitle}>
                                                CREACIONES DE ALTA COSTURA
                                            </Text>
                                            <Text style={styles.moduleCountBadge}>
                                                {creations.length}{' '}
                                                {creations.length === 1
                                                    ? 'prenda autorizada'
                                                    : 'prendas autorizadas'}
                                            </Text>
                                        </View>

                                        {creations.length === 0 ? (
                                            <View style={styles.emptyModuleCard}>
                                                <Text style={styles.emptyModuleTitle}>
                                                    Prendas en Proceso Creativo
                                                </Text>
                                                <Text style={styles.emptyModuleText}>
                                                    Aún no hay creaciones publicadas para visualización en esta vista segura. Se mostrarán automáticamente en cuanto queden habilitadas para tu dossier.
                                                </Text>
                                            </View>
                                        ) : (
                                            <View
                                                style={[
                                                    styles.creationsEditorialGrid,
                                                    Platform.OS === 'web' &&
                                                        !responsive.isMobile &&
                                                        creations.length > 1 &&
                                                        ({
                                                            display: 'grid',
                                                            gridTemplateColumns:
                                                                'repeat(2, minmax(0, 1fr))',
                                                            gap: 16,
                                                            alignItems: 'stretch',
                                                        } as any),
                                                ]}
                                            >
                                                {creations.map((creation) => {
                                                    const isPanoramic =
                                                        creations.length === 1 && !responsive.isMobile;
                                                    return (
                                                    <View
                                                        key={creation.id}
                                                        style={[
                                                            styles.creationCard,
                                                            isPanoramic && styles.creationCardPanoramic,
                                                        ]}
                                                    >
                                                        <View
                                                            style={[
                                                                styles.creationPhotoBanner,
                                                                isPanoramic &&
                                                                    styles.creationPhotoBannerPanoramic,
                                                            ]}
                                                        >
                                                            <Image
                                                                source={resolvePortalGarmentPhoto(
                                                                    creation.garment_type,
                                                                    creation.creation_type,
                                                                )}
                                                                style={styles.creationPhotoImg}
                                                                resizeMode="cover"
                                                            />
                                                            <View style={styles.creationPhotoScrim} />
                                                            <View style={styles.creationFloatingBadge}>
                                                                <Text
                                                                    style={
                                                                        styles.creationFloatingBadgeText
                                                                    }
                                                                >
                                                                    {formatCreationTypeLabel(
                                                                        creation.creation_type,
                                                                    ).toUpperCase()}
                                                                </Text>
                                                            </View>
                                                            <View style={styles.creationFloatingStatus}>
                                                                <Text
                                                                    style={
                                                                        styles.creationFloatingStatusText
                                                                    }
                                                                >
                                                                    {formatCreationStatusLabel(
                                                                        creation.status,
                                                                    )}
                                                                </Text>
                                                            </View>
                                                        </View>

                                                        <View style={styles.creationCardBody}>
                                                            <Text style={styles.creationName}>
                                                                {creation.name}
                                                            </Text>

                                                            {creation.description && (
                                                                <Text
                                                                    style={styles.creationDescription}
                                                                    numberOfLines={3}
                                                                >
                                                                    {creation.description}
                                                                </Text>
                                                            )}

                                                            <View style={styles.creationDetailsGrid}>
                                                                {creation.occasion && (
                                                                    <View style={styles.detailItem}>
                                                                        <Text style={styles.detailLabel}>
                                                                            Ocasión
                                                                        </Text>
                                                                        <Text style={styles.detailValue}>
                                                                            {creation.occasion}
                                                                        </Text>
                                                                    </View>
                                                                )}
                                                                {creation.target_date && (
                                                                    <View style={styles.detailItem}>
                                                                        <Text style={styles.detailLabel}>
                                                                            Fecha Estimada
                                                                        </Text>
                                                                        <Text style={styles.detailValue}>
                                                                            {formatBogotaDate(
                                                                                creation.target_date,
                                                                            )}
                                                                        </Text>
                                                                    </View>
                                                                )}
                                                                {creation.garment_type && (
                                                                    <View style={styles.detailItem}>
                                                                        <Text style={styles.detailLabel}>
                                                                            Silueta
                                                                        </Text>
                                                                        <Text style={styles.detailValue}>
                                                                            {formatGarmentTypeLabel(
                                                                                creation.garment_type,
                                                                            )}
                                                                        </Text>
                                                                    </View>
                                                                )}
                                                            </View>

                                                            <View style={styles.subPermissionsContainer}>
                                                                <Text style={styles.subPermissionsHeader}>
                                                                    EXPERIENCIA HABILITADA EN TU PIEZA:
                                                                </Text>
                                                                <View style={styles.subPermissionsRow}>
                                                                    <View
                                                                        style={[
                                                                            styles.subPermPill,
                                                                            creation.can_view_sketches
                                                                                ? styles.subPermPillActive
                                                                                : styles.subPermPillInactive,
                                                                        ]}
                                                                    >
                                                                        <Text
                                                                            style={[
                                                                                styles.subPermPillText,
                                                                                creation.can_view_sketches
                                                                                    ? styles.subPermPillTextActive
                                                                                    : styles.subPermPillTextInactive,
                                                                            ]}
                                                                        >
                                                                            {creation.can_view_sketches
                                                                                ? '✦ Bocetos Autorizados'
                                                                                : '✦ Bocetos en Taller'}
                                                                        </Text>
                                                                    </View>

                                                                    <View
                                                                        style={[
                                                                            styles.subPermPill,
                                                                            creation.can_view_fittings
                                                                                ? styles.subPermPillActive
                                                                                : styles.subPermPillInactive,
                                                                        ]}
                                                                    >
                                                                        <Text
                                                                            style={[
                                                                                styles.subPermPillText,
                                                                                creation.can_view_fittings
                                                                                    ? styles.subPermPillTextActive
                                                                                    : styles.subPermPillTextInactive,
                                                                            ]}
                                                                        >
                                                                            {creation.can_view_fittings
                                                                                ? '✦ Pruebas Habilitadas'
                                                                                : '✦ Pruebas en Taller'}
                                                                        </Text>
                                                                    </View>

                                                                    <View
                                                                        style={[
                                                                            styles.subPermPill,
                                                                            creation.can_view_fabrics
                                                                                ? styles.subPermPillActive
                                                                                : styles.subPermPillInactive,
                                                                        ]}
                                                                    >
                                                                        <Text
                                                                            style={[
                                                                                styles.subPermPillText,
                                                                                creation.can_view_fabrics
                                                                                    ? styles.subPermPillTextActive
                                                                                    : styles.subPermPillTextInactive,
                                                                            ]}
                                                                        >
                                                                            {creation.can_view_fabrics
                                                                                ? '✦ Telas Autorizadas'
                                                                                : '✦ Telas en Taller'}
                                                                        </Text>
                                                                    </View>

                                                                    {creation.can_approve_sketches && (
                                                                        <View
                                                                            style={[
                                                                                styles.subPermPill,
                                                                                styles.subPermPillActive,
                                                                            ]}
                                                                        >
                                                                            <Text
                                                                                style={[
                                                                                    styles.subPermPillText,
                                                                                    styles.subPermPillTextActive,
                                                                                ]}
                                                                            >
                                                                                ✦ Aprobación Activa
                                                                            </Text>
                                                                        </View>
                                                                    )}

                                                                    {creation.can_view_budget && (
                                                                        <View
                                                                            style={[
                                                                                styles.subPermPill,
                                                                                styles.subPermPillActive,
                                                                            ]}
                                                                        >
                                                                            <Text
                                                                                style={[
                                                                                    styles.subPermPillText,
                                                                                    styles.subPermPillTextActive,
                                                                                ]}
                                                                            >
                                                                                ✦ Presupuesto Habilitado
                                                                            </Text>
                                                                        </View>
                                                                    )}

                                                                    {creation.can_send_observations && (
                                                                        <View
                                                                            style={[
                                                                                styles.subPermPill,
                                                                                styles.subPermPillActive,
                                                                            ]}
                                                                        >
                                                                            <Text
                                                                                style={[
                                                                                    styles.subPermPillText,
                                                                                    styles.subPermPillTextActive,
                                                                                ]}
                                                                            >
                                                                                ✦ Observaciones Activas
                                                                            </Text>
                                                                        </View>
                                                                    )}
                                                                </View>
                                                            </View>

                                                            <View style={styles.creationActionRow}>
                                                                <TouchableOpacity
                                                                    style={styles.creationDetailButton}
                                                                    onPress={() =>
                                                                        router.push({
                                                                            pathname:
                                                                                '/(client)/creation/[id]' as any,
                                                                            params: { id: creation.id },
                                                                        })
                                                                    }
                                                                    activeOpacity={0.85}
                                                                >
                                                                    <Text
                                                                        style={
                                                                            styles.creationDetailButtonText
                                                                        }
                                                                    >
                                                                        ENTRAR AL DOSSIER DE TU PIEZA
                                                                    </Text>
                                                                    <PortalSalonIcon
                                                                        name="arrowRight"
                                                                        size={15}
                                                                        color="#DFBD83"
                                                                        fillAccent="transparent"
                                                                    />
                                                                </TouchableOpacity>
                                                            </View>
                                                        </View>
                                                    </View>
                                                    );
                                                })}
                                            </View>
                                        )}

                                        {effectiveSection === 'creations' && featuredMaisonEvent ? (
                                            <TouchableOpacity
                                                style={styles.maisonTeaserCard}
                                                onPress={() => {
                                                    setHasUserPickedSection(true);
                                                    setActiveSection('maison');
                                                }}
                                                activeOpacity={0.86}
                                            >
                                                <Image
                                                    source={
                                                        resolveEditorialImageSource(
                                                            featuredMaisonEvent.hero_image_path,
                                                        ) ||
                                                        resolvePortalGarmentPhoto(
                                                            creations[0]?.garment_type,
                                                            creations[0]?.creation_type,
                                                        )
                                                    }
                                                    style={styles.maisonTeaserThumb}
                                                    resizeMode="cover"
                                                />
                                                <View style={styles.maisonTeaserBody}>
                                                    <Text style={styles.maisonTeaserEyebrow}>
                                                        ✦ EN LA MAISON AHORA · THE JOURNAL
                                                        {vipPrivilegesCount > 0
                                                            ? ` · ${vipPrivilegesCount} PRIVILEGIO${vipPrivilegesCount === 1 ? '' : 'S'} VIP`
                                                            : ''}
                                                    </Text>
                                                    <Text style={styles.maisonTeaserTitle} numberOfLines={1}>
                                                        {featuredMaisonEvent.title_es}
                                                    </Text>
                                                    <Text style={styles.maisonTeaserSub} numberOfLines={2}>
                                                        Descubre eventos de la diseñadora, logros, publicaciones y beneficios exclusivos de tu Salón Privado.
                                                    </Text>
                                                </View>
                                                <View style={styles.maisonTeaserCta}>
                                                    <Text style={styles.maisonTeaserCtaText}>
                                                        Explorar →
                                                    </Text>
                                                </View>
                                            </TouchableOpacity>
                                        ) : null}
                                    </View>
                                )}

                                {/* MÓDULO 2: HISTORIAL DE SESIONES DE MEDIDAS (v_portal_measurement_sessions) */}
                                {projection?.globalModules.measurementsView &&
                                    (effectiveSection === 'all' ||
                                        effectiveSection === 'measurements') && (
                                    <View style={styles.moduleSection}>
                                        <View style={styles.moduleHeaderRow}>
                                            <Text style={styles.moduleSectionTitle}>
                                                HISTORIAL DE SESIONES DE MEDIDAS
                                            </Text>
                                            <Text style={styles.moduleCountBadge}>
                                                {measurementSessions.length}{' '}
                                                {measurementSessions.length === 1
                                                    ? 'sesión verificada'
                                                    : 'sesiones verificadas'}
                                            </Text>
                                        </View>

                                        {measurementSessions.length === 0 ? (
                                            <View style={styles.emptyModuleCard}>
                                                <Text style={styles.emptyModuleTitle}>
                                                    Sin Sesiones Certificadas Aún
                                                </Text>
                                                <Text style={styles.emptyModuleText}>
                                                    Todavía no existen sesiones en estado completado o verificado en tu expediente. Una vez auditadas por el atelier, aparecerán aquí con su versión y fecha oficial.
                                                </Text>
                                            </View>
                                        ) : (
                                            <View style={styles.measurementsCard}>
                                                <View style={styles.measurementsHeader}>
                                                    <View style={styles.measurementsHeaderTextWrap}>
                                                        <Text style={styles.measurementsTitle}>
                                                            Sesiones Antropométricas Certificadas
                                                        </Text>
                                                        <Text style={styles.measurementsSubtitle}>
                                                            Última calibración:{' '}
                                                            {formatBogotaDate(
                                                                measurementSessions[0].session_date
                                                            )}
                                                            {measurementSessions[0]
                                                                .version_number != null
                                                                ? ` · Versión v${measurementSessions[0].version_number}`
                                                                : ''}
                                                        </Text>
                                                    </View>
                                                    <View style={styles.certifiedBadge}>
                                                        <Text style={styles.certifiedBadgeText}>
                                                            {formatMeasurementStatusLabel(
                                                                measurementSessions[0].status
                                                            )}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <View style={styles.measurementSessionsList}>
                                                    {measurementSessions.map((ms) => (
                                                        <View
                                                            key={ms.id}
                                                            style={styles.measurementSessionRow}
                                                        >
                                                            <View>
                                                                <Text
                                                                    style={
                                                                        styles.measurementSessionTitle
                                                                    }
                                                                >
                                                                    Sesión del{' '}
                                                                    {formatBogotaDate(
                                                                        ms.session_date
                                                                    )}
                                                                </Text>
                                                                <Text
                                                                    style={
                                                                        styles.measurementSessionMeta
                                                                    }
                                                                >
                                                                    Sistema:{' '}
                                                                    {(
                                                                        ms.unit_system || 'cm'
                                                                    ).toUpperCase()}
                                                                    {ms.version_number != null
                                                                        ? ` · Versión v${ms.version_number}`
                                                                        : ''}
                                                                </Text>
                                                            </View>
                                                            <View style={styles.certifiedBadge}>
                                                                <Text
                                                                    style={styles.certifiedBadgeText}
                                                                >
                                                                    {formatMeasurementStatusLabel(
                                                                        ms.status
                                                                    )}
                                                                </Text>
                                                            </View>
                                                        </View>
                                                    ))}
                                                </View>

                                                <Text style={styles.measurementsFootnote}>
                                                    Por confidencialidad del atelier, esta sección expone únicamente tu historial certificado de sesiones completadas o verificadas; el detalle técnico anatómico completo permanece bajo custodia exclusiva del taller.
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                )}

                                {/* MÓDULO 3: COTIZACIONES, PAGOS Y SALDOS (v_portal_commercial_quotes + v_portal_payments — M09 P5) */}
                                {hasQuotationsSection &&
                                    (effectiveSection === 'all' ||
                                        effectiveSection === 'quotations') && (
                                    <View style={styles.moduleSection}>
                                        <View style={styles.moduleHeaderRow}>
                                            <Text style={styles.moduleSectionTitle}>
                                                COTIZACIONES, PAGOS & SALDOS
                                            </Text>
                                            <Text style={styles.moduleCountBadge}>
                                                {commercialQuotes.length}{' '}
                                                {commercialQuotes.length === 1
                                                    ? 'cotización'
                                                    : 'cotizaciones'}
                                                {payments.length > 0
                                                    ? ` · ${payments.length} ${
                                                          payments.length === 1
                                                              ? 'movimiento'
                                                              : 'movimientos'
                                                      }`
                                                    : ''}
                                            </Text>
                                        </View>

                                        {quotesSectionError === 'view_unavailable' ? (
                                            <View style={styles.emptyModuleCard}>
                                                <Text style={styles.emptyModuleTitle}>
                                                    Sección comercial en actualización
                                                </Text>
                                                <Text style={styles.emptyModuleText}>
                                                    La consulta de cotizaciones y estado de cuenta se encuentra temporalmente en mantenimiento. Tus acuerdos permanecen resguardados.
                                                </Text>
                                            </View>
                                        ) : quotesSectionError === 'recoverable_error' ? (
                                            <PortalErrorBanner
                                                message="No fue posible consultar tus cotizaciones y saldos en este instante. Puedes reintentar sin afectar el resto de tu dossier."
                                                retryLabel="Reintentar Cotizaciones"
                                                onRetry={loadClientDashboard}
                                            />
                                        ) : creationsWithQuotationsPerm.length === 0 ? (
                                            <View style={styles.emptyModuleCard}>
                                                <Text style={styles.emptyModuleTitle}>
                                                    Sin Cotizaciones Vigentes
                                                </Text>
                                                <Text style={styles.emptyModuleText}>
                                                    No se registran creaciones con estado de cuenta habilitado en este momento. Las propuestas formalizadas por Katherine Carroll se publicarán aquí.
                                                </Text>
                                            </View>
                                        ) : (
                                            creationsWithQuotationsPerm.map((creationItem) => {
                                                const quotesForCreation = commercialQuotes.filter(
                                                    (q) => q.creation_id === creationItem.id
                                                );
                                                const paymentsForCreation = payments.filter(
                                                    (p) => p.creation_id === creationItem.id
                                                );

                                                return (
                                                    <CreationFinancialSection
                                                        key={creationItem.id}
                                                        creationId={creationItem.id}
                                                        quotes={quotesForCreation}
                                                        payments={paymentsForCreation}
                                                        responsive={responsive}
                                                        isLoading={refreshing}
                                                        quotesSectionError={quotesSectionError}
                                                        paymentsSectionError={paymentsSectionError}
                                                        onRetry={loadClientDashboard}
                                                        creationName={creationItem.name}
                                                        onPressCreation={() =>
                                                            router.push(
                                                                `/(client)/creation/${creationItem.id}` as any
                                                            )
                                                        }
                                                    />
                                                );
                                            })
                                        )}
                                    </View>
                                )}

                                {/* MÓDULO 4: AGENDA Y CITAS ATELIER (v_portal_appointments — M09 P3) */}
                                {projection?.globalModules.appointmentsView &&
                                    (effectiveSection === 'all' ||
                                        effectiveSection === 'appointments') && (
                                    <View style={styles.moduleSection}>
                                        <View style={styles.moduleHeaderRow}>
                                            <Text style={styles.moduleSectionTitle}>
                                                AGENDA & CITAS ATELIER
                                            </Text>
                                            <Text style={styles.moduleCountBadge}>
                                                {groupedAppointments.upcoming.length}{' '}
                                                {groupedAppointments.upcoming.length === 1
                                                    ? 'próxima cita'
                                                    : 'próximas citas'}
                                                {groupedAppointments.past.length > 0
                                                    ? ` · ${groupedAppointments.past.length} en historial`
                                                    : ''}
                                            </Text>
                                        </View>

                                        {appointmentsSectionError === 'view_unavailable' ? (
                                            <View style={styles.emptyModuleCard}>
                                                <Text style={styles.emptyModuleTitle}>
                                                    Agenda en actualización
                                                </Text>
                                                <Text style={styles.emptyModuleText}>
                                                    La consulta de citas del portal se encuentra temporalmente en mantenimiento. Tus compromisos permanecen resguardados.
                                                </Text>
                                            </View>
                                        ) : appointmentsSectionError === 'recoverable_error' ? (
                                            <PortalErrorBanner
                                                message="No fue posible consultar tus citas en este instante. Puedes reintentar sin afectar el resto de tu dossier."
                                                retryLabel="Reintentar Citas"
                                                onRetry={loadClientDashboard}
                                            />
                                        ) : groupedAppointments.totalVisible === 0 ? (
                                            <View style={styles.emptyModuleCard}>
                                                <Text style={styles.emptyModuleTitle}>
                                                    Sin Citas Visibles en Agenda
                                                </Text>
                                                <Text style={styles.emptyModuleText}>
                                                    Actualmente no tienes citas publicadas en tu espacio. Tu diseñadora coordinará contigo las fechas para próximas sesiones.
                                                </Text>
                                            </View>
                                        ) : (
                                            <>
                                                {/* Sub-bloque A: Próximas citas (starts_at ASC) */}
                                                {groupedAppointments.upcoming.length > 0 ? (
                                                    groupedAppointments.upcoming.map(
                                                        (item, index) => (
                                                            <PortalAppointmentCard
                                                                key={item.id}
                                                                appointment={item}
                                                                responsive={responsive}
                                                                isNextHighlight={index === 0}
                                                                creationName={
                                                                    item.creation_id
                                                                        ? authorizedCreationNameMap.get(
                                                                              item.creation_id
                                                                          ) || null
                                                                        : null
                                                                }
                                                                onPressCreation={
                                                                    item.creation_id &&
                                                                    authorizedCreationNameMap.has(
                                                                        item.creation_id
                                                                    )
                                                                        ? (cId) =>
                                                                              router.push(
                                                                                  `/(client)/creation/${cId}` as any
                                                                              )
                                                                        : null
                                                                }
                                                            />
                                                        )
                                                    )
                                                ) : (
                                                    <View
                                                        style={[
                                                            styles.emptyModuleCard,
                                                            { marginBottom: 12 },
                                                        ]}
                                                    >
                                                        <Text style={styles.emptyModuleTitle}>
                                                            Sin Citas Próximas Pendientes
                                                        </Text>
                                                        <Text style={styles.emptyModuleText}>
                                                            No registras citas futuras pendientes en este momento. Puedes consultar debajo tu historial de encuentros realizados.
                                                        </Text>
                                                    </View>
                                                )}

                                                {/* Sub-bloque B: Historial de citas (starts_at DESC) */}
                                                {groupedAppointments.past.length > 0 && (
                                                    <View style={{ marginTop: 4 }}>
                                                        {groupedAppointments.upcoming.length > 0 && (
                                                            <TouchableOpacity
                                                                style={{
                                                                    paddingVertical: 10,
                                                                    paddingHorizontal: 12,
                                                                    marginBottom: 10,
                                                                    borderWidth: 1,
                                                                    borderColor: colors.border,
                                                                    borderRadius: 3,
                                                                    backgroundColor: '#FAF8F4',
                                                                    flexDirection: 'row',
                                                                    justifyContent: 'space-between',
                                                                    alignItems: 'center',
                                                                }}
                                                                onPress={() =>
                                                                    setShowPastAppointments(
                                                                        (prev) => !prev
                                                                    )
                                                                }
                                                                activeOpacity={0.8}
                                                            >
                                                                <Text
                                                                    style={{
                                                                        fontFamily:
                                                                            typography.sans,
                                                                        fontSize: 12,
                                                                        fontWeight: '600',
                                                                        color: colors.textPrimary,
                                                                    }}
                                                                >
                                                                    {showPastAppointments
                                                                        ? 'Ocultar historial de citas anteriores'
                                                                        : `Ver historial de citas anteriores (${groupedAppointments.past.length})`}
                                                                </Text>
                                                                <Text
                                                                    style={{
                                                                        fontFamily:
                                                                            typography.sans,
                                                                        fontSize: 12,
                                                                        color: colors.accent,
                                                                    }}
                                                                >
                                                                    {showPastAppointments
                                                                        ? '▲'
                                                                        : '▼'}
                                                                </Text>
                                                            </TouchableOpacity>
                                                        )}

                                                        {(groupedAppointments.upcoming.length ===
                                                            0 ||
                                                            showPastAppointments) &&
                                                            groupedAppointments.past.map((item) => (
                                                                <PortalAppointmentCard
                                                                    key={item.id}
                                                                    appointment={item}
                                                                    responsive={responsive}
                                                                    isPastHistory
                                                                    creationName={
                                                                        item.creation_id
                                                                            ? authorizedCreationNameMap.get(
                                                                                  item.creation_id
                                                                              ) || null
                                                                            : null
                                                                    }
                                                                    onPressCreation={
                                                                        item.creation_id &&
                                                                        authorizedCreationNameMap.has(
                                                                            item.creation_id
                                                                        )
                                                                            ? (cId) =>
                                                                                  router.push(
                                                                                      `/(client)/creation/${cId}` as any
                                                                                  )
                                                                            : null
                                                                    }
                                                                />
                                                            ))}
                                                    </View>
                                                )}
                                            </>
                                        )}
                                    </View>
                                )}

                                {/* MÓDULO 5: PRUEBAS DE CALCE / FITTINGS (v_portal_fitting_sessions — M09 P3) */}
                                {projection?.creationModules.hasAnyVisibleFittings &&
                                    (effectiveSection === 'all' ||
                                        effectiveSection === 'fittings') && (
                                    <View style={styles.moduleSection}>
                                        <View style={styles.moduleHeaderRow}>
                                            <Text style={styles.moduleSectionTitle}>
                                                PRUEBAS DE CALCE & FITTINGS
                                            </Text>
                                            <Text style={styles.moduleCountBadge}>
                                                {fittingSessions.length}{' '}
                                                {fittingSessions.length === 1
                                                    ? 'sesión publicada'
                                                    : 'sesiones publicadas'}
                                            </Text>
                                        </View>

                                        {fittingsSectionError === 'recoverable_error' ? (
                                            <PortalErrorBanner
                                                message="No fue posible consultar el seguimiento de pruebas en este instante. Puedes reintentar la carga."
                                                retryLabel="Reintentar Pruebas"
                                                onRetry={loadClientDashboard}
                                            />
                                        ) : creationsWithFittingsPerm.length === 0 ? (
                                            <View style={styles.emptyModuleCard}>
                                                <Text style={styles.emptyModuleTitle}>
                                                    Sin Pruebas de Calce Publicadas
                                                </Text>
                                                <Text style={styles.emptyModuleText}>
                                                    Aún no hay sesiones de calce habilitadas para tus piezas autorizadas.
                                                </Text>
                                            </View>
                                        ) : (
                                            creationsWithFittingsPerm.map((creationItem) => {
                                                const sessionsForCreation = fittingSessions.filter(
                                                    (fs) => fs.creation_id === creationItem.id
                                                );
                                                return (
                                                    <CreationFittingTracker
                                                        key={creationItem.id}
                                                        sessions={sessionsForCreation}
                                                        responsive={responsive}
                                                        sectionError={fittingsSectionError}
                                                        onRetry={loadClientDashboard}
                                                        creationName={creationItem.name}
                                                        onPressCreation={() =>
                                                            router.push(
                                                                `/(client)/creation/${creationItem.id}` as any
                                                            )
                                                        }
                                                    />
                                                );
                                            })
                                        )}
                                    </View>
                                )}
                                {/* MÓDULO 6: UNIVERSO MAISON & THE JOURNAL (OPCIÓN B — EVENTOS, MARCA Y PRIVILEGIOS VIP) */}
                                {effectiveSection === 'maison' && (
                                    <PortalMaisonJournalSection
                                        events={portalEditorialEvents}
                                        posts={portalEditorialPosts}
                                        loading={editorialLoading}
                                        responsive={responsive}
                                        onRefresh={() => void loadEditorialFeed()}
                                    />
                                )}
                            </>
                        )}

                        {/* Concierge Directo de Alta Costura */}
                        <View style={styles.conciergeCard}>
                            <View style={styles.conciergeTextCol}>
                                <Text style={styles.conciergeEyebrow}>
                                    CONCIERGE PERSONALIZADO · ATELIER DE AUTOR
                                </Text>
                                <Text style={styles.conciergeTitle}>
                                    Tu Asesora de Alta Costura · {publicSettings.commercial_name || 'Katherine Carroll'}
                                </Text>
                                <Text style={styles.conciergeDesc}>
                                    ¿Deseas coordinar una prueba privada, consultar detalles de tu prenda o solicitar atención preferencial? Comunícate directamente con nuestro salón.
                                </Text>
                            </View>
                            <View style={styles.conciergeActionsRow}>
                                {resolveAtelierWhatsAppUrl(
                                    publicSettings.whatsapp_number,
                                    publicSettings.contact_phone,
                                ) ? (
                                    <TouchableOpacity
                                        style={styles.conciergePrimaryBtn}
                                        activeOpacity={0.85}
                                        onPress={() => {
                                            const waUrl = resolveAtelierWhatsAppUrl(
                                                publicSettings.whatsapp_number,
                                                publicSettings.contact_phone,
                                            );
                                            if (waUrl) openExternalSafely(waUrl);
                                        }}
                                    >
                                        <PortalSalonIcon
                                            name="whatsapp"
                                            size={15}
                                            color="#171411"
                                            fillAccent="transparent"
                                        />
                                        <Text style={styles.conciergePrimaryBtnText}>
                                            WhatsApp Atelier ↗
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                                {publicSettings.contact_email ? (
                                    <TouchableOpacity
                                        style={styles.conciergeSecondaryBtn}
                                        activeOpacity={0.85}
                                        onPress={() =>
                                            void Linking.openURL(
                                                `mailto:${publicSettings.contact_email}?subject=Consulta%20Sal%C3%B3n%20Privado`,
                                            )
                                        }
                                    >
                                        <PortalSalonIcon
                                            name="mail"
                                            size={15}
                                            color="#DFBD83"
                                            fillAccent="transparent"
                                        />
                                        <Text style={styles.conciergeSecondaryBtnText}>
                                            Correo Directo
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        </View>

                        {/* Modal Discreto de Gobernanza Zero Trust & Privacidad */}
                        <Modal
                            visible={permissionsModalOpen}
                            transparent
                            animationType="fade"
                            onRequestClose={() => setPermissionsModalOpen(false)}
                        >
                            <View style={styles.modalBackdrop}>
                                <Pressable
                                    style={styles.modalBackdropHitbox}
                                    onPress={() => setPermissionsModalOpen(false)}
                                />
                                <View style={styles.modalCard}>
                                    <View style={styles.modalHeader}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.modalEyebrow}>
                                                GOBERNANZA ZERO TRUST & PRIVACIDAD
                                            </Text>
                                            <Text style={styles.modalTitle}>
                                                Módulos Habilitados en tu Cuenta
                                            </Text>
                                        </View>
                                        <TouchableOpacity
                                            style={styles.modalCloseBtn}
                                            onPress={() => setPermissionsModalOpen(false)}
                                        >
                                            <Text style={styles.modalCloseBtnText}>✕</Text>
                                        </TouchableOpacity>
                                    </View>
                                    <ScrollView style={styles.modalBody}>
                                        <Text style={styles.governanceSubtitle}>
                                            Katherine Carroll administra de forma granular cada interruptor para proteger la confidencialidad de tus piezas.
                                        </Text>
                                        <View style={[styles.switchesGrid, { marginTop: 12 }]}>
                                            <View style={styles.switchStatusRow}>
                                                <View style={styles.switchLabelWrap}>
                                                    <PortalSalonIcon name="dress" size={15} color="#A78350" />
                                                    <Text style={styles.switchLabel}>
                                                        Creaciones de Alta Costura
                                                    </Text>
                                                </View>
                                                <Text
                                                    style={[
                                                        styles.switchBadge,
                                                        projection?.creationModules.hasAnyVisibleCreation
                                                            ? styles.switchBadgeGranted
                                                            : styles.switchBadgeRestricted,
                                                    ]}
                                                >
                                                    {projection?.creationModules.hasAnyVisibleCreation
                                                        ? 'Autorizado (Doble Candado)'
                                                        : 'Restringido'}
                                                </Text>
                                            </View>
                                            <View style={styles.switchStatusRow}>
                                                <View style={styles.switchLabelWrap}>
                                                    <PortalSalonIcon name="ruler" size={15} color="#A78350" />
                                                    <Text style={styles.switchLabel}>
                                                        Historial de Sesiones de Medidas
                                                    </Text>
                                                </View>
                                                <Text
                                                    style={[
                                                        styles.switchBadge,
                                                        projection?.globalModules.measurementsView
                                                            ? styles.switchBadgeGranted
                                                            : styles.switchBadgeRestricted,
                                                    ]}
                                                >
                                                    {projection?.globalModules.measurementsView
                                                        ? 'Autorizado'
                                                        : 'Restringido'}
                                                </Text>
                                            </View>
                                            <View style={styles.switchStatusRow}>
                                                <View style={styles.switchLabelWrap}>
                                                    <PortalSalonIcon name="quote" size={15} color="#A78350" />
                                                    <Text style={styles.switchLabel}>
                                                        Cotizaciones Formales
                                                    </Text>
                                                </View>
                                                <Text
                                                    style={[
                                                        styles.switchBadge,
                                                        hasQuotationsSection
                                                            ? styles.switchBadgeGranted
                                                            : styles.switchBadgeRestricted,
                                                    ]}
                                                >
                                                    {hasQuotationsSection ? 'Autorizado' : 'Restringido'}
                                                </Text>
                                            </View>
                                            <View style={styles.switchStatusRow}>
                                                <View style={styles.switchLabelWrap}>
                                                    <PortalSalonIcon name="calendar" size={15} color="#A78350" />
                                                    <Text style={styles.switchLabel}>
                                                        Agenda & Citas Atelier
                                                    </Text>
                                                </View>
                                                <Text
                                                    style={[
                                                        styles.switchBadge,
                                                        projection?.globalModules.appointmentsView
                                                            ? styles.switchBadgeGranted
                                                            : styles.switchBadgeRestricted,
                                                    ]}
                                                >
                                                    {projection?.globalModules.appointmentsView
                                                        ? 'Autorizado'
                                                        : 'Restringido'}
                                                </Text>
                                            </View>
                                            <View style={styles.switchStatusRow}>
                                                <View style={styles.switchLabelWrap}>
                                                    <PortalSalonIcon name="fitting" size={15} color="#A78350" />
                                                    <Text style={styles.switchLabel}>
                                                        Pruebas de Calce (Fittings)
                                                    </Text>
                                                </View>
                                                <Text
                                                    style={[
                                                        styles.switchBadge,
                                                        projection?.creationModules.hasAnyVisibleFittings
                                                            ? styles.switchBadgeGranted
                                                            : styles.switchBadgeRestricted,
                                                    ]}
                                                >
                                                    {projection?.creationModules.hasAnyVisibleFittings
                                                        ? 'Autorizado'
                                                        : 'Restringido'}
                                                </Text>
                                            </View>
                                        </View>
                                    </ScrollView>
                                </View>
                            </View>
                        </Modal>

                        {/* Preferencias de Comunicaciones y Boletines (Ley 1581 & Ley 2300) */}
                        <PortalEmailPreferencesCard
                            email={displayEmail}
                            fullName={viewProfile?.full_name || profile?.full_name}
                            responsive={responsive}
                            isDemoMode={Boolean(dashboard?.isDemoMode)}
                        />

                        {/* Tarjeta de Privacidad, Derechos ARCO y Transparencia Legal (Ley 1581 de 2012) */}
                        <PortalLegalCard
                            responsive={responsive}
                            onOpenLegalRoute={(routePath) => router.push(routePath as any)}
                            onOpenArcoRequest={() =>
                                router.push({
                                    pathname: '/contacto' as any,
                                    params: { servicio: 'proteccion-datos' },
                                })
                            }
                        />
                    </>
                )}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingVertical: 24,
        maxWidth: 860,
        width: '100%',
        alignSelf: 'center',
    },

    /* Estados de Carga */
    loadingContainer: {
        paddingVertical: 60,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
    },
    loadingText: {
        color: colors.textSecondary,
        fontSize: 13,
        textAlign: 'center',
    },

    /* Tarjeta de Gobernanza & Permisos */
    governanceCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        padding: 20,
        marginBottom: 20,
    },
    governanceHeader: {
        marginBottom: 14,
    },
    governanceEyebrow: {
        color: colors.accent,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 4,
    },
    governanceTitle: {
        color: colors.textPrimary,
        fontSize: 16,
        fontWeight: '600',
        fontFamily: typography.serif,
        marginBottom: 4,
    },
    governanceSubtitle: {
        color: colors.textSecondary,
        fontSize: 12,
        lineHeight: 17,
    },
    switchesGrid: {
        gap: 8,
    },
    switchStatusRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
    },
    switchLabel: {
        color: colors.textPrimary,
        fontSize: 13,
        fontWeight: '500',
    },
    switchBadge: {
        fontSize: 11,
        fontWeight: '600',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 4,
    },
    switchBadgeGranted: {
        backgroundColor: colors.successBg,
        color: colors.success,
    },
    switchBadgeRestricted: {
        backgroundColor: colors.surfaceSubtle,
        color: colors.textMuted,
    },

    /* Estado de Preparación / Curaduría (Zero Trust) */
    preparationCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        padding: 24,
        marginBottom: 20,
    },
    preparationEyebrow: {
        color: colors.accent,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 4,
    },
    preparationTitle: {
        color: colors.textPrimary,
        fontSize: 18,
        fontWeight: '600',
        fontFamily: typography.serif,
        marginBottom: 8,
    },
    preparationText: {
        color: colors.textSecondary,
        fontSize: 13,
        lineHeight: 20,
        marginBottom: 18,
    },
    preparationFeatures: {
        gap: 10,
    },
    prepFeatureItem: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
    },
    prepBullet: {
        color: colors.accent,
        fontSize: 12,
        marginTop: 2,
    },
    prepFeatureText: {
        color: colors.textPrimary,
        fontSize: 12.5,
        lineHeight: 18,
        flex: 1,
    },

    /* Secciones de Módulos Autorizados */
    moduleSection: {
        marginBottom: 24,
    },
    moduleHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 12,
    },
    moduleSectionTitle: {
        color: colors.textPrimary,
        fontSize: 13,
        fontWeight: '700',
        letterSpacing: 2,
    },
    moduleCountBadge: {
        color: colors.accentDark,
        fontSize: 11.5,
        fontWeight: '500',
    },
    emptyModuleCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        padding: 20,
    },
    emptyModuleTitle: {
        color: colors.textPrimary,
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 6,
    },
    emptyModuleText: {
        color: colors.textSecondary,
        fontSize: 12.5,
        lineHeight: 18,
    },

    /* Tarjeta de Creación de Alta Costura — Salón Editorial */
    creationsEditorialGrid: {
        gap: 16,
    },
    creationCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 14,
        overflow: 'hidden',
        justifyContent: 'space-between',
    },
    creationCardPanoramic: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    creationPhotoBanner: {
        width: '100%',
        height: 175,
        backgroundColor: '#171411',
        position: 'relative',
        overflow: 'hidden',
    },
    creationPhotoBannerPanoramic: {
        width: '40%',
        minHeight: 280,
        height: 'auto' as any,
    },
    creationPhotoImg: {
        width: '100%',
        height: '100%',
    },
    creationPhotoScrim: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(23, 20, 17, 0.28)',
    },
    creationFloatingBadge: {
        position: 'absolute',
        top: 12,
        left: 12,
        backgroundColor: 'rgba(23, 20, 17, 0.86)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.5)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    creationFloatingBadgeText: {
        color: '#DFBD83',
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1,
    },
    creationFloatingStatus: {
        position: 'absolute',
        bottom: 12,
        right: 12,
        backgroundColor: 'rgba(248, 242, 233, 0.94)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    creationFloatingStatusText: {
        color: '#171411',
        fontSize: 10.5,
        fontWeight: '700',
    },
    creationCardBody: {
        flex: 1,
        padding: 18,
        justifyContent: 'space-between',
        gap: 10,
    },
    switchLabelWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    creationCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
        flexWrap: 'wrap',
        gap: 8,
    },
    creationTitleWrap: {
        flex: 1,
        minWidth: 180,
    },
    creationTypeBadge: {
        color: colors.accent,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
        textTransform: 'uppercase',
        marginBottom: 3,
    },
    creationName: {
        color: colors.textPrimary,
        fontSize: 17,
        fontWeight: '600',
        fontFamily: typography.serif,
    },
    creationDescription: {
        color: colors.textSecondary,
        fontSize: 12.5,
        lineHeight: 18,
        marginBottom: 12,
    },
    creationStatusBadge: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    creationStatusBadgeText: {
        color: colors.textPrimary,
        fontSize: 10.5,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    creationDetailsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.line,
        marginBottom: 14,
    },
    detailItem: {
        minWidth: 120,
    },
    detailLabel: {
        color: colors.textMuted,
        fontSize: 10.5,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: 2,
    },
    detailValue: {
        color: colors.textPrimary,
        fontSize: 12.5,
        fontWeight: '500',
    },
    subPermissionsContainer: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 4,
        padding: 12,
    },
    subPermissionsHeader: {
        color: colors.accentDark,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1.2,
        marginBottom: 8,
    },
    subPermissionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    subPermPill: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 4,
        borderWidth: 1,
    },
    subPermPillActive: {
        backgroundColor: colors.successBg,
        borderColor: colors.successBorder,
    },
    subPermPillInactive: {
        backgroundColor: colors.surface,
        borderColor: colors.border,
    },
    subPermPillText: {
        fontSize: 10.5,
        fontWeight: '600',
    },
    subPermPillTextActive: {
        color: colors.success,
    },
    subPermPillTextInactive: {
        color: colors.textMuted,
    },

    /* Tarjeta de Historial de Sesiones de Medidas */
    measurementsCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        padding: 20,
    },
    measurementsHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 14,
    },
    measurementsHeaderTextWrap: {
        flex: 1,
        minWidth: 180,
    },
    measurementsTitle: {
        color: colors.textPrimary,
        fontSize: 16,
        fontWeight: '600',
        fontFamily: typography.serif,
        marginBottom: 3,
    },
    measurementsSubtitle: {
        color: colors.textSecondary,
        fontSize: 12,
    },
    certifiedBadge: {
        backgroundColor: colors.successBg,
        borderWidth: 1,
        borderColor: colors.successBorder,
        borderRadius: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    certifiedBadgeText: {
        color: colors.success,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1,
    },
    measurementSessionsList: {
        gap: 10,
        marginBottom: 14,
    },
    measurementSessionRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 4,
        padding: 12,
        borderLeftWidth: 3,
        borderLeftColor: colors.accent,
    },
    measurementSessionTitle: {
        color: colors.textPrimary,
        fontSize: 13.5,
        fontWeight: '600',
        marginBottom: 2,
    },
    measurementSessionMeta: {
        color: colors.textSecondary,
        fontSize: 11.5,
    },
    measurementsFootnote: {
        color: colors.textMuted,
        fontSize: 11.5,
        lineHeight: 16,
        fontStyle: 'italic',
    },

    /* Tarjeta de Cotizaciones Formales */
    quoteCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        padding: 20,
        marginBottom: 12,
    },
    quoteCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 12,
    },
    quoteNumber: {
        color: colors.accent,
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 2,
    },
    quoteCreationName: {
        color: colors.textPrimary,
        fontSize: 16,
        fontWeight: '600',
        fontFamily: typography.serif,
    },
    quoteStatusBadge: {
        backgroundColor: colors.successBg,
        borderWidth: 1,
        borderColor: colors.successBorder,
        borderRadius: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    quoteStatusBadgeText: {
        color: colors.success,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1,
    },
    quoteFinancialRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.line,
        marginBottom: 12,
    },
    quoteFinancialLabel: {
        color: colors.textMuted,
        fontSize: 10.5,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: 2,
    },
    quoteFinancialValue: {
        color: colors.textPrimary,
        fontSize: 18,
        fontWeight: '700',
        fontFamily: typography.serif,
    },
    quoteFinancialDate: {
        color: colors.textSecondary,
        fontSize: 13,
        fontWeight: '500',
    },
    quoteTermsText: {
        color: colors.textSecondary,
        fontSize: 11.5,
        lineHeight: 16,
    },

    /* Tarjeta de Citas y Fittings */
    appointmentCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        padding: 20,
        marginBottom: 12,
    },
    fittingCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderLeftWidth: 3,
        borderLeftColor: colors.accent,
        borderRadius: 6,
        padding: 20,
        marginBottom: 12,
    },
    appointmentHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 12,
    },
    appointmentTypeBadge: {
        color: colors.accent,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 2,
    },
    appointmentTitle: {
        color: colors.textPrimary,
        fontSize: 16,
        fontWeight: '600',
        fontFamily: typography.serif,
    },
    appointmentStatusBadge: {
        backgroundColor: colors.successBg,
        borderWidth: 1,
        borderColor: colors.successBorder,
        borderRadius: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    appointmentStatusBadgeText: {
        color: colors.success,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1,
    },
    appointmentDetailsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
        marginBottom: 6,
    },
    appointmentDetailItem: {
        flex: 1,
        minWidth: 150,
    },
    preparationNotesBox: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 4,
        padding: 10,
        marginTop: 8,
        borderLeftWidth: 3,
        borderLeftColor: colors.accent,
    },
    preparationNotesLabel: {
        color: colors.accentDark,
        fontSize: 10.5,
        fontWeight: '700',
        marginBottom: 2,
    },
    preparationNotesText: {
        color: colors.textSecondary,
        fontSize: 11.5,
        lineHeight: 16,
    },
    creationActionRow: {
        marginTop: 8,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#EFE6D9',
    },
    creationDetailButton: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#A78350',
        borderRadius: 10,
        paddingHorizontal: 16,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    creationDetailButtonText: {
        color: '#F8F2E9',
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1,
    },
    conciergeCard: {
        backgroundColor: '#171411',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.36)',
        padding: 22,
        marginTop: 8,
        marginBottom: 18,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
    },
    conciergeTextCol: {
        flex: 1,
        minWidth: 240,
        gap: 4,
    },
    conciergeEyebrow: {
        color: '#A78350',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
    },
    conciergeTitle: {
        fontFamily: typography.serif,
        fontSize: 20,
        color: '#F8F2E9',
    },
    conciergeDesc: {
        fontSize: 12.5,
        color: '#C9BFB3',
        lineHeight: 18,
    },
    conciergeActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    conciergePrimaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: '#DFBD83',
        paddingHorizontal: 15,
        paddingVertical: 10,
        borderRadius: 999,
    },
    conciergePrimaryBtnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
    },
    conciergeSecondaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.45)',
        paddingHorizontal: 15,
        paddingVertical: 10,
        borderRadius: 999,
        backgroundColor: 'rgba(248, 242, 233, 0.06)',
    },
    conciergeSecondaryBtnText: {
        color: '#DFBD83',
        fontSize: 12,
        fontWeight: '600',
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.72)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 18,
    },
    modalBackdropHitbox: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
    },
    modalCard: {
        width: '100%',
        maxWidth: 520,
        maxHeight: '88%',
        backgroundColor: '#F8F2E9',
        borderRadius: 18,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.45)',
    },
    modalHeader: {
        backgroundColor: '#171411',
        padding: 18,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(223, 189, 131, 0.25)',
    },
    modalEyebrow: {
        color: '#DFBD83',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        marginBottom: 4,
    },
    modalTitle: {
        color: '#F8F2E9',
        fontFamily: typography.serif,
        fontSize: 19,
        fontWeight: '700',
    },
    modalCloseBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: 'rgba(248, 242, 233, 0.12)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalCloseBtnText: {
        color: '#F8F2E9',
        fontSize: 14,
        fontWeight: '600',
    },
    modalBody: {
        padding: 18,
    },
    maisonTeaserCard: {
        marginTop: 18,
        backgroundColor: '#171411',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.42)',
        padding: 14,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 14,
    },
    maisonTeaserThumb: {
        width: 72,
        height: 86,
        borderRadius: 10,
        backgroundColor: '#25201B',
    },
    maisonTeaserBody: {
        flex: 1,
        minWidth: 200,
        gap: 3,
    },
    maisonTeaserEyebrow: {
        color: '#DFBD83',
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1,
    },
    maisonTeaserTitle: {
        fontFamily: typography.serif,
        color: '#F8F2E9',
        fontSize: 17,
        fontWeight: '700',
    },
    maisonTeaserSub: {
        color: '#C9BFB3',
        fontSize: 12,
        lineHeight: 17,
    },
    maisonTeaserCta: {
        backgroundColor: '#DFBD83',
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    maisonTeaserCtaText: {
        color: '#171411',
        fontSize: 11.5,
        fontWeight: '700',
    },
});
