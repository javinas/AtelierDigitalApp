// ==============================================================================
// ATELIER DIGITAL — MÓDULO 07: LABORATORIO DE PROYECCIONES & ESCENARIOS
// Archivo: src/components/commercial/FinancialProjectionsPanel.tsx
// ==============================================================================
// Proyecciones honestas basadas en cartera ya comprometida + ritmo histórico
// real (3, 6 y 12 meses), con escenarios Conservador/Base/Optimista y
// simulador interactivo What-If de metas del Atelier.
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import type {
    AtelierFinancialCreationItem,
    AtelierFinancialMovementPoint,
    CommercialCurrency,
} from '../../types/commercial';
import {
    computeFinancialProjections,
    ProjectionHorizonMonths,
    ProjectionScenario,
    simulateGoalWhatIf,
} from '../../utils/financialAnalyticsEngine';

export interface FinancialProjectionsPanelProps {
    allCleanMovements: AtelierFinancialMovementPoint[];
    visibleCreations: AtelierFinancialCreationItem[];
    currency: CommercialCurrency;
}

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

function buildLinearPath(pts: { x: number; y: number }[]): string {
    if (pts.length === 0) return '';
    return pts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(' ');
}

export const FinancialProjectionsPanel: React.FC<FinancialProjectionsPanelProps> = ({
    allCleanMovements,
    visibleCreations,
    currency,
}) => {
    const { width } = useWindowDimensions();
    const isDesktop = width >= 960;

    const [horizonMonths, setHorizonMonths] = useState<ProjectionHorizonMonths>(6);
    const [scenario, setScenario] = useState<ProjectionScenario>('base');
    const [selectedPointIdx, setSelectedPointIdx] = useState<number>(6);
    const [goalOverrides, setGoalOverrides] = useState<{ COP?: string; USD?: string }>({});

    const projection = useMemo(
        () =>
            computeFinancialProjections({
                allCleanMovements,
                visibleCreations,
                currency,
                horizonMonths,
                scenario,
            }),
        [allCleanMovements, visibleCreations, currency, horizonMonths, scenario]
    );

    const safeSelectedIdx = Math.min(selectedPointIdx, Math.max(0, projection.points.length - 1));
    const activePoint = projection.points[safeSelectedIdx] || projection.points[0] || null;

    const defaultGoalVal = useMemo(() => {
        if (projection.runRateMonthlyRevenue > 0) {
            return String(Math.round(projection.runRateMonthlyRevenue * 1.25));
        }
        if (projection.activeAvgTicket > 0) {
            return String(Math.round(projection.activeAvgTicket * 2));
        }
        return currency === 'USD' ? '5000' : '15000000';
    }, [projection.runRateMonthlyRevenue, projection.activeAvgTicket, currency]);

    const goalInputRaw = goalOverrides[currency] ?? defaultGoalVal;
    const numericGoal = Number(goalInputRaw.replace(/[^\d]/g, '')) || 0;

    const whatIf = useMemo(
        () =>
            simulateGoalWhatIf({
                targetMonthlyRevenue: numericGoal,
                avgTicket: projection.activeAvgTicket,
                historicalMarginPct: projection.historicalMarginPct,
                baseMonthlyRevenue: projection.runRateMonthlyRevenue,
            }),
        [
            numericGoal,
            projection.activeAvgTicket,
            projection.historicalMarginPct,
            projection.runRateMonthlyRevenue,
        ]
    );

    const chartSvg = useMemo(() => {
        const W = 640;
        const H = 215;
        const padL = 56;
        const padR = 20;
        const padT = 22;
        const padB = 34;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const baselineY = padT + plotH;

        const pts = projection.points;
        const maxVal = Math.max(
            ...pts.map((p) =>
                Math.max(
                    p.actualRevenue ?? 0,
                    p.projectedRevenue ?? 0,
                    p.committedReceivables ?? 0,
                    p.actualExpenses ?? 0
                )
            ),
            1
        );
        const niceMax = maxVal <= 1 ? 100 : maxVal * 1.16;

        const xAt = (idx: number) =>
            padL + (plotW * idx) / Math.max(1, pts.length - 1);
        const yAt = (val: number) => baselineY - (val / niceMax) * plotH;

        const actualPts: { x: number; y: number }[] = [];
        const projPts: { x: number; y: number }[] = [];

        pts.forEach((p, idx) => {
            if (!p.isProjection && p.actualRevenue !== null) {
                actualPts.push({ x: xAt(idx), y: yAt(p.actualRevenue) });
            }
            if (p.isProjection && p.projectedRevenue !== null) {
                if (projPts.length === 0 && actualPts.length > 0) {
                    projPts.push(actualPts[actualPts.length - 1]);
                }
                projPts.push({ x: xAt(idx), y: yAt(p.projectedRevenue) });
            }
        });

        const yTicks = [0, 0.5, 1].map((ratio) => ({
            y: baselineY - ratio * plotH,
            label: formatCompactMoney(maxVal <= 1 ? 0 : niceMax * ratio, currency),
        }));

        const splitIdx = pts.findIndex((p) => p.isProjection);
        const splitX = splitIdx > 0 ? (xAt(splitIdx - 1) + xAt(splitIdx)) / 2 : padL;

        return {
            W,
            H,
            padL,
            padR,
            padT,
            baselineY,
            plotH,
            niceMax,
            xAt,
            yAt,
            actualPath: buildLinearPath(actualPts),
            projPath: buildLinearPath(projPts),
            yTicks,
            splitX,
        };
    }, [projection.points, currency]);

    return (
        <View style={styles.container}>
            {/* CONTROLES DE HORIZONTE Y ESCENARIO */}
            <View style={styles.controlsBar}>
                <View style={styles.controlGroup}>
                    <Text style={styles.controlLabel}>HORIZONTE DE PROYECCIÓN</Text>
                    <View style={styles.pillsRow}>
                        {([3, 6, 12] as const).map((h) => {
                            const active = horizonMonths === h;
                            return (
                                <TouchableOpacity
                                    key={h}
                                    onPress={() => setHorizonMonths(h)}
                                    style={[styles.pill, active && styles.pillActive]}
                                >
                                    <Text
                                        style={[
                                            styles.pillText,
                                            active && styles.pillTextActive,
                                        ]}
                                    >
                                        {h} Meses
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                <View style={styles.controlGroup}>
                    <Text style={styles.controlLabel}>ESCENARIO DE CRECIMIENTO</Text>
                    <View style={styles.pillsRow}>
                        {(
                            [
                                { id: 'conservative', label: 'Conservador (-15%)' },
                                { id: 'base', label: 'Base Real' },
                                { id: 'optimistic', label: 'Optimista (+15%)' },
                            ] as const
                        ).map((sc) => {
                            const active = scenario === sc.id;
                            return (
                                <TouchableOpacity
                                    key={sc.id}
                                    onPress={() => setScenario(sc.id)}
                                    style={[styles.pill, active && styles.pillActive]}
                                >
                                    <Text
                                        style={[
                                            styles.pillText,
                                            active && styles.pillTextActive,
                                        ]}
                                    >
                                        {sc.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            </View>

            {/* 4 TARJETAS KPI DE PROYECCIÓN */}
            <View
                style={[
                    styles.kpiGrid,
                    Platform.OS === 'web' &&
                        isDesktop &&
                        ({
                            display: 'grid',
                            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                            gap: 12,
                        } as any),
                ]}
            >
                <View style={styles.kpiCard}>
                    <Text style={styles.kpiLabel}>CARTERA YA ASEGURADA</Text>
                    <Text style={[styles.kpiValue, { color: '#34D399' }]}>
                        {formatCompactMoney(projection.totalCommittedReceivables, currency)}
                    </Text>
                    <Text style={styles.kpiSub}>
                        Saldos contratados por cobrar ({currency})
                    </Text>
                </View>

                <View style={styles.kpiCard}>
                    <Text style={styles.kpiLabel}>INGRESO PROYECTADO ({horizonMonths}M)</Text>
                    <Text style={[styles.kpiValue, { color: '#DFBD83' }]}>
                        {formatCompactMoney(projection.totalProjectedRevenue, currency)}
                    </Text>
                    <Text style={styles.kpiSub}>
                        Ritmo base: {formatCompactMoney(projection.runRateMonthlyRevenue, currency)}/mes
                    </Text>
                </View>

                <View style={styles.kpiCard}>
                    <Text style={styles.kpiLabel}>EGRESOS ESTIMADOS ({horizonMonths}M)</Text>
                    <Text style={[styles.kpiValue, { color: '#E07A7A' }]}>
                        {formatCompactMoney(projection.totalProjectedExpenses, currency)}
                    </Text>
                    <Text style={styles.kpiSub}>
                        Según proporción real de costos ({projection.historicalMarginPct}% margen)
                    </Text>
                </View>

                <View style={styles.kpiCard}>
                    <Text style={styles.kpiLabel}>UTILIDAD NETA PROYECTADA</Text>
                    <Text
                        style={[
                            styles.kpiValue,
                            {
                                color:
                                    projection.totalProjectedNet >= 0 ? '#34D399' : '#E07A7A',
                            },
                        ]}
                    >
                        {formatCompactMoney(projection.totalProjectedNet, currency)}
                    </Text>
                    <Text style={styles.kpiSub}>
                        Ticket medio: {formatCompactMoney(projection.activeAvgTicket, currency)}
                    </Text>
                </View>
            </View>

            {/* CURVA HISTÓRICO REAL + PROYECCIÓN */}
            <View style={styles.panel}>
                <View style={styles.panelHeaderRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.panelEyebrow}>
                            TRAYECTORIA HISTÓRICA (6M) + PROYECCIÓN ({horizonMonths}M)
                        </Text>
                        <Text style={styles.panelTitle}>
                            Flujo Esperado y Cartera Comprometida ({currency})
                        </Text>
                    </View>
                    <View style={styles.legendRow}>
                        <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: '#DFBD83' }]} />
                            <Text style={styles.legendText}>Histórico real</Text>
                        </View>
                        <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: '#F5E7CE' }]} />
                            <Text style={styles.legendText}>Proyectado</Text>
                        </View>
                        <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: '#34D399' }]} />
                            <Text style={styles.legendText}>Cartera comprometida</Text>
                        </View>
                    </View>
                </View>

                {activePoint ? (
                    <View style={styles.readoutStrip}>
                        <View style={styles.readoutCell}>
                            <Text style={styles.readoutLabel}>MES</Text>
                            <Text style={styles.readoutVal}>
                                {activePoint.label}{' '}
                                {activePoint.isProjection ? '· Proyección' : '· Real'}
                            </Text>
                        </View>
                        <View style={styles.readoutCell}>
                            <Text style={styles.readoutLabel}>
                                {activePoint.isProjection ? 'INGRESO ESPERADO' : 'RECAUDO REAL'}
                            </Text>
                            <Text style={[styles.readoutVal, { color: '#DFBD83' }]}>
                                {formatFullMoney(
                                    (activePoint.isProjection
                                        ? activePoint.projectedRevenue
                                        : activePoint.actualRevenue) || 0,
                                    currency
                                )}
                            </Text>
                        </View>
                        <View style={styles.readoutCell}>
                            <Text style={styles.readoutLabel}>CARTERA COMPROMETIDA</Text>
                            <Text style={[styles.readoutVal, { color: '#34D399' }]}>
                                {formatFullMoney(activePoint.committedReceivables || 0, currency)}
                            </Text>
                        </View>
                        <View style={styles.readoutCell}>
                            <Text style={styles.readoutLabel}>EGRESO ESTIMADO / REAL</Text>
                            <Text style={[styles.readoutVal, { color: '#E07A7A' }]}>
                                {formatFullMoney(
                                    (activePoint.isProjection
                                        ? activePoint.projectedExpenses
                                        : activePoint.actualExpenses) || 0,
                                    currency
                                )}
                            </Text>
                        </View>
                    </View>
                ) : null}

                {Platform.OS === 'web' ? (
                    <View style={{ width: '100%', paddingTop: 4 }}>
                        <svg
                            viewBox={`0 0 ${chartSvg.W} ${chartSvg.H}`}
                            width="100%"
                            height="215"
                            style={{ overflow: 'visible', display: 'block' }}
                        >
                            {chartSvg.yTicks.map((t, i) => (
                                <g key={`ptick-${i}`}>
                                    <line
                                        x1={chartSvg.padL}
                                        y1={t.y}
                                        x2={chartSvg.W - chartSvg.padR}
                                        y2={t.y}
                                        stroke="rgba(223,189,131,0.12)"
                                        strokeDasharray={i === 0 ? undefined : '4 4'}
                                        strokeWidth="1"
                                    />
                                    <text
                                        x={chartSvg.padL - 8}
                                        y={t.y + 4}
                                        textAnchor="end"
                                        fill="#9C9082"
                                        fontSize="10"
                                        fontFamily="ui-monospace, monospace"
                                    >
                                        {t.label}
                                    </text>
                                </g>
                            ))}

                            {/* Línea divisoria Hoy -> Futuro */}
                            <line
                                x1={chartSvg.splitX}
                                y1={chartSvg.padT}
                                x2={chartSvg.splitX}
                                y2={chartSvg.baselineY}
                                stroke="rgba(245,231,206,0.28)"
                                strokeDasharray="3 4"
                                strokeWidth="1.2"
                            />

                            {/* Barras verdes de cartera comprometida futura */}
                            {projection.points.map((p, idx) => {
                                if (!p.isProjection || p.committedReceivables <= 0) return null;
                                const x = chartSvg.xAt(idx);
                                const barTop = chartSvg.yAt(p.committedReceivables);
                                const barH = Math.max(2, chartSvg.baselineY - barTop);
                                return (
                                    <rect
                                        key={`comm-${p.monthKey}`}
                                        x={x - 7}
                                        y={barTop}
                                        width="14"
                                        height={barH}
                                        rx="4"
                                        fill="rgba(52, 211, 153, 0.35)"
                                        stroke="#34D399"
                                        strokeWidth="1"
                                    />
                                );
                            })}

                            {/* Curva sólida histórica */}
                            {chartSvg.actualPath ? (
                                <path
                                    d={chartSvg.actualPath}
                                    fill="none"
                                    stroke="#DFBD83"
                                    strokeWidth="2.8"
                                    strokeLinecap="round"
                                />
                            ) : null}

                            {/* Curva punteada proyectada */}
                            {chartSvg.projPath ? (
                                <path
                                    d={chartSvg.projPath}
                                    fill="none"
                                    stroke="#F5E7CE"
                                    strokeWidth="2.4"
                                    strokeDasharray="6 5"
                                    strokeLinecap="round"
                                />
                            ) : null}

                            {/* Puntos interactivos y etiquetas eje X */}
                            {projection.points.map((p, idx) => {
                                const val = p.isProjection
                                    ? p.projectedRevenue ?? 0
                                    : p.actualRevenue ?? 0;
                                const cx = chartSvg.xAt(idx);
                                const cy = chartSvg.yAt(val);
                                const selected = idx === safeSelectedIdx;
                                const showLabel =
                                    projection.points.length <= 12 || idx % 2 === 0 || selected;
                                return (
                                    <g
                                        key={`pdot-${p.monthKey}`}
                                        onClick={() => setSelectedPointIdx(idx)}
                                        style={{ cursor: 'pointer' }}
                                    >
                                        <circle
                                            cx={cx}
                                            cy={cy}
                                            r={selected ? 5.5 : 3.5}
                                            fill={p.isProjection ? '#F5E7CE' : '#DFBD83'}
                                            stroke="#171411"
                                            strokeWidth="1.5"
                                        />
                                        {showLabel ? (
                                            <text
                                                x={cx}
                                                y={chartSvg.H - 8}
                                                textAnchor="middle"
                                                fill={selected ? '#FCF6BA' : '#8D8173'}
                                                fontSize="9.5"
                                                fontWeight={selected ? '700' : '500'}
                                            >
                                                {p.label}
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
                    contentContainerStyle={styles.chipsScroll}
                >
                    {projection.points.map((p, idx) => {
                        const selected = idx === safeSelectedIdx;
                        return (
                            <TouchableOpacity
                                key={p.monthKey}
                                onPress={() => setSelectedPointIdx(idx)}
                                style={[
                                    styles.monthChip,
                                    selected && styles.monthChipActive,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.monthChipText,
                                        selected && styles.monthChipTextActive,
                                    ]}
                                >
                                    {p.label} {p.isProjection ? '· Proy' : ''}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {/* FILA INFERIOR: CALENDARIO COMPROMETIDO + SIMULADOR WHAT-IF */}
            <View
                style={[
                    styles.bottomGrid,
                    Platform.OS === 'web' &&
                        isDesktop &&
                        ({
                            display: 'grid',
                            gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr)',
                            gap: 14,
                        } as any),
                ]}
            >
                {/* Calendario de recaudo comprometido */}
                <View style={styles.panel}>
                    <Text style={styles.panelEyebrow}>CARTERA YA CONTRATADA</Text>
                    <Text style={styles.panelTitle}>
                        Calendario de Recaudo por Fecha Objetivo
                    </Text>

                    {projection.committedSchedule.length === 0 &&
                    projection.unscheduledCommittedReceivables === 0 ? (
                        <Text style={styles.emptyText}>
                            No tienes saldos pendientes por cobrar en {currency} para los próximos{' '}
                            {horizonMonths} meses.
                        </Text>
                    ) : (
                        <View style={styles.scheduleList}>
                            {projection.committedSchedule.map((row) => (
                                <View key={row.monthKey} style={styles.scheduleRow}>
                                    <View>
                                        <Text style={styles.scheduleMonth}>{row.label}</Text>
                                        <Text style={styles.scheduleSub}>
                                            {row.creationsCount} creación(es) con entrega prevista
                                        </Text>
                                    </View>
                                    <Text style={styles.scheduleAmount}>
                                        {formatFullMoney(row.amount, currency)}
                                    </Text>
                                </View>
                            ))}

                            {projection.unscheduledCommittedReceivables > 0 ? (
                                <View
                                    style={[
                                        styles.scheduleRow,
                                        { borderColor: 'rgba(223,189,131,0.35)' },
                                    ]}
                                >
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.scheduleMonth}>
                                            Cartera activa sin fecha futura definida
                                        </Text>
                                        <Text style={styles.scheduleSub}>
                                            {projection.unscheduledCommittedCount} prenda(s) sin fecha
                                            objetivo futura o vencida
                                        </Text>
                                    </View>
                                    <Text style={[styles.scheduleAmount, { color: '#DFBD83' }]}>
                                        {formatFullMoney(
                                            projection.unscheduledCommittedReceivables,
                                            currency
                                        )}
                                    </Text>
                                </View>
                            ) : null}
                        </View>
                    )}

                    <Text style={styles.methodologyNote}>{projection.methodologyNote}</Text>
                </View>

                {/* Simulador What-If de Metas */}
                <View style={styles.panel}>
                    <Text style={styles.panelEyebrow}>SIMULADOR WHAT-IF</Text>
                    <Text style={styles.panelTitle}>Proyección de Metas del Atelier</Text>

                    <View style={styles.goalInputBox}>
                        <Text style={styles.controlLabel}>
                            META DE INGRESO MENSUAL ({currency})
                        </Text>
                        <TextInput
                            value={goalInputRaw}
                            onChangeText={(txt) =>
                                setGoalOverrides((prev) => ({
                                    ...prev,
                                    [currency]: txt.replace(/[^\d]/g, ''),
                                }))
                            }
                            keyboardType="numeric"
                            placeholder="Ingresa tu meta mensual"
                            placeholderTextColor="#7A6E62"
                            style={styles.goalInput}
                        />
                        <View style={styles.pillsRow}>
                            {[
                                { label: '+20 % ritmo actual', factor: 1.2 },
                                { label: '+50 % ritmo actual', factor: 1.5 },
                                { label: '2× ritmo actual', factor: 2 },
                            ].map((preset) => (
                                <TouchableOpacity
                                    key={preset.label}
                                    onPress={() => {
                                        const base =
                                            projection.runRateMonthlyRevenue ||
                                            projection.activeAvgTicket * 2 ||
                                            (currency === 'USD' ? 4000 : 12000000);
                                        setGoalOverrides((prev) => ({
                                            ...prev,
                                            [currency]: String(Math.round(base * preset.factor)),
                                        }));
                                    }}
                                    style={styles.pill}
                                >
                                    <Text style={styles.pillText}>{preset.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    <View style={styles.whatIfGrid}>
                        <View style={styles.whatIfCell}>
                            <Text style={styles.whatIfLabel}>PRENDAS NECESARIAS / MES</Text>
                            <Text style={styles.whatIfVal}>
                                {whatIf.requiredCreationsPerMonth > 0
                                    ? `${whatIf.requiredCreationsPerMonth} prendas`
                                    : 'Define ticket'}
                            </Text>
                        </View>
                        <View style={styles.whatIfCell}>
                            <Text style={styles.whatIfLabel}>BRECHA VS RITMO ACTUAL</Text>
                            <Text
                                style={[
                                    styles.whatIfVal,
                                    {
                                        color:
                                            whatIf.monthlyGap <= 0 ? '#34D399' : '#DFBD83',
                                    },
                                ]}
                            >
                                {whatIf.monthlyGap > 0 ? '+' : ''}
                                {formatCompactMoney(whatIf.monthlyGap, currency)}
                                {whatIf.gapPct !== null
                                    ? ` (${whatIf.gapPct > 0 ? '+' : ''}${whatIf.gapPct}%)`
                                    : ''}
                            </Text>
                        </View>
                        <View style={styles.whatIfCell}>
                            <Text style={styles.whatIfLabel}>UTILIDAD MENSUAL EST.</Text>
                            <Text style={[styles.whatIfVal, { color: '#34D399' }]}>
                                {formatCompactMoney(whatIf.estimatedMonthlyNetProfit, currency)}
                            </Text>
                        </View>
                        <View style={styles.whatIfCell}>
                            <Text style={styles.whatIfLabel}>PROYECCIÓN ANUAL META</Text>
                            <Text style={styles.whatIfVal}>
                                {formatCompactMoney(whatIf.estimatedAnnualRevenue, currency)}
                            </Text>
                        </View>
                    </View>
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        gap: 14,
    },
    controlsBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
        backgroundColor: '#13100E',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: 'rgba(201,164,108,0.2)',
    },
    controlGroup: {
        gap: 6,
    },
    controlLabel: {
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: '#9C9082',
    },
    pillsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    pill: {
        paddingVertical: 6,
        paddingHorizontal: 11,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderWidth: 1,
        borderColor: 'rgba(201,164,108,0.2)',
    },
    pillActive: {
        backgroundColor: '#DFBD83',
        borderColor: '#DFBD83',
    },
    pillText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#D7C7B2',
    },
    pillTextActive: {
        color: '#171411',
    },
    kpiGrid: {
        gap: 12,
    },
    kpiCard: {
        backgroundColor: '#191512',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: 'rgba(201,164,108,0.18)',
        gap: 4,
    },
    kpiLabel: {
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1,
        color: '#9C9082',
    },
    kpiValue: {
        fontFamily: 'serif',
        fontSize: 22,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    kpiSub: {
        fontSize: 11,
        color: '#A89F94',
    },
    panel: {
        backgroundColor: '#191512',
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(201,164,108,0.18)',
        gap: 12,
    },
    panelHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10,
    },
    panelEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.3,
        color: '#C9A46C',
    },
    panelTitle: {
        fontFamily: 'serif',
        fontSize: 16,
        fontWeight: '700',
        color: '#FAF7F2',
        marginTop: 2,
    },
    legendRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        alignItems: 'center',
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
    },
    readoutStrip: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        backgroundColor: '#13100E',
        borderRadius: 10,
        padding: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
    },
    readoutCell: {
        flex: 1,
        minWidth: 115,
        gap: 2,
    },
    readoutLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: '#8D8173',
    },
    readoutVal: {
        fontSize: 13,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    chipsScroll: {
        gap: 6,
        paddingTop: 2,
    },
    monthChip: {
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderWidth: 1,
        borderColor: 'transparent',
    },
    monthChipActive: {
        backgroundColor: 'rgba(223,189,131,0.18)',
        borderColor: 'rgba(223,189,131,0.45)',
    },
    monthChipText: {
        fontSize: 11,
        color: '#A89F94',
        fontWeight: '600',
    },
    monthChipTextActive: {
        color: '#FCF6BA',
        fontWeight: '700',
    },
    bottomGrid: {
        gap: 14,
    },
    emptyText: {
        fontSize: 12,
        color: '#9C9082',
        lineHeight: 18,
    },
    scheduleList: {
        gap: 8,
    },
    scheduleRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#13100E',
        borderRadius: 10,
        padding: 11,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
    },
    scheduleMonth: {
        fontSize: 13,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    scheduleSub: {
        fontSize: 11,
        color: '#9C9082',
        marginTop: 2,
    },
    scheduleAmount: {
        fontSize: 13,
        fontWeight: '800',
        color: '#34D399',
    },
    methodologyNote: {
        fontSize: 11,
        color: '#8D8173',
        lineHeight: 16,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.06)',
        paddingTop: 10,
    },
    goalInputBox: {
        gap: 8,
    },
    goalInput: {
        backgroundColor: '#13100E',
        borderWidth: 1,
        borderColor: 'rgba(201,164,108,0.35)',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 15,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    whatIfGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    whatIfCell: {
        flex: 1,
        minWidth: 140,
        backgroundColor: '#13100E',
        borderRadius: 10,
        padding: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
        gap: 4,
    },
    whatIfLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: '#8D8173',
    },
    whatIfVal: {
        fontSize: 14,
        fontWeight: '800',
        color: '#FAF7F2',
    },
});
