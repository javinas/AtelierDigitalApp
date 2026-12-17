// ==============================================================================
// ATELIER DIGITAL — M14 3.0: INFORMES PERSONALES NIVEL M07 (INTELIGENCIA FINANCIERA)
// Archivo: src/components/personalFinance/ReportsView.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../../theme/colors';
import {
    PersonalAccount,
    PersonalCategory,
    PersonalFinancePreferences,
    PersonalFinanceReportType,
    PersonalMovement,
} from '../../types/personalFinance';
import {
    addDaysToIso,
    buildPersonalMovementsCsv,
    computePeriodDelta,
    computePersonalReport,
    computePreviousDateRange,
    filterMovements,
    formatMonthTitleEs,
    formatPersonalCurrency,
    getMonthRange,
    getTodayIsoLocal,
    parseIsoDateParts,
    shiftMonthKey,
} from '../../utils/personalFinanceEngine';
import { PersonalAtelierIcon, PersonalIconBadge } from './PersonalAtelierIcon';
import {
    FuturisticAreaChart,
    FuturisticDonutChart,
    FuturisticGroupedBarChart,
    GroupedCashflowPoint,
} from './PersonalFinanceCharts';
import {
    downloadPersonalCsvWeb,
    PersonalDateField,
    pfStyles,
    usePersonalFinanceLayout,
} from './personalFinanceStyles';

interface ReportsViewProps {
    movements: PersonalMovement[];
    accounts: PersonalAccount[];
    categories: PersonalCategory[];
    preferences: PersonalFinancePreferences;
    onQuickAddMovement?: () => void;
    onOpenWorkspaceSwitcher?: () => void;
}

const REPORT_OPTIONS: { key: PersonalFinanceReportType; label: string; icon: string }[] = [
    { key: 'expenses_by_category', label: 'Gastos por categorías', icon: 'expenses' },
    { key: 'income_by_category', label: 'Categorías de ingresos', icon: 'income' },
    { key: 'expenses_by_beneficiary', label: 'Gastos por beneficiario', icon: 'fees' },
    { key: 'income_by_payer', label: 'Ingresos por pagador', icon: 'salary' },
    { key: 'expenses_vs_income', label: 'Gastos contra ingresos', icon: 'overview' },
    { key: 'monthly_expenses', label: 'Gastos mensuales', icon: 'reports' },
    { key: 'monthly_income', label: 'Ingresos mensuales', icon: 'investment' },
];

