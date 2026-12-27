// ==============================================================================
// ATELIER DIGITAL — MÓDULO 07: BANDEJA TRANSVERSAL DE FINANZAS & COSTOS
// Archivo: src/components/commercial/FinancialStudioScreen.tsx
// ==============================================================================
// Tablero transversal de taller By Katherine Carroll para supervisar recaudos,
// carteras por cobrar, egresos operativos y rentabilidad bimoneda (COP/USD)
// sin conversiones retroactivas ficticias. M05 opcional y no destructivo.
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import {
    AtelierFinancialCreationItem,
    AtelierFinancialMovementPoint,
    AtelierFinancialOverview,
    CommercialCurrency,
} from '../../types/commercial';
import {
    fetchAtelierFinancialCreationsM07,
    fetchAtelierFinancialMovementsM07,
    fetchAtelierFinancialOverviewM07,
} from '../../services/commercialService';
import { FinancialAnalyticsDeck } from './FinancialAnalyticsDeck';
import {
    exportAccountingExcelWorkbook,
    exportMovementsCsvUtf8Bom,
    exportReceivablesCsvUtf8Bom,
    groupCreationsByClient,
    isTestOrDemoFinancialItem,
    openPrintableAccountingReportA4,
} from '../../utils/financialExports';
import {
    extractAvailableYears,
    filterMovementsForScope,
    FinancialCompareMode,
    FinancialGranularity,
    FinancialPeriodPreset,
    resolveFinancialPeriodRange,
} from '../../utils/financialAnalyticsEngine';
import { generateCollectionMessageWithAi } from '../../services/atelierAiCopilotService';
import { CollectionAiResult } from '../../utils/atelierAiCopilotHelpers';

export interface FinancialStudioScreenProps {
    onBack: () => void;
    onOpenCreation?: (creationId: string) => void;
    onOpenCreations?: () => void;
    backLabel?: string;
    creationsButtonLabel?: string;
    roleLabel?: string;
    onSignOut?: () => void;
}

type PaymentStatusFilter = 'all' | 'pending' | 'cleared';
type CurrencyFilter = 'all' | 'COP' | 'USD';
type LedgerViewMode = 'grouped' | 'table' | 'cards';

