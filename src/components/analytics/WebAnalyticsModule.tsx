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
import type {
    AnalyticsLandingPageRow,
    AnalyticsPeriodPreset,
    AnalyticsTopPageRow,
    WebAnalyticsReportResponse,
} from '../../types/webAnalytics';
import { fetchWebAnalyticsReport } from '../../services/webAnalyticsService';
import {
    buildWebAnalyticsCsv,
    formatEngagementDuration,
    resolveAnalyticsDateRange,
} from '../../utils/webAnalyticsHelpers';
import { DualLineChart, HorizontalDistributionBars } from './WebAnalyticsCharts';
import { typography } from '../../theme/typography';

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

    const sortedTopPages: AnalyticsTopPageRow[] = useMemo(() => {
        const rows = [...(report?.topPages || [])];
        rows.sort((a, b) => {
            if (sortKey === 'title') {
                return sortDesc ? b.title.localeCompare(a.title) : a.title.localeCompare(b.title);
            }
            const diff = a[sortKey] - b[sortKey];
            return sortDesc ? -diff : diff;
        });
        return rows;
    }, [report?.topPages, sortKey, sortDesc]);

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

    const handleExportCsv = () => {
        if (!report || report.status !== 'ok') return;
        const csv = buildWebAnalyticsCsv(report);
        if (Platform.OS === 'web' && typeof document !== 'undefined') {
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `atelier-m13-analitica-${report.range.startDate}-${report.range.endDate}.csv`;
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);
            URL.revokeObjectURL(url);
            setExportNotice('Reporte CSV descargado correctamente.');
        } else {
            setExportNotice('La exportación CSV directa está disponible en la versión Web.');
        }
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
                            {roleMode === 'admin' ? 'ADMINISTRADOR · CONSULTA Y ESTADO' : 'DISEÑADORA · CONSULTA Y CSV'}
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
                            onPress={handleExportCsv}
                            style={[
                                styles.csvBtn,
                                report?.status !== 'ok' && styles.csvBtnDisabled,
                            ]}
                            activeOpacity={0.85}
                            disabled={report?.status !== 'ok'}
                        >
                            <Text style={styles.csvBtnText}>⬇ Exportar CSV</Text>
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
                        <Text style={styles.panelTitle}>3. Páginas Más Visitadas</Text>
                        <Text style={styles.panelSub}>
                            Rutas públicas de la landing comercial ordenables por métrica
                        </Text>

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
                                            label: `Scroll ${sc.thresholdPct}%`,
                                            value: sc.events,
                                            secondaryLabel: `${sc.shareOfPageViewsPct}%`,
                                            pct: sc.shareOfPageViewsPct,
                                            accentColor: '#A78350',
                                        }))}
                                    />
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

                        <View style={[styles.panelCard, isDesktop && styles.panelNarrow]}>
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
});
