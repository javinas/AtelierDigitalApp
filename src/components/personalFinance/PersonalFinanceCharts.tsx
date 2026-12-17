// ==============================================================================
// ATELIER DIGITAL — M14 2.0: GRÁFICAS SVG MODERNAS Y FUTURISTAS (ESTILO M07)
// Archivo: src/components/personalFinance/PersonalFinanceCharts.tsx
// ==============================================================================

import React, { useMemo } from 'react';
import { Platform, Text, View } from 'react-native';
import { colors } from '../../theme/colors';
import {
    PersonalCurrencyCode,
    ReportSeriesItem,
} from '../../types/personalFinance';
import { formatPersonalCurrency } from '../../utils/personalFinanceEngine';
import { PersonalAtelierIcon } from './PersonalAtelierIcon';
import { formatCompactCalendarAmount, usePersonalFinanceLayout } from './personalFinanceStyles';

function buildSmoothPath(points: { x: number; y: number }[]): string {
    if (points.length === 0) return '';
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i += 1) {
        const p0 = points[i];
        const p1 = points[i + 1];
        const cx = (p0.x + p1.x) / 2;
        d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
}

interface HomePulseBarProps {
    income: number;
    expense: number;
    currencyCode: PersonalCurrencyCode;
    compact?: boolean;
}

export function HomePulseBar({
    income,
    expense,
    currencyCode,
    compact = false,
}: HomePulseBarProps) {
    const total = income + expense;
    const incomePct = total > 0 ? Math.round((income / total) * 100) : 50;
    const expensePct = total > 0 ? 100 - incomePct : 50;

    return (
        <View
            style={{
                backgroundColor: '#221D18',
                borderRadius: compact ? 9 : 12,
                padding: compact ? 8 : 12,
                borderWidth: 1,
                borderColor: '#362F28',
                gap: compact ? 4 : 7,
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                }}
            >
                <Text style={{ fontSize: compact ? 10 : 11, fontWeight: '700', color: '#DFBD83' }}>
                    ↓ Ingresos {total > 0 ? `${incomePct}%` : '0%'}
                </Text>
                <Text style={{ fontSize: compact ? 10 : 11, fontWeight: '600', color: '#B8ACA0' }}>
                    Pulso del Mes
                </Text>
                <Text style={{ fontSize: compact ? 10 : 11, fontWeight: '700', color: '#C8B5A2' }}>
                    {total > 0 ? `${expensePct}%` : '0%'} Gastos ↑
                </Text>
            </View>
            <View
                style={{
                    height: compact ? 6 : 9,
                    borderRadius: 999,
                    backgroundColor: '#171411',
                    overflow: 'hidden',
                    flexDirection: 'row',
                }}
            >
                <View
                    style={{
                        width: `${total > 0 ? incomePct : 50}%`,
                        height: '100%',
                        backgroundColor: total > 0 ? '#C59B5F' : '#362F28',
                    }}
                />
                <View
                    style={{
                        width: `${total > 0 ? expensePct : 50}%`,
                        height: '100%',
                        backgroundColor: total > 0 ? '#6E5544' : '#2A241E',
                    }}
                />
            </View>
            {total === 0 && !compact ? (
                <Text style={{ fontSize: 11, color: '#9C8F82', textAlign: 'center' }}>
                    Registra tu primer movimiento en {currencyCode} para activar el pulso visual.
                </Text>
            ) : null}
        </View>
    );
}

interface FuturisticAreaChartProps {
    title: string;
    items: ReportSeriesItem[];
    currencyCode: PersonalCurrencyCode;
    accentColor?: string;
}

