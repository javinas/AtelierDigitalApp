// ==============================================================================
// ATELIER DIGITAL — GRÁFICOS SVG NATIVOS PARA M13 (SIN LIBRERÍAS EXTRA)
// Archivo: src/components/analytics/WebAnalyticsCharts.tsx
// ==============================================================================

import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import type { AnalyticsTimeSeriesPoint } from '../../types/webAnalytics';
import { typography } from '../../theme/typography';

export interface DualLineChartProps {
    data: AnalyticsTimeSeriesPoint[];
    metric: 'pageViews' | 'visitors';
}

export function DualLineChart({ data, metric }: DualLineChartProps) {
    if (!data || data.length === 0) {
        return (
            <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                    Sin puntos diarios suficientes para este período.
                </Text>
            </View>
        );
    }

    const valuesCurrent = data.map((d) => d[metric]);
    const valuesPrev = data.map((d) =>
        metric === 'pageViews' ? d.previousPageViews : d.previousVisitors,
    );
    const maxValue = Math.max(1, ...valuesCurrent, ...valuesPrev);

    if (Platform.OS !== 'web') {
        return (
            <View style={styles.nativeFallback}>
                {data.slice(-7).map((pt) => {
                    const widthPct = Math.round((pt[metric] / maxValue) * 100);
                    return (
                        <View key={pt.date} style={styles.nativeRow}>
                            <Text style={styles.nativeDate}>{pt.label}</Text>
                            <View style={styles.nativeTrack}>
                                <View style={[styles.nativeFill, { width: `${widthPct}%` }]} />
                            </View>
                            <Text style={styles.nativeVal}>{pt[metric]}</Text>
                        </View>
                    );
                })}
            </View>
        );
    }

    const svgW = 680;
    const svgH = 220;
    const padL = 42;
    const padR = 16;
    const padT = 16;
    const padB = 34;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;

    const getX = (idx: number) =>
        data.length === 1 ? padL + plotW / 2 : padL + (idx / (data.length - 1)) * plotW;
    const getY = (val: number) => padT + plotH - (val / maxValue) * plotH;

    const currentPoints = data.map((d, i) => `${getX(i).toFixed(1)},${getY(d[metric]).toFixed(1)}`).join(' ');
    const prevPoints = data
        .map((d, i) =>
            `${getX(i).toFixed(1)},${getY(metric === 'pageViews' ? d.previousPageViews : d.previousVisitors).toFixed(1)}`,
        )
        .join(' ');

    const areaPath =
        data.length > 1
            ? `M ${getX(0).toFixed(1)} ${(padT + plotH).toFixed(1)} ` +
              data.map((d, i) => `L ${getX(i).toFixed(1)} ${getY(d[metric]).toFixed(1)}`).join(' ') +
              ` L ${getX(data.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
            : '';

    const gridTicks = [0, 0.5, 1].map((ratio) => ({
        y: padT + plotH - ratio * plotH,
        label: Math.round(maxValue * ratio),
    }));

    const labelStep = Math.max(1, Math.ceil(data.length / 6));

    return (
        <View style={styles.chartWrap}>
            {React.createElement(
                'svg',
                {
                    viewBox: `0 0 ${svgW} ${svgH}`,
                    style: { width: '100%', height: 220, display: 'block' },
                },
                [
                    ...gridTicks.map((t, idx) =>
                        React.createElement('g', { key: `grid-${idx}` }, [
                            React.createElement('line', {
                                key: 'line',
                                x1: padL,
                                y1: t.y,
                                x2: svgW - padR,
                                y2: t.y,
                                stroke: '#E6D9C8',
                                strokeWidth: 1,
                                strokeDasharray: idx === 0 ? undefined : '3 3',
                            }),
                            React.createElement(
                                'text',
                                {
                                    key: 'txt',
                                    x: padL - 8,
                                    y: t.y + 4,
                                    textAnchor: 'end',
                                    fill: '#766B62',
                                    fontSize: 10,
                                },
                                String(t.label),
                            ),
                        ]),
                    ),
                    areaPath
                        ? React.createElement('path', {
                              key: 'area',
                              d: areaPath,
                              fill: 'rgba(167, 131, 80, 0.14)',
                          })
                        : null,
                    React.createElement('polyline', {
                        key: 'prevLine',
                        fill: 'none',
                        stroke: '#766B62',
                        strokeWidth: 1.75,
                        strokeDasharray: '5 4',
                        points: prevPoints,
                    }),
                    React.createElement('polyline', {
                        key: 'curLine',
                        fill: 'none',
                        stroke: '#A78350',
                        strokeWidth: 2.5,
                        points: currentPoints,
                    }),
                    ...data.map((d, i) => {
                        const showXLabel = i === 0 || i === data.length - 1 || i % labelStep === 0;
                        return React.createElement('g', { key: `pt-${d.date}` }, [
                            data.length <= 35
                                ? React.createElement('circle', {
                                      key: 'dot',
                                      cx: getX(i),
                                      cy: getY(d[metric]),
                                      r: 3,
                                      fill: '#171411',
                                      stroke: '#A78350',
                                      strokeWidth: 1.5,
                                  })
                                : null,
                            showXLabel
                                ? React.createElement(
                                      'text',
                                      {
                                          key: 'xlab',
                                          x: getX(i),
                                          y: svgH - 10,
                                          textAnchor: 'middle',
                                          fill: '#766B62',
                                          fontSize: 10,
                                      },
                                      d.label,
                                  )
                                : null,
                        ]);
                    }),
                ],
            )}
            <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                    <View style={[styles.legendSwatch, { backgroundColor: '#A78350' }]} />
                    <Text style={styles.legendText}>Período seleccionado</Text>
                </View>
                <View style={styles.legendItem}>
                    <View style={[styles.legendSwatch, { backgroundColor: '#766B62', opacity: 0.7 }]} />
                    <Text style={styles.legendText}>Período anterior equivalente</Text>
                </View>
            </View>
        </View>
    );
}

export interface HorizontalBarItem {
    key: string;
    label: string;
    value: number;
    secondaryLabel?: string;
    pct: number;
    accentColor?: string;
}

export function HorizontalDistributionBars({ items }: { items: HorizontalBarItem[] }) {
    if (!items || items.length === 0) {
        return (
            <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>Sin registros en el período seleccionado.</Text>
            </View>
        );
    }

    const maxVal = Math.max(1, ...items.map((it) => it.value));

    return (
        <View style={styles.barsContainer}>
            {items.map((item) => {
                const fillPct =
                    item.pct > 0 ? Math.min(100, Math.max(3, item.pct)) : Math.round((item.value / maxVal) * 100);
                return (
                    <View key={item.key} style={styles.barItem}>
                        <View style={styles.barHeaderRow}>
                            <Text style={styles.barLabel}>{item.label}</Text>
                            <Text style={styles.barValue}>
                                {item.value.toLocaleString('es-CO')}
                                {item.secondaryLabel ? ` · ${item.secondaryLabel}` : ''}
                            </Text>
                        </View>
                        <View style={styles.barTrack}>
                            <View
                                style={[
                                    styles.barFill,
                                    {
                                        width: `${item.value > 0 ? fillPct : 0}%`,
                                        backgroundColor: item.accentColor || '#A78350',
                                    },
                                ]}
                            />
                        </View>
                    </View>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    chartWrap: {
        width: '100%',
        gap: 10,
    },
    legendRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
        paddingTop: 4,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    legendSwatch: {
        width: 14,
        height: 3,
        borderRadius: 2,
    },
    legendText: {
        fontSize: 11,
        color: '#766B62',
        fontFamily: typography.sans,
    },
    emptyBox: {
        paddingVertical: 28,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FAF5EC',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#E6D9C8',
    },
    emptyText: {
        fontSize: 12,
        color: '#766B62',
        fontFamily: typography.sans,
    },
    nativeFallback: {
        gap: 8,
    },
    nativeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    nativeDate: {
        width: 44,
        fontSize: 11,
        color: '#766B62',
    },
    nativeTrack: {
        flex: 1,
        height: 8,
        backgroundColor: '#E6D9C8',
        borderRadius: 4,
        overflow: 'hidden',
    },
    nativeFill: {
        height: '100%',
        backgroundColor: '#A78350',
    },
    nativeVal: {
        width: 42,
        textAlign: 'right',
        fontSize: 11,
        fontWeight: '700',
        color: '#171411',
    },
    barsContainer: {
        gap: 12,
    },
    barItem: {
        gap: 5,
    },
    barHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    barLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#171411',
        fontFamily: typography.sans,
    },
    barValue: {
        fontSize: 12,
        fontWeight: '700',
        color: '#8A6A4A',
        fontFamily: typography.sans,
    },
    barTrack: {
        height: 8,
        borderRadius: 4,
        backgroundColor: '#EFE6D8',
        overflow: 'hidden',
    },
    barFill: {
        height: '100%',
        borderRadius: 4,
    },
});
