// ==============================================================================
// ATELIER DIGITAL — M14: VISIÓN DE CONJUNTO Y PRESUPUESTO BÁSICO
// Archivo: src/components/personalFinance/OverviewAndBudgetsView.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { colors } from '../../theme/colors';
import {
    PersonalAccount,
    PersonalBudget,
    PersonalCategory,
    PersonalCurrencyCode,
    PersonalMovement,
    SavePersonalBudgetDTO,
} from '../../types/personalFinance';
import {
    computeAccountBalances,
    computeBudgetProgress,
    computeOverviewSnapshot,
    formatMonthTitleEs,
    formatPersonalCurrency,
    getMonthRange,
    getTodayIsoLocal,
    parseIsoDateParts,
    shiftMonthKey,
} from '../../utils/personalFinanceEngine';
import { PersonalAmountField } from './PersonalAmountCalculatorModal';
import { PersonalAtelierIcon, PersonalIconBadge } from './PersonalAtelierIcon';
import {
    FuturisticAreaChart,
    RadialBudgetGauge,
} from './PersonalFinanceCharts';
import { pfStyles, usePersonalFinanceLayout } from './personalFinanceStyles';

interface OverviewSectionProps {
    accounts: PersonalAccount[];
    movements: PersonalMovement[];
    currencyCode: PersonalCurrencyCode;
    onNavigateAccounts: () => void;
}

