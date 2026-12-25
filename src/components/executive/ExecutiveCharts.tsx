// ==============================================================================
// ATELIER DIGITAL — GRÁFICAS SVG FUTURISTAS OBSIDIANA & ORO: M11
// Archivo: src/components/executive/ExecutiveCharts.tsx
// ==============================================================================

import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { typography } from '../../theme/typography';
import {
    AtelierStageMetric,
    ExecutiveFunnelStage,
    ExecutiveRoleMode,
} from '../../types/executiveDashboard';
import { ExecutiveIcon } from './ExecutiveAtelierIcons';

export function HeroSparklineSvg({ points }: { points: number[] }) {
    const safePoints = points.length >= 2 ? points : [0, 0, 0, 0, 0, 0];
    const width = 108;
    const height = 42;
    const padX = 4;
    const padY = 6;
    const maxVal = Math.max(...safePoints, 1);

    if (Platform.OS !== 'web') {
        return (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 34 }}>
                {safePoints.map((v, idx) => (
                    <View
                        key={String(idx)}
                        style={{
                            width: 6,
                            height: Math.max(4, Math.round((v / maxVal) * 28)),
                            borderRadius: 3,
                            backgroundColor: '#DFBD83',
                        }}
                    />
                ))}
            </View>
        );
    }

    const coords = safePoints.map((val, idx) => {
        const x = padX + (idx / (safePoints.length - 1)) * (width - padX * 2);
        const y = height - padY - (val / maxVal) * (height - padY * 2);
        return { x, y };
    });

    const linePath = coords
        .map((pt, idx) => {
            if (idx === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
            const prev = coords[idx - 1];
            const midX = ((prev.x + pt.x) / 2).toFixed(1);
            return `C ${midX} ${prev.y.toFixed(1)}, ${midX} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
        })
        .join(' ');

    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height} L ${coords[0].x.toFixed(1)} ${height} Z`;
    const last = coords[coords.length - 1];

    return (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: 'block', flexShrink: 0 }}>
            <defs>
                <linearGradient id="m11HeroSparkGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#DFBD83" stopOpacity={0.38} />
                    <stop offset="100%" stopColor="#DFBD83" stopOpacity={0.0} />
                </linearGradient>
            </defs>
            <path d={areaPath} fill="url(#m11HeroSparkGrad)" />
            <path d={linePath} fill="none" stroke="#DFBD83" strokeWidth={2} strokeLinecap="round" />
            <circle cx={last.x} cy={last.y} r={3.2} fill="#DFBD83" />
        </svg>
    );
}

