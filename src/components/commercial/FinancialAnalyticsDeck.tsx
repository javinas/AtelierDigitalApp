// ==============================================================================
// ATELIER DIGITAL — MÓDULO 07: TELEMETRÍA & GRÁFICOS EJECUTIVOS FUTURISTAS
// Archivo: src/components/commercial/FinancialAnalyticsDeck.tsx
// ==============================================================================
// Panel analítico Obsidian & Champagne Gold con gráficos vectoriales SVG:
//   1. Curva de Flujo de Caja (6 meses · Area Spline luminosa Ingresos vs Egresos)
//   2. Salud de Cartera & Tasa de Recaudo (Anillo Radial Concéntrico)
//   3. Canales de Recaudo y Composición de Movimientos (Barras Cápsula)
//   4. Radar Top 5 Creaciones Cotizado vs Recaudado (Telemetría Dual-Layer)
// 100% bimoneda nativa COP/USD sin conversiones retroactivas ficticias.
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import {
    AtelierFinancialCreationItem,
    AtelierFinancialMovementPoint,
    AtelierFinancialOverview,
    CommercialCurrency,
} from '../../types/commercial';

export interface FinancialAnalyticsDeckProps {
    overview: AtelierFinancialOverview | null;
    creations: AtelierFinancialCreationItem[];
    movements: AtelierFinancialMovementPoint[];
    onSelectStatusFilter?: (status: 'all' | 'pending' | 'cleared') => void;
    onOpenCreation?: (creationId: string) => void;
}

const MONTH_LABELS_ES = [
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Sep',
    'Oct',
    'Nov',
    'Dic',
];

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
    if (currency === 'USD') {
        if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
        if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
        return `${sign}$${abs.toFixed(0)}`;
    }
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}K`;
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

interface MonthBucket {
    key: string;
    label: string;
    revenue: number;
    expenses: number;
    net: number;
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
    if (points.length === 0) return '';
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i += 1) {
        const p0 = points[i];
        const p1 = points[i + 1];
        const cpX = ((p0.x + p1.x) / 2).toFixed(1);
        d += ` C ${cpX} ${p0.y.toFixed(1)}, ${cpX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
}