export function OverviewSection({
    accounts,
    movements,
    currencyCode,
    onNavigateAccounts,
}: OverviewSectionProps) {
    const { isPhone } = usePersonalFinanceLayout();
    const todayIso = getTodayIsoLocal();
    const snapshot = useMemo(
        () => computeOverviewSnapshot(accounts, movements, todayIso),
        [accounts, movements, todayIso],
    );
    const { items: accountBalances } = useMemo(
        () => computeAccountBalances(accounts, movements),
        [accounts, movements],
    );

    const periodCards = [
        snapshot.today,
        snapshot.last7Days,
        snapshot.currentMonth,
        snapshot.currentYear,
    ];

    return (
        <View style={{ gap: isPhone ? 12 : 16 }}>
            {/* Separación explícita: Saldo disponible en cuentas activas */}
            <View
                style={[
                    pfStyles.card,
                    isPhone && { padding: 14 },
                    { backgroundColor: colors.atelierBlack, borderColor: '#2D2721' },
                ]}
            >
                <View style={pfStyles.sectionHeaderRow}>
                    <View style={{ flex: isPhone ? undefined : 1, minWidth: 0 }}>
                        <Text style={pfStyles.heroEyebrow}>DISPONIBILIDAD REAL EN CUENTAS ACTIVAS</Text>
                        <Text
                            style={{
                                fontSize: isPhone ? 22 : 28,
                                fontWeight: '700',
                                color: colors.ivoryWarm,
                                marginTop: 4,
                            }}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(snapshot.activeAccountsBalance, currencyCode)}
                        </Text>
                        <Text style={{ fontSize: 12, color: '#CFC5B8', marginTop: 4 }}>
                            Saldo inicial más ingresos acumulados menos gastos acumulados de tus
                            cuentas activas (distinto del balance neto de cada período).
                        </Text>
                    </View>
                    <TouchableOpacity
                        style={[pfStyles.goldBtn, isPhone && { width: '100%' }]}
                        onPress={onNavigateAccounts}
                    >
                        <Text style={pfStyles.goldBtnText}>Ver Cuentas →</Text>
                    </TouchableOpacity>
                </View>

                {accountBalances.filter((a) => a.account.is_active).length > 0 ? (
                    <View style={[pfStyles.rowWrap, isPhone && { gap: 8 }]}>
                        {accountBalances
                            .filter((a) => a.account.is_active)
                            .map((item) => (
                                <View
                                    key={item.account.id}
                                    style={[
                                        {
                                            backgroundColor: '#221D18',
                                            borderRadius: 10,
                                            paddingHorizontal: 12,
                                            paddingVertical: 8,
                                            borderWidth: 1,
                                            borderColor: '#362F28',
                                        },
                                        isPhone && { width: '48.2%', minWidth: 0 },
                                    ]}
                                >
                                    <Text style={{ fontSize: 11, color: '#B8ACA0' }} numberOfLines={1}>
                                        {item.account.name}
                                    </Text>
                                    <Text
                                        style={{
                                            fontSize: 14,
                                            fontWeight: '700',
                                            color: colors.ivoryWarm,
                                        }}
                                        numberOfLines={1}
                                        adjustsFontSizeToFit
                                    >
                                        {formatPersonalCurrency(item.currentBalance, currencyCode)}
                                    </Text>
                                </View>
                            ))}
                    </View>
                ) : null}
            </View>

            {/* Balances por período: Hoy, 7 días, Mes actual, Año actual */}
            <View style={pfStyles.card}>
                <View>
                    <Text style={pfStyles.sectionTitle}>Visión de Conjunto por Período</Text>
                    <Text style={pfStyles.sectionSubtitle}>
                        Balance neto = Ingresos del período − Gastos del período.
                    </Text>
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                    {periodCards.map((p) => (
                        <View
                            key={p.label}
                            style={[
                                pfStyles.cardSubtle,
                                isPhone
                                    ? { width: '100%', flexGrow: 0, flexBasis: 'auto', minWidth: 0 }
                                    : { flexGrow: 1, flexBasis: '47%', minWidth: 230 },
                            ]}
                        >
                            <View style={pfStyles.sectionHeaderRow}>
                                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.atelierBlack }}>
                                    {p.label}
                                </Text>
                                <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                                    {p.movementCount} mov.
                                </Text>
                            </View>
                            <View style={{ gap: 6, marginTop: 4 }}>
                                <View style={pfStyles.sectionHeaderRow}>
                                    <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                                        Ingresos
                                    </Text>
                                    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.success }}>
                                        +{formatPersonalCurrency(p.income, currencyCode)}
                                    </Text>
                                </View>
                                <View style={pfStyles.sectionHeaderRow}>
                                    <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                                        Gastos
                                    </Text>
                                    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.error }}>
                                        -{formatPersonalCurrency(p.expense, currencyCode)}
                                    </Text>
                                </View>
                                <View style={pfStyles.divider} />
                                <View style={pfStyles.sectionHeaderRow}>
                                    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.atelierBlack }}>
                                        Balance neto
                                    </Text>
                                    <Text
                                        style={{
                                            fontSize: 15,
                                            fontWeight: '700',
                                            color:
                                                p.netBalance >= 0 ? colors.success : colors.error,
                                        }}
                                    >
                                        {formatPersonalCurrency(p.netBalance, currencyCode)}
                                    </Text>
                                </View>
                            </View>
                        </View>
                    ))}
                </View>

                <View style={{ marginTop: 6 }}>
                    <FuturisticAreaChart
                        title="Pulso Comparativo por Período (Ingresos vs Gastos)"
                        items={[
                            {
                                key: 'today-in',
                                label: 'Hoy Ing.',
                                colorHex: '#3D6346',
                                amount: snapshot.today.income,
                                percentage: 0,
                                count: snapshot.today.movementCount,
                            },
                            {
                                key: 'today-out',
                                label: 'Hoy Gas.',
                                colorHex: '#9E3B3B',
                                amount: snapshot.today.expense,
                                percentage: 0,
                                count: snapshot.today.movementCount,
                            },
                            {
                                key: '7d-in',
                                label: '7d Ing.',
                                colorHex: '#3D6346',
                                amount: snapshot.last7Days.income,
                                percentage: 0,
                                count: snapshot.last7Days.movementCount,
                            },
                            {
                                key: '7d-out',
                                label: '7d Gas.',
                                colorHex: '#9E3B3B',
                                amount: snapshot.last7Days.expense,
                                percentage: 0,
                                count: snapshot.last7Days.movementCount,
                            },
                            {
                                key: 'mes-in',
                                label: 'Mes Ing.',
                                colorHex: '#3D6346',
                                amount: snapshot.currentMonth.income,
                                percentage: 0,
                                count: snapshot.currentMonth.movementCount,
                            },
                            {
                                key: 'mes-out',
                                label: 'Mes Gas.',
                                colorHex: '#9E3B3B',
                                amount: snapshot.currentMonth.expense,
                                percentage: 0,
                                count: snapshot.currentMonth.movementCount,
                            },
                        ]}
                        currencyCode={currencyCode}
                        accentColor="#A78350"
                    />
                </View>
            </View>
        </View>
    );
}

