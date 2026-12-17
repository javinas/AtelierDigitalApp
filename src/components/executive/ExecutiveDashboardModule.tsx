// ==============================================================================
// ATELIER DIGITAL — M11: TABLERO EJECUTIVO TRANSVERSAL & CENTRO DE INTEGRACIONES
// Archivo: src/components/executive/ExecutiveDashboardModule.tsx
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    SafeAreaView,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { typography } from '../../theme/typography';
import {
    buildExecutiveCsv,
    EXECUTIVE_PERIOD_LABELS,
    fetchExecutiveDashboardSnapshot,
} from '../../services/executiveDashboardService';
import {
    ExecutiveDashboardSnapshot,
    ExecutivePeriodPreset,
    ExecutiveRoleMode,
    ExecutiveViewportMode,
} from '../../types/executiveDashboard';
import { ActionableAlertsRadar } from './ActionableAlertsRadar';
import { ExecutiveIcon, ExecutiveIconName } from './ExecutiveAtelierIcons';
import {
    AtelierStageFlowCard,
    ExecutiveFunnelChartSvg,
    FitAccuracyRadialGaugeSvg,
    HeroSparklineSvg,
} from './ExecutiveCharts';
import { IntegrationHubPanel } from './IntegrationHubPanel';

interface ExecutiveDashboardModuleProps {
    backRoute: string;
    backLabel: string;
    roleMode: ExecutiveRoleMode;
}

const PERIOD_OPTIONS: ExecutivePeriodPreset[] = ['30d', '90d', 'year', 'all'];

const DEVICE_PRESETS: {
    mode: ExecutiveViewportMode;
    label: string;
    icon: ExecutiveIconName;
    width: number | null;
}[] = [
    { mode: 'auto', label: 'Auto', icon: 'auto', width: null },
    { mode: 'mobile', label: 'Celular', icon: 'mobile', width: 390 },
    { mode: 'tablet', label: 'Tableta', icon: 'tablet', width: 768 },
    { mode: 'laptop', label: 'Portátil', icon: 'laptop', width: 1080 },
    { mode: 'desktop', label: 'PC', icon: 'desktop', width: 1320 },
];

