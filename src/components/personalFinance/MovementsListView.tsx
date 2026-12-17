// ==============================================================================
// ATELIER DIGITAL — M14 3.0: LISTADO Y TABLERO DE GASTOS E INGRESOS
// Archivo: src/components/personalFinance/MovementsListView.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { colors } from '../../theme/colors';
import {
    PersonalAccount,
    PersonalCategory,
    PersonalFinancePreferences,
    PersonalMovement,
    PersonalMovementKind,
} from '../../types/personalFinance';
import {
    addDaysToIso,
    buildPersonalMovementsCsv,
    computePeriodDelta,
    computePreviousDateRange,
    filterMovements,
    formatPersonalCurrency,
    formatPersonalDate,
    getMonthRange,
    getTodayIsoLocal,
    parseIsoDateParts,
    shiftMonthKey,
} from '../../utils/personalFinanceEngine';
import { PersonalAtelierIcon, PersonalIconBadge } from './PersonalAtelierIcon';
import {
    downloadPersonalCsvWeb,
    PersonalDateField,
    pfStyles,
    usePersonalFinanceLayout,
} from './personalFinanceStyles';

interface MovementsListViewProps {
    kind: PersonalMovementKind;
    movements: PersonalMovement[];
    accounts: PersonalAccount[];
    categories: PersonalCategory[];
    preferences: PersonalFinancePreferences;
    onAddNew: () => void;
    onEdit: (movement: PersonalMovement) => void;
    onDelete: (id: string) => Promise<void>;
    onOpenWorkspaceSwitcher?: () => void;
}

const SEGMENT_FALLBACK_COLORS = ['#A78350', '#3D6346', '#2F528F', '#9E3B3B', '#7D5A68'];