interface BudgetsSectionProps {
    budgets: PersonalBudget[];
    movements: PersonalMovement[];
    categories: PersonalCategory[];
    currencyCode: PersonalCurrencyCode;
    onCreateBudget: (dto: SavePersonalBudgetDTO) => Promise<void>;
    onUpdateBudget: (id: string, dto: Partial<SavePersonalBudgetDTO>) => Promise<void>;
    onDeleteBudget: (id: string) => Promise<void>;
    onCopyFromPreviousMonth?: (fromMonth: string, toMonth: string) => Promise<number>;
    onOpenWorkspaceSwitcher?: () => void;
}

const BUDGET_QUICK_NAMES = [
    'Presupuesto General',
    'Alimentación',
    'Transporte',
    'Moda & Belleza',
    'Hogar',
];

export function BudgetsSection({
    budgets,
    movements,
    categories,
    currencyCode,
    onCreateBudget,
    onUpdateBudget,
    onDeleteBudget,
    onCopyFromPreviousMonth,
    onOpenWorkspaceSwitcher,
}: BudgetsSectionProps) {
    const { isPhone } = usePersonalFinanceLayout();
    const todayIso = getTodayIsoLocal();
    const [periodMonth, setPeriodMonth] = useState(todayIso.slice(0, 7));
    const [editingId, setEditingId] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [limitText, setLimitText] = useState('');
    const [categoryId, setCategoryId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [copyingPrev, setCopyingPrev] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const expenseCategories = useMemo(
        () => categories.filter((c) => c.kind === 'expense' && c.is_active),
        [categories],
    );

    const categoriesMap = useMemo(() => {
        const m = new Map<string, PersonalCategory>();
        for (const c of categories) m.set(c.id, c);
        return m;
    }, [categories]);

    const items = useMemo(
        () => computeBudgetProgress(budgets, movements, categories, periodMonth),
        [budgets, movements, categories, periodMonth],
    );

    const summaryStats = useMemo(() => {
        const totalLimit = items.reduce((acc, it) => acc + it.limitAmount, 0);
        // Si existe presupuesto general (category_id === null), lo tomamos como referencia consolidada para no duplicar topes de categoría
        const generalBudgets = items.filter((it) => it.budget.category_id === null);
        const consolidatedLimit =
            generalBudgets.length > 0
                ? generalBudgets.reduce((acc, it) => acc + it.limitAmount, 0)
                : totalLimit;
        const consolidatedSpent =
            generalBudgets.length > 0
                ? generalBudgets.reduce((acc, it) => acc + it.spentAmount, 0)
                : items.reduce((acc, it) => acc + it.spentAmount, 0);
        const consolidatedAvailable = consolidatedLimit - consolidatedSpent;
        const usedPct =
            consolidatedLimit > 0
                ? Math.round((consolidatedSpent / consolidatedLimit) * 1000) / 10
                : 0;

        // Días restantes del mes elegido
        const range = getMonthRange(periodMonth);
        const endParts = parseIsoDateParts(range.endDate);
        const todayParts = parseIsoDateParts(todayIso);
        const curMonthKey = todayIso.slice(0, 7);
        let remainingDays = endParts ? endParts.day : 30;
        if (periodMonth === curMonthKey && endParts && todayParts) {
            remainingDays = Math.max(1, endParts.day - todayParts.day + 1);
        } else if (periodMonth < curMonthKey) {
            remainingDays = 0;
        }
        const suggestedDaily =
            remainingDays > 0 && consolidatedAvailable > 0
                ? consolidatedAvailable / remainingDays
                : 0;

        return {
            consolidatedLimit,
            consolidatedSpent,
            consolidatedAvailable,
            usedPct,
            isOverBudget: consolidatedAvailable < 0,
            remainingDays,
            suggestedDaily,
            overCount: items.filter((it) => it.isOverBudget).length,
        };
    }, [items, periodMonth, todayIso]);

    const startEdit = (b: PersonalBudget) => {
        setEditingId(b.id);
        setName(b.name);
        setLimitText(String(b.limit_amount));
        setCategoryId(b.category_id);
        setError(null);
        setMessage(null);
    };

    const resetForm = () => {
        setEditingId(null);
        setName('');
        setLimitText('');
        setCategoryId(null);
    };

    const handleSave = async () => {
        const cleanName = name.trim() || 'Presupuesto mensual';
        const limitNum = Number(limitText.replace(/,/g, '.').trim());
        if (!Number.isFinite(limitNum) || limitNum <= 0) {
            setError('Ingresa un valor límite mayor a cero.');
            return;
        }
        try {
            setSaving(true);
            setError(null);
            if (editingId) {
                await onUpdateBudget(editingId, {
                    name: cleanName,
                    period_month: periodMonth,
                    category_id: categoryId,
                    limit_amount: limitNum,
                });
                setMessage('Presupuesto actualizado.');
            } else {
                await onCreateBudget({
                    name: cleanName,
                    period_month: periodMonth,
                    category_id: categoryId,
                    limit_amount: limitNum,
                });
                setMessage('Presupuesto guardado para el mes.');
            }
            resetForm();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Error guardando presupuesto.');
        } finally {
            setSaving(false);
        }
    };

    const handleCopyPrev = async () => {
        if (!onCopyFromPreviousMonth) return;
        try {
            setCopyingPrev(true);
            setError(null);
            const prevMonth = shiftMonthKey(periodMonth, -1);
            const copiedCount = await onCopyFromPreviousMonth(prevMonth, periodMonth);
            setMessage(
                copiedCount > 0
                    ? `Copiado(s) ${copiedCount} presupuesto(s) desde ${formatMonthTitleEs(prevMonth)}.`
                    : `No había presupuestos nuevos por copiar desde ${formatMonthTitleEs(prevMonth)}.`,
            );
        } catch (err: unknown) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'No se pudieron copiar presupuestos del mes anterior.',
            );
        } finally {
            setCopyingPrev(false);
        }
    };

    return (
        <View style={{ gap: 16 }}>
            {/* Tablero Ejecutivo Superior Obsidian & Gold */}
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
                            gap: 12,
                            flex: isPhone ? undefined : 1,
                            minWidth: 0,
                        }}
                    >
                        <RadialBudgetGauge
                            usedPct={summaryStats.usedPct}
                            isOverBudget={summaryStats.isOverBudget}
                            size={82}
                            darkSurface
                        />
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                            <Text style={pfStyles.heroEyebrow}>
                                TABLERO DE PRESUPUESTO · {formatMonthTitleEs(periodMonth)}
                            </Text>
                            <Text
                                style={{
                                    fontSize: isPhone ? 17 : 21,
                                    fontWeight: '700',
                                    color: colors.ivoryWarm,
                                }}
                                numberOfLines={1}
                            >
                                {items.length === 0
                                    ? 'Sin topes definidos aún'
                                    : summaryStats.isOverBudget
                                      ? 'Atención: Tope excedido'
                                      : `${summaryStats.usedPct}% consumido del mes`}
                            </Text>
                            <Text style={{ fontSize: 12, color: '#CFC5B8' }}>
                                {items.length === 0
                                    ? 'Define un presupuesto general o por categoría abajo para activar el seguimiento.'
                                    : summaryStats.remainingDays > 0 && summaryStats.consolidatedAvailable > 0
                                      ? `Ritmo sugerido: ${formatPersonalCurrency(summaryStats.suggestedDaily, currencyCode)}/día (${summaryStats.remainingDays} días restantes).`
                                      : summaryStats.isOverBudget
                                        ? `Excedente: ${formatPersonalCurrency(Math.abs(summaryStats.consolidatedAvailable), currencyCode)}.`
                                        : 'Período finalizado.'}
                            </Text>
                        </View>
                    </View>
                </View>

                <View style={[pfStyles.kpiGrid, isPhone && { gap: 8 }]}>
                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0, padding: 11 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                            Presupuesto Mes
                        </Text>
                        <Text
                            style={[
                                pfStyles.kpiValue,
                                isPhone && { fontSize: 16 },
                                { color: colors.champagneGold },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(summaryStats.consolidatedLimit, currencyCode)}
                        </Text>
                        <Text style={pfStyles.kpiHint} numberOfLines={1}>
                            {items.length} regla(s) activa(s)
                        </Text>
                    </View>

                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0, padding: 11 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                            Consumido Real
                        </Text>
                        <Text
                            style={[
                                pfStyles.kpiValue,
                                isPhone && { fontSize: 16 },
                                { color: '#F1A6A6' },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(summaryStats.consolidatedSpent, currencyCode)}
                        </Text>
                        <Text style={pfStyles.kpiHint} numberOfLines={1}>
                            {summaryStats.overCount} en alerta
                        </Text>
                    </View>

                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '100%', flexGrow: 0, flexBasis: 'auto', minWidth: 0, padding: 11 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                            {summaryStats.isOverBudget ? 'Excedido en' : 'Disponible'}
                        </Text>
                        <Text
                            style={[
                                pfStyles.kpiValue,
                                isPhone && { fontSize: 16 },
                                {
                                    color: summaryStats.isOverBudget
                                        ? '#F1A6A6'
                                        : '#9BD5A7',
                                },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(
                                Math.abs(summaryStats.consolidatedAvailable),
                                currencyCode,
                            )}
                        </Text>
                        <Text style={pfStyles.kpiHint} numberOfLines={1}>
                            {summaryStats.remainingDays > 0
                                ? `${summaryStats.remainingDays} días restantes en el mes`
                                : 'Mes cerrado'}
                        </Text>
                    </View>
                </View>
            </View>

            <View style={pfStyles.card}>
                <View style={pfStyles.sectionHeaderRow}>
                    <View>
                        <Text style={pfStyles.sectionTitle}>Planificación y Límites</Text>
                        <Text style={pfStyles.sectionSubtitle}>
                            Navega entre meses o copia tus límites del mes anterior en 1 clic.
                        </Text>
                    </View>
                    <View
                        style={[
                            pfStyles.rowWrap,
                            isPhone && { width: '100%', justifyContent: 'space-between', gap: 6 },
                        ]}
                    >
                        <TouchableOpacity
                            style={pfStyles.secondaryBtn}
                            onPress={() => setPeriodMonth((m) => shiftMonthKey(m, -1))}
                        >
                            <Text style={pfStyles.secondaryBtnText}>
                                {isPhone ? '←' : '← Mes anterior'}
                            </Text>
                        </TouchableOpacity>
                        <View
                            style={[
                                pfStyles.chip,
                                pfStyles.chipActive,
                                isPhone && { flex: 1, alignItems: 'center' },
                            ]}
                        >
                            <Text style={[pfStyles.chipText, pfStyles.chipTextActive]}>
                                {formatMonthTitleEs(periodMonth)}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={pfStyles.secondaryBtn}
                            onPress={() => setPeriodMonth((m) => shiftMonthKey(m, 1))}
                        >
                            <Text style={pfStyles.secondaryBtnText}>
                                {isPhone ? '→' : 'Mes siguiente →'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {onCopyFromPreviousMonth ? (
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
                        <TouchableOpacity
                            style={[
                                pfStyles.goldBtn,
                                { flexDirection: 'row', alignItems: 'center', gap: 6 },
                            ]}
                            disabled={copyingPrev}
                            onPress={handleCopyPrev}
                        >
                            <PersonalAtelierIcon
                                icon="copy"
                                color={colors.atelierBlack}
                                size={15}
                            />
                            <Text style={pfStyles.goldBtnText}>
                                {copyingPrev
                                    ? 'Copiando...'
                                    : `Copiar límites de ${formatMonthTitleEs(shiftMonthKey(periodMonth, -1))}`}
                            </Text>
                        </TouchableOpacity>
                    </View>
                ) : null}

                {error ? (
                    <View style={pfStyles.errorBanner}>
                        <Text style={pfStyles.errorBannerText}>{error}</Text>
                    </View>
                ) : null}
                {message ? (
                    <View style={pfStyles.successBanner}>
                        <Text style={pfStyles.successBannerText}>{message}</Text>
                    </View>
                ) : null}

                {/* Formulario simple de presupuesto */}
                <View style={pfStyles.cardSubtle}>
                    <Text style={pfStyles.inputLabel}>
                        {editingId
                            ? 'Editando presupuesto'
                            : `Definir presupuesto para ${formatMonthTitleEs(periodMonth)}`}
                    </Text>

                    {/* Sugerencias rápidas */}
                    <View style={pfStyles.rowWrap}>
                        {BUDGET_QUICK_NAMES.map((preset) => (
                            <TouchableOpacity
                                key={preset}
                                style={[
                                    pfStyles.chip,
                                    name === preset && pfStyles.chipGoldActive,
                                ]}
                                onPress={() => setName(preset)}
                            >
                                <Text
                                    style={[
                                        pfStyles.chipText,
                                        name === preset && pfStyles.chipTextActive,
                                    ]}
                                >
                                    {preset}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <View
                        style={[
                            pfStyles.rowWrap,
                            isPhone && { flexDirection: 'column', alignItems: 'stretch' },
                        ]}
                    >
                        <View
                            style={[
                                pfStyles.fieldBlock,
                                isPhone ? { width: '100%' } : { minWidth: 190 },
                            ]}
                        >
                            <Text style={pfStyles.inputLabel}>Nombre</Text>
                            <TextInput
                                style={pfStyles.input}
                                value={name}
                                onChangeText={setName}
                                placeholder="Ej: Presupuesto General o Mercado"
                                placeholderTextColor={colors.textMuted}
                            />
                        </View>
                        <View
                            style={[
                                pfStyles.fieldBlock,
                                isPhone ? { width: '100%' } : { minWidth: 200 },
                            ]}
                        >
                            <PersonalAmountField
                                label={`Límite (${currencyCode}) *`}
                                value={limitText}
                                onChangeText={setLimitText}
                                currencyCode={currencyCode}
                                placeholder="Ej: 2500000"
                            />
                        </View>
                    </View>

                    <Text style={pfStyles.inputLabel}>Asociar a categoría de gasto (opcional)</Text>
                    <View style={pfStyles.rowWrap}>
                        <TouchableOpacity
                            style={[
                                pfStyles.chip,
                                categoryId === null && pfStyles.chipActive,
                                { flexDirection: 'row', alignItems: 'center', gap: 6 },
                            ]}
                            onPress={() => setCategoryId(null)}
                        >
                            <PersonalAtelierIcon
                                icon="sparkles"
                                color={categoryId === null ? colors.ivoryWarm : colors.champagneGold}
                                size={14}
                            />
                            <Text
                                style={[
                                    pfStyles.chipText,
                                    categoryId === null && pfStyles.chipTextActive,
                                ]}
                            >
                                Todos los gastos del mes
                            </Text>
                        </TouchableOpacity>
                        {expenseCategories.map((cat) => {
                            const selected = categoryId === cat.id;
                            return (
                                <TouchableOpacity
                                    key={cat.id}
                                    style={[
                                        pfStyles.chip,
                                        selected && pfStyles.chipActive,
                                        { flexDirection: 'row', alignItems: 'center', gap: 6 },
                                    ]}
                                    onPress={() => {
                                        setCategoryId(cat.id);
                                        if (!name.trim()) setName(cat.name);
                                    }}
                                >
                                    <PersonalAtelierIcon
                                        icon={cat.icon}
                                        color={
                                            selected
                                                ? colors.ivoryWarm
                                                : cat.color_hex || colors.bronze
                                        }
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
                    </View>

                    <View style={[pfStyles.rowWrap, { justifyContent: 'flex-end' }]}>
                        {editingId ? (
                            <TouchableOpacity style={pfStyles.secondaryBtn} onPress={resetForm}>
                                <Text style={pfStyles.secondaryBtnText}>Cancelar edición</Text>
                            </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity
                            style={pfStyles.primaryBtn}
                            disabled={saving}
                            onPress={handleSave}
                        >
                            <Text style={pfStyles.primaryBtnText}>
                                {saving
                                    ? 'Guardando...'
                                    : editingId
                                      ? 'Actualizar Presupuesto'
                                      : 'Guardar Presupuesto'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            {/* Listado de presupuestos del mes */}
            {items.length === 0 ? (
                <View style={pfStyles.emptyBox}>
                    <PersonalIconBadge
                        icon="budget"
                        color={colors.champagneGold}
                        size={48}
                        iconSize={24}
                        radius={14}
                    />
                    <Text style={pfStyles.emptyTitle}>
                        Sin presupuestos definidos en {formatMonthTitleEs(periodMonth)}
                    </Text>
                    <Text style={pfStyles.emptyText}>
                        Define un presupuesto general o por categoría arriba para ver automáticamente
                        tus gastos asociados, el porcentaje utilizado y cuánto te queda disponible.
                    </Text>
                    {onOpenWorkspaceSwitcher ? (
                        <TouchableOpacity
                            style={[pfStyles.goldBtn, { marginTop: 4 }]}
                            onPress={onOpenWorkspaceSwitcher}
                        >
                            <Text style={pfStyles.goldBtnText}>
                                Crear o elegir Presupuesto de Trabajo
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                </View>
            ) : (
                items.map((item) => {
                    const barWidthPct = Math.min(100, Math.max(0, item.usedPct));
                    const isConfirming = confirmDeleteId === item.budget.id;
                    const linkedCat = item.budget.category_id
                        ? categoriesMap.get(item.budget.category_id)
                        : undefined;
                    const statusBadge = item.isOverBudget
                        ? { label: 'Excedido', bg: '#FBECEA', fg: colors.error }
                        : item.usedPct >= 80
                          ? { label: 'Cerca del tope', bg: '#FDF0D5', fg: '#8B5A12' }
                          : { label: 'En control', bg: '#EAF5EE', fg: colors.success };

                    return (
                        <View key={item.budget.id} style={pfStyles.card}>
                            <View style={pfStyles.sectionHeaderRow}>
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: 12,
                                        flex: 1,
                                        minWidth: 0,
                                    }}
                                >
                                    <RadialBudgetGauge
                                        usedPct={item.usedPct}
                                        isOverBudget={item.isOverBudget}
                                    />
                                    <PersonalIconBadge
                                        icon={linkedCat ? linkedCat.icon : 'budget'}
                                        color={linkedCat?.color_hex || colors.champagneGold}
                                        size={38}
                                        iconSize={19}
                                        radius={11}
                                    />
                                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                                        <View
                                            style={{
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                flexWrap: 'wrap',
                                                gap: 6,
                                            }}
                                        >
                                            <Text
                                                style={{
                                                    fontSize: 16,
                                                    fontWeight: '700',
                                                    color: colors.atelierBlack,
                                                }}
                                            >
                                                {item.budget.name}
                                            </Text>
                                            <View
                                                style={{
                                                    paddingHorizontal: 8,
                                                    paddingVertical: 2,
                                                    borderRadius: 999,
                                                    backgroundColor: statusBadge.bg,
                                                }}
                                            >
                                                <Text
                                                    style={{
                                                        fontSize: 10.5,
                                                        fontWeight: '700',
                                                        color: statusBadge.fg,
                                                    }}
                                                >
                                                    {statusBadge.label}
                                                </Text>
                                            </View>
                                        </View>
                                        <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                                            Alcance: {item.categoryName}
                                        </Text>
                                    </View>
                                </View>
                                <View style={pfStyles.rowWrap}>
                                    <TouchableOpacity
                                        style={pfStyles.secondaryBtn}
                                        onPress={() => startEdit(item.budget)}
                                    >
                                        <Text style={pfStyles.secondaryBtnText}>Editar</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={pfStyles.dangerBtn}
                                        onPress={() =>
                                            setConfirmDeleteId(isConfirming ? null : item.budget.id)
                                        }
                                    >
                                        <Text style={pfStyles.dangerBtnText}>Eliminar</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {/* Barra de utilización */}
                            <View
                                style={{
                                    height: 12,
                                    borderRadius: 999,
                                    backgroundColor: colors.surfaceSubtle,
                                    borderWidth: 1,
                                    borderColor: colors.border,
                                    overflow: 'hidden',
                                }}
                            >
                                <View
                                    style={{
                                        height: '100%',
                                        width: `${barWidthPct}%`,
                                        backgroundColor: item.isOverBudget
                                            ? colors.error
                                            : item.usedPct >= 80
                                              ? colors.champagneGold
                                              : colors.success,
                                    }}
                                />
                            </View>

                            <View style={[pfStyles.rowWrap, isPhone && { gap: 8 }]}>
                                <View style={{ flex: 1, minWidth: isPhone ? 90 : 140 }}>
                                    <Text style={pfStyles.inputLabel}>Presupuesto</Text>
                                    <Text
                                        style={{
                                            fontSize: isPhone ? 13 : 14,
                                            fontWeight: '700',
                                            color: colors.atelierBlack,
                                        }}
                                        numberOfLines={1}
                                        adjustsFontSizeToFit
                                    >
                                        {formatPersonalCurrency(item.limitAmount, currencyCode)}
                                    </Text>
                                </View>
                                <View style={{ flex: 1, minWidth: isPhone ? 90 : 140 }}>
                                    <Text style={pfStyles.inputLabel}>Gastado ({item.usedPct}%)</Text>
                                    <Text
                                        style={{
                                            fontSize: isPhone ? 13 : 14,
                                            fontWeight: '700',
                                            color: colors.error,
                                        }}
                                        numberOfLines={1}
                                        adjustsFontSizeToFit
                                    >
                                        {formatPersonalCurrency(item.spentAmount, currencyCode)}
                                    </Text>
                                </View>
                                <View style={{ flex: 1, minWidth: isPhone ? 90 : 140 }}>
                                    <Text style={pfStyles.inputLabel}>
                                        {item.isOverBudget ? 'Excedido en' : 'Disponible'}
                                    </Text>
                                    <Text
                                        style={{
                                            fontSize: isPhone ? 13 : 14,
                                            fontWeight: '700',
                                            color: item.isOverBudget ? colors.error : colors.success,
                                        }}
                                        numberOfLines={1}
                                        adjustsFontSizeToFit
                                    >
                                        {formatPersonalCurrency(
                                            item.isOverBudget
                                                ? Math.abs(item.availableAmount)
                                                : item.availableAmount,
                                            currencyCode,
                                        )}
                                    </Text>
                                </View>
                            </View>

                            {isConfirming ? (
                                <View style={[pfStyles.errorBanner, pfStyles.sectionHeaderRow]}>
                                    <Text style={[pfStyles.errorBannerText, { flex: 1 }]}>
                                        ¿Eliminar este presupuesto? No afectará tus gastos ya registrados.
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
                                            onPress={async () => {
                                                await onDeleteBudget(item.budget.id);
                                                setConfirmDeleteId(null);
                                            }}
                                        >
                                            <Text style={pfStyles.primaryBtnText}>Sí, eliminar</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ) : null}
                        </View>
                    );
                })
            )}
        </View>
    );
}