function formatCopCompact(value: number | null): string {
    if (value === null || !Number.isFinite(value)) return 'Sin datos COP';
    const rounded = Math.round(value);
    return `$${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

function formatBogotaTimestamp(iso: string): string {
    try {
        return new Date(iso).toLocaleString('es-CO', {
            timeZone: 'America/Bogota',
            dateStyle: 'medium',
            timeStyle: 'short',
        });
    } catch {
        return iso.slice(0, 16).replace('T', ' ');
    }
}

export function ExecutiveDashboardModule({
    backRoute,
    backLabel,
    roleMode,
}: ExecutiveDashboardModuleProps) {
    const { width: rawWindowWidth } = useWindowDimensions();
    const [period, setPeriod] = useState<ExecutivePeriodPreset>('30d');
    const [viewportMode, setViewportMode] = useState<ExecutiveViewportMode>('auto');
    const [snapshot, setSnapshot] = useState<ExecutiveDashboardSnapshot | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [probingLive, setProbingLive] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [exportNotice, setExportNotice] = useState<string | null>(null);

    const loadDashboard = useCallback(
        async (runLiveProbes = false) => {
            if (runLiveProbes) {
                setProbingLive(true);
            } else {
                setLoading(true);
            }
            setErrorMessage(null);
            try {
                const data = await fetchExecutiveDashboardSnapshot({
                    period,
                    roleMode,
                    runLiveProbes,
                });
                setSnapshot(data);
            } catch (err: unknown) {
                const msg =
                    err instanceof Error
                        ? err.message
                        : 'No fue posible cargar el Tablero Ejecutivo M11.';
                setErrorMessage(msg);
            } finally {
                setLoading(false);
                setProbingLive(false);
            }
        },
        [period, roleMode],
    );

    useEffect(() => {
        let active = true;
        const loadInitial = async () => {
            try {
                const data = await fetchExecutiveDashboardSnapshot({
                    period,
                    roleMode,
                    runLiveProbes: false,
                });
                if (!active) return;
                setSnapshot(data);
                setErrorMessage(null);
            } catch (err: unknown) {
                if (!active) return;
                const msg =
                    err instanceof Error
                        ? err.message
                        : 'No fue posible cargar el Tablero Ejecutivo M11.';
                setErrorMessage(msg);
            } finally {
                if (active) setLoading(false);
            }
        };
        void loadInitial();
        return () => {
            active = false;
        };
    }, [period, roleMode]);

    const handleSelectPeriod = useCallback((nextPeriod: ExecutivePeriodPreset) => {
        setLoading(true);
        setPeriod(nextPeriod);
    }, []);

    const effectiveWidth = useMemo(() => {
        const preset = DEVICE_PRESETS.find((d) => d.mode === viewportMode);
        return preset?.width ?? (rawWindowWidth > 0 ? rawWindowWidth : 390);
    }, [viewportMode, rawWindowWidth]);

    const isMobile = effectiveWidth < 640;
    const isTablet = effectiveWidth >= 640 && effectiveWidth < 1020;
    const isTwoCol = effectiveWidth >= 1020;

    const simulatedContainerStyle = useMemo(() => {
        const preset = DEVICE_PRESETS.find((d) => d.mode === viewportMode);
        if (!preset?.width) return { width: '100%' as const };
        return {
            width: '100%' as const,
            maxWidth: preset.width,
            alignSelf: 'center' as const,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: '#D8C7B1',
            backgroundColor: '#F8F2E9',
            paddingHorizontal: preset.width <= 420 ? 12 : 18,
            paddingVertical: 14,
        };
    }, [viewportMode]);

    const handleNavigate = useCallback((route: string) => {
        router.push(route as any);
    }, []);

    const handleExportCsv = useCallback(async () => {
        if (!snapshot) return;
        const csvContent = buildExecutiveCsv(snapshot);
        const filename = `atelier_m11_ejecutivo_${snapshot.period}_${snapshot.generatedAt.slice(0, 10)}.csv`;

        if (Platform.OS === 'web' && typeof document !== 'undefined') {
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = filename;
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);
            URL.revokeObjectURL(url);
            setExportNotice(`Reporte exportado: ${filename}`);
            return;
        }

        await Share.share({
            title: 'Reporte Ejecutivo M11 · Atelier Digital',
            message: csvContent,
        });
        setExportNotice('Reporte ejecutivo listo para compartir.');
    }, [snapshot]);

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <View style={simulatedContainerStyle}>
                    {/* Barra Superior Editorial */}
                    <View style={[styles.topBar, isMobile && styles.topBarMobile]}>
                        <View style={styles.topLeft}>
                            <TouchableOpacity
                                style={styles.backBtn}
                                onPress={() => router.push(backRoute as any)}
                                activeOpacity={0.82}
                            >
                                <Text style={styles.backBtnText}>← {backLabel}</Text>
                            </TouchableOpacity>

                            <View style={styles.brandBlock}>
                                <Text style={styles.eyebrow}>BY KATHERINE CARROLL · ATELIER DIGITAL</Text>
                                <Text style={[styles.pageTitle, isMobile && styles.pageTitleMobile]}>
                                    M11 · Tablero Ejecutivo & Integraciones
                                </Text>
                            </View>
                        </View>

                        <View style={styles.topControls}>
                            {/* Selector de Período */}
                            <View style={styles.segmentedPill}>
                                {PERIOD_OPTIONS.map((p) => {
                                    const active = period === p;
                                    return (
                                        <TouchableOpacity
                                            key={p}
                                            style={[styles.segBtn, active && styles.segBtnActive]}
                                            onPress={() => handleSelectPeriod(p)}
                                            activeOpacity={0.82}
                                        >
                                            <Text style={[styles.segText, active && styles.segTextActive]}>
                                                {EXECUTIVE_PERIOD_LABELS[p]}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {/* Simulador de Pantalla */}
                            <View style={styles.segmentedPill}>
                                {DEVICE_PRESETS.map((d) => {
                                    const active = viewportMode === d.mode;
                                    return (
                                        <TouchableOpacity
                                            key={d.mode}
                                            style={[styles.deviceBtn, active && styles.deviceBtnActive]}
                                            onPress={() => setViewportMode(d.mode)}
                                            activeOpacity={0.82}
                                            accessibilityLabel={`Vista ${d.label}`}
                                        >
                                            <ExecutiveIcon
                                                name={d.icon}
                                                size={13}
                                                color={active ? '#171411' : '#6E5544'}
                                                fillAccent="transparent"
                                            />
                                            {!isMobile ? (
                                                <Text
                                                    style={[
                                                        styles.deviceText,
                                                        active && styles.deviceTextActive,
                                                    ]}
                                                >
                                                    {d.label}
                                                </Text>
                                            ) : null}
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            <TouchableOpacity
                                style={styles.iconActionBtn}
                                onPress={() => void loadDashboard(false)}
                                activeOpacity={0.82}
                                accessibilityLabel="Actualizar tablero M11"
                            >
                                <ExecutiveIcon name="refresh" size={15} color="#171411" fillAccent="transparent" />
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.exportActionBtn}
                                onPress={() => void handleExportCsv()}
                                activeOpacity={0.85}
                                disabled={!snapshot}
                            >
                                <ExecutiveIcon name="export" size={15} color="#171411" fillAccent="transparent" />
                                <Text style={styles.exportActionText}>CSV</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {exportNotice ? (
                        <View style={styles.noticeBanner}>
                            <Text style={styles.noticeBannerText}>{exportNotice}</Text>
                            <TouchableOpacity onPress={() => setExportNotice(null)}>
                                <Text style={styles.noticeDismiss}>Cerrar</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {errorMessage ? (
                        <View style={styles.errorBanner}>
                            <Text style={styles.errorText}>{errorMessage}</Text>
                            <TouchableOpacity
                                style={styles.retryBtn}
                                onPress={() => void loadDashboard(false)}
                            >
                                <Text style={styles.retryBtnText}>Reintentar</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {loading && !snapshot ? (
                        <View style={styles.loadingCard}>
                            <ActivityIndicator size="large" color="#A78350" />
                            <Text style={styles.loadingTitle}>
                                Sincronizando pulso transversal del Atelier...
                            </Text>
                            <Text style={styles.loadingSub}>
                                Consultando M01, M03, M05, M06, M08, M09, M13 y salud de integraciones
                            </Text>
                        </View>
                    ) : null}

                    {snapshot ? (
                        <View style={styles.contentStack}>
                            {/* HERO OBSIDIANA & ORO — PULSO INTEGRAL */}
                            <View style={styles.heroObsidian}>
                                <View style={styles.heroHeaderRow}>
                                    <View style={styles.heroTitleRow}>
                                        <ExecutiveIcon name="atelier" size={20} color="#DFBD83" />
                                        <View>
                                            <Text style={styles.heroTitle}>Pulso Integral del Atelier</Text>
                                            <Text style={styles.heroSub}>
                                                {roleMode === 'admin'
                                                    ? 'Vista Dirección & Consola Técnica de Integraciones'
                                                    : 'Vista Ejecutiva Creativa y Operativa · By Katherine Carroll'}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.liveSyncPill}>
                                        <View style={styles.sageDot} />
                                        <Text style={styles.liveSyncText}>Sincronizado en vivo</Text>
                                    </View>
                                </View>

                                <View style={[styles.kpiGrid, isMobile && styles.kpiGridMobile]}>
                                    {/* KPI 1: Creaciones Activas */}
                                    <View
                                        style={[
                                            styles.kpiGlassCard,
                                            isMobile && styles.kpiGlassMobile,
                                            isTablet && styles.kpiGlassTablet,
                                        ]}
                                    >
                                        <View style={styles.kpiRowTop}>
                                            <View style={styles.kpiTextCol}>
                                                <Text style={styles.kpiLabel}>Creaciones Activas</Text>
                                                <Text style={styles.kpiValue}>
                                                    {snapshot.hero.activeCreationsCount}
                                                </Text>
                                                <Text style={styles.kpiHint}>Piezas en curso hoy</Text>
                                            </View>
                                            <HeroSparklineSvg points={snapshot.hero.creationsTrendPoints} />
                                        </View>
                                    </View>

                                    {/* KPI 2: Conversión de Cotizaciones */}
                                    <View
                                        style={[
                                            styles.kpiGlassCard,
                                            isMobile && styles.kpiGlassMobile,
                                            isTablet && styles.kpiGlassTablet,
                                        ]}
                                    >
                                        <View style={styles.kpiRowTop}>
                                            <View style={styles.kpiTextCol}>
                                                <Text style={styles.kpiLabel}>Conversión de Cotizaciones</Text>
                                                <Text style={styles.kpiValue}>
                                                    {snapshot.hero.quoteConversionRate !== null
                                                        ? `${snapshot.hero.quoteConversionRate}%`
                                                        : 'Sin evaluar'}
                                                </Text>
                                                <Text style={styles.kpiHint}>
                                                    {snapshot.hero.evaluatedQuotesCount > 0
                                                        ? `${snapshot.hero.acceptedQuotesCount} aprobadas de ${snapshot.hero.evaluatedQuotesCount}`
                                                        : 'Sin cotizaciones cerradas en período'}
                                                </Text>
                                            </View>
                                            <ExecutiveIcon name="quotes" size={24} color="#DFBD83" />
                                        </View>
                                    </View>

                                    {/* KPI 3: Precisión de Calce 1ª Prueba */}
                                    <View
                                        style={[
                                            styles.kpiGlassCard,
                                            isMobile && styles.kpiGlassMobile,
                                            isTablet && styles.kpiGlassTablet,
                                        ]}
                                    >
                                        <View style={styles.kpiRowTop}>
                                            <View style={styles.kpiTextCol}>
                                                <Text style={styles.kpiLabel}>Precisión de Calce 1ª Prueba</Text>
                                                <Text style={styles.kpiValue}>
                                                    {snapshot.hero.firstTimeFitAccuracyPct !== null
                                                        ? `${snapshot.hero.firstTimeFitAccuracyPct}%`
                                                        : 'Sin pruebas'}
                                                </Text>
                                                <Text style={styles.kpiHint}>
                                                    {snapshot.hero.evaluatedFittingsCount > 0
                                                        ? `${snapshot.hero.evaluatedFittingsCount} sesión(es) evaluadas`
                                                        : 'Pendiente registro M06'}
                                                </Text>
                                            </View>
                                            <FitAccuracyRadialGaugeSvg
                                                percentage={snapshot.hero.firstTimeFitAccuracyPct}
                                            />
                                        </View>
                                    </View>

                                    {/* KPI 4: Integraciones Activas */}
                                    <View
                                        style={[
                                            styles.kpiGlassCard,
                                            isMobile && styles.kpiGlassMobile,
                                            isTablet && styles.kpiGlassTablet,
                                        ]}
                                    >
                                        <View style={styles.kpiRowTop}>
                                            <View style={styles.kpiTextCol}>
                                                <Text style={styles.kpiLabel}>Integraciones Activas</Text>
                                                <Text style={styles.kpiValue}>
                                                    {snapshot.hero.healthyIntegrationsCount} /{' '}
                                                    {snapshot.hero.totalRealIntegrationsCount}
                                                </Text>
                                                <Text style={styles.kpiHint}>Conectores reales operativos</Text>
                                            </View>
                                            <ExecutiveIcon name="shield" size={26} color="#5B7562" fillAccent="rgba(91,117,98,0.2)" />
                                        </View>
                                    </View>
                                </View>
                            </View>

                            {/* GRID PRINCIPAL 60 / 40 EN DESKTOP */}
                            <View style={[styles.mainGrid, !isTwoCol && styles.mainGridStacked]}>
                                <View style={isTwoCol ? styles.leftCol : styles.fullCol}>
                                    <ExecutiveFunnelChartSvg
                                        stages={snapshot.funnel}
                                        roleMode={roleMode}
                                        isCompact={isMobile}
                                        onNavigateStage={handleNavigate}
                                    />

                                    <AtelierStageFlowCard
                                        stages={snapshot.stageFlow}
                                        totalPieces={snapshot.totalTrackedWorkshopPieces}
                                        avgCycleDays={snapshot.avgCycleDays}
                                        vipRetentionPct={snapshot.vipRetentionPct}
                                        vipRepeatClientsCount={snapshot.vipRepeatClientsCount}
                                        onOpenCreations={() =>
                                            handleNavigate(
                                                roleMode === 'admin'
                                                    ? '/(admin)/finances-admin'
                                                    : '/(designer)/creations',
                                            )
                                        }
                                    />

                                    {/* Tarjeta compacta de cierre comercial sin duplicar M07 */}
                                    <View style={styles.commercialStripCard}>
                                        <View style={styles.commercialMetric}>
                                            <Text style={styles.commercialLabel}>TICKET PROMEDIO (COTIZACIONES)</Text>
                                            <Text style={styles.commercialValue}>
                                                {formatCopCompact(snapshot.hero.averageTicketCop)}
                                            </Text>
                                        </View>
                                        <View style={styles.commercialDivider} />
                                        <View style={styles.commercialMetric}>
                                            <Text style={styles.commercialLabel}>CUMPLIMIENTO DE ENTREGAS</Text>
                                            <Text style={styles.commercialValue}>
                                                {snapshot.hero.deliveryCompliancePct !== null
                                                    ? `${snapshot.hero.deliveryCompliancePct}%`
                                                    : 'Sin cierres'}
                                            </Text>
                                        </View>
                                        <TouchableOpacity
                                            style={styles.m07LinkBtn}
                                            onPress={() =>
                                                handleNavigate(
                                                    roleMode === 'admin'
                                                        ? '/(admin)/finances-admin'
                                                        : '/(designer)/finances',
                                                )
                                            }
                                            activeOpacity={0.85}
                                        >
                                            <Text style={styles.m07LinkText}>Ir a M07 Finanzas →</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>

                                <View style={isTwoCol ? styles.rightCol : styles.fullCol}>
                                    <ActionableAlertsRadar
                                        alerts={snapshot.alerts}
                                        roleMode={roleMode}
                                        onNavigate={handleNavigate}
                                    />

                                    <IntegrationHubPanel
                                        connectors={snapshot.integrations}
                                        roleMode={roleMode}
                                        isCompact={isMobile}
                                        probingLive={probingLive}
                                        healthBackendMode={snapshot.healthBackendMode}
                                        onRunLiveProbes={() => void loadDashboard(true)}
                                        onNavigate={handleNavigate}
                                    />
                                </View>
                            </View>

                            {snapshot.warnings.length > 0 ? (
                                <View style={styles.warningBox}>
                                    <Text style={styles.warningTitle}>Notas de sincronización parcial</Text>
                                    {snapshot.warnings.map((w, idx) => (
                                        <Text key={`${w}_${idx}`} style={styles.warningLine}>
                                            • {w}
                                        </Text>
                                    ))}
                                </View>
                            ) : null}

                            {/* Pie de Transparencia & Aislamiento */}
                            <View style={styles.footerBar}>
                                <Text style={styles.footerText}>
                                    Última actualización (Bogotá): {formatBogotaTimestamp(snapshot.generatedAt)}
                                </Text>
                                <Text style={styles.footerText}>
                                    Fuentes reales M01–M09 & M13 · Aislado de M14 · Cero secretos expuestos
                                </Text>
                            </View>
                        </View>
                    ) : null}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#F8F2E9',
    },
    scroll: {
        flex: 1,
    },
    scrollContent: {
        padding: 18,
        paddingBottom: 42,
    },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 16,
    },
    topBarMobile: {
        flexDirection: 'column',
        alignItems: 'flex-start',
    },
    topLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
    },
    backBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#EFE4D3',
        borderWidth: 1,
        borderColor: '#D6C3A9',
    },
    backBtnText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 12,
        color: '#171411',
    },
    brandBlock: {
        gap: 2,
    },
    eyebrow: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 10,
        letterSpacing: 1.1,
        color: '#8A6A4A',
    },
    pageTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 22,
        color: '#171411',
    },
    pageTitleMobile: {
        fontSize: 18,
    },
    topControls: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    segmentedPill: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: '#EFE6D9',
        borderRadius: 999,
        padding: 3,
        borderWidth: 1,
        borderColor: '#DDD0BF',
        gap: 2,
    },
    segBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
    },
    segBtnActive: {
        backgroundColor: '#171411',
    },
    segText: {
        fontFamily: typography.sans,
        fontWeight: '500',
        fontSize: 11,
        color: '#6E5544',
    },
    segTextActive: {
        color: '#F8F2E9',
        fontFamily: typography.sans,
        fontWeight: '600',
    },
    deviceBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 5,
        borderRadius: 999,
    },
    deviceBtnActive: {
        backgroundColor: '#DFBD83',
    },
    deviceText: {
        fontFamily: typography.sans,
        fontWeight: '500',
        fontSize: 11,
        color: '#6E5544',
    },
    deviceTextActive: {
        color: '#171411',
        fontFamily: typography.sans,
        fontWeight: '600',
    },
    iconActionBtn: {
        width: 34,
        height: 34,
        borderRadius: 999,
        backgroundColor: '#EFE6D9',
        borderWidth: 1,
        borderColor: '#DDD0BF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    exportActionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#DFBD83',
        borderWidth: 1,
        borderColor: '#A78350',
    },
    exportActionText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 12,
        color: '#171411',
    },
    noticeBanner: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#EFE6D9',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#A78350',
        marginBottom: 14,
    },
    noticeBannerText: {
        fontFamily: typography.sans,
        fontWeight: '500',
        fontSize: 12,
        color: '#171411',
    },
    noticeDismiss: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 12,
        color: '#8A6A4A',
    },
    errorBanner: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F4E5E5',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#C59A9D',
        marginBottom: 14,
    },
    errorText: {
        fontFamily: typography.sans,
        fontWeight: '500',
        fontSize: 13,
        color: '#5C2C30',
        flex: 1,
    },
    retryBtn: {
        backgroundColor: '#171411',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
    },
    retryBtnText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 12,
        color: '#F8F2E9',
    },
    loadingCard: {
        backgroundColor: '#F5EDE2',
        borderRadius: 18,
        padding: 36,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        gap: 10,
    },
    loadingTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 18,
        color: '#171411',
    },
    loadingSub: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#766B62',
        textAlign: 'center',
    },
    contentStack: {
        gap: 16,
    },
    heroObsidian: {
        backgroundColor: '#171411',
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.36)',
    },
    heroHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 16,
    },
    heroTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    heroTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 22,
        color: '#F8F2E9',
    },
    heroSub: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#B5A898',
        marginTop: 2,
    },
    liveSyncPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(91, 117, 98, 0.18)',
        borderWidth: 1,
        borderColor: 'rgba(91, 117, 98, 0.42)',
    },
    sageDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        backgroundColor: '#7EA588',
    },
    liveSyncText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 11,
        color: '#C7DFCD',
    },
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    kpiGridMobile: {
        flexDirection: 'column',
    },
    kpiGlassCard: {
        flex: 1,
        minWidth: 210,
        backgroundColor: 'rgba(248, 242, 233, 0.05)',
        borderRadius: 15,
        padding: 14,
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.14)',
    },
    kpiGlassTablet: {
        minWidth: '47%',
    },
    kpiGlassMobile: {
        minWidth: '100%',
    },
    kpiRowTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    kpiTextCol: {
        flex: 1,
        gap: 3,
    },
    kpiLabel: {
        fontFamily: typography.sans,
        fontWeight: '500',
        fontSize: 12,
        color: '#C9BFB3',
    },
    kpiValue: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 24,
        color: '#F8F2E9',
    },
    kpiHint: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#A78350',
    },
    mainGrid: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 16,
    },
    mainGridStacked: {
        flexDirection: 'column',
    },
    leftCol: {
        flex: 1.35,
        gap: 16,
    },
    rightCol: {
        flex: 1,
        gap: 16,
    },
    fullCol: {
        width: '100%',
        gap: 16,
    },
    commercialStripCard: {
        backgroundColor: '#F5EDE2',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    commercialMetric: {
        gap: 2,
    },
    commercialLabel: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 10,
        letterSpacing: 0.6,
        color: '#8A6A4A',
    },
    commercialValue: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 18,
        color: '#171411',
    },
    commercialDivider: {
        width: 1,
        height: 30,
        backgroundColor: '#E6D9C8',
    },
    m07LinkBtn: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 999,
        backgroundColor: '#171411',
    },
    m07LinkText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 12,
        color: '#DFBD83',
    },
    warningBox: {
        backgroundColor: '#F3EAD9',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#DFBD83',
        gap: 3,
    },
    warningTitle: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 12,
        color: '#6E5544',
    },
    warningLine: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#766B62',
    },
    footerBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 8,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#E6D9C8',
    },
    footerText: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#766B62',
    },
});
