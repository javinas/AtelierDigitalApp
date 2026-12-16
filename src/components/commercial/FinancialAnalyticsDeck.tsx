// ==============================================================================
// ATELIER DIGITAL — MÓDULO 07: INTELIGENCIA FINANCIERA 2.0 (OBSIDIAN & GOLD)
// Archivo: src/components/commercial/FinancialAnalyticsDeck.tsx
// ==============================================================================
// Panel ejecutivo responsive con historia completa, comparativas contra
// período anterior / YoY / Año vs Año, salud de cartera, rentabilidad por línea
// de creación, rankings de clientas y laboratorio de proyecciones 3/6/12 meses.
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import type {
    AtelierFinancialCreationItem,
    AtelierFinancialMovementPoint,
    AtelierFinancialOverview,
    CommercialCurrency,
} from '../../types/commercial';
import {
    buildAnnualSummarySeries,
    buildTimeSeriesBuckets,
    buildYearVsYearMonthlySeries,
    computeCategoryProfitability,
    computeFinancialKpiSummary,
    computeTopClientRankings,
    computeTopCreationRankings,
    isExpenseMovement,
    ResolvedFinancialPeriod,
} from '../../utils/financialAnalyticsEngine';
import { FinancialProjectionsPanel } from './FinancialProjectionsPanel';

export interface FinancialAnalyticsDeckProps {
    overview: AtelierFinancialOverview | null;
    creations: AtelierFinancialCreationItem[];
    allCleanMovements: AtelierFinancialMovementPoint[];
    periodMovements: AtelierFinancialMovementPoint[];
    compareMovements: AtelierFinancialMovementPoint[] | null;
    resolvedPeriod: ResolvedFinancialPeriod;
    compareYearA: number;
    compareYearB: number;
    activeCurrency: CommercialCurrency;
    onChangeCurrency: (currency: CommercialCurrency) => void;
    onSelectStatusFilter?: (status: 'all' | 'pending' | 'cleared') => void;
    onOpenCreation?: (creationId: string) => void;
}

type DeckSubTab = 'summary' | 'profitability' | 'projections';

const PAYMENT_METHOD_LABELS: Record<AtelierFinancialMovementPoint['payment_method'], string> = {
    transfer: 'Transferencia',
    wompi: 'Wompi',
    bold: 'Bold',
    card: 'Tarjeta',
    cash: 'Efectivo',
    other: 'Otro',
};

const MOVEMENT_TYPE_META: Record<
    AtelierFinancialMovementPoint['movement_type'],
    { label: string; isExpense: boolean; color: string }
> = {
    advance: { label: 'Anticipos', isExpense: false, color: '#DFBD83' },
    installment: { label: 'Abonos Parciales', isExpense: false, color: '#C59B5F' },
    final_payment: { label: 'Pagos Finales', isExpense: false, color: '#34D399' },
    material_purchase: { label: 'Telas e Insumos', isExpense: true, color: '#E07A7A' },
    workshop_expense: { label: 'Costos de Taller', isExpense: true, color: '#D48C6A' },
    refund: { label: 'Devoluciones', isExpense: true, color: '#F59E0B' },
};

function formatCompactMoney(amount: number, currency: CommercialCurrency): string {
    const abs = Math.abs(amount);
    const sign = amount < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) {
        return currency === 'USD'
            ? `${sign}$${(abs / 1_000).toFixed(1)}K`
            : `${sign}$${Math.round(abs / 1_000)}K`;
    }
    return `${sign}$${Math.round(abs)}`;
}