export function ReportsView({
    movements,
    accounts,
    categories,
    preferences,
    onQuickAddMovement,
    onOpenWorkspaceSwitcher,
}: ReportsViewProps) {
    const { isPhone } = usePersonalFinanceLayout();
    const todayIso = getTodayIsoLocal();
    const currentYear = todayIso.slice(0, 4);
    const initialMonth = getMonthRange(todayIso.slice(0, 7));

    const [reportType, setReportType] =
        useState<PersonalFinanceReportType>('expenses_by_category');
    const [startDate, setStartDate] = useState(initialMonth.startDate);
    const [endDate, setEndDate] = useState(initialMonth.endDate);
    const [activePreset, setActivePreset] = useState<
        'month' | 'prev_month' | '30d' | '90d' | 'year' | 'custom'
    >('month');
    const [selectedAccountId, setSelectedAccountId] = useState<string>('all');
    const [seriesChartMode, setSeriesChartMode] = useState<'grouped_bar' | 'area'>('grouped_bar');
    const [exportNote, setExportNote] = useState<string | null>(null);

    const report = useMemo(
        () =>
            computePersonalReport(
                reportType,
                movements,
                categories,
                startDate,
                endDate,
                selectedAccountId,
            ),
        [reportType, movements, categories, startDate, endDate, selectedAccountId],
    );

    const executiveMetrics = useMemo(() => {
        const prevRange = computePreviousDateRange(startDate, endDate);
        const prevReport = computePersonalReport(
            reportType,
            movements,
            categories,
            prevRange.startDate,
            prevRange.endDate,
            selectedAccountId,
        );
        const deltaSummary = computePeriodDelta(
            report.totalAmount,
            prevReport.totalAmount,
            prevRange.startDate,
            prevRange.endDate,
        );

        let spanDays = 30;
        const p1 = parseIsoDateParts(startDate);
        const p2 = parseIsoDateParts(endDate);
        if (p1 && p2) {
            const u1 = Date.UTC(p1.year, p1.month - 1, p1.day);
            const u2 = Date.UTC(p2.year, p2.month - 1, p2.day);
            spanDays = Math.max(1, Math.round((u2 - u1) / 86400000) + 1);
        }

        const avgRate =
            spanDays > 45
                ? report.totalAmount / Math.max(1, Math.round(spanDays / 30))
                : report.totalAmount / Math.max(1, spanDays);
        const avgLabel = spanDays > 45 ? 'Promedio Mensual' : 'Promedio Diario';

        const savingsRatePct =
            report.totalIncome > 0
                ? Math.round(
                      ((report.totalIncome - report.totalExpense) / report.totalIncome) * 1000,
                  ) / 10
                : null;

        const netBalance = report.totalIncome - report.totalExpense;
        const topItem = report.items[0] || null;

        // Serie mensual comparativa (Ingresos vs Gastos) para columnas pareadas y tabla
        const rangedMovs = filterMovements(movements, {
            startDate,
            endDate,
            accountId: selectedAccountId,
            excludeTransfers: true,
        });
        const monthlyMap = new Map<string, { income: number; expense: number }>();
        for (const mov of rangedMovs) {
            const mk = mov.movement_date.slice(0, 7);
            const cur = monthlyMap.get(mk) || { income: 0, expense: 0 };
            if (mov.kind === 'income') cur.income += Number(mov.amount) || 0;
            else cur.expense += Number(mov.amount) || 0;
            monthlyMap.set(mk, cur);
        }
        const monthlyCashflow: GroupedCashflowPoint[] = Array.from(monthlyMap.entries())
            .sort((a, b) => (a[0] > b[0] ? 1 : -1))
            .map(([mk, val]) => ({
                key: mk,
                label: formatMonthTitleEs(mk),
                income: val.income,
                expense: val.expense,
            }));

        return {
            deltaSummary,
            avgRate,
            avgLabel,
            savingsRatePct,
            netBalance,
            topItem,
            monthlyCashflow,
        };
    }, [reportType, movements, categories, startDate, endDate, selectedAccountId, report]);

    const maxAmount = useMemo(
        () =>
            report.items.reduce((maxVal, it) => (it.amount > maxVal ? it.amount : maxVal), 0),
        [report.items],
    );

    const handleExportFiltered = () => {
        const ranged = filterMovements(movements, {
            startDate,
            endDate,
            accountId: selectedAccountId,
            excludeTransfers: true,
        });
        const csv = buildPersonalMovementsCsv(ranged, accounts, categories, preferences);
        const ok = downloadPersonalCsvWeb(
            csv,
            `m14_informe_${reportType}_${startDate || 'inicio'}_${endDate || 'fin'}.csv`,
        );
        setExportNote(
            ok
                ? `CSV generado con ${ranged.length} movimientos entre ${startDate} y ${endDate}.`
                : 'Exportación CSV disponible en versión web.',
        );
    };

    const applyQuickRange = (preset: 'month' | 'prev_month' | '30d' | '90d' | 'year') => {
        setActivePreset(preset);
        if (preset === 'month') {
            const r = getMonthRange(todayIso.slice(0, 7));
            setStartDate(r.startDate);
            setEndDate(r.endDate);
        } else if (preset === 'prev_month') {
            const r = getMonthRange(shiftMonthKey(todayIso.slice(0, 7), -1));
            setStartDate(r.startDate);
            setEndDate(r.endDate);
        } else if (preset === '30d') {
            setStartDate(addDaysToIso(todayIso, -29));
            setEndDate(todayIso);
        } else if (preset === '90d') {
            setStartDate(addDaysToIso(todayIso, -89));
            setEndDate(todayIso);
        } else {
            setStartDate(`${currentYear}-01-01`);
            setEndDate(`${currentYear}-12-31`);
        }
    };

    const isTimeSeriesReport =
        reportType === 'monthly_expenses' ||
        reportType === 'monthly_income' ||
        reportType === 'expenses_vs_income';

    const delta = executiveMetrics.deltaSummary;
    const deltaText =
        delta.deltaPct === null
            ? 'Sin período anterior'
            : `${delta.deltaPct >= 0 ? '+' : ''}${delta.deltaPct}% vs período previo`;

    return (
        <View style={{ gap: 16 }}>
            {/* Encabezado Ejecutivo M07 Obsidian & Gold */}
            <View
                style={[
                    pfStyles.card,
                    isPhone && { padding: 14 },
                    { backgroundColor: colors.atelierBlack, borderColor: '#2D2721' },
                ]}
            >
                <View style={pfStyles.sectionHeaderRow}>
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 10,
                            flex: isPhone ? undefined : 1,
                            minWidth: 0,
                        }}
                    >
                        <PersonalIconBadge
                            icon="reports"
                            color={colors.champagneGold}
                            size={42}
                            iconSize={21}
                            radius={12}
                            darkSurface
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={pfStyles.heroEyebrow}>
                                INTELIGENCIA FINANCIERA PERSONAL · ESTILO M07
                            </Text>
                            <Text
                                style={{
                                    fontSize: isPhone ? 18 : 21,
                                    fontWeight: '700',
                                    color: colors.ivoryWarm,
                                }}
                            >
                                {report.title}
                            </Text>
                        </View>
                    </View>

                    <TouchableOpacity
                        style={[
                            pfStyles.goldBtn,
                            { flexDirection: 'row', alignItems: 'center', gap: 6 },
                        ]}
                        onPress={handleExportFiltered}
                    >
                        <PersonalAtelierIcon
                            icon="download"
                            color={colors.atelierBlack}
                            size={15}
                        />
                        <Text style={pfStyles.goldBtnText}>
                            {isPhone ? 'CSV' : 'Exportar CSV del rango'}
                        </Text>
                    </TouchableOpacity>
                </View>

                <View style={[pfStyles.kpiGrid, isPhone && { gap: 8 }]}>
                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0, padding: 11 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                            {reportType === 'expenses_vs_income' ? 'Balance Neto' : 'Total Informe'}
                        </Text>
                        <Text
                            style={[
                                pfStyles.kpiValue,
                                isPhone && { fontSize: 16 },
                                {
                                    color:
                                        report.totalAmount < 0
                                            ? '#F1A6A6'
                                            : colors.champagneGold,
                                },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(report.totalAmount, preferences.currency_code)}
                        </Text>
                        <Text style={pfStyles.kpiHint} numberOfLines={1}>
                            {deltaText}
                        </Text>
                    </View>

                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0, padding: 11 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                            {executiveMetrics.avgLabel}
                        </Text>
                        <Text
                            style={[pfStyles.kpiValue, isPhone && { fontSize: 16 }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(
                                executiveMetrics.avgRate,
                                preferences.currency_code,
                            )}
                        </Text>
                        <Text style={pfStyles.kpiHint} numberOfLines={1}>
                            Ingresos:{' '}
                            {formatPersonalCurrency(report.totalIncome, preferences.currency_code)}
                        </Text>
                    </View>

                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0, padding: 11 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                            Tasa de Ahorro
                        </Text>
                        <Text
                            style={[
                                pfStyles.kpiValue,
                                isPhone && { fontSize: 16 },
                                {
                                    color:
                                        (executiveMetrics.savingsRatePct ?? 0) >= 0
                                            ? '#9BD5A7'
                                            : '#F1A6A6',
                                },
                            ]}
                            numberOfLines={1}
                        >
                            {executiveMetrics.savingsRatePct === null
                                ? '—'
                                : `${executiveMetrics.savingsRatePct}%`}
                        </Text>
                        <Text style={pfStyles.kpiHint} numberOfLines={1}>
                            Gastos:{' '}
                            {formatPersonalCurrency(report.totalExpense, preferences.currency_code)}
                        </Text>
                    </View>

                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0, padding: 11 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                            Mayor Concentración
                        </Text>
                        <Text
                            style={[
                                pfStyles.kpiValue,
                                { fontSize: isPhone ? 13.5 : 15, color: colors.champagneGold },
                            ]}
                            numberOfLines={1}
                        >
                            {executiveMetrics.topItem ? executiveMetrics.topItem.label : 'Sin datos'}
                        </Text>
                        <Text style={pfStyles.kpiHint} numberOfLines={1}>
                            {executiveMetrics.topItem
                                ? `${executiveMetrics.topItem.percentage}% (${executiveMetrics.topItem.count} mov.)`
                                : 'Rango sin movimientos'}
                        </Text>
                    </View>
                </View>
            </View>

            {/* Controles de tipo de informe, fechas y cuenta */}
            <View style={pfStyles.card}>
                {exportNote ? (
                    <View style={pfStyles.successBanner}>
                        <Text style={pfStyles.successBannerText}>{exportNote}</Text>
                    </View>
                ) : null}

                {/* Selector de los 7 informes */}
                <ScrollView
                    horizontal={isPhone}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={
                        isPhone ? { flexDirection: 'row', gap: 8 } : pfStyles.rowWrap
                    }
                >
                    {REPORT_OPTIONS.map((opt) => {
                        const selected = reportType === opt.key;
                        return (
                            <TouchableOpacity
                                key={opt.key}
                                style={[
                                    pfStyles.chip,
                                    selected && pfStyles.chipActive,
                                    { flexDirection: 'row', alignItems: 'center', gap: 6 },
                                ]}
                                onPress={() => setReportType(opt.key)}
                            >
                                <PersonalAtelierIcon
                                    icon={opt.icon}
                                    color={selected ? colors.ivoryWarm : colors.champagneGold}
                                    size={14}
                                />
                                <Text
                                    style={[
                                        pfStyles.chipText,
                                        selected && pfStyles.chipTextActive,
                                    ]}
                                >
                                    {opt.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                {/* Fechas y filtro por cuenta */}
                <View style={pfStyles.cardSubtle}>
                    <ScrollView
                        horizontal={isPhone}
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={
                            isPhone ? { flexDirection: 'row', gap: 8 } : pfStyles.rowWrap
                        }
                    >
                        {[
                            { key: 'month' as const, label: 'Mes actual' },
                            { key: 'prev_month' as const, label: 'Mes anterior' },
                            { key: '30d' as const, label: 'Últimos 30 días' },
                            { key: '90d' as const, label: 'Últimos 90 días' },
                            { key: 'year' as const, label: `Año ${currentYear}` },
                        ].map((p) => (
                            <TouchableOpacity
                                key={p.key}
                                style={[
                                    pfStyles.chip,
                                    activePreset === p.key && pfStyles.chipActive,
                                ]}
                                onPress={() => applyQuickRange(p.key)}
                            >
                                <Text
                                    style={[
                                        pfStyles.chipText,
                                        activePreset === p.key && pfStyles.chipTextActive,
                                    ]}
                                >
                                    {p.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>

                    <View style={{ flexDirection: isPhone ? 'column' : 'row', gap: 10 }}>
                        <View style={{ flex: isPhone ? undefined : 1, minWidth: 0 }}>
                            <PersonalDateField
                                label="Fecha inicial"
                                value={startDate}
                                onChange={(v) => {
                                    setActivePreset('custom');
                                    setStartDate(v);
                                }}
                            />
                        </View>
                        <View style={{ flex: isPhone ? undefined : 1, minWidth: 0 }}>
                            <PersonalDateField
                                label="Fecha final"
                                value={endDate}
                                onChange={(v) => {
                                    setActivePreset('custom');
                                    setEndDate(v);
                                }}
                            />
                        </View>
                    </View>

                    {accounts.length > 0 ? (
                        <View style={{ gap: 6 }}>
                            <Text style={pfStyles.inputLabel}>Alcance por Cuenta / Bolsillo</Text>
                            <ScrollView
                                horizontal={isPhone}
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={
                                    isPhone ? { flexDirection: 'row', gap: 8 } : pfStyles.rowWrap
                                }
                            >
                                <TouchableOpacity
                                    style={[
                                        pfStyles.chip,
                                        selectedAccountId === 'all' && pfStyles.chipGoldActive,
                                    ]}
                                    onPress={() => setSelectedAccountId('all')}
                                >
                                    <Text
                                        style={[
                                            pfStyles.chipText,
                                            selectedAccountId === 'all' && pfStyles.chipTextActive,
                                        ]}
                                    >
                                        Todas las cuentas
                                    </Text>
                                </TouchableOpacity>
                                {accounts.map((acc) => {
                                    const selected = selectedAccountId === acc.id;
                                    return (
                                        <TouchableOpacity
                                            key={acc.id}
                                            style={[
                                                pfStyles.chip,
                                                selected && pfStyles.chipGoldActive,
                                                { flexDirection: 'row', alignItems: 'center', gap: 6 },
                                            ]}
                                            onPress={() => setSelectedAccountId(acc.id)}
                                        >
                                            <PersonalAtelierIcon
                                                icon={acc.icon || 'bank'}
                                                color={
                                                    selected
                                                        ? colors.atelierBlack
                                                        : acc.color_hex || colors.bronze
                                                }
                                                size={14}
                                            />
                                            <Text
                                                style={[
                                                    pfStyles.chipText,
                                                    selected && pfStyles.chipTextActive,
                                                ]}
                                            >
                                                {acc.name}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>
                    ) : null}
                </View>
            </View>

            {/* Resultado gráfico + tabla */}
            <View style={pfStyles.card}>
                <View style={pfStyles.sectionHeaderRow}>
                    <View>
                        <Text style={pfStyles.sectionTitle}>{report.title}</Text>
                        <Text style={pfStyles.sectionSubtitle}>{report.subtitle}</Text>
                    </View>
                    {isTimeSeriesReport && report.items.length > 0 ? (
                        <View style={pfStyles.rowWrap}>
                            <TouchableOpacity
                                style={[
                                    pfStyles.chip,
                                    seriesChartMode === 'grouped_bar' && pfStyles.chipGoldActive,
                                ]}
                                onPress={() => setSeriesChartMode('grouped_bar')}
                            >
                                <Text
                                    style={[
                                        pfStyles.chipText,
                                        seriesChartMode === 'grouped_bar' && pfStyles.chipTextActive,
                                    ]}
                                >
                                    Columnas Comparativas
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    pfStyles.chip,
                                    seriesChartMode === 'area' && pfStyles.chipGoldActive,
                                ]}
                                onPress={() => setSeriesChartMode('area')}
                            >
                                <Text
                                    style={[
                                        pfStyles.chipText,
                                        seriesChartMode === 'area' && pfStyles.chipTextActive,
                                    ]}
                                >
                                    Curva y Área
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}
                </View>

                {report.items.length === 0 ? (
                    <View style={pfStyles.emptyBox}>
                        <PersonalIconBadge
                            icon="reports"
                            color={colors.champagneGold}
                            size={48}
                            iconSize={24}
                            radius={14}
                        />
                        <Text style={pfStyles.emptyTitle}>
                            Sin movimientos en el rango seleccionado
                        </Text>
                        <Text style={pfStyles.emptyText}>
                            Registra ingresos o gastos en este período, amplía las fechas o cambia a
                            un Espacio de Pruebas con datos de ensayo para visualizar las gráficas
                            SVG interactivas.
                        </Text>
                        <View style={[pfStyles.rowWrap, { justifyContent: 'center', marginTop: 4 }]}>
                            {onQuickAddMovement ? (
                                <TouchableOpacity
                                    style={pfStyles.primaryBtn}
                                    onPress={onQuickAddMovement}
                                >
                                    <Text style={pfStyles.primaryBtnText}>
                                        + Registrar Movimiento
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                            {onOpenWorkspaceSwitcher ? (
                                <TouchableOpacity
                                    style={pfStyles.goldBtn}
                                    onPress={onOpenWorkspaceSwitcher}
                                >
                                    <Text style={pfStyles.goldBtnText}>
                                        Abrir Espacio de Pruebas
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>
                ) : (
                    <View style={{ gap: 14 }}>
                        {/* Gráfica principal estilo M07 */}
                        {isTimeSeriesReport ? (
                            seriesChartMode === 'grouped_bar' &&
                            executiveMetrics.monthlyCashflow.length > 0 ? (
                                <FuturisticGroupedBarChart
                                    title="Comparativo Mensual · Ingresos vs Gastos"
                                    series={executiveMetrics.monthlyCashflow}
                                    currencyCode={preferences.currency_code}
                                />
                            ) : (
                                <FuturisticAreaChart
                                    title={
                                        reportType === 'expenses_vs_income'
                                            ? 'Comparativo Visual · Ingresos vs Gastos'
                                            : `Curva Evolutiva · ${report.title}`
                                    }
                                    items={report.items}
                                    currencyCode={preferences.currency_code}
                                    accentColor={
                                        reportType === 'monthly_income'
                                            ? '#3D6346'
                                            : reportType === 'monthly_expenses'
                                              ? '#9E3B3B'
                                              : '#A78350'
                                    }
                                />
                            )
                        ) : (
                            <FuturisticDonutChart
                                title={`Distribución Visual · ${report.title}`}
                                centerLabel="Total"
                                centerValue={report.totalAmount}
                                items={report.items}
                                currencyCode={preferences.currency_code}
                            />
                        )}

                        {/* Gráfica de barras proporcionales con Iconos Opción A */}
                        <View style={pfStyles.cardSubtle}>
                            {report.items.map((it) => {
                                const widthPct =
                                    maxAmount > 0
                                        ? Math.max(4, Math.round((it.amount / maxAmount) * 100))
                                        : 0;
                                return (
                                    <View key={it.key} style={{ gap: 5 }}>
                                        <View
                                            style={{
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: 8,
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
                                                <PersonalIconBadge
                                                    icon={it.icon || 'reports'}
                                                    color={it.colorHex || colors.champagneGold}
                                                    size={28}
                                                    iconSize={15}
                                                    radius={8}
                                                />
                                                <Text
                                                    style={{
                                                        flex: 1,
                                                        minWidth: 0,
                                                        fontSize: 13,
                                                        fontWeight: '600',
                                                        color: colors.atelierBlack,
                                                    }}
                                                    numberOfLines={1}
                                                >
                                                    {it.label}
                                                </Text>
                                            </View>
                                            <Text
                                                style={{
                                                    flexShrink: 0,
                                                    fontSize: 13,
                                                    fontWeight: '700',
                                                    color: colors.atelierBlack,
                                                }}
                                            >
                                                {formatPersonalCurrency(
                                                    it.amount,
                                                    preferences.currency_code,
                                                )}{' '}
                                                ({it.percentage}%)
                                            </Text>
                                        </View>
                                        <View
                                            style={{
                                                height: 10,
                                                borderRadius: 999,
                                                backgroundColor: colors.surface,
                                                borderWidth: 1,
                                                borderColor: colors.border,
                                                overflow: 'hidden',
                                            }}
                                        >
                                            <View
                                                style={{
                                                    height: '100%',
                                                    width: `${widthPct}%`,
                                                    backgroundColor:
                                                        it.colorHex || colors.champagneGold,
                                                    borderRadius: 999,
                                                }}
                                            />
                                        </View>
                                    </View>
                                );
                            })}
                        </View>

                        {/* Tabla comparativa Ingresos vs Gastos mensual (para series temporales) */}
                        {isTimeSeriesReport && executiveMetrics.monthlyCashflow.length > 0 ? (
                            <View style={{ borderTopWidth: 1, borderTopColor: colors.border, gap: 6, paddingTop: 10 }}>
                                <Text style={pfStyles.inputLabel}>
                                    Desglose Mensual · Ingresos, Gastos y Balance Neto
                                </Text>
                                {executiveMetrics.monthlyCashflow.map((mRow) => {
                                    const net = mRow.income - mRow.expense;
                                    return (
                                        <View
                                            key={`mcf-${mRow.key}`}
                                            style={[
                                                pfStyles.sectionHeaderRow,
                                                {
                                                    paddingVertical: 8,
                                                    borderBottomWidth: 1,
                                                    borderBottomColor: colors.border,
                                                },
                                            ]}
                                        >
                                            <Text
                                                style={{
                                                    fontSize: 13,
                                                    fontWeight: '700',
                                                    color: colors.atelierBlack,
                                                    minWidth: 110,
                                                }}
                                            >
                                                {mRow.label}
                                            </Text>
                                            <View style={pfStyles.rowWrap}>
                                                <Text
                                                    style={{
                                                        fontSize: 12,
                                                        fontWeight: '600',
                                                        color: colors.success,
                                                    }}
                                                >
                                                    +
                                                    {formatPersonalCurrency(
                                                        mRow.income,
                                                        preferences.currency_code,
                                                    )}
                                                </Text>
                                                <Text
                                                    style={{
                                                        fontSize: 12,
                                                        fontWeight: '600',
                                                        color: colors.error,
                                                    }}
                                                >
                                                    -
                                                    {formatPersonalCurrency(
                                                        mRow.expense,
                                                        preferences.currency_code,
                                                    )}
                                                </Text>
                                                <Text
                                                    style={{
                                                        fontSize: 12.5,
                                                        fontWeight: '700',
                                                        color:
                                                            net >= 0 ? colors.success : colors.error,
                                                    }}
                                                >
                                                    Neto:{' '}
                                                    {formatPersonalCurrency(
                                                        net,
                                                        preferences.currency_code,
                                                    )}
                                                </Text>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        ) : null}

                        {/* Tabla resumen con totales */}
                        <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
                            {report.items.map((it) => (
                                <View
                                    key={`row-${it.key}`}
                                    style={[
                                        pfStyles.sectionHeaderRow,
                                        {
                                            paddingVertical: 10,
                                            borderBottomWidth: 1,
                                            borderBottomColor: colors.border,
                                        },
                                    ]}
                                >
                                    <View style={{ flex: 1 }}>
                                        <Text
                                            style={{
                                                fontSize: 13,
                                                fontWeight: '600',
                                                color: colors.atelierBlack,
                                            }}
                                        >
                                            {it.label}
                                        </Text>
                                        <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                                            {it.count} movimiento(s) · {it.percentage}%
                                        </Text>
                                    </View>
                                    <Text
                                        style={{
                                            fontSize: 14,
                                            fontWeight: '700',
                                            color: colors.atelierBlack,
                                        }}
                                    >
                                        {formatPersonalCurrency(it.amount, preferences.currency_code)}
                                    </Text>
                                </View>
                            ))}

                            <View
                                style={[
                                    pfStyles.sectionHeaderRow,
                                    { paddingTop: 12, justifyContent: 'space-between' },
                                ]}
                            >
                                <Text
                                    style={{
                                        fontSize: 14,
                                        fontWeight: '700',
                                        color: colors.atelierBlack,
                                    }}
                                >
                                    {report.type === 'expenses_vs_income'
                                        ? 'TOTAL NETO (INGRESOS − GASTOS)'
                                        : 'TOTAL DEL PERÍODO'}
                                </Text>
                                <Text
                                    style={{
                                        fontSize: 16,
                                        fontWeight: '700',
                                        color: colors.atelierBlack,
                                    }}
                                >
                                    {formatPersonalCurrency(
                                        report.totalAmount,
                                        preferences.currency_code,
                                    )}
                                </Text>
                            </View>
                        </View>
                    </View>
                )}
            </View>
        </View>
    );
}
