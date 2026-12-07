// ==============================================================================
// ATELIER DIGITAL — PANTALLA DE DETALLE DE CREACIÓN DEL PORTAL (M09 P1.3)
// Archivo: app/(client)/creation/[id].tsx
// ==============================================================================
// Vista individual de una creación autorizada (creations:view) con:
// - Protección fail-closed ante UUID inválido o prenda no autorizada/inexistente.
// - Integración del lector aditivo P1.2 (fetchPortalCreationProgressView).
// - Stepper de 8 etapas M03 aplicando Opción A (proyecto más reciente principal +
//   acceso discreto a historial anterior sin mezclar cronologías).
// - Degradación elegante sin proyecto o ante PGRST205/42P01, y reintento ante
//   errores transitorios recuperables (H-05).
// - Layout responsive Atelier de Autor (móvil, tablet y escritorio).
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useClientPortal } from '../../../src/context/ClientPortalContext';
import { usePortalResponsive } from '../../../src/hooks/usePortalResponsive';
import { usePortalSignedMedia } from '../../../src/hooks/usePortalSignedMedia';
import { colors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import {
    PortalCreationInteractionView,
    PortalCreationMaterialView,
    PortalCreationMoodboardView,
    PortalCreationProgressView,
    PortalMoodboardItemView,
    PortalViewReadResult,
} from '../../../src/types/portal';
import { fetchPortalCreationInteractionsView } from '../../../src/services/portalInteractionsService';
import {
    fetchPortalCreationMaterialsView,
    fetchPortalCreationMoodboardView,
    fetchPortalCreationProgressView,
    fetchPortalMoodboardItemsView,
} from '../../../src/services/portalService';
import {
    formatBogotaDate,
    formatCreationStatusLabel,
    formatCreationTypeLabel,
    formatGarmentTypeLabel,
} from '../../../src/utils/portalFormatters';
import {
    classifyPortalProgressReadResult,
    isValidPortalUuid,
    PortalProgressDisplayState,
} from '../../../src/utils/portalCreationProgress';
import {
    classifyPortalSectionError,
    groupPortalAppointments,
} from '../../../src/utils/portalFittingsAndAgenda';
import {
    CreationDesignMoodboardSection,
    CreationFabricSelectionSection,
    CreationFinancialSection,
    CreationFittingTracker,
    CreationInteractionPanel,
    CreationProgressStepper,
    PortalAccessRestrictedCard,
    PortalAppointmentCard,
    PortalDemoModeBanner,
    PortalErrorBanner,
    PortalLegalCard,
    PortalTopBar,
} from '../../../src/components/portalClient';

export default function ClientCreationDetailScreen() {
    const params = useLocalSearchParams<{ id?: string | string[] }>();
    const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
    const creationId = typeof rawId === 'string' ? rawId.trim() : '';
    const isUuidValid = isValidPortalUuid(creationId);

    const responsive = usePortalResponsive();
    const {
        dashboard,
        loading: dashboardLoading,
        refreshing: dashboardRefreshing,
        uiError,
        reloadDashboard,
        refreshDashboard,
        signOutPortal,
        getAuthorizedCreationById,
        logTelemetryOnce,
    } = useClientPortal();

    const [progressLoading, setProgressLoading] = useState<boolean>(false);
    const [progressRecord, setProgressRecord] = useState<{
        creationId: string;
        result: PortalViewReadResult<PortalCreationProgressView[]>;
    } | null>(null);

    const [p2SketchesLoading, setP2SketchesLoading] = useState<boolean>(false);
    const [p2MoodboardRecord, setP2MoodboardRecord] = useState<{
        creationId: string;
        boards: PortalViewReadResult<PortalCreationMoodboardView[]>;
        items: PortalViewReadResult<PortalMoodboardItemView[]>;
    } | null>(null);

    const [p2FabricsLoading, setP2FabricsLoading] = useState<boolean>(false);
    const [p2MaterialsRecord, setP2MaterialsRecord] = useState<{
        creationId: string;
        result: PortalViewReadResult<PortalCreationMaterialView[]>;
    } | null>(null);

    const [p4InteractionsLoading, setP4InteractionsLoading] = useState<boolean>(false);
    const [p4InteractionsRecord, setP4InteractionsRecord] = useState<{
        creationId: string;
        result: PortalViewReadResult<PortalCreationInteractionView[]>;
    } | null>(null);

    const access = dashboard?.access ?? null;
    const isRestricted = access?.status === 'suspended' || access?.status === 'revoked';
    const isPendingActivation = access?.status === 'invited';
    const isActiveAccess = access?.status === 'active';
    const hasUnauthorizedFailure = dashboard?.status === 'unauthorized';
    const hasTechnicalReadError = dashboard?.status === 'error' || Boolean(uiError);

    const creation = useMemo(
        () => (isUuidValid ? getAuthorizedCreationById(creationId) : null),
        [creationId, getAuthorizedCreationById, isUuidValid]
    );

    const creationFittings = useMemo(() => {
        if (!creation || !creation.can_view_fittings || !dashboard) return [];
        return dashboard.fittingSessions.filter((fs) => fs.creation_id === creation.id);
    }, [creation, dashboard]);

    const canViewAppointmentsGlobal = Boolean(
        dashboard?.projection?.globalModules.appointmentsView
    );

    const creationAppointments = useMemo(() => {
        if (!creation || !canViewAppointmentsGlobal || !dashboard) {
            return { upcoming: [], past: [], nextAppointment: null, totalVisible: 0 };
        }
        return groupPortalAppointments(dashboard.appointments, {
            authorizedCreationIds: [creation.id],
            filterCreationId: creation.id,
        });
    }, [canViewAppointmentsGlobal, creation, dashboard]);

    const fittingsSectionError = classifyPortalSectionError(
        dashboard?.viewErrors?.fittingSessions
    );
    const appointmentsSectionError = classifyPortalSectionError(
        dashboard?.viewErrors?.appointments
    );
    const quotesSectionError = classifyPortalSectionError(
        dashboard?.viewErrors?.commercialQuotes
    );
    const paymentsSectionError = classifyPortalSectionError(
        dashboard?.viewErrors?.payments
    );

    const creationQuotes = useMemo(() => {
        if (!creation || !creation.can_view_budget || !dashboard) return [];
        return dashboard.commercialQuotes.filter((q) => q.creation_id === creation.id);
    }, [creation, dashboard]);

    const creationPayments = useMemo(() => {
        if (!creation || !creation.can_view_budget || !dashboard?.payments) return [];
        return dashboard.payments.filter((p) => p.creation_id === creation.id);
    }, [creation, dashboard]);

    const isDemoMode = Boolean(dashboard?.isDemoMode);

    const sketchesMedia = usePortalSignedMedia({
        creationId: creation?.id ?? '',
        enabled: Boolean(
            isUuidValid && creation && isActiveAccess && !isDemoMode && creation.can_view_sketches
        ),
    });

    const fabricsMedia = usePortalSignedMedia({
        creationId: creation?.id ?? '',
        enabled: Boolean(
            isUuidValid && creation && isActiveAccess && !isDemoMode && creation.can_view_fabrics
        ),
    });

    const loadCreationProgress = useCallback(async () => {
        if (!isUuidValid || !creation || !isActiveAccess || isDemoMode) {
            return;
        }
        setProgressLoading(true);
        try {
            const res = await fetchPortalCreationProgressView({
                creationId: creation.id,
                allowedCreationIds: [creation.id],
            });
            setProgressRecord({ creationId: creation.id, result: res });
        } finally {
            setProgressLoading(false);
        }
    }, [creation, isActiveAccess, isDemoMode, isUuidValid]);

    const loadCreationMoodboard = useCallback(async () => {
        if (
            !isUuidValid ||
            !creation ||
            !isActiveAccess ||
            isDemoMode ||
            !creation.can_view_sketches
        ) {
            return;
        }
        setP2SketchesLoading(true);
        try {
            const targetId = creation.id;
            const [boards, items] = await Promise.all([
                fetchPortalCreationMoodboardView({
                    creationId: targetId,
                    allowedCreationIds: [targetId],
                }),
                fetchPortalMoodboardItemsView({
                    creationId: targetId,
                    allowedCreationIds: [targetId],
                }),
            ]);
            setP2MoodboardRecord({ creationId: targetId, boards, items });
        } finally {
            setP2SketchesLoading(false);
        }
    }, [creation, isActiveAccess, isDemoMode, isUuidValid]);

    const loadCreationMaterials = useCallback(async () => {
        if (
            !isUuidValid ||
            !creation ||
            !isActiveAccess ||
            isDemoMode ||
            !creation.can_view_fabrics
        ) {
            return;
        }
        setP2FabricsLoading(true);
        try {
            const targetId = creation.id;
            const res = await fetchPortalCreationMaterialsView({
                creationId: targetId,
                allowedCreationIds: [targetId],
            });
            setP2MaterialsRecord({ creationId: targetId, result: res });
        } finally {
            setP2FabricsLoading(false);
        }
    }, [creation, isActiveAccess, isDemoMode, isUuidValid]);

    const loadCreationInteractions = useCallback(async () => {
        if (
            !isUuidValid ||
            !creation ||
            !isActiveAccess ||
            isDemoMode ||
            (!creation.can_approve_sketches && !creation.can_send_observations)
        ) {
            return;
        }
        setP4InteractionsLoading(true);
        try {
            const targetId = creation.id;
            const res = await fetchPortalCreationInteractionsView(targetId);
            setP4InteractionsRecord({ creationId: targetId, result: res });
        } finally {
            setP4InteractionsLoading(false);
        }
    }, [creation, isActiveAccess, isDemoMode, isUuidValid]);

    useEffect(() => {
        if (
            !isUuidValid ||
            !creation ||
            !isActiveAccess ||
            isDemoMode ||
            !canViewAppointmentsGlobal ||
            creationAppointments.totalVisible <= 0
        ) {
            return;
        }
        logTelemetryOnce('view_appointment', `creation:${creation.id}`, {
            creation_id: creation.id,
            source: 'creation_detail',
        });
    }, [
        canViewAppointmentsGlobal,
        creation,
        creationAppointments.totalVisible,
        isActiveAccess,
        isDemoMode,
        isUuidValid,
        logTelemetryOnce,
    ]);

    useEffect(() => {
        if (!isUuidValid || !creation || !isActiveAccess || isDemoMode) {
            return;
        }

        let isMounted = true;
        logTelemetryOnce('view_creation', creation.id, {
            creation_id: creation.id,
            source: 'creation_detail',
        });

        if (creation.can_view_sketches) {
            logTelemetryOnce('view_sketches', `creation:${creation.id}`, {
                creation_id: creation.id,
                source: 'creation_detail',
            });
        }

        if (creation.can_view_fabrics) {
            logTelemetryOnce('view_fabrics', `creation:${creation.id}`, {
                creation_id: creation.id,
                source: 'creation_detail',
            });
        }

        if (creation.can_view_fittings) {
            logTelemetryOnce('view_fittings', `creation:${creation.id}`, {
                creation_id: creation.id,
                source: 'creation_detail',
            });
        }

        if (creation.can_view_budget) {
            logTelemetryOnce('view_quotation', `creation:${creation.id}`, {
                creation_id: creation.id,
                source: 'creation_detail',
            });
        }

        async function fetchDetailViews() {
            const targetId = creation!.id;
            if (creation!.can_view_sketches) {
                setP2SketchesLoading(true);
            }
            if (creation!.can_view_fabrics) {
                setP2FabricsLoading(true);
            }
            const shouldLoadP4 = Boolean(
                creation!.can_approve_sketches || creation!.can_send_observations
            );
            if (shouldLoadP4) {
                setP4InteractionsLoading(true);
            }

            try {
                const progressPromise = fetchPortalCreationProgressView({
                    creationId: targetId,
                    allowedCreationIds: [targetId],
                });
                const moodboardPromise = creation!.can_view_sketches
                    ? Promise.all([
                          fetchPortalCreationMoodboardView({
                              creationId: targetId,
                              allowedCreationIds: [targetId],
                          }),
                          fetchPortalMoodboardItemsView({
                              creationId: targetId,
                              allowedCreationIds: [targetId],
                          }),
                      ])
                    : Promise.resolve(null);
                const materialsPromise = creation!.can_view_fabrics
                    ? fetchPortalCreationMaterialsView({
                          creationId: targetId,
                          allowedCreationIds: [targetId],
                      })
                    : Promise.resolve(null);
                const interactionsPromise = shouldLoadP4
                    ? fetchPortalCreationInteractionsView(targetId)
                    : Promise.resolve(null);

                const [progressRes, moodboardRes, materialsRes, interactionsRes] = await Promise.all([
                    progressPromise,
                    moodboardPromise,
                    materialsPromise,
                    interactionsPromise,
                ]);

                if (!isMounted) return;

                setProgressRecord({ creationId: targetId, result: progressRes });
                if (moodboardRes) {
                    setP2MoodboardRecord({
                        creationId: targetId,
                        boards: moodboardRes[0],
                        items: moodboardRes[1],
                    });
                } else {
                    setP2MoodboardRecord(null);
                }
                if (materialsRes) {
                    setP2MaterialsRecord({ creationId: targetId, result: materialsRes });
                } else {
                    setP2MaterialsRecord(null);
                }
                if (interactionsRes) {
                    setP4InteractionsRecord({ creationId: targetId, result: interactionsRes });
                } else {
                    setP4InteractionsRecord(null);
                }
            } finally {
                if (isMounted) {
                    setP2SketchesLoading(false);
                    setP2FabricsLoading(false);
                    setP4InteractionsLoading(false);
                }
            }
        }

        void fetchDetailViews();
        return () => {
            isMounted = false;
        };
    }, [creation, isActiveAccess, isDemoMode, isUuidValid, logTelemetryOnce]);

    const demoP2UnavailableResult = useMemo<PortalViewReadResult<never[]>>(
        () => ({
            ok: false,
            status: 'backend_unavailable',
            data: [],
            environment: 'demo_unavailable',
            errorCode: 'PGRST205',
            errorMessage:
                'Las vistas protegidas de bocetos y telas no se consultan en modo demostración.',
        }),
        []
    );

    const activeProgressResult =
        creation && progressRecord?.creationId === creation.id ? progressRecord.result : null;

    const activeMoodboardsResult: PortalViewReadResult<PortalCreationMoodboardView[]> | null =
        isDemoMode
            ? demoP2UnavailableResult
            : creation && p2MoodboardRecord?.creationId === creation.id
              ? p2MoodboardRecord.boards
              : null;
    const activeMoodboardItemsResult: PortalViewReadResult<PortalMoodboardItemView[]> | null =
        isDemoMode
            ? demoP2UnavailableResult
            : creation && p2MoodboardRecord?.creationId === creation.id
              ? p2MoodboardRecord.items
              : null;
    const activeMaterialsResult: PortalViewReadResult<PortalCreationMaterialView[]> | null =
        isDemoMode
            ? demoP2UnavailableResult
            : creation && p2MaterialsRecord?.creationId === creation.id
              ? p2MaterialsRecord.result
              : null;

    const progressState: PortalProgressDisplayState = useMemo(() => {
        if (!activeProgressResult) {
            return {
                kind: 'loading',
                primaryProject: null,
                historicalProjects: [],
                hasHistory: false,
                errorCode: null,
                errorMessage: null,
            };
        }
        return classifyPortalProgressReadResult(activeProgressResult);
    }, [activeProgressResult]);

    const handleBackToHome = useCallback(() => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/(client)' as any);
        }
    }, []);

    const handleRefreshAll = useCallback(async () => {
        await refreshDashboard();
        await Promise.all([
            loadCreationProgress(),
            loadCreationMoodboard(),
            loadCreationMaterials(),
        ]);
    }, [
        loadCreationMaterials,
        loadCreationMoodboard,
        loadCreationProgress,
        refreshDashboard,
    ]);

    return (
        <View style={styles.container}>
            <StatusBar style="dark" />

            <PortalTopBar
                responsive={responsive}
                backLabel="Volver a mi dossier"
                onBack={handleBackToHome}
                onExploreAtelier={() => router.push('/diseno' as any)}
                onSignOut={signOutPortal}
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
                        refreshing={
                            dashboardRefreshing ||
                            progressLoading ||
                            p2SketchesLoading ||
                            p2FabricsLoading
                        }
                        onRefresh={handleRefreshAll}
                        tintColor={colors.accent}
                        colors={[colors.accent]}
                    />
                }
            >
                {/* Banner de MODO DEMO si el backend base no está disponible */}
                {dashboard?.isDemoMode && !hasUnauthorizedFailure && <PortalDemoModeBanner />}

                {/* Caso 1: Identificador de ruta inválido (fail-closed, 0 consultas) */}
                {!isUuidValid ? (
                    <View style={[styles.neutralCard, { padding: responsive.cardPadding }]}>
                        <Text style={styles.neutralEyebrow}>IDENTIFICADOR NO VÁLIDO</Text>
                        <Text style={styles.neutralTitle}>
                            Enlace de Creación Incorrecto
                        </Text>
                        <Text style={styles.neutralText}>
                            El identificador recibido en la dirección no corresponde a una creación válida de tu dossier. Regresa al inicio de tu portal para seleccionar tus prendas autorizadas.
                        </Text>
                        <TouchableOpacity
                            style={styles.primaryReturnButton}
                            onPress={handleBackToHome}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.primaryReturnButtonText}>
                                ← VOLVER A MI DOSSIER
                            </Text>
                        </TouchableOpacity>
                    </View>
                ) : dashboardLoading ? (
                    /* Caso 2: Hidratación de credenciales y dossier */
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color={colors.accent} />
                        <Text style={styles.loadingText}>
                            Verificando autorización y cargando ficha de tu creación...
                        </Text>
                    </View>
                ) : hasUnauthorizedFailure ? (
                    <PortalErrorBanner
                        message="No fue posible verificar tu autorización vigente sobre el dossier protegido. Si tu acceso fue modificado recientemente, vuelve a intentarlo o contacta al atelier."
                        retryLabel="Reintentar Verificación"
                        onRetry={reloadDashboard}
                    />
                ) : hasTechnicalReadError ? (
                    <PortalErrorBanner
                        message={
                            uiError ||
                            'Ocurrió una interrupción temporal al consultar tu dossier protegido. Tus datos permanecen resguardados.'
                        }
                        retryLabel="Reintentar Carga"
                        onRetry={reloadDashboard}
                    />
                ) : isRestricted ? (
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
                ) : !creation ? (
                    /* Caso 3: Creación inexistente o no autorizada (respuesta neutra anti-oráculo) */
                    <View style={[styles.neutralCard, { padding: responsive.cardPadding }]}>
                        <Text style={styles.neutralEyebrow}>ACCESO PROTEGIDO · ZERO TRUST</Text>
                        <Text style={styles.neutralTitle}>
                            Creación No Disponible en tu Dossier
                        </Text>
                        <Text style={styles.neutralText}>
                            Esta prenda no se encuentra habilitada actualmente para visualización en tu portal. Si acabas de recibir una actualización del atelier, recarga tu dossier o comunícate con Katherine Carroll.
                        </Text>
                        <TouchableOpacity
                            style={styles.primaryReturnButton}
                            onPress={handleBackToHome}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.primaryReturnButtonText}>
                                ← VOLVER A MI DOSSIER
                            </Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    /* Caso 4: Creación autorizada verificada */
                    <>
                        <View
                            style={[
                                styles.detailLayout,
                                responsive.isDesktop && styles.detailLayoutDesktop,
                            ]}
                        >
                            {/* Columna Principal */}
                            <View
                                style={[
                                    styles.mainColumn,
                                    responsive.isDesktop && styles.mainColumnDesktop,
                                ]}
                            >
                                {/* Hero Editorial de la Creación */}
                                <View
                                    style={[
                                        styles.heroCard,
                                        { padding: responsive.cardPadding },
                                    ]}
                                >
                                    <View style={styles.heroHeaderRow}>
                                        <Text style={styles.heroEyebrow}>
                                            {formatCreationTypeLabel(
                                                creation.creation_type
                                            ).toUpperCase()}
                                        </Text>
                                        <View style={styles.heroStatusBadge}>
                                            <Text style={styles.heroStatusBadgeText}>
                                                {formatCreationStatusLabel(creation.status)}
                                            </Text>
                                        </View>
                                    </View>

                                    <Text
                                        style={[
                                            styles.heroTitle,
                                            responsive.isMobile && styles.heroTitleMobile,
                                        ]}
                                    >
                                        {creation.name}
                                    </Text>

                                    {creation.description ? (
                                        <Text style={styles.heroDescription}>
                                            {creation.description}
                                        </Text>
                                    ) : (
                                        <Text style={styles.heroDescriptionMuted}>
                                            Pieza exclusiva en diseño y confección artesanal de alta costura By Katherine Carroll.
                                        </Text>
                                    )}
                                </View>

                                {/* Stepper de Progreso M03 (Lector P1.2 + Opción A) */}
                                <CreationProgressStepper
                                    creationStatus={creation.status}
                                    progressState={progressState}
                                    responsive={responsive}
                                    onRetry={loadCreationProgress}
                                />

                                {/* Bocetos, Arquitectura y Paleta M04 -> M09 P2 (solo si can_view_sketches === true) */}
                                {creation.can_view_sketches && (
                                    <CreationDesignMoodboardSection
                                        moodboardsResult={activeMoodboardsResult}
                                        itemsResult={activeMoodboardItemsResult}
                                        responsive={responsive}
                                        isLoading={p2SketchesLoading}
                                        onRetry={loadCreationMoodboard}
                                        getMediaSlot={sketchesMedia.getMediaSlot}
                                        requestMediaUrl={sketchesMedia.requestMediaUrl}
                                        handleImageLoadError={sketchesMedia.handleImageLoadError}
                                    />
                                )}

                                {/* Selección Textil Curada M05 -> M09 P2 (solo si can_view_fabrics === true) */}
                                {creation.can_view_fabrics && (
                                    <CreationFabricSelectionSection
                                        materialsResult={activeMaterialsResult}
                                        responsive={responsive}
                                        isLoading={p2FabricsLoading}
                                        onRetry={loadCreationMaterials}
                                        getMediaSlot={fabricsMedia.getMediaSlot}
                                        requestMediaUrl={fabricsMedia.requestMediaUrl}
                                        handleImageLoadError={fabricsMedia.handleImageLoadError}
                                    />
                                )}

                                {/* Seguimiento Curado de Pruebas de Calce M06 -> M09 (solo si can_view_fittings === true) */}
                                {creation.can_view_fittings && (
                                    <CreationFittingTracker
                                        sessions={creationFittings}
                                        responsive={responsive}
                                        sectionError={fittingsSectionError}
                                        onRetry={reloadDashboard}
                                    />
                                )}

                                {/* Citas de Agenda M08 asociadas a esta creación (solo si appointments:view está activo y existen citas vinculadas o error de lectura) */}
                                {canViewAppointmentsGlobal &&
                                    (creationAppointments.totalVisible > 0 ||
                                        appointmentsSectionError === 'recoverable_error') && (
                                    <View
                                        style={[
                                            styles.contextCard,
                                            { padding: responsive.cardPadding },
                                        ]}
                                    >
                                        <Text style={styles.sectionEyebrow}>
                                            CITAS DE AGENDA VINCULADAS A ESTA PRENDA
                                        </Text>

                                        {appointmentsSectionError === 'recoverable_error' ? (
                                            <PortalErrorBanner
                                                message="No fue posible consultar las citas vinculadas en este instante."
                                                retryLabel="Reintentar"
                                                onRetry={reloadDashboard}
                                            />
                                        ) : (
                                            <View style={styles.contextList}>
                                                {creationAppointments.upcoming.map(
                                                    (appt, index) => (
                                                        <PortalAppointmentCard
                                                            key={appt.id}
                                                            appointment={appt}
                                                            responsive={responsive}
                                                            isNextHighlight={index === 0}
                                                            creationName={creation.name}
                                                        />
                                                    )
                                                )}
                                                {creationAppointments.past.map((appt) => (
                                                    <PortalAppointmentCard
                                                        key={appt.id}
                                                        appointment={appt}
                                                        responsive={responsive}
                                                        isPastHistory
                                                        creationName={creation.name}
                                                    />
                                                ))}
                                            </View>
                                        )}
                                    </View>
                                )}

                                {/* Cotizaciones, Pagos y Saldos M07 -> M09 P5 (solo si can_view_budget === true) */}
                                {creation.can_view_budget && (
                                    <CreationFinancialSection
                                        creationId={creation.id}
                                        quotes={creationQuotes}
                                        payments={creationPayments}
                                        responsive={responsive}
                                        isLoading={dashboardRefreshing}
                                        quotesSectionError={quotesSectionError}
                                        paymentsSectionError={paymentsSectionError}
                                        onRetry={reloadDashboard}
                                    />
                                )}

                                {/* Aprobaciones y Observaciones de Clienta M09 P4 (Zero Trust) */}
                                {(creation.can_approve_sketches || creation.can_send_observations) && (
                                    <CreationInteractionPanel
                                        creationId={creation.id}
                                        canApproveSketches={Boolean(creation.can_approve_sketches)}
                                        canSendObservations={Boolean(creation.can_send_observations)}
                                        canViewSketches={Boolean(creation.can_view_sketches)}
                                        canViewFabrics={Boolean(creation.can_view_fabrics)}
                                        canViewBudget={Boolean(creation.can_view_budget)}
                                        interactions={
                                            p4InteractionsRecord?.creationId === creation.id
                                                ? p4InteractionsRecord.result.data
                                                : []
                                        }
                                        isLoading={p4InteractionsLoading}
                                        sectionUnavailable={Boolean(
                                            isDemoMode ||
                                                (p4InteractionsRecord?.creationId === creation.id &&
                                                    p4InteractionsRecord.result.status ===
                                                        'backend_unavailable')
                                        )}
                                        responsive={responsive}
                                        onSubmitted={loadCreationInteractions}
                                    />
                                )}
                            </View>

                            {/* Barra Lateral Editorial (Ficha Técnica y Permisos Autorizados) */}
                            <View
                                style={[
                                    styles.sideColumn,
                                    responsive.isDesktop && styles.sideColumnDesktop,
                                ]}
                            >
                                <View
                                    style={[
                                        styles.sideCard,
                                        { padding: responsive.cardPadding },
                                    ]}
                                >
                                    <Text style={styles.sectionEyebrow}>FICHA DE LA CREACIÓN</Text>
                                    <View style={styles.metaList}>
                                        <View style={styles.metaRow}>
                                            <Text style={styles.metaLabel}>Categoría</Text>
                                            <Text style={styles.metaValue}>
                                                {formatCreationTypeLabel(creation.creation_type)}
                                            </Text>
                                        </View>
                                        {creation.occasion && (
                                            <View style={styles.metaRow}>
                                                <Text style={styles.metaLabel}>Ocasión</Text>
                                                <Text style={styles.metaValue}>
                                                    {creation.occasion}
                                                </Text>
                                            </View>
                                        )}
                                        {creation.garment_type && (
                                            <View style={styles.metaRow}>
                                                <Text style={styles.metaLabel}>Silueta</Text>
                                                <Text style={styles.metaValue}>
                                                    {formatGarmentTypeLabel(creation.garment_type)}
                                                </Text>
                                            </View>
                                        )}
                                        {creation.target_date && (
                                            <View style={styles.metaRow}>
                                                <Text style={styles.metaLabel}>
                                                    Fecha Objetivo
                                                </Text>
                                                <Text style={styles.metaValue}>
                                                    {formatBogotaDate(creation.target_date)}
                                                </Text>
                                            </View>
                                        )}
                                        <View style={styles.metaRow}>
                                            <Text style={styles.metaLabel}>Inicio en Dossier</Text>
                                            <Text style={styles.metaValue}>
                                                {formatBogotaDate(creation.created_at)}
                                            </Text>
                                        </View>
                                    </View>
                                </View>

                                <View
                                    style={[
                                        styles.sideCard,
                                        { padding: responsive.cardPadding },
                                    ]}
                                >
                                    <Text style={styles.sectionEyebrow}>
                                        ELEMENTOS HABILITADOS
                                    </Text>
                                    <View style={styles.permList}>
                                        <Text style={styles.permItemActive}>
                                            ✦ Ficha y seguimiento de la prenda
                                        </Text>
                                        <Text
                                            style={
                                                creation.can_view_sketches
                                                    ? styles.permItemActive
                                                    : styles.permItemReserved
                                            }
                                        >
                                            {creation.can_view_sketches
                                                ? '✦ Bocetos de diseño autorizados'
                                                : '· Bocetos reservados en taller'}
                                        </Text>
                                        <Text
                                            style={
                                                creation.can_view_fabrics
                                                    ? styles.permItemActive
                                                    : styles.permItemReserved
                                            }
                                        >
                                            {creation.can_view_fabrics
                                                ? '✦ Selección textil autorizada'
                                                : '· Selección textil reservada en taller'}
                                        </Text>
                                        <Text
                                            style={
                                                creation.can_view_fittings
                                                    ? styles.permItemActive
                                                    : styles.permItemReserved
                                            }
                                        >
                                            {creation.can_view_fittings
                                                ? '✦ Pruebas de calce habilitadas'
                                                : '· Pruebas en coordinación de taller'}
                                        </Text>
                                        <Text
                                            style={
                                                creation.can_view_budget
                                                    ? styles.permItemActive
                                                    : styles.permItemReserved
                                            }
                                        >
                                            {creation.can_view_budget
                                                ? '✦ Cotización y estado de cuenta habilitados'
                                                : '· Propuesta económica reservada'}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        </View>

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
        paddingVertical: 24,
        width: '100%',
        alignSelf: 'center',
    },
    loadingContainer: {
        paddingVertical: 64,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
    },
    loadingText: {
        color: colors.textSecondary,
        fontSize: 13,
        textAlign: 'center',
    },
    neutralCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        alignItems: 'center',
        marginBottom: 20,
    },
    neutralEyebrow: {
        color: colors.accent,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 6,
    },
    neutralTitle: {
        color: colors.textPrimary,
        fontSize: 19,
        fontWeight: '600',
        fontFamily: typography.serif,
        textAlign: 'center',
        marginBottom: 8,
    },
    neutralText: {
        color: colors.textSecondary,
        fontSize: 13,
        lineHeight: 20,
        textAlign: 'center',
        maxWidth: 560,
        marginBottom: 20,
    },
    primaryReturnButton: {
        backgroundColor: colors.atelierBlack,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 4,
        paddingHorizontal: 18,
        paddingVertical: 11,
    },
    primaryReturnButtonText: {
        color: colors.ivoryWarm,
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1,
    },
    detailLayout: {
        gap: 20,
    },
    detailLayoutDesktop: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 24,
    },
    mainColumn: {
        width: '100%',
    },
    mainColumnDesktop: {
        flex: 1.85,
    },
    sideColumn: {
        width: '100%',
    },
    sideColumnDesktop: {
        flex: 1,
    },
    heroCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        marginBottom: 20,
    },
    heroHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 10,
    },
    heroEyebrow: {
        color: colors.accent,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
    },
    heroStatusBadge: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 4,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    heroStatusBadgeText: {
        color: colors.accentDark,
        fontSize: 11,
        fontWeight: '600',
    },
    heroTitle: {
        color: colors.textPrimary,
        fontSize: 24,
        fontWeight: '600',
        fontFamily: typography.serif,
        marginBottom: 10,
    },
    heroTitleMobile: {
        fontSize: 21,
    },
    heroDescription: {
        color: colors.textSecondary,
        fontSize: 13.5,
        lineHeight: 21,
    },
    heroDescriptionMuted: {
        color: colors.textMuted,
        fontSize: 13,
        lineHeight: 20,
    },
    contextCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        marginBottom: 20,
    },
    sectionEyebrow: {
        color: colors.accent,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 12,
    },
    contextEmptyText: {
        color: colors.textSecondary,
        fontSize: 12.5,
        lineHeight: 18,
    },
    contextList: {
        gap: 10,
    },
    contextRowCard: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 4,
        padding: 12,
        gap: 4,
    },
    contextRowHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    contextRowTitle: {
        color: colors.textPrimary,
        fontSize: 13,
        fontWeight: '600',
    },
    contextRowBadge: {
        color: colors.accentDark,
        fontSize: 10.5,
        fontWeight: '700',
        letterSpacing: 0.6,
    },
    contextRowMeta: {
        color: colors.textSecondary,
        fontSize: 12,
    },
    quoteAmount: {
        color: colors.textPrimary,
        fontSize: 16,
        fontWeight: '700',
        fontFamily: typography.serif,
        marginVertical: 2,
    },
    sideCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        marginBottom: 20,
    },
    metaList: {
        gap: 10,
    },
    metaRow: {
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
    },
    metaLabel: {
        color: colors.textMuted,
        fontSize: 10,
        fontWeight: '600',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        marginBottom: 2,
    },
    metaValue: {
        color: colors.textPrimary,
        fontSize: 13,
        fontWeight: '500',
    },
    permList: {
        gap: 8,
    },
    permItemActive: {
        color: colors.textPrimary,
        fontSize: 12,
        fontWeight: '600',
    },
    permItemReserved: {
        color: colors.textMuted,
        fontSize: 12,
    },
});
