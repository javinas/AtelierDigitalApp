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
    Image,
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
import { usePortalPrivacy } from '../../../src/context/PortalPrivacyContext';
import { usePortalResponsive } from '../../../src/hooks/usePortalResponsive';
import { usePortalSignedMedia } from '../../../src/hooks/usePortalSignedMedia';
import { colors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { resolvePortalGarmentPhoto } from '../../../src/utils/portalGarmentMedia';
import {
    PortalSalonIcon,
    PortalSalonIconName,
} from '../../../src/components/portalClient/PortalSalonIcons';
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
    getPortalM03StageMetadata,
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

type CreationDetailTab =
    | 'overview'
    | 'moodboard'
    | 'fabrics'
    | 'fittings'
    | 'financial'
    | 'interactions';

export default function ClientCreationDetailScreen() {
    const params = useLocalSearchParams<{ id?: string | string[] }>();
    const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
    const creationId = typeof rawId === 'string' ? rawId.trim() : '';
    const isUuidValid = isValidPortalUuid(creationId);

    const responsive = usePortalResponsive();
    const { privacyMode } = usePortalPrivacy();
    const [activeTab, setActiveTab] = useState<CreationDetailTab>('overview');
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

    const hasAppointmentsTabContent = Boolean(
        canViewAppointmentsGlobal &&
            (creationAppointments.totalVisible > 0 ||
                appointmentsSectionError === 'recoverable_error'),
    );

    const detailTabs = useMemo(() => {
        if (!creation) return [];
        const list: {
            key: CreationDetailTab;
            label: string;
            icon: PortalSalonIconName;
            count?: number;
        }[] = [{ key: 'overview', label: 'Progreso & Ficha', icon: 'crown' }];

        if (creation.can_view_sketches) {
            const count =
                activeMoodboardItemsResult?.ok && Array.isArray(activeMoodboardItemsResult.data)
                    ? activeMoodboardItemsResult.data.length
                    : undefined;
            list.push({
                key: 'moodboard',
                label: 'Moodboard & Bocetos',
                icon: 'palette',
                count,
            });
        }
        if (creation.can_view_fabrics) {
            const count =
                activeMaterialsResult?.ok && Array.isArray(activeMaterialsResult.data)
                    ? activeMaterialsResult.data.length
                    : undefined;
            list.push({
                key: 'fabrics',
                label: 'Telas & Materiales',
                icon: 'fabric',
                count,
            });
        }
        if (creation.can_view_fittings || hasAppointmentsTabContent) {
            list.push({
                key: 'fittings',
                label: 'Pruebas & Agenda',
                icon: 'fitting',
                count: creationFittings.length + creationAppointments.totalVisible,
            });
        }
        if (creation.can_view_budget) {
            list.push({
                key: 'financial',
                label: 'Cotización & Pagos',
                icon: 'quote',
                count: creationQuotes.length,
            });
        }
        if (creation.can_approve_sketches || creation.can_send_observations) {
            const p4Count =
                p4InteractionsRecord?.creationId === creation.id &&
                p4InteractionsRecord.result.ok
                    ? p4InteractionsRecord.result.data.length
                    : undefined;
            list.push({
                key: 'interactions',
                label: 'Aprobaciones & Notas',
                icon: 'message',
                count: p4Count,
            });
        }
        return list;
    }, [
        activeMaterialsResult,
        activeMoodboardItemsResult,
        creation,
        creationAppointments.totalVisible,
        creationFittings.length,
        creationQuotes.length,
        hasAppointmentsTabContent,
        p4InteractionsRecord,
    ]);

    const effectiveTab: CreationDetailTab = detailTabs.some((t) => t.key === activeTab)
        ? activeTab
        : 'overview';

    const heroStageInfo = useMemo(() => {
        const primary = progressState.primaryProject;
        if (primary?.current_stage) {
            const meta = getPortalM03StageMetadata(primary.current_stage);
            if (meta) {
                const pct = Math.min(100, Math.max(8, Math.round((meta.step / 8) * 100)));
                return {
                    pct,
                    stepText: `Etapa ${meta.step} de 8 · ${meta.label}`,
                    orderNumber: primary.project_number,
                };
            }
        }
        if (creation?.status === 'delivered') {
            return {
                pct: 100,
                stepText: 'Entrega Final Completada',
                orderNumber: primary?.project_number ?? null,
            };
        }
        return null;
    }, [creation?.status, progressState.primaryProject]);

    const heroFinancialStatusLabel = useMemo(() => {
        if (!creation?.can_view_budget) return null;
        if (privacyMode) return 'Cuenta · ••••••';
        const accepted = creationQuotes.find((q) => q.status === 'accepted');
        if (accepted) {
            if (
                typeof accepted.balance_pending_amount === 'number' &&
                accepted.balance_pending_amount <= 0
            ) {
                return '✦ Paz y Salvo 100%';
            }
            return `Cotización ${accepted.quote_number || 'Aprobada'}`;
        }
        if (creationQuotes.length > 0) return `${creationQuotes.length} cotización(es)`;
        if (creationPayments.length > 0) return `${creationPayments.length} abono(s)`;
        return null;
    }, [creation?.can_view_budget, creationPayments.length, creationQuotes, privacyMode]);

    const hasApprovedMoodboardConcept = Boolean(
        activeMoodboardsResult?.ok &&
            activeMoodboardsResult.data.some((board) => board.status === 'approved'),
    );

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
                onOpenNotes={
                    creation &&
                    (creation.can_approve_sketches || creation.can_send_observations)
                        ? () => setActiveTab('interactions')
                        : undefined
                }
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
                    /* Caso 4: Creación autorizada verificada — Hero Panorámico + Pestañas a Ancho Completo */
                    <>
                        {/* Hero Panorámico de la Creación */}
                        <View style={styles.heroCard}>
                            <Image
                                source={resolvePortalGarmentPhoto(
                                    creation.garment_type,
                                    creation.creation_type,
                                )}
                                style={styles.heroBackdropPhoto}
                                resizeMode="cover"
                            />
                            <View style={styles.heroBackdropScrim} />

                            <View
                                style={[
                                    styles.heroInnerContent,
                                    { padding: responsive.cardPadding },
                                ]}
                            >
                                <View style={styles.heroHeaderRow}>
                                    <View style={styles.heroEyebrowBadge}>
                                        <PortalSalonIcon
                                            name="dress"
                                            size={13}
                                            color="#DFBD83"
                                            fillAccent="transparent"
                                        />
                                        <Text style={styles.heroEyebrow}>
                                            {formatCreationTypeLabel(
                                                creation.creation_type,
                                            ).toUpperCase()}
                                        </Text>
                                    </View>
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

                                <View style={styles.heroMetaChipsRow}>
                                    {creation.occasion ? (
                                        <View style={styles.heroMetaChip}>
                                            <Text style={styles.heroMetaChipText}>
                                                Ocasión: {creation.occasion}
                                            </Text>
                                        </View>
                                    ) : null}
                                    {creation.garment_type ? (
                                        <View style={styles.heroMetaChip}>
                                            <Text style={styles.heroMetaChipText}>
                                                Silueta: {formatGarmentTypeLabel(creation.garment_type)}
                                            </Text>
                                        </View>
                                    ) : null}
                                    {creation.target_date ? (
                                        <View style={styles.heroMetaChip}>
                                            <Text style={styles.heroMetaChipText}>
                                                Entrega estimada: {formatBogotaDate(creation.target_date)}
                                            </Text>
                                        </View>
                                    ) : null}
                                    {heroFinancialStatusLabel ? (
                                        <TouchableOpacity
                                            style={styles.heroGoldSummaryChip}
                                            onPress={() => setActiveTab('financial')}
                                            activeOpacity={0.82}
                                        >
                                            <Text style={styles.heroGoldSummaryChipText}>
                                                {heroFinancialStatusLabel}
                                            </Text>
                                        </TouchableOpacity>
                                    ) : null}
                                    {hasApprovedMoodboardConcept ? (
                                        <TouchableOpacity
                                            style={styles.heroGoldSummaryChip}
                                            onPress={() => setActiveTab('moodboard')}
                                            activeOpacity={0.82}
                                        >
                                            <Text style={styles.heroGoldSummaryChipText}>
                                                ✦ Concepto Aprobado
                                            </Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </View>

                                {heroStageInfo ? (
                                    <View style={styles.heroProgressWrap}>
                                        <View style={styles.heroProgressHeader}>
                                            <Text style={styles.heroProgressLabel}>
                                                {heroStageInfo.stepText}
                                                {heroStageInfo.orderNumber
                                                    ? ` · Orden ${heroStageInfo.orderNumber}`
                                                    : ''}
                                            </Text>
                                            <Text style={styles.heroProgressPct}>
                                                {heroStageInfo.pct}%
                                            </Text>
                                        </View>
                                        <View style={styles.heroProgressTrack}>
                                            <View
                                                style={[
                                                    styles.heroProgressFill,
                                                    { width: `${heroStageInfo.pct}%` },
                                                ]}
                                            />
                                        </View>
                                    </View>
                                ) : null}
                            </View>
                        </View>

                        {/* Barra de Pestañas de la Pieza */}
                        {detailTabs.length > 1 ? (
                            <View style={styles.pieceTabsContainer}>
                                {responsive.isMobile ? (
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={styles.pieceTabsRow}
                                    >
                                        {detailTabs.map((tab) => {
                                            const active = effectiveTab === tab.key;
                                            return (
                                                <TouchableOpacity
                                                    key={tab.key}
                                                    style={[
                                                        styles.pieceTabPill,
                                                        active && styles.pieceTabPillActive,
                                                    ]}
                                                    onPress={() => setActiveTab(tab.key)}
                                                    activeOpacity={0.84}
                                                    accessibilityRole="tab"
                                                    accessibilityState={{ selected: active }}
                                                >
                                                    <PortalSalonIcon
                                                        name={tab.icon}
                                                        size={14}
                                                        color={active ? '#DFBD83' : '#8A6A4A'}
                                                        fillAccent="transparent"
                                                    />
                                                    <Text
                                                        style={[
                                                            styles.pieceTabText,
                                                            active && styles.pieceTabTextActive,
                                                        ]}
                                                    >
                                                        {tab.label}
                                                    </Text>
                                                    {typeof tab.count === 'number' ? (
                                                        <View
                                                            style={[
                                                                styles.pieceTabCount,
                                                                active &&
                                                                    styles.pieceTabCountActive,
                                                            ]}
                                                        >
                                                            <Text
                                                                style={[
                                                                    styles.pieceTabCountText,
                                                                    active &&
                                                                        styles.pieceTabCountTextActive,
                                                                ]}
                                                            >
                                                                {tab.count}
                                                            </Text>
                                                        </View>
                                                    ) : null}
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>
                                ) : (
                                    <View style={styles.pieceTabsWrap}>
                                        {detailTabs.map((tab) => {
                                            const active = effectiveTab === tab.key;
                                            return (
                                                <TouchableOpacity
                                                    key={tab.key}
                                                    style={[
                                                        styles.pieceTabPill,
                                                        active && styles.pieceTabPillActive,
                                                    ]}
                                                    onPress={() => setActiveTab(tab.key)}
                                                    activeOpacity={0.84}
                                                    accessibilityRole="tab"
                                                    accessibilityState={{ selected: active }}
                                                >
                                                    <PortalSalonIcon
                                                        name={tab.icon}
                                                        size={14}
                                                        color={active ? '#DFBD83' : '#8A6A4A'}
                                                        fillAccent="transparent"
                                                    />
                                                    <Text
                                                        style={[
                                                            styles.pieceTabText,
                                                            active && styles.pieceTabTextActive,
                                                        ]}
                                                    >
                                                        {tab.label}
                                                    </Text>
                                                    {typeof tab.count === 'number' ? (
                                                        <View
                                                            style={[
                                                                styles.pieceTabCount,
                                                                active &&
                                                                    styles.pieceTabCountActive,
                                                            ]}
                                                        >
                                                            <Text
                                                                style={[
                                                                    styles.pieceTabCountText,
                                                                    active &&
                                                                        styles.pieceTabCountTextActive,
                                                                ]}
                                                            >
                                                                {tab.count}
                                                            </Text>
                                                        </View>
                                                    ) : null}
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                )}
                            </View>
                        ) : null}

                        {/* Contenido a Ancho Completo según Pestaña Activa */}
                        <View style={styles.fullWidthTabBody}>
                            {effectiveTab === 'overview' && (
                                <>
                                    {/* Stepper de Progreso M03 (Lector P1.2 + Opción A) */}
                                    <CreationProgressStepper
                                        creationStatus={creation.status}
                                        progressState={progressState}
                                        responsive={responsive}
                                        onRetry={loadCreationProgress}
                                    />

                                    {/* Ficha Técnica y Permisos en 2 columnas equilibradas */}
                                    <View
                                        style={[
                                            styles.overviewMetaGrid,
                                            !responsive.isMobile && styles.overviewMetaGridDesktop,
                                        ]}
                                    >
                                        <View
                                            style={[
                                                styles.sideCard,
                                                !responsive.isMobile && styles.sideCardHalf,
                                                { padding: responsive.cardPadding },
                                            ]}
                                        >
                                            <Text style={styles.sectionEyebrow}>
                                                FICHA DE LA CREACIÓN
                                            </Text>
                                            <View style={styles.metaList}>
                                                <View style={styles.metaRow}>
                                                    <Text style={styles.metaLabel}>Categoría</Text>
                                                    <Text style={styles.metaValue}>
                                                        {formatCreationTypeLabel(
                                                            creation.creation_type,
                                                        )}
                                                    </Text>
                                                </View>
                                                {creation.occasion && (
                                                    <View style={styles.metaRow}>
                                                        <Text style={styles.metaLabel}>
                                                            Ocasión
                                                        </Text>
                                                        <Text style={styles.metaValue}>
                                                            {creation.occasion}
                                                        </Text>
                                                    </View>
                                                )}
                                                {creation.garment_type && (
                                                    <View style={styles.metaRow}>
                                                        <Text style={styles.metaLabel}>
                                                            Silueta
                                                        </Text>
                                                        <Text style={styles.metaValue}>
                                                            {formatGarmentTypeLabel(
                                                                creation.garment_type,
                                                            )}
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
                                                    <Text style={styles.metaLabel}>
                                                        Inicio en Dossier
                                                    </Text>
                                                    <Text style={styles.metaValue}>
                                                        {formatBogotaDate(creation.created_at)}
                                                    </Text>
                                                </View>
                                            </View>
                                        </View>

                                        <View
                                            style={[
                                                styles.sideCard,
                                                !responsive.isMobile && styles.sideCardHalf,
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
                                </>
                            )}

                            {effectiveTab === 'moodboard' && creation.can_view_sketches && (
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

                            {effectiveTab === 'fabrics' && creation.can_view_fabrics && (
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

                            {effectiveTab === 'fittings' && (
                                <>
                                    {creation.can_view_fittings && (
                                        <CreationFittingTracker
                                            sessions={creationFittings}
                                            responsive={responsive}
                                            sectionError={fittingsSectionError}
                                            onRetry={reloadDashboard}
                                        />
                                    )}

                                    {hasAppointmentsTabContent && (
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
                                                        ),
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
                                </>
                            )}

                            {effectiveTab === 'financial' && creation.can_view_budget && (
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

                            {effectiveTab === 'interactions' &&
                                (creation.can_approve_sketches ||
                                    creation.can_send_observations) && (
                                    <CreationInteractionPanel
                                        creationId={creation.id}
                                        canApproveSketches={Boolean(creation.can_approve_sketches)}
                                        canSendObservations={Boolean(
                                            creation.can_send_observations,
                                        )}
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
                                                        'backend_unavailable'),
                                        )}
                                        responsive={responsive}
                                        onSubmitted={loadCreationInteractions}
                                    />
                                )}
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
    fullWidthTabBody: {
        width: '100%',
        marginBottom: 8,
    },
    overviewMetaGrid: {
        gap: 16,
    },
    overviewMetaGridDesktop: {
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: 18,
    },
    sideCardHalf: {
        flex: 1,
    },
    pieceTabsContainer: {
        marginBottom: 18,
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#E6D9C8',
    },
    pieceTabsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingRight: 8,
    },
    pieceTabsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    pieceTabPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 999,
        backgroundColor: '#F5EDE2',
        borderWidth: 1,
        borderColor: '#E0D2BE',
    },
    pieceTabPillActive: {
        backgroundColor: '#171411',
        borderColor: '#A78350',
    },
    pieceTabText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#6E5544',
        fontFamily: typography.sans,
    },
    pieceTabTextActive: {
        color: '#F8F2E9',
    },
    pieceTabCount: {
        backgroundColor: '#EAE0D2',
        borderRadius: 999,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    pieceTabCountActive: {
        backgroundColor: '#DFBD83',
    },
    pieceTabCountText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#6E5544',
    },
    pieceTabCountTextActive: {
        color: '#171411',
    },
    heroCard: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.38)',
        borderRadius: 16,
        marginBottom: 20,
        overflow: 'hidden',
        position: 'relative',
    },
    heroBackdropPhoto: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        opacity: 0.32,
    },
    heroBackdropScrim: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(23, 20, 17, 0.72)',
    },
    heroInnerContent: {
        position: 'relative',
        zIndex: 1,
    },
    heroHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 12,
    },
    heroEyebrowBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(223, 189, 131, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.42)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    heroEyebrow: {
        color: '#DFBD83',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
    },
    heroStatusBadge: {
        backgroundColor: 'rgba(248, 242, 233, 0.94)',
        borderWidth: 1,
        borderColor: '#DFBD83',
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 4,
    },
    heroStatusBadgeText: {
        color: '#171411',
        fontSize: 11,
        fontWeight: '700',
    },
    heroTitle: {
        color: '#F8F2E9',
        fontSize: 27,
        fontWeight: '600',
        fontFamily: typography.serif,
        marginBottom: 8,
    },
    heroTitleMobile: {
        fontSize: 22,
    },
    heroDescription: {
        color: '#E6D9C8',
        fontSize: 13.5,
        lineHeight: 21,
    },
    heroDescriptionMuted: {
        color: '#B5A898',
        fontSize: 13,
        lineHeight: 20,
    },
    heroMetaChipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 14,
    },
    heroMetaChip: {
        backgroundColor: 'rgba(248, 242, 233, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.2)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    heroMetaChipText: {
        color: '#E6D9C8',
        fontSize: 11,
        fontWeight: '500',
    },
    heroGoldSummaryChip: {
        backgroundColor: 'rgba(223, 189, 131, 0.18)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.5)',
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 4,
    },
    heroGoldSummaryChipText: {
        color: '#DFBD83',
        fontSize: 11,
        fontWeight: '700',
    },
    heroProgressWrap: {
        marginTop: 16,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: 'rgba(230, 217, 200, 0.16)',
        gap: 6,
    },
    heroProgressHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    heroProgressLabel: {
        color: '#E6D9C8',
        fontSize: 11.5,
        fontWeight: '600',
    },
    heroProgressPct: {
        color: '#DFBD83',
        fontSize: 12,
        fontWeight: '700',
    },
    heroProgressTrack: {
        height: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(248, 242, 233, 0.14)',
        overflow: 'hidden',
    },
    heroProgressFill: {
        height: '100%',
        borderRadius: 999,
        backgroundColor: '#DFBD83',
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