function formatFullMoney(amount: number, currency: CommercialCurrency): string {
    try {
        const formatted = new Intl.NumberFormat(currency === 'USD' ? 'en-US' : 'es-CO', {
            style: 'currency',
            currency,
            minimumFractionDigits: currency === 'USD' ? 2 : 0,
            maximumFractionDigits: currency === 'USD' ? 2 : 0,
        }).format(amount);
        return `${formatted} ${currency}`;
    } catch {
        return `${currency} ${amount.toLocaleString()}`;
    }
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
    if (points.length === 0) return '';
    if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i += 1) {
        const p0 = points[i];
        const p1 = points[i + 1];
        const cpX = ((p0.x + p1.x) / 2).toFixed(1);
        d += ` C ${cpX} ${p0.y.toFixed(1)}, ${cpX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
}

function renderDeltaBadge(
    deltaPct: number | null,
    invertPositiveGood = false
): React.ReactNode {
    if (deltaPct === null) return null;
    const isUp = deltaPct > 0;
    const isGood = invertPositiveGood ? deltaPct < 0 : deltaPct > 0;
    const color = deltaPct === 0 ? '#9C9082' : isGood ? '#34D399' : '#E07A7A';
    const arrow = deltaPct === 0 ? '•' : isUp ? '▲' : '▼';
    return (
        <View style={[styles.deltaBadge, { borderColor: color }]}>
            <Text style={[styles.deltaBadgeText, { color }]}>
                {arrow} {deltaPct > 0 ? `+${deltaPct}` : deltaPct}%
            </Text>
        </View>
    );
}

export const FinancialAnalyticsDeck: React.FC<FinancialAnalyticsDeckProps> = ({
    creations,
    allCleanMovements,
    periodMovements,
    compareMovements,
    resolvedPeriod,
    compareYearA,
    compareYearB,
    activeCurrency,
    onChangeCurrency,
    onSelectStatusFilter,
    onOpenCreation,
}) => {
    const { width } = useWindowDimensions();
    const isDesktop = width >= 1040;
    const isMobile = width < 720;

    const [activeSubTab, setActiveSubTab] = useState<DeckSubTab>('summary');
    const [selectedBucketIdx, setSelectedBucketIdx] = useState<number>(999);
    const [breakdownMode, setBreakdownMode] = useState<'methods' | 'types'>('methods');

    const kpis = useMemo(
        () =>
            computeFinancialKpiSummary(
                periodMovements,
                compareMovements,
                creations,
                activeCurrency
            ),
        [periodMovements, compareMovements, creations, activeCurrency]
    );

    const seriesBuckets = useMemo(
        () =>
            buildTimeSeriesBuckets(
                periodMovements,
                compareMovements,
                resolvedPeriod,
                activeCurrency
            ),
        [periodMovements, compareMovements, resolvedPeriod, activeCurrency]
    );

    const safeBucketIdx = Math.min(selectedBucketIdx, Math.max(0, seriesBuckets.length - 1));
    const activeBucket = seriesBuckets[safeBucketIdx] || seriesBuckets[seriesBuckets.length - 1];

    const seriesTotals = useMemo(
        () =>
            seriesBuckets.reduce(
                (acc, b) => ({
                    revenue: acc.revenue + b.revenue,
                    expenses: acc.expenses + b.expenses,
                    net: acc.net + b.net,
                }),
                { revenue: 0, expenses: 0, net: 0 }
            ),
        [seriesBuckets]
    );

    // Salud de cartera (sobre creaciones activas visibles en la moneda)
    const portfolioHealth = useMemo(() => {
        const currencyCreations = creations.filter(
            (c) => c.contract_currency === activeCurrency && c.status !== 'cancelled'
        );
        let paidCount = 0;
        let partialCount = 0;
        let unpaidCount = 0;
        let totalQuoted = 0;
        let totalPaid = 0;
        let totalPending = 0;

        for (const c of currencyCreations) {
            if (c.payment_status === 'paid_in_full') paidCount += 1;
            else if (c.payment_status === 'partially_paid') partialCount += 1;
            else unpaidCount += 1;
            totalQuoted += c.quoted_total;
            totalPaid += c.advance_paid;
            totalPending += Math.max(0, c.balance_pending);
        }

        const totalEvaluated = Math.max(1, paidCount + partialCount + unpaidCount);
        const collectionRate =
            totalQuoted > 0 ? Math.min(100, Math.round((totalPaid / totalQuoted) * 100)) : 0;

        return {
            paidCount,
            partialCount,
            unpaidCount,
            totalEvaluated,
            totalQuoted,
            totalPaid,
            totalPending,
            collectionRate,
        };
    }, [creations, activeCurrency]);

    // Distribución de flujos del período seleccionado
    const breakdownItems = useMemo(() => {
        const filtered = periodMovements.filter((m) => m.currency === activeCurrency);
        if (breakdownMode === 'methods') {
            const incomeOnly = filtered.filter((m) => !isExpenseMovement(m.movement_type));
            const map = new Map<
                AtelierFinancialMovementPoint['payment_method'],
                { amount: number; count: number }
            >();
            for (const m of incomeOnly) {
                const prev = map.get(m.payment_method) || { amount: 0, count: 0 };
                prev.amount += m.amount;
                prev.count += 1;
                map.set(m.payment_method, prev);
            }
            const total = Array.from(map.values()).reduce((acc, v) => acc + v.amount, 0);
            return Array.from(map.entries())
                .map(([key, v]) => ({
                    key,
                    label: PAYMENT_METHOD_LABELS[key] || 'Otro',
                    amount: v.amount,
                    count: v.count,
                    pct: total > 0 ? Math.round((v.amount / total) * 100) : 0,
                    color: '#DFBD83',
                }))
                .sort((a, b) => b.amount - a.amount);
        }

        const map = new Map<
            AtelierFinancialMovementPoint['movement_type'],
            { amount: number; count: number }
        >();
        for (const m of filtered) {
            const prev = map.get(m.movement_type) || { amount: 0, count: 0 };
            prev.amount += m.amount;
            prev.count += 1;
            map.set(m.movement_type, prev);
        }
        const total = Array.from(map.values()).reduce((acc, v) => acc + v.amount, 0);
        return Array.from(map.entries())
            .map(([key, v]) => {
                const meta = MOVEMENT_TYPE_META[key];
                return {
                    key,
                    label: meta?.label || key,
                    amount: v.amount,
                    count: v.count,
                    pct: total > 0 ? Math.round((v.amount / total) * 100) : 0,
                    color: meta?.color || '#DFBD83',
                };
            })
            .sort((a, b) => b.amount - a.amount);
    }, [periodMovements, activeCurrency, breakdownMode]);

    // Comparativa Anual e Histórica
    const annualSummary = useMemo(
        () => buildAnnualSummarySeries(allCleanMovements, activeCurrency),
        [allCleanMovements, activeCurrency]
    );

    const yearVsYearRows = useMemo(
        () =>
            buildYearVsYearMonthlySeries(
                allCleanMovements,
                compareYearA,
                compareYearB,
                activeCurrency
            ),
        [allCleanMovements, compareYearA, compareYearB, activeCurrency]
    );

    // Rentabilidad y Rankings
    const categoryProfitability = useMemo(
        () => computeCategoryProfitability(creations, periodMovements, activeCurrency),
        [creations, periodMovements, activeCurrency]
    );

    const topClients = useMemo(
        () => computeTopClientRankings(creations, periodMovements, activeCurrency, 5),
        [creations, periodMovements, activeCurrency]
    );

    const topCreations = useMemo(
        () => computeTopCreationRankings(creations, activeCurrency, 5),
        [creations, activeCurrency]
    );

    // Geometría SVG serie temporal
    const chartSvgGeometry = useMemo(() => {
        const W = 580;
        const H = 205;
        const padL = 54;
        const padR = 20;
        const padT = 22;
        const padB = 30;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const baselineY = padT + plotH;

        const maxValue = Math.max(
            ...seriesBuckets.map((b) =>
                Math.max(b.revenue, b.expenses, b.compareRevenue ?? 0)
            ),
            1
        );
        const niceMax = maxValue <= 1 ? 100 : maxValue * 1.15;

        const xAt = (idx: number) =>
            seriesBuckets.length <= 1
                ? padL + plotW / 2
                : padL + (plotW * idx) / (seriesBuckets.length - 1);

        const revPts = seriesBuckets.map((b, idx) => ({
            x: xAt(idx),
            y: baselineY - (b.revenue / niceMax) * plotH,
        }));
        const expPts = seriesBuckets.map((b, idx) => ({
            x: xAt(idx),
            y: baselineY - (b.expenses / niceMax) * plotH,
        }));
        const cmpPts = seriesBuckets
            .map((b, idx) =>
                b.compareRevenue !== null
                    ? {
                          x: xAt(idx),
                          y: baselineY - (b.compareRevenue / niceMax) * plotH,
                      }
                    : null
            )
            .filter((p): p is { x: number; y: number } => Boolean(p));

        const revLine = buildSmoothPath(revPts);
        const revArea =
            revPts.length > 1
                ? `${revLine} L ${revPts[revPts.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${revPts[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
                : '';
        const expLine = buildSmoothPath(expPts);
        const cmpLine = cmpPts.length > 0 ? buildSmoothPath(cmpPts) : '';

        const yTicks = [0, 0.5, 1].map((ratio) => ({
            y: baselineY - ratio * plotH,
            label: formatCompactMoney(maxValue <= 1 ? 0 : niceMax * ratio, activeCurrency),
        }));

        return {
            W,
            H,
            padL,
            padR,
            padT,
            baselineY,
            revPts,
            expPts,
            cmpPts,
            revLine,
            revArea,
            expLine,
            cmpLine,
            yTicks,
        };
    }, [seriesBuckets, activeCurrency]);

    // Anillo Radial Salud Cartera
    const donutGeometry = useMemo(() => {
        const radius = 58;
        const circumference = 2 * Math.PI * radius;
        const total = Math.max(1, portfolioHealth.totalEvaluated);
        const paidLen = (portfolioHealth.paidCount / total) * circumference;
        const partialLen = (portfolioHealth.partialCount / total) * circumference;
        const unpaidLen = (portfolioHealth.unpaidCount / total) * circumference;
        const innerR = 44;
        const innerCirc = 2 * Math.PI * innerR;
        const innerFill = (portfolioHealth.collectionRate / 100) * innerCirc;

        return {
            radius,
            circumference,
            paidLen,
            partialLen,
            unpaidLen,
            innerR,
            innerCirc,
            innerFill,
        };
    }, [portfolioHealth]);

    return (
        <View style={styles.deckShell}>
            {/* CABECERA TELEMÉTRICA OBSIDIAN */}
            <View style={[styles.deckHeader, isMobile && styles.deckHeaderMobile]}>
                <View style={styles.deckTitleCol}>
                    <View style={styles.liveChipRow}>
                        <View style={styles.livePulseDot} />
                        <Text style={styles.liveChipText}>
                            INTELIGENCIA FINANCIERA 2.0 · {resolvedPeriod.label.toUpperCase()}
                        </Text>
                    </View>
                    <Text style={styles.deckHeading}>Inteligencia Financiera del Atelier</Text>
                    <Text style={styles.deckSubheading}>
                        Historia completa, comparativas entre períodos/años, rentabilidad por línea y proyecciones reales en {activeCurrency}.
                    </Text>
                </View>

                {/* SELECTOR BIMONEDA NATIVO LIMPIO */}
                <View style={styles.currencySwitchBox}>
                    <Text style={styles.currencySwitchLabel}>MONEDA NATIVA</Text>
                    <View style={styles.currencyPillsRow}>
                        {(['COP', 'USD'] as const).map((curr) => {
                            const active = activeCurrency === curr;
                            return (
                                <TouchableOpacity
                                    key={curr}
                                    onPress={() => onChangeCurrency(curr)}
                                    style={[styles.currencyPill, active && styles.currencyPillActive]}
                                    activeOpacity={0.85}
                                >
                                    <Text
                                        style={[
                                            styles.currencyPillText,
                                            active && styles.currencyPillTextActive,
                                        ]}
                                    >
                                        {curr === 'COP' ? 'COP ($)' : 'USD (US$)'}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            </View>

            {/* SUB-NAVEGACIÓN DE INTELIGENCIA FINANCIERA */}
            <View style={styles.subTabsRow}>
                {(
                    [
                        { id: 'summary', label: '📊 Resumen & Comparativas' },
                        { id: 'profitability', label: '✦ Rentabilidad & Rankings' },
                        { id: 'projections', label: '🔮 Proyecciones & Escenarios' },
                    ] as const
                ).map((tab) => {
                    const active = activeSubTab === tab.id;
                    return (
                        <TouchableOpacity
                            key={tab.id}
                            onPress={() => setActiveSubTab(tab.id)}
                            style={[styles.subTabBtn, active && styles.subTabBtnActive]}
                            activeOpacity={0.85}
                        >
                            <Text
                                style={[
                                    styles.subTabText,
                                    active && styles.subTabTextActive,
                                ]}
                            >
                                {tab.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            {/* ================================================================= */}
            {/* PESTAÑA 1: RESUMEN EJECUTIVO, COMPARATIVAS Y SALUD DE CARTERA     */}
            {/* ================================================================= */}
            {activeSubTab === 'summary' ? (
                <>
                    {/* 6 TARJETAS KPI EJECUTIVAS CON VARIACIÓN VS PERÍODO COMPARADO */}
                    <View
                        style={[
                            styles.execKpiGrid,
                            Platform.OS === 'web' &&
                                isDesktop &&
                                ({
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                                    gap: 12,
                                } as any),
                        ]}
                    >
                        <View style={styles.execKpiCard}>
                            <View style={styles.execKpiTop}>
                                <Text style={styles.execKpiLabel}>INGRESOS DEL PERÍODO</Text>
                                {renderDeltaBadge(kpis.revenue.deltaPct)}
                            </View>
                            <Text style={[styles.execKpiValue, { color: '#DFBD83' }]}>
                                {formatFullMoney(kpis.revenue.value, activeCurrency)}
                            </Text>
                            <Text style={styles.execKpiSub}>
                                {kpis.revenue.previousValue !== null
                                    ? `Anterior: ${formatCompactMoney(kpis.revenue.previousValue, activeCurrency)}`
                                    : `${kpis.movementsCount} mov. en período`}
                            </Text>
                        </View>

                        <View style={styles.execKpiCard}>
                            <View style={styles.execKpiTop}>
                                <Text style={styles.execKpiLabel}>EGRESOS (TELAS Y TALLER)</Text>
                                {renderDeltaBadge(kpis.expenses.deltaPct, true)}
                            </View>
                            <Text style={[styles.execKpiValue, { color: '#E07A7A' }]}>
                                {formatFullMoney(kpis.expenses.value, activeCurrency)}
                            </Text>
                            <Text style={styles.execKpiSub}>
                                {kpis.expenses.previousValue !== null
                                    ? `Anterior: ${formatCompactMoney(kpis.expenses.previousValue, activeCurrency)}`
                                    : 'Insumos, maquila y devoluciones'}
                            </Text>
                        </View>

                        <View style={styles.execKpiCard}>
                            <View style={styles.execKpiTop}>
                                <Text style={styles.execKpiLabel}>UTILIDAD NETA DE CAJA</Text>
                                {renderDeltaBadge(kpis.netProfit.deltaPct)}
                            </View>
                            <Text
                                style={[
                                    styles.execKpiValue,
                                    {
                                        color:
                                            kpis.netProfit.value >= 0 ? '#34D399' : '#E07A7A',
                                    },
                                ]}
                            >
                                {formatFullMoney(kpis.netProfit.value, activeCurrency)}
                            </Text>
                            <Text style={styles.execKpiSub}>
                                Margen neto: {kpis.netMarginPct.value}%
                                {kpis.netMarginPct.deltaPoints !== null
                                    ? ` (${kpis.netMarginPct.deltaPoints > 0 ? '+' : ''}${kpis.netMarginPct.deltaPoints} pts)`
                                    : ''}
                            </Text>
                        </View>

                        <View style={styles.execKpiCard}>
                            <View style={styles.execKpiTop}>
                                <Text style={styles.execKpiLabel}>CARTERA POR COBRAR</Text>
                            </View>
                            <Text style={styles.execKpiValue}>
                                {formatFullMoney(kpis.pendingReceivables, activeCurrency)}
                            </Text>
                            <Text style={styles.execKpiSub}>
                                Saldo vigente en {activeCurrency}
                            </Text>
                        </View>

                        <View style={styles.execKpiCard}>
                            <View style={styles.execKpiTop}>
                                <Text style={styles.execKpiLabel}>TICKET PROMEDIO</Text>
                            </View>
                            <Text style={styles.execKpiValue}>
                                {formatFullMoney(kpis.avgTicket, activeCurrency)}
                            </Text>
                            <Text style={styles.execKpiSub}>
                                Valor medio por encargo cotizado
                            </Text>
                        </View>

                        <View style={styles.execKpiCard}>
                            <View style={styles.execKpiTop}>
                                <Text style={styles.execKpiLabel}>TASA DE RECAUDO GLOBAL</Text>
                            </View>
                            <Text style={[styles.execKpiValue, { color: '#34D399' }]}>
                                {kpis.collectionRatePct}%
                            </Text>
                            <Text style={styles.execKpiSub}>
                                {portfolioHealth.paidCount} paz y salvo · {portfolioHealth.partialCount} con anticipo
                            </Text>
                        </View>
                    </View>

                    {/* FILA 1: CURVA HISTÓRICA + SALUD DE CARTERA */}
                    <View
                        style={[
                            styles.rowGrid,
                            Platform.OS === 'web' &&
                                isDesktop &&
                                ({
                                    display: 'grid',
                                    gridTemplateColumns: 'minmax(0, 1.55fr) minmax(0, 1fr)',
                                    gap: 16,
                                } as any),
                        ]}
                    >
                        <View style={styles.glassPanel}>
                            <View style={styles.panelHeaderRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.panelEyebrow}>
                                        01 · TRAYECTORIA DE LIQUIDEZ ({resolvedPeriod.effectiveGranularity.toUpperCase()})
                                    </Text>
                                    <Text style={styles.panelTitle}>
                                        Flujo de Caja · {resolvedPeriod.label}
                                    </Text>
                                </View>
                                <View style={styles.legendRow}>
                                    <View style={styles.legendItem}>
                                        <View style={[styles.legendDot, { backgroundColor: '#DFBD83' }]} />
                                        <Text style={styles.legendText}>Recaudos</Text>
                                    </View>
                                    <View style={styles.legendItem}>
                                        <View style={[styles.legendDot, { backgroundColor: '#E07A7A' }]} />
                                        <Text style={styles.legendText}>Egresos</Text>
                                    </View>
                                    {chartSvgGeometry.cmpPts.length > 0 ? (
                                        <View style={styles.legendItem}>
                                            <View style={[styles.legendDot, { backgroundColor: '#60A5FA' }]} />
                                            <Text style={styles.legendText}>Comparado</Text>
                                        </View>
                                    ) : null}
                                </View>
                            </View>

                            <View style={styles.hudReadoutStrip}>
                                <View style={styles.hudMetric}>
                                    <Text style={styles.hudMetricLabel}>PUNTO SELECCIONADO</Text>
                                    <Text style={styles.hudMetricMonth}>
                                        {activeBucket?.label || '—'} · {activeCurrency}
                                    </Text>
                                </View>
                                <View style={styles.hudMetric}>
                                    <Text style={styles.hudMetricLabel}>RECAUDOS</Text>
                                    <Text style={[styles.hudMetricVal, { color: '#DFBD83' }]}>
                                        {formatFullMoney(activeBucket?.revenue || 0, activeCurrency)}
                                    </Text>
                                </View>
                                <View style={styles.hudMetric}>
                                    <Text style={styles.hudMetricLabel}>EGRESOS</Text>
                                    <Text style={[styles.hudMetricVal, { color: '#E07A7A' }]}>
                                        {formatFullMoney(activeBucket?.expenses || 0, activeCurrency)}
                                    </Text>
                                </View>
                                <View style={styles.hudMetric}>
                                    <Text style={styles.hudMetricLabel}>BALANCE PERÍODO</Text>
                                    <Text
                                        style={[
                                            styles.hudMetricVal,
                                            {
                                                color:
                                                    seriesTotals.net >= 0 ? '#34D399' : '#E07A7A',
                                            },
                                        ]}
                                    >
                                        {formatCompactMoney(seriesTotals.net, activeCurrency)}
                                    </Text>
                                </View>
                            </View>

                            {Platform.OS === 'web' ? (
                                <View style={styles.svgHost}>
                                    <svg
                                        viewBox={`0 0 ${chartSvgGeometry.W} ${chartSvgGeometry.H}`}
                                        width="100%"
                                        height="205"
                                        style={{ overflow: 'visible', display: 'block' }}
                                    >
                                        <defs>
                                            <linearGradient id="m07GoldAura2" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="#DFBD83" stopOpacity="0.38" />
                                                <stop offset="75%" stopColor="#C9A46C" stopOpacity="0.06" />
                                                <stop offset="100%" stopColor="#171411" stopOpacity="0.0" />
                                            </linearGradient>
                                        </defs>

                                        {chartSvgGeometry.yTicks.map((tick, idx) => (
                                            <g key={`ytick-${idx}`}>
                                                <line
                                                    x1={chartSvgGeometry.padL}
                                                    y1={tick.y}
                                                    x2={chartSvgGeometry.W - chartSvgGeometry.padR}
                                                    y2={tick.y}
                                                    stroke="rgba(223, 189, 131, 0.12)"
                                                    strokeDasharray={idx === 0 ? undefined : '4 5'}
                                                    strokeWidth="1"
                                                />
                                                <text
                                                    x={chartSvgGeometry.padL - 8}
                                                    y={tick.y + 4}
                                                    textAnchor="end"
                                                    fill="#9C9082"
                                                    fontSize="10"
                                                    fontFamily="ui-monospace, monospace"
                                                >
                                                    {tick.label}
                                                </text>
                                            </g>
                                        ))}

                                        {chartSvgGeometry.revArea ? (
                                            <path d={chartSvgGeometry.revArea} fill="url(#m07GoldAura2)" />
                                        ) : null}

                                        {chartSvgGeometry.cmpLine ? (
                                            <path
                                                d={chartSvgGeometry.cmpLine}
                                                fill="none"
                                                stroke="#60A5FA"
                                                strokeWidth="1.9"
                                                strokeDasharray="5 4"
                                                strokeLinecap="round"
                                            />
                                        ) : null}

                                        {chartSvgGeometry.expLine ? (
                                            <path
                                                d={chartSvgGeometry.expLine}
                                                fill="none"
                                                stroke="#E07A7A"
                                                strokeWidth="2"
                                                strokeDasharray="5 4"
                                                strokeLinecap="round"
                                            />
                                        ) : null}

                                        {chartSvgGeometry.revLine ? (
                                            <path
                                                d={chartSvgGeometry.revLine}
                                                fill="none"
                                                stroke="#DFBD83"
                                                strokeWidth="2.8"
                                                strokeLinecap="round"
                                            />
                                        ) : null}

                                        {seriesBuckets.map((bucket, idx) => {
                                            const pt = chartSvgGeometry.revPts[idx];
                                            const ept = chartSvgGeometry.expPts[idx];
                                            if (!pt) return null;
                                            const isSelected = idx === safeBucketIdx;
                                            const step = Math.max(1, Math.ceil(seriesBuckets.length / 10));
                                            const showLabel =
                                                seriesBuckets.length <= 12 || idx % step === 0 || isSelected;
                                            return (
                                                <g
                                                    key={`pt-${bucket.key}`}
                                                    onClick={() => setSelectedBucketIdx(idx)}
                                                    style={{ cursor: 'pointer' }}
                                                >
                                                    {ept && bucket.expenses > 0 ? (
                                                        <circle
                                                            cx={ept.x}
                                                            cy={ept.y}
                                                            r={isSelected ? 4.2 : 2.8}
                                                            fill="#E07A7A"
                                                        />
                                                    ) : null}
                                                    <circle
                                                        cx={pt.x}
                                                        cy={pt.y}
                                                        r={isSelected ? 5.5 : 3.5}
                                                        fill={isSelected ? '#FCF6BA' : '#DFBD83'}
                                                        stroke="#171411"
                                                        strokeWidth="1.5"
                                                    />
                                                    {showLabel ? (
                                                        <text
                                                            x={pt.x}
                                                            y={chartSvgGeometry.H - 6}
                                                            textAnchor="middle"
                                                            fill={isSelected ? '#FCF6BA' : '#8D8173'}
                                                            fontSize="9.5"
                                                            fontWeight={isSelected ? '700' : '500'}
                                                        >
                                                            {bucket.label}
                                                        </text>
                                                    ) : null}
                                                </g>
                                            );
                                        })}
                                    </svg>
                                </View>
                            ) : null}

                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.monthPillsScroll}
                            >
                                {seriesBuckets.map((b, idx) => {
                                    const active = idx === safeBucketIdx;
                                    return (
                                        <TouchableOpacity
                                            key={b.key}
                                            onPress={() => setSelectedBucketIdx(idx)}
                                            style={[styles.monthPill, active && styles.monthPillActive]}
                                        >
                                            <Text
                                                style={[
                                                    styles.monthPillText,
                                                    active && styles.monthPillTextActive,
                                                ]}
                                            >
                                                {b.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>

                        {/* GRÁFICO 2: ANILLO RADIAL SALUD DE CARTERA */}
                        <View style={styles.glassPanel}>
                            <View style={styles.panelHeaderRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.panelEyebrow}>02 · SALUD DE CARTERA</Text>
                                    <Text style={styles.panelTitle}>Recaudo & Paz y Salvo</Text>
                                </View>
                                <View style={styles.microTag}>
                                    <Text style={styles.microTagText}>{activeCurrency}</Text>
                                </View>
                            </View>

                            <View style={styles.donutLayout}>
                                <View style={styles.donutSvgWrap}>
                                    {Platform.OS === 'web' ? (
                                        <svg width="156" height="156" viewBox="0 0 156 156">
                                            <circle
                                                cx="78"
                                                cy="78"
                                                r={donutGeometry.radius}
                                                fill="none"
                                                stroke="rgba(255,255,255,0.07)"
                                                strokeWidth="10"
                                            />
                                            {donutGeometry.paidLen > 0 ? (
                                                <circle
                                                    cx="78"
                                                    cy="78"
                                                    r={donutGeometry.radius}
                                                    fill="none"
                                                    stroke="#34D399"
                                                    strokeWidth="10"
                                                    strokeDasharray={`${donutGeometry.paidLen} ${donutGeometry.circumference}`}
                                                    transform="rotate(-90 78 78)"
                                                />
                                            ) : null}
                                            {donutGeometry.partialLen > 0 ? (
                                                <circle
                                                    cx="78"
                                                    cy="78"
                                                    r={donutGeometry.radius}
                                                    fill="none"
                                                    stroke="#DFBD83"
                                                    strokeWidth="10"
                                                    strokeDasharray={`${donutGeometry.partialLen} ${donutGeometry.circumference}`}
                                                    strokeDashoffset={-donutGeometry.paidLen}
                                                    transform="rotate(-90 78 78)"
                                                />
                                            ) : null}
                                            {donutGeometry.unpaidLen > 0 ? (
                                                <circle
                                                    cx="78"
                                                    cy="78"
                                                    r={donutGeometry.radius}
                                                    fill="none"
                                                    stroke="#6E5F4F"
                                                    strokeWidth="10"
                                                    strokeDasharray={`${donutGeometry.unpaidLen} ${donutGeometry.circumference}`}
                                                    strokeDashoffset={-(donutGeometry.paidLen + donutGeometry.partialLen)}
                                                    transform="rotate(-90 78 78)"
                                                />
                                            ) : null}
                                            <circle
                                                cx="78"
                                                cy="78"
                                                r={donutGeometry.innerR}
                                                fill="none"
                                                stroke="rgba(223,189,131,0.14)"
                                                strokeWidth="4"
                                            />
                                            <circle
                                                cx="78"
                                                cy="78"
                                                r={donutGeometry.innerR}
                                                fill="none"
                                                stroke="#DFBD83"
                                                strokeWidth="4"
                                                strokeDasharray={`${donutGeometry.innerFill} ${donutGeometry.innerCirc}`}
                                                transform="rotate(-90 78 78)"
                                            />
                                            <text
                                                x="78"
                                                y="75"
                                                textAnchor="middle"
                                                fill="#FAF7F2"
                                                fontSize="24"
                                                fontWeight="800"
                                            >
                                                {portfolioHealth.collectionRate}%
                                            </text>
                                            <text
                                                x="78"
                                                y="94"
                                                textAnchor="middle"
                                                fill="#C9A46C"
                                                fontSize="9"
                                                fontWeight="700"
                                            >
                                                RECAUDADO
                                            </text>
                                        </svg>
                                    ) : (
                                        <View style={styles.nativeRingFallback}>
                                            <Text style={styles.nativeRingPct}>
                                                {portfolioHealth.collectionRate}%
                                            </Text>
                                            <Text style={styles.nativeRingLabel}>RECAUDADO</Text>
                                        </View>
                                    )}
                                </View>

                                <View style={styles.donutStatsCol}>
                                    <TouchableOpacity
                                        onPress={() => onSelectStatusFilter?.('cleared')}
                                        style={styles.donutStatRow}
                                    >
                                        <View style={[styles.statDot, { backgroundColor: '#34D399' }]} />
                                        <Text style={styles.statRowLabel}>Paz y Salvo</Text>
                                        <Text style={styles.statRowVal}>{portfolioHealth.paidCount}</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={() => onSelectStatusFilter?.('pending')}
                                        style={styles.donutStatRow}
                                    >
                                        <View style={[styles.statDot, { backgroundColor: '#DFBD83' }]} />
                                        <Text style={styles.statRowLabel}>Con Anticipo</Text>
                                        <Text style={styles.statRowVal}>{portfolioHealth.partialCount}</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={() => onSelectStatusFilter?.('pending')}
                                        style={styles.donutStatRow}
                                    >
                                        <View style={[styles.statDot, { backgroundColor: '#7B6D5E' }]} />
                                        <Text style={styles.statRowLabel}>Sin Pago</Text>
                                        <Text style={styles.statRowVal}>{portfolioHealth.unpaidCount}</Text>
                                    </TouchableOpacity>
                                    <View style={styles.donutSummaryDivider} />
                                    <View style={styles.donutTotalsRow}>
                                        <Text style={styles.donutTotalLabel}>Cotizado ({activeCurrency})</Text>
                                        <Text style={styles.donutTotalValue}>
                                            {formatCompactMoney(portfolioHealth.totalQuoted, activeCurrency)}
                                        </Text>
                                    </View>
                                    <View style={styles.donutTotalsRow}>
                                        <Text style={styles.donutTotalLabel}>Saldo Pendiente</Text>
                                        <Text style={[styles.donutTotalValue, { color: '#DFBD83' }]}>
                                            {formatCompactMoney(portfolioHealth.totalPending, activeCurrency)}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        </View>
                    </View>

                    {/* FILA 2: COMPARATIVA ANUAL / HISTORIA POR AÑO + DISTRIBUCIÓN DE FLUJOS */}
                    <View
                        style={[
                            styles.rowGrid,
                            Platform.OS === 'web' &&
                                isDesktop &&
                                ({
                                    display: 'grid',
                                    gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)',
                                    gap: 16,
                                } as any),
                        ]}
                    >
                        {/* 03: COMPARATIVA ANUAL (AÑO VS AÑO O HISTORIA POR AÑOS) */}
                        <View style={styles.glassPanel}>
                            <View style={styles.panelHeaderRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.panelEyebrow}>
                                        03 · HISTORIA Y COMPARATIVA ANUAL
                                    </Text>
                                    <Text style={styles.panelTitle}>
                                        {resolvedPeriod.compareMode === 'year_vs_year'
                                            ? `Comparativa Mensual ${compareYearA} vs ${compareYearB}`
                                            : `Resumen Anual del Atelier (${activeCurrency})`}
                                    </Text>
                                </View>
                            </View>

                            {resolvedPeriod.compareMode === 'year_vs_year' ? (
                                <View style={styles.capsuleList}>
                                    {yearVsYearRows.map((row) => {
                                        const maxYoy = Math.max(
                                            ...yearVsYearRows.map((r) =>
                                                Math.max(r.yearARevenue, r.yearBRevenue)
                                            ),
                                            1
                                        );
                                        const pctA = Math.round((row.yearARevenue / maxYoy) * 100);
                                        const pctB = Math.round((row.yearBRevenue / maxYoy) * 100);
                                        return (
                                            <View key={row.monthIndex} style={styles.yoyRow}>
                                                <Text style={styles.yoyMonth}>{row.label}</Text>
                                                <View style={styles.yoyBarsCol}>
                                                    <View style={styles.yoyBarTrack}>
                                                        <View
                                                            style={[
                                                                styles.yoyBarA,
                                                                { width: `${Math.max(row.yearARevenue > 0 ? 4 : 0, pctA)}%` },
                                                            ]}
                                                        />
                                                    </View>
                                                    <View style={styles.yoyBarTrack}>
                                                        <View
                                                            style={[
                                                                styles.yoyBarB,
                                                                { width: `${Math.max(row.yearBRevenue > 0 ? 4 : 0, pctB)}%` },
                                                            ]}
                                                        />
                                                    </View>
                                                </View>
                                                <View style={styles.yoyValsCol}>
                                                    <Text style={styles.yoyValA}>
                                                        {compareYearA}: {formatCompactMoney(row.yearARevenue, activeCurrency)}
                                                    </Text>
                                                    <Text style={styles.yoyValB}>
                                                        {compareYearB}: {formatCompactMoney(row.yearBRevenue, activeCurrency)}
                                                    </Text>
                                                </View>
                                            </View>
                                        );
                                    })}
                                </View>
                            ) : annualSummary.length === 0 ? (
                                <View style={styles.panelEmptyBox}>
                                    <Text style={styles.panelEmptyStar}>✦</Text>
                                    <Text style={styles.panelEmptyText}>
                                        Aún no hay movimientos históricos registrados en {activeCurrency}.
                                    </Text>
                                </View>
                            ) : (
                                <View style={styles.capsuleList}>
                                    {annualSummary.map((row) => (
                                        <View key={row.year} style={styles.annualRow}>
                                            <View style={styles.annualRowTop}>
                                                <Text style={styles.annualYear}>Año {row.year}</Text>
                                                <Text style={styles.annualNet}>
                                                    Neto: {formatFullMoney(row.net, activeCurrency)} ·{' '}
                                                    {row.marginPct}% margen
                                                </Text>
                                            </View>
                                            <Text style={styles.annualSub}>
                                                Recaudos: {formatFullMoney(row.revenue, activeCurrency)} ·
                                                Egresos: {formatFullMoney(row.expenses, activeCurrency)} ({row.movementsCount} mov.)
                                            </Text>
                                        </View>
                                    ))}
                                </View>
                            )}
                        </View>

                        {/* 04: CANALES DE RECAUDO Y CONCEPTOS DEL PERÍODO */}
                        <View style={styles.glassPanel}>
                            <View style={styles.panelHeaderRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.panelEyebrow}>04 · DISTRIBUCIÓN DE FLUJOS</Text>
                                    <Text style={styles.panelTitle}>
                                        {breakdownMode === 'methods'
                                            ? `Canales de Recaudo · ${resolvedPeriod.label}`
                                            : `Conceptos · ${resolvedPeriod.label}`}
                                    </Text>
                                </View>

                                <View style={styles.miniSwitchRow}>
                                    <TouchableOpacity
                                        onPress={() => setBreakdownMode('methods')}
                                        style={[
                                            styles.miniSwitchBtn,
                                            breakdownMode === 'methods' && styles.miniSwitchBtnActive,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.miniSwitchText,
                                                breakdownMode === 'methods' && styles.miniSwitchTextActive,
                                            ]}
                                        >
                                            Canales
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={() => setBreakdownMode('types')}
                                        style={[
                                            styles.miniSwitchBtn,
                                            breakdownMode === 'types' && styles.miniSwitchBtnActive,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.miniSwitchText,
                                                breakdownMode === 'types' && styles.miniSwitchTextActive,
                                            ]}
                                        >
                                            Conceptos
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {breakdownItems.length === 0 ? (
                                <View style={styles.panelEmptyBox}>
                                    <Text style={styles.panelEmptyStar}>✦</Text>
                                    <Text style={styles.panelEmptyText}>
                                        Sin movimientos registrados en {activeCurrency} para{' '}
                                        {resolvedPeriod.label}.
                                    </Text>
                                </View>
                            ) : (
                                <View style={styles.capsuleList}>
                                    {breakdownItems.slice(0, 6).map((item) => (
                                        <View key={item.key} style={styles.capsuleItem}>
                                            <View style={styles.capsuleLabelRow}>
                                                <Text style={styles.capsuleName}>
                                                    {item.label}{' '}
                                                    <Text style={styles.capsuleCount}>({item.count})</Text>
                                                </Text>
                                                <Text style={styles.capsuleAmount}>
                                                    {formatFullMoney(item.amount, activeCurrency)}{' '}
                                                    <Text style={styles.capsulePct}>· {item.pct}%</Text>
                                                </Text>
                                            </View>
                                            <View style={styles.capsuleTrack}>
                                                <View
                                                    style={[
                                                        styles.capsuleFill,
                                                        {
                                                            width: `${Math.max(4, item.pct)}%`,
                                                            backgroundColor: item.color,
                                                        },
                                                    ]}
                                                />
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            )}
                        </View>
                    </View>
                </>
            ) : null}

            {/* ================================================================= */}
            {/* PESTAÑA 2: RENTABILIDAD POR LÍNEA DE CREACIÓN & RANKINGS          */}
            {/* ================================================================= */}
            {activeSubTab === 'profitability' ? (
                <View style={{ gap: 16 }}>
                    <View style={styles.glassPanel}>
                        <View style={styles.panelHeaderRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.panelEyebrow}>
                                    RENTABILIDAD POR CATEGORÍA DE DISEÑO
                                </Text>
                                <Text style={styles.panelTitle}>
                                    Márgenes por Línea de Creación ({resolvedPeriod.label})
                                </Text>
                            </View>
                            <View style={styles.microTag}>
                                <Text style={styles.microTagText}>{activeCurrency}</Text>
                            </View>
                        </View>

                        {categoryProfitability.length === 0 ? (
                            <View style={styles.panelEmptyBox}>
                                <Text style={styles.panelEmptyText}>
                                    No hay encargos cotizados o movimientos en {activeCurrency} para calcular rentabilidad por línea.
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.capsuleList}>
                                {categoryProfitability.map((cat) => (
                                    <View key={cat.categoryKey} style={styles.annualRow}>
                                        <View style={styles.annualRowTop}>
                                            <Text style={styles.annualYear}>
                                                {cat.label} ({cat.creationsCount})
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.annualNet,
                                                    {
                                                        color:
                                                            cat.netProfit >= 0 ? '#34D399' : '#E07A7A',
                                                    },
                                                ]}
                                            >
                                                Utilidad: {formatFullMoney(cat.netProfit, activeCurrency)} ·{' '}
                                                {cat.marginPct}% margen
                                            </Text>
                                        </View>
                                        <Text style={styles.annualSub}>
                                            Cotizado: {formatCompactMoney(cat.quoted, activeCurrency)} ·
                                            Recaudado: {formatCompactMoney(cat.collected, activeCurrency)} ·
                                            Egresos: {formatCompactMoney(cat.expenses, activeCurrency)}
                                        </Text>
                                        <View style={[styles.capsuleTrack, { marginTop: 6 }]}>
                                            <View
                                                style={[
                                                    styles.capsuleFill,
                                                    {
                                                        width: `${Math.max(4, Math.min(100, Math.max(0, cat.marginPct)))}%`,
                                                        backgroundColor:
                                                            cat.marginPct >= 40 ? '#34D399' : '#DFBD83',
                                                    },
                                                ]}
                                            />
                                        </View>
                                    </View>
                                ))}
                            </View>
                        )}
                    </View>

                    <View
                        style={[
                            styles.rowGrid,
                            Platform.OS === 'web' &&
                                isDesktop &&
                                ({
                                    display: 'grid',
                                    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
                                    gap: 16,
                                } as any),
                        ]}
                    >
                        <View style={styles.glassPanel}>
                            <Text style={styles.panelEyebrow}>TOP CLIENTAS POR RECAUDO</Text>
                            <Text style={styles.panelTitle}>Principales Clientas ({activeCurrency})</Text>
                            {topClients.length === 0 ? (
                                <Text style={styles.panelEmptyText}>Sin datos en este período.</Text>
                            ) : (
                                <View style={styles.capsuleList}>
                                    {topClients.map((cl, idx) => (
                                        <View key={cl.clientName} style={styles.annualRow}>
                                            <View style={styles.annualRowTop}>
                                                <Text style={styles.annualYear}>
                                                    #{idx + 1} · {cl.clientName}
                                                </Text>
                                                <Text style={[styles.annualNet, { color: '#DFBD83' }]}>
                                                    {formatFullMoney(cl.collected, activeCurrency)}
                                                </Text>
                                            </View>
                                            <Text style={styles.annualSub}>
                                                {cl.creationsCount} prenda(s) · Cotizado:{' '}
                                                {formatCompactMoney(cl.quoted, activeCurrency)} ·{' '}
                                                {cl.collectionPct}% cobrado
                                            </Text>
                                        </View>
                                    ))}
                                </View>
                            )}
                        </View>

                        <View style={styles.glassPanel}>
                            <Text style={styles.panelEyebrow}>TOP CREACIONES DEL ATELIER</Text>
                            <Text style={styles.panelTitle}>Cotizado vs Recaudado</Text>
                            {topCreations.length === 0 ? (
                                <Text style={styles.panelEmptyText}>Sin encargos cotizados en {activeCurrency}.</Text>
                            ) : (
                                <View style={styles.capsuleList}>
                                    {topCreations.map((c) => (
                                        <TouchableOpacity
                                            key={c.id}
                                            onPress={() => onOpenCreation?.(c.id)}
                                            disabled={!onOpenCreation}
                                            style={styles.annualRow}
                                            activeOpacity={0.8}
                                        >
                                            <View style={styles.annualRowTop}>
                                                <Text style={styles.annualYear} numberOfLines={1}>
                                                    {c.name}
                                                </Text>
                                                <Text style={[styles.annualNet, { color: '#34D399' }]}>
                                                    {c.collectionPct}%
                                                </Text>
                                            </View>
                                            <Text style={styles.annualSub}>
                                                {c.clientName} · {formatCompactMoney(c.collected, activeCurrency)} /{' '}
                                                {formatCompactMoney(c.quoted, activeCurrency)}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            )}
                        </View>
                    </View>
                </View>
            ) : null}

            {/* ================================================================= */}
            {/* PESTAÑA 3: PROYECCIONES & ESCENARIOS                              */}
            {/* ================================================================= */}
            {activeSubTab === 'projections' ? (
                <FinancialProjectionsPanel
                    allCleanMovements={allCleanMovements}
                    visibleCreations={creations}
                    currency={activeCurrency}
                />
            ) : null}
        </View>
    );
};

const styles = StyleSheet.create({
    deckShell: {
        backgroundColor: '#13110E',
        borderRadius: 18,
        padding: 20,
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.28)',
        gap: 16,
        marginBottom: 18,
    },
    deckHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 14,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(201, 164, 108, 0.16)',
        paddingBottom: 14,
    },
    deckHeaderMobile: {
        flexDirection: 'column',
        alignItems: 'flex-start',
    },
    deckTitleCol: {
        flex: 1,
        gap: 4,
    },
    liveChipRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    livePulseDot: {
        width: 8,
        height: 8,
        borderRadius: 999,
        backgroundColor: '#34D399',
    },
    liveChipText: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.4,
        color: '#DFBD83',
    },
    deckHeading: {
        fontFamily: 'serif',
        fontSize: 22,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    deckSubheading: {
        fontSize: 12.5,
        color: '#A89F94',
        lineHeight: 18,
    },
    currencySwitchBox: {
        alignItems: 'flex-end',
        gap: 5,
    },
    currencySwitchLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: '#8D8173',
    },
    currencyPillsRow: {
        flexDirection: 'row',
        backgroundColor: '#1B1714',
        borderRadius: 999,
        padding: 3,
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.24)',
        gap: 4,
    },
    currencyPill: {
        paddingVertical: 6,
        paddingHorizontal: 14,
        borderRadius: 999,
    },
    currencyPillActive: {
        backgroundColor: '#DFBD83',
    },
    currencyPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#C7BBAE',
    },
    currencyPillTextActive: {
        color: '#171411',
    },
    subTabsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    subTabBtn: {
        paddingVertical: 9,
        paddingHorizontal: 15,
        borderRadius: 10,
        backgroundColor: '#191512',
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.2)',
    },
    subTabBtnActive: {
        backgroundColor: '#DFBD83',
        borderColor: '#DFBD83',
    },
    subTabText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#D7C7B2',
    },
    subTabTextActive: {
        color: '#171411',
    },
    execKpiGrid: {
        gap: 12,
    },
    execKpiCard: {
        backgroundColor: '#191512',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.18)',
        gap: 4,
    },
    execKpiTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    execKpiLabel: {
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1,
        color: '#9C9082',
        flex: 1,
    },
    execKpiValue: {
        fontFamily: 'serif',
        fontSize: 20,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    execKpiSub: {
        fontSize: 11,
        color: '#A89F94',
    },
    deltaBadge: {
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    deltaBadgeText: {
        fontSize: 10,
        fontWeight: '800',
    },
    rowGrid: {
        gap: 16,
    },
    glassPanel: {
        backgroundColor: '#191512',
        borderRadius: 14,
        padding: 18,
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.18)',
        gap: 14,
    },
    panelHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 10,
        flexWrap: 'wrap',
    },
    panelEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.3,
        color: '#C9A46C',
        marginBottom: 2,
    },
    panelTitle: {
        fontFamily: 'serif',
        fontSize: 16,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    legendRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap',
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    legendDot: {
        width: 8,
        height: 8,
        borderRadius: 999,
    },
    legendText: {
        fontSize: 11,
        color: '#C7BBAE',
        fontWeight: '600',
    },
    microTag: {
        backgroundColor: 'rgba(223, 189, 131, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.3)',
        borderRadius: 999,
        paddingVertical: 3,
        paddingHorizontal: 10,
    },
    microTagText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#DFBD83',
        letterSpacing: 0.8,
    },
    hudReadoutStrip: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        backgroundColor: '#13100E',
        borderRadius: 10,
        padding: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
    },
    hudMetric: {
        flex: 1,
        minWidth: 105,
        gap: 2,
    },
    hudMetricLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1,
        color: '#8D8173',
    },
    hudMetricMonth: {
        fontSize: 13,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    hudMetricVal: {
        fontSize: 13,
        fontWeight: '800',
        color: '#FAF7F2',
    },
    svgHost: {
        width: '100%',
        paddingTop: 4,
    },
    monthPillsScroll: {
        gap: 6,
    },
    monthPill: {
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderWidth: 1,
        borderColor: 'transparent',
    },
    monthPillActive: {
        backgroundColor: 'rgba(223, 189, 131, 0.16)',
        borderColor: 'rgba(223, 189, 131, 0.45)',
    },
    monthPillText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#9C9082',
    },
    monthPillTextActive: {
        color: '#FCF6BA',
        fontWeight: '700',
    },
    donutLayout: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 18,
    },
    donutSvgWrap: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    nativeRingFallback: {
        width: 132,
        height: 132,
        borderRadius: 66,
        borderWidth: 8,
        borderColor: '#DFBD83',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#13100E',
    },
    nativeRingPct: {
        fontSize: 24,
        fontWeight: '800',
        color: '#FAF7F2',
    },
    nativeRingLabel: {
        fontSize: 9,
        fontWeight: '700',
        color: '#C9A46C',
        letterSpacing: 1,
    },
    donutStatsCol: {
        flex: 1,
        minWidth: 165,
        gap: 8,
    },
    donutStatRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.03)',
        borderRadius: 8,
        paddingVertical: 7,
        paddingHorizontal: 10,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.05)',
        gap: 8,
    },
    statDot: {
        width: 8,
        height: 8,
        borderRadius: 999,
    },
    statRowLabel: {
        flex: 1,
        fontSize: 12,
        color: '#D5CBBF',
        fontWeight: '600',
    },
    statRowVal: {
        fontSize: 13,
        fontWeight: '800',
        color: '#FAF7F2',
    },
    donutSummaryDivider: {
        height: 1,
        backgroundColor: 'rgba(201, 164, 108, 0.16)',
        marginVertical: 2,
    },
    donutTotalsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    donutTotalLabel: {
        fontSize: 11,
        color: '#9C9082',
    },
    donutTotalValue: {
        fontSize: 13,
        fontWeight: '800',
        color: '#FAF7F2',
    },
    miniSwitchRow: {
        flexDirection: 'row',
        backgroundColor: '#13100E',
        borderRadius: 999,
        padding: 3,
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.2)',
    },
    miniSwitchBtn: {
        paddingVertical: 4,
        paddingHorizontal: 10,
        borderRadius: 999,
    },
    miniSwitchBtnActive: {
        backgroundColor: '#DFBD83',
    },
    miniSwitchText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#A89F94',
    },
    miniSwitchTextActive: {
        color: '#171411',
    },
    panelEmptyBox: {
        backgroundColor: '#13100E',
        borderRadius: 10,
        padding: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.05)',
        gap: 6,
    },
    panelEmptyStar: {
        color: '#C9A46C',
        fontSize: 16,
    },
    panelEmptyText: {
        fontSize: 12,
        color: '#9C9082',
        textAlign: 'center',
        lineHeight: 18,
    },
    capsuleList: {
        gap: 10,
    },
    capsuleItem: {
        gap: 6,
    },
    capsuleLabelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    capsuleName: {
        flex: 1,
        fontSize: 12,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    capsuleCount: {
        fontWeight: '500',
        color: '#9C9082',
    },
    capsuleAmount: {
        fontSize: 12,
        fontWeight: '700',
        color: '#DFBD83',
    },
    capsulePct: {
        color: '#A89F94',
        fontWeight: '600',
    },
    capsuleTrack: {
        height: 8,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.08)',
        overflow: 'hidden',
    },
    capsuleFill: {
        height: '100%',
        borderRadius: 999,
    },
    annualRow: {
        backgroundColor: '#13100E',
        borderRadius: 10,
        padding: 11,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
        gap: 4,
    },
    annualRowTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        flexWrap: 'wrap',
    },
    annualYear: {
        fontSize: 13,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    annualNet: {
        fontSize: 12,
        fontWeight: '700',
        color: '#34D399',
    },
    annualSub: {
        fontSize: 11,
        color: '#9C9082',
    },
    yoyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#13100E',
        borderRadius: 8,
        paddingVertical: 7,
        paddingHorizontal: 10,
    },
    yoyMonth: {
        width: 34,
        fontSize: 11,
        fontWeight: '700',
        color: '#DFBD83',
    },
    yoyBarsCol: {
        flex: 1,
        gap: 4,
    },
    yoyBarTrack: {
        height: 5,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.06)',
        overflow: 'hidden',
    },
    yoyBarA: {
        height: '100%',
        backgroundColor: '#DFBD83',
        borderRadius: 999,
    },
    yoyBarB: {
        height: '100%',
        backgroundColor: '#60A5FA',
        borderRadius: 999,
    },
    yoyValsCol: {
        alignItems: 'flex-end',
        minWidth: 88,
    },
    yoyValA: {
        fontSize: 10,
        fontWeight: '700',
        color: '#DFBD83',
    },
    yoyValB: {
        fontSize: 10,
        fontWeight: '600',
        color: '#60A5FA',
    },
});