export function MovementsListView({
    kind,
    movements,
    accounts,
    categories,
    preferences,
    onAddNew,
    onEdit,
    onDelete,
    onOpenWorkspaceSwitcher,
}: MovementsListViewProps) {
    const { isPhone } = usePersonalFinanceLayout();
    const isExpense = kind === 'expense';
    const todayIso = getTodayIsoLocal();
    const initialMonth = getMonthRange(todayIso.slice(0, 7));

    const [startDate, setStartDate] = useState(initialMonth.startDate);
    const [endDate, setEndDate] = useState(initialMonth.endDate);
    const [activePreset, setActivePreset] = useState<'month' | 'prev_month' | '7d' | 'year' | 'all' | 'custom'>('month');
    const [categoryId, setCategoryId] = useState<string>('all');
    const [accountIdFilter, setAccountIdFilter] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [groupBy, setGroupBy] = useState<'date' | 'category'>('date');
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

    const accountsMap = useMemo(() => {
        const m = new Map<string, PersonalAccount>();
        for (const a of accounts) m.set(a.id, a);
        return m;
    }, [accounts]);

    const categoriesOfKind = useMemo(
        () => categories.filter((c) => c.kind === kind),
        [categories, kind],
    );

    const categoriesMap = useMemo(() => {
        const m = new Map<string, PersonalCategory>();
        for (const c of categoriesOfKind) m.set(c.id, c);
        return m;
    }, [categoriesOfKind]);

    const categoryNamesMap = useMemo(() => {
        const m = new Map<string, string>();
        for (const c of categoriesOfKind) m.set(c.id, c.name);
        return m;
    }, [categoriesOfKind]);

    const filteredMovements = useMemo(
        () =>
            filterMovements(
                movements,
                {
                    kind,
                    startDate: startDate || undefined,
                    endDate: endDate || undefined,
                    categoryId,
                    accountId: accountIdFilter,
                    searchQuery,
                    excludeTransfers: true,
                },
                categoryNamesMap,
            ),
        [
            movements,
            kind,
            startDate,
            endDate,
            categoryId,
            accountIdFilter,
            searchQuery,
            categoryNamesMap,
        ],
    );

    const filteredTotal = useMemo(
        () => filteredMovements.reduce((acc, m) => acc + (Number(m.amount) || 0), 0),
        [filteredMovements],
    );

    const kpiMetrics = useMemo(() => {
        // Comparativo frente al período anterior equivalente cuando hay rango fechado
        let deltaSummary = computePeriodDelta(filteredTotal, 0);
        let hasPrevPeriod = false;
        let spanDays = 30;

        if (startDate && endDate) {
            const p1 = parseIsoDateParts(startDate);
            const p2 = parseIsoDateParts(endDate);
            if (p1 && p2) {
                const u1 = Date.UTC(p1.year, p1.month - 1, p1.day);
                const u2 = Date.UTC(p2.year, p2.month - 1, p2.day);
                spanDays = Math.max(1, Math.round((u2 - u1) / 86400000) + 1);
            }
            const prevRange = computePreviousDateRange(startDate, endDate);
            const prevMovements = filterMovements(
                movements,
                {
                    kind,
                    startDate: prevRange.startDate,
                    endDate: prevRange.endDate,
                    categoryId,
                    accountId: accountIdFilter,
                    searchQuery,
                    excludeTransfers: true,
                },
                categoryNamesMap,
            );
            const prevTotal = prevMovements.reduce((acc, m) => acc + (Number(m.amount) || 0), 0);
            deltaSummary = computePeriodDelta(
                filteredTotal,
                prevTotal,
                prevRange.startDate,
                prevRange.endDate,
            );
            hasPrevPeriod = true;
        } else {
            const uniqueDates = new Set(filteredMovements.map((m) => m.movement_date));
            spanDays = Math.max(1, uniqueDates.size);
        }

        const dailyAverage = filteredTotal / Math.max(1, spanDays);
        const ticketAvg =
            filteredMovements.length > 0 ? filteredTotal / filteredMovements.length : 0;

        // Distribución por categoría (sin importar groupBy)
        const byCat = new Map<
            string,
            { label: string; icon: string; colorHex: string; total: number; count: number }
        >();
        for (const m of filteredMovements) {
            const cat = m.category_id ? categoriesMap.get(m.category_id) : undefined;
            const key = cat ? cat.id : '__sin_categoria__';
            const cur = byCat.get(key) || {
                label: cat ? cat.name : 'Sin categoría',
                icon: cat ? cat.icon : 'other',
                colorHex: cat ? cat.color_hex : '#766B62',
                total: 0,
                count: 0,
            };
            cur.total += Number(m.amount) || 0;
            cur.count += 1;
            byCat.set(key, cur);
        }

        const sortedCategories = Array.from(byCat.entries())
            .map(([key, val], idx) => ({
                key,
                ...val,
                colorHex: val.colorHex || SEGMENT_FALLBACK_COLORS[idx % SEGMENT_FALLBACK_COLORS.length],
                pct: filteredTotal > 0 ? Math.round((val.total / filteredTotal) * 1000) / 10 : 0,
            }))
            .sort((a, b) => b.total - a.total);

        const topCategory = sortedCategories[0] || null;

        return {
            hasPrevPeriod,
            deltaSummary,
            dailyAverage,
            ticketAvg,
            topCategory,
            sortedCategories,
        };
    }, [
        filteredMovements,
        filteredTotal,
        startDate,
        endDate,
        movements,
        kind,
        categoryId,
        accountIdFilter,
        searchQuery,
        categoryNamesMap,
        categoriesMap,
    ]);

    const groupedByDate = useMemo(() => {
        const groups = new Map<string, { items: PersonalMovement[]; total: number }>();
        for (const m of filteredMovements) {
            const g = groups.get(m.movement_date) || { items: [], total: 0 };
            g.items.push(m);
            g.total += Number(m.amount) || 0;
            groups.set(m.movement_date, g);
        }
        return Array.from(groups.entries());
    }, [filteredMovements]);

    const groupedByCategory = useMemo(() => {
        const groups = new Map<
            string,
            { label: string; icon: string; colorHex: string; items: PersonalMovement[]; total: number }
        >();
        for (const m of filteredMovements) {
            const cat = m.category_id ? categoriesMap.get(m.category_id) : undefined;
            const key = cat ? cat.id : '__sin_categoria__';
            const g = groups.get(key) || {
                label: cat ? cat.name : 'Sin categoría',
                icon: cat ? cat.icon : 'other',
                colorHex: cat ? cat.color_hex : '#766B62',
                items: [],
                total: 0,
            };
            g.items.push(m);
            g.total += Number(m.amount) || 0;
            groups.set(key, g);
        }
        return Array.from(groups.entries()).sort((a, b) => b[1].total - a[1].total);
    }, [filteredMovements, categoriesMap]);

    const applyRangePreset = (preset: 'month' | 'prev_month' | '7d' | 'year' | 'all') => {
        setActivePreset(preset);
        if (preset === 'month') {
            const r = getMonthRange(todayIso.slice(0, 7));
            setStartDate(r.startDate);
            setEndDate(r.endDate);
        } else if (preset === 'prev_month') {
            const r = getMonthRange(shiftMonthKey(todayIso.slice(0, 7), -1));
            setStartDate(r.startDate);
            setEndDate(r.endDate);
        } else if (preset === '7d') {
            setStartDate(addDaysToIso(todayIso, -6));
            setEndDate(todayIso);
        } else if (preset === 'year') {
            const y = todayIso.slice(0, 4);
            setStartDate(`${y}-01-01`);
            setEndDate(`${y}-12-31`);
        } else {
            setStartDate('');
            setEndDate('');
        }
    };

    const handleExportCsv = () => {
        const csv = buildPersonalMovementsCsv(
            filteredMovements,
            accounts,
            categories,
            preferences,
        );
        const prefix = isExpense ? 'gastos' : 'ingresos';
        const ok = downloadPersonalCsvWeb(csv, `m14_${prefix}_${todayIso}.csv`);
        setFeedbackMsg(
            ok
                ? `Exportados ${filteredMovements.length} registros a CSV con los filtros actuales.`
                : 'La exportación CSV directa está disponible desde la versión web.',
        );
    };

    const handleConfirmDelete = async (id: string) => {
        try {
            setDeleting(true);
            await onDelete(id);
            setConfirmDeleteId(null);
            setFeedbackMsg('Movimiento eliminado y saldos actualizados.');
        } finally {
            setDeleting(false);
        }
    };

    const renderMovementRow = (mov: PersonalMovement) => {
        const cat = mov.category_id ? categoriesMap.get(mov.category_id) : undefined;
        const acc = accountsMap.get(mov.account_id);
        const isConfirming = confirmDeleteId === mov.id;
        const iconColor = cat?.color_hex || (isExpense ? colors.error : colors.success);

        return (
            <View
                key={mov.id}
                style={{
                    paddingVertical: 11,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                    gap: 8,
                }}
            >
                {isPhone ? (
                    <View style={{ gap: 6 }}>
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
                                    gap: 9,
                                }}
                            >
                                <PersonalIconBadge
                                    icon={cat ? cat.icon : isExpense ? 'expenses' : 'income'}
                                    color={iconColor}
                                    size={34}
                                    iconSize={17}
                                    radius={10}
                                />
                                <View style={{ flex: 1, minWidth: 0 }}>
                                    <Text
                                        style={{
                                            fontSize: 13.5,
                                            fontWeight: '700',
                                            color: colors.atelierBlack,
                                        }}
                                        numberOfLines={1}
                                    >
                                        {cat ? cat.name : 'Sin categoría'}
                                        {mov.contact_name ? ` · ${mov.contact_name}` : ''}
                                    </Text>
                                    {mov.notes ? (
                                        <Text
                                            style={{ fontSize: 11, color: colors.textMuted }}
                                            numberOfLines={1}
                                        >
                                            “{mov.notes}”
                                        </Text>
                                    ) : null}
                                </View>
                            </View>
                            <Text
                                style={{
                                    flexShrink: 0,
                                    fontSize: 14.5,
                                    fontWeight: '700',
                                    color: isExpense ? colors.error : colors.success,
                                }}
                            >
                                {isExpense ? '-' : '+'}
                                {formatPersonalCurrency(mov.amount, preferences.currency_code)}
                            </Text>
                        </View>

                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                            }}
                        >
                            <Text
                                style={{
                                    flex: 1,
                                    minWidth: 0,
                                    fontSize: 11.5,
                                    color: colors.textSecondary,
                                }}
                                numberOfLines={1}
                            >
                                {formatPersonalDate(mov.movement_date, preferences.date_format)} ·{' '}
                                {acc?.name || 'Cuenta'}
                                {mov.recurrence_id ? ' · Auto' : ''}
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 6, flexShrink: 0 }}>
                                <TouchableOpacity
                                    style={[
                                        pfStyles.secondaryBtn,
                                        { paddingHorizontal: 10, minHeight: 30 },
                                    ]}
                                    onPress={() => onEdit(mov)}
                                >
                                    <Text style={[pfStyles.secondaryBtnText, { fontSize: 11.5 }]}>
                                        Editar
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[
                                        pfStyles.dangerBtn,
                                        { paddingHorizontal: 10, minHeight: 30 },
                                    ]}
                                    onPress={() =>
                                        setConfirmDeleteId(isConfirming ? null : mov.id)
                                    }
                                >
                                    <Text style={[pfStyles.dangerBtnText, { fontSize: 11.5 }]}>
                                        Borrar
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                ) : (
                    <View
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
                                gap: 10,
                            }}
                        >
                            <PersonalIconBadge
                                icon={cat ? cat.icon : isExpense ? 'expenses' : 'income'}
                                color={iconColor}
                                size={38}
                                iconSize={19}
                                radius={11}
                            />
                            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                                <Text
                                    style={{
                                        fontSize: 14,
                                        fontWeight: '700',
                                        color: colors.atelierBlack,
                                    }}
                                    numberOfLines={1}
                                >
                                    {cat ? cat.name : 'Sin categoría'}
                                    {mov.contact_name ? ` · ${mov.contact_name}` : ''}
                                </Text>
                                <Text
                                    style={{ fontSize: 12, color: colors.textSecondary }}
                                    numberOfLines={2}
                                >
                                    {formatPersonalDate(mov.movement_date, preferences.date_format)} ·{' '}
                                    {acc?.name || 'Cuenta'}
                                    {mov.recurrence_id ? ' · Automático' : ''}
                                    {mov.notes ? ` · “${mov.notes}”` : ''}
                                </Text>
                            </View>
                        </View>

                        <View
                            style={{
                                alignItems: 'flex-end',
                                flexShrink: 0,
                                gap: 6,
                            }}
                        >
                            <Text
                                style={{
                                    fontSize: 15,
                                    fontWeight: '700',
                                    color: isExpense ? colors.error : colors.success,
                                }}
                            >
                                {isExpense ? '-' : '+'}
                                {formatPersonalCurrency(mov.amount, preferences.currency_code)}
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 6 }}>
                                <TouchableOpacity
                                    style={[
                                        pfStyles.secondaryBtn,
                                        { paddingHorizontal: 10, minHeight: 32 },
                                    ]}
                                    onPress={() => onEdit(mov)}
                                >
                                    <Text style={pfStyles.secondaryBtnText}>Editar</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[
                                        pfStyles.dangerBtn,
                                        { paddingHorizontal: 10, minHeight: 32 },
                                    ]}
                                    onPress={() =>
                                        setConfirmDeleteId(isConfirming ? null : mov.id)
                                    }
                                >
                                    <Text style={pfStyles.dangerBtnText}>Eliminar</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                )}

                {isConfirming ? (
                    <View style={[pfStyles.errorBanner, pfStyles.sectionHeaderRow]}>
                        <Text style={[pfStyles.errorBannerText, { flex: 1 }]}>
                            ¿Confirmas eliminar este {isExpense ? 'gasto' : 'ingreso'}? Se
                            recalculará el saldo de {acc?.name || 'la cuenta'}.
                        </Text>
                        <View style={pfStyles.rowWrap}>
                            <TouchableOpacity
                                style={pfStyles.secondaryBtn}
                                onPress={() => setConfirmDeleteId(null)}
                            >
                                <Text style={pfStyles.secondaryBtnText}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[pfStyles.primaryBtn, { backgroundColor: colors.error }]}
                                disabled={deleting}
                                onPress={() => handleConfirmDelete(mov.id)}
                            >
                                <Text style={pfStyles.primaryBtnText}>
                                    {deleting ? 'Eliminando...' : 'Sí, eliminar'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : null}
            </View>
        );
    };

    const delta = kpiMetrics.deltaSummary;
    const deltaLabel =
        delta.deltaPct === null
            ? 'Sin período previo'
            : `${delta.deltaPct >= 0 ? '+' : ''}${delta.deltaPct}% vs período previo`;

    return (
        <View style={{ gap: 14 }}>
            {/* Tablero Ejecutivo Superior (Obsidian & Gold) */}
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
                            icon={isExpense ? 'expenses' : 'income'}
                            color={isExpense ? '#C8B5A2' : '#DFBD83'}
                            size={42}
                            iconSize={21}
                            radius={12}
                            darkSurface
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={pfStyles.heroEyebrow}>
                                {isExpense
                                    ? 'CONTROL DE SALIDAS PERSONALES'
                                    : 'CONTROL DE ENTRADAS PERSONALES'}
                            </Text>
                            <Text
                                style={{
                                    fontSize: isPhone ? 18 : 21,
                                    fontWeight: '700',
                                    color: colors.ivoryWarm,
                                }}
                            >
                                {isExpense ? 'Gastos Personales' : 'Ingresos Personales'}
                            </Text>
                        </View>
                    </View>

                    <View style={[pfStyles.rowWrap, isPhone && { width: '100%' }]}>
                        <TouchableOpacity
                            style={[
                                pfStyles.secondaryBtn,
                                {
                                    backgroundColor: '#26201B',
                                    borderColor: '#4A3D31',
                                    minHeight: 40,
                                },
                            ]}
                            onPress={handleExportCsv}
                            disabled={filteredMovements.length === 0}
                        >
                            <Text style={[pfStyles.secondaryBtnText, { color: colors.ivoryWarm }]}>
                                {isPhone ? 'CSV' : 'Exportar CSV'}
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                isExpense ? pfStyles.quickExpenseBtn : pfStyles.quickIncomeBtn,
                                isPhone && { flex: 1 },
                                {
                                    minHeight: 40,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                },
                            ]}
                            onPress={onAddNew}
                        >
                            <Text
                                style={
                                    isExpense
                                        ? pfStyles.quickExpenseBtnText
                                        : pfStyles.quickIncomeBtnText
                                }
                            >
                                {isExpense ? '+ Registrar Gasto' : '+ Registrar Ingreso'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Franja de 4 KPIs */}
                <View style={[pfStyles.kpiGrid, isPhone && { gap: 8 }]}>
                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0, padding: 11 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                            Total del Período
                        </Text>
                        <Text
                            style={[
                                pfStyles.kpiValue,
                                isPhone && { fontSize: 16 },
                                { color: isExpense ? '#D7B49E' : '#DFBD83' },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(filteredTotal, preferences.currency_code)}
                        </Text>
                        <Text
                            style={[
                                pfStyles.kpiHint,
                                {
                                    color: kpiMetrics.hasPrevPeriod ? '#DFBD83' : '#A69A8E',
                                },
                            ]}
                            numberOfLines={1}
                        >
                            {kpiMetrics.hasPrevPeriod ? deltaLabel : 'Rango completo'}
                        </Text>
                    </View>

                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0, padding: 11 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                            Promedio Diario
                        </Text>
                        <Text
                            style={[pfStyles.kpiValue, isPhone && { fontSize: 16 }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(
                                kpiMetrics.dailyAverage,
                                preferences.currency_code,
                            )}
                        </Text>
                        <Text style={pfStyles.kpiHint} numberOfLines={1}>
                            Ritmo medio por día
                        </Text>
                    </View>

                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0, padding: 11 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                            Movimientos
                        </Text>
                        <Text style={[pfStyles.kpiValue, isPhone && { fontSize: 16 }]}>
                            {filteredMovements.length}
                        </Text>
                        <Text style={pfStyles.kpiHint} numberOfLines={1}>
                            Ticket:{' '}
                            {formatPersonalCurrency(kpiMetrics.ticketAvg, preferences.currency_code)}
                        </Text>
                    </View>

                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0, padding: 11 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                            Categoría Principal
                        </Text>
                        {kpiMetrics.topCategory ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                                <PersonalAtelierIcon
                                    icon={kpiMetrics.topCategory.icon}
                                    color={kpiMetrics.topCategory.colorHex || colors.champagneGold}
                                    size={15}
                                />
                                <Text
                                    style={{
                                        flex: 1,
                                        minWidth: 0,
                                        fontSize: 13.5,
                                        fontWeight: '700',
                                        color: colors.champagneGold,
                                    }}
                                    numberOfLines={1}
                                >
                                    {kpiMetrics.topCategory.label}
                                </Text>
                            </View>
                        ) : (
                            <Text style={{ fontSize: 14, fontWeight: '700', color: '#8C7F73' }}>
                                Sin datos
                            </Text>
                        )}
                        <Text style={pfStyles.kpiHint} numberOfLines={1}>
                            {kpiMetrics.topCategory
                                ? `${kpiMetrics.topCategory.pct}% del total`
                                : 'Registra un movimiento'}
                        </Text>
                    </View>
                </View>

                {/* Barra segmentada de participación por categoría */}
                {kpiMetrics.sortedCategories.length > 0 ? (
                    <View
                        style={{
                            backgroundColor: '#221D18',
                            borderRadius: 12,
                            padding: 12,
                            borderWidth: 1,
                            borderColor: '#362F28',
                            gap: 8,
                        }}
                    >
                        <View
                            style={{
                                height: 10,
                                borderRadius: 999,
                                backgroundColor: '#171411',
                                overflow: 'hidden',
                                flexDirection: 'row',
                            }}
                        >
                            {kpiMetrics.sortedCategories.slice(0, 5).map((catItem) => (
                                <View
                                    key={catItem.key}
                                    style={{
                                        width: `${Math.max(3, catItem.pct)}%`,
                                        height: '100%',
                                        backgroundColor: catItem.colorHex,
                                    }}
                                />
                            ))}
                        </View>
                        <View style={pfStyles.rowWrap}>
                            {kpiMetrics.sortedCategories.slice(0, 4).map((catItem) => (
                                <View
                                    key={`leg-${catItem.key}`}
                                    style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                                >
                                    <View
                                        style={{
                                            width: 8,
                                            height: 8,
                                            borderRadius: 999,
                                            backgroundColor: catItem.colorHex,
                                        }}
                                    />
                                    <Text style={{ fontSize: 11, color: '#CFC5B8' }}>
                                        {catItem.label} ({catItem.pct}%)
                                    </Text>
                                </View>
                            ))}
                        </View>
                    </View>
                ) : null}
            </View>

            {/* Tarjeta de Filtros Avanzados */}
            <View style={pfStyles.card}>
                {feedbackMsg ? (
                    <View style={pfStyles.successBanner}>
                        <Text style={pfStyles.successBannerText}>{feedbackMsg}</Text>
                    </View>
                ) : null}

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
                            { key: '7d' as const, label: 'Últimos 7 días' },
                            { key: 'year' as const, label: 'Año actual' },
                            { key: 'all' as const, label: 'Todo el historial' },
                        ].map((p) => (
                            <TouchableOpacity
                                key={p.key}
                                style={[
                                    pfStyles.chip,
                                    activePreset === p.key && pfStyles.chipActive,
                                ]}
                                onPress={() => applyRangePreset(p.key)}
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

                    <View style={isPhone ? { gap: 10 } : pfStyles.rowWrap}>
                        <View
                            style={{
                                flexDirection: isPhone ? 'column' : 'row',
                                gap: 10,
                                flex: isPhone ? undefined : 2,
                                minWidth: isPhone ? undefined : 280,
                            }}
                        >
                            <View style={{ flex: 1, minWidth: 0 }}>
                                <PersonalDateField
                                    label="Desde"
                                    value={startDate}
                                    onChange={(val) => {
                                        setActivePreset('custom');
                                        setStartDate(val);
                                    }}
                                />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                                <PersonalDateField
                                    label="Hasta"
                                    value={endDate}
                                    onChange={(val) => {
                                        setActivePreset('custom');
                                        setEndDate(val);
                                    }}
                                />
                            </View>
                        </View>
                        <View
                            style={[
                                pfStyles.fieldBlock,
                                isPhone ? { width: '100%' } : { flex: 1.3, minWidth: 180 },
                            ]}
                        >
                            <Text style={pfStyles.inputLabel}>Buscar</Text>
                            <TextInput
                                style={pfStyles.input}
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                                placeholder={
                                    isExpense
                                        ? 'Beneficiario, nota o categoría...'
                                        : 'Pagador, nota o categoría...'
                                }
                                placeholderTextColor={colors.textMuted}
                            />
                        </View>
                    </View>

                    {/* Filtro por Cuenta o Bolsillo */}
                    {accounts.length > 0 ? (
                        <View style={{ gap: 6 }}>
                            <Text style={pfStyles.inputLabel}>Filtrar por Cuenta / Bolsillo</Text>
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
                                        accountIdFilter === 'all' && pfStyles.chipGoldActive,
                                    ]}
                                    onPress={() => setAccountIdFilter('all')}
                                >
                                    <Text
                                        style={[
                                            pfStyles.chipText,
                                            accountIdFilter === 'all' && pfStyles.chipTextActive,
                                        ]}
                                    >
                                        Todas las cuentas
                                    </Text>
                                </TouchableOpacity>
                                {accounts.map((acc) => {
                                    const selected = accountIdFilter === acc.id;
                                    return (
                                        <TouchableOpacity
                                            key={acc.id}
                                            style={[
                                                pfStyles.chip,
                                                selected && pfStyles.chipGoldActive,
                                                { flexDirection: 'row', alignItems: 'center', gap: 6 },
                                            ]}
                                            onPress={() => setAccountIdFilter(acc.id)}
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

                    {/* Filtro por categoría */}
                    <ScrollView
                        horizontal={isPhone}
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={
                            isPhone ? { flexDirection: 'row', gap: 8 } : pfStyles.rowWrap
                        }
                    >
                        <TouchableOpacity
                            style={[pfStyles.chip, categoryId === 'all' && pfStyles.chipActive]}
                            onPress={() => setCategoryId('all')}
                        >
                            <Text
                                style={[
                                    pfStyles.chipText,
                                    categoryId === 'all' && pfStyles.chipTextActive,
                                ]}
                            >
                                Todas las categorías
                            </Text>
                        </TouchableOpacity>
                        {categoriesOfKind.map((cat) => {
                            const selected = categoryId === cat.id;
                            return (
                                <TouchableOpacity
                                    key={cat.id}
                                    style={[
                                        pfStyles.chip,
                                        selected && pfStyles.chipActive,
                                        { flexDirection: 'row', alignItems: 'center', gap: 6 },
                                    ]}
                                    onPress={() => setCategoryId(cat.id)}
                                >
                                    <PersonalAtelierIcon
                                        icon={cat.icon}
                                        color={selected ? colors.ivoryWarm : cat.color_hex || colors.bronze}
                                        size={14}
                                    />
                                    <Text
                                        style={[
                                            pfStyles.chipText,
                                            selected && pfStyles.chipTextActive,
                                        ]}
                                    >
                                        {cat.name}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>

                    {/* Consulta por fecha o por categoría */}
                    <View style={pfStyles.rowWrap}>
                        <Text style={pfStyles.inputLabel}>Agrupar consulta:</Text>
                        <TouchableOpacity
                            style={[pfStyles.chip, groupBy === 'date' && pfStyles.chipGoldActive]}
                            onPress={() => setGroupBy('date')}
                        >
                            <Text
                                style={[
                                    pfStyles.chipText,
                                    groupBy === 'date' && pfStyles.chipTextActive,
                                ]}
                            >
                                Por fecha
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[pfStyles.chip, groupBy === 'category' && pfStyles.chipGoldActive]}
                            onPress={() => setGroupBy('category')}
                        >
                            <Text
                                style={[
                                    pfStyles.chipText,
                                    groupBy === 'category' && pfStyles.chipTextActive,
                                ]}
                            >
                                Por categoría
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <Text style={{ fontSize: 11.5, color: colors.textMuted }}>
                    Los traslados entre tus propias cuentas o bolsillos no alteran estos totales y se
                    consultan en el extracto de Cuenta.
                </Text>
            </View>

            {/* Listado agrupado */}
            {filteredMovements.length === 0 ? (
                <View style={pfStyles.emptyBox}>
                    <PersonalIconBadge
                        icon={isExpense ? 'expenses' : 'income'}
                        color={colors.champagneGold}
                        size={48}
                        iconSize={24}
                        radius={14}
                    />
                    <Text style={pfStyles.emptyTitle}>
                        No hay {isExpense ? 'gastos' : 'ingresos'} con estos filtros
                    </Text>
                    <Text style={pfStyles.emptyText}>
                        Registra tu primer movimiento con el botón superior, ajusta el rango de
                        fechas o cambia a un Espacio de Pruebas para simular operaciones sin afectar
                        tus datos reales.
                    </Text>
                    <View style={[pfStyles.rowWrap, { justifyContent: 'center', marginTop: 4 }]}>
                        <TouchableOpacity
                            style={
                                isExpense ? pfStyles.quickExpenseBtn : pfStyles.quickIncomeBtn
                            }
                            onPress={onAddNew}
                        >
                            <Text
                                style={
                                    isExpense
                                        ? pfStyles.quickExpenseBtnText
                                        : pfStyles.quickIncomeBtnText
                                }
                            >
                                {isExpense ? '+ Registrar Gasto' : '+ Registrar Ingreso'}
                            </Text>
                        </TouchableOpacity>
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
            ) : groupBy === 'date' ? (
                groupedByDate.map(([dateIso, group]) => (
                    <View key={dateIso} style={pfStyles.card}>
                        <View style={pfStyles.sectionHeaderRow}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <PersonalIconBadge
                                    icon="calendar"
                                    color={colors.champagneGold}
                                    size={30}
                                    iconSize={16}
                                    radius={9}
                                />
                                <Text
                                    style={{
                                        fontSize: 14,
                                        fontWeight: '700',
                                        color: colors.atelierBlack,
                                    }}
                                >
                                    {formatPersonalDate(dateIso, preferences.date_format)}
                                </Text>
                            </View>
                            <Text
                                style={{
                                    fontSize: 14,
                                    fontWeight: '700',
                                    color: isExpense ? colors.error : colors.success,
                                }}
                            >
                                {formatPersonalCurrency(group.total, preferences.currency_code)}
                            </Text>
                        </View>
                        {group.items.map(renderMovementRow)}
                    </View>
                ))
            ) : (
                groupedByCategory.map(([key, group]) => (
                    <View key={key} style={pfStyles.card}>
                        <View style={pfStyles.sectionHeaderRow}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <PersonalIconBadge
                                    icon={group.icon}
                                    color={group.colorHex || colors.champagneGold}
                                    size={30}
                                    iconSize={16}
                                    radius={9}
                                />
                                <Text
                                    style={{
                                        fontSize: 14,
                                        fontWeight: '700',
                                        color: colors.atelierBlack,
                                    }}
                                >
                                    {group.label} ({group.items.length})
                                </Text>
                            </View>
                            <Text
                                style={{
                                    fontSize: 14,
                                    fontWeight: '700',
                                    color: isExpense ? colors.error : colors.success,
                                }}
                            >
                                {formatPersonalCurrency(group.total, preferences.currency_code)}
                            </Text>
                        </View>
                        {group.items.map(renderMovementRow)}
                    </View>
                ))
            )}
        </View>
    );
}
