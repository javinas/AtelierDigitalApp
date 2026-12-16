// ==============================================================================
// ATELIER DIGITAL — MÓDULO 06: BANDEJA TRANSVERSAL DE PRUEBAS Y AJUSTES
// Archivo: src/components/fitting/FittingQueueScreen.tsx
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { Creation, CreationStatus } from '../../types/creation';
import {
    FittingDesignerQueueFilter,
    FittingQueueItem,
    FittingSessionStatus,
} from '../../types/fitting';
import { fetchDesignerFittingQueue } from '../../services/fittingService';
import {
    CREATION_EDITORIAL_IMAGES,
    DEFAULT_CREATION_IMAGE,
} from '../creations/creationsModel';
import {
    ClientAppointmentNotifyModal,
} from '../agenda/ClientAppointmentNotifyModal';
import type { UnifiedAgendaItem } from '../../types/agenda';
import {
    mapFittingSessionToAgendaItem,
} from '../agenda/agendaFormatters';
import {
    FITTING_ROUND_LABELS,
    formatFittingDate,
    getFittingSessionStatusColors,
} from './fittingLabels';
import { fittingStyles } from './fittingStyles';

export interface FittingQueueScreenProps {
    onBack: () => void;
    onOpenCreation?: (creationId: string) => void;
    onOpenCreationCad?: (creationId: string) => void;
    onOpenCreations?: () => void;
}

type QueueViewMode = 'cards' | 'pipeline';

const STATUS_FILTERS: { id: FittingSessionStatus | 'all'; label: string }[] = [
    { id: 'all', label: 'Todas' },
    { id: 'scheduled', label: 'Programadas' },
    { id: 'adjustments_required', label: 'Con Ajustes' },
    { id: 'approved', label: 'Aprobadas' },
    { id: 'completed', label: 'Realizadas' },
];

