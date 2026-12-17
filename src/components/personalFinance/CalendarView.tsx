// ==============================================================================
// ATELIER DIGITAL — M14: CALENDARIO MENSUAL DE MOVIMIENTOS
// Archivo: src/components/personalFinance/CalendarView.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../../theme/colors';
import {
    PersonalAccount,
    PersonalCategory,
    PersonalFinancePreferences,
    PersonalMovement,
    PersonalMovementKind,
} from '../../types/personalFinance';
import {
    buildCalendarMonthGrid,
    formatMonthTitleEs,
    formatPersonalCurrency,
    formatPersonalDate,
    getTodayIsoLocal,
    shiftMonthKey,
} from '../../utils/personalFinanceEngine';
import { PersonalIconBadge } from './PersonalAtelierIcon';
import {
    formatCompactCalendarAmount,
    pfStyles,
    usePersonalFinanceLayout,
} from './personalFinanceStyles';

interface CalendarViewProps {
    movements: PersonalMovement[];
    accounts: PersonalAccount[];
    categories: PersonalCategory[];
    preferences: PersonalFinancePreferences;
    onAddOnDate: (kind: PersonalMovementKind, dateIso: string) => void;
    onEditMovement: (mov: PersonalMovement) => void;
}

const WEEKDAYS_MONDAY = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const WEEKDAYS_SUNDAY = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function CalendarView({
    movements,
    accounts,
    categories,
    preferences,
    onAddOnDate,
    onEditMovement,
}: CalendarViewProps) {
    const { isPhone } = usePersonalFinanceLayout();
    const todayIso = getTodayIsoLocal();
    const [monthKey, setMonthKey] = useState(todayIso.slice(0, 7));
    const [selectedDateIso, setSelectedDateIso] = useState(todayIso);

    const grid = useMemo(
        () =>
            buildCalendarMonthGrid(
                monthKey,
                preferences.first_day_of_week,
                movements,
                todayIso,
            ),
        [monthKey, preferences.first_day_of_week, movements, todayIso],
    );

    const selectedCell = useMemo(
        () => grid.find((c) => c.dateIso === selectedDateIso) || grid[0],
        [grid, selectedDateIso],
    );

    const accountsMap = useMemo(() => {
        const m = new Map<string, string>();
        for (const a of accounts) m.set(a.id, a.name);
        return m;
    }, [accounts]);

    const categoriesMap = useMemo(() => {
        const m = new Map<string, PersonalCategory>();
        for (const c of categories) m.set(c.id, c);
        return m;
    }, [categories]);

    const weekdayLabels =
        preferences.first_day_of_week === 0 ? WEEKDAYS_SUNDAY : WEEKDAYS_MONDAY;

    const weeks = useMemo(() => {
        const rows = [];
        for (let i = 0; i < grid.length; i += 7) {
            rows.push(grid.slice(i, i + 7));
        }
        return rows;
    }, [grid]);

    return (
        <View style={{ gap: isPhone ? 12 : 16 }}>
            <View style={[pfStyles.card, isPhone && { padding: 12 }]}>
                <View style={pfStyles.sectionHeaderRow}>
                    <View style={{ flex: isPhone ? undefined : 1 }}>
                        <Text style={pfStyles.sectionTitle}>Calendario Mensual</Text>
                        <Text style={pfStyles.sectionSubtitle}>
                            Toca cualquier día para consultar ingresos, gastos y total diario.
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
                            onPress={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                        >
                            <Text style={pfStyles.secondaryBtnText}>
                                {isPhone ? '←' : '← Anterior'}
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                pfStyles.chip,
                                pfStyles.chipActive,
                                isPhone && { flex: 1, alignItems: 'center' },
                            ]}
                            onPress={() => {
                                setMonthKey(todayIso.slice(0, 7));
                                setSelectedDateIso(todayIso);
                            }}
                        >
                            <Text style={[pfStyles.chipText, pfStyles.chipTextActive]}>
                                {formatMonthTitleEs(monthKey)}
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={pfStyles.secondaryBtn}
                            onPress={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                        >
                            <Text style={pfStyles.secondaryBtnText}>
                                {isPhone ? '→' : 'Siguiente →'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Leyenda */}
                <View style={pfStyles.rowWrap}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.success }}>
                        ● Ingresos
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.error }}>
                        ● Gastos
                    </Text>
                </View>

                {/* Encabezado días */}
                <View style={{ flexDirection: 'row', gap: 4 }}>
                    {weekdayLabels.map((day) => (
                        <View key={day} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
                            <Text
                                style={{
                                    fontSize: 11,
                                    fontWeight: '700',
                                    color: colors.textSecondary,
                                }}
                            >
                                {day}
                            </Text>
                        </View>
                    ))}
                </View>

                {/* Grilla de 6 semanas */}
                <View style={{ gap: isPhone ? 2 : 4 }}>
                    {weeks.map((week, wIdx) => (
                        <View key={wIdx} style={{ flexDirection: 'row', gap: isPhone ? 2 : 4 }}>
                            {week.map((cell) => {
                                const isSelected = cell.dateIso === selectedDateIso;
                                return (
                                    <TouchableOpacity
                                        key={cell.dateIso}
                                        onPress={() => setSelectedDateIso(cell.dateIso)}
                                        style={{
                                            flex: 1,
                                            minWidth: 0,
                                            minHeight: isPhone ? 56 : 64,
                                            padding: isPhone ? 2 : 5,
                                            borderRadius: isPhone ? 8 : 10,
                                            borderWidth: isSelected ? 2 : 1,
                                            borderColor: isSelected
                                                ? colors.champagneGold
                                                : cell.isToday
                                                  ? colors.atelierBlack
                                                  : colors.border,
                                            backgroundColor: isSelected
                                                ? '#FAF4E8'
                                                : cell.inCurrentMonth
                                                  ? colors.surface
                                                  : colors.surfaceSubtle,
                                            opacity: cell.inCurrentMonth ? 1 : 0.45,
                                            justifyContent: 'space-between',
                                        }}
                                    >
                                        <Text
                                            style={{
                                                fontSize: isPhone ? 10.5 : 12,
                                                fontWeight: cell.isToday ? '700' : '600',
                                                color: colors.atelierBlack,
                                            }}
                                        >
                                            {cell.dayNumber}
                                        </Text>
                                        <View style={{ gap: 1 }}>
                                            {cell.income > 0 ? (
                                                <Text
                                                    numberOfLines={1}
                                                    adjustsFontSizeToFit
                                                    style={{
                                                        fontSize: isPhone ? 8.5 : 10,
                                                        fontWeight: '700',
                                                        color: colors.success,
                                                    }}
                                                >
                                                    +
                                                    {formatCompactCalendarAmount(
                                                        cell.income,
                                                        preferences.currency_code,
                                                    )}
                                                </Text>
                                            ) : null}
                                            {cell.expense > 0 ? (
                                                <Text
                                                    numberOfLines={1}
                                                    adjustsFontSizeToFit
                                                    style={{
                                                        fontSize: isPhone ? 8.5 : 10,
                                                        fontWeight: '700',
                                                        color: colors.error,
                                                    }}
                                                >
                                                    -
                                                    {formatCompactCalendarAmount(
                                                        cell.expense,
                                                        preferences.currency_code,
                                                    )}
                                                </Text>
                                            ) : null}
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    ))}
                </View>
            </View>

            {/* Detalle del día seleccionado */}
            {selectedCell ? (
                <View style={pfStyles.card}>
                    <View style={pfStyles.sectionHeaderRow}>
                        <View>
                            <Text style={pfStyles.sectionTitle}>
                                Día {formatPersonalDate(selectedCell.dateIso, preferences.date_format)}
                            </Text>
                            <Text style={pfStyles.sectionSubtitle}>
                                Ingresos:{' '}
                                {formatPersonalCurrency(
                                    selectedCell.income,
                                    preferences.currency_code,
                                )}{' '}
                                · Gastos:{' '}
                                {formatPersonalCurrency(
                                    selectedCell.expense,
                                    preferences.currency_code,
                                )}{' '}
                                · Neto:{' '}
                                {formatPersonalCurrency(
                                    selectedCell.net,
                                    preferences.currency_code,
                                )}
                            </Text>
                        </View>

                        <View style={[pfStyles.rowWrap, isPhone && { width: '100%' }]}>
                            <TouchableOpacity
                                style={[
                                    pfStyles.quickExpenseBtn,
                                    isPhone && {
                                        flex: 1,
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        minHeight: 42,
                                    },
                                ]}
                                onPress={() => onAddOnDate('expense', selectedCell.dateIso)}
                            >
                                <Text style={pfStyles.quickExpenseBtnText}>
                                    {isPhone ? '+ Gasto' : '+ Gasto este día'}
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    pfStyles.quickIncomeBtn,
                                    isPhone && {
                                        flex: 1,
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        minHeight: 42,
                                    },
                                ]}
                                onPress={() => onAddOnDate('income', selectedCell.dateIso)}
                            >
                                <Text style={pfStyles.quickIncomeBtnText}>
                                    {isPhone ? '+ Ingreso' : '+ Ingreso este día'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {selectedCell.movements.length === 0 ? (
                        <Text style={pfStyles.emptyText}>
                            Sin movimientos registrados en esta fecha.
                        </Text>
                    ) : (
                        selectedCell.movements.map((mov) => {
                            const cat = mov.category_id
                                ? categoriesMap.get(mov.category_id)
                                : undefined;
                            const isExp = mov.kind === 'expense';
                            return (
                                <TouchableOpacity
                                    key={mov.id}
                                    onPress={() => onEditMovement(mov)}
                                    style={[
                                        pfStyles.sectionHeaderRow,
                                        {
                                            paddingVertical: 10,
                                            borderBottomWidth: 1,
                                            borderBottomColor: colors.border,
                                        },
                                    ]}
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
                                            icon={cat ? cat.icon : isExp ? 'expenses' : 'income'}
                                            color={
                                                cat?.color_hex ||
                                                (isExp ? colors.error : colors.success)
                                            }
                                            size={34}
                                            iconSize={17}
                                            radius={10}
                                        />
                                        <View style={{ flex: 1, minWidth: 0 }}>
                                            <Text
                                                style={{
                                                    fontSize: 14,
                                                    fontWeight: '700',
                                                    color: colors.atelierBlack,
                                                }}
                                                numberOfLines={2}
                                            >
                                                {cat ? cat.name : 'Sin categoría'}
                                                {mov.contact_name ? ` · ${mov.contact_name}` : ''}
                                            </Text>
                                            <Text
                                                style={{ fontSize: 12, color: colors.textSecondary }}
                                                numberOfLines={2}
                                            >
                                                {accountsMap.get(mov.account_id) || 'Cuenta'}
                                                {mov.notes ? ` · ${mov.notes}` : ''}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text
                                        style={{
                                            flexShrink: 0,
                                            fontSize: 15,
                                            fontWeight: '700',
                                            color: isExp ? colors.error : colors.success,
                                        }}
                                    >
                                        {isExp ? '-' : '+'}
                                        {formatPersonalCurrency(
                                            mov.amount,
                                            preferences.currency_code,
                                        )}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })
                    )}
                </View>
            ) : null}
        </View>
    );
}
