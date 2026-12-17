// ==============================================================================
// ATELIER DIGITAL — M14 2.0: EXTRACTO Y TRAZABILIDAD COMPLETA DE CUENTA / BOLSILLO
// Archivo: src/components/personalFinance/AccountLedgerView.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../../theme/colors';
import {
    AccountLedgerEntry,
    PersonalAccount,
    PersonalCategory,
    PersonalFinancePreferences,
    PersonalMovement,
} from '../../types/personalFinance';
import {
    computeAccountLedger,
    formatMonthTitleEs,
    formatPersonalCurrency,
    formatPersonalDate,
    getTodayIsoLocal,
    shiftMonthKey,
} from '../../utils/personalFinanceEngine';
import { PersonalIconBadge } from './PersonalAtelierIcon';
import {
    getAccountTypeDisplay,
    pfStyles,
    usePersonalFinanceLayout,
} from './personalFinanceStyles';

interface AccountLedgerViewProps {
    account: PersonalAccount;
    allAccounts: PersonalAccount[];
    movements: PersonalMovement[];
    categories: PersonalCategory[];
    preferences: PersonalFinancePreferences;
    onBack: () => void;
    onAddExpense: (accountId: string) => void;
    onAddIncome: (accountId: string) => void;
    onTransferOut: (accountId: string) => void;
    onEditAccount: (account: PersonalAccount) => void;
    onEditEntry: (entry: AccountLedgerEntry) => void;
    onDeleteMovement: (movementId: string) => Promise<void>;
}

