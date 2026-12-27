// ==============================================================================
// ATELIER DIGITAL — MÓDULO COMPARTIDO: M13 ANALÍTICA WEB Y MARKETING
// Archivo: src/components/analytics/WebAnalyticsModule.tsx
// ==============================================================================
// Compartido por Diseñadora (`/(designer)/analytics`) y Administrador
// (`/(admin)/analytics-admin`). Consume datos reales vía `webAnalyticsService`
// (GA4 Data API v1beta). Nunca fabrica datos simulados.
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as XLSX from 'xlsx';
import type {
    AnalyticsLandingPageRow,
    AnalyticsPeriodPreset,
    AnalyticsTopPageRow,
    WebAnalyticsReportResponse,
} from '../../types/webAnalytics';
import { fetchWebAnalyticsReport } from '../../services/webAnalyticsService';
import {
    buildAnalyticsExecutiveInsight,
    formatEngagementDuration,
    isLegalPublicRoute,
    resolveAnalyticsDateRange,
    resolvePublicPageTitle,
} from '../../utils/webAnalyticsHelpers';
import { DualLineChart, HorizontalDistributionBars } from './WebAnalyticsCharts';
import { typography } from '../../theme/typography';
import { ExecutiveInsightAiCard } from '../ai/ExecutiveInsightAiCard';

export interface WebAnalyticsModuleProps {
    backRoute: string;
    backLabel: string;
    roleMode: 'designer' | 'admin';
}

type PageSortKey = 'pageViews' | 'visitors' | 'avgEngagementSeconds' | 'title';

const PERIOD_OPTIONS: { id: AnalyticsPeriodPreset; label: string }[] = [
    { id: '7d', label: 'Últimos 7 días' },
    { id: '30d', label: 'Últimos 30 días' },
    { id: '90d', label: 'Últimos 90 días' },
    { id: 'this_month', label: 'Mes actual' },
    { id: 'last_month', label: 'Mes anterior' },
    { id: 'custom', label: 'Rango personalizado' },
];

const KPI_DESCRIPTIONS: Record<string, string> = {
    visitors: 'Usuarios únicos que visitaron www.bykatherinecarroll.com (sin sesiones internas).',
    sessions: 'Visitas totales iniciadas en la landing pública dentro del período seleccionado.',
    pageViews: 'Total de pantallas/rutas públicas vistas (home, colecciones, Journal, contacto).',
    avgEngagement: 'Tiempo promedio real con la pestaña activa y visible por sesión.',
};

