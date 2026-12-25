// ==============================================================================
// ATELIER DIGITAL — CENTRO DE INTEGRACIONES & SALUD DE MÓDULOS: M11 (FULL-WIDTH)
// Archivo: src/components/executive/IntegrationHubPanel.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { typography } from '../../theme/typography';
import {
    ExecutiveRoleMode,
    IntegrationConnectorHealth,
    IntegrationHealthStatus,
} from '../../types/executiveDashboard';
import { ExecutiveIcon, ExecutiveIconName } from './ExecutiveAtelierIcons';

type HubFilterKey = 'all' | 'attention' | 'marketing' | 'workshop' | 'legal_infra';

interface IntegrationHubPanelProps {
    connectors: IntegrationConnectorHealth[];
    roleMode: ExecutiveRoleMode;
    isCompact: boolean;
    viewportWidth?: number;
    probingLive: boolean;
    healthBackendMode: 'edge_function' | 'local_fallback';
    onRunLiveProbes: () => void;
    onNavigate: (route: string) => void;
}

function resolveConnectorIcon(id: string): ExecutiveIconName {
    if (id.includes('ga4')) return 'analytics';
    if (id.includes('smtp') || id.includes('campaigns_m15')) return 'mail';
    if (id.includes('trm')) return 'trm';
    if (id.includes('copilot')) return 'copilot';
    if (id.includes('portal')) return 'portal';
    if (id.includes('agenda')) return 'calendar';
    if (id.includes('journal') || id.includes('editorial') || id.includes('brand_archive')) {
        return 'journal';
    }
    if (id.includes('security_legal')) return 'shield';
    if (id.includes('design_studio')) return 'spark';
    return 'upcoming';
}

function resolveConnectorDomain(id: string): Exclude<HubFilterKey, 'all' | 'attention'> {
    if (
        id.includes('ga4') ||
        id.includes('journal') ||
        id.includes('campaigns_m15') ||
        id.includes('brand_archive')
    ) {
        return 'marketing';
    }
    if (
        id.includes('copilot') ||
        id.includes('design_studio') ||
        id.includes('trm') ||
        id.includes('agenda')
    ) {
        return 'workshop';
    }
    return 'legal_infra';
}

function resolveStatusPalette(status: IntegrationHealthStatus): {
    dot: string;
    pillBg: string;
    pillText: string;
    borderAccent: string;
} {
    switch (status) {
        case 'operational':
            return {
                dot: '#5B7562',
                pillBg: 'rgba(91, 117, 98, 0.22)',
                pillText: '#B8D4BF',
                borderAccent: 'rgba(167, 131, 80, 0.24)',
            };
        case 'attention':
        case 'pending':
            return {
                dot: '#DFBD83',
                pillBg: 'rgba(223, 189, 131, 0.2)',
                pillText: '#F0D5A0',
                borderAccent: 'rgba(223, 189, 131, 0.55)',
            };
        case 'degraded':
            return {
                dot: '#D97B82',
                pillBg: 'rgba(164, 101, 106, 0.25)',
                pillText: '#F2C0C3',
                borderAccent: 'rgba(217, 123, 130, 0.6)',
            };
        case 'upcoming':
        default:
            return {
                dot: '#8E8377',
                pillBg: 'rgba(142, 131, 119, 0.18)',
                pillText: '#C9BFB3',
                borderAccent: 'rgba(142, 131, 119, 0.25)',
            };
    }
}