export function AccountLedgerView({
    account,
    allAccounts,
    movements,
    categories,
    preferences,
    onBack,
    onAddExpense,
    onAddIncome,
    onTransferOut,
    onEditAccount,
    onEditEntry,
    onDeleteMovement,
}: AccountLedgerViewProps) {
    const { isPhone } = usePersonalFinanceLayout();
    const todayIso = getTodayIsoLocal();
    const [monthKey, setMonthKey] = useState(todayIso.slice(0, 7));
    const [showAllHistory, setShowAllHistory] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const ledger = useMemo(
        () =>
            computeAccountLedger(
                account,
                allAccounts,
                movements,
                categories,
                showAllHistory ? 'all' : monthKey,
            ),
        [account, allAccounts, movements, categories, showAllHistory, monthKey],
    );

    const handleDelete = async (movId: string) => {
        try {
            setDeleting(true);
            await onDeleteMovement(movId);
            setConfirmDeleteId(null);
        } finally {
            setDeleting(false);
        }
    };

    return (
        <View style={{ gap: isPhone ? 12 : 16 }}>
            {/* Cabecera Obsidian del Extracto de Cuenta / Bolsillo */}
            <View
                style={[
                    pfStyles.card,
                    isPhone && { padding: 14 },
                    { backgroundColor: colors.atelierBlack, borderColor: '#2D2721' },
                ]}
            >
                <View style={pfStyles.sectionHeaderRow}>
                    <TouchableOpacity
                        style={{
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            borderRadius: 9,
                            backgroundColor: '#28221C',
                            borderWidth: 1,
                            borderColor: '#3E362E',
                        }}
                        onPress={onBack}
                    >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.ivoryWarm }}>
                            ← Todas las Cuentas
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={{
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            borderRadius: 9,
                            backgroundColor: '#28221C',
                            borderWidth: 1,
                            borderColor: colors.champagneGold,
                        }}
                        onPress={() => onEditAccount(account)}
                    >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.champagneGold }}>
                            ✎ Editar Cuenta
                        </Text>
                    </TouchableOpacity>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 }}>
                    <PersonalIconBadge
                        icon={account.icon || 'bank'}
                        color={account.color_hex || colors.champagneGold}
                        size={44}
                        iconSize={23}
                        radius={12}
                        darkSurface
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={pfStyles.heroEyebrow}>
                            {account.account_group === 'pocket' ? 'BOLSILLO' : 'CUENTA PERSONAL'} ·{' '}
                            {getAccountTypeDisplay(account)}
                        </Text>
                        <Text
                            style={{ fontSize: isPhone ? 19 : 22, fontWeight: '700', color: colors.ivoryWarm }}
                            numberOfLines={1}
                        >
                            {account.name}
                        </Text>
                    </View>
                </View>

                <View style={[pfStyles.kpiGrid, isPhone && { gap: 8 }]}>
                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel}>Saldo Actual</Text>
                        <Text
                            style={[pfStyles.kpiValue, { color: colors.champagneGold }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(ledger.currentBalance, preferences.currency_code)}
                        </Text>
                        <Text style={pfStyles.kpiHint}>
                            Inicial:{' '}
                            {formatPersonalCurrency(
                                account.initial_balance,
                                preferences.currency_code,
                            )}
                        </Text>
                    </View>

                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel}>Entradas / Salidas</Text>
                        <Text
                            style={{ fontSize: 13, fontWeight: '700', color: '#9BD5A7' }}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            +
                            {formatPersonalCurrency(
                                ledger.periodIncomeAndTransfersIn,
                                preferences.currency_code,
                            )}
                        </Text>
                        <Text
                            style={{ fontSize: 13, fontWeight: '700', color: '#F1A6A6' }}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            -
                            {formatPersonalCurrency(
                                ledger.periodExpenseAndTransfersOut,
                                preferences.currency_code,
                            )}
                        </Text>
                    </View>
                </View>

                {/* Acciones directas desde el extracto */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <TouchableOpacity
                        style={[
                            pfStyles.quickExpenseBtn,
                            {
                                flex: 1,
                                minWidth: 96,
                                alignItems: 'center',
                                justifyContent: 'center',
                            },
                        ]}
                        onPress={() => onAddExpense(account.id)}
                    >
                        <Text style={pfStyles.quickExpenseBtnText}>↑ Gasto</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[
                            pfStyles.quickIncomeBtn,
                            {
                                flex: 1,
                                minWidth: 96,
                                alignItems: 'center',
                                justifyContent: 'center',
                            },
                        ]}
                        onPress={() => onAddIncome(account.id)}
                    >
                        <Text style={pfStyles.quickIncomeBtnText}>↓ Ingreso</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[
                            pfStyles.secondaryBtn,
                            {
                                flex: 1,
                                minWidth: 108,
                                minHeight: 40,
                                backgroundColor: '#26201B',
                                borderColor: '#4A3D31',
                            },
                        ]}
                        onPress={() => onTransferOut(account.id)}
                    >
                        <Text style={[pfStyles.secondaryBtnText, { color: colors.champagneGold }]}>
                            ⇄ Trasladar
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Navegación mensual / Todo */}
            <View style={pfStyles.card}>
                <View style={pfStyles.sectionHeaderRow}>
                    <View
                        style={[
                            pfStyles.rowWrap,
                            isPhone && { width: '100%', justifyContent: 'space-between', gap: 6 },
                        ]}
                    >
                        {!showAllHistory ? (
                            <>
                                <TouchableOpacity
                                    style={pfStyles.secondaryBtn}
                                    onPress={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                                >
                                    <Text style={pfStyles.secondaryBtnText}>←</Text>
                                </TouchableOpacity>
                                <View
                                    style={[
                                        pfStyles.chip,
                                        pfStyles.chipActive,
                                        isPhone && { flex: 1, alignItems: 'center' },
                                    ]}
                                >
                                    <Text style={[pfStyles.chipText, pfStyles.chipTextActive]}>
                                        {formatMonthTitleEs(monthKey)}
                                    </Text>
                                </View>
                                <TouchableOpacity
                                    style={pfStyles.secondaryBtn}
                                    onPress={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                                >
                                    <Text style={pfStyles.secondaryBtnText}>→</Text>
                                </TouchableOpacity>
                            </>
                        ) : (
                            <Text style={pfStyles.sectionTitle}>Todo el historial de la cuenta</Text>
                        )}
                    </View>

                    <TouchableOpacity
                        style={[pfStyles.chip, showAllHistory && pfStyles.chipGoldActive]}
                        onPress={() => setShowAllHistory((p) => !p)}
                    >
                        <Text
                            style={[
                                pfStyles.chipText,
                                showAllHistory && pfStyles.chipTextActive,
                            ]}
                        >
                            {showAllHistory ? 'Ver por mes' : 'Todo el historial'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Extracto cronológico con saldo corrido estilo Imagen 2 */}
            {ledger.dayGroups.length === 0 ? (
                <View style={pfStyles.emptyBox}>
                    <Text style={pfStyles.emptyTitle}>
                        Sin movimientos en {showAllHistory ? 'esta cuenta' : formatMonthTitleEs(monthKey)}
                    </Text>
                    <Text style={pfStyles.emptyText}>
                        Aquí verás toda la trazabilidad de gastos, ingresos, traslados y
                        transferencias junto con su saldo corrido después de cada operación.
                    </Text>
                </View>
            ) : (
                ledger.dayGroups.map((dayGroup) => (
                    <View key={dayGroup.dateIso} style={pfStyles.card}>
                        {/* Encabezado de fecha + Saldo al cierre del día */}
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                backgroundColor: colors.surfaceSubtle,
                                paddingHorizontal: 12,
                                paddingVertical: 8,
                                borderRadius: 10,
                                borderWidth: 1,
                                borderColor: colors.border,
                            }}
                        >
                            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.atelierBlack }}>
                                {formatPersonalDate(dayGroup.dateIso, preferences.date_format)}
                            </Text>
                            <Text
                                style={{
                                    fontSize: 13.5,
                                    fontWeight: '700',
                                    color:
                                        dayGroup.endOfDayBalance >= 0
                                            ? colors.atelierBlack
                                            : colors.error,
                                }}
                            >
                                Saldo día:{' '}
                                {formatPersonalCurrency(
                                    dayGroup.endOfDayBalance,
                                    preferences.currency_code,
                                )}
                            </Text>
                        </View>

                        {dayGroup.entries.map((entry) => {
                            const isOut = entry.deltaAmount < 0;
                            const isConfirming = confirmDeleteId === entry.movement.id;
                            return (
                                <View
                                    key={entry.movement.id}
                                    style={{
                                        paddingVertical: 10,
                                        borderBottomWidth: 1,
                                        borderBottomColor: colors.border,
                                        gap: 6,
                                    }}
                                >
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 10,
                                        }}
                                    >
                                        {/* Icono vectorial de categoría o traslado */}
                                        <PersonalIconBadge
                                            icon={entry.isTransfer ? 'transfer' : entry.icon}
                                            color={entry.colorHex || colors.champagneGold}
                                            size={40}
                                            iconSize={20}
                                            radius={11}
                                        />

                                        {/* Título, categoría, nota */}
                                        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                                            <Text
                                                style={{
                                                    fontSize: 14,
                                                    fontWeight: '700',
                                                    color: colors.atelierBlack,
                                                }}
                                                numberOfLines={1}
                                            >
                                                {entry.title}
                                            </Text>
                                            <Text
                                                style={{
                                                    fontSize: 12,
                                                    color: colors.textSecondary,
                                                }}
                                                numberOfLines={1}
                                            >
                                                {entry.subtitle}
                                            </Text>
                                            {entry.note ? (
                                                <Text
                                                    style={{
                                                        fontSize: 11.5,
                                                        fontStyle: 'italic',
                                                        color: colors.textMuted,
                                                    }}
                                                    numberOfLines={1}
                                                >
                                                    {entry.note}
                                                </Text>
                                            ) : null}
                                        </View>

                                        {/* Monto + Saldo corrido exacto debajo */}
                                        <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                                            <Text
                                                style={{
                                                    fontSize: 15,
                                                    fontWeight: '700',
                                                    color: isOut ? colors.error : colors.success,
                                                }}
                                            >
                                                {isOut ? '-' : '+'}
                                                {formatPersonalCurrency(
                                                    Math.abs(entry.deltaAmount),
                                                    preferences.currency_code,
                                                )}
                                            </Text>
                                            <Text
                                                style={{
                                                    fontSize: 11.5,
                                                    fontWeight: '600',
                                                    color: colors.textSecondary,
                                                }}
                                            >
                                                {formatPersonalCurrency(
                                                    entry.runningBalanceAfter,
                                                    preferences.currency_code,
                                                )}
                                            </Text>
                                        </View>
                                    </View>

                                    {/* Acciones rápidas de fila */}
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            justifyContent: 'flex-end',
                                            gap: 8,
                                        }}
                                    >
                                        <TouchableOpacity
                                            style={[
                                                pfStyles.secondaryBtn,
                                                { minHeight: 32, paddingVertical: 5, paddingHorizontal: 10 },
                                            ]}
                                            onPress={() => onEditEntry(entry)}
                                        >
                                            <Text style={pfStyles.secondaryBtnText}>
                                                {entry.isTransfer ? 'Editar traslado' : 'Editar'}
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[
                                                pfStyles.dangerBtn,
                                                { minHeight: 32, paddingVertical: 5, paddingHorizontal: 10 },
                                            ]}
                                            onPress={() =>
                                                setConfirmDeleteId(
                                                    isConfirming ? null : entry.movement.id,
                                                )
                                            }
                                        >
                                            <Text style={pfStyles.dangerBtnText}>Eliminar</Text>
                                        </TouchableOpacity>
                                    </View>

                                    {isConfirming ? (
                                        <View style={[pfStyles.errorBanner, pfStyles.sectionHeaderRow]}>
                                            <Text style={[pfStyles.errorBannerText, { flex: 1 }]}>
                                                {entry.isTransfer
                                                    ? '¿Eliminar este traslado? También se eliminará el registro espejo en la otra cuenta.'
                                                    : '¿Confirmas eliminar este movimiento? Se recalculará el saldo corrido.'}
                                            </Text>
                                            <View style={pfStyles.rowWrap}>
                                                <TouchableOpacity
                                                    style={pfStyles.secondaryBtn}
                                                    onPress={() => setConfirmDeleteId(null)}
                                                >
                                                    <Text style={pfStyles.secondaryBtnText}>
                                                        Cancelar
                                                    </Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={[
                                                        pfStyles.primaryBtn,
                                                        { backgroundColor: colors.error },
                                                    ]}
                                                    disabled={deleting}
                                                    onPress={() => void handleDelete(entry.movement.id)}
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
                        })}
                    </View>
                ))
            )}
        </View>
    );
}