export function FuturisticAreaChart({
    title,
    items,
    currencyCode,
    accentColor = '#A78350',
}: FuturisticAreaChartProps) {
    const { isPhone } = usePersonalFinanceLayout();

    const visibleItems = useMemo(
        () => (isPhone ? items.slice(-6) : items),
        [items, isPhone],
    );

    const geometry = useMemo(() => {
        const W = isPhone ? 330 : 620;
        const H = isPhone ? 178 : 210;
        const padL = isPhone ? 36 : 48;
        const padR = 14;
        const padT = 22;
        const padB = 32;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;

        const maxVal = Math.max(
            1,
            ...visibleItems.map((it) => Math.max(0, Number(it.amount) || 0)),
        );

        const points = visibleItems.map((it, idx) => {
            const x =
                visibleItems.length === 1
                    ? padL + plotW / 2
                    : padL + (idx / (visibleItems.length - 1)) * plotW;
            const ratio = (Number(it.amount) || 0) / maxVal;
            const y = padT + plotH - ratio * plotH;
            return { x, y, item: it };
        });

        const linePath = buildSmoothPath(points);
        const areaPath =
            points.length >= 2
                ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
                : '';

        const yTicks = [0, 0.5, 1].map((t) => {
            const val = maxVal * t;
            return {
                y: padT + plotH - t * plotH,
                label: formatCompactCalendarAmount(val, currencyCode),
            };
        });

        return { W, H, padL, padR, padT, padB, plotH, points, linePath, areaPath, yTicks };
    }, [visibleItems, currencyCode, isPhone]);

    if (items.length === 0) return null;

    if (Platform.OS !== 'web') {
        return (
            <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.atelierBlack }}>
                    {title}
                </Text>
                {items.map((it) => (
                    <View key={it.key} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={{ fontSize: 12, color: colors.textSecondary }}>{it.label}</Text>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.atelierBlack }}>
                            {formatPersonalCurrency(it.amount, currencyCode)}
                        </Text>
                    </View>
                ))}
            </View>
        );
    }

    const gradId = `m14Grad-${accentColor.replace('#', '')}`;

    return (
        <View
            style={{
                backgroundColor: colors.atelierBlack,
                borderRadius: 16,
                padding: isPhone ? 12 : 16,
                borderWidth: 1,
                borderColor: '#2D2721',
                gap: 8,
            }}
        >
            <Text
                style={{
                    fontSize: 11,
                    fontWeight: '700',
                    letterSpacing: 1.1,
                    color: colors.champagneGold,
                    textTransform: 'uppercase',
                }}
            >
                {title}
            </Text>

            <View style={{ width: '100%' }}>
                <svg
                    viewBox={`0 0 ${geometry.W} ${geometry.H}`}
                    width="100%"
                    height={isPhone ? 185 : 210}
                    style={{ display: 'block', overflow: 'visible' }}
                >
                    <defs>
                        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={accentColor} stopOpacity="0.45" />
                            <stop offset="80%" stopColor={accentColor} stopOpacity="0.06" />
                            <stop offset="100%" stopColor="#171411" stopOpacity="0.0" />
                        </linearGradient>
                    </defs>

                    {geometry.yTicks.map((tick, idx) => (
                        <g key={`tick-${idx}`}>
                            <line
                                x1={geometry.padL}
                                y1={tick.y}
                                x2={geometry.W - geometry.padR}
                                y2={tick.y}
                                stroke="rgba(223, 189, 131, 0.14)"
                                strokeDasharray={idx === 0 ? undefined : '4 5'}
                                strokeWidth="1"
                            />
                            <text
                                x={geometry.padL - 8}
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

                    {geometry.areaPath ? (
                        <path d={geometry.areaPath} fill={`url(#${gradId})`} />
                    ) : null}

                    {geometry.points.length >= 2 ? (
                        <path
                            d={geometry.linePath}
                            fill="none"
                            stroke={accentColor}
                            strokeWidth="3"
                            strokeLinecap="round"
                        />
                    ) : null}

                    {geometry.points.map((pt, idx) => {
                        const shortLabel =
                            pt.item.label.length > (isPhone ? 8 : 13)
                                ? `${pt.item.label.slice(0, isPhone ? 7 : 12)}…`
                                : pt.item.label;
                        return (
                            <g key={`pt-${idx}`}>
                                <line
                                    x1={pt.x}
                                    y1={pt.y}
                                    x2={pt.x}
                                    y2={geometry.padT + geometry.plotH}
                                    stroke="rgba(167, 131, 80, 0.18)"
                                    strokeWidth="1"
                                />
                                <circle
                                    cx={pt.x}
                                    cy={pt.y}
                                    r="6"
                                    fill={pt.item.colorHex || accentColor}
                                    fillOpacity="0.25"
                                />
                                <circle
                                    cx={pt.x}
                                    cy={pt.y}
                                    r="3.8"
                                    fill={pt.item.colorHex || accentColor}
                                    stroke="#171411"
                                    strokeWidth="1.5"
                                />
                                <text
                                    x={pt.x}
                                    y={pt.y - 10}
                                    textAnchor="middle"
                                    fill="#F8F2E9"
                                    fontSize="9.5"
                                    fontWeight="700"
                                >
                                    {formatCompactCalendarAmount(pt.item.amount, currencyCode)}
                                </text>
                                <text
                                    x={pt.x}
                                    y={geometry.H - 10}
                                    textAnchor="middle"
                                    fill="#B8ACA0"
                                    fontSize="9.5"
                                >
                                    {shortLabel}
                                </text>
                            </g>
                        );
                    })}
                </svg>
            </View>
        </View>
    );
}

interface FuturisticDonutChartProps {
    title: string;
    centerLabel: string;
    centerValue: number;
    items: ReportSeriesItem[];
    currencyCode: PersonalCurrencyCode;
}

export function FuturisticDonutChart({
    title,
    centerLabel,
    centerValue,
    items,
    currencyCode,
}: FuturisticDonutChartProps) {
    const { isPhone } = usePersonalFinanceLayout();

    const segments = useMemo(() => {
        const sliced = items.slice(0, 7);
        const total = sliced.reduce((acc, it) => acc + Math.max(0, Number(it.amount) || 0), 0);
        const radius = 56;
        const circumference = 2 * Math.PI * radius;
        const dashes = sliced.map((it) => {
            const val = Math.max(0, Number(it.amount) || 0);
            const frac = total > 0 ? val / total : 0;
            return frac * circumference;
        });

        return sliced.map((it, idx) => {
            const dash = dashes[idx];
            const offset = dashes.slice(0, idx).reduce((sum, d) => sum + d, 0);
            return {
                item: it,
                dashArray: `${dash.toFixed(2)} ${circumference.toFixed(2)}`,
                dashOffset: -offset,
                radius,
            };
        });
    }, [items]);

    if (items.length === 0) return null;

    return (
        <View
            style={{
                backgroundColor: colors.atelierBlack,
                borderRadius: 16,
                padding: isPhone ? 14 : 18,
                borderWidth: 1,
                borderColor: '#2D2721',
                gap: 14,
            }}
        >
            <Text
                style={{
                    fontSize: 11,
                    fontWeight: '700',
                    letterSpacing: 1.1,
                    color: colors.champagneGold,
                    textTransform: 'uppercase',
                }}
            >
                {title}
            </Text>

            <View
                style={{
                    flexDirection: isPhone ? 'column' : 'row',
                    alignItems: 'center',
                    gap: 18,
                }}
            >
                {Platform.OS === 'web' ? (
                    <View style={{ width: 152, height: 152, alignItems: 'center', justifyContent: 'center' }}>
                        <svg width="152" height="152" viewBox="0 0 152 152">
                            <circle
                                cx="76"
                                cy="76"
                                r="56"
                                fill="none"
                                stroke="#2C251E"
                                strokeWidth="18"
                            />
                            <g transform="rotate(-90 76 76)">
                                {segments.map((seg) => (
                                    <circle
                                        key={seg.item.key}
                                        cx="76"
                                        cy="76"
                                        r={seg.radius}
                                        fill="none"
                                        stroke={seg.item.colorHex || colors.champagneGold}
                                        strokeWidth="18"
                                        strokeDasharray={seg.dashArray}
                                        strokeDashoffset={seg.dashOffset}
                                    />
                                ))}
                            </g>
                            <text
                                x="76"
                                y="70"
                                textAnchor="middle"
                                fill="#B8ACA0"
                                fontSize="9.5"
                                fontWeight="600"
                            >
                                {centerLabel}
                            </text>
                            <text
                                x="76"
                                y="88"
                                textAnchor="middle"
                                fill="#F8F2E9"
                                fontSize="13.5"
                                fontWeight="700"
                            >
                                {formatCompactCalendarAmount(centerValue, currencyCode)}
                            </text>
                        </svg>
                    </View>
                ) : null}

                <View style={{ flex: 1, width: '100%', gap: 8 }}>
                    {items.slice(0, 7).map((it) => (
                        <View
                            key={it.key}
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 10,
                            }}
                        >
                            <View
                                style={{
                                    flex: 1,
                                    minWidth: 0,
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 8,
                                }}
                            >
                                <View
                                    style={{
                                        width: 10,
                                        height: 10,
                                        borderRadius: 999,
                                        backgroundColor: it.colorHex || colors.champagneGold,
                                    }}
                                />
                                {it.icon ? (
                                    <PersonalAtelierIcon
                                        icon={it.icon}
                                        color={it.colorHex || colors.champagneGold}
                                        size={14}
                                    />
                                ) : null}
                                <Text
                                    style={{ fontSize: 12.5, fontWeight: '600', color: colors.ivoryWarm }}
                                    numberOfLines={1}
                                >
                                    {it.label}
                                </Text>
                            </View>
                            <Text
                                style={{
                                    flexShrink: 0,
                                    fontSize: 12.5,
                                    fontWeight: '700',
                                    color: '#DFBD83',
                                }}
                            >
                                {formatPersonalCurrency(it.amount, currencyCode)} ({it.percentage}%)
                            </Text>
                        </View>
                    ))}
                </View>
            </View>
        </View>
    );
}

