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
import * as XLSX from 'xlsx';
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
import { ExecutiveInsightAiCard } from '../ai/ExecutiveInsightAiCard';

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

    const handleExportExcel = useCallback(async () => {
        if (!snapshot) return;
        const dateStamp = snapshot.generatedAt.slice(0, 10);

        if (Platform.OS === 'web') {
            const wb = XLSX.utils.book_new();
            const resumenRows = [
                {
                    Seccion: 'Hero KPI',
                    Indicador: 'Creaciones Activas (todo el taller)',
                    Modulo: 'M03',
                    Valor: snapshot.hero.activeCreationsCount,
                    Detalle: 'Piezas en curso hoy (excluye canceladas y entregadas)',
                },
                {
                    Seccion: 'Hero KPI',
                    Indicador: 'Conversión de Cotizaciones',
                    Modulo: 'M03',
                    Valor:
                        snapshot.hero.quoteConversionRate !== null
                            ? `${snapshot.hero.quoteConversionRate}%`
                            : 'Sin evaluar',
                    Detalle: `${snapshot.hero.acceptedQuotesCount} aprobadas de ${snapshot.hero.evaluatedQuotesCount}`,
                },
                {
                    Seccion: 'Hero KPI',
                    Indicador: 'Precisión de Calce 1ª Prueba',
                    Modulo: 'M06',
                    Valor:
                        snapshot.hero.firstTimeFitAccuracyPct !== null
                            ? `${snapshot.hero.firstTimeFitAccuracyPct}%`
                            : 'Sin pruebas',
                    Detalle: `${snapshot.hero.evaluatedFittingsCount} sesión(es) evaluadas`,
                },
                {
                    Seccion: 'Hero KPI',
                    Indicador: 'Integraciones Operativas',
                    Modulo: 'M11',
                    Valor: `${snapshot.hero.healthyIntegrationsCount} / ${snapshot.hero.totalRealIntegrationsCount}`,
                    Detalle: 'Conectores reales operando normal',
                },
                {
                    Seccion: 'Comercial',
                    Indicador: 'Ticket Promedio Cotizaciones',
                    Modulo: 'M03/M07',
                    Valor: formatCopCompact(snapshot.hero.averageTicketCop),
                    Detalle: 'Promedio por cotización evaluada en el período',
                },
                {
                    Seccion: 'Comercial',
                    Indicador: 'Cumplimiento de Entregas',
                    Modulo: 'M06',
                    Valor:
                        snapshot.hero.deliveryCompliancePct !== null
                            ? `${snapshot.hero.deliveryCompliancePct}%`
                            : 'Sin cierres',
                    Detalle: 'Entregadas respecto a piezas listas o cerradas',
                },
                {
                    Seccion: 'Operación',
                    Indicador: 'Tiempo Promedio de Ciclo',
                    Modulo: 'M03/M06',
                    Valor: snapshot.avgCycleDays !== null ? `${snapshot.avgCycleDays} días` : 'Sin datos',
                    Detalle: 'Desde creación hasta entrega final',
                },
                {
                    Seccion: 'Operación',
                    Indicador: 'Retención VIP (2+ piezas)',
                    Modulo: 'M01/M03',
                    Valor:
                        snapshot.vipRetentionPct !== null
                            ? `${snapshot.vipRetentionPct}% (${snapshot.vipRepeatClientsCount} clienta(s))`
                            : 'Sin datos',
                    Detalle: 'Clientas con 2 o más encargos',
                },
            ];
            const wsResumen = XLSX.utils.json_to_sheet(resumenRows);
            wsResumen['!cols'] = [{ wch: 14 }, { wch: 34 }, { wch: 10 }, { wch: 22 }, { wch: 46 }];
            XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen Ejecutivo');

            const wsAlertas = XLSX.utils.json_to_sheet(
                snapshot.alerts.length > 0
                    ? snapshot.alerts.map((a) => ({
                          Prioridad: a.severity.toUpperCase(),
                          Modulo: a.moduleCode,
                          Alerta: a.title,
                          Cantidad: a.count,
                          Detalle: a.description,
                      }))
                    : [{ Prioridad: 'OK', Modulo: 'M11', Alerta: 'Sin alertas activas', Cantidad: 0, Detalle: 'Todo al día' }],
            );
            wsAlertas['!cols'] = [{ wch: 12 }, { wch: 10 }, { wch: 36 }, { wch: 10 }, { wch: 52 }];
            XLSX.utils.book_append_sheet(wb, wsAlertas, 'Alertas');

            const wsInt = XLSX.utils.json_to_sheet(
                snapshot.integrations.map((c) => ({
                    Modulo: c.moduleCode,
                    Conector: c.name,
                    Tipo: c.category === 'real' ? 'Activo' : 'Próxima fase',
                    Estado: c.statusLabel,
                    Indicador: c.metricBadge || '',
                    Resumen: c.summary,
                })),
            );
            wsInt['!cols'] = [{ wch: 10 }, { wch: 28 }, { wch: 14 }, { wch: 18 }, { wch: 24 }, { wch: 56 }];
            XLSX.utils.book_append_sheet(wb, wsInt, 'Integraciones');

            const filename = `atelier_m11_ejecutivo_${snapshot.period}_${dateStamp}.xlsx`;
            XLSX.writeFile(wb, filename);
            setExportNotice(`Excel descargado: ${filename}`);
            return;
        }

        const csvContent = buildExecutiveCsv(snapshot);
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
                                onPress={() => void handleExportExcel()}
                                activeOpacity={0.85}
                                disabled={!snapshot}
                            >
                                <ExecutiveIcon name="export" size={15} color="#171411" fillAccent="transparent" />
                                <Text style={styles.exportActionText}>Excel</Text>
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
                                                <Text style={styles.kpiHint}>
                                                    En curso hoy (todo el taller activo)
                                                </Text>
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
                                                        ? `${snapshot.hero.evaluatedFittingsCount} prueba(s) sin ajustes críticos`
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
                                                <Text style={styles.kpiHint}>
                                                    {snapshot.hero.totalRealIntegrationsCount -
                                                        snapshot.hero.healthyIntegrationsCount >
                                                    0
                                                        ? `${snapshot.hero.healthyIntegrationsCount} normales · ${
                                                              snapshot.hero.totalRealIntegrationsCount -
                                                              snapshot.hero.healthyIntegrationsCount
                                                          } con acción sugerida`
                                                        : 'Todas las conexiones operando normal'}
                                                </Text>
                                            </View>
                                            <ExecutiveIcon name="shield" size={26} color="#5B7562" fillAccent="rgba(91,117,98,0.2)" />
                                        </View>
                                    </View>
                                </View>
                            </View>

                            {/* DIAGNÓSTICO EJECUTIVO IA M11 (solo métricas agregadas, cero PII) */}
                            <ExecutiveInsightAiCard
                                sourceModule="m11"
                                periodLabel={EXECUTIVE_PERIOD_LABELS[period]}
                                buildMetrics={() => ({
                                    activeCreationsCount: snapshot.hero.activeCreationsCount,
                                    quoteConversionRate: snapshot.hero.quoteConversionRate,
                                    acceptedQuotesCount: snapshot.hero.acceptedQuotesCount,
                                    evaluatedQuotesCount: snapshot.hero.evaluatedQuotesCount,
                                    averageTicketCop: snapshot.hero.averageTicketCop,
                                    healthyIntegrationsCount: snapshot.hero.healthyIntegrationsCount,
                                    totalRealIntegrationsCount: snapshot.hero.totalRealIntegrationsCount,
                                    totalTrackedWorkshopPieces: snapshot.totalTrackedWorkshopPieces,
                                    avgCycleDays: snapshot.avgCycleDays,
                                    vipRetentionPct: snapshot.vipRetentionPct,
                                    alertsCount: snapshot.alerts.length,
                                    topAlertTitles: snapshot.alerts.slice(0, 4).map((a) => a.title),
                                    stageFlow: snapshot.stageFlow.map((st) => ({ label: st.label, count: st.count })),
                                })}
                            />

                            {/* GRID PRINCIPAL BALANCEADO 56 / 44 EN DESKTOP (SIN ESPACIO MUERTO) */}
                            <View style={[styles.mainGrid, !isTwoCol && styles.mainGridStacked]}>
                                <View style={isTwoCol ? styles.leftCol : styles.fullCol}>
                                    <ExecutiveFunnelChartSvg
                                        stages={snapshot.funnel}
                                        roleMode={roleMode}
                                        isCompact={isMobile}
                                        periodLabel={EXECUTIVE_PERIOD_LABELS[period]}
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

                                    {/* Tarjeta explicativa de cierre comercial sin duplicar M07 */}
                                    <View style={styles.commercialStripCard}>
                                        <View style={styles.commercialMetric}>
                                            <Text style={styles.commercialLabel}>TICKET PROMEDIO (COTIZACIONES)</Text>
                                            <Text style={styles.commercialValue}>
                                                {formatCopCompact(snapshot.hero.averageTicketCop)}
                                            </Text>
                                            <Text style={styles.commercialHint}>
                                                Promedio por cotización en el período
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
                                            <Text style={styles.commercialHint}>
                                                {(() => {
                                                    const delivered =
                                                        snapshot.stageFlow.find((s) => s.key === 'completed')
                                                            ?.count ?? 0;
                                                    const ready =
                                                        snapshot.stageFlow.find((s) => s.key === 'approved')
                                                            ?.count ?? 0;
                                                    return delivered + ready > 0
                                                        ? `${delivered} entregada(s) de ${delivered + ready} listas/cerradas`
                                                        : 'Entregadas frente a piezas listas';
                                                })()}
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

                                    {/* Tarjeta complementaria: Pulso Editorial, Marketing & Cumplimiento */}
                                    <View style={styles.brandPulseCard}>
                                        <View style={styles.brandPulseHeader}>
                                            <View>
                                                <Text style={styles.brandPulseTitle}>
                                                    Pulso Editorial, Marketing & Legal
                                                </Text>
                                                <Text style={styles.brandPulseSub}>
                                                    Resumen rápido de canales de marca y blindaje normativo
                                                </Text>
                                            </View>
                                        </View>
                                        <View style={styles.brandPulseGrid}>
                                            {[
                                                'campaigns_m15',
                                                'brand_archive_legado',
                                                'editorial_journal',
                                                'security_legal_m10',
                                            ]
                                                .map((id) =>
                                                    snapshot.integrations.find((c) => c.id === id),
                                                )
                                                .filter((c): c is NonNullable<typeof c> => Boolean(c))
                                                .map((conn) => {
                                                    const target =
                                                        roleMode === 'admin'
                                                            ? conn.adminTargetRoute || conn.designerRoute
                                                            : conn.designerRoute;
                                                    const needsAttention = conn.status !== 'operational';
                                                    return (
                                                        <TouchableOpacity
                                                            key={conn.id}
                                                            style={[
                                                                styles.brandPulseTile,
                                                                isMobile && { width: '100%' },
                                                                needsAttention &&
                                                                    styles.brandPulseTileWarn,
                                                            ]}
                                                            activeOpacity={0.84}
                                                            onPress={() => target && handleNavigate(target)}
                                                        >
                                                            <View style={styles.brandPulseTileTop}>
                                                                <Text style={styles.brandPulseCode}>
                                                                    {conn.moduleCode}
                                                                </Text>
                                                                <Text
                                                                    style={[
                                                                        styles.brandPulseStatus,
                                                                        needsAttention && {
                                                                            color: '#9C5D1A',
                                                                        },
                                                                    ]}
                                                                >
                                                                    {conn.statusLabel}
                                                                </Text>
                                                            </View>
                                                            <Text style={styles.brandPulseName}>
                                                                {conn.name}
                                                            </Text>
                                                            <Text style={styles.brandPulseMetric}>
                                                                {conn.metricBadge || conn.statusLabel}
                                                            </Text>
                                                            <Text style={styles.brandPulseDesc}>
                                                                {conn.summary}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                        </View>
                                    </View>
                                </View>
                            </View>

                            {/* SECCIÓN INFERIOR DE ANCHO COMPLETO (100%): CENTRO DE INTEGRACIONES */}
                            <IntegrationHubPanel
                                connectors={snapshot.integrations}
                                roleMode={roleMode}
                                isCompact={isMobile}
                                viewportWidth={effectiveWidth}
                                probingLive={probingLive}
                                healthBackendMode={snapshot.healthBackendMode}
                                onRunLiveProbes={() => void loadDashboard(true)}
                                onNavigate={handleNavigate}
                            />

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
                                    Fuentes reales M01–M13, M15 & Legado · Aislado de M14 · Cero secretos expuestos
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
    commercialHint: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#766B62',
    },
    brandPulseCard: {
        backgroundColor: '#F5EDE2',
        borderRadius: 18,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        gap: 12,
    },
    brandPulseHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    brandPulseTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 17,
        color: '#171411',
    },
    brandPulseSub: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#766B62',
        marginTop: 2,
    },
    brandPulseGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    brandPulseTile: {
        width: '48.2%',
        backgroundColor: '#FFFDF9',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E5D8C5',
        gap: 4,
    },
    brandPulseTileWarn: {
        borderColor: '#D6B172',
        backgroundColor: '#FDF8EE',
    },
    brandPulseTileTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 6,
    },
    brandPulseCode: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        color: '#8A6A4A',
        letterSpacing: 0.7,
    },
    brandPulseStatus: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        color: '#3F6A4F',
    },
    brandPulseName: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 14,
        color: '#171411',
    },
    brandPulseMetric: {
        fontFamily: typography.sans,
        fontWeight: '700',
        fontSize: 12,
        color: '#8A6A4A',
    },
    brandPulseDesc: {
        fontFamily: typography.sans,
        fontSize: 11.5,
        color: '#63584F',
        lineHeight: 16,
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