const TEST_QUEUE_REGEX = /\[(e2e|piloto?|test)/i;

function isTestQueueItem(item: FittingQueueItem): boolean {
    return (
        TEST_QUEUE_REGEX.test(item.creationName) ||
        TEST_QUEUE_REGEX.test(item.clientName)
    );
}

function getClientInitials(name: string): string {
    const clean = name
        .replace(/\[[^\]]*\]/g, '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (clean.length === 0) return 'KC';
    if (clean.length === 1) return clean[0].slice(0, 2).toUpperCase();
    return `${clean[0][0]}${clean[1][0]}`.toUpperCase();
}

function getDaysUntilTarget(targetDate: string | null | undefined, nowMs: number): number | null {
    if (!targetDate) return null;
    const ms = Date.parse(`${targetDate.slice(0, 10)}T12:00:00-05:00`);
    if (Number.isNaN(ms)) return null;
    return Math.ceil((ms - nowMs) / 86_400_000);
}

function resolveGarmentThumb(garmentType?: string | null) {
    const key = (garmentType || 'dress').toLowerCase();
    return CREATION_EDITORIAL_IMAGES[key] || CREATION_EDITORIAL_IMAGES.dress || DEFAULT_CREATION_IMAGE;
}

function buildAgendaItemFromQueue(item: FittingQueueItem): UnifiedAgendaItem | null {
    if (!item.latestSession) return null;
    const validStatus: CreationStatus =
        item.creationStatus === 'draft' ||
            item.creationStatus === 'active' ||
            item.creationStatus === 'fitting' ||
            item.creationStatus === 'approved' ||
            item.creationStatus === 'production' ||
            item.creationStatus === 'completed' ||
            item.creationStatus === 'cancelled'
            ? item.creationStatus
            : 'fitting';

    const syntheticCreation: Creation = {
        id: item.creationId,
        client_id: item.clientId,
        name: item.creationName,
        creation_type: 'bespoke',
        garment_type: item.garmentType || null,
        target_date: item.targetDate || null,
        status: validStatus,
        created_at: item.latestSession.created_at,
        updated_at: item.latestSession.updated_at,
        client: {
            id: item.clientId,
            full_name: item.clientName,
            email: item.clientEmail || null,
            phone: item.clientPhone || null,
            city: null,
            style_preferences: null,
            internal_notes: null,
            status: 'active',
            created_at: item.latestSession.created_at,
            updated_at: item.latestSession.updated_at,
        },
    };
    return mapFittingSessionToAgendaItem(item.latestSession, syntheticCreation);
}

export const FittingQueueScreen: React.FC<FittingQueueScreenProps> = ({
    onBack,
    onOpenCreation,
    onOpenCreationCad,
    onOpenCreations,
}) => {
    const { role, loading: authLoading } = useAuth();
    const { width } = useWindowDimensions();
    const isMobile = width < 720;
    const isTablet = width >= 720 && width < 1140;
    const isWideDesktop = width >= 1140;
    const isAuthorized = role === 'designer' || role === 'admin';

    const [allQueueItems, setAllQueueItems] = useState<FittingQueueItem[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [refreshing, setRefreshing] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [referenceNowMs, setReferenceNowMs] = useState<number>(() => Date.now());

    // Vista y filtros
    const [viewMode, setViewMode] = useState<QueueViewMode>('cards');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<FittingSessionStatus | 'all'>('all');
    const [onlyOpenAdjustments, setOnlyOpenAdjustments] = useState<boolean>(false);
    const [onlyReadyForDelivery, setOnlyReadyForDelivery] = useState<boolean>(false);
    const [requiresCadFilter, setRequiresCadFilter] = useState<boolean>(false);
    const [onlyDelivered, setOnlyDelivered] = useState<boolean>(false);
    const [hideTestItems, setHideTestItems] = useState<boolean>(false);

    // Recordatorio de cita desde bandeja
    const [notifyTarget, setNotifyTarget] = useState<{
        agendaItem: UnifiedAgendaItem;
        clientEmail: string | null;
        clientPhone: string | null;
    } | null>(null);

    const loadQueue = useCallback(async (isRefresh = false) => {
        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        setErrorMessage(null);

        const filter: FittingDesignerQueueFilter = {};
        const { data, error } = await fetchDesignerFittingQueue(filter);
        setReferenceNowMs(Date.now());

        if (error) {
            setErrorMessage(error);
        } else {
            setAllQueueItems(data);
        }

        setLoading(false);
        setRefreshing(false);
    }, []);

    useEffect(() => {
        if (!isAuthorized) return;
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) {
                void loadQueue(false);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [isAuthorized, loadQueue]);

    // Base visible (respetando toggle Ocultar Pruebas para métricas coherentes)
    const baseItems = useMemo(() => {
        if (!hideTestItems) return allQueueItems;
        return allQueueItems.filter((item) => !isTestQueueItem(item));
    }, [allQueueItems, hideTestItems]);

    const metrics = useMemo(() => {
        const total = baseItems.length;
        const withOpenAdj = baseItems.filter((i) => i.openAdjustmentsCount > 0).length;
        const criticalCount = baseItems.reduce((acc, i) => acc + i.criticalAdjustmentsCount, 0);
        const readyDelivery = baseItems.filter((i) => i.isReadyForDelivery && !i.isDelivered).length;
        const deliveredCount = baseItems.filter((i) => i.isDelivered).length;
        const cadPending = baseItems.filter((i) => i.requiresCadRevision).length;
        const byStatus: Record<FittingSessionStatus, number> = {
            scheduled: baseItems.filter((i) => i.latestSessionStatus === 'scheduled').length,
            adjustments_required: baseItems.filter(
                (i) => i.latestSessionStatus === 'adjustments_required'
            ).length,
            approved: baseItems.filter((i) => i.latestSessionStatus === 'approved').length,
            completed: baseItems.filter((i) => i.latestSessionStatus === 'completed').length,
            cancelled: baseItems.filter((i) => i.latestSessionStatus === 'cancelled').length,
        };

        return {
            total,
            withOpenAdj,
            criticalCount,
            readyDelivery,
            deliveredCount,
            cadPending,
            byStatus,
        };
    }, [baseItems]);

    const filteredItems = useMemo(() => {
        const term = searchQuery.trim().toLowerCase();
        return baseItems.filter((item) => {
            if (statusFilter !== 'all' && item.latestSessionStatus !== statusFilter) return false;
            if (onlyOpenAdjustments && item.openAdjustmentsCount === 0) return false;
            if (onlyReadyForDelivery && (!item.isReadyForDelivery || item.isDelivered)) return false;
            if (requiresCadFilter && !item.requiresCadRevision) return false;
            if (onlyDelivered && !item.isDelivered) return false;
            if (!term) return true;
            return (
                item.creationName.toLowerCase().includes(term) ||
                item.clientName.toLowerCase().includes(term)
            );
        });
    }, [
        baseItems,
        searchQuery,
        statusFilter,
        onlyOpenAdjustments,
        onlyReadyForDelivery,
        requiresCadFilter,
        onlyDelivered,
    ]);

    const pipelineColumns = useMemo(() => {
        const scheduledCol: FittingQueueItem[] = [];
        const adjustmentsCol: FittingQueueItem[] = [];
        const readyCol: FittingQueueItem[] = [];
        const deliveredCol: FittingQueueItem[] = [];

        for (const item of filteredItems) {
            if (item.isDelivered) {
                deliveredCol.push(item);
            } else if (item.isReadyForDelivery) {
                readyCol.push(item);
            } else if (
                item.openAdjustmentsCount > 0 ||
                item.latestSessionStatus === 'adjustments_required'
            ) {
                adjustmentsCol.push(item);
            } else {
                scheduledCol.push(item);
            }
        }

        return [
            {
                id: 'scheduled',
                title: '1. Programadas / Inicial',
                accent: '#A78350',
                items: scheduledCol,
            },
            {
                id: 'adjustments',
                title: '2. En Ajustes de Taller',
                accent: '#B3433B',
                items: adjustmentsCol,
            },
            {
                id: 'ready',
                title: '3. Listas para Entrega',
                accent: '#C5A880',
                items: readyCol,
            },
            {
                id: 'delivered',
                title: '4. Entregadas',
                accent: '#255C37',
                items: deliveredCol,
            },
        ];
    }, [filteredItems]);

    const handleClearFilters = () => {
        setSearchQuery('');
        setStatusFilter('all');
        setOnlyOpenAdjustments(false);
        setOnlyReadyForDelivery(false);
        setRequiresCadFilter(false);
        setOnlyDelivered(false);
    };

    const hasActiveFilters = Boolean(
        searchQuery.trim().length > 0 ||
        statusFilter !== 'all' ||
        onlyOpenAdjustments ||
        onlyReadyForDelivery ||
        requiresCadFilter ||
        onlyDelivered
    );

    const handleNavigateToCreation = (creationId: string) => {
        if (onOpenCreation) {
            onOpenCreation(creationId);
        } else {
            router.push({
                pathname: '/(designer)/creations',
                params: {
                    creation_id: creationId,
                    tab: 'fitting',
                    returnTo: '/(designer)/fittings',
                    returnLabel: 'Volver a Pruebas M06',
                },
            });
        }
    };

    const handleNavigateToCad = (creationId: string) => {
        if (onOpenCreationCad) {
            onOpenCreationCad(creationId);
        } else if (onOpenCreation) {
            onOpenCreation(creationId);
        } else {
            router.push({
                pathname: '/(designer)/creations',
                params: {
                    creation_id: creationId,
                    tab: 'patronaje',
                    returnTo: '/(designer)/fittings',
                    returnLabel: 'Volver a Pruebas M06',
                },
            });
        }
    };

    const cardWidth = isWideDesktop ? '32%' : isTablet ? '48.6%' : '100%';

    if (authLoading) {
        return (
            <View style={[fittingStyles.container, local.centerBox]}>
                <ActivityIndicator size="small" color={colors.champagneGold} />
                <Text style={local.loadingText}>Verificando credenciales de taller...</Text>
            </View>
        );
    }

    if (!isAuthorized) {
        return (
            <View style={[fittingStyles.container, local.centerBox]}>
                <View style={local.restrictedCard}>
                    <Text style={local.restrictedBadge}>ACCESO RESTRINGIDO</Text>
                    <Text style={local.restrictedTitle}>Área Exclusiva de Diseñadora</Text>
                    <Text style={local.restrictedText}>
                        La bandeja transversal de pruebas, calce y ceremonial de entrega está reservada para el equipo directivo y técnico del Atelier.
                    </Text>
                    <TouchableOpacity style={fittingStyles.primaryBtn} onPress={onBack}>
                        <Text style={fittingStyles.primaryBtnText}>← Volver al Atelier</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    return (
        <View style={fittingStyles.container}>
            {/* Barra superior fija */}
            <View style={local.topNavBar}>
                <TouchableOpacity
                    style={local.backButton}
                    onPress={onBack}
                    activeOpacity={0.85}
                >
                    <Text style={local.backButtonText}>← Volver al Atelier Diseñadora</Text>
                </TouchableOpacity>

                <View style={local.topActionsGroup}>
                    <TouchableOpacity
                        style={local.refreshButton}
                        onPress={() => loadQueue(true)}
                        disabled={refreshing || loading}
                        activeOpacity={0.85}
                    >
                        {refreshing ? (
                            <ActivityIndicator size="small" color={colors.bronze} />
                        ) : (
                            <Text style={local.refreshButtonText}>↻ Actualizar</Text>
                        )}
                    </TouchableOpacity>

                    {onOpenCreations ? (
                        <TouchableOpacity
                            style={local.creationsLinkButton}
                            onPress={onOpenCreations}
                            activeOpacity={0.85}
                        >
                            <Text style={local.creationsLinkText}>Expedientes de Creación →</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>
            </View>

            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={[local.scrollContent, isMobile && { padding: 14 }]}
                showsVerticalScrollIndicator={true}
            >
                {/* 1. CABECERA EDITORIAL OBSIDIAN M06 */}
                <View style={local.obsidianHero}>
                    <Text style={local.heroEyebrow}>
                        ✦ MÓDULO 06 · PRUEBAS, CALCE & CEREMONIAL DE ENTREGA
                    </Text>
                    <Text style={[local.heroTitle, isMobile && { fontSize: 22 }]}>
                        Bandeja Transversal de Pruebas & Ajustes
                    </Text>
                    <Text style={local.heroSubtitle}>
                        Supervisión en tiempo real de citas de fitting sobre glasilla, alertas milimétricas, sincronización con Patronaje CAD (M02) y ceremonial de entrega final.
                    </Text>

                    {/* 5 KPIs Interactivos */}
                    <View style={local.kpiRow}>
                        <TouchableOpacity
                            style={[
                                local.kpiCard,
                                isMobile && local.kpiCardMobile,
                                !hasActiveFilters && local.kpiCardSelected,
                            ]}
                            onPress={handleClearFilters}
                            activeOpacity={0.85}
                        >
                            <Text style={local.kpiNumber}>{metrics.total}</Text>
                            <Text style={local.kpiLabel}>EN SEGUIMIENTO</Text>
                            <Text style={local.kpiSub}>Toca para ver todas</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                local.kpiCard,
                                isMobile && local.kpiCardMobile,
                                onlyOpenAdjustments && local.kpiCardSelected,
                            ]}
                            onPress={() => {
                                setOnlyOpenAdjustments((prev) => !prev);
                                setOnlyReadyForDelivery(false);
                                setOnlyDelivered(false);
                            }}
                            activeOpacity={0.85}
                        >
                            <Text
                                style={[
                                    local.kpiNumber,
                                    metrics.criticalCount > 0 && { color: '#F39C9C' },
                                ]}
                            >
                                {metrics.withOpenAdj}
                            </Text>
                            <Text style={local.kpiLabel}>CON AJUSTES ABIERTOS</Text>
                            <Text style={local.kpiSub}>
                                {metrics.criticalCount > 0
                                    ? `🚨 ${metrics.criticalCount} crítico(s)`
                                    : 'En proceso en mesa'}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                local.kpiCard,
                                isMobile && local.kpiCardMobile,
                                requiresCadFilter && local.kpiCardSelected,
                            ]}
                            onPress={() => setRequiresCadFilter((prev) => !prev)}
                            activeOpacity={0.85}
                        >
                            <Text style={[local.kpiNumber, { color: '#E6C999' }]}>
                                {metrics.cadPending}
                            </Text>
                            <Text style={local.kpiLabel}>REVISIÓN CAD M02</Text>
                            <Text style={local.kpiSub}>Requieren ajuste patrón</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                local.kpiCard,
                                isMobile && local.kpiCardMobile,
                                onlyReadyForDelivery && local.kpiCardSelected,
                            ]}
                            onPress={() => {
                                setOnlyReadyForDelivery((prev) => !prev);
                                setOnlyOpenAdjustments(false);
                                setOnlyDelivered(false);
                            }}
                            activeOpacity={0.85}
                        >
                            <Text style={[local.kpiNumber, { color: '#C5A880' }]}>
                                {metrics.readyDelivery}
                            </Text>
                            <Text style={local.kpiLabel}>LISTAS PARA ENTREGA</Text>
                            <Text style={local.kpiSub}>0 ajustes pendientes</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                local.kpiCard,
                                isMobile && local.kpiCardMobile,
                                onlyDelivered && local.kpiCardSelected,
                            ]}
                            onPress={() => {
                                setOnlyDelivered((prev) => !prev);
                                setOnlyOpenAdjustments(false);
                                setOnlyReadyForDelivery(false);
                            }}
                            activeOpacity={0.85}
                        >
                            <Text style={[local.kpiNumber, { color: '#9BD6AC' }]}>
                                {metrics.deliveredCount}
                            </Text>
                            <Text style={local.kpiLabel}>ENTREGADAS</Text>
                            <Text style={local.kpiSub}>Acta formal sellada</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* 2. BANNER DE ERROR INLINE */}
                {errorMessage ? (
                    <View style={[fittingStyles.feedbackBanner, fittingStyles.errorBanner]}>
                        <Text style={fittingStyles.errorText}>
                            Error en bandeja de taller: {errorMessage}
                        </Text>
                        <TouchableOpacity onPress={() => setErrorMessage(null)}>
                            <Text style={{ fontWeight: '700', color: colors.error }}>✕</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}

                {/* 3. BARRA DE VISTAS Y FILTROS */}
                <View style={local.filterCard}>
                    <View
                        style={{
                            flexDirection: isMobile ? 'column' : 'row',
                            justifyContent: 'space-between',
                            alignItems: isMobile ? 'stretch' : 'center',
                            gap: 10,
                        }}
                    >
                        <View style={local.searchWrap}>
                            <TextInput
                                style={local.searchInput}
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                                placeholder="Buscar por clienta o nombre de creación..."
                                placeholderTextColor={colors.textMuted}
                            />
                            {searchQuery.length > 0 ? (
                                <TouchableOpacity
                                    style={local.clearSearchBtn}
                                    onPress={() => setSearchQuery('')}
                                >
                                    <Text style={{ fontWeight: '700', color: colors.textSecondary }}>
                                        ✕
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        {/* Conmutador de Vista: Tarjetas vs Pipeline */}
                        <View style={local.viewSwitchRow}>
                            <TouchableOpacity
                                style={[
                                    local.viewSwitchBtn,
                                    viewMode === 'cards' && local.viewSwitchBtnActive,
                                ]}
                                onPress={() => setViewMode('cards')}
                            >
                                <Text
                                    style={[
                                        local.viewSwitchText,
                                        viewMode === 'cards' && local.viewSwitchTextActive,
                                    ]}
                                >
                                    ▤ Tarjetas Visuales
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    local.viewSwitchBtn,
                                    viewMode === 'pipeline' && local.viewSwitchBtnActive,
                                ]}
                                onPress={() => setViewMode('pipeline')}
                            >
                                <Text
                                    style={[
                                        local.viewSwitchText,
                                        viewMode === 'pipeline' && local.viewSwitchTextActive,
                                    ]}
                                >
                                    ▥ Tablero por Etapa
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Filtros de estado con contadores */}
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 8 }}
                    >
                        {STATUS_FILTERS.map((f) => {
                            const isSelected = statusFilter === f.id;
                            const countVal =
                                f.id === 'all' ? metrics.total : metrics.byStatus[f.id] || 0;
                            return (
                                <TouchableOpacity
                                    key={f.id}
                                    style={[local.statusChip, isSelected && local.statusChipActive]}
                                    onPress={() => setStatusFilter(f.id)}
                                >
                                    <Text
                                        style={[
                                            local.statusChipText,
                                            isSelected && local.statusChipTextActive,
                                        ]}
                                    >
                                        {f.label} ({countVal})
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>

                    {/* Toggles de taller y filtro de pruebas */}
                    <View style={local.togglesRow}>
                        <TouchableOpacity
                            style={[local.toggleChip, onlyOpenAdjustments && local.toggleChipActive]}
                            onPress={() => {
                                setOnlyOpenAdjustments((prev) => !prev);
                                setOnlyReadyForDelivery(false);
                                setOnlyDelivered(false);
                            }}
                        >
                            <Text
                                style={[
                                    local.toggleChipText,
                                    onlyOpenAdjustments && local.toggleChipTextActive,
                                ]}
                            >
                                {onlyOpenAdjustments ? '✓ ' : '+ '}Ajustes Abiertos ({metrics.withOpenAdj})
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[local.toggleChip, onlyReadyForDelivery && local.toggleChipGoldActive]}
                            onPress={() => {
                                setOnlyReadyForDelivery((prev) => !prev);
                                setOnlyOpenAdjustments(false);
                                setOnlyDelivered(false);
                            }}
                        >
                            <Text
                                style={[
                                    local.toggleChipText,
                                    onlyReadyForDelivery && local.toggleChipGoldText,
                                ]}
                            >
                                👑 Listas para Entrega ({metrics.readyDelivery})
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                local.toggleChip,
                                onlyDelivered && {
                                    backgroundColor: '#EBF5EE',
                                    borderColor: '#3D6346',
                                },
                            ]}
                            onPress={() => {
                                setOnlyDelivered((prev) => !prev);
                                setOnlyOpenAdjustments(false);
                                setOnlyReadyForDelivery(false);
                            }}
                        >
                            <Text
                                style={[
                                    local.toggleChipText,
                                    onlyDelivered && { color: '#255C37' },
                                ]}
                            >
                                {onlyDelivered ? '✓ ' : ''}👑 Entregadas ({metrics.deliveredCount})
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[local.toggleChip, requiresCadFilter && local.toggleChipCadActive]}
                            onPress={() => setRequiresCadFilter((prev) => !prev)}
                        >
                            <Text
                                style={[
                                    local.toggleChipText,
                                    requiresCadFilter && local.toggleChipCadText,
                                ]}
                            >
                                📐 Revisión CAD ({metrics.cadPending})
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[local.toggleChip, hideTestItems && local.toggleChipActive]}
                            onPress={() => setHideTestItems((prev) => !prev)}
                        >
                            <Text
                                style={[
                                    local.toggleChipText,
                                    hideTestItems && local.toggleChipTextActive,
                                ]}
                            >
                                {hideTestItems ? '✓ Ocultando Pruebas' : 'Ocultar Pruebas (E2E/PILOT)'}
                            </Text>
                        </TouchableOpacity>

                        {hasActiveFilters ? (
                            <TouchableOpacity
                                style={local.clearAllFiltersBtn}
                                onPress={handleClearFilters}
                            >
                                <Text style={local.clearAllFiltersText}>Restablecer Filtros</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                </View>

                {/* 4. CONTENIDO PRINCIPAL */}
                {loading ? (
                    <View style={local.loadingBox}>
                        <ActivityIndicator size="small" color={colors.champagneGold} />
                        <Text style={local.loadingText}>Cargando expediente transversal de calce...</Text>
                    </View>
                ) : filteredItems.length === 0 ? (
                    <View style={local.emptyCard}>
                        <Text style={{ fontSize: 28, marginBottom: 8 }}>✨</Text>
                        <Text style={local.emptyTitle}>Bandeja de Pruebas al Día</Text>
                        <Text style={local.emptyDescription}>
                            {hasActiveFilters
                                ? 'No se encontraron creaciones que coincidan con los filtros actuales.'
                                : 'No hay creaciones activas con sesiones o seguimiento de fitting en este momento.'}
                        </Text>
                        {hasActiveFilters ? (
                            <TouchableOpacity
                                style={[fittingStyles.secondaryBtn, { marginTop: 12 }]}
                                onPress={handleClearFilters}
                            >
                                <Text style={fittingStyles.secondaryBtnText}>Restablecer Filtros</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : viewMode === 'pipeline' ? (
                    /* VISTA TABLERO PIPELINE POR ETAPA */
                    <View
                        style={{
                            flexDirection: isWideDesktop ? 'row' : 'column',
                            gap: 14,
                            alignItems: 'stretch',
                        }}
                    >
                        {pipelineColumns.map((col) => (
                            <View key={col.id} style={local.pipelineCol}>
                                <View style={[local.pipelineHeader, { borderTopColor: col.accent }]}>
                                    <Text style={local.pipelineTitle}>{col.title}</Text>
                                    <View style={local.pipelineCountPill}>
                                        <Text style={local.pipelineCountText}>{col.items.length}</Text>
                                    </View>
                                </View>

                                {col.items.length === 0 ? (
                                    <View style={local.pipelineEmpty}>
                                        <Text style={{ fontSize: 11, color: colors.textMuted }}>
                                            Sin prendas en esta etapa
                                        </Text>
                                    </View>
                                ) : (
                                    <View style={{ gap: 10 }}>
                                        {col.items.map((item) => {
                                            const daysLeft = getDaysUntilTarget(
                                                item.targetDate,
                                                referenceNowMs
                                            );
                                            const initials = getClientInitials(item.clientName);
                                            return (
                                                <TouchableOpacity
                                                    key={item.creationId}
                                                    style={local.pipelineCard}
                                                    onPress={() =>
                                                        handleNavigateToCreation(item.creationId)
                                                    }
                                                    activeOpacity={0.85}
                                                >
                                                    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                                                        <View style={local.avatarMini}>
                                                            <Text style={local.avatarMiniText}>
                                                                {initials}
                                                            </Text>
                                                        </View>
                                                        <View style={{ flex: 1 }}>
                                                            <Text
                                                                style={local.pipelineCardTitle}
                                                                numberOfLines={1}
                                                            >
                                                                {item.creationName}
                                                            </Text>
                                                            <Text
                                                                style={{ fontSize: 11, color: colors.textSecondary }}
                                                                numberOfLines={1}
                                                            >
                                                                {item.clientName}
                                                            </Text>
                                                        </View>
                                                    </View>

                                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                                                        {item.openAdjustmentsCount > 0 ? (
                                                            <View style={local.miniTagWarn}>
                                                                <Text style={{ fontSize: 10, fontWeight: '700', color: '#8A2A2A' }}>
                                                                    {item.openAdjustmentsCount} ajuste(s)
                                                                </Text>
                                                            </View>
                                                        ) : null}
                                                        {item.requiresCadRevision ? (
                                                            <View style={local.miniTagCad}>
                                                                <Text style={{ fontSize: 10, fontWeight: '700', color: '#7D5410' }}>
                                                                    CAD M02
                                                                </Text>
                                                            </View>
                                                        ) : null}
                                                        {daysLeft !== null && !item.isDelivered ? (
                                                            <View style={local.miniTagNeutral}>
                                                                <Text style={{ fontSize: 10, fontWeight: '600', color: daysLeft <= 7 ? colors.error : colors.textSecondary }}>
                                                                    {daysLeft < 0
                                                                        ? `Vencida ${Math.abs(daysLeft)}d`
                                                                        : `Entrega en ${daysLeft}d`}
                                                                </Text>
                                                            </View>
                                                        ) : null}
                                                    </View>

                                                    <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 6 }}>
                                                        {item.scheduledAt
                                                            ? `Cita: ${formatFittingDate(item.scheduledAt)}`
                                                            : 'Sin cita programada'}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                )}
                            </View>
                        ))}
                    </View>
                ) : (
                    /* VISTA TARJETAS EDITORIALES VISUALES */
                    <View style={local.cardsGrid}>
                        {filteredItems.map((item) => {
                            const statusColors = item.latestSessionStatus
                                ? getFittingSessionStatusColors(
                                    item.latestSessionStatus,
                                    null,
                                    item.isDelivered
                                )
                                : {
                                    background: '#F4F1EB',
                                    text: '#6E645A',
                                    border: '#DED5C7',
                                    badgeLabel: 'Sin Sesiones',
                                };

                            const initials = getClientInitials(item.clientName);
                            const daysLeft = getDaysUntilTarget(item.targetDate, referenceNowMs);
                            const agendaForNotify = buildAgendaItemFromQueue(item);
                            const canRemindClient = Boolean(
                                agendaForNotify &&
                                !item.isDelivered &&
                                item.latestSession?.status !== 'cancelled'
                            );

                            // Progreso en 4 hitos
                            const step1Done = (item.totalSessionsCount || 0) > 0;
                            const step2Done =
                                step1Done &&
                                (item.isReadyForDelivery ||
                                    item.isDelivered ||
                                    item.openAdjustmentsCount === 0);
                            const step3Done = item.isReadyForDelivery || item.isDelivered;
                            const step4Done = item.isDelivered;

                            return (
                                <View
                                    key={item.creationId}
                                    style={[
                                        local.itemCard,
                                        { width: cardWidth },
                                        item.isReadyForDelivery &&
                                        !item.isDelivered &&
                                        local.itemCardReadyGold,
                                    ]}
                                >
                                    <View>
                                        {/* Cabecera visual con foto de prenda + avatar clienta */}
                                        <View style={local.cardTopVisual}>
                                            <Image
                                                source={resolveGarmentThumb(item.garmentType)}
                                                style={local.garmentThumb}
                                                resizeMode="cover"
                                            />
                                            <View style={{ flex: 1 }}>
                                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                                                    <View
                                                        style={[
                                                            fittingStyles.badge,
                                                            {
                                                                backgroundColor: statusColors.background,
                                                                borderColor: statusColors.border,
                                                            },
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                fittingStyles.badgeText,
                                                                { color: statusColors.text },
                                                            ]}
                                                        >
                                                            {statusColors.badgeLabel}
                                                        </Text>
                                                    </View>

                                                    {daysLeft !== null && !item.isDelivered ? (
                                                        <View
                                                            style={[
                                                                local.targetBadge,
                                                                daysLeft <= 7 && {
                                                                    backgroundColor: '#FDF2F2',
                                                                    borderColor: '#E7B9B9',
                                                                },
                                                            ]}
                                                        >
                                                            <Text
                                                                style={{
                                                                    fontSize: 10,
                                                                    fontWeight: '700',
                                                                    color:
                                                                        daysLeft <= 7
                                                                            ? colors.error
                                                                            : colors.bronze,
                                                                }}
                                                            >
                                                                {daysLeft < 0
                                                                    ? `⚠ Meta hace ${Math.abs(daysLeft)}d`
                                                                    : daysLeft === 0
                                                                        ? '⚑ Entrega hoy'
                                                                        : `Meta en ${daysLeft}d`}
                                                            </Text>
                                                        </View>
                                                    ) : null}
                                                </View>

                                                <Text style={local.creationName} numberOfLines={2}>
                                                    {item.creationName}
                                                </Text>

                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                                                    <View style={local.avatarMini}>
                                                        <Text style={local.avatarMiniText}>
                                                            {initials}
                                                        </Text>
                                                    </View>
                                                    <Text style={local.clientName} numberOfLines={1}>
                                                        {item.clientName}
                                                    </Text>
                                                </View>
                                            </View>
                                        </View>

                                        {/* Ronda y fecha */}
                                        <View style={local.sessionMetaStrip}>
                                            <Text style={local.roundTagText}>
                                                {item.latestRoundType
                                                    ? FITTING_ROUND_LABELS[item.latestRoundType]
                                                    : 'Sin ronda activa'}
                                                {item.latestSessionNumber
                                                    ? ` · Prueba #${item.latestSessionNumber}`
                                                    : ''}
                                            </Text>
                                            <Text style={local.dateText}>
                                                📅{' '}
                                                {item.scheduledAt
                                                    ? formatFittingDate(item.scheduledAt)
                                                    : 'Por agendar'}
                                            </Text>
                                        </View>

                                        {/* Barra visual de 4 hitos del Ceremonial */}
                                        <View style={local.stepperBox}>
                                            {[
                                                { label: 'Pruebas', done: step1Done },
                                                { label: 'Ajustes', done: step2Done },
                                                { label: 'Calce OK', done: step3Done },
                                                { label: 'Entrega', done: step4Done },
                                            ].map((step, idx) => (
                                                <View key={step.label} style={local.stepItem}>
                                                    <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
                                                        <View
                                                            style={[
                                                                local.stepDot,
                                                                step.done && local.stepDotDone,
                                                            ]}
                                                        >
                                                            <Text
                                                                style={{
                                                                    fontSize: 9,
                                                                    fontWeight: '800',
                                                                    color: step.done ? '#F8F2E9' : colors.textMuted,
                                                                }}
                                                            >
                                                                {step.done ? '✓' : idx + 1}
                                                            </Text>
                                                        </View>
                                                        {idx < 3 ? (
                                                            <View
                                                                style={[
                                                                    local.stepLine,
                                                                    step.done && { backgroundColor: '#A78350' },
                                                                ]}
                                                            />
                                                        ) : null}
                                                    </View>
                                                    <Text
                                                        style={[
                                                            local.stepLabel,
                                                            step.done && { color: colors.atelierBlack, fontWeight: '700' },
                                                        ]}
                                                    >
                                                        {step.label}
                                                    </Text>
                                                </View>
                                            ))}
                                        </View>

                                        {/* Indicadores de taller */}
                                        <View style={local.indicatorsRow}>
                                            {item.openAdjustmentsCount > 0 ? (
                                                <View
                                                    style={[
                                                        local.indicatorBadge,
                                                        item.criticalAdjustmentsCount > 0
                                                            ? local.indicatorCritical
                                                            : local.indicatorWarning,
                                                    ]}
                                                >
                                                    <Text
                                                        style={[
                                                            local.indicatorText,
                                                            {
                                                                color:
                                                                    item.criticalAdjustmentsCount > 0
                                                                        ? colors.error
                                                                        : '#8A5C12',
                                                            },
                                                        ]}
                                                    >
                                                        {item.criticalAdjustmentsCount > 0
                                                            ? `🚨 ${item.openAdjustmentsCount} ajuste(s) (${item.criticalAdjustmentsCount} crítico)`
                                                            : `📐 ${item.openAdjustmentsCount} ajuste(s) abiertos`}
                                                    </Text>
                                                </View>
                                            ) : (
                                                <View style={[local.indicatorBadge, local.indicatorSuccess]}>
                                                    <Text style={[local.indicatorText, { color: '#255C37' }]}>
                                                        ✓ 0 ajustes abiertos
                                                    </Text>
                                                </View>
                                            )}

                                            {item.requiresCadRevision ? (
                                                <TouchableOpacity
                                                    style={[local.indicatorBadge, local.indicatorCad]}
                                                    onPress={() => handleNavigateToCad(item.creationId)}
                                                >
                                                    <Text style={[local.indicatorText, { color: '#7D5410' }]}>
                                                        📐 Revisar CAD M02 →
                                                    </Text>
                                                </TouchableOpacity>
                                            ) : null}
                                        </View>
                                    </View>

                                    {/* Acciones */}
                                    <View style={local.cardFooterActions}>
                                        {canRemindClient && agendaForNotify ? (
                                            <TouchableOpacity
                                                style={local.remindBtn}
                                                onPress={() =>
                                                    setNotifyTarget({
                                                        agendaItem: agendaForNotify,
                                                        clientEmail: item.clientEmail || null,
                                                        clientPhone: item.clientPhone || null,
                                                    })
                                                }
                                            >
                                                <Text style={local.remindBtnText}>✉ Recordar Cita</Text>
                                            </TouchableOpacity>
                                        ) : null}

                                        <TouchableOpacity
                                            style={local.openExpedienteBtn}
                                            onPress={() => handleNavigateToCreation(item.creationId)}
                                        >
                                            <Text style={local.openExpedienteText}>
                                                Abrir Pruebas & Calce →
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            );
                        })}
                    </View>
                )}
            </ScrollView>

            {/* Modal real de Recordatorio de Cita (SMTP + .ics + Google Calendar + WhatsApp) */}
            <ClientAppointmentNotifyModal
                visible={notifyTarget !== null}
                item={notifyTarget?.agendaItem || null}
                initialClientEmail={notifyTarget?.clientEmail || null}
                initialClientPhone={notifyTarget?.clientPhone || null}
                onClose={() => setNotifyTarget(null)}
            />
        </View>
    );
};

const local = StyleSheet.create({
    centerBox: {
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    loadingBox: {
        padding: 40,
        alignItems: 'center',
        gap: 10,
    },
    loadingText: {
        fontSize: 13,
        color: colors.textSecondary,
    },
    restrictedCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 24,
        maxWidth: 460,
        alignItems: 'center',
        gap: 10,
    },
    restrictedBadge: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1,
        color: colors.bronze,
    },
    restrictedTitle: {
        fontFamily: 'serif',
        fontSize: 20,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    restrictedText: {
        fontSize: 13,
        color: colors.textSecondary,
        textAlign: 'center',
        lineHeight: 19,
        marginBottom: 8,
    },
    topNavBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingVertical: 14,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        flexWrap: 'wrap',
        gap: 10,
    },
    backButton: {
        paddingVertical: 6,
    },
    backButtonText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    topActionsGroup: {
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        flexWrap: 'wrap',
    },
    refreshButton: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: colors.sand,
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 8,
    },
    refreshButtonText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.bronze,
    },
    creationsLinkButton: {
        backgroundColor: colors.champagneGold,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
    },
    creationsLinkText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    scrollContent: {
        padding: 24,
        paddingBottom: 56,
        maxWidth: 1340,
        width: '100%',
        alignSelf: 'center',
        gap: 18,
    },
    obsidianHero: {
        backgroundColor: '#171411',
        borderRadius: 18,
        padding: 22,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.45)',
    },
    heroEyebrow: {
        fontSize: 11,
        fontWeight: '700',
        color: '#C5A880',
        letterSpacing: 1.3,
        marginBottom: 6,
    },
    heroTitle: {
        fontFamily: 'serif',
        fontSize: 27,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    heroSubtitle: {
        fontSize: 13,
        color: '#C9BEB0',
        marginTop: 6,
        lineHeight: 20,
        maxWidth: 880,
    },
    kpiRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 18,
    },
    kpiCard: {
        flex: 1,
        minWidth: 145,
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.12)',
        borderRadius: 12,
        padding: 13,
    },
    kpiCardMobile: {
        minWidth: '47%',
    },
    kpiCardSelected: {
        borderColor: '#C5A880',
        backgroundColor: 'rgba(197, 168, 128, 0.16)',
    },
    kpiNumber: {
        fontFamily: 'serif',
        fontSize: 22,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    kpiLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#C5A880',
        letterSpacing: 0.7,
        marginTop: 3,
    },
    kpiSub: {
        fontSize: 11,
        color: '#C9BEB0',
        marginTop: 2,
    },
    filterCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 16,
        gap: 12,
    },
    searchWrap: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 10,
        paddingHorizontal: 12,
    },
    searchInput: {
        flex: 1,
        paddingVertical: 10,
        fontSize: 13,
        color: colors.atelierBlack,
    },
    clearSearchBtn: {
        padding: 6,
    },
    viewSwitchRow: {
        flexDirection: 'row',
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 10,
        padding: 3,
        gap: 4,
    },
    viewSwitchBtn: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
    },
    viewSwitchBtnActive: {
        backgroundColor: '#171411',
    },
    viewSwitchText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    viewSwitchTextActive: {
        color: '#F8F2E9',
    },
    statusChip: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 999,
        paddingHorizontal: 13,
        paddingVertical: 7,
    },
    statusChipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    statusChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    statusChipTextActive: {
        color: '#FAF7F2',
    },
    togglesRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    toggleChip: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 7,
    },
    toggleChipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    toggleChipText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    toggleChipTextActive: {
        color: '#FAF7F2',
    },
    toggleChipGoldActive: {
        backgroundColor: '#F7ECD7',
        borderColor: '#C5A880',
    },
    toggleChipGoldText: {
        color: '#6E5025',
    },
    toggleChipCadActive: {
        backgroundColor: '#FFF5E2',
        borderColor: '#C5A880',
    },
    toggleChipCadText: {
        color: '#8A5C12',
    },
    clearAllFiltersBtn: {
        paddingHorizontal: 10,
        paddingVertical: 7,
    },
    clearAllFiltersText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.bronze,
        textDecorationLine: 'underline',
    },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: colors.sand,
        padding: 32,
        alignItems: 'center',
    },
    emptyTitle: {
        fontFamily: 'serif',
        fontSize: 17,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginBottom: 6,
    },
    emptyDescription: {
        fontSize: 12,
        color: colors.textSecondary,
        textAlign: 'center',
        maxWidth: 420,
    },
    cardsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
        alignItems: 'stretch',
    },
    itemCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 16,
        justifyContent: 'space-between',
        shadowColor: '#171411',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    itemCardReadyGold: {
        borderColor: '#C5A880',
        borderWidth: 1.5,
        backgroundColor: '#FFFDF9',
    },
    cardTopVisual: {
        flexDirection: 'row',
        gap: 12,
        alignItems: 'flex-start',
    },
    garmentThumb: {
        width: 72,
        height: 92,
        borderRadius: 10,
        backgroundColor: '#EFE8DC',
        borderWidth: 1,
        borderColor: colors.sand,
    },
    targetBadge: {
        backgroundColor: '#FAF3E6',
        borderWidth: 1,
        borderColor: '#DEC497',
        borderRadius: 6,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    creationName: {
        fontFamily: 'serif',
        fontSize: 16,
        fontWeight: '700',
        color: colors.atelierBlack,
        lineHeight: 20,
    },
    avatarMini: {
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: '#171411',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarMiniText: {
        fontSize: 9,
        fontWeight: '800',
        color: '#E6C999',
    },
    clientName: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
        flex: 1,
    },
    sessionMetaStrip: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
        backgroundColor: '#FAF8F5',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#EFECE6',
    },
    roundTagText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    dateText: {
        fontSize: 11,
        color: colors.textSecondary,
    },
    stepperBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginTop: 12,
        paddingHorizontal: 2,
    },
    stepItem: {
        flex: 1,
        alignItems: 'flex-start',
    },
    stepDot: {
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: '#EFECE6',
        borderWidth: 1,
        borderColor: '#D6CBB8',
        alignItems: 'center',
        justifyContent: 'center',
    },
    stepDotDone: {
        backgroundColor: '#171411',
        borderColor: '#C5A880',
    },
    stepLine: {
        flex: 1,
        height: 2,
        backgroundColor: '#E8E0D4',
    },
    stepLabel: {
        fontSize: 10,
        color: colors.textMuted,
        marginTop: 4,
    },
    indicatorsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 12,
    },
    indicatorBadge: {
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderWidth: 1,
    },
    indicatorSuccess: {
        backgroundColor: '#EBF5EE',
        borderColor: '#B8DAC3',
    },
    indicatorWarning: {
        backgroundColor: '#FFF8E7',
        borderColor: '#E5CE9A',
    },
    indicatorCritical: {
        backgroundColor: '#FDF2F2',
        borderColor: '#E7B9B9',
    },
    indicatorCad: {
        backgroundColor: '#FAF3E6',
        borderColor: '#D4B686',
    },
    indicatorText: {
        fontSize: 11,
        fontWeight: '700',
    },
    cardFooterActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#F3EFE8',
    },
    remindBtn: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: colors.sand,
        paddingHorizontal: 11,
        paddingVertical: 8,
        borderRadius: 8,
    },
    remindBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.bronze,
    },
    openExpedienteBtn: {
        backgroundColor: '#171411',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
    },
    openExpedienteText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    pipelineCol: {
        flex: 1,
        minWidth: 260,
        backgroundColor: '#FAF8F5',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 12,
        gap: 10,
    },
    pipelineHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 6,
        borderTopWidth: 3,
        paddingBottom: 6,
        borderBottomWidth: 1,
        borderBottomColor: '#EAE1D5',
    },
    pipelineTitle: {
        fontFamily: 'serif',
        fontSize: 14,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    pipelineCountPill: {
        backgroundColor: '#171411',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    pipelineCountText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    pipelineEmpty: {
        padding: 16,
        alignItems: 'center',
        borderRadius: 10,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#DFD6C7',
    },
    pipelineCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 12,
    },
    pipelineCardTitle: {
        fontFamily: 'serif',
        fontSize: 14,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    miniTagWarn: {
        backgroundColor: '#FDF2F2',
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    miniTagCad: {
        backgroundColor: '#FAF3E6',
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    miniTagNeutral: {
        backgroundColor: '#F4F1EB',
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
});