interface RadialBudgetGaugeProps {
    usedPct: number;
    isOverBudget: boolean;
    size?: number;
    darkSurface?: boolean;
}

export function RadialBudgetGauge({
    usedPct,
    isOverBudget,
    size = 60,
    darkSurface = false,
}: RadialBudgetGaugeProps) {
    const clamped = Math.min(100, Math.max(0, usedPct));
    const center = size / 2;
    const strokeW = size >= 80 ? 7 : 6;
    const radius = Math.max(16, center - strokeW);
    const circumference = 2 * Math.PI * radius;
    const dash = (clamped / 100) * circumference;
    const strokeColor = isOverBudget
        ? colors.error
        : usedPct >= 80
          ? colors.champagneGold
          : darkSurface
            ? '#34D399'
            : colors.success;

    if (Platform.OS !== 'web') {
        return (
            <View
                style={{
                    width: size,
                    height: size,
                    borderRadius: 999,
                    borderWidth: 4,
                    borderColor: strokeColor,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <Text
                    style={{
                        fontSize: size >= 80 ? 14 : 11,
                        fontWeight: '700',
                        color: darkSurface ? colors.ivoryWarm : colors.atelierBlack,
                    }}
                >
                    {Math.round(usedPct)}%
                </Text>
            </View>
        );
    }

    return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="none"
                    stroke={darkSurface ? '#2C251E' : '#EFE6D8'}
                    strokeWidth={strokeW}
                />
                <circle
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={strokeW}
                    strokeLinecap="round"
                    strokeDasharray={`${dash.toFixed(1)} ${circumference.toFixed(1)}`}
                    transform={`rotate(-90 ${center} ${center})`}
                />
                <text
                    x={center}
                    y={center + (size >= 80 ? 5 : 4)}
                    textAnchor="middle"
                    fill={darkSurface ? '#F8F2E9' : '#171411'}
                    fontSize={size >= 80 ? '15' : '11'}
                    fontWeight="700"
                >
                    {Math.round(usedPct)}%
                </text>
            </svg>
        </View>
    );
}

export interface GroupedCashflowPoint {
    key: string;
    label: string;
    income: number;
    expense: number;
}

interface FuturisticGroupedBarChartProps {
    title: string;
    series: GroupedCashflowPoint[];
    currencyCode: PersonalCurrencyCode;
}

export function FuturisticGroupedBarChart({
    title,
    series,
    currencyCode,
}: FuturisticGroupedBarChartProps) {
    const { isPhone } = usePersonalFinanceLayout();
    const visibleSeries = useMemo(
        () => series.slice(isPhone ? -5 : -8),
        [series, isPhone],
    );

    const geometry = useMemo(() => {
        const W = isPhone ? 330 : 620;
        const H = isPhone ? 186 : 226;
        const padL = isPhone ? 12 : 18;
        const padR = isPhone ? 12 : 18;
        const padT = 26;
        const padB = 34;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const maxVal = Math.max(
            1,
            ...visibleSeries.map((s) => Math.max(s.income, s.expense)),
        );
        const slotW = plotW / Math.max(1, visibleSeries.length);
        const barW = Math.min(isPhone ? 14 : 22, Math.max(8, slotW * 0.28));

        const bars = visibleSeries.map((item, idx) => {
            const centerX = padL + slotW * idx + slotW / 2;
            const incH = item.income > 0 ? Math.max(4, (item.income / maxVal) * plotH) : 0;
            const expH = item.expense > 0 ? Math.max(4, (item.expense / maxVal) * plotH) : 0;
            const baseY = padT + plotH;
            return {
                item,
                centerX,
                incX: centerX - barW - 2,
                expX: centerX + 2,
                incY: baseY - incH,
                expY: baseY - expH,
                incH,
                expH,
                barW,
                baseY,
            };
        });

        return { W, H, padL, padR, padT, padB, plotW, plotH, bars };
    }, [visibleSeries, isPhone]);

    if (visibleSeries.length === 0) return null;

    if (Platform.OS !== 'web') {
        const maxVal = Math.max(1, ...visibleSeries.map((s) => Math.max(s.income, s.expense)));
        return (
            <View
                style={{
                    backgroundColor: colors.atelierBlack,
                    borderRadius: 16,
                    padding: 14,
                    borderWidth: 1,
                    borderColor: '#2D2721',
                    gap: 10,
                }}
            >
                <Text
                    style={{
                        fontSize: 11,
                        fontWeight: '700',
                        letterSpacing: 1.1,
                        color: colors.champagneGold,
                        textTransform: 'uppercase',
                    }}
                >
                    {title}
                </Text>
                {visibleSeries.map((s) => (
                    <View key={s.key} style={{ gap: 4 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                            <Text style={{ fontSize: 12, color: colors.ivoryWarm, fontWeight: '600' }}>
                                {s.label}
                            </Text>
                            <Text style={{ fontSize: 11.5, color: '#DFBD83', fontWeight: '700' }}>
                                +{formatCompactCalendarAmount(s.income, currencyCode)} / -
                                {formatCompactCalendarAmount(s.expense, currencyCode)}
                            </Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                            <View
                                style={{
                                    height: 6,
                                    width: `${Math.round((s.income / maxVal) * 48)}%`,
                                    backgroundColor: '#34D399',
                                    borderRadius: 999,
                                }}
                            />
                            <View
                                style={{
                                    height: 6,
                                    width: `${Math.round((s.expense / maxVal) * 48)}%`,
                                    backgroundColor: '#E07A7A',
                                    borderRadius: 999,
                                }}
                            />
                        </View>
                    </View>
                ))}
            </View>
        );
    }

    return (
        <View
            style={{
                backgroundColor: colors.atelierBlack,
                borderRadius: 16,
                padding: isPhone ? 12 : 16,
                borderWidth: 1,
                borderColor: '#2D2721',
                gap: 10,
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                }}
            >
                <Text
                    style={{
                        fontSize: 11,
                        fontWeight: '700',
                        letterSpacing: 1.1,
                        color: colors.champagneGold,
                        textTransform: 'uppercase',
                    }}
                >
                    {title}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <View
                            style={{
                                width: 8,
                                height: 8,
                                borderRadius: 999,
                                backgroundColor: '#34D399',
                            }}
                        />
                        <Text style={{ fontSize: 10.5, color: '#9BD5A7', fontWeight: '600' }}>
                            Ingresos
                        </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <View
                            style={{
                                width: 8,
                                height: 8,
                                borderRadius: 999,
                                backgroundColor: '#E07A7A',
                            }}
                        />
                        <Text style={{ fontSize: 10.5, color: '#F1A6A6', fontWeight: '600' }}>
                            Gastos
                        </Text>
                    </View>
                </View>
            </View>

            <View style={{ width: '100%', alignItems: 'center' }}>
                <svg
                    viewBox={`0 0 ${geometry.W} ${geometry.H}`}
                    width="100%"
                    height={geometry.H}
                    style={{ maxWidth: '100%', overflow: 'visible' }}
                >
                    <defs>
                        <linearGradient id="pf-bar-inc" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#34D399" stopOpacity="0.95" />
                            <stop offset="100%" stopColor="#1F6F52" stopOpacity="0.8" />
                        </linearGradient>
                        <linearGradient id="pf-bar-exp" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#E07A7A" stopOpacity="0.95" />
                            <stop offset="100%" stopColor="#9E3B3B" stopOpacity="0.8" />
                        </linearGradient>
                    </defs>

                    {[0.25, 0.5, 0.75, 1].map((frac) => {
                        const y = geometry.padT + geometry.plotH * (1 - frac);
                        return (
                            <line
                                key={frac}
                                x1={geometry.padL}
                                y1={y}
                                x2={geometry.W - geometry.padR}
                                y2={y}
                                stroke="#2D2721"
                                strokeDasharray="3 4"
                                strokeWidth="1"
                            />
                        );
                    })}

                    <line
                        x1={geometry.padL}
                        y1={geometry.padT + geometry.plotH}
                        x2={geometry.W - geometry.padR}
                        y2={geometry.padT + geometry.plotH}
                        stroke="#4B3E31"
                        strokeWidth="1.2"
                    />

                    {geometry.bars.map((b) => {
                        const shortLabel =
                            b.item.label.length > (isPhone ? 7 : 11)
                                ? `${b.item.label.slice(0, isPhone ? 6 : 10)}…`
                                : b.item.label;
                        return (
                            <g key={b.item.key}>
                                {b.incH > 0 ? (
                                    <>
                                        <rect
                                            x={b.incX}
                                            y={b.incY}
                                            width={b.barW}
                                            height={b.incH}
                                            rx="4"
                                            fill="url(#pf-bar-inc)"
                                        />
                                        <text
                                            x={b.incX + b.barW / 2}
                                            y={b.incY - 5}
                                            textAnchor="middle"
                                            fill="#9BD5A7"
                                            fontSize="8.5"
                                            fontWeight="700"
                                        >
                                            {formatCompactCalendarAmount(b.item.income, currencyCode)}
                                        </text>
                                    </>
                                ) : null}
                                {b.expH > 0 ? (
                                    <>
                                        <rect
                                            x={b.expX}
                                            y={b.expY}
                                            width={b.barW}
                                            height={b.expH}
                                            rx="4"
                                            fill="url(#pf-bar-exp)"
                                        />
                                        <text
                                            x={b.expX + b.barW / 2}
                                            y={b.expY - 5}
                                            textAnchor="middle"
                                            fill="#F1A6A6"
                                            fontSize="8.5"
                                            fontWeight="700"
                                        >
                                            {formatCompactCalendarAmount(b.item.expense, currencyCode)}
                                        </text>
                                    </>
                                ) : null}
                                <text
                                    x={b.centerX}
                                    y={geometry.H - 10}
                                    textAnchor="middle"
                                    fill="#B8ACA0"
                                    fontSize="9.5"
                                    fontWeight="600"
                                >
                                    {shortLabel}
                                </text>
                            </g>
                        );
                    })}
                </svg>
            </View>
        </View>
    );
}
