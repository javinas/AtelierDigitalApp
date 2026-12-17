// ==============================================================================
// ATELIER DIGITAL — CENTRO DE INTEGRACIONES REALES: M11
// Archivo: src/components/executive/IntegrationHubPanel.tsx
// ==============================================================================

import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { typography } from '../../theme/typography';
import {
    ExecutiveRoleMode,
    IntegrationConnectorHealth,
    IntegrationHealthStatus,
} from '../../types/executiveDashboard';
import { ExecutiveIcon, ExecutiveIconName } from './ExecutiveAtelierIcons';

interface IntegrationHubPanelProps {
    connectors: IntegrationConnectorHealth[];
    roleMode: ExecutiveRoleMode;
    isCompact: boolean;
    probingLive: boolean;
    healthBackendMode: 'edge_function' | 'local_fallback';
    onRunLiveProbes: () => void;
    onNavigate: (route: string) => void;
}

function resolveConnectorIcon(id: string): ExecutiveIconName {
    if (id.includes('ga4')) return 'analytics';
    if (id.includes('smtp')) return 'mail';
    if (id.includes('trm')) return 'trm';
    if (id.includes('copilot')) return 'copilot';
    if (id.includes('portal')) return 'portal';
    if (id.includes('agenda')) return 'calendar';
    if (id.includes('journal') || id.includes('editorial')) return 'journal';
    return 'upcoming';
}

function resolveStatusPalette(status: IntegrationHealthStatus): {
    dot: string;
    pillBg: string;
    pillText: string;
} {
    switch (status) {
        case 'operational':
            return {
                dot: '#5B7562',
                pillBg: 'rgba(91, 117, 98, 0.22)',
                pillText: '#B8D4BF',
            };
        case 'attention':
        case 'pending':
            return {
                dot: '#DFBD83',
                pillBg: 'rgba(223, 189, 131, 0.16)',
                pillText: '#DFBD83',
            };
        case 'degraded':
            return {
                dot: '#A4656A',
                pillBg: 'rgba(164, 101, 106, 0.22)',
                pillText: '#E2B4B7',
            };
        case 'upcoming':
        default:
            return {
                dot: '#8E8377',
                pillBg: 'rgba(142, 131, 119, 0.18)',
                pillText: '#C9BFB3',
            };
    }
}