export const FinancialStudioScreen: React.FC<FinancialStudioScreenProps> = ({
    onBack,
    onOpenCreation,
    onOpenCreations,
    backLabel = '← Volver al Atelier',
    creationsButtonLabel = 'Expedientes de Creación →',
    roleLabel,
    onSignOut,
}) => {
    const { role, loading: authLoading } = useAuth();
    const { width } = useWindowDimensions();
    const isTablet = width >= 720 && width < 1040;
    const isDesktop = width >= 1040;

    const [overview, setOverview] = useState<AtelierFinancialOverview | null>(null);
    const [creations, setCreations] = useState<AtelierFinancialCreationItem[]>([]);
    const [movements, setMovements] = useState<AtelierFinancialMovementPoint[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [refreshing, setRefreshing] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [exportFeedback, setExportFeedback] = useState<string | null>(null);
    const [aiFinBusy, setAiFinBusy] = useState(false);
    const [aiFinError, setAiFinError] = useState<string | null>(null);
    const [aiFinResult, setAiFinResult] = useState<CollectionAiResult | null>(null);
    const [copiedFinWa, setCopiedFinWa] = useState(false);

    // Controles de Mostrar / Ocultar y Modo de Vista Contable
    const [showAnalyticsDeck, setShowAnalyticsDeck] = useState<boolean>(true);
    const [showLedgerSection, setShowLedgerSection] = useState<boolean>(true);
    const [hideTestAndDemo, setHideTestAndDemo] = useState<boolean>(true);
    const [hideZeroQuoted, setHideZeroQuoted] = useState<boolean>(false);
    const [viewMode, setViewMode] = useState<LedgerViewMode>('grouped');
    const [expandedClients, setExpandedClients] = useState<Record<string, boolean>>({});

    // Filtros
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<PaymentStatusFilter>('all');
    const [currencyFilter, setCurrencyFilter] = useState<CurrencyFilter>('all');

    // Filtros temporales, años, granularidad y comparaciones FP&A
    const currentYearNow = new Date().getFullYear();
    const [periodPreset, setPeriodPreset] = useState<FinancialPeriodPreset>('all_history');
    const [selectedYear, setSelectedYear] = useState<number>(currentYearNow);
    const [customStartDate, setCustomStartDate] = useState<string>(`${currentYearNow}-01-01`);
    const [customEndDate, setCustomEndDate] = useState<string>('');
    const [granularity, setGranularity] = useState<FinancialGranularity>('auto');
    const [compareMode, setCompareMode] = useState<FinancialCompareMode>('none');
    const [compareYearA, setCompareYearA] = useState<number>(currentYearNow);
    const [compareYearB, setCompareYearB] = useState<number>(currentYearNow - 1);
    const [activeAnalyticsCurrency, setActiveAnalyticsCurrency] = useState<CommercialCurrency>('COP');

    // Carga de datos
    const loadFinancialData = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setErrorMessage(null);

        try {
            const [overviewRes, creationsRes, movementsRes] = await Promise.all([
                fetchAtelierFinancialOverviewM07(),
                fetchAtelierFinancialCreationsM07(),
                fetchAtelierFinancialMovementsM07('all'),
            ]);

            if (overviewRes.error) {
                setErrorMessage(overviewRes.error);
            } else {
                setOverview(overviewRes.data);
            }

            if (creationsRes.error) {
                setErrorMessage((prev) => (prev ? `${prev} | ${creationsRes.error}` : creationsRes.error));
            } else {
                setCreations(creationsRes.data || []);
            }

            if (!movementsRes.error) {
                setMovements(movementsRes.data || []);
            }
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Error al cargar finanzas del atelier';
            setErrorMessage(msg);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) {
                void loadFinancialData();
            }
        });
        return () => {
            cancelled = true;
        };
    }, [loadFinancialData]);

    // Contadores de higiene contable
    const testAndDemoCount = useMemo(
        () => creations.filter((item) => isTestOrDemoFinancialItem(item)).length,
        [creations]
    );

    const baseVisibleCreations = useMemo(
        () => (hideTestAndDemo ? creations.filter((item) => !isTestOrDemoFinancialItem(item)) : creations),
        [creations, hideTestAndDemo]
    );

    const allowedCreationIds = useMemo(
        () => (hideTestAndDemo ? new Set(baseVisibleCreations.map((c) => c.id)) : null),
        [baseVisibleCreations, hideTestAndDemo]
    );

    const allCleanMovements = useMemo(
        () => filterMovementsForScope(movements, allowedCreationIds),
        [movements, allowedCreationIds]
    );

    const availableYears = useMemo(
        () => extractAvailableYears(allCleanMovements, baseVisibleCreations),
        [allCleanMovements, baseVisibleCreations]
    );

    const resolvedPeriod = useMemo(
        () =>
            resolveFinancialPeriodRange({
                preset: periodPreset,
                selectedYear,
                customStartDate,
                customEndDate,
                granularity,
                compareMode,
                movements: allCleanMovements,
                creations: baseVisibleCreations,
            }),
        [
            periodPreset,
            selectedYear,
            customStartDate,
            customEndDate,
            granularity,
            compareMode,
            allCleanMovements,
            baseVisibleCreations,
        ]
    );

    const periodMovements = useMemo(
        () =>
            filterMovementsForScope(
                allCleanMovements,
                null,
                resolvedPeriod.startDate,
                resolvedPeriod.endDate
            ),
        [allCleanMovements, resolvedPeriod.startDate, resolvedPeriod.endDate]
    );

    const compareMovements = useMemo(() => {
        if (!resolvedPeriod.compareStartDate || !resolvedPeriod.compareEndDate) return null;
        return filterMovementsForScope(
            allCleanMovements,
            null,
            resolvedPeriod.compareStartDate,
            resolvedPeriod.compareEndDate
        );
    }, [allCleanMovements, resolvedPeriod.compareStartDate, resolvedPeriod.compareEndDate]);

    const zeroQuotedCount = useMemo(
        () =>
            baseVisibleCreations.filter(
                (item) => item.quoted_total <= 0 && item.advance_paid <= 0 && item.balance_pending <= 0
            ).length,
        [baseVisibleCreations]
    );

    // Filtrado reactivo de creaciones
    const filteredCreations = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        return baseVisibleCreations.filter((item) => {
            if (
                hideZeroQuoted &&
                item.quoted_total <= 0 &&
                item.advance_paid <= 0 &&
                item.balance_pending <= 0
            ) {
                return false;
            }

            // Filtro por texto
            if (query) {
                const matchName = item.name.toLowerCase().includes(query);
                const matchClient = item.client_name.toLowerCase().includes(query);
                const matchCode = item.creation_code?.toLowerCase().includes(query);
                const matchQuote = item.quote_number?.toLowerCase().includes(query);
                if (!matchName && !matchClient && !matchCode && !matchQuote) {
                    return false;
                }
            }

            // Filtro por estado de pago
            if (statusFilter === 'pending') {
                if (item.payment_status === 'paid_in_full') return false;
            } else if (statusFilter === 'cleared') {
                if (item.payment_status !== 'paid_in_full') return false;
            }

            // Filtro por divisa
            if (currencyFilter !== 'all') {
                if (item.contract_currency !== currencyFilter) return false;
            }

            return true;
        });
    }, [baseVisibleCreations, hideZeroQuoted, searchQuery, statusFilter, currencyFilter]);

    // Agrupación por Clienta / Tercero Contable
    const groupedByClient = useMemo(
        () => groupCreationsByClient(filteredCreations),
        [filteredCreations]
    );

    // Resumen dinámico de los registros filtrados (bimoneda independiente)
    const filteredTotals = useMemo(() => {
        let quotedCop = 0;
        let paidCop = 0;
        let pendingCop = 0;
        let quotedUsd = 0;
        let paidUsd = 0;
        let pendingUsd = 0;

        for (const c of filteredCreations) {
            if (c.contract_currency === 'USD') {
                quotedUsd += c.quoted_total;
                paidUsd += c.advance_paid;
                pendingUsd += Math.max(0, c.balance_pending);
            } else {
                quotedCop += c.quoted_total;
                paidCop += c.advance_paid;
                pendingCop += Math.max(0, c.balance_pending);
            }
        }
        return { quotedCop, paidCop, pendingCop, quotedUsd, paidUsd, pendingUsd };
    }, [filteredCreations]);

    const filterSummaryLabel = useMemo(() => {
        const parts: string[] = [];
        parts.push(`Período: ${resolvedPeriod.label}`);
        if (resolvedPeriod.compareLabel) parts.push(`vs ${resolvedPeriod.compareLabel}`);
        parts.push(hideTestAndDemo ? 'Sin pruebas/demo' : 'Incluye pruebas/demo');
        if (hideZeroQuoted) parts.push('Solo con cotización/saldo');
        if (statusFilter === 'pending') parts.push('Pendientes de cobro');
        else if (statusFilter === 'cleared') parts.push('Paz y salvo');
        if (currencyFilter !== 'all') parts.push(`Moneda ${currencyFilter}`);
        if (searchQuery.trim()) parts.push(`Búsqueda: "${searchQuery.trim()}"`);
        return parts.join(' · ');
    }, [resolvedPeriod.label, resolvedPeriod.compareLabel, hideTestAndDemo, hideZeroQuoted, statusFilter, currencyFilter, searchQuery]);

    const toggleClientGroup = (key: string) => {
        setExpandedClients((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const handleExpandCollapseAll = (expand: boolean) => {
        if (!expand) {
            setExpandedClients({});
            return;
        }
        const next: Record<string, boolean> = {};
        for (const g of groupedByClient) {
            next[g.key] = true;
        }
        setExpandedClients(next);
    };

    const handleExportAction = (kind: 'xlsx' | 'csv_receivables' | 'csv_movements' | 'pdf_a4') => {
        setErrorMessage(null);
        setExportFeedback(null);
        try {
            if (kind === 'xlsx') {
                const { filename } = exportAccountingExcelWorkbook({
                    overview,
                    creations: filteredCreations,
                    movements: periodMovements,
                    filterSummary: filterSummaryLabel,
                });
                setExportFeedback(
                    `Libro Excel contable (4 hojas) descargado: ${filename} (${filteredCreations.length} prendas · ${periodMovements.length} movimientos en ${resolvedPeriod.label}).`
                );
            } else if (kind === 'csv_receivables') {
                const { filename } = exportReceivablesCsvUtf8Bom(filteredCreations);
                setExportFeedback(
                    `CSV Cartera UTF-8 BOM (compatible Siigo/Alegra/Excel) descargado: ${filename} (${filteredCreations.length} registros).`
                );
            } else if (kind === 'csv_movements') {
                const { filename } = exportMovementsCsvUtf8Bom(periodMovements, creations);
                setExportFeedback(
                    `CSV Libro de Movimientos (${resolvedPeriod.label}) descargado: ${filename} (${periodMovements.length} movimientos).`
                );
            } else {
                openPrintableAccountingReportA4({
                    overview,
                    creations: filteredCreations,
                    movements: periodMovements,
                    filterSummary: filterSummaryLabel,
                });
                setExportFeedback(
                    'Reporte Contable A4 abierto en nueva pestaña. Usa "Imprimir / Guardar PDF A4" para entregar a contabilidad.'
                );
            }
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'No fue posible generar la exportación contable.';
            setErrorMessage(msg);
        }
    };

    // Formateadores monetarios independientes (cero mezclas COP/USD)
    const formatMoney = (amount: number, curr: CommercialCurrency = 'COP') => {
        const rounded = Math.round(Number(amount) || 0);
        if (curr === 'USD') {
            return `$${rounded.toLocaleString('en-US')} USD`;
        }
        return `$${rounded.toLocaleString('es-CO')} COP`;
    };

    // Formateador de fechas
    const formatDate = (isoString?: string | null) => {
        if (!isoString) return '—';
        try {
            const date = new Date(isoString);
            return date.toLocaleDateString('es-CO', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
            });
        } catch {
            return isoString.slice(0, 10);
        }
    };

    // Guarda de autorización
    if (authLoading) {
        return (
            <View style={localStyles.centeredState}>
                <ActivityIndicator size="large" color={colors.champagneGold} />
                <Text style={localStyles.stateText}>Verificando credenciales de atelier...</Text>
            </View>
        );
    }

    if (role !== 'designer' && role !== 'admin') {
        return (
            <View style={localStyles.centeredState}>
                <Text style={localStyles.deniedTitle}>Acceso Exclusivo de Taller</Text>
                <Text style={localStyles.deniedSubtitle}>
                    La gestión de finanzas, costos y recaudos está reservada para Katherine Carroll y dirección de taller.
                </Text>
                <TouchableOpacity style={localStyles.backPrimaryBtn} onPress={onBack}>
                    <Text style={localStyles.backPrimaryBtnText}>← Volver al Portal</Text>
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <ScrollView style={localStyles.screenScroll} contentContainerStyle={localStyles.screenContent}>
            {/* 1. CABECERA EDITORIAL */}
            <View style={localStyles.headerWrapper}>
                <View style={localStyles.headerTopRow}>
                    <TouchableOpacity
                        style={localStyles.backLinkBtn}
                        onPress={onBack}
                        activeOpacity={0.85}
                        accessibilityLabel={backLabel}
                    >
                        <Text style={localStyles.backLinkText}>{backLabel}</Text>
                    </TouchableOpacity>

                    <View style={localStyles.topActionsGroup}>
                        <TouchableOpacity
                            style={localStyles.refreshBtn}
                            onPress={() => loadFinancialData(true)}
                            disabled={refreshing || loading}
                            activeOpacity={0.85}
                            accessibilityLabel="Actualizar finanzas"
                        >
                            {refreshing ? (
                                <ActivityIndicator size="small" color={colors.champagneGold} />
                            ) : (
                                <Text style={localStyles.refreshBtnText}>↻ Actualizar</Text>
                            )}
                        </TouchableOpacity>

                        {onOpenCreations && (
                            <TouchableOpacity
                                style={localStyles.creationsLinkBtn}
                                onPress={onOpenCreations}
                                activeOpacity={0.85}
                                accessibilityLabel={creationsButtonLabel}
                            >
                                <Text style={localStyles.creationsLinkText}>{creationsButtonLabel}</Text>
                            </TouchableOpacity>
                        )}

                        {roleLabel ? (
                            <View style={localStyles.roleBadgePill}>
                                <Text style={localStyles.roleBadgeText}>{roleLabel}</Text>
                            </View>
                        ) : null}

                        {onSignOut ? (
                            <TouchableOpacity
                                style={localStyles.signOutBtn}
                                onPress={onSignOut}
                                activeOpacity={0.85}
                                accessibilityLabel="Cerrar sesión"
                            >
                                <Text style={localStyles.signOutBtnText}>⎋ Cerrar Sesión</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                </View>

                <View style={localStyles.titleSection}>
                    <View style={localStyles.eyebrowRow}>
                        <Text style={localStyles.eyebrowStar}>✦</Text>
                        <Text style={localStyles.eyebrowText}>MÓDULO 07 · COSTOS & FINANZAS DEL ATELIER</Text>
                    </View>
                    <Text style={localStyles.screenTitle}>Bandeja de Finanzas & Costos</Text>
                    <Text style={localStyles.screenSubtitle}>
                        Supervisión ejecutiva de recaudos del mes, carteras por cobrar, egresos operativos de taller y rentabilidad bimoneda sin conversiones forzadas.
                    </Text>
                </View>
            </View>

            {/* 2. BANNERS INLINE (Cero Alert.alert) */}
            {errorMessage && (
                <View style={localStyles.errorBanner}>
                    <Text style={localStyles.errorBannerText}>{errorMessage}</Text>
                    <TouchableOpacity onPress={() => setErrorMessage(null)}>
                        <Text style={localStyles.dismissBannerText}>✕</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* 3. KPIS CONSOLIDADOS DEL ATELIER (Consumo get_atelier_financial_overview_m07) */}
            <View
                style={[
                    localStyles.kpiGrid,
                    isDesktop ? localStyles.kpiGridDesktop : isTablet ? localStyles.kpiGridTablet : localStyles.kpiGridMobile,
                ]}
            >
                {/* KPI 1: Recaudos del Mes */}
                <View style={localStyles.kpiCard}>
                    <Text style={localStyles.kpiLabel}>RECAUDOS DEL MES</Text>
                    <Text style={localStyles.kpiPrimaryNumber}>
                        {formatMoney(overview?.total_revenue_month_cop || 0, 'COP')}
                    </Text>
                    {Number(overview?.total_revenue_month_usd || 0) > 0 && (
                        <Text style={localStyles.kpiSecondaryNumber}>
                            + {formatMoney(overview?.total_revenue_month_usd || 0, 'USD')}
                        </Text>
                    )}
                    <Text style={localStyles.kpiSub}>Anticipos y abonos netos</Text>
                </View>

                {/* KPI 2: Cartera por Cobrar */}
                <View style={[localStyles.kpiCard, localStyles.kpiCardHighlight]}>
                    <Text style={[localStyles.kpiLabel, { color: '#8A6A4A' }]}>CARTERA POR COBRAR</Text>
                    <Text style={[localStyles.kpiPrimaryNumber, { color: '#A78350' }]}>
                        {formatMoney(overview?.total_pending_receivables_cop || 0, 'COP')}
                    </Text>
                    {Number(overview?.total_pending_receivables_usd || 0) > 0 && (
                        <Text style={[localStyles.kpiSecondaryNumber, { color: '#A78350' }]}>
                            + {formatMoney(overview?.total_pending_receivables_usd || 0, 'USD')}
                        </Text>
                    )}
                    <Text style={localStyles.kpiSub}>Saldos sobre cotizaciones activas</Text>
                </View>

                {/* KPI 3: Egresos del Mes */}
                <View style={localStyles.kpiCard}>
                    <Text style={localStyles.kpiLabel}>EGRESOS DEL MES</Text>
                    <Text style={localStyles.kpiPrimaryNumber}>
                        {formatMoney(overview?.total_expenses_month_cop || 0, 'COP')}
                    </Text>
                    {Number(overview?.total_expenses_month_usd || 0) > 0 && (
                        <Text style={localStyles.kpiSecondaryNumber}>
                            + {formatMoney(overview?.total_expenses_month_usd || 0, 'USD')}
                        </Text>
                    )}
                    <Text style={localStyles.kpiSub}>Insumos, telas y taller (M05/M07)</Text>
                </View>

                {/* KPI 4: Estado de Prendas */}
                <View style={localStyles.kpiCard}>
                    <Text style={localStyles.kpiLabel}>PRENDAS EN TALLER</Text>
                    <Text style={localStyles.kpiPrimaryNumber}>
                        {overview?.active_creations_count ?? creations.length} activas
                    </Text>
                    <View style={localStyles.breakdownRow}>
                        <Text style={localStyles.breakdownBadgePaz}>
                            ✓ {overview?.paid_in_full_creations_count ?? 0} al día
                        </Text>
                        <Text style={localStyles.breakdownBadgeAbono}>
                            ◐ {overview?.partially_paid_creations_count ?? 0} anticipo
                        </Text>
                        <Text style={localStyles.breakdownBadgeSin}>
                            ○ {overview?.unpaid_creations_count ?? 0} sin pago
                        </Text>
                    </View>
                    <Text style={localStyles.kpiSub}>Distribución de recaudo</Text>
                </View>
            </View>

            {/* 3A-AI. COPILOTO IA M07 · PULSO DE CARTERA & RECORDATORIO CORDIAL (SIN PII) */}
            <View
                style={{
                    backgroundColor: '#171411',
                    borderWidth: 1,
                    borderColor: 'rgba(200, 168, 112, 0.5)',
                    borderRadius: 12,
                    padding: 14,
                    marginBottom: 14,
                    gap: 8,
                }}
            >
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flex: 1, minWidth: 200 }}>
                        <Text style={{ color: '#DFBD83', fontSize: 9.5, fontWeight: '800', letterSpacing: 1.2 }}>
                            ✦ M07 · PULSO FINANCIERO & RECORDATORIO CORDIAL · GEMINI IA
                        </Text>
                        <Text style={{ color: '#FAF6EE', fontSize: 14.5, fontWeight: '700', marginTop: 1 }}>
                            {aiFinResult ? 'Análisis y mensaje cordial listos' : 'Resumen de cartera y borrador diplomático de cobro'}
                        </Text>
                        <Text style={{ color: '#C7BBA9', fontSize: 11 }}>
                            Solo usa totales agregados (cero nombres ni datos personales de clientas).
                        </Text>
                    </View>
                    <TouchableOpacity
                        style={{
                            backgroundColor: '#DFBD83',
                            borderRadius: 8,
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            opacity: aiFinBusy ? 0.6 : 1,
                        }}
                        disabled={aiFinBusy}
                        onPress={async () => {
                            setAiFinBusy(true);
                            setAiFinError(null);
                            const res = await generateCollectionMessageWithAi({
                                metrics: {
                                    revenueMonthCop: overview?.total_revenue_month_cop || 0,
                                    revenueMonthUsd: overview?.total_revenue_month_usd || 0,
                                    pendingReceivablesCop: overview?.total_pending_receivables_cop || 0,
                                    pendingReceivablesUsd: overview?.total_pending_receivables_usd || 0,
                                    expensesMonthCop: overview?.total_expenses_month_cop || 0,
                                    activeCreationsCount: overview?.active_creations_count ?? creations.length,
                                },
                            });
                            setAiFinBusy(false);
                            if (!res.ok || !res.data) {
                                setAiFinError(res.error || 'No se pudo generar el mensaje cordial.');
                                return;
                            }
                            setAiFinResult(res.data);
                            setCopiedFinWa(false);
                        }}
                    >
                        {aiFinBusy ? (
                            <ActivityIndicator size="small" color="#171411" />
                        ) : (
                            <Text style={{ color: '#171411', fontSize: 12, fontWeight: '800' }}>
                                {aiFinResult ? '↻ Regenerar' : '✨ Analizar y redactar'}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>

                {aiFinError ? (
                    <Text style={{ color: '#F6A5A5', fontSize: 11.5, fontWeight: '600' }}>⚠ {aiFinError}</Text>
                ) : null}

                {aiFinResult ? (
                    <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(200,168,112,0.25)', paddingTop: 8, gap: 6 }}>
                        {aiFinResult.summary ? (
                            <Text style={{ color: '#EFE5D5', fontSize: 12 }}>{aiFinResult.summary}</Text>
                        ) : null}
                        {aiFinResult.whatsapp_reminder ? (
                            <View style={{ backgroundColor: '#241F1A', borderRadius: 8, padding: 10, gap: 6 }}>
                                <Text style={{ color: '#DFBD83', fontSize: 10, fontWeight: '800' }}>
                                    BORRADOR CORDIAL PARA WHATSAPP
                                </Text>
                                <Text style={{ color: '#F3DFB6', fontSize: 12, fontStyle: 'italic' }}>
                                    “{aiFinResult.whatsapp_reminder}”
                                </Text>
                                {typeof navigator !== 'undefined' && navigator.clipboard ? (
                                    <TouchableOpacity
                                        style={{ alignSelf: 'flex-start', borderWidth: 1, borderColor: '#C8A870', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 }}
                                        onPress={() => {
                                            void navigator.clipboard.writeText(aiFinResult.whatsapp_reminder);
                                            setCopiedFinWa(true);
                                        }}
                                    >
                                        <Text style={{ color: '#F3DFB6', fontSize: 11, fontWeight: '700' }}>
                                            {copiedFinWa ? '✓ Recordatorio copiado' : 'Copiar recordatorio WhatsApp'}
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        ) : null}
                    </View>
                ) : null}
            </View>

            {/* 3A-BIS. BARRA GLOBAL DE FECHAS, AÑOS, GRANULARIDAD Y COMPARACIÓN */}
            <View style={localStyles.temporalFilterCard}>
                <View style={localStyles.temporalHeaderRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={localStyles.barMicroLabel}>
                            HORIZONTE HISTÓRICO & FILTROS TEMPORALES
                        </Text>
                        <Text style={localStyles.temporalRangeSubtitle}>
                            Mostrando: <Text style={{ fontWeight: '800', color: '#171411' }}>{resolvedPeriod.label}</Text>{' '}
                            ({resolvedPeriod.startDate} → {resolvedPeriod.endDate})
                        </Text>
                    </View>
                </View>

                <View style={localStyles.temporalGroupBlock}>
                    <Text style={localStyles.temporalGroupLabel}>PERÍODOS RÁPIDOS</Text>
                    <View style={localStyles.barButtonsRow}>
                        {(
                            [
                                { id: 'all_history', label: 'Toda la historia' },
                                { id: 'ytd', label: 'Año actual (YTD)' },
                                { id: 'last_year', label: 'Año anterior' },
                                { id: 'this_quarter', label: 'Trimestre actual' },
                                { id: 'last_90d', label: 'Últimos 90 días' },
                                { id: 'this_month', label: 'Este mes' },
                                { id: 'last_month', label: 'Mes anterior' },
                                { id: 'custom', label: 'Rango personalizado' },
                            ] as const
                        ).map((presetOpt) => {
                            const active = periodPreset === presetOpt.id;
                            return (
                                <TouchableOpacity
                                    key={presetOpt.id}
                                    onPress={() => setPeriodPreset(presetOpt.id)}
                                    style={[
                                        localStyles.temporalChip,
                                        active && localStyles.temporalChipActive,
                                    ]}
                                    activeOpacity={0.85}
                                >
                                    <Text
                                        style={[
                                            localStyles.temporalChipText,
                                            active && localStyles.temporalChipTextActive,
                                        ]}
                                    >
                                        {presetOpt.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                {availableYears.length > 0 ? (
                    <View style={localStyles.temporalGroupBlock}>
                        <Text style={localStyles.temporalGroupLabel}>FILTRAR POR AÑO</Text>
                        <View style={localStyles.barButtonsRow}>
                            {availableYears.map((yr) => {
                                const active =
                                    periodPreset === 'specific_year' && selectedYear === yr;
                                return (
                                    <TouchableOpacity
                                        key={`yr-${yr}`}
                                        onPress={() => {
                                            setSelectedYear(yr);
                                            setPeriodPreset('specific_year');
                                        }}
                                        style={[
                                            localStyles.temporalChip,
                                            active && localStyles.temporalChipGoldActive,
                                        ]}
                                        activeOpacity={0.85}
                                    >
                                        <Text
                                            style={[
                                                localStyles.temporalChipText,
                                                active && localStyles.temporalChipGoldText,
                                            ]}
                                        >
                                            {yr}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                ) : null}

                {periodPreset === 'custom' ? (
                    <View style={localStyles.customDatesRow}>
                        <View style={localStyles.customDateField}>
                            <Text style={localStyles.temporalGroupLabel}>DESDE (AAAA-MM-DD)</Text>
                            <TextInput
                                value={customStartDate}
                                onChangeText={setCustomStartDate}
                                placeholder="2025-01-01"
                                placeholderTextColor="#9A9086"
                                style={localStyles.customDateInput}
                            />
                        </View>
                        <View style={localStyles.customDateField}>
                            <Text style={localStyles.temporalGroupLabel}>HASTA (AAAA-MM-DD)</Text>
                            <TextInput
                                value={customEndDate || resolvedPeriod.endDate}
                                onChangeText={setCustomEndDate}
                                placeholder={resolvedPeriod.endDate}
                                placeholderTextColor="#9A9086"
                                style={localStyles.customDateInput}
                            />
                        </View>
                    </View>
                ) : null}

                <View style={localStyles.temporalSplitRow}>
                    <View style={localStyles.temporalSplitCol}>
                        <Text style={localStyles.temporalGroupLabel}>GRANULARIDAD DE GRÁFICA</Text>
                        <View style={localStyles.barButtonsRow}>
                            {(
                                [
                                    { id: 'auto', label: 'Auto' },
                                    { id: 'day', label: 'Diario' },
                                    { id: 'month', label: 'Mensual' },
                                    { id: 'quarter', label: 'Trimestral' },
                                    { id: 'year', label: 'Anual' },
                                ] as const
                            ).map((gOpt) => {
                                const active = granularity === gOpt.id;
                                return (
                                    <TouchableOpacity
                                        key={gOpt.id}
                                        onPress={() => setGranularity(gOpt.id)}
                                        style={[
                                            localStyles.temporalChip,
                                            active && localStyles.temporalChipActive,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                localStyles.temporalChipText,
                                                active && localStyles.temporalChipTextActive,
                                            ]}
                                        >
                                            {gOpt.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    <View style={localStyles.temporalSplitCol}>
                        <Text style={localStyles.temporalGroupLabel}>COMPARAR CONTRA</Text>
                        <View style={localStyles.barButtonsRow}>
                            {(
                                [
                                    { id: 'none', label: 'Sin comparar' },
                                    { id: 'previous_period', label: 'Período anterior' },
                                    { id: 'yoy_same_period', label: 'Mismo período año ant. (YoY)' },
                                    { id: 'year_vs_year', label: 'Año vs Año' },
                                ] as const
                            ).map((cOpt) => {
                                const active = compareMode === cOpt.id;
                                return (
                                    <TouchableOpacity
                                        key={cOpt.id}
                                        onPress={() => setCompareMode(cOpt.id)}
                                        style={[
                                            localStyles.temporalChip,
                                            active && localStyles.temporalChipGoldActive,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                localStyles.temporalChipText,
                                                active && localStyles.temporalChipGoldText,
                                            ]}
                                        >
                                            {cOpt.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                </View>

                {compareMode === 'year_vs_year' && availableYears.length > 0 ? (
                    <View style={localStyles.customDatesRow}>
                        <View style={localStyles.customDateField}>
                            <Text style={localStyles.temporalGroupLabel}>AÑO PRINCIPAL (ORO)</Text>
                            <View style={localStyles.barButtonsRow}>
                                {availableYears.map((yr) => (
                                    <TouchableOpacity
                                        key={`cmpA-${yr}`}
                                        onPress={() => setCompareYearA(yr)}
                                        style={[
                                            localStyles.temporalChip,
                                            compareYearA === yr && localStyles.temporalChipActive,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                localStyles.temporalChipText,
                                                compareYearA === yr && localStyles.temporalChipTextActive,
                                            ]}
                                        >
                                            {yr}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                        <View style={localStyles.customDateField}>
                            <Text style={localStyles.temporalGroupLabel}>AÑO COMPARADO (AZUL)</Text>
                            <View style={localStyles.barButtonsRow}>
                                {availableYears.map((yr) => (
                                    <TouchableOpacity
                                        key={`cmpB-${yr}`}
                                        onPress={() => setCompareYearB(yr)}
                                        style={[
                                            localStyles.temporalChip,
                                            compareYearB === yr && localStyles.temporalChipGoldActive,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                localStyles.temporalChipText,
                                                compareYearB === yr && localStyles.temporalChipGoldText,
                                            ]}
                                        >
                                            {yr}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    </View>
                ) : null}
            </View>

            {/* 3B. CONTROLES DE VISIBILIDAD + BARRA DE EXPORTACIÓN CONTABLE */}
            <View style={localStyles.controlAndExportBar}>
                <View style={localStyles.visibilityGroup}>
                    <Text style={localStyles.barMicroLabel}>PANELES VISIBLES</Text>
                    <View style={localStyles.barButtonsRow}>
                        <TouchableOpacity
                            style={[
                                localStyles.visibilityToggleBtn,
                                showAnalyticsDeck && localStyles.visibilityToggleBtnActive,
                            ]}
                            onPress={() => setShowAnalyticsDeck((v) => !v)}
                            activeOpacity={0.85}
                        >
                            <Text
                                style={[
                                    localStyles.visibilityToggleText,
                                    showAnalyticsDeck && localStyles.visibilityToggleTextActive,
                                ]}
                            >
                                {showAnalyticsDeck ? '▾ Ocultar Gráficos' : '▸ Mostrar Gráficos'}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                localStyles.visibilityToggleBtn,
                                showLedgerSection && localStyles.visibilityToggleBtnActive,
                            ]}
                            onPress={() => setShowLedgerSection((v) => !v)}
                            activeOpacity={0.85}
                        >
                            <Text
                                style={[
                                    localStyles.visibilityToggleText,
                                    showLedgerSection && localStyles.visibilityToggleTextActive,
                                ]}
                            >
                                {showLedgerSection ? '▾ Ocultar Cartera' : '▸ Mostrar Cartera'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <View style={localStyles.exportGroup}>
                    <Text style={localStyles.barMicroLabel}>
                        DESCARGAS CONTABLES ({filteredCreations.length} PRENDAS · {periodMovements.length} MOV. · {resolvedPeriod.label.toUpperCase()})
                    </Text>
                    <View style={localStyles.barButtonsRow}>
                        <TouchableOpacity
                            style={localStyles.exportPrimaryBtn}
                            onPress={() => handleExportAction('xlsx')}
                            activeOpacity={0.85}
                        >
                            <Text style={localStyles.exportPrimaryBtnText}>📊 Excel (.xlsx · 4 hojas)</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={localStyles.exportSecondaryBtn}
                            onPress={() => handleExportAction('csv_receivables')}
                            activeOpacity={0.85}
                        >
                            <Text style={localStyles.exportSecondaryBtnText}>📄 CSV Cartera (Siigo/Alegra)</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={localStyles.exportSecondaryBtn}
                            onPress={() => handleExportAction('csv_movements')}
                            activeOpacity={0.85}
                        >
                            <Text style={localStyles.exportSecondaryBtnText}>📄 CSV Movimientos</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={localStyles.exportSecondaryBtn}
                            onPress={() => handleExportAction('pdf_a4')}
                            activeOpacity={0.85}
                        >
                            <Text style={localStyles.exportSecondaryBtnText}>🖨️ Reporte PDF A4</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            {exportFeedback && (
                <View style={localStyles.successBanner}>
                    <Text style={localStyles.successBannerText}>✦ {exportFeedback}</Text>
                    <TouchableOpacity onPress={() => setExportFeedback(null)}>
                        <Text style={localStyles.successDismissText}>✕</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* 3C. DECK FUTURISTA DE GRÁFICOS & TELEMETRÍA EJECUTIVA M07 (COLAPSABLE) */}
            {showAnalyticsDeck && (
                <FinancialAnalyticsDeck
                    overview={overview}
                    creations={baseVisibleCreations}
                    allCleanMovements={allCleanMovements}
                    periodMovements={periodMovements}
                    compareMovements={compareMovements}
                    resolvedPeriod={resolvedPeriod}
                    compareYearA={compareYearA}
                    compareYearB={compareYearB}
                    activeCurrency={activeAnalyticsCurrency}
                    onChangeCurrency={setActiveAnalyticsCurrency}
                    onSelectStatusFilter={setStatusFilter}
                    onOpenCreation={onOpenCreation}
                />
            )}

            {/* 4. LIBRO AUXILIAR DE CARTERA (COLAPSABLE, CON FILTROS, AGRUPACIÓN Y TABLA) */}
            {showLedgerSection && (
                <>
                    <View style={localStyles.filterSection}>
                        <View style={localStyles.ledgerHeaderTop}>
                            <View style={{ flex: 1 }}>
                                <Text style={localStyles.ledgerEyebrow}>LIBRO AUXILIAR DE CARTERA & PRENDAS</Text>
                                <Text style={localStyles.ledgerTitle}>
                                    {groupedByClient.length} clienta{groupedByClient.length === 1 ? '' : 's'} ·{' '}
                                    {filteredCreations.length} prenda{filteredCreations.length === 1 ? '' : 's'} visible
                                    {filteredCreations.length === 1 ? '' : 's'}
                                </Text>
                            </View>

                            {/* Selector de Vista Moderna */}
                            <View style={localStyles.viewModeSwitch}>
                                {(
                                    [
                                        { id: 'grouped', label: '👥 Por Clienta' },
                                        { id: 'table', label: '≡ Tabla Contable' },
                                        { id: 'cards', label: '▦ Tarjetas' },
                                    ] as const
                                ).map((opt) => {
                                    const active = viewMode === opt.id;
                                    return (
                                        <TouchableOpacity
                                            key={opt.id}
                                            style={[
                                                localStyles.viewModeBtn,
                                                active && localStyles.viewModeBtnActive,
                                            ]}
                                            onPress={() => setViewMode(opt.id)}
                                            activeOpacity={0.85}
                                        >
                                            <Text
                                                style={[
                                                    localStyles.viewModeBtnText,
                                                    active && localStyles.viewModeBtnTextActive,
                                                ]}
                                            >
                                                {opt.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={localStyles.searchRow}>
                            <TextInput
                                style={localStyles.searchInput}
                                placeholder="Buscar por clienta, nombre de creación, código o cotización..."
                                placeholderTextColor={colors.textSecondary}
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                            />
                            {searchQuery.length > 0 && (
                                <TouchableOpacity
                                    style={localStyles.clearSearchBtn}
                                    onPress={() => setSearchQuery('')}
                                    accessibilityRole="button"
                                    accessibilityLabel="Limpiar búsqueda"
                                    activeOpacity={0.8}
                                >
                                    <Text style={localStyles.clearSearchBtnText}>✕</Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        <View style={localStyles.filterChipsRow}>
                            <Text style={localStyles.filterGroupLabel}>Higiene:</Text>
                            <TouchableOpacity
                                style={[
                                    localStyles.chipBtn,
                                    hideTestAndDemo && localStyles.chipBtnGoldActive,
                                ]}
                                onPress={() => setHideTestAndDemo((v) => !v)}
                            >
                                <Text
                                    style={[
                                        localStyles.chipBtnText,
                                        hideTestAndDemo && localStyles.chipBtnGoldActiveText,
                                    ]}
                                >
                                    {hideTestAndDemo ? '✓ ' : ''}Ocultar pruebas/demo ({testAndDemoCount})
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[
                                    localStyles.chipBtn,
                                    hideZeroQuoted && localStyles.chipBtnGoldActive,
                                ]}
                                onPress={() => setHideZeroQuoted((v) => !v)}
                            >
                                <Text
                                    style={[
                                        localStyles.chipBtnText,
                                        hideZeroQuoted && localStyles.chipBtnGoldActiveText,
                                    ]}
                                >
                                    {hideZeroQuoted ? '✓ ' : ''}Ocultar sin cotización $0 ({zeroQuotedCount})
                                </Text>
                            </TouchableOpacity>

                            <View style={localStyles.chipDivider} />

                            <Text style={localStyles.filterGroupLabel}>Estado:</Text>
                            <TouchableOpacity
                                style={[localStyles.chipBtn, statusFilter === 'all' && localStyles.chipBtnActive]}
                                onPress={() => setStatusFilter('all')}
                            >
                                <Text style={[localStyles.chipBtnText, statusFilter === 'all' && localStyles.chipBtnTextActive]}>
                                    Todas ({baseVisibleCreations.length})
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[localStyles.chipBtn, statusFilter === 'pending' && localStyles.chipBtnActive]}
                                onPress={() => setStatusFilter('pending')}
                            >
                                <Text style={[localStyles.chipBtnText, statusFilter === 'pending' && localStyles.chipBtnTextActive]}>
                                    Pendientes
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[localStyles.chipBtn, statusFilter === 'cleared' && localStyles.chipBtnActive]}
                                onPress={() => setStatusFilter('cleared')}
                            >
                                <Text style={[localStyles.chipBtnText, statusFilter === 'cleared' && localStyles.chipBtnTextActive]}>
                                    Paz y Salvo
                                </Text>
                            </TouchableOpacity>

                            <View style={localStyles.chipDivider} />

                            <Text style={localStyles.filterGroupLabel}>Moneda:</Text>
                            {(['all', 'COP', 'USD'] as const).map((curr) => (
                                <TouchableOpacity
                                    key={curr}
                                    style={[localStyles.chipBtn, currencyFilter === curr && localStyles.chipBtnActive]}
                                    onPress={() => setCurrencyFilter(curr)}
                                >
                                    <Text
                                        style={[
                                            localStyles.chipBtnText,
                                            currencyFilter === curr && localStyles.chipBtnTextActive,
                                        ]}
                                    >
                                        {curr === 'all' ? 'Todas' : curr}
                                    </Text>
                                </TouchableOpacity>
                            ))}

                            {(searchQuery || statusFilter !== 'all' || currencyFilter !== 'all' || hideZeroQuoted) && (
                                <TouchableOpacity
                                    style={localStyles.resetFilterBtn}
                                    onPress={() => {
                                        setSearchQuery('');
                                        setStatusFilter('all');
                                        setCurrencyFilter('all');
                                        setHideZeroQuoted(false);
                                    }}
                                >
                                    <Text style={localStyles.resetFilterText}>Limpiar Filtros</Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        {/* Franja de Totales Dinámicos del Filtro */}
                        <View style={localStyles.filteredSummaryStrip}>
                            <View style={localStyles.summaryMetric}>
                                <Text style={localStyles.summaryMetricLabel}>COTIZADO EN VISTA</Text>
                                <Text style={localStyles.summaryMetricValue}>
                                    {formatMoney(filteredTotals.quotedCop, 'COP')}
                                    {filteredTotals.quotedUsd > 0 ? ` · ${formatMoney(filteredTotals.quotedUsd, 'USD')}` : ''}
                                </Text>
                            </View>
                            <View style={localStyles.summaryMetric}>
                                <Text style={localStyles.summaryMetricLabel}>RECAUDADO EN VISTA</Text>
                                <Text style={[localStyles.summaryMetricValue, { color: '#3E7B52' }]}>
                                    {formatMoney(filteredTotals.paidCop, 'COP')}
                                    {filteredTotals.paidUsd > 0 ? ` · ${formatMoney(filteredTotals.paidUsd, 'USD')}` : ''}
                                </Text>
                            </View>
                            <View style={localStyles.summaryMetric}>
                                <Text style={localStyles.summaryMetricLabel}>SALDO PENDIENTE</Text>
                                <Text style={[localStyles.summaryMetricValue, { color: '#9A7643' }]}>
                                    {formatMoney(filteredTotals.pendingCop, 'COP')}
                                    {filteredTotals.pendingUsd > 0 ? ` · ${formatMoney(filteredTotals.pendingUsd, 'USD')}` : ''}
                                </Text>
                            </View>
                            {viewMode === 'grouped' && groupedByClient.length > 0 && (
                                <View style={localStyles.expandCollapseRow}>
                                    <TouchableOpacity
                                        style={localStyles.expandMiniBtn}
                                        onPress={() => handleExpandCollapseAll(true)}
                                    >
                                        <Text style={localStyles.expandMiniBtnText}>▾ Expandir</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={localStyles.expandMiniBtn}
                                        onPress={() => handleExpandCollapseAll(false)}
                                    >
                                        <Text style={localStyles.expandMiniBtnText}>▸ Contraer</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>
                    </View>

                    {/* 5. CONTENIDO DEL LIBRO AUXILIAR (AGRUPADO / TABLA / TARJETAS) */}
                    {loading ? (
                        <View style={localStyles.centeredState}>
                            <ActivityIndicator size="large" color={colors.champagneGold} />
                            <Text style={localStyles.stateText}>Cargando estado financiero de creaciones...</Text>
                        </View>
                    ) : filteredCreations.length === 0 ? (
                        <View style={localStyles.emptyStateCard}>
                            <Text style={localStyles.emptyStateStar}>✦</Text>
                            <Text style={localStyles.emptyStateTitle}>Sin registros visibles con los filtros actuales</Text>
                            <Text style={localStyles.emptyStateText}>
                                {hideTestAndDemo || hideZeroQuoted
                                    ? `Hay registros ocultos por higiene contable (${testAndDemoCount} pruebas/demo · ${zeroQuotedCount} sin cotización $0). Puedes mostrarlos con un clic si necesitas auditarlos.`
                                    : 'No se encontraron prendas que coincidan con los filtros seleccionados.'}
                            </Text>
                            {(hideTestAndDemo || hideZeroQuoted) && (
                                <View style={localStyles.emptyRecoveryRow}>
                                    {hideZeroQuoted && (
                                        <TouchableOpacity
                                            style={localStyles.emptyRecoveryBtn}
                                            onPress={() => setHideZeroQuoted(false)}
                                        >
                                            <Text style={localStyles.emptyRecoveryBtnText}>
                                                Mostrar registros $0 ({zeroQuotedCount})
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                    {hideTestAndDemo && testAndDemoCount > 0 && (
                                        <TouchableOpacity
                                            style={localStyles.emptyRecoveryBtnSecondary}
                                            onPress={() => setHideTestAndDemo(false)}
                                        >
                                            <Text style={localStyles.emptyRecoveryBtnSecondaryText}>
                                                Mostrar pruebas/demo ({testAndDemoCount})
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            )}
                        </View>
                    ) : viewMode === 'grouped' ? (
                        /* VISTA 1 (DEFAULT FINTECH): AGRUPADO POR CLIENTA / TERCERO CONTABLE */
                        <View style={localStyles.groupedList}>
                            {groupedByClient.map((group) => {
                                const isExpanded = Boolean(expandedClients[group.key]);
                                const primaryTotal = group.totalQuotedCop > 0 ? group.totalQuotedCop : group.totalQuotedUsd;
                                const primaryPaid = group.totalQuotedCop > 0 ? group.totalPaidCop : group.totalPaidUsd;
                                const groupPct =
                                    primaryTotal > 0 ? Math.min(100, Math.round((primaryPaid / primaryTotal) * 100)) : 0;

                                return (
                                    <View key={group.key} style={localStyles.clientGroupCard}>
                                        <TouchableOpacity
                                            style={localStyles.clientGroupHeader}
                                            onPress={() => toggleClientGroup(group.key)}
                                            activeOpacity={0.85}
                                        >
                                            <View style={localStyles.clientGroupLeft}>
                                                <View style={localStyles.clientChevronBox}>
                                                    <Text style={localStyles.clientChevronText}>
                                                        {isExpanded ? '▾' : '▸'}
                                                    </Text>
                                                </View>
                                                <View style={{ flex: 1 }}>
                                                    <View style={localStyles.clientNameRow}>
                                                        <Text style={localStyles.clientGroupName} numberOfLines={1}>
                                                            {group.clientName}
                                                        </Text>
                                                        <View style={localStyles.countPill}>
                                                            <Text style={localStyles.countPillText}>
                                                                {group.items.length} prenda{group.items.length === 1 ? '' : 's'}
                                                            </Text>
                                                        </View>
                                                        {group.isTestGroup && (
                                                            <View style={localStyles.demoPill}>
                                                                <Text style={localStyles.demoPillText}>PRUEBA / DEMO</Text>
                                                            </View>
                                                        )}
                                                    </View>
                                                    <Text style={localStyles.clientGroupMeta}>
                                                        {group.clientPhone ? `${group.clientPhone} · ` : ''}
                                                        ✓ {group.clearedCount} al día · ◐ {group.partialCount} anticipo · ○ {group.unpaidCount} sin pago
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={localStyles.clientGroupFigures}>
                                                <View style={localStyles.figureCell}>
                                                    <Text style={localStyles.figureCellLabel}>COTIZADO</Text>
                                                    <Text style={localStyles.figureCellVal}>
                                                        {group.totalQuotedCop > 0
                                                            ? formatMoney(group.totalQuotedCop, 'COP')
                                                            : group.totalQuotedUsd > 0
                                                            ? formatMoney(group.totalQuotedUsd, 'USD')
                                                            : 'Sin cotización'}
                                                    </Text>
                                                </View>
                                                <View style={localStyles.figureCell}>
                                                    <Text style={localStyles.figureCellLabel}>RECAUDADO</Text>
                                                    <Text style={[localStyles.figureCellVal, { color: '#3E7B52' }]}>
                                                        {group.totalPaidUsd > 0 && group.totalPaidCop === 0
                                                            ? formatMoney(group.totalPaidUsd, 'USD')
                                                            : formatMoney(group.totalPaidCop, 'COP')}
                                                    </Text>
                                                </View>
                                                <View style={localStyles.figureCell}>
                                                    <Text style={localStyles.figureCellLabel}>SALDO</Text>
                                                    <Text
                                                        style={[
                                                            localStyles.figureCellVal,
                                                            (group.totalPendingCop > 0 || group.totalPendingUsd > 0) && {
                                                                color: '#A78350',
                                                                fontWeight: '800',
                                                            },
                                                        ]}
                                                    >
                                                        {group.totalPendingUsd > 0 && group.totalPendingCop === 0
                                                            ? formatMoney(group.totalPendingUsd, 'USD')
                                                            : formatMoney(group.totalPendingCop, 'COP')}
                                                    </Text>
                                                </View>
                                                <View style={localStyles.groupPctBadge}>
                                                    <Text style={localStyles.groupPctBadgeText}>{groupPct}%</Text>
                                                </View>
                                            </View>
                                        </TouchableOpacity>

                                        {isExpanded && (
                                            <View style={localStyles.clientGroupChildren}>
                                                {group.items.map((item) => {
                                                    const isCleared = item.payment_status === 'paid_in_full';
                                                    const isPartial = item.payment_status === 'partially_paid';
                                                    const progressPct =
                                                        item.quoted_total > 0
                                                            ? Math.min(100, Math.round((item.advance_paid / item.quoted_total) * 100))
                                                            : 0;
                                                    return (
                                                        <View key={item.id} style={localStyles.childLedgerRow}>
                                                            <View style={{ flex: 1.5, minWidth: 180 }}>
                                                                <Text style={localStyles.childName}>{item.name}</Text>
                                                                <Text style={localStyles.childMeta}>
                                                                    {item.quote_number ? `Cot: ${item.quote_number} · ` : ''}
                                                                    {item.creation_code ? `${item.creation_code} · ` : ''}
                                                                    Creada: {formatDate(item.created_at)}
                                                                </Text>
                                                            </View>
                                                            <View style={localStyles.childStatusCol}>
                                                                {isCleared ? (
                                                                    <View style={localStyles.badgeCleared}>
                                                                        <Text style={localStyles.badgeClearedText}>✓ Paz y Salvo</Text>
                                                                    </View>
                                                                ) : isPartial ? (
                                                                    <View style={localStyles.badgePartial}>
                                                                        <Text style={localStyles.badgePartialText}>◐ Anticipo ({progressPct}%)</Text>
                                                                    </View>
                                                                ) : (
                                                                    <View style={localStyles.badgeUnpaid}>
                                                                        <Text style={localStyles.badgeUnpaidText}>○ Sin Pagos</Text>
                                                                    </View>
                                                                )}
                                                            </View>
                                                            <View style={localStyles.childAmountsRow}>
                                                                <Text style={localStyles.childMoneyCol}>
                                                                    {item.quoted_total > 0
                                                                        ? formatMoney(item.quoted_total, item.contract_currency)
                                                                        : 'Sin cotización'}
                                                                </Text>
                                                                <Text style={[localStyles.childMoneyCol, { color: '#3E7B52' }]}>
                                                                    {formatMoney(item.advance_paid, item.contract_currency)}
                                                                </Text>
                                                                <Text
                                                                    style={[
                                                                        localStyles.childMoneyCol,
                                                                        item.balance_pending > 0 && {
                                                                            color: '#A78350',
                                                                            fontWeight: '800',
                                                                        },
                                                                    ]}
                                                                >
                                                                    {formatMoney(item.balance_pending, item.contract_currency)}
                                                                </Text>
                                                            </View>
                                                            {onOpenCreation && (
                                                                <TouchableOpacity
                                                                    style={localStyles.openCreationBtn}
                                                                    onPress={() => onOpenCreation(item.id)}
                                                                >
                                                                    <Text style={localStyles.openCreationBtnText}>Abrir →</Text>
                                                                </TouchableOpacity>
                                                            )}
                                                        </View>
                                                    );
                                                })}
                                            </View>
                                        )}
                                    </View>
                                );
                            })}
                        </View>
                    ) : viewMode === 'table' ? (
                        /* VISTA 2: TABLA CONTABLE DE ALTA DENSIDAD */
                        <View style={localStyles.tableCard}>
                            <View style={localStyles.tableHeaderRow}>
                                <Text style={[localStyles.tableTh, { flex: 1.6 }]}>CLIENTA / PRENDA</Text>
                                <Text style={[localStyles.tableTh, { flex: 0.9 }]}>ESTADO</Text>
                                <Text style={[localStyles.tableTh, localStyles.tableThRight, { flex: 0.9 }]}>COTIZADO</Text>
                                <Text style={[localStyles.tableTh, localStyles.tableThRight, { flex: 0.9 }]}>RECAUDADO</Text>
                                <Text style={[localStyles.tableTh, localStyles.tableThRight, { flex: 0.9 }]}>SALDO</Text>
                                <Text style={[localStyles.tableTh, localStyles.tableThRight, { flex: 0.6 }]}>FECHA</Text>
                            </View>
                            {filteredCreations.map((item, idx) => {
                                const isCleared = item.payment_status === 'paid_in_full';
                                const isPartial = item.payment_status === 'partially_paid';
                                return (
                                    <View
                                        key={item.id}
                                        style={[
                                            localStyles.tableBodyRow,
                                            idx % 2 === 1 && localStyles.tableBodyRowAlt,
                                        ]}
                                    >
                                        <View style={{ flex: 1.6, minWidth: 160 }}>
                                            <Text style={localStyles.tablePrimaryText} numberOfLines={1}>
                                                {item.name}
                                            </Text>
                                            <Text style={localStyles.tableSecondaryText} numberOfLines={1}>
                                                {item.client_name}
                                                {item.quote_number ? ` · ${item.quote_number}` : ''}
                                            </Text>
                                        </View>
                                        <View style={{ flex: 0.9, alignItems: 'flex-start' }}>
                                            {isCleared ? (
                                                <View style={localStyles.badgeCleared}>
                                                    <Text style={localStyles.badgeClearedText}>✓ Paz y Salvo</Text>
                                                </View>
                                            ) : isPartial ? (
                                                <View style={localStyles.badgePartial}>
                                                    <Text style={localStyles.badgePartialText}>◐ Anticipo</Text>
                                                </View>
                                            ) : (
                                                <View style={localStyles.badgeUnpaid}>
                                                    <Text style={localStyles.badgeUnpaidText}>○ Sin Pagos</Text>
                                                </View>
                                            )}
                                        </View>
                                        <Text style={[localStyles.tableNumCell, { flex: 0.9 }]}>
                                            {item.quoted_total > 0
                                                ? formatMoney(item.quoted_total, item.contract_currency)
                                                : '—'}
                                        </Text>
                                        <Text style={[localStyles.tableNumCell, { flex: 0.9, color: '#3E7B52' }]}>
                                            {formatMoney(item.advance_paid, item.contract_currency)}
                                        </Text>
                                        <Text
                                            style={[
                                                localStyles.tableNumCell,
                                                { flex: 0.9 },
                                                item.balance_pending > 0 && { color: '#A78350', fontWeight: '800' },
                                            ]}
                                        >
                                            {formatMoney(item.balance_pending, item.contract_currency)}
                                        </Text>
                                        <Text style={[localStyles.tableDateCell, { flex: 0.6 }]}>
                                            {formatDate(item.created_at)}
                                        </Text>
                                    </View>
                                );
                            })}
                        </View>
                    ) : (
                        /* VISTA 3: CUADRÍCULA DE TARJETAS VISUALES */
                        <View
                            style={[
                                localStyles.creationGrid,
                                isDesktop
                                    ? localStyles.creationGridDesktop
                                    : isTablet
                                    ? localStyles.creationGridTablet
                                    : localStyles.creationGridMobile,
                            ]}
                        >
                            {filteredCreations.map((item) => {
                                const isCleared = item.payment_status === 'paid_in_full';
                                const isPartial = item.payment_status === 'partially_paid';
                                const progressPct =
                                    item.quoted_total > 0
                                        ? Math.min(100, Math.round((item.advance_paid / item.quoted_total) * 100))
                                        : 0;

                                return (
                                    <View key={item.id} style={localStyles.creationCard}>
                                        <View style={localStyles.creationCardHeader}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={localStyles.creationCardName} numberOfLines={1}>
                                                    {item.name}
                                                </Text>
                                                <Text style={localStyles.creationCardClient} numberOfLines={1}>
                                                    👤 {item.client_name} {item.client_phone ? `· ${item.client_phone}` : ''}
                                                </Text>
                                            </View>

                                            {isCleared ? (
                                                <View style={localStyles.badgeCleared}>
                                                    <Text style={localStyles.badgeClearedText}>✓ Paz y Salvo</Text>
                                                </View>
                                            ) : isPartial ? (
                                                <View style={localStyles.badgePartial}>
                                                    <Text style={localStyles.badgePartialText}>◐ Con Anticipo</Text>
                                                </View>
                                            ) : (
                                                <View style={localStyles.badgeUnpaid}>
                                                    <Text style={localStyles.badgeUnpaidText}>○ Sin Pagos</Text>
                                                </View>
                                            )}
                                        </View>

                                        <View style={localStyles.progressContainer}>
                                            <View style={localStyles.progressBarBackground}>
                                                <View
                                                    style={[
                                                        localStyles.progressBarFill,
                                                        {
                                                            width: `${progressPct}%`,
                                                            backgroundColor: isCleared ? '#4A7C59' : '#A78350',
                                                        },
                                                    ]}
                                                />
                                            </View>
                                            <Text style={localStyles.progressText}>{progressPct}% cubierto</Text>
                                        </View>

                                        <View style={localStyles.amountsGrid}>
                                            <View style={localStyles.amountCol}>
                                                <Text style={localStyles.amountColLabel}>COTIZADO</Text>
                                                <Text style={localStyles.amountColValue}>
                                                    {item.quoted_total > 0
                                                        ? formatMoney(item.quoted_total, item.contract_currency)
                                                        : 'Sin cotización'}
                                                </Text>
                                            </View>

                                            <View style={localStyles.amountCol}>
                                                <Text style={localStyles.amountColLabel}>RECAUDADO</Text>
                                                <Text style={[localStyles.amountColValue, { color: '#4A7C59' }]}>
                                                    {formatMoney(item.advance_paid, item.contract_currency)}
                                                </Text>
                                            </View>

                                            <View style={localStyles.amountCol}>
                                                <Text style={localStyles.amountColLabel}>SALDO</Text>
                                                <Text
                                                    style={[
                                                        localStyles.amountColValue,
                                                        item.balance_pending > 0 && { color: '#A78350', fontWeight: '800' },
                                                    ]}
                                                >
                                                    {formatMoney(item.balance_pending, item.contract_currency)}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={localStyles.cardFooterRow}>
                                            <Text style={localStyles.cardDateText}>
                                                {item.quote_number ? `Cot: ${item.quote_number} · ` : ''}
                                                Creada: {formatDate(item.created_at)}
                                            </Text>

                                            {onOpenCreation && (
                                                <TouchableOpacity
                                                    style={localStyles.openCreationBtn}
                                                    onPress={() => onOpenCreation(item.id)}
                                                    activeOpacity={0.85}
                                                    accessibilityLabel={`Abrir expediente de ${item.name}`}
                                                >
                                                    <Text style={localStyles.openCreationBtnText}>✦ Abrir Expediente →</Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </>
            )}
        </ScrollView>
    );
};

// ==============================================================================
// ESTILOS LOCALES DE ALTA COSTURA
// ==============================================================================

const localStyles = StyleSheet.create({
    screenScroll: {
        flex: 1,
        backgroundColor: colors.background,
    },
    screenContent: {
        padding: 24,
        paddingBottom: 64,
        maxWidth: 1320,
        width: '100%',
        alignSelf: 'center',
    },
    centeredState: {
        padding: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
    stateText: {
        marginTop: 12,
        fontSize: 14,
        color: colors.textSecondary,
        fontFamily: 'serif',
    },
    deniedTitle: {
        fontFamily: 'serif',
        fontSize: 20,
        fontWeight: '700',
        color: '#171411',
        marginBottom: 8,
    },
    deniedSubtitle: {
        fontSize: 14,
        color: colors.textSecondary,
        textAlign: 'center',
        maxWidth: 480,
        marginBottom: 24,
        lineHeight: 20,
    },
    backPrimaryBtn: {
        backgroundColor: '#171411',
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 8,
    },
    backPrimaryBtnText: {
        color: '#FAF7F2',
        fontSize: 13,
        fontWeight: '600',
    },

    // Header
    headerWrapper: {
        marginBottom: 24,
    },
    headerTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 16,
    },
    backLinkBtn: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 6,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#EFECE6',
    },
    backLinkText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#171411',
    },
    topActionsGroup: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
    },
    roleBadgePill: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 999,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E8DFD3',
    },
    roleBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: '#8A6A4A',
    },
    signOutBtn: {
        paddingVertical: 6,
        paddingHorizontal: 14,
        borderRadius: 999,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#171411',
    },
    signOutBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    refreshBtn: {
        paddingVertical: 6,
        paddingHorizontal: 14,
        borderRadius: 6,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#EFECE6',
    },
    refreshBtnText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#8A6A4A',
    },
    creationsLinkBtn: {
        paddingVertical: 6,
        paddingHorizontal: 14,
        borderRadius: 6,
        backgroundColor: '#171411',
    },
    creationsLinkText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#C5A880',
    },
    titleSection: {
        marginTop: 4,
    },
    eyebrowRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 6,
    },
    eyebrowStar: {
        color: '#A78350',
        fontSize: 12,
    },
    eyebrowText: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: '#8A6A4A',
    },
    screenTitle: {
        fontFamily: 'serif',
        fontSize: 28,
        fontWeight: '700',
        color: '#171411',
        marginBottom: 6,
    },
    screenSubtitle: {
        fontSize: 14,
        color: '#6B635B',
        lineHeight: 20,
        maxWidth: 820,
    },

    // Banners
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#FDF0ED',
        borderLeftWidth: 4,
        borderLeftColor: '#C0392B',
        padding: 14,
        borderRadius: 8,
        marginBottom: 20,
    },
    errorBannerText: {
        fontSize: 13,
        color: '#962D22',
        flex: 1,
        marginRight: 10,
    },
    dismissBannerText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#962D22',
    },

    // KPIs Grid
    kpiGrid: {
        gap: 16,
        marginBottom: 24,
    },
    kpiGridDesktop: {
        flexDirection: 'row',
        flexWrap: 'nowrap',
    },
    kpiGridTablet: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    kpiGridMobile: {
        flexDirection: 'column',
    },
    kpiCard: {
        flex: 1,
        minWidth: 220,
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#EFECE6',
        padding: 16,
        shadowColor: '#171411',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
        elevation: 1,
    },
    kpiCardHighlight: {
        borderColor: '#E4D5B7',
        backgroundColor: '#FCFAF7',
    },
    kpiLabel: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: '#7D756D',
        marginBottom: 6,
    },
    kpiPrimaryNumber: {
        fontFamily: 'serif',
        fontSize: 20,
        fontWeight: '700',
        color: '#171411',
    },
    kpiSecondaryNumber: {
        fontSize: 13,
        fontWeight: '600',
        color: '#6B635B',
        marginTop: 2,
    },
    kpiSub: {
        fontSize: 11,
        color: '#999086',
        marginTop: 6,
    },
    breakdownRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 4,
    },
    breakdownBadgePaz: {
        fontSize: 11,
        color: '#2E5A39',
        fontWeight: '600',
    },
    breakdownBadgeAbono: {
        fontSize: 11,
        color: '#8A6A4A',
        fontWeight: '600',
    },
    breakdownBadgeSin: {
        fontSize: 11,
        color: '#A43E2B',
        fontWeight: '600',
    },

    // Filtros
    filterSection: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#EFECE6',
        padding: 16,
        marginBottom: 24,
    },
    searchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        position: 'relative',
        marginBottom: 12,
    },
    searchInput: {
        flex: 1,
        height: 42,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#EFECE6',
        borderRadius: 8,
        paddingHorizontal: 14,
        fontSize: 13,
        color: '#171411',
    },
    clearSearchBtn: {
        position: 'absolute',
        right: 12,
        padding: 4,
    },
    clearSearchBtnText: {
        fontSize: 14,
        color: '#8A6A4A',
        fontWeight: '700',
    },
    filterChipsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    filterGroupLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#7D756D',
        marginRight: 2,
    },
    chipBtn: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 6,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#EFECE6',
    },
    chipBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    chipBtnText: {
        fontSize: 12,
        color: '#6B635B',
        fontWeight: '500',
    },
    chipBtnTextActive: {
        color: '#FAF7F2',
        fontWeight: '700',
    },
    chipDivider: {
        width: 1,
        height: 18,
        backgroundColor: '#EFECE6',
        marginHorizontal: 4,
    },
    resetFilterBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        marginLeft: 'auto',
    },
    resetFilterText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#C0392B',
    },

    // Cuadrícula de Creaciones
    creationGrid: {
        gap: 16,
    },
    creationGridDesktop: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    creationGridTablet: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    creationGridMobile: {
        flexDirection: 'column',
    },
    creationCard: {
        flex: 1,
        minWidth: 320,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#EFECE6',
        padding: 18,
        shadowColor: '#171411',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.03,
        shadowRadius: 6,
        elevation: 1,
    },
    creationCardHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 10,
        marginBottom: 12,
    },
    creationCardName: {
        fontFamily: 'serif',
        fontSize: 17,
        fontWeight: '700',
        color: '#171411',
        marginBottom: 4,
    },
    creationCardClient: {
        fontSize: 12,
        color: '#6B635B',
    },
    badgeCleared: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        backgroundColor: '#EBF5EE',
        borderWidth: 1,
        borderColor: '#C3E6CB',
    },
    badgeClearedText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#2E5A39',
    },
    badgePartial: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        backgroundColor: '#FFF9ED',
        borderWidth: 1,
        borderColor: '#E4D5B7',
    },
    badgePartialText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#8A6A4A',
    },
    badgeUnpaid: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        backgroundColor: '#FDF0ED',
        borderWidth: 1,
        borderColor: '#F5C6CB',
    },
    badgeUnpaidText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#A43E2B',
    },

    // Barra de Progreso
    progressContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 14,
    },
    progressBarBackground: {
        flex: 1,
        height: 6,
        backgroundColor: '#EFECE6',
        borderRadius: 3,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        borderRadius: 3,
    },
    progressText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#8A6A4A',
        width: 80,
        textAlign: 'right',
    },

    // Métricas por Tarjeta
    amountsGrid: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#FAF7F2',
        borderRadius: 8,
        padding: 10,
        marginBottom: 14,
    },
    amountCol: {
        flex: 1,
        alignItems: 'center',
    },
    amountColLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.6,
        color: '#8A6A4A',
        marginBottom: 2,
    },
    amountColValue: {
        fontFamily: 'serif',
        fontSize: 13,
        fontWeight: '700',
        color: '#171411',
    },

    // Pie de Tarjeta
    cardFooterRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#F5F3EF',
    },
    cardDateText: {
        fontSize: 11,
        color: '#999086',
        flex: 1,
        marginRight: 8,
    },
    openCreationBtn: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 6,
        backgroundColor: '#171411',
    },
    openCreationBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#C5A880',
    },

    // Estado Vacío
    emptyStateCard: {
        padding: 48,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#EFECE6',
    },
    emptyStateStar: {
        fontSize: 24,
        color: '#A78350',
        marginBottom: 12,
    },
    emptyStateTitle: {
        fontFamily: 'serif',
        fontSize: 18,
        fontWeight: '700',
        color: '#171411',
        marginBottom: 6,
    },
    emptyStateText: {
        fontSize: 13,
        color: '#7D756D',
        textAlign: 'center',
        maxWidth: 420,
        lineHeight: 18,
    },
    emptyRecoveryRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 10,
        marginTop: 16,
    },
    emptyRecoveryBtn: {
        backgroundColor: '#171411',
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
    },
    emptyRecoveryBtnText: {
        color: '#DFBD83',
        fontSize: 12,
        fontWeight: '700',
    },
    emptyRecoveryBtnSecondary: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#D8CCB8',
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
    },
    emptyRecoveryBtnSecondaryText: {
        color: '#5A4E41',
        fontSize: 12,
        fontWeight: '700',
    },

    // Barra de Control de Visibilidad y Exportaciones Contables
    controlAndExportBar: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 16,
        marginBottom: 18,
        borderWidth: 1,
        borderColor: '#E8DFD3',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 16,
    },
    visibilityGroup: {
        gap: 8,
    },
    exportGroup: {
        gap: 8,
        flex: 1,
        minWidth: 280,
    },
    barMicroLabel: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: '#8A6A4A',
    },
    barButtonsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    visibilityToggleBtn: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 999,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E2D9CB',
    },
    visibilityToggleBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    visibilityToggleText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#5A4E41',
    },
    visibilityToggleTextActive: {
        color: '#DFBD83',
    },
    exportPrimaryBtn: {
        paddingVertical: 7,
        paddingHorizontal: 14,
        borderRadius: 8,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C9A46C',
    },
    exportPrimaryBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#FCF6BA',
    },
    exportSecondaryBtn: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 8,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#DDD2C0',
    },
    exportSecondaryBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#2B241D',
    },
    successBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#EEF6F0',
        borderLeftWidth: 4,
        borderLeftColor: '#3E7B52',
        padding: 12,
        borderRadius: 8,
        marginBottom: 16,
    },
    successBannerText: {
        fontSize: 12,
        color: '#234C32',
        fontWeight: '600',
        flex: 1,
        marginRight: 10,
    },
    successDismissText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#234C32',
    },

    // Cabecera de Libro Auxiliar y Selector de Vista
    ledgerHeaderTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 12,
    },
    ledgerEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: '#8A6A4A',
    },
    ledgerTitle: {
        fontFamily: 'serif',
        fontSize: 18,
        fontWeight: '700',
        color: '#171411',
    },
    viewModeSwitch: {
        flexDirection: 'row',
        backgroundColor: '#FAF7F2',
        borderRadius: 999,
        padding: 3,
        borderWidth: 1,
        borderColor: '#E5DDD0',
        gap: 3,
    },
    viewModeBtn: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 999,
    },
    viewModeBtnActive: {
        backgroundColor: '#171411',
    },
    viewModeBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#6B6157',
    },
    viewModeBtnTextActive: {
        color: '#DFBD83',
    },
    chipBtnGoldActive: {
        backgroundColor: '#FAF3E6',
        borderColor: '#C9A46C',
    },
    chipBtnGoldActiveText: {
        color: '#7A5828',
        fontWeight: '700',
    },

    // Franja de totales dinámicos
    filteredSummaryStrip: {
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#EFEAE2',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 14,
    },
    summaryMetric: {
        gap: 2,
    },
    summaryMetricLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1,
        color: '#8A8076',
    },
    summaryMetricValue: {
        fontSize: 14,
        fontWeight: '800',
        color: '#171411',
    },
    expandCollapseRow: {
        flexDirection: 'row',
        gap: 6,
    },
    expandMiniBtn: {
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 6,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E5DDD0',
    },
    expandMiniBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#5C5248',
    },

    // Vista Agrupada por Clienta (Acordeón Ejecutivo)
    groupedList: {
        gap: 12,
    },
    clientGroupCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E8DFD3',
        overflow: 'hidden',
    },
    clientGroupHeader: {
        padding: 16,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 14,
    },
    clientGroupLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
        minWidth: 230,
    },
    clientChevronBox: {
        width: 30,
        height: 30,
        borderRadius: 999,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E5DDD0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    clientChevronText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#8A6A4A',
    },
    clientNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    clientGroupName: {
        fontFamily: 'serif',
        fontSize: 16,
        fontWeight: '700',
        color: '#171411',
    },
    countPill: {
        backgroundColor: '#171411',
        paddingVertical: 2,
        paddingHorizontal: 8,
        borderRadius: 999,
    },
    countPillText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#DFBD83',
    },
    demoPill: {
        backgroundColor: '#F5EFE6',
        borderWidth: 1,
        borderColor: '#D8C7AE',
        paddingVertical: 2,
        paddingHorizontal: 7,
        borderRadius: 999,
    },
    demoPillText: {
        fontSize: 9,
        fontWeight: '700',
        color: '#8A6A4A',
    },
    clientGroupMeta: {
        fontSize: 12,
        color: '#7A7066',
        marginTop: 3,
    },
    clientGroupFigures: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 16,
    },
    figureCell: {
        alignItems: 'flex-end',
        minWidth: 96,
    },
    figureCellLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: '#8D8379',
    },
    figureCellVal: {
        fontSize: 13,
        fontWeight: '700',
        color: '#171411',
    },
    groupPctBadge: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#DFD2BD',
        borderRadius: 8,
        paddingVertical: 5,
        paddingHorizontal: 9,
    },
    groupPctBadgeText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#8A6A4A',
    },
    clientGroupChildren: {
        borderTopWidth: 1,
        borderTopColor: '#EFECE6',
        backgroundColor: '#FCFBF9',
    },
    childLedgerRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 18,
        borderBottomWidth: 1,
        borderBottomColor: '#F1EDE6',
    },
    childName: {
        fontSize: 13,
        fontWeight: '700',
        color: '#171411',
    },
    childMeta: {
        fontSize: 11,
        color: '#857B71',
        marginTop: 2,
    },
    childStatusCol: {
        minWidth: 112,
    },
    childAmountsRow: {
        flexDirection: 'row',
        gap: 16,
        alignItems: 'center',
    },
    childMoneyCol: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
        minWidth: 94,
        textAlign: 'right',
    },

    // Vista Tabla Contable Densa
    tableCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E8DFD3',
        overflow: 'hidden',
    },
    tableHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#171411',
        paddingVertical: 11,
        paddingHorizontal: 16,
        gap: 10,
    },
    tableTh: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: '#DFBD83',
    },
    tableThRight: {
        textAlign: 'right',
    },
    tableBodyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 11,
        paddingHorizontal: 16,
        gap: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F2EFE9',
    },
    tableBodyRowAlt: {
        backgroundColor: '#FAF8F4',
    },
    tablePrimaryText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#171411',
    },
    tableSecondaryText: {
        fontSize: 11,
        color: '#7A7066',
        marginTop: 1,
    },
    tableNumCell: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
        textAlign: 'right',
    },
    tableDateCell: {
        fontSize: 11,
        color: '#7A7066',
        textAlign: 'right',
    },
    temporalFilterCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E8DFD3',
        padding: 16,
        marginBottom: 14,
        gap: 12,
    },
    temporalHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    temporalRangeSubtitle: {
        fontSize: 12,
        color: '#6C6258',
        marginTop: 2,
    },
    temporalGroupBlock: {
        gap: 6,
    },
    temporalGroupLabel: {
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1,
        color: '#8A6A4A',
    },
    temporalChip: {
        paddingVertical: 6,
        paddingHorizontal: 11,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#E2D6C5',
        backgroundColor: '#FAF7F2',
    },
    temporalChipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    temporalChipText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#4F453B',
    },
    temporalChipTextActive: {
        color: '#F8F2E9',
    },
    temporalChipGoldActive: {
        backgroundColor: '#DFBD83',
        borderColor: '#A78350',
    },
    temporalChipGoldText: {
        color: '#171411',
        fontWeight: '800',
    },
    temporalSplitRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 14,
    },
    temporalSplitCol: {
        flex: 1,
        minWidth: 260,
        gap: 6,
    },
    customDatesRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    customDateField: {
        flex: 1,
        minWidth: 180,
        gap: 4,
    },
    customDateInput: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#DFD2C0',
        borderRadius: 8,
        paddingHorizontal: 11,
        paddingVertical: 8,
        fontSize: 13,
        color: '#171411',
        fontWeight: '600',
    },
});