function formatDateTimeEs(isoString?: string | null): string {
    if (!isoString) return '—';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    try {
        return date.toLocaleString('es-CO', {
            year: 'numeric',
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return isoString;
    }
}

function VariationBadge({ pct }: { pct: number | null }) {
    if (pct === null) {
        return (
            <View style={[styles.varBadge, styles.varBadgeNeutral]}>
                <Text style={[styles.varBadgeText, styles.varBadgeTextNeutral]}>Sin base previa</Text>
            </View>
        );
    }
    const isPositive = pct > 0;
    const isNegative = pct < 0;
    const prefix = isPositive ? '▲ +' : isNegative ? '▼ ' : '● ';
    return (
        <View
            style={[
                styles.varBadge,
                isPositive && styles.varBadgePos,
                isNegative && styles.varBadgeNeg,
                !isPositive && !isNegative && styles.varBadgeNeutral,
            ]}
        >
            <Text
                style={[
                    styles.varBadgeText,
                    isPositive && styles.varBadgeTextPos,
                    isNegative && styles.varBadgeTextNeg,
                    !isPositive && !isNegative && styles.varBadgeTextNeutral,
                ]}
            >
                {prefix}
                {pct}% vs anterior
            </Text>
        </View>
    );
}

export function WebAnalyticsModule({
    backRoute,
    backLabel,
    roleMode,
}: WebAnalyticsModuleProps) {
    const { width } = useWindowDimensions();
    const isDesktop = width >= 980;
    const isTablet = width >= 660 && width < 980;

    const [preset, setPreset] = useState<AnalyticsPeriodPreset>('30d');
    const [customStart, setCustomStart] = useState<string>(() => resolveAnalyticsDateRange('30d').startDate);
    const [customEnd, setCustomEnd] = useState<string>(() => resolveAnalyticsDateRange('30d').endDate);
    const [appliedCustom, setAppliedCustom] = useState<{ start: string; end: string }>({
        start: customStart,
        end: customEnd,
    });

    const [loading, setLoading] = useState<boolean>(true);
    const [report, setReport] = useState<WebAnalyticsReportResponse | null>(null);
    const [lineMetric, setLineMetric] = useState<'pageViews' | 'visitors'>('pageViews');
    const [sortKey, setSortKey] = useState<PageSortKey>('pageViews');
    const [sortDesc, setSortDesc] = useState<boolean>(true);
    const [showLegalPages, setShowLegalPages] = useState<boolean>(false);
    const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
    const [exportNotice, setExportNotice] = useState<string | null>(null);

    const activeRange = useMemo(
        () => resolveAnalyticsDateRange(preset, appliedCustom.start, appliedCustom.end),
        [preset, appliedCustom.start, appliedCustom.end],
    );

    const loadReport = useCallback(async () => {
        setLoading(true);
        setExportNotice(null);
        const result = await fetchWebAnalyticsReport({
            range: activeRange,
            viewerRole: roleMode,
        });
        setReport(result);
        setLoading(false);
    }, [activeRange, roleMode]);

    useEffect(() => {
        let active = true;
        fetchWebAnalyticsReport({
            range: activeRange,
            viewerRole: roleMode,
        }).then((result) => {
            if (!active) return;
            setReport(result);
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [activeRange, roleMode]);

    const handleSelectPreset = (nextPreset: AnalyticsPeriodPreset) => {
        setLoading(true);
        setExportNotice(null);
        setPreset(nextPreset);
        if (nextPreset === 'custom') {
            setAppliedCustom({ start: customStart, end: customEnd });
        }
    };

    const handleApplyCustomRange = () => {
        setLoading(true);
        setExportNotice(null);
        setAppliedCustom({
            start: customStart.trim(),
            end: customEnd.trim(),
        });
        setPreset('custom');
    };

    const handleSortPages = (key: PageSortKey) => {
        if (sortKey === key) {
            setSortDesc((prev) => !prev);
        } else {
            setSortKey(key);
            setSortDesc(key !== 'title');
        }
    };

    const legalPagesCount = useMemo(
        () => (report?.topPages || []).filter((p) => isLegalPublicRoute(p.path)).length,
        [report?.topPages],
    );

    const sortedTopPages: AnalyticsTopPageRow[] = useMemo(() => {
        const totalPeriodVisitors = report?.summary?.visitors ?? 0;
        const rows = (report?.topPages || [])
            .filter((p) => showLegalPages || !isLegalPublicRoute(p.path))
            .map((p) => ({
                ...p,
                title: resolvePublicPageTitle(p.path),
                visitors:
                    totalPeriodVisitors > 0 ? Math.min(p.visitors, totalPeriodVisitors) : p.visitors,
            }));
        rows.sort((a, b) => {
            if (sortKey === 'title') {
                return sortDesc ? b.title.localeCompare(a.title) : a.title.localeCompare(b.title);
            }
            const diff = a[sortKey] - b[sortKey];
            return sortDesc ? -diff : diff;
        });
        return rows;
    }, [report?.topPages, report?.summary?.visitors, showLegalPages, sortKey, sortDesc]);

    const executiveInsights = useMemo(
        () => (report ? buildAnalyticsExecutiveInsight(report) : []),
        [report],
    );

    const pagesPerSessionVal = useMemo(() => {
        const s = report?.summary;
        if (!s) return 0;
        if (typeof s.pagesPerSession === 'number') return s.pagesPerSession;
        return s.sessions > 0 ? Math.round((s.pageViews / s.sessions) * 10) / 10 : 0;
    }, [report?.summary]);

    const consolidatedLandingPages: AnalyticsLandingPageRow[] = useMemo(() => {
        const map = new Map<string, AnalyticsLandingPageRow>();
        for (const lp of report?.behavior?.landingPages || []) {
            const pathKey = (lp.path || '/').trim() || '/';
            const existing = map.get(pathKey);
            if (existing) {
                existing.sessions += lp.sessions || 0;
                existing.visitors += lp.visitors || 0;
            } else {
                map.set(pathKey, {
                    path: pathKey,
                    title: lp.title || pathKey,
                    sessions: lp.sessions || 0,
                    visitors: lp.visitors || 0,
                });
            }
        }
        return Array.from(map.values()).sort((a, b) => b.sessions - a.sessions);
    }, [report?.behavior?.landingPages]);

    const handleExportExcel = () => {
        if (!report || report.status !== 'ok') return;
        if (Platform.OS !== 'web') {
            setExportNotice('La exportación a Excel (.xlsx) directa está disponible en la versión Web.');
            return;
        }
        const wb = XLSX.utils.book_new();
        const s = report.summary;
        const resumenRows = [
            { Metrica: 'Período', Actual: report.range.label, Anterior: `${report.range.previousStartDate} a ${report.range.previousEndDate}`, Variacion: '' },
            { Metrica: 'Visitantes únicos', Actual: s?.visitors ?? 0, Anterior: s?.previousVisitors ?? 0, Variacion: s?.visitorsChangePct !== null && s?.visitorsChangePct !== undefined ? `${s.visitorsChangePct}%` : 'Sin base previa' },
            { Metrica: 'Sesiones', Actual: s?.sessions ?? 0, Anterior: s?.previousSessions ?? 0, Variacion: s?.sessionsChangePct !== null && s?.sessionsChangePct !== undefined ? `${s.sessionsChangePct}%` : 'Sin base previa' },
            { Metrica: 'Páginas vistas', Actual: s?.pageViews ?? 0, Anterior: s?.previousPageViews ?? 0, Variacion: s?.pageViewsChangePct !== null && s?.pageViewsChangePct !== undefined ? `${s.pageViewsChangePct}%` : 'Sin base previa' },
            { Metrica: 'Páginas por sesión', Actual: pagesPerSessionVal, Anterior: '-', Variacion: '' },
            { Metrica: 'Tiempo medio de interacción', Actual: formatEngagementDuration(s?.avgEngagementSeconds ?? 0), Anterior: formatEngagementDuration(s?.previousAvgEngagementSeconds ?? 0), Variacion: s?.avgEngagementChangePct !== null && s?.avgEngagementChangePct !== undefined ? `${s.avgEngagementChangePct}%` : 'Sin base previa' },
            ...(typeof s?.engagementRatePct === 'number'
                ? [{ Metrica: 'Tasa de interacción', Actual: `${s.engagementRatePct}%`, Anterior: '-', Variacion: '' }]
                : []),
        ];
        const wsResumen = XLSX.utils.json_to_sheet(resumenRows);
        wsResumen['!cols'] = [{ wch: 28 }, { wch: 22 }, { wch: 24 }, { wch: 16 }];
        XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen KPI');

        const wsPages = XLSX.utils.json_to_sheet(
            (report.topPages || []).map((p) => ({
                Pagina: resolvePublicPageTitle(p.path),
                Ruta: p.path,
                Visitas: p.pageViews,
                Usuarios: s?.visitors ? Math.min(p.visitors, s.visitors) : p.visitors,
                TiempoMedio: formatEngagementDuration(p.avgEngagementSeconds),
            })),
        );
        wsPages['!cols'] = [{ wch: 36 }, { wch: 24 }, { wch: 10 }, { wch: 10 }, { wch: 14 }];
        XLSX.utils.book_append_sheet(wb, wsPages, 'Paginas');

        const wsSources = XLSX.utils.json_to_sheet(
            (report.trafficSources || []).map((src) => ({
                Origen: src.sourceBucket,
                Sesiones: src.sessions,
                Usuarios: src.visitors,
                Participacion: `${src.sharePct}%`,
            })),
        );
        wsSources['!cols'] = [{ wch: 24 }, { wch: 10 }, { wch: 10 }, { wch: 14 }];
        XLSX.utils.book_append_sheet(wb, wsSources, 'Fuentes');

        if ((report.geoLocations || []).length > 0) {
            const wsGeo = XLSX.utils.json_to_sheet(
                (report.geoLocations || []).map((g) => ({
                    Pais: g.country,
                    Ciudad: g.city && g.city !== '(not set)' ? g.city : 'Sin especificar',
                    Sesiones: g.sessions,
                    Usuarios: g.visitors,
                    Participacion: `${g.sharePct}%`,
                })),
            );
            wsGeo['!cols'] = [{ wch: 20 }, { wch: 22 }, { wch: 10 }, { wch: 10 }, { wch: 14 }];
            XLSX.utils.book_append_sheet(wb, wsGeo, 'Ubicacion');
        }

        if ((report.utmCampaigns || []).length > 0) {
            const wsUtm = XLSX.utils.json_to_sheet(
                (report.utmCampaigns || []).map((u) => ({
                    Campana: u.campaign,
                    Fuente: u.source,
                    Medio: u.medium,
                    Sesiones: u.sessions,
                    Usuarios: u.visitors,
                    Interaccion: u.engagementRatePct !== null ? `${u.engagementRatePct}%` : '-',
                })),
            );
            wsUtm['!cols'] = [{ wch: 30 }, { wch: 18 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 14 }];
            XLSX.utils.book_append_sheet(wb, wsUtm, 'Campanas UTM');
        }

        const filename = `atelier-m13-analitica-${report.range.startDate}-${report.range.endDate}.xlsx`;
        XLSX.writeFile(wb, filename);
        setExportNotice(`Excel descargado correctamente: ${filename}`);
    };

    const hasNoTrafficData =
        report?.status === 'ok' &&
        (report.summary?.pageViews ?? 0) === 0 &&
        (report.summary?.sessions ?? 0) === 0;

    return (
        <ScrollView style={styles.root} contentContainerStyle={styles.scrollContent}>
            <StatusBar style="dark" />

            {/* CABECERA EDITORIAL M13 */}
            <View style={styles.headerCard}>
                <View style={styles.headerTopRow}>
                    <TouchableOpacity
                        onPress={() => router.push(backRoute as any)}
                        style={styles.backBtn}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.backBtnText}>← {backLabel}</Text>
                    </TouchableOpacity>

                    <View style={styles.rolePill}>
                        <Text style={styles.rolePillText}>
                            {roleMode === 'admin'
                                ? 'ADMINISTRADOR · CONSULTA Y EXCEL'
                                : 'DISEÑADORA · CONSULTA Y EXCEL'}
                        </Text>
                    </View>
                </View>

                <View style={styles.headerMainRow}>
                    <View style={styles.headerTitleCol}>
                        <Text style={styles.eyebrow}>M13 · INTELIGENCIA DIGITAL DEL ATELIER</Text>
                        <Text style={styles.title}>Analítica Web y Marketing</Text>
                        <Text style={styles.subtitle}>
                            Medición agregada del comportamiento de visitantes en{' '}
                            <Text style={styles.subtitleStrong}>https://www.bykatherinecarroll.com</Text>
                        </Text>
                    </View>

                    <View style={styles.headerActionGroup}>
                        <TouchableOpacity
                            onPress={() => void loadReport()}
                            style={styles.refreshBtn}
                            activeOpacity={0.85}
                            disabled={loading}
                        >
                            <Text style={styles.refreshBtnText}>↻ Actualizar</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={handleExportExcel}
                            style={[
                                styles.csvBtn,
                                report?.status !== 'ok' && styles.csvBtnDisabled,
                            ]}
                            activeOpacity={0.85}
                            disabled={report?.status !== 'ok'}
                        >
                            <Text style={styles.csvBtnText}>⬇ Exportar Excel</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Metadatos obligatorios: Fuente + Última actualización */}
                <View style={styles.metaStrip}>
                    <Text style={styles.metaItem}>
                        <Text style={styles.metaLabel}>Fuente: </Text>
                        {report?.dataSource || 'Google Analytics 4 (Data API v1beta)'}
                    </Text>
                    <Text style={styles.metaDot}>·</Text>
                    <Text style={styles.metaItem}>
                        <Text style={styles.metaLabel}>Última actualización: </Text>
                        {formatDateTimeEs(report?.updatedAt)}
                    </Text>
                    <Text style={styles.metaDot}>·</Text>
                    <Text style={styles.metaItem}>
                        <Text style={styles.metaLabel}>Período: </Text>
                        {activeRange.startDate} a {activeRange.endDate}
                    </Text>
                </View>

                {exportNotice ? (
                    <View style={styles.noticeBanner}>
                        <Text style={styles.noticeBannerText}>{exportNotice}</Text>
                    </View>
                ) : null}
            </View>

            {/* FILTROS GLOBALES DE PERÍODO */}
            <View style={styles.filterCard}>
                <Text style={styles.filterLabel}>PERÍODO DE ANÁLISIS</Text>
                <View style={styles.filterPillsRow}>
                    {PERIOD_OPTIONS.map((opt) => {
                        const active = preset === opt.id;
                        return (
                            <TouchableOpacity
                                key={opt.id}
                                onPress={() => handleSelectPreset(opt.id)}
                                style={[styles.filterPill, active && styles.filterPillActive]}
                                activeOpacity={0.85}
                            >
                                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                                    {opt.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {preset === 'custom' ? (
                    <View style={styles.customRangeRow}>
                        <View style={styles.dateInputWrap}>
                            <Text style={styles.dateInputLabel}>Desde (YYYY-MM-DD)</Text>
                            <TextInput
                                value={customStart}
                                onChangeText={setCustomStart}
                                placeholder="2026-11-01"
                                placeholderTextColor="#766B62"
                                style={styles.dateInput}
                            />
                        </View>
                        <View style={styles.dateInputWrap}>
                            <Text style={styles.dateInputLabel}>Hasta (YYYY-MM-DD)</Text>
                            <TextInput
                                value={customEnd}
                                onChangeText={setCustomEnd}
                                placeholder="2026-12-14"
                                placeholderTextColor="#766B62"
                                style={styles.dateInput}
                            />
                        </View>
                        <TouchableOpacity
                            onPress={handleApplyCustomRange}
                            style={styles.applyRangeBtn}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.applyRangeBtnText}>Aplicar rango</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
            </View>

            {/* ESTADO: CARGANDO */}
            {loading ? (
                <View style={styles.stateCard}>
                    <ActivityIndicator color="#A78350" size="large" />
                    <Text style={styles.stateTitle}>Consultando analítica web...</Text>
                    <Text style={styles.stateText}>
                        Verificando conexión segura con Google Analytics 4 Data API para el período seleccionado.
                    </Text>
                </View>
            ) : report?.status === 'pending_configuration' ? (
                /* ESTADO: PENDIENTE DE CONFIGURACIÓN (CERO DATOS SIMULADOS) */
                <View style={styles.pendingCard}>
                    <View style={styles.pendingHeaderRow}>
                        <View style={styles.pendingBadge}>
                            <Text style={styles.pendingBadgeText}>● PENDIENTE DE CONFIGURACIÓN</Text>
                        </View>
                        <Text style={styles.pendingPrivacyTag}>
                            Consent Mode v2: analytics_storage = denied por defecto
                        </Text>
                    </View>

                    <Text style={styles.pendingTitle}>
                        Integración Google Analytics 4 lista para activar datos reales
                    </Text>
                    <Text style={styles.pendingDesc}>
                        {report.message ||
                            'Por seguridad y transparencia, M13 no muestra cifras simuladas ni de demostración. Una vez autorices y configures las credenciales de GA4, este panel mostrará automáticamente los indicadores reales de www.bykatherinecarroll.com.'}
                    </Text>

                    <View style={styles.configChecklistBox}>
                        <Text style={styles.checklistTitle}>
                            {roleMode === 'admin'
                                ? 'ESTADO TÉCNICO DE CONFIGURACIÓN (SOLO ADMINISTRADOR)'
                                : 'REQUISITOS EXTERNOS PENDIENTES'}
                        </Text>
                        <View style={styles.statusGrid}>
                            <View style={styles.statusChip}>
                                <Text style={styles.statusChipLabel}>ID Medición Frontend:</Text>
                                <Text style={styles.statusChipVal}>
                                    {report.configStatus.hasFrontendMeasurementId ? 'Configurado' : 'Pendiente'}
                                </Text>
                            </View>
                            <View style={styles.statusChip}>
                                <Text style={styles.statusChipLabel}>Edge Function GA4:</Text>
                                <Text style={styles.statusChipVal}>
                                    {report.configStatus.edgeFunctionDeployed ? 'Activa' : 'Pendiente despliegue'}
                                </Text>
                            </View>
                            <View style={styles.statusChip}>
                                <Text style={styles.statusChipLabel}>GA4 Property ID:</Text>
                                <Text style={styles.statusChipVal}>
                                    {report.configStatus.hasPropertyId ? 'Configurado' : 'Pendiente'}
                                </Text>
                            </View>
                            <View style={styles.statusChip}>
                                <Text style={styles.statusChipLabel}>Service Account API:</Text>
                                <Text style={styles.statusChipVal}>
                                    {report.configStatus.hasServiceAccount ? 'Configurada' : 'Pendiente'}
                                </Text>
                            </View>
                        </View>

                        {report.configStatus.missingRequirements.length > 0 ? (
                            <View style={styles.missingList}>
                                {report.configStatus.missingRequirements.map((req, idx) => (
                                    <Text key={idx} style={styles.missingItem}>
                                        • {req}
                                    </Text>
                                ))}
                            </View>
                        ) : null}
                    </View>
                </View>
            ) : report?.status === 'error' ? (
                /* ESTADO: ERROR */
                <View style={styles.errorCard}>
                    <Text style={styles.errorTitle}>No fue posible consultar los datos de GA4</Text>
                    <Text style={styles.errorText}>{report.message}</Text>
                    <TouchableOpacity onPress={() => void loadReport()} style={styles.retryBtn}>
                        <Text style={styles.retryBtnText}>Reintentar consulta</Text>
                    </TouchableOpacity>
                </View>
            ) : hasNoTrafficData ? (
                /* ESTADO: VACÍO REAL */
                <View style={styles.stateCard}>
                    <Text style={styles.stateTitle}>Sin visitas registradas en este período</Text>
                    <Text style={styles.stateText}>
                        La conexión con Google Analytics 4 está activa, pero no hubo actividad pública registrada entre{' '}
                        {activeRange.startDate} y {activeRange.endDate}.
                    </Text>
                </View>
            ) : (
                /* DASHBOARD ACTIVO CON DATOS REALES DE GA4 */
                <View style={styles.dashboardBody}>
                    {/* DIAGNÓSTICO EJECUTIVO IA M13 (solo cifras agregadas GA4, cero PII) */}
                    <ExecutiveInsightAiCard
                        sourceModule="m13"
                        periodLabel={`${activeRange.startDate} a ${activeRange.endDate}`}
                        buildMetrics={() => ({
                            visitors: report?.summary?.visitors ?? 0,
                            sessions: report?.summary?.sessions ?? 0,
                            pageViews: report?.summary?.pageViews ?? 0,
                            avgEngagementSeconds: report?.summary?.avgEngagementSeconds ?? 0,
                            visitorsChangePct: report?.summary?.visitorsChangePct ?? null,
                            sessionsChangePct: report?.summary?.sessionsChangePct ?? null,
                            trafficSources: (report?.trafficSources || []).slice(0, 6),
                            topPages: (report?.topPages || []).slice(0, 6).map((p) => ({
                                path: p.path,
                                views: p.pageViews,
                                visitors: p.visitors,
                            })),
                            devices: (report?.devices || []).slice(0, 4),
                            campaigns: (report?.utmCampaigns || []).slice(0, 5),
                        })}
                    />

                    {/* 1. RESUMEN KPI */}
                    <View style={styles.sectionBlock}>
                        <Text style={styles.sectionHeading}>1. Resumen del Período</Text>
                        <View style={[styles.kpiGrid, isDesktop && styles.kpiGridDesktop, isTablet && styles.kpiGridTablet]}>
                            {[
                                {
                                    key: 'visitors',
                                    title: 'Visitantes',
                                    val: (report?.summary?.visitors ?? 0).toLocaleString('es-CO'),
                                    pct: report?.summary?.visitorsChangePct ?? null,
                                    prev: (report?.summary?.previousVisitors ?? 0).toLocaleString('es-CO'),
                                },
                                {
                                    key: 'sessions',
                                    title: 'Sesiones',
                                    val: (report?.summary?.sessions ?? 0).toLocaleString('es-CO'),
                                    pct: report?.summary?.sessionsChangePct ?? null,
                                    prev: (report?.summary?.previousSessions ?? 0).toLocaleString('es-CO'),
                                },
                                {
                                    key: 'pageViews',
                                    title: 'Páginas vistas',
                                    val: (report?.summary?.pageViews ?? 0).toLocaleString('es-CO'),
                                    pct: report?.summary?.pageViewsChangePct ?? null,
                                    prev: (report?.summary?.previousPageViews ?? 0).toLocaleString('es-CO'),
                                },
                                {
                                    key: 'avgEngagement',
                                    title: 'Tiempo medio de interacción',
                                    val: formatEngagementDuration(report?.summary?.avgEngagementSeconds ?? 0),
                                    pct: report?.summary?.avgEngagementChangePct ?? null,
                                    prev: formatEngagementDuration(report?.summary?.previousAvgEngagementSeconds ?? 0),
                                },
                            ].map((kpi) => (
                                <View key={kpi.key} style={styles.kpiCard}>
                                    <View style={styles.kpiHeaderRow}>
                                        <Text style={styles.kpiTitle}>{kpi.title}</Text>
                                        <TouchableOpacity
                                            onPress={() =>
                                                setActiveTooltip((prev) => (prev === kpi.key ? null : kpi.key))
                                            }
                                            style={styles.infoIconBtn}
                                        >
                                            <Text style={styles.infoIconText}>?</Text>
                                        </TouchableOpacity>
                                    </View>
                                    <Text style={styles.kpiValue}>{kpi.val}</Text>
                                    <VariationBadge pct={kpi.pct} />
                                    <Text style={styles.kpiPrevText}>Anterior: {kpi.prev}</Text>
                                    {activeTooltip === kpi.key ? (
                                        <Text style={styles.tooltipBox}>{KPI_DESCRIPTIONS[kpi.key]}</Text>
                                    ) : null}
                                </View>
                            ))}
                        </View>

                        {/* LECTURA RÁPIDA EJECUTIVA + MÉTRICAS COMPLEMENTARIAS */}
                        <View style={styles.insightBox}>
                            <View style={styles.insightHeaderRow}>
                                <Text style={styles.insightEyebrow}>✦ LECTURA RÁPIDA DEL PERÍODO</Text>
                                <View style={styles.insightMiniChips}>
                                    <View style={styles.insightMiniChip}>
                                        <Text style={styles.insightMiniChipText}>
                                            {pagesPerSessionVal} pág./sesión
                                        </Text>
                                    </View>
                                    {typeof report?.summary?.engagementRatePct === 'number' ? (
                                        <View style={styles.insightMiniChip}>
                                            <Text style={styles.insightMiniChipText}>
                                                {report.summary.engagementRatePct}% interacción
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                            </View>
                            {executiveInsights.map((line, i) => (
                                <Text key={`ins-${i}`} style={styles.insightLine}>
                                    • {line}
                                </Text>
                            ))}
                        </View>
                    </View>

                    {/* 2. TRÁFICO: EVOLUCIÓN + FUENTES */}
                    <View style={[styles.twoColRow, isDesktop && styles.twoColRowDesktop]}>
                        <View style={[styles.panelCard, isDesktop && styles.panelWide]}>
                            <View style={styles.panelHeader}>
                                <View>
                                    <Text style={styles.panelTitle}>2. Evolución de Visitas</Text>
                                    <Text style={styles.panelSub}>Comparación diaria contra período equivalente</Text>
                                </View>
                                <View style={styles.toggleGroup}>
                                    <TouchableOpacity
                                        onPress={() => setLineMetric('pageViews')}
                                        style={[styles.toggleBtn, lineMetric === 'pageViews' && styles.toggleBtnActive]}
                                    >
                                        <Text
                                            style={[
                                                styles.toggleBtnText,
                                                lineMetric === 'pageViews' && styles.toggleBtnTextActive,
                                            ]}
                                        >
                                            Vistas
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={() => setLineMetric('visitors')}
                                        style={[styles.toggleBtn, lineMetric === 'visitors' && styles.toggleBtnActive]}
                                    >
                                        <Text
                                            style={[
                                                styles.toggleBtnText,
                                                lineMetric === 'visitors' && styles.toggleBtnTextActive,
                                            ]}
                                        >
                                            Visitantes
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                            <DualLineChart data={report?.trafficSeries || []} metric={lineMetric} />
                        </View>

                        <View style={[styles.panelCard, isDesktop && styles.panelNarrow]}>
                            <Text style={styles.panelTitle}>Fuentes de Tráfico</Text>
                            <Text style={styles.panelSub}>Distribución de sesiones por origen</Text>
                            <View style={{ marginTop: 12 }}>
                                <HorizontalDistributionBars
                                    items={(report?.trafficSources || []).map((s) => ({
                                        key: s.sourceBucket,
                                        label: s.sourceBucket,
                                        value: s.sessions,
                                        secondaryLabel: `${s.sharePct}%`,
                                        pct: s.sharePct,
                                        accentColor:
                                            s.sourceBucket === 'Google'
                                                ? '#8A6A4A'
                                                : s.sourceBucket === 'Instagram'
                                                ? '#A78350'
                                                : '#171411',
                                    }))}
                                />
                            </View>
                        </View>
                    </View>

                    {/* 3. PÁGINAS MÁS VISITADAS */}
                    <View style={styles.panelCard}>
                        <View style={styles.panelHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.panelTitle}>3. Páginas Más Visitadas</Text>
                                <Text style={styles.panelSub}>
                                    Rutas públicas de la landing comercial ordenables por métrica
                                </Text>
                            </View>
                            {legalPagesCount > 0 ? (
                                <TouchableOpacity
                                    style={[
                                        styles.legalFilterPill,
                                        showLegalPages && styles.legalFilterPillActive,
                                    ]}
                                    onPress={() => setShowLegalPages((v) => !v)}
                                    activeOpacity={0.82}
                                >
                                    <Text
                                        style={[
                                            styles.legalFilterText,
                                            showLegalPages && styles.legalFilterTextActive,
                                        ]}
                                    >
                                        {showLegalPages ? '✓ ' : ''}Mostrar páginas legales ({legalPagesCount})
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        <View style={styles.tableHeaderRow}>
                            {[
                                { key: 'title' as PageSortKey, label: 'Página y Ruta', flex: 2.3 },
                                { key: 'pageViews' as PageSortKey, label: 'Visitas', flex: 0.9 },
                                { key: 'visitors' as PageSortKey, label: 'Usuarios', flex: 0.9 },
                                { key: 'avgEngagementSeconds' as PageSortKey, label: 'Tiempo medio', flex: 1 },
                            ].map((col) => (
                                <TouchableOpacity
                                    key={col.key}
                                    onPress={() => handleSortPages(col.key)}
                                    style={[styles.tableHeaderCell, { flex: col.flex }]}
                                >
                                    <Text style={styles.tableHeaderText}>
                                        {col.label}
                                        {sortKey === col.key ? (sortDesc ? ' ▼' : ' ▲') : ''}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {sortedTopPages.length === 0 ? (
                            <Text style={styles.emptyTableText}>No hay páginas públicas registradas.</Text>
                        ) : (
                            sortedTopPages.map((p, idx) => (
                                <View key={`${p.path}-${idx}`} style={styles.tableRow}>
                                    <View style={{ flex: 2.3, paddingRight: 8 }}>
                                        <Text style={styles.tablePageTitle} numberOfLines={1}>
                                            {p.title}
                                        </Text>
                                        <Text style={styles.tablePagePath} numberOfLines={1}>
                                            {p.path}
                                        </Text>
                                    </View>
                                    <Text style={[styles.tableNumCell, { flex: 0.9 }]}>
                                        {p.pageViews.toLocaleString('es-CO')}
                                    </Text>
                                    <Text style={[styles.tableNumCell, { flex: 0.9 }]}>
                                        {p.visitors.toLocaleString('es-CO')}
                                    </Text>
                                    <Text style={[styles.tableNumCell, { flex: 1 }]}>
                                        {formatEngagementDuration(p.avgEngagementSeconds)}
                                    </Text>
                                </View>
                            ))
                        )}
                    </View>

                    {/* 4. COMPORTAMIENTO Y 5. DISPOSITIVOS */}
                    <View style={[styles.twoColRow, isDesktop && styles.twoColRowDesktop]}>
                        <View style={[styles.panelCard, isDesktop && styles.panelWide]}>
                            <Text style={styles.panelTitle}>4. Comportamiento y Conversiones de Contacto</Text>
                            <Text style={styles.panelSub}>
                                Desplazamiento, acciones de contacto y páginas de entrada
                            </Text>

                            <View style={styles.behaviorGrid}>
                                <View style={styles.behaviorSubBlock}>
                                    <Text style={styles.subBlockTitle}>Profundidad de desplazamiento</Text>
                                    <HorizontalDistributionBars
                                        items={(report?.behavior?.scrollDepth || []).map((sc) => ({
                                            key: `scroll-${sc.thresholdPct}`,
                                            label:
                                                sc.thresholdPct === 90
                                                    ? 'Lectura completa (90%)'
                                                    : `Scroll ${sc.thresholdPct}%`,
                                            value: sc.events,
                                            secondaryLabel: `${sc.shareOfPageViewsPct}%`,
                                            pct: sc.shareOfPageViewsPct,
                                            accentColor: '#A78350',
                                        }))}
                                    />
                                    {(report?.behavior?.scrollDepth || []).some(
                                        (s) => s.thresholdPct === 90 && s.events > 0,
                                    ) &&
                                    (report?.behavior?.scrollDepth || []).every(
                                        (s) => s.thresholdPct === 90 || s.events === 0,
                                    ) ? (
                                        <Text style={styles.scrollExplainNote}>
                                            GA4 registró automáticamente las lecturas completas (90%). Los
                                            hitos intermedios (25%, 50%, 75%) ya quedaron activos para
                                            nuevas visitas.
                                        </Text>
                                    ) : null}
                                </View>

                                <View style={styles.behaviorSubBlock}>
                                    <Text style={styles.subBlockTitle}>Clics comerciales y redes</Text>
                                    <View style={styles.contactClicksGrid}>
                                        {[
                                            { label: 'WhatsApp', val: report?.behavior?.contactClicks.whatsapp ?? 0 },
                                            { label: 'Correo', val: report?.behavior?.contactClicks.email ?? 0 },
                                            { label: 'Teléfono', val: report?.behavior?.contactClicks.phone ?? 0 },
                                            { label: 'Redes sociales', val: report?.behavior?.contactClicks.social ?? 0 },
                                            {
                                                label: 'Formulario contacto',
                                                val: report?.behavior?.contactClicks.contactFormSubmit ?? 0,
                                            },
                                        ].map((c) => (
                                            <View key={c.label} style={styles.contactClickChip}>
                                                <Text style={styles.contactClickVal}>
                                                    {c.val.toLocaleString('es-CO')}
                                                </Text>
                                                <Text style={styles.contactClickLabel}>{c.label}</Text>
                                            </View>
                                        ))}
                                    </View>
                                </View>
                            </View>

                            <View style={styles.behaviorBottomGrid}>
                                <View style={styles.behaviorSubBlock}>
                                    <Text style={styles.subBlockTitle}>Interacciones relevantes</Text>
                                    {(report?.behavior?.relevantInteractions || []).map((ev) => (
                                        <View key={ev.eventName} style={styles.simpleListRow}>
                                            <Text style={styles.simpleListLabel}>{ev.label}</Text>
                                            <Text style={styles.simpleListVal}>
                                                {ev.count.toLocaleString('es-CO')}
                                            </Text>
                                        </View>
                                    ))}
                                </View>

                                <View style={styles.behaviorSubBlock}>
                                    <Text style={styles.subBlockTitle}>Páginas de entrada</Text>
                                    {consolidatedLandingPages.length === 0 ? (
                                        <Text style={styles.emptyTableText}>Sin páginas de entrada.</Text>
                                    ) : (
                                        consolidatedLandingPages.map((lp, idx) => (
                                            <View key={`${lp.path}-${idx}`} style={styles.simpleListRow}>
                                                <Text style={styles.simpleListLabel} numberOfLines={1}>
                                                    {lp.path}
                                                </Text>
                                                <Text style={styles.simpleListVal}>
                                                    {lp.sessions.toLocaleString('es-CO')} ses.
                                                </Text>
                                            </View>
                                        ))
                                    )}
                                </View>
                            </View>
                        </View>

                        <View style={[isDesktop && styles.panelNarrow, { gap: 16 }]}>
                            <View style={styles.panelCard}>
                                <Text style={styles.panelTitle}>5. Dispositivos</Text>
                                <Text style={styles.panelSub}>Distribución agregada por tipo de pantalla</Text>
                                <View style={{ marginTop: 14 }}>
                                    <HorizontalDistributionBars
                                        items={(report?.devices || []).map((d) => ({
                                            key: d.category,
                                            label: d.label,
                                            value: d.sessions,
                                            secondaryLabel: `${d.sharePct}% (${d.visitors} usr.)`,
                                            pct: d.sharePct,
                                            accentColor:
                                                d.category === 'mobile'
                                                    ? '#A78350'
                                                    : d.category === 'desktop'
                                                    ? '#171411'
                                                    : '#8A6A4A',
                                        }))}
                                    />
                                </View>
                            </View>

                            {/* 6. UBICACIÓN GEOGRÁFICA E IDIOMA */}
                            <View style={styles.panelCard}>
                                <Text style={styles.panelTitle}>6. Ubicación Geográfica e Idioma</Text>
                                <Text style={styles.panelSub}>
                                    Países, ciudades e idioma del navegador (datos agregados GA4)
                                </Text>

                                {(report?.geoLocations || []).length > 0 ? (
                                    <View style={{ marginTop: 12 }}>
                                        <HorizontalDistributionBars
                                            items={(report?.geoLocations || []).slice(0, 6).map((g, i) => {
                                                const label =
                                                    g.city && g.city !== '(not set)'
                                                        ? `${g.city}, ${g.country}`
                                                        : g.country;
                                                return {
                                                    key: `geo-${i}-${label}`,
                                                    label,
                                                    value: g.sessions,
                                                    secondaryLabel: `${g.sharePct}% (${g.visitors} usr.)`,
                                                    pct: g.sharePct,
                                                    accentColor: i === 0 ? '#171411' : '#A78350',
                                                };
                                            })}
                                        />
                                    </View>
                                ) : (
                                    <Text style={styles.emptyTableText}>
                                        Los países y ciudades top aparecerán aquí en cuanto se
                                        despliegue la actualización de GA4 (`web-analytics-ga4`).
                                    </Text>
                                )}

                                {(report?.languages || []).length > 0 ? (
                                    <View style={styles.langChipsRow}>
                                        {(report?.languages || []).map((lg) => (
                                            <View key={lg.label} style={styles.langChip}>
                                                <Text style={styles.langChipText}>
                                                    🌐 {lg.label}: {lg.sharePct}% ({lg.sessions} ses.)
                                                </Text>
                                            </View>
                                        ))}
                                    </View>
                                ) : null}
                            </View>
                        </View>
                    </View>

                    {/* 7. ATRIBUCIÓN DE CAMPAÑAS (EMAIL M15 & ENLACES UTM) */}
                    <View style={styles.panelCard}>
                        <View style={styles.panelHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.panelTitle}>
                                    7. Rendimiento de Campañas (Email M15 & Enlaces UTM)
                                </Text>
                                <Text style={styles.panelSub}>
                                    Visitas traídas por tus boletines de M15 (`utm_source=email_atelier`) y
                                    enlaces etiquetados de Instagram / Runway 7
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.m15CtaBtn}
                                activeOpacity={0.85}
                                onPress={() =>
                                    router.push(
                                        (roleMode === 'admin'
                                            ? '/(admin)/campaigns'
                                            : '/(designer)/campaigns') as any,
                                    )
                                }
                            >
                                <Text style={styles.m15CtaBtnText}>✉ Abrir M15 Campañas →</Text>
                            </TouchableOpacity>
                        </View>

                        {(report?.utmCampaigns || []).length === 0 ? (
                            <View style={styles.utmEmptyBox}>
                                <Text style={styles.utmEmptyText}>
                                    Aún no se registran clics con parámetros UTM en este período. Cada
                                    boletín que envíes desde M15 · Campañas & Boletines agrega
                                    automáticamente etiquetas UTM para medir aquí qué correo generó más
                                    visitas a tu web.
                                </Text>
                            </View>
                        ) : (
                            <>
                                <View style={styles.tableHeaderRow}>
                                    <Text style={[styles.tableHeaderText, { flex: 2.2 }]}>
                                        Campaña UTM
                                    </Text>
                                    <Text style={[styles.tableHeaderText, { flex: 1.2 }]}>
                                        Origen / Medio
                                    </Text>
                                    <Text style={[styles.tableHeaderText, { flex: 0.8 }]}>Ses.</Text>
                                    <Text style={[styles.tableHeaderText, { flex: 0.8 }]}>Usr.</Text>
                                    <Text style={[styles.tableHeaderText, { flex: 0.9 }]}>
                                        Interacción
                                    </Text>
                                </View>
                                {(report?.utmCampaigns || []).map((u, idx) => (
                                    <View key={`${u.campaign}-${idx}`} style={styles.tableRow}>
                                        <Text
                                            style={[styles.tablePageTitle, { flex: 2.2 }]}
                                            numberOfLines={1}
                                        >
                                            {u.campaign}
                                        </Text>
                                        <Text
                                            style={[styles.tablePagePath, { flex: 1.2 }]}
                                            numberOfLines={1}
                                        >
                                            {u.source} / {u.medium}
                                        </Text>
                                        <Text style={[styles.tableNumCell, { flex: 0.8 }]}>
                                            {u.sessions}
                                        </Text>
                                        <Text style={[styles.tableNumCell, { flex: 0.8 }]}>
                                            {u.visitors}
                                        </Text>
                                        <Text style={[styles.tableNumCell, { flex: 0.9 }]}>
                                            {u.engagementRatePct !== null
                                                ? `${u.engagementRatePct}%`
                                                : '—'}
                                        </Text>
                                    </View>
                                ))}
                            </>
                        )}
                    </View>
                </View>
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: '#F8F2E9',
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingVertical: 20,
        paddingBottom: 48,
        maxWidth: 1320,
        width: '100%',
        alignSelf: 'center',
        gap: 16,
    },
    headerCard: {
        backgroundColor: '#171411',
        borderRadius: 12,
        padding: 20,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.38)',
        gap: 14,
    },
    headerTopRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    backBtn: {
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.35)',
        borderRadius: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
    },
    backBtnText: {
        color: '#F8F2E9',
        fontSize: 12,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    rolePill: {
        backgroundColor: 'rgba(167, 131, 80, 0.18)',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.45)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    rolePillText: {
        color: '#E6D9C8',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
    },
    headerMainRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        gap: 14,
    },
    headerTitleCol: {
        flex: 1,
        minWidth: 240,
        gap: 4,
    },
    eyebrow: {
        color: '#A78350',
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.5,
    },
    title: {
        color: '#F8F2E9',
        fontSize: 28,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    subtitle: {
        color: '#E6D9C8',
        fontSize: 13,
        lineHeight: 19,
    },
    subtitleStrong: {
        color: '#A78350',
        fontWeight: '700',
    },
    headerActionGroup: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    refreshBtn: {
        borderWidth: 1,
        borderColor: '#A78350',
        borderRadius: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
        backgroundColor: 'rgba(167, 131, 80, 0.14)',
    },
    refreshBtnText: {
        color: '#F8F2E9',
        fontSize: 12,
        fontWeight: '700',
    },
    csvBtn: {
        backgroundColor: '#A78350',
        borderRadius: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
    },
    csvBtnDisabled: {
        opacity: 0.45,
    },
    csvBtnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
    },
    metaStrip: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: 'rgba(230, 217, 200, 0.16)',
    },
    metaItem: {
        color: '#E6D9C8',
        fontSize: 11,
    },
    metaLabel: {
        color: '#A78350',
        fontWeight: '700',
    },
    metaDot: {
        color: '#766B62',
        fontSize: 12,
    },
    noticeBanner: {
        backgroundColor: 'rgba(167, 131, 80, 0.2)',
        borderRadius: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    noticeBannerText: {
        color: '#F8F2E9',
        fontSize: 12,
        fontWeight: '600',
    },
    filterCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        gap: 10,
    },
    filterLabel: {
        color: '#766B62',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
    },
    filterPillsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    filterPill: {
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 7,
        backgroundColor: '#F8F2E9',
    },
    filterPillActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    filterPillText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#171411',
    },
    filterPillTextActive: {
        color: '#F8F2E9',
    },
    customRangeRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'flex-end',
        gap: 10,
        paddingTop: 6,
    },
    dateInputWrap: {
        minWidth: 150,
        gap: 4,
    },
    dateInputLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#766B62',
    },
    dateInput: {
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 6,
        paddingHorizontal: 10,
        paddingVertical: 8,
        fontSize: 12,
        color: '#171411',
        backgroundColor: '#FFFDF9',
    },
    applyRangeBtn: {
        backgroundColor: '#8A6A4A',
        borderRadius: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
    },
    applyRangeBtnText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '700',
    },
    stateCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 36,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        alignItems: 'center',
        gap: 10,
    },
    stateTitle: {
        fontSize: 18,
        fontFamily: typography.serif,
        color: '#171411',
        textAlign: 'center',
    },
    stateText: {
        fontSize: 13,
        color: '#766B62',
        textAlign: 'center',
        maxWidth: 520,
        lineHeight: 20,
    },
    pendingCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 22,
        borderWidth: 1,
        borderColor: '#A78350',
        gap: 12,
    },
    pendingHeaderRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    pendingBadge: {
        backgroundColor: 'rgba(167, 131, 80, 0.16)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    pendingBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#8A6A4A',
        letterSpacing: 0.8,
    },
    pendingPrivacyTag: {
        fontSize: 11,
        color: '#766B62',
        fontWeight: '600',
    },
    pendingTitle: {
        fontSize: 20,
        fontFamily: typography.serif,
        color: '#171411',
    },
    pendingDesc: {
        fontSize: 13,
        lineHeight: 20,
        color: '#766B62',
    },
    configChecklistBox: {
        backgroundColor: '#F8F2E9',
        borderRadius: 8,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        gap: 10,
    },
    checklistTitle: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1,
        color: '#171411',
    },
    statusGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    statusChip: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        flexDirection: 'row',
        gap: 6,
    },
    statusChipLabel: {
        fontSize: 11,
        color: '#766B62',
        fontWeight: '600',
    },
    statusChipVal: {
        fontSize: 11,
        color: '#8A6A4A',
        fontWeight: '700',
    },
    missingList: {
        gap: 4,
        paddingTop: 4,
    },
    missingItem: {
        fontSize: 12,
        color: '#171411',
        lineHeight: 18,
    },
    errorCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        padding: 20,
        borderWidth: 1,
        borderColor: '#C96E6E',
        gap: 10,
        alignItems: 'flex-start',
    },
    errorTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#171411',
    },
    errorText: {
        fontSize: 13,
        color: '#766B62',
    },
    retryBtn: {
        backgroundColor: '#171411',
        borderRadius: 6,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    retryBtnText: {
        color: '#F8F2E9',
        fontSize: 12,
        fontWeight: '700',
    },
    dashboardBody: {
        gap: 16,
    },
    sectionBlock: {
        gap: 10,
    },
    sectionHeading: {
        fontSize: 16,
        fontFamily: typography.serif,
        color: '#171411',
        fontWeight: '600',
    },
    kpiGrid: {
        flexDirection: 'column',
        gap: 12,
    },
    kpiGridTablet: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    kpiGridDesktop: {
        flexDirection: 'row',
        flexWrap: 'nowrap',
    },
    kpiCard: {
        flex: 1,
        minWidth: 200,
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        gap: 6,
    },
    kpiHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    kpiTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#766B62',
    },
    infoIconBtn: {
        width: 18,
        height: 18,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        alignItems: 'center',
        justifyContent: 'center',
    },
    infoIconText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#8A6A4A',
    },
    kpiValue: {
        fontSize: 28,
        fontFamily: typography.serif,
        fontWeight: '700',
        color: '#171411',
    },
    kpiPrevText: {
        fontSize: 11,
        color: '#766B62',
    },
    tooltipBox: {
        marginTop: 4,
        backgroundColor: '#F8F2E9',
        padding: 8,
        borderRadius: 6,
        fontSize: 11,
        color: '#171411',
        lineHeight: 16,
    },
    varBadge: {
        alignSelf: 'flex-start',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    varBadgePos: { backgroundColor: '#E6F2E8' },
    varBadgeNeg: { backgroundColor: '#F9E6E6' },
    varBadgeNeutral: { backgroundColor: '#F3ECE1' },
    varBadgeText: { fontSize: 10, fontWeight: '700' },
    varBadgeTextPos: { color: '#246B38' },
    varBadgeTextNeg: { color: '#9E3131' },
    varBadgeTextNeutral: { color: '#766B62' },
    twoColRow: {
        gap: 16,
    },
    twoColRowDesktop: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    panelCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        gap: 6,
    },
    panelWide: {
        flex: 1.6,
    },
    panelNarrow: {
        flex: 1,
    },
    panelHeader: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        marginBottom: 8,
    },
    panelTitle: {
        fontSize: 16,
        fontFamily: typography.serif,
        color: '#171411',
        fontWeight: '600',
    },
    panelSub: {
        fontSize: 12,
        color: '#766B62',
    },
    toggleGroup: {
        flexDirection: 'row',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 6,
        overflow: 'hidden',
    },
    toggleBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        backgroundColor: '#F8F2E9',
    },
    toggleBtnActive: {
        backgroundColor: '#171411',
    },
    toggleBtnText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#171411',
    },
    toggleBtnTextActive: {
        color: '#F8F2E9',
    },
    tableHeaderRow: {
        flexDirection: 'row',
        borderBottomWidth: 1,
        borderBottomColor: '#E6D9C8',
        paddingVertical: 8,
        marginTop: 8,
    },
    tableHeaderCell: {
        paddingRight: 8,
    },
    tableHeaderText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#766B62',
    },
    tableRow: {
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: '#F3ECE1',
        paddingVertical: 10,
    },
    tablePageTitle: {
        fontSize: 12,
        fontWeight: '600',
        color: '#171411',
    },
    tablePagePath: {
        fontSize: 11,
        color: '#766B62',
    },
    tableNumCell: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
    },
    emptyTableText: {
        fontSize: 12,
        color: '#766B62',
        paddingVertical: 12,
    },
    behaviorGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
        marginTop: 10,
    },
    behaviorBottomGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#F3ECE1',
    },
    behaviorSubBlock: {
        flex: 1,
        minWidth: 230,
        gap: 8,
    },
    subBlockTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#8A6A4A',
    },
    contactClicksGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    contactClickChip: {
        backgroundColor: '#F8F2E9',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        minWidth: 105,
    },
    contactClickVal: {
        fontSize: 18,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.serif,
    },
    contactClickLabel: {
        fontSize: 11,
        color: '#766B62',
    },
    simpleListRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 5,
        borderBottomWidth: 1,
        borderBottomColor: '#F8F2E9',
        gap: 8,
    },
    simpleListLabel: {
        flex: 1,
        fontSize: 12,
        color: '#171411',
    },
    simpleListVal: {
        fontSize: 12,
        fontWeight: '700',
        color: '#8A6A4A',
    },
    insightBox: {
        marginTop: 12,
        backgroundColor: '#171411',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(197, 168, 128, 0.4)',
        padding: 14,
        gap: 6,
    },
    insightHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 2,
    },
    insightEyebrow: {
        color: '#DFBD83',
        fontSize: 10.5,
        fontWeight: '800',
        letterSpacing: 1.2,
    },
    insightMiniChips: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    insightMiniChip: {
        backgroundColor: 'rgba(223, 189, 131, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.35)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },
    insightMiniChipText: { color: '#F5E7CE', fontSize: 11, fontWeight: '700' },
    insightLine: { color: '#E8DFD1', fontSize: 12.5, lineHeight: 18 },
    legalFilterPill: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#D6C3A9',
        backgroundColor: '#FAF5EE',
    },
    legalFilterPillActive: { backgroundColor: '#171411', borderColor: '#171411' },
    legalFilterText: { fontSize: 11.5, fontWeight: '700', color: '#5A4F44' },
    legalFilterTextActive: { color: '#F5E7CE' },
    scrollExplainNote: {
        fontSize: 11,
        color: '#766B62',
        lineHeight: 16,
        marginTop: 6,
        fontStyle: 'italic',
    },
    langChipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 12,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#F3ECE1',
    },
    langChip: {
        backgroundColor: '#FAF5EE',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    langChipText: { fontSize: 11.5, fontWeight: '700', color: '#4A4036' },
    m15CtaBtn: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C5A880',
        borderRadius: 999,
        paddingHorizontal: 13,
        paddingVertical: 8,
    },
    m15CtaBtnText: { color: '#F5E7CE', fontSize: 11.5, fontWeight: '700' },
    utmEmptyBox: {
        marginTop: 10,
        backgroundColor: '#FAF5EE',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 12,
    },
    utmEmptyText: { fontSize: 12, color: '#63584F', lineHeight: 18 },
});