export function IntegrationHubPanel({
    connectors,
    roleMode,
    isCompact,
    probingLive,
    healthBackendMode,
    onRunLiveProbes,
    onNavigate,
}: IntegrationHubPanelProps) {
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [showUpcoming, setShowUpcoming] = useState<boolean>(false);

    const realConnectors = connectors.filter((c) => c.category === 'real');
    const upcomingConnectors = connectors.filter((c) => c.category === 'upcoming');
    const selectedConnector =
        roleMode === 'admin'
            ? connectors.find((c) => c.id === selectedId) ?? null
            : null;

    return (
        <View style={styles.card}>
            <View style={styles.headerRow}>
                <View style={styles.headerTextCol}>
                    <View style={styles.titleLine}>
                        <ExecutiveIcon name="shield" size={18} color="#DFBD83" />
                        <Text style={styles.title}>Centro de Integraciones Reales</Text>
                    </View>
                    <Text style={styles.subtitle}>
                        {roleMode === 'admin'
                            ? 'Toca un conector para inspeccionar Edge Functions y diagnóstico técnico.'
                            : 'Estado vivo de las conexiones activas del Atelier (cero credenciales expuestas).'}
                    </Text>
                </View>

                {roleMode === 'admin' ? (
                    <TouchableOpacity
                        style={[styles.probeBtn, probingLive && styles.probeBtnDisabled]}
                        onPress={onRunLiveProbes}
                        disabled={probingLive}
                        activeOpacity={0.85}
                    >
                        {probingLive ? (
                            <ActivityIndicator size="small" color="#171411" />
                        ) : (
                            <ExecutiveIcon name="refresh" size={14} color="#171411" fillAccent="transparent" />
                        )}
                        <Text style={styles.probeBtnText}>
                            {probingLive ? 'Probando...' : 'Probar en Vivo'}
                        </Text>
                    </TouchableOpacity>
                ) : null}
            </View>

            {/* Grid 2x3 / 1 columna en móvil */}
            <View style={styles.grid}>
                {realConnectors.map((conn) => {
                    const pal = resolveStatusPalette(conn.status);
                    const isSelected = selectedConnector?.id === conn.id;
                    const targetRoute =
                        roleMode === 'admin' ? conn.adminTargetRoute : conn.designerRoute;

                    return (
                        <TouchableOpacity
                            key={conn.id}
                            style={[
                                styles.connectorCard,
                                isCompact && styles.connectorCardCompact,
                                isSelected && styles.connectorCardSelected,
                            ]}
                            activeOpacity={0.84}
                            onPress={() => {
                                if (roleMode === 'admin') {
                                    setSelectedId((prev) => (prev === conn.id ? null : conn.id));
                                } else if (targetRoute) {
                                    onNavigate(targetRoute);
                                }
                            }}
                        >
                            <View style={styles.connTopRow}>
                                <View style={styles.connIconWrap}>
                                    <ExecutiveIcon
                                        name={resolveConnectorIcon(conn.id)}
                                        size={15}
                                        color="#DFBD83"
                                    />
                                </View>
                                <View style={[styles.statusBadge, { backgroundColor: pal.pillBg }]}>
                                    <View style={[styles.statusDot, { backgroundColor: pal.dot }]} />
                                    <Text style={[styles.statusText, { color: pal.pillText }]}>
                                        {conn.statusLabel}
                                    </Text>
                                </View>
                            </View>

                            <Text style={styles.connName} numberOfLines={1}>
                                {conn.name}
                            </Text>
                            <Text style={styles.connMeta} numberOfLines={1}>
                                {conn.moduleCode}
                                {conn.metricBadge ? ` · ${conn.metricBadge}` : ''}
                            </Text>
                            <Text style={styles.connSummary} numberOfLines={2}>
                                {conn.summary}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            {/* Consola Técnica exclusiva de Administrador al seleccionar un conector */}
            {roleMode === 'admin' && selectedConnector ? (
                <View style={styles.adminConsoleBox}>
                    <View style={styles.adminConsoleHead}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.adminConsoleEyebrow}>
                                CONSOLA TÉCNICA ADMIN · {selectedConnector.moduleCode}
                            </Text>
                            <Text style={styles.adminConsoleTitle}>{selectedConnector.name}</Text>
                        </View>
                        {selectedConnector.adminTargetRoute ? (
                            <TouchableOpacity
                                style={styles.adminNavBtn}
                                onPress={() => onNavigate(selectedConnector.adminTargetRoute!)}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.adminNavBtnText}>Abrir Módulo →</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    {selectedConnector.adminDetails?.edgeFunctions?.length ? (
                        <Text style={styles.adminConsoleLine}>
                            Edge Functions:{' '}
                            <Text style={styles.adminMono}>
                                {selectedConnector.adminDetails.edgeFunctions.join(', ')}
                            </Text>
                        </Text>
                    ) : null}

                    {typeof selectedConnector.adminDetails?.latencyMs === 'number' ? (
                        <Text style={styles.adminConsoleLine}>
                            Latencia verificada: {selectedConnector.adminDetails.latencyMs} ms
                        </Text>
                    ) : null}

                    {selectedConnector.adminDetails?.configFlags?.map((flag) => (
                        <Text key={flag.label} style={styles.adminFlagLine}>
                            {flag.ok ? '●' : '○'} {flag.label}: {flag.ok ? 'Configurado' : 'Pendiente'}
                        </Text>
                    ))}

                    {selectedConnector.adminDetails?.diagnosticNote ? (
                        <Text style={styles.adminDiagNote}>
                            {selectedConnector.adminDetails.diagnosticNote}
                        </Text>
                    ) : null}
                </View>
            ) : null}

            {/* Bloque colapsable transparente para integraciones futuras opcionales */}
            <TouchableOpacity
                style={styles.upcomingToggle}
                onPress={() => setShowUpcoming((v) => !v)}
                activeOpacity={0.8}
            >
                <Text style={styles.upcomingToggleText}>
                    Próxima fase opcional ({upcomingConnectors.length} integraciones futuras)
                </Text>
                <Text style={styles.upcomingToggleArrow}>{showUpcoming ? '▲' : '▼'}</Text>
            </TouchableOpacity>

            {showUpcoming ? (
                <View style={styles.upcomingList}>
                    {upcomingConnectors.map((up) => (
                        <View key={up.id} style={styles.upcomingRow}>
                            <ExecutiveIcon name="upcoming" size={15} color="#A78350" />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.upcomingName}>
                                    {up.name} · {up.moduleCode}
                                </Text>
                                <Text style={styles.upcomingDesc}>{up.summary}</Text>
                            </View>
                            <View style={styles.upcomingTag}>
                                <Text style={styles.upcomingTagText}>{up.statusLabel}</Text>
                            </View>
                        </View>
                    ))}
                </View>
            ) : null}

            <Text style={styles.backendNote}>
                Modo diagnóstico:{' '}
                {healthBackendMode === 'edge_function'
                    ? 'Edge Function m11-integration-health en servidor'
                    : 'Verificación directa en vivo (Edge Function lista en local)'}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#171411',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.32)',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 10,
        marginBottom: 14,
        flexWrap: 'wrap',
    },
    headerTextCol: {
        flex: 1,
        minWidth: 200,
    },
    titleLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 18,
        color: '#F8F2E9',
    },
    subtitle: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#B5A898',
        marginTop: 3,
    },
    probeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#DFBD83',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
    },
    probeBtnDisabled: {
        opacity: 0.7,
    },
    probeBtnText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 12,
        color: '#171411',
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    connectorCard: {
        width: '48.3%',
        backgroundColor: 'rgba(248, 242, 233, 0.04)',
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.12)',
        gap: 4,
    },
    connectorCardCompact: {
        width: '100%',
    },
    connectorCardSelected: {
        borderColor: '#DFBD83',
        backgroundColor: 'rgba(223, 189, 131, 0.10)',
    },
    connTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
        gap: 6,
    },
    connIconWrap: {
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: 'rgba(223, 189, 131, 0.12)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    statusText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 10,
    },
    connName: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 13,
        color: '#F8F2E9',
    },
    connMeta: {
        fontFamily: typography.sans,
        fontWeight: '500',
        fontSize: 11,
        color: '#DFBD83',
    },
    connSummary: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#B5A898',
        lineHeight: 15,
    },
    adminConsoleBox: {
        marginTop: 12,
        padding: 13,
        borderRadius: 14,
        backgroundColor: 'rgba(248, 242, 233, 0.06)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.42)',
        gap: 5,
    },
    adminConsoleHead: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: 4,
    },
    adminConsoleEyebrow: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 10,
        letterSpacing: 0.7,
        color: '#DFBD83',
    },
    adminConsoleTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 15,
        color: '#F8F2E9',
    },
    adminNavBtn: {
        backgroundColor: '#DFBD83',
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
    },
    adminNavBtnText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 11,
        color: '#171411',
    },
    adminConsoleLine: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#E6D9C8',
    },
    adminMono: {
        fontFamily: typography.sans,
        fontWeight: '600',
        color: '#DFBD83',
    },
    adminFlagLine: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#C9BFB3',
    },
    adminDiagNote: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#B5A898',
        marginTop: 2,
    },
    upcomingToggle: {
        marginTop: 12,
        paddingVertical: 9,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: 'rgba(248, 242, 233, 0.04)',
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.12)',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    upcomingToggleText: {
        fontFamily: typography.sans,
        fontWeight: '500',
        fontSize: 12,
        color: '#C9BFB3',
    },
    upcomingToggleArrow: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 11,
        color: '#DFBD83',
    },
    upcomingList: {
        marginTop: 8,
        gap: 8,
    },
    upcomingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        padding: 10,
        borderRadius: 12,
        backgroundColor: 'rgba(248, 242, 233, 0.03)',
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.08)',
    },
    upcomingName: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 12,
        color: '#E6D9C8',
    },
    upcomingDesc: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#9F9284',
    },
    upcomingTag: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: 'rgba(167, 131, 80, 0.14)',
    },
    upcomingTagText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 10,
        color: '#DFBD83',
    },
    backendNote: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#8E8377',
        marginTop: 10,
    },
});