export function FitAccuracyRadialGaugeSvg({ percentage }: { percentage: number | null }) {
    const size = 48;
    const strokeWidth = 5;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const clamped = percentage !== null ? Math.max(0, Math.min(100, percentage)) : 0;
    const offset = circumference - (clamped / 100) * circumference;

    if (Platform.OS !== 'web') {
        return (
            <View
                style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    borderWidth: 3,
                    borderColor: '#DFBD83',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <Text style={{ color: '#F8F2E9', fontSize: 11, fontWeight: '700' }}>
                    {percentage !== null ? `${Math.round(clamped)}%` : '—'}
                </Text>
            </View>
        );
    }

    return (
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block', flexShrink: 0 }}>
            <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke="rgba(223, 189, 131, 0.18)"
                strokeWidth={strokeWidth}
                fill="none"
            />
            {percentage !== null ? (
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke="#DFBD83"
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${circumference} ${circumference}`}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                    fill="none"
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
            ) : null}
        </svg>
    );
}

interface ExecutiveFunnelChartProps {
    stages: ExecutiveFunnelStage[];
    roleMode: ExecutiveRoleMode;
    isCompact: boolean;
    periodLabel?: string;
    onNavigateStage: (route: string) => void;
}

export function ExecutiveFunnelChartSvg({
    stages,
    roleMode,
    isCompact,
    periodLabel,
    onNavigateStage,
}: ExecutiveFunnelChartProps) {
    const svgW = 540;
    const svgH = 152;
    const cols = stages.length || 5;
    const colW = svgW / cols;

    const normalizedHeights = stages.map((st, idx) => {
        if (st.count === null || st.count === 0) {
            return Math.max(22, 92 - idx * 14);
        }
        const logs = stages.map((s) => (s.count && s.count > 0 ? Math.log10(s.count + 1) : 0));
        const maxLog = Math.max(...logs, 1);
        const ratio = logs[idx] / maxLog;
        return Math.round(28 + ratio * 96);
    });

    const topPoints = normalizedHeights.map((h, idx) => ({
        x1: idx * colW + 4,
        x2: (idx + 1) * colW - 4,
        y: svgH - 12 - h,
    }));

    const ridgePath = topPoints
        .map((seg, idx) => {
            if (idx === 0) {
                return `M ${seg.x1} ${seg.y} L ${seg.x2} ${seg.y}`;
            }
            const prev = topPoints[idx - 1];
            const midX = (prev.x2 + seg.x1) / 2;
            return `C ${midX} ${prev.y}, ${midX} ${seg.y}, ${seg.x1} ${seg.y} L ${seg.x2} ${seg.y}`;
        })
        .join(' ');

    const areaPath = `${ridgePath} L ${topPoints[topPoints.length - 1].x2} ${svgH - 8} L ${topPoints[0].x1} ${svgH - 8} Z`;

    return (
        <View style={styles.obsidianCard}>
            <View style={styles.cardHeaderRow}>
                <View style={styles.titleRow}>
                    <ExecutiveIcon name="funnel" size={18} color="#DFBD83" />
                    <View>
                        <Text style={styles.obsidianTitle}>Embudo Integral del Atelier</Text>
                        <Text style={styles.obsidianSub}>
                            Recorrido real desde la landing pública hasta entrega con paz y salvo
                        </Text>
                    </View>
                </View>
                <View style={styles.goldTag}>
                    <Text style={styles.goldTagText}>
                        M13 → M06{periodLabel ? ` · ${periodLabel}` : ''}
                    </Text>
                </View>
            </View>

            <View style={[styles.funnelMetricsGrid, isCompact && styles.funnelMetricsGridCompact]}>
                {stages.map((st) => {
                    const target = roleMode === 'admin' ? st.adminRoute || st.designerRoute : st.designerRoute;
                    const stepLabel =
                        st.key === 'web_visitors'
                            ? 'Tráfico web'
                            : st.conversionFromPrevPct === null
                            ? 'Sin base previa'
                            : st.conversionFromPrevPct > 100
                            ? 'Multicanal (Web + Taller)'
                            : `${st.conversionFromPrevPct}% del paso previo`;
                    return (
                        <TouchableOpacity
                            key={st.key}
                            style={[styles.funnelColBox, isCompact && styles.funnelColBoxCompact]}
                            onPress={() => target && onNavigateStage(target)}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.funnelColModule}>{st.moduleCode}</Text>
                            <Text style={styles.funnelColLabel} numberOfLines={2}>
                                {st.shortLabel}
                            </Text>
                            <Text style={styles.funnelColNumber}>
                                {st.count !== null ? st.count.toLocaleString('es-CO') : 'N/D'}
                            </Text>
                            <Text style={styles.funnelColConv} numberOfLines={2}>
                                {stepLabel}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            <View style={styles.svgContainer}>
                {Platform.OS === 'web' ? (
                    <svg
                        width="100%"
                        height={svgH}
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        preserveAspectRatio="none"
                        style={{ display: 'block' }}
                    >
                        <defs>
                            <linearGradient id="m11FunnelFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#DFBD83" stopOpacity={0.42} />
                                <stop offset="65%" stopColor="#A78350" stopOpacity={0.14} />
                                <stop offset="100%" stopColor="#171411" stopOpacity={0.02} />
                            </linearGradient>
                        </defs>

                        {[0.25, 0.5, 0.75].map((ratio) => (
                            <line
                                key={String(ratio)}
                                x1={0}
                                y1={Math.round(svgH * ratio)}
                                x2={svgW}
                                y2={Math.round(svgH * ratio)}
                                stroke="rgba(230, 217, 200, 0.08)"
                                strokeWidth={1}
                            />
                        ))}

                        {topPoints.map((seg, idx) => (
                            <rect
                                key={stages[idx].key}
                                x={seg.x1}
                                y={seg.y}
                                width={Math.max(20, seg.x2 - seg.x1)}
                                height={Math.max(10, svgH - 12 - seg.y)}
                                rx={6}
                                fill="rgba(223, 189, 131, 0.07)"
                            />
                        ))}

                        <path d={areaPath} fill="url(#m11FunnelFill)" />
                        <path d={ridgePath} fill="none" stroke="#DFBD83" strokeWidth={2.5} strokeLinecap="round" />

                        {topPoints.map((seg, idx) => (
                            <circle
                                key={`${stages[idx].key}_dot`}
                                cx={(seg.x1 + seg.x2) / 2}
                                cy={seg.y}
                                r={3.5}
                                fill="#F8F2E9"
                                stroke="#DFBD83"
                                strokeWidth={1.6}
                            />
                        ))}
                    </svg>
                ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 84, paddingTop: 10 }}>
                        {normalizedHeights.map((h, idx) => (
                            <View
                                key={stages[idx].key}
                                style={{
                                    flex: 1,
                                    height: Math.max(16, Math.round(h * 0.65)),
                                    borderRadius: 6,
                                    backgroundColor: 'rgba(223, 189, 131, 0.35)',
                                    borderTopWidth: 2,
                                    borderTopColor: '#DFBD83',
                                }}
                            />
                        ))}
                    </View>
                )}
            </View>

            <Text style={styles.funnelExplainNote}>
                Lectura rápida: mide el movimiento dentro del período seleccionado. Cuando una etapa
                recibe clientas directo por WhatsApp o taller presencial (sin formulario web), marca
                «Multicanal» en vez de superar 100%.
            </Text>
        </View>
    );
}

interface AtelierStageFlowCardProps {
    stages: AtelierStageMetric[];
    totalPieces: number;
    avgCycleDays: number | null;
    vipRetentionPct: number | null;
    vipRepeatClientsCount: number;
    onOpenCreations: () => void;
}

export function AtelierStageFlowCard({
    stages,
    totalPieces,
    avgCycleDays,
    vipRetentionPct,
    vipRepeatClientsCount,
    onOpenCreations,
}: AtelierStageFlowCardProps) {
    const maxCount = Math.max(...stages.map((s) => s.count), 1);

    return (
        <View style={styles.linenCard}>
            <View style={styles.cardHeaderRow}>
                <View>
                    <Text style={styles.linenTitle}>Flujo del Taller por Etapa</Text>
                    <Text style={styles.linenSub}>
                        {totalPieces} pieza(s) en seguimiento operativo de alta costura
                    </Text>
                </View>
                <TouchableOpacity style={styles.linenActionBtn} onPress={onOpenCreations} activeOpacity={0.82}>
                    <Text style={styles.linenActionBtnText}>Ver M03 →</Text>
                </TouchableOpacity>
            </View>

            <View style={styles.barsList}>
                {stages.map((st) => {
                    const widthPct = totalPieces > 0 ? Math.max(st.count > 0 ? 8 : 0, Math.round((st.count / maxCount) * 100)) : 0;
                    return (
                        <View key={st.key} style={styles.barRow}>
                            <View style={styles.barLabelCol}>
                                <Text style={styles.barLabel} numberOfLines={1}>
                                    {st.label}
                                </Text>
                            </View>
                            <View style={styles.barTrack}>
                                <View
                                    style={[
                                        styles.barFill,
                                        {
                                            width: `${widthPct}%`,
                                            backgroundColor: st.accentColor,
                                        },
                                    ]}
                                />
                            </View>
                            <View style={styles.barValueCol}>
                                <Text style={styles.barCountText}>{st.count} pza</Text>
                                <Text style={styles.barPctText}>{st.percentage}%</Text>
                            </View>
                        </View>
                    );
                })}
            </View>

            <View style={styles.craftFootRow}>
                <View style={styles.craftFootPill}>
                    <Text style={styles.craftFootLabel}>TIEMPO PROMEDIO DE CICLO</Text>
                    <Text style={styles.craftFootVal}>
                        {avgCycleDays !== null ? `${avgCycleDays} días` : 'Pendiente de entregas'}
                    </Text>
                    <Text style={styles.craftFootHint}>Desde creación hasta entrega final</Text>
                </View>
                <View style={styles.craftFootPill}>
                    <Text style={styles.craftFootLabel}>RETENCIÓN VIP (2+ PIEZAS)</Text>
                    <Text style={styles.craftFootVal}>
                        {vipRetentionPct !== null
                            ? `${vipRetentionPct}% · ${vipRepeatClientsCount} clienta(s)`
                            : 'Sin datos'}
                    </Text>
                    <Text style={styles.craftFootHint}>Clientas que han vuelto por otra prenda</Text>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    obsidianCard: {
        backgroundColor: '#171411',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.32)',
    },
    cardHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
        marginBottom: 14,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        flex: 1,
    },
    obsidianTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 18,
        color: '#F8F2E9',
    },
    obsidianSub: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#B5A898',
        marginTop: 2,
    },
    goldTag: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: 'rgba(223, 189, 131, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.35)',
    },
    goldTagText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 11,
        color: '#DFBD83',
        letterSpacing: 0.4,
    },
    funnelMetricsGrid: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 8,
    },
    funnelMetricsGridCompact: {
        flexWrap: 'wrap',
    },
    funnelColBox: {
        flex: 1,
        minWidth: 88,
        backgroundColor: 'rgba(248, 242, 233, 0.04)',
        borderRadius: 12,
        padding: 10,
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.10)',
    },
    funnelColBoxCompact: {
        minWidth: '47%',
    },
    funnelColModule: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 10,
        color: '#A78350',
        letterSpacing: 0.7,
    },
    funnelColLabel: {
        fontFamily: typography.sans,
        fontWeight: '500',
        fontSize: 11,
        color: '#E6D9C8',
        marginTop: 2,
        minHeight: 28,
    },
    funnelColNumber: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 20,
        color: '#F8F2E9',
        marginTop: 2,
    },
    funnelColConv: {
        fontFamily: typography.sans,
        fontSize: 10,
        color: '#B5A898',
        marginTop: 2,
    },
    svgContainer: {
        width: '100%',
        marginTop: 4,
    },
    linenCard: {
        backgroundColor: '#F5EDE2',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E6D9C8',
    },
    linenTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 18,
        color: '#171411',
    },
    linenSub: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#766B62',
        marginTop: 2,
    },
    linenActionBtn: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#EFE4D3',
        borderWidth: 1,
        borderColor: '#D6C3A9',
    },
    linenActionBtnText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 11,
        color: '#6E5544',
    },
    barsList: {
        gap: 12,
    },
    barRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    barLabelCol: {
        width: 132,
    },
    barLabel: {
        fontFamily: typography.sans,
        fontWeight: '500',
        fontSize: 12,
        color: '#2B241E',
    },
    barTrack: {
        flex: 1,
        height: 11,
        borderRadius: 999,
        backgroundColor: '#EAE0D2',
        overflow: 'hidden',
    },
    barFill: {
        height: '100%',
        borderRadius: 999,
    },
    barValueCol: {
        width: 72,
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'baseline',
        gap: 5,
    },
    barCountText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 12,
        color: '#171411',
    },
    barPctText: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#766B62',
    },
    craftFootRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 16,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: '#E6D9C8',
    },
    craftFootPill: {
        flex: 1,
        minWidth: 180,
        backgroundColor: '#FAF5EE',
        borderRadius: 12,
        padding: 11,
        borderWidth: 1,
        borderColor: '#E6D9C8',
    },
    craftFootLabel: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 10,
        letterSpacing: 0.6,
        color: '#8A6A4A',
    },
    craftFootVal: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 15,
        color: '#171411',
        marginTop: 3,
    },
    craftFootHint: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#766B62',
        marginTop: 2,
    },
    funnelExplainNote: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#A99C8B',
        lineHeight: 16,
        marginTop: 10,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.08)',
        paddingTop: 8,
    },
});