export const FinancialAnalyticsDeck: React.FC<FinancialAnalyticsDeckProps> = ({
    overview,
    creations,
    movements,
    onSelectStatusFilter,
    onOpenCreation,
}) => {
    const { width } = useWindowDimensions();
    const isDesktop = width >= 1040;
    const isMobile = width < 720;

    const [activeCurrency, setActiveCurrency] = useState<CommercialCurrency>('COP');
    const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(5);
    const [breakdownMode, setBreakdownMode] = useState<'methods' | 'types'>('methods');

    // 1. Serie mensual de los últimos 6 meses (Ingresos Netos vs Egresos en moneda seleccionada)
    const monthlySeries = useMemo<MonthBucket[]>(() => {
        const now = new Date();
        const buckets: MonthBucket[] = [];
        const bucketMap = new Map<string, MonthBucket>();

        for (let i = 5; i >= 0; i -= 1) {
            const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
            const bucket: MonthBucket = {
                key,
                label: MONTH_LABELS_ES[dt.getMonth()],
                revenue: 0,
                expenses: 0,
                net: 0,
            };
            buckets.push(bucket);
            bucketMap.set(key, bucket);
        }

        for (const mov of movements) {
            if (mov.currency !== activeCurrency) continue;
            const key = mov.movement_date?.slice(0, 7);
            const bucket = key ? bucketMap.get(key) : undefined;
            if (!bucket) continue;

            if (
                mov.movement_type === 'advance' ||
                mov.movement_type === 'installment' ||
                mov.movement_type === 'final_payment'
            ) {
                bucket.revenue += mov.amount;
            } else if (mov.movement_type === 'refund') {
                bucket.revenue = Math.max(0, bucket.revenue - mov.amount);
            } else if (
                mov.movement_type === 'material_purchase' ||
                mov.movement_type === 'workshop_expense'
            ) {
                bucket.expenses += mov.amount;
            }
        }

        for (const b of buckets) {
            b.net = b.revenue - b.expenses;
        }
        return buckets;
    }, [movements, activeCurrency]);

    const activeMonth = monthlySeries[selectedMonthIdx] || monthlySeries[monthlySeries.length - 1];

    const seriesTotals = useMemo(() => {
        const rev = monthlySeries.reduce((acc, b) => acc + b.revenue, 0);
        const exp = monthlySeries.reduce((acc, b) => acc + b.expenses, 0);
        return { revenue: rev, expenses: exp, net: rev - exp };
    }, [monthlySeries]);

    // 2. Salud de cartera y tasa de recaudo (Anillo Radial Concéntrico)
    const portfolioHealth = useMemo(() => {
        const currencyCreations = creations.filter((c) => c.contract_currency === activeCurrency);
        const totalQuoted = currencyCreations.reduce((acc, c) => acc + c.quoted_total, 0);
        const totalCollected = currencyCreations.reduce((acc, c) => acc + c.advance_paid, 0);
        const totalPending = currencyCreations.reduce((acc, c) => acc + Math.max(0, c.balance_pending), 0);

        const paidCount =
            overview?.paid_in_full_creations_count ??
            creations.filter((c) => c.payment_status === 'paid_in_full').length;
        const partialCount =
            overview?.partially_paid_creations_count ??
            creations.filter((c) => c.payment_status === 'partially_paid').length;
        const unpaidCount =
            overview?.unpaid_creations_count ??
            creations.filter((c) => c.payment_status === 'unpaid').length;

        const totalEvaluated = paidCount + partialCount + unpaidCount;
        const collectionRate =
            totalQuoted > 0
                ? Math.min(100, Math.round((totalCollected / totalQuoted) * 100))
                : totalEvaluated > 0
                ? Math.round((paidCount / totalEvaluated) * 100)
                : 0;

        return {
            totalQuoted,
            totalCollected,
            totalPending,
            paidCount,
            partialCount,
            unpaidCount,
            totalEvaluated,
            collectionRate,
        };
    }, [creations, activeCurrency, overview]);

    // 3. Desglose por Método de Pago o Tipo de Movimiento (Barras Cápsula)
    const breakdownItems = useMemo(() => {
        const filtered = movements.filter((m) => m.currency === activeCurrency);
        if (breakdownMode === 'methods') {
            const revenueMovs = filtered.filter(
                (m) =>
                    m.movement_type === 'advance' ||
                    m.movement_type === 'installment' ||
                    m.movement_type === 'final_payment'
            );
            const map = new Map<
                AtelierFinancialMovementPoint['payment_method'],
                { amount: number; count: number }
            >();
            for (const m of revenueMovs) {
                const prev = map.get(m.payment_method) || { amount: 0, count: 0 };
                prev.amount += m.amount;
                prev.count += 1;
                map.set(m.payment_method, prev);
            }
            const total = Array.from(map.values()).reduce((acc, v) => acc + v.amount, 0);
            return Array.from(map.entries())
                .map(([key, v]) => ({
                    key,
                    label: PAYMENT_METHOD_LABELS[key] || key,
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
    }, [movements, activeCurrency, breakdownMode]);

    // 4. Radar Top 5 Creaciones por volumen cotizado en moneda activa
    const topCreations = useMemo(() => {
        const list = creations
            .filter((c) => c.contract_currency === activeCurrency && (c.quoted_total > 0 || c.advance_paid > 0))
            .sort((a, b) => b.quoted_total - a.quoted_total || b.advance_paid - a.advance_paid)
            .slice(0, 5);
        const maxVal = list.reduce((m, c) => Math.max(m, c.quoted_total, c.advance_paid), 0);
        return { list, maxVal };
    }, [creations, activeCurrency]);

    // Coordenadas SVG para la Curva de Flujo de Caja (viewBox 560 x 210)
    const chartSvgGeometry = useMemo(() => {
        const W = 560;
        const H = 200;
        const padL = 52;
        const padR = 20;
        const padT = 22;
        const padB = 30;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const baselineY = padT + plotH;

        const maxValue = Math.max(
            ...monthlySeries.map((b) => Math.max(b.revenue, b.expenses)),
            1
        );
        const niceMax = maxValue <= 1 ? 100 : maxValue * 1.15;

        const revPts = monthlySeries.map((b, idx) => ({
            x: padL + (plotW * idx) / Math.max(1, monthlySeries.length - 1),
            y: baselineY - (b.revenue / niceMax) * plotH,
        }));
        const expPts = monthlySeries.map((b, idx) => ({
            x: padL + (plotW * idx) / Math.max(1, monthlySeries.length - 1),
            y: baselineY - (b.expenses / niceMax) * plotH,
        }));

        const revLine = buildSmoothPath(revPts);
        const revArea =
            revPts.length > 0
                ? `${revLine} L ${revPts[revPts.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${revPts[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
                : '';
        const expLine = buildSmoothPath(expPts);

        const yTicks = [0, 0.5, 1].map((ratio) => ({
            y: baselineY - ratio * plotH,
            label: formatCompactMoney(maxValue <= 1 ? 0 : niceMax * ratio, activeCurrency),
        }));

        return { W, H, padL, padR, padT, baselineY, revPts, expPts, revLine, revArea, expLine, yTicks };
    }, [monthlySeries, activeCurrency]);

    // Segmentos SVG para Anillo Concéntrico de Salud de Cartera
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
                            TELEMETRÍA EJECUTIVA M07 · FLUJO EN VIVO
                        </Text>
                    </View>
                    <Text style={styles.deckHeading}>Inteligencia Financiera del Atelier</Text>
                    <Text style={styles.deckSubheading}>
                        Curva de caja 6 meses, salud de cartera, canales de recaudo y radar de prendas en moneda nativa.
                    </Text>
                </View>

                {/* SELECTOR BIMONEDA NATIVO */}
                <View style={styles.currencySwitchBox}>
                    <Text style={styles.currencySwitchLabel}>VISTA MONEDA</Text>
                    <View style={styles.currencyPillsRow}>
                        {(['COP', 'USD'] as const).map((curr) => {
                            const active = activeCurrency === curr;
                            return (
                                <TouchableOpacity
                                    key={curr}
                                    onPress={() => setActiveCurrency(curr)}
                                    style={[styles.currencyPill, active && styles.currencyPillActive]}
                                    activeOpacity={0.85}
                                >
                                    <Text
                                        style={[
                                            styles.currencyPillText,
                                            active && styles.currencyPillTextActive,
                                        ]}
                                    >
                                        {curr === 'COP' ? '🇨🇴 COP' : '🇺🇸 USD'}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            </View>

            {/* FILA 1: CURVA DE FLUJO DE CAJA (60%) + ANILLO RADIAL SALUD CARTERA (40%) */}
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
                {/* GRÁFICO 1: CURVA DE FLUJO DE CAJA 6 MESES */}
                <View style={styles.glassPanel}>
                    <View style={styles.panelHeaderRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.panelEyebrow}>01 · TRAYECTORIA DE LIQUIDEZ</Text>
                            <Text style={styles.panelTitle}>Flujo de Caja (Últimos 6 Meses)</Text>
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
                        </View>
                    </View>

                    {/* READOUT INTERACTIVO DEL MES ACTIVO */}
                    <View style={styles.hudReadoutStrip}>
                        <View style={styles.hudMetric}>
                            <Text style={styles.hudMetricLabel}>MES SELECCIONADO</Text>
                            <Text style={styles.hudMetricMonth}>{activeMonth?.label} · {activeCurrency}</Text>
                        </View>
                        <View style={styles.hudMetric}>
                            <Text style={styles.hudMetricLabel}>RECAUDOS</Text>
                            <Text style={[styles.hudMetricVal, { color: '#DFBD83' }]}>
                                {formatFullMoney(activeMonth?.revenue || 0, activeCurrency)}
                            </Text>
                        </View>
                        <View style={styles.hudMetric}>
                            <Text style={styles.hudMetricLabel}>EGRESOS</Text>
                            <Text style={[styles.hudMetricVal, { color: '#E07A7A' }]}>
                                {formatFullMoney(activeMonth?.expenses || 0, activeCurrency)}
                            </Text>
                        </View>
                        <View style={styles.hudMetric}>
                            <Text style={styles.hudMetricLabel}>BALANCE 6M</Text>
                            <Text
                                style={[
                                    styles.hudMetricVal,
                                    { color: seriesTotals.net >= 0 ? '#34D399' : '#E07A7A' },
                                ]}
                            >
                                {formatCompactMoney(seriesTotals.net, activeCurrency)}
                            </Text>
                        </View>
                    </View>

                    {/* LIENZO VECTORIAL SVG (WEB) O BARRAS COMPARATIVAS (NATIVO) */}
                    {Platform.OS === 'web' ? (
                        <View style={styles.svgHost}>
                            <svg
                                viewBox={`0 0 ${chartSvgGeometry.W} ${chartSvgGeometry.H}`}
                                width="100%"
                                height="205"
                                style={{ overflow: 'visible', display: 'block' }}
                            >
                                <defs>
                                    <linearGradient id="m07GoldAura" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#DFBD83" stopOpacity="0.38" />
                                        <stop offset="75%" stopColor="#C9A46C" stopOpacity="0.06" />
                                        <stop offset="100%" stopColor="#171411" stopOpacity="0.0" />
                                    </linearGradient>
                                    <filter id="m07GoldGlow" x="-20%" y="-20%" width="140%" height="140%">
                                        <feGaussianBlur stdDeviation="2.6" result="blur" />
                                        <feMerge>
                                            <feMergeNode in="blur" />
                                            <feMergeNode in="SourceGraphic" />
                                        </feMerge>
                                    </filter>
                                </defs>

                                {/* Líneas horizontales de telemetría */}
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
                                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                                        >
                                            {tick.label}
                                        </text>
                                    </g>
                                ))}

                                {/* Guía vertical del mes seleccionado */}
                                {chartSvgGeometry.revPts[selectedMonthIdx] ? (
                                    <line
                                        x1={chartSvgGeometry.revPts[selectedMonthIdx].x}
                                        y1={chartSvgGeometry.padT}
                                        x2={chartSvgGeometry.revPts[selectedMonthIdx].x}
                                        y2={chartSvgGeometry.baselineY}
                                        stroke="rgba(223, 189, 131, 0.35)"
                                        strokeDasharray="3 3"
                                        strokeWidth="1"
                                    />
                                ) : null}

                                {/* Área luminosa dorada de Recaudos */}
                                {chartSvgGeometry.revArea ? (
                                    <path d={chartSvgGeometry.revArea} fill="url(#m07GoldAura)" />
                                ) : null}

                                {/* Curva punteada de Egresos */}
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

                                {/* Curva principal luminosa de Recaudos */}
                                {chartSvgGeometry.revLine ? (
                                    <path
                                        d={chartSvgGeometry.revLine}
                                        fill="none"
                                        stroke="#DFBD83"
                                        strokeWidth="2.8"
                                        strokeLinecap="round"
                                        filter="url(#m07GoldGlow)"
                                    />
                                ) : null}

                                {/* Nodos interactivos por mes */}
                                {monthlySeries.map((bucket, idx) => {
                                    const pt = chartSvgGeometry.revPts[idx];
                                    const ePt = chartSvgGeometry.expPts[idx];
                                    const isSelected = idx === selectedMonthIdx;
                                    return (
                                        <g
                                            key={bucket.key}
                                            onClick={() => setSelectedMonthIdx(idx)}
                                            onMouseEnter={() => setSelectedMonthIdx(idx)}
                                            style={{ cursor: 'pointer' }}
                                        >
                                            <circle
                                                cx={ePt.x}
                                                cy={ePt.y}
                                                r={isSelected ? 4 : 2.5}
                                                fill="#E07A7A"
                                            />
                                            {isSelected ? (
                                                <circle
                                                    cx={pt.x}
                                                    cy={pt.y}
                                                    r="9"
                                                    fill="rgba(223, 189, 131, 0.2)"
                                                />
                                            ) : null}
                                            <circle
                                                cx={pt.x}
                                                cy={pt.y}
                                                r={isSelected ? 5 : 3.5}
                                                fill={isSelected ? '#FCF6BA' : '#DFBD83'}
                                                stroke="#171411"
                                                strokeWidth="1.5"
                                            />
                                            <text
                                                x={pt.x}
                                                y={chartSvgGeometry.H - 8}
                                                textAnchor="middle"
                                                fill={isSelected ? '#FCF6BA' : '#9C9082'}
                                                fontSize="11"
                                                fontWeight={isSelected ? '700' : '500'}
                                            >
                                                {bucket.label}
                                            </text>
                                        </g>
                                    );
                                })}
                            </svg>
                        </View>
                    ) : (
                        <View style={styles.nativeBarsFallback}>
                            {monthlySeries.map((b, idx) => {
                                const maxVal = Math.max(
                                    ...monthlySeries.map((m) => Math.max(m.revenue, m.expenses)),
                                    1
                                );
                                const revH = Math.max(4, Math.round((b.revenue / maxVal) * 84));
                                const expH = Math.max(4, Math.round((b.expenses / maxVal) * 84));
                                return (
                                    <TouchableOpacity
                                        key={b.key}
                                        style={styles.nativeBarCol}
                                        onPress={() => setSelectedMonthIdx(idx)}
                                    >
                                        <View style={styles.nativeBarPair}>
                                            <View
                                                style={[
                                                    styles.nativeBarFillGold,
                                                    { height: revH },
                                                ]}
                                            />
                                            <View
                                                style={[
                                                    styles.nativeBarFillCoral,
                                                    { height: expH },
                                                ]}
                                            />
                                        </View>
                                        <Text style={styles.nativeBarLabel}>{b.label}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}

                    {/* Píldoras táctiles de meses */}
                    <View style={styles.monthPillsRow}>
                        {monthlySeries.map((b, idx) => {
                            const active = idx === selectedMonthIdx;
                            return (
                                <TouchableOpacity
                                    key={`pill-${b.key}`}
                                    onPress={() => setSelectedMonthIdx(idx)}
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
                    </View>
                </View>

                {/* GRÁFICO 2: ANILLO RADIAL CONCÉNTRICO DE SALUD DE CARTERA */}
                <View style={styles.glassPanel}>
                    <View style={styles.panelHeaderRow}>
                        <View>
                            <Text style={styles.panelEyebrow}>02 · SALUD DE CARTERA</Text>
                            <Text style={styles.panelTitle}>Recaudo & Paz y Salvo</Text>
                        </View>
                        <View style={styles.microTag}>
                            <Text style={styles.microTagText}>{activeCurrency}</Text>
                        </View>
                    </View>

                    <View style={styles.donutLayout}>
                        {Platform.OS === 'web' ? (
                            <View style={styles.donutSvgWrap}>
                                <svg viewBox="0 0 156 156" width="164" height="164">
                                    <defs>
                                        <linearGradient id="m07RingGold" x1="0" y1="0" x2="1" y2="1">
                                            <stop offset="0%" stopColor="#FCF6BA" />
                                            <stop offset="100%" stopColor="#B88E4D" />
                                        </linearGradient>
                                    </defs>
                                    {/* Base track exterior */}
                                    <circle
                                        cx="78"
                                        cy="78"
                                        r={donutGeometry.radius}
                                        fill="none"
                                        stroke="rgba(255,255,255,0.07)"
                                        strokeWidth="10"
                                    />
                                    {/* Arco Paz y Salvo (Esmeralda) */}
                                    {donutGeometry.paidLen > 0 ? (
                                        <circle
                                            cx="78"
                                            cy="78"
                                            r={donutGeometry.radius}
                                            fill="none"
                                            stroke="#34D399"
                                            strokeWidth="10"
                                            strokeLinecap="round"
                                            strokeDasharray={`${donutGeometry.paidLen} ${donutGeometry.circumference}`}
                                            transform="rotate(-90 78 78)"
                                        />
                                    ) : null}
                                    {/* Arco Anticipo (Oro Líquido) */}
                                    {donutGeometry.partialLen > 0 ? (
                                        <circle
                                            cx="78"
                                            cy="78"
                                            r={donutGeometry.radius}
                                            fill="none"
                                            stroke="url(#m07RingGold)"
                                            strokeWidth="10"
                                            strokeLinecap="round"
                                            strokeDasharray={`${donutGeometry.partialLen} ${donutGeometry.circumference}`}
                                            strokeDashoffset={-donutGeometry.paidLen}
                                            transform="rotate(-90 78 78)"
                                        />
                                    ) : null}
                                    {/* Arco Sin Pago (Bronce) */}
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

                                    {/* Anillo interior concéntrico: Tasa de Recaudo */}
                                    <circle
                                        cx="78"
                                        cy="78"
                                        r={donutGeometry.innerR}
                                        fill="none"
                                        stroke="rgba(223,189,131,0.12)"
                                        strokeWidth="4"
                                    />
                                    <circle
                                        cx="78"
                                        cy="78"
                                        r={donutGeometry.innerR}
                                        fill="none"
                                        stroke="#DFBD83"
                                        strokeWidth="4"
                                        strokeLinecap="round"
                                        strokeDasharray={`${donutGeometry.innerFill} ${donutGeometry.innerCirc}`}
                                        transform="rotate(-90 78 78)"
                                    />

                                    {/* Lectura central HUD */}
                                    <text
                                        x="78"
                                        y="75"
                                        textAnchor="middle"
                                        fill="#FAF7F2"
                                        fontSize="24"
                                        fontWeight="800"
                                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                                    >
                                        {portfolioHealth.collectionRate}%
                                    </text>
                                    <text
                                        x="78"
                                        y="93"
                                        textAnchor="middle"
                                        fill="#C9A46C"
                                        fontSize="9"
                                        fontWeight="700"
                                        letterSpacing="1.1"
                                    >
                                        RECAUDADO
                                    </text>
                                </svg>
                            </View>
                        ) : (
                            <View style={styles.nativeRingFallback}>
                                <Text style={styles.nativeRingPct}>
                                    {portfolioHealth.collectionRate}%
                                </Text>
                                <Text style={styles.nativeRingLabel}>RECAUDADO</Text>
                            </View>
                        )}

                        {/* Desglose interactivo de estados */}
                        <View style={styles.donutStatsCol}>
                            <TouchableOpacity
                                style={styles.donutStatRow}
                                onPress={() => onSelectStatusFilter?.('cleared')}
                                activeOpacity={0.8}
                            >
                                <View style={[styles.statDot, { backgroundColor: '#34D399' }]} />
                                <Text style={styles.statRowLabel}>Paz y Salvo</Text>
                                <Text style={styles.statRowVal}>{portfolioHealth.paidCount}</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.donutStatRow}
                                onPress={() => onSelectStatusFilter?.('pending')}
                                activeOpacity={0.8}
                            >
                                <View style={[styles.statDot, { backgroundColor: '#DFBD83' }]} />
                                <Text style={styles.statRowLabel}>Con Anticipo</Text>
                                <Text style={styles.statRowVal}>{portfolioHealth.partialCount}</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.donutStatRow}
                                onPress={() => onSelectStatusFilter?.('pending')}
                                activeOpacity={0.8}
                            >
                                <View style={[styles.statDot, { backgroundColor: '#6E5F4F' }]} />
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

            {/* FILA 2: CANALES / COMPOSICIÓN (50%) + RADAR TOP 5 CREACIONES (50%) */}
            <View
                style={[
                    styles.rowGrid,
                    Platform.OS === 'web' &&
                        isDesktop &&
                        ({
                            display: 'grid',
                            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                            gap: 16,
                        } as any),
                ]}
            >
                {/* GRÁFICO 3: BARRAS CÁPSULA DE CANALES DE PAGO / COMPOSICIÓN */}
                <View style={styles.glassPanel}>
                    <View style={styles.panelHeaderRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.panelEyebrow}>03 · DISTRIBUCIÓN DE FLUJOS</Text>
                            <Text style={styles.panelTitle}>
                                {breakdownMode === 'methods'
                                    ? 'Canales de Recaudo (6M)'
                                    : 'Composición de Movimientos (6M)'}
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
                                Aún no hay movimientos registrados en {activeCurrency} durante los últimos 6 meses.
                                Cuando registres anticipos, abonos o egresos en M07 aparecerán aquí en tiempo real.
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.capsuleList}>
                            {breakdownItems.slice(0, 5).map((item) => (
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

                {/* GRÁFICO 4: RADAR TOP 5 CREACIONES (COTIZADO VS RECAUDADO) */}
                <View style={styles.glassPanel}>
                    <View style={styles.panelHeaderRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.panelEyebrow}>04 · RADAR DE PRODUCCIÓN</Text>
                            <Text style={styles.panelTitle}>
                                Top Creaciones · Cotizado vs Recaudado
                            </Text>
                        </View>
                        <View style={styles.microTag}>
                            <Text style={styles.microTagText}>TOP 5 · {activeCurrency}</Text>
                        </View>
                    </View>

                    {topCreations.list.length === 0 ? (
                        <View style={styles.panelEmptyBox}>
                            <Text style={styles.panelEmptyStar}>✦</Text>
                            <Text style={styles.panelEmptyText}>
                                Sin cotizaciones valorizadas en {activeCurrency} todavía. Al emitir
                                propuestas y cotizaciones A4 (M03) verás aquí el avance de recaudo por prenda.
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.capsuleList}>
                            {topCreations.list.map((c) => {
                                const quotedWidthPct =
                                    topCreations.maxVal > 0
                                        ? Math.max(8, Math.round((c.quoted_total / topCreations.maxVal) * 100))
                                        : 0;
                                const paidInsidePct =
                                    c.quoted_total > 0
                                        ? Math.min(100, Math.round((c.advance_paid / c.quoted_total) * 100))
                                        : c.advance_paid > 0
                                        ? 100
                                        : 0;

                                const RowWrapper: React.ComponentType<any> = onOpenCreation
                                    ? TouchableOpacity
                                    : View;

                                return (
                                    <RowWrapper
                                        key={c.id}
                                        style={styles.capsuleItem}
                                        {...(onOpenCreation
                                            ? {
                                                  onPress: () => onOpenCreation(c.id),
                                                  activeOpacity: 0.82,
                                              }
                                            : {})}
                                    >
                                        <View style={styles.capsuleLabelRow}>
                                            <Text style={styles.capsuleName} numberOfLines={1}>
                                                {c.name}{' '}
                                                <Text style={styles.capsuleCount}>
                                                    · {c.client_name}
                                                </Text>
                                            </Text>
                                            <Text style={styles.capsuleAmount}>
                                                {formatCompactMoney(c.advance_paid, activeCurrency)} /{' '}
                                                {formatCompactMoney(c.quoted_total, activeCurrency)}{' '}
                                                <Text style={styles.capsulePct}>
                                                    ({paidInsidePct}%)
                                                </Text>
                                            </Text>
                                        </View>
                                        <View style={styles.dualTrackOuter}>
                                            <View
                                                style={[
                                                    styles.dualTrackQuoted,
                                                    { width: `${quotedWidthPct}%` },
                                                ]}
                                            >
                                                <View
                                                    style={[
                                                        styles.dualTrackCollected,
                                                        {
                                                            width: `${paidInsidePct}%`,
                                                            backgroundColor:
                                                                paidInsidePct >= 100
                                                                    ? '#34D399'
                                                                    : '#DFBD83',
                                                        },
                                                    ]}
                                                />
                                            </View>
                                        </View>
                                    </RowWrapper>
                                );
                            })}
                        </View>
                    )}
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    deckShell: {
        backgroundColor: '#12100E',
        borderRadius: 18,
        padding: 20,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.28)',
        gap: 16,
    },
    deckHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 14,
        paddingBottom: 14,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(201, 164, 108, 0.16)',
    },
    deckHeaderMobile: {
        alignItems: 'flex-start',
    },
    deckTitleCol: {
        flex: 1,
        minWidth: 240,
        gap: 4,
    },
    liveChipRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    livePulseDot: {
        width: 7,
        height: 7,
        borderRadius: 999,
        backgroundColor: '#34D399',
    },
    liveChipText: {
        fontSize: 10,
        fontWeight: '700',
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
        fontSize: 12,
        color: '#A89F94',
        lineHeight: 18,
    },
    currencySwitchBox: {
        alignItems: 'flex-end',
        gap: 6,
    },
    currencySwitchLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.3,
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
    monthPillsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 6,
    },
    monthPill: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 5,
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
    nativeBarsFallback: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        height: 112,
        paddingTop: 12,
        gap: 8,
    },
    nativeBarCol: {
        flex: 1,
        alignItems: 'center',
        gap: 6,
    },
    nativeBarPair: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 4,
        height: 86,
    },
    nativeBarFillGold: {
        width: 10,
        borderRadius: 5,
        backgroundColor: '#DFBD83',
    },
    nativeBarFillCoral: {
        width: 10,
        borderRadius: 5,
        backgroundColor: '#E07A7A',
    },
    nativeBarLabel: {
        fontSize: 10,
        color: '#A89F94',
        fontWeight: '600',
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
        gap: 12,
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
    dualTrackOuter: {
        height: 10,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.06)',
        overflow: 'hidden',
    },
    dualTrackQuoted: {
        height: '100%',
        borderRadius: 999,
        backgroundColor: 'rgba(223, 189, 131, 0.22)',
        overflow: 'hidden',
    },
    dualTrackCollected: {
        height: '100%',
        borderRadius: 999,
    },
});