export function IntegrationHubPanel({
    connectors,
    roleMode,
    isCompact,
    viewportWidth = 1280,
    probingLive,
    healthBackendMode,
    onRunLiveProbes,
    onNavigate,
}: IntegrationHubPanelProps) {
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [activeFilter, setActiveFilter] = useState<HubFilterKey>('all');
    const [showUpcoming, setShowUpcoming] = useState<boolean>(false);

    const realConnectors = useMemo(
        () => connectors.filter((c) => c.category === 'real'),
        [connectors],
    );
    const upcomingConnectors = useMemo(
        () => connectors.filter((c) => c.category === 'upcoming'),
        [connectors],
    );

    const attentionCount = useMemo(
        () => realConnectors.filter((c) => c.status !== 'operational').length,
        [realConnectors],
    );
    const operationalCount = realConnectors.length - attentionCount;

    const filteredRealConnectors = useMemo(() => {
        if (activeFilter === 'all') return realConnectors;
        if (activeFilter === 'attention') {
            return realConnectors.filter((c) => c.status !== 'operational');
        }
        return realConnectors.filter((c) => resolveConnectorDomain(c.id) === activeFilter);
    }, [realConnectors, activeFilter]);

    const selectedConnector =
        roleMode === 'admin'
            ? connectors.find((c) => c.id === selectedId) ?? null
            : null;

    // Grilla responsive: 1 col celular (<640), 2 col tableta (640-959), 3 col portátil (960-1249), 4 col PC (>=1250)
    const cardWidthStyle = useMemo(() => {
        if (isCompact || viewportWidth < 640) return styles.col1;
        if (viewportWidth < 960) return styles.col2;
        if (viewportWidth < 1250) return styles.col3;
        return styles.col4;
    }, [isCompact, viewportWidth]);

    const upcomingWidthStyle = useMemo(() => {
        if (isCompact || viewportWidth < 720) return styles.col1;
        return styles.col2;
    }, [isCompact, viewportWidth]);

    const filterPills: { key: HubFilterKey; label: string }[] = [
        { key: 'all', label: `Todos (${realConnectors.length})` },
        ...(attentionCount > 0
            ? [{ key: 'attention' as HubFilterKey, label: `⚠ Requieren atención (${attentionCount})` }]
            : []),
        { key: 'marketing', label: 'Marketing, Web & Legado' },
        { key: 'workshop', label: 'Taller, Diseño & Agenda' },
        { key: 'legal_infra', label: 'Portal, Correo & Legal' },
    ];

    return (
        <View style={styles.card}>
            {/* CABECERA FULL-WIDTH */}
            <View style={styles.headerRow}>
                <View style={styles.headerTextCol}>
                    <View style={styles.titleLine}>
                        <ExecutiveIcon name="shield" size={20} color="#DFBD83" />
                        <Text style={styles.title}>Centro de Integraciones & Salud de Módulos</Text>
                    </View>
                    <Text style={styles.subtitle}>
                        {operationalCount} de {realConnectors.length} módulos conectados operando normal
                        {attentionCount > 0
                            ? ` · ${attentionCount} con acción sugerida.`
                            : ' · Todo al día sin alertas técnicas.'}{' '}
                        {roleMode === 'admin'
                            ? 'Toca cualquier tarjeta para ver diagnóstico técnico o abrir el módulo.'
                            : 'Toca cualquier tarjeta para abrir directamente ese módulo.'}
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
                            <ExecutiveIcon
                                name="refresh"
                                size={14}
                                color="#171411"
                                fillAccent="transparent"
                            />
                        )}
                        <Text style={styles.probeBtnText}>
                            {probingLive ? 'Probando...' : 'Probar en Vivo'}
                        </Text>
                    </TouchableOpacity>
                ) : null}
            </View>

            {/* FILTROS POR CATEGORÍA / ESTADO */}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filtersBar}
                contentContainerStyle={styles.filtersContent}
            >
                {filterPills.map((fp) => {
                    const active = activeFilter === fp.key;
                    const isWarn = fp.key === 'attention';
                    return (
                        <TouchableOpacity
                            key={fp.key}
                            style={[
                                styles.filterPill,
                                isWarn && styles.filterPillWarn,
                                active && styles.filterPillActive,
                            ]}
                            onPress={() => setActiveFilter(fp.key)}
                            activeOpacity={0.82}
                        >
                            <Text
                                style={[
                                    styles.filterPillText,
                                    isWarn && styles.filterPillWarnText,
                                    active && styles.filterPillTextActive,
                                ]}
                            >
                                {fp.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>

            {/* GRILLA RESPONSIVE DE ANCHO COMPLETO (1/2/3/4 COLUMNAS) */}
            <View style={styles.grid}>
                {filteredRealConnectors.map((conn) => {
                    const pal = resolveStatusPalette(conn.status);
                    const isSelected = selectedConnector?.id === conn.id;
                    const targetRoute =
                        roleMode === 'admin'
                            ? conn.adminTargetRoute || conn.designerRoute
                            : conn.designerRoute;

                    return (
                        <View key={conn.id} style={[styles.gridCell, cardWidthStyle]}>
                            <TouchableOpacity
                                style={[
                                    styles.connectorCard,
                                    { borderColor: isSelected ? '#DFBD83' : pal.borderAccent },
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
                                    <View style={styles.connIdentityRow}>
                                        <View style={styles.connIconWrap}>
                                            <ExecutiveIcon
                                                name={resolveConnectorIcon(conn.id)}
                                                size={16}
                                                color="#DFBD83"
                                            />
                                        </View>
                                        <View style={styles.moduleCodeChip}>
                                            <Text style={styles.moduleCodeText}>
                                                {conn.moduleCode}
                                            </Text>
                                        </View>
                                    </View>
                                    <View
                                        style={[styles.statusBadge, { backgroundColor: pal.pillBg }]}
                                    >
                                        <View style={[styles.statusDot, { backgroundColor: pal.dot }]} />
                                        <Text style={[styles.statusText, { color: pal.pillText }]}>
                                            {conn.statusLabel}
                                        </Text>
                                    </View>
                                </View>

                                <Text style={styles.connName}>{conn.name}</Text>

                                {conn.metricBadge ? (
                                    <View style={styles.metricHighlightPill}>
                                        <Text style={styles.metricHighlightText} numberOfLines={1}>
                                            {conn.metricBadge}
                                        </Text>
                                    </View>
                                ) : null}

                                <Text style={styles.connSummary}>{conn.summary}</Text>

                                <View style={styles.connFooterRow}>
                                    <Text style={styles.connActionText}>
                                        {roleMode === 'admin'
                                            ? isSelected
                                                ? 'Ocultar diagnóstico ▲'
                                                : 'Ver diagnóstico →'
                                            : targetRoute
                                            ? 'Abrir módulo →'
                                            : 'Monitoreo activo'}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        </View>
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
                    Hoja de ruta · Próxima fase ({upcomingConnectors.length} integraciones futuras)
                </Text>
                <Text style={styles.upcomingToggleArrow}>{showUpcoming ? '▲' : '▼'}</Text>
            </TouchableOpacity>

            {showUpcoming ? (
                <View style={styles.grid}>
                    {upcomingConnectors.map((up) => (
                        <View key={up.id} style={[styles.gridCell, upcomingWidthStyle]}>
                            <View style={styles.upcomingRow}>
                                <ExecutiveIcon name="upcoming" size={16} color="#A78350" />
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
                        </View>
                    ))}
                </View>
            ) : null}

            <Text style={styles.backendNote}>
                Fuente de diagnóstico:{' '}
                {healthBackendMode === 'edge_function'
                    ? 'Edge Function m11-integration-health + verificación directa en vivo'
                    : 'Verificación directa en vivo sobre Supabase'}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#171411',
        borderRadius: 18,
        padding: 20,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.34)',
        gap: 14,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
        flexWrap: 'wrap',
    },
    headerTextCol: {
        flex: 1,
        minWidth: 220,
    },
    titleLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 19,
        color: '#F8F2E9',
    },
    subtitle: {
        fontFamily: typography.sans,
        fontSize: 12.5,
        color: '#C7BBA9',
        marginTop: 4,
        lineHeight: 18,
    },
    probeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#DFBD83',
        paddingHorizontal: 13,
        paddingVertical: 9,
        borderRadius: 999,
    },
    probeBtnDisabled: { opacity: 0.65 },
    probeBtnText: {
        fontFamily: typography.sans,
        fontWeight: '700',
        fontSize: 12,
        color: '#171411',
    },
    filtersBar: { flexGrow: 0 },
    filtersContent: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.28)',
    },
    filterPillWarn: {
        borderColor: 'rgba(223, 189, 131, 0.55)',
        backgroundColor: 'rgba(223, 189, 131, 0.12)',
    },
    filterPillActive: {
        backgroundColor: '#DFBD83',
        borderColor: '#DFBD83',
    },
    filterPillText: {
        fontFamily: typography.sans,
        fontSize: 11.5,
        fontWeight: '600',
        color: '#D8CEBF',
    },
    filterPillWarnText: { color: '#F0D5A0' },
    filterPillTextActive: { color: '#171411', fontWeight: '700' },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginHorizontal: -6,
    },
    gridCell: {
        paddingHorizontal: 6,
        marginBottom: 12,
    },
    col1: { width: '100%' },
    col2: { width: '50%' },
    col3: { width: '33.3333%' },
    col4: { width: '25%' },
    connectorCard: {
        flex: 1,
        backgroundColor: 'rgba(255, 255, 255, 0.035)',
        borderRadius: 14,
        borderWidth: 1,
        padding: 14,
        gap: 8,
        justifyContent: 'space-between',
    },
    connectorCardSelected: {
        backgroundColor: 'rgba(223, 189, 131, 0.1)',
    },
    connTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    connIdentityRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    connIconWrap: {
        width: 30,
        height: 30,
        borderRadius: 9,
        backgroundColor: 'rgba(223, 189, 131, 0.13)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.26)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    moduleCodeChip: {
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 6,
        backgroundColor: 'rgba(255, 255, 255, 0.07)',
    },
    moduleCodeText: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        color: '#DFBD83',
        letterSpacing: 0.6,
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
    },
    statusDot: { width: 6, height: 6, borderRadius: 3 },
    statusText: {
        fontFamily: typography.sans,
        fontSize: 10.5,
        fontWeight: '700',
    },
    connName: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 15,
        color: '#F8F2E9',
        marginTop: 2,
    },
    metricHighlightPill: {
        alignSelf: 'flex-start',
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 7,
        backgroundColor: 'rgba(223, 189, 131, 0.11)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.25)',
    },
    metricHighlightText: {
        fontFamily: typography.sans,
        fontSize: 11.5,
        fontWeight: '700',
        color: '#EBD3A5',
    },
    connSummary: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#BEB2A2',
        lineHeight: 17.5,
    },
    connFooterRow: {
        borderTopWidth: 1,
        borderTopColor: 'rgba(255, 255, 255, 0.08)',
        paddingTop: 8,
        marginTop: 4,
    },
    connActionText: {
        fontFamily: typography.sans,
        fontSize: 11.5,
        fontWeight: '700',
        color: '#DFBD83',
    },
    adminConsoleBox: {
        backgroundColor: 'rgba(223, 189, 131, 0.08)',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.4)',
        padding: 14,
        gap: 6,
    },
    adminConsoleHead: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        marginBottom: 4,
    },
    adminConsoleEyebrow: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1,
        color: '#DFBD83',
    },
    adminConsoleTitle: {
        fontFamily: typography.serif,
        fontSize: 16,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    adminNavBtn: {
        backgroundColor: '#DFBD83',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
    },
    adminNavBtnText: {
        fontFamily: typography.sans,
        fontSize: 11.5,
        fontWeight: '700',
        color: '#171411',
    },
    adminConsoleLine: { fontFamily: typography.sans, fontSize: 12, color: '#E2D8C9' },
    adminMono: { fontWeight: '700', color: '#DFBD83' },
    adminFlagLine: { fontFamily: typography.sans, fontSize: 12, color: '#C7BBA9' },
    adminDiagNote: {
        fontFamily: typography.sans,
        fontSize: 11.5,
        color: '#B5A898',
        fontStyle: 'italic',
        marginTop: 2,
    },
    upcomingToggle: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 10,
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.2)',
    },
    upcomingToggleText: {
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '600',
        color: '#D4C7B5',
    },
    upcomingToggleArrow: { color: '#DFBD83', fontSize: 11 },
    upcomingRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        backgroundColor: 'rgba(255, 255, 255, 0.03)',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(142, 131, 119, 0.22)',
        padding: 12,
        flex: 1,
    },
    upcomingName: {
        fontFamily: typography.sans,
        fontSize: 12.5,
        fontWeight: '700',
        color: '#EFE6D8',
    },
    upcomingDesc: {
        fontFamily: typography.sans,
        fontSize: 11.5,
        color: '#AFA292',
        marginTop: 2,
        lineHeight: 16,
    },
    upcomingTag: {
        backgroundColor: 'rgba(142, 131, 119, 0.2)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
    },
    upcomingTagText: { fontSize: 10, fontWeight: '700', color: '#C9BFB3' },
    backendNote: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#8E8377',
        textAlign: 'right',
    },
});
