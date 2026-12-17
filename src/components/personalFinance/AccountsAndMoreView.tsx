// ==============================================================================
// ATELIER DIGITAL — M14: CUENTAS PERSONALES Y SECCIÓN "MÁS"
// Archivo: src/components/personalFinance/AccountsAndMoreView.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { colors } from '../../theme/colors';
import {
    PersonalAccount,
    PersonalAccountGroup,
    PersonalAccountType,
    PersonalCategory,
    PersonalContact,
    PersonalContactRole,
    PersonalFinancePreferences,
    PersonalMovement,
    PersonalMovementKind,
    PersonalRecurrence,
    PersonalRecurrenceFrequency,
    PersonalTemplate,
    SavePersonalAccountDTO,
    SavePersonalCategoryDTO,
    SavePersonalContactDTO,
    SavePersonalRecurrenceDTO,
} from '../../types/personalFinance';
import {
    buildPersonalMovementsCsv,
    computeAccountBalances,
    formatPersonalCurrency,
    formatPersonalDate,
    getTodayIsoLocal,
} from '../../utils/personalFinanceEngine';
import {
    AccountActionMenuModal,
    AccountMenuActionType,
} from './AccountActionMenuModal';
import { PersonalAmountField } from './PersonalAmountCalculatorModal';
import { PersonalAtelierIcon, PersonalIconBadge } from './PersonalAtelierIcon';
import { PersonalColorPicker, PersonalIconPicker } from './PersonalFinancePickers';
import {
    ACCOUNT_ICON_CATALOG,
    ACCOUNT_TYPE_LABELS,
    CATEGORY_ICON_CATALOG,
    downloadPersonalCsvWeb,
    FREQUENCY_LABELS,
    getAccountTypeDisplay,
    PersonalDateField,
    pfStyles,
    usePersonalFinanceLayout,
} from './personalFinanceStyles';

interface AccountsSectionProps {
    accounts: PersonalAccount[];
    movements: PersonalMovement[];
    preferences: PersonalFinancePreferences;
    initialEditAccount?: PersonalAccount | null;
    onCreateAccount: (dto: SavePersonalAccountDTO) => Promise<void>;
    onUpdateAccount: (id: string, dto: Partial<SavePersonalAccountDTO>) => Promise<void>;
    onDeleteAccount: (id: string) => Promise<void>;
    onReorderAccounts: (orderedAccountIds: string[]) => Promise<void>;
    onOpenAccountLedger: (account: PersonalAccount) => void;
    onQuickExpenseForAccount: (accountId: string) => void;
    onQuickIncomeForAccount: (accountId: string) => void;
    onOpenTransfer: (mode: 'transfer_to' | 'transfer_from', accountId: string) => void;
}

export function AccountsSection({
    accounts,
    movements,
    preferences,
    initialEditAccount,
    onCreateAccount,
    onUpdateAccount,
    onDeleteAccount,
    onReorderAccounts,
    onOpenAccountLedger,
    onQuickExpenseForAccount,
    onQuickIncomeForAccount,
    onOpenTransfer,
}: AccountsSectionProps) {
    const { isPhone } = usePersonalFinanceLayout();
    const [showInactive, setShowInactive] = useState(preferences.show_inactive_accounts);
    const [groupFilter, setGroupFilter] = useState<'all' | PersonalAccountGroup>('all');

    const [formOpen, setFormOpen] = useState(() => Boolean(initialEditAccount));
    const [editingId, setEditingId] = useState<string | null>(() => initialEditAccount?.id || null);
    const [name, setName] = useState(() => initialEditAccount?.name || '');
    const [accountGroup, setAccountGroup] = useState<PersonalAccountGroup>(
        () =>
            initialEditAccount?.account_group ||
            (initialEditAccount?.account_type === 'pocket' ? 'pocket' : 'account'),
    );
    const [accountType, setAccountType] = useState<PersonalAccountType>(
        () => initialEditAccount?.account_type || 'bank',
    );
    const [customTypeLabel, setCustomTypeLabel] = useState(
        () => initialEditAccount?.custom_type_label || '',
    );
    const [accountIcon, setAccountIcon] = useState(() => initialEditAccount?.icon || 'bank');
    const [accountColor, setAccountColor] = useState(
        () => initialEditAccount?.color_hex || '#A78350',
    );
    const [initialBalanceText, setInitialBalanceText] = useState(() =>
        initialEditAccount ? String(initialEditAccount.initial_balance) : '0',
    );
    const [notes, setNotes] = useState(() => initialEditAccount?.notes || '');
    const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    // Menú 3 punticos verticales (⋮)
    const [menuAccount, setMenuAccount] = useState<PersonalAccount | null>(null);

    const { items: accountBalances, totals } = useMemo(
        () => computeAccountBalances(accounts, movements),
        [accounts, movements],
    );

    const visibleItems = useMemo(() => {
        return accountBalances.filter((item) => {
            if (!showInactive && !item.account.is_active) return false;
            if (groupFilter === 'account' && item.account.account_group === 'pocket') return false;
            if (groupFilter === 'pocket' && item.account.account_group !== 'pocket') return false;
            return true;
        });
    }, [accountBalances, showInactive, groupFilter]);

    const resetForm = () => {
        setEditingId(null);
        setName('');
        setAccountGroup('account');
        setAccountType('bank');
        setCustomTypeLabel('');
        setAccountIcon('bank');
        setAccountColor('#A78350');
        setInitialBalanceText('0');
        setNotes('');
        setConfirmDeleteAccount(false);
        setFormOpen(false);
    };

    const startNewAccount = (presetGroup: PersonalAccountGroup = 'account') => {
        setEditingId(null);
        setName('');
        setAccountGroup(presetGroup);
        setAccountType(presetGroup === 'pocket' ? 'pocket' : 'bank');
        setCustomTypeLabel('');
        setAccountIcon(presetGroup === 'pocket' ? 'pocket' : 'bank');
        setAccountColor(presetGroup === 'pocket' ? '#2E7D6B' : '#A78350');
        setInitialBalanceText('0');
        setNotes('');
        setConfirmDeleteAccount(false);
        setError(null);
        setSuccess(null);
        setFormOpen(true);
    };

    const startEdit = (acc: PersonalAccount) => {
        setEditingId(acc.id);
        setName(acc.name);
        setAccountGroup(acc.account_group || (acc.account_type === 'pocket' ? 'pocket' : 'account'));
        setAccountType(acc.account_type);
        setCustomTypeLabel(acc.custom_type_label || '');
        setAccountIcon(acc.icon || 'bank');
        setAccountColor(acc.color_hex || '#A78350');
        setInitialBalanceText(String(acc.initial_balance));
        setNotes(acc.notes || '');
        setConfirmDeleteAccount(false);
        setError(null);
        setSuccess(null);
        setFormOpen(true);
    };

    const handleSave = async () => {
        const cleanName = name.trim();
        if (!cleanName) {
            setError('Escribe el nombre de la cuenta o bolsillo.');
            return;
        }
        if (accountType === 'custom' && !customTypeLabel.trim()) {
            setError('Escribe el nombre de tu tipo de cuenta personalizado.');
            return;
        }
        const initialVal = Number((initialBalanceText || '0').replace(/,/g, '.').trim());
        if (!Number.isFinite(initialVal)) {
            setError('El saldo inicial debe ser un número válido.');
            return;
        }

        try {
            setSaving(true);
            setError(null);
            const dto: SavePersonalAccountDTO = {
                name: cleanName,
                account_group: accountGroup,
                account_type: accountType,
                custom_type_label: accountType === 'custom' ? customTypeLabel.trim() : null,
                icon: accountIcon,
                color_hex: accountColor,
                initial_balance: initialVal,
                notes: notes.trim() || null,
            };

            if (editingId) {
                await onUpdateAccount(editingId, dto);
                setSuccess('Cuenta actualizada y saldo recalculado.');
            } else {
                await onCreateAccount({
                    ...dto,
                    display_order: accountBalances.length + 1,
                });
                setSuccess(
                    accountGroup === 'pocket'
                        ? 'Nuevo bolsillo creado.'
                        : 'Nueva cuenta creada.',
                );
            }
            resetForm();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'No se pudo guardar la cuenta.');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteEditingAccount = async () => {
        if (!editingId) return;
        try {
            setSaving(true);
            setError(null);
            await onDeleteAccount(editingId);
            setSuccess('Cuenta eliminada.');
            resetForm();
        } catch (err: unknown) {
            setConfirmDeleteAccount(false);
            setError(err instanceof Error ? err.message : 'No se pudo eliminar la cuenta.');
        } finally {
            setSaving(false);
        }
    };

    const handleMenuAction = (action: AccountMenuActionType, acc: PersonalAccount) => {
        setMenuAccount(null);
        if (action === 'add_expense') {
            onQuickExpenseForAccount(acc.id);
        } else if (action === 'add_income') {
            onQuickIncomeForAccount(acc.id);
        } else if (action === 'edit_delete') {
            startEdit(acc);
        } else if (action === 'transfer_to') {
            onOpenTransfer('transfer_to', acc.id);
        } else if (action === 'transfer_from') {
            onOpenTransfer('transfer_from', acc.id);
        }
    };

    const handleMoveAccountPosition = async (
        accountId: string,
        direction: 'up' | 'down' | 'top' | 'bottom',
    ) => {
        const ids = accountBalances.map((it) => it.account.id);
        const idx = ids.indexOf(accountId);
        if (idx === -1) return;
        const nextIds = ids.slice();
        const [moved] = nextIds.splice(idx, 1);

        if (direction === 'up') {
            nextIds.splice(Math.max(0, idx - 1), 0, moved);
        } else if (direction === 'down') {
            nextIds.splice(Math.min(nextIds.length, idx + 1), 0, moved);
        } else if (direction === 'top') {
            nextIds.unshift(moved);
        } else {
            nextIds.push(moved);
        }

        await onReorderAccounts(nextIds);
        setSuccess('Orden de cuentas actualizado.');
    };

    const menuAccountIndex = menuAccount
        ? accountBalances.findIndex((i) => i.account.id === menuAccount.id)
        : 0;

    return (
        <View style={{ gap: isPhone ? 12 : 16 }}>
            {/* Cabecera Obsidian con total + Cuentas Normales vs Bolsillos */}
            <View
                style={[
                    pfStyles.card,
                    isPhone && { padding: 14 },
                    { backgroundColor: colors.atelierBlack, borderColor: '#2D2721' },
                ]}
            >
                <View style={pfStyles.sectionHeaderRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={pfStyles.heroEyebrow}>CUENTAS Y BOLSILLOS PERSONALES</Text>
                        <Text
                            style={{
                                fontSize: isPhone ? 24 : 28,
                                fontWeight: '700',
                                color: '#9BD5A7',
                                marginTop: 3,
                            }}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(totals.activeBalance, preferences.currency_code)}
                        </Text>
                        <Text style={{ fontSize: 12, color: '#CFC5B8', marginTop: 2 }}>
                            {totals.activeCount} activas · {totals.inactiveCount} inactivas · Toca una
                            cuenta para ver su extracto o ⋮ para opciones.
                        </Text>
                    </View>

                    <TouchableOpacity
                        style={[pfStyles.goldBtn, isPhone && { width: '100%' }]}
                        onPress={() => (formOpen ? resetForm() : startNewAccount('account'))}
                    >
                        <Text style={pfStyles.goldBtnText}>
                            {formOpen ? 'Cerrar formulario' : '+ Añadir cuenta / bolsillo'}
                        </Text>
                    </TouchableOpacity>
                </View>

                <View style={[pfStyles.kpiGrid, isPhone && { gap: 8 }]}>
                    <View
                        style={[
                            pfStyles.kpiCard,
                            isPhone && { width: '48.2%', flexGrow: 0, flexBasis: 'auto', minWidth: 0 },
                        ]}
                    >
                        <Text style={pfStyles.kpiLabel}>Cuentas Normales</Text>
                        <Text
                            style={[pfStyles.kpiValue, isPhone && { fontSize: 16 }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(
                                totals.normalAccountsBalance,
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
                        <Text style={pfStyles.kpiLabel}>Bolsillos / Apartados</Text>
                        <Text
                            style={[
                                pfStyles.kpiValue,
                                isPhone && { fontSize: 16 },
                                { color: colors.champagneGold },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatPersonalCurrency(
                                totals.pocketsBalance,
                                preferences.currency_code,
                            )}
                        </Text>
                    </View>
                </View>
            </View>

            {/* Filtros de grupo e inactivas */}
            <View style={pfStyles.card}>
                <ScrollView
                    horizontal={isPhone}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={
                        isPhone ? { flexDirection: 'row', gap: 8 } : pfStyles.rowWrap
                    }
                >
                    <TouchableOpacity
                        style={[pfStyles.chip, groupFilter === 'all' && pfStyles.chipActive]}
                        onPress={() => setGroupFilter('all')}
                    >
                        <Text
                            style={[
                                pfStyles.chipText,
                                groupFilter === 'all' && pfStyles.chipTextActive,
                            ]}
                        >
                            Todas ({accountBalances.length})
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[
                            pfStyles.chip,
                            groupFilter === 'account' && pfStyles.chipActive,
                            { flexDirection: 'row', alignItems: 'center', gap: 6 },
                        ]}
                        onPress={() => setGroupFilter('account')}
                    >
                        <PersonalAtelierIcon
                            icon="bank"
                            color={groupFilter === 'account' ? colors.ivoryWarm : colors.bronze}
                            size={14}
                        />
                        <Text
                            style={[
                                pfStyles.chipText,
                                groupFilter === 'account' && pfStyles.chipTextActive,
                            ]}
                        >
                            Cuentas Normales
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[
                            pfStyles.chip,
                            groupFilter === 'pocket' && pfStyles.chipActive,
                            { flexDirection: 'row', alignItems: 'center', gap: 6 },
                        ]}
                        onPress={() => setGroupFilter('pocket')}
                    >
                        <PersonalAtelierIcon
                            icon="pocket"
                            color={groupFilter === 'pocket' ? colors.ivoryWarm : colors.bronze}
                            size={14}
                        />
                        <Text
                            style={[
                                pfStyles.chipText,
                                groupFilter === 'pocket' && pfStyles.chipTextActive,
                            ]}
                        >
                            Bolsillos
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[pfStyles.chip, showInactive && pfStyles.chipGoldActive]}
                        onPress={() => setShowInactive((p) => !p)}
                    >
                        <Text
                            style={[
                                pfStyles.chipText,
                                showInactive && pfStyles.chipTextActive,
                            ]}
                        >
                            {showInactive
                                ? '✓ Mostrando inactivas'
                                : `Ver inactivas (${totals.inactiveCount})`}
                        </Text>
                    </TouchableOpacity>
                </ScrollView>

                {error ? (
                    <View style={pfStyles.errorBanner}>
                        <Text style={pfStyles.errorBannerText}>{error}</Text>
                    </View>
                ) : null}
                {success ? (
                    <View style={pfStyles.successBanner}>
                        <Text style={pfStyles.successBannerText}>{success}</Text>
                    </View>
                ) : null}

                {/* Formulario Crear / Editar Cuenta o Bolsillo */}
                {formOpen ? (
                    <View style={[pfStyles.cardSubtle, { marginTop: 4, gap: 12 }]}>
                        <Text style={pfStyles.sectionTitle}>
                            {editingId ? 'Editar / Eliminar Cuenta' : 'Nueva Cuenta o Bolsillo'}
                        </Text>

                        {/* Clasificación: Cuenta normal vs Bolsillo */}
                        <View style={pfStyles.fieldBlock}>
                            <Text style={pfStyles.inputLabel}>Clasificación</Text>
                            <View style={pfStyles.rowWrap}>
                                <TouchableOpacity
                                    style={[
                                        pfStyles.chip,
                                        accountGroup === 'account' && pfStyles.chipActive,
                                        { flexDirection: 'row', alignItems: 'center', gap: 6 },
                                    ]}
                                    onPress={() => {
                                        setAccountGroup('account');
                                        if (accountType === 'pocket') setAccountType('bank');
                                    }}
                                >
                                    <PersonalAtelierIcon
                                        icon="bank"
                                        color={
                                            accountGroup === 'account'
                                                ? colors.ivoryWarm
                                                : colors.bronze
                                        }
                                        size={14}
                                    />
                                    <Text
                                        style={[
                                            pfStyles.chipText,
                                            accountGroup === 'account' && pfStyles.chipTextActive,
                                        ]}
                                    >
                                        Cuenta Normal
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[
                                        pfStyles.chip,
                                        accountGroup === 'pocket' && pfStyles.chipActive,
                                        { flexDirection: 'row', alignItems: 'center', gap: 6 },
                                    ]}
                                    onPress={() => {
                                        setAccountGroup('pocket');
                                        setAccountType('pocket');
                                        if (accountIcon === 'bank' || accountIcon === '🏦') {
                                            setAccountIcon('pocket');
                                        }
                                    }}
                                >
                                    <PersonalAtelierIcon
                                        icon="pocket"
                                        color={
                                            accountGroup === 'pocket'
                                                ? colors.ivoryWarm
                                                : colors.bronze
                                        }
                                        size={14}
                                    />
                                    <Text
                                        style={[
                                            pfStyles.chipText,
                                            accountGroup === 'pocket' && pfStyles.chipTextActive,
                                        ]}
                                    >
                                        Bolsillo / Apartado
                                    </Text>
                                </TouchableOpacity>
                            </View>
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
                                    isPhone ? { width: '100%' } : { minWidth: 210 },
                                ]}
                            >
                                <Text style={pfStyles.inputLabel}>Nombre *</Text>
                                <TextInput
                                    style={pfStyles.input}
                                    value={name}
                                    onChangeText={setName}
                                    placeholder={
                                        accountGroup === 'pocket'
                                            ? 'Ej: Bolsillo Viajes, Arreglo Apto, Prima'
                                            : 'Ej: Bancolombia, Efectivo, Nequi'
                                    }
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
                                    label={`Saldo inicial (${preferences.currency_code})`}
                                    value={initialBalanceText}
                                    onChangeText={setInitialBalanceText}
                                    currencyCode={preferences.currency_code}
                                    placeholder="0"
                                />
                            </View>
                        </View>

                        <View style={pfStyles.fieldBlock}>
                            <Text style={pfStyles.inputLabel}>Tipo de cuenta (o agrega uno propio)</Text>
                            <View style={pfStyles.rowWrap}>
                                {(Object.keys(ACCOUNT_TYPE_LABELS) as PersonalAccountType[]).map(
                                    (t) => (
                                        <TouchableOpacity
                                            key={t}
                                            style={[
                                                pfStyles.chip,
                                                accountType === t && pfStyles.chipActive,
                                            ]}
                                            onPress={() => setAccountType(t)}
                                        >
                                            <Text
                                                style={[
                                                    pfStyles.chipText,
                                                    accountType === t && pfStyles.chipTextActive,
                                                ]}
                                            >
                                                {ACCOUNT_TYPE_LABELS[t]}
                                            </Text>
                                        </TouchableOpacity>
                                    ),
                                )}
                            </View>
                        </View>

                        {accountType === 'custom' ? (
                            <View style={pfStyles.fieldBlock}>
                                <Text style={pfStyles.inputLabel}>Nombre de tu tipo personalizado *</Text>
                                <TextInput
                                    style={pfStyles.input}
                                    value={customTypeLabel}
                                    onChangeText={setCustomTypeLabel}
                                    placeholder="Ej: Cooperativa, Fiducuenta, Fondo Privado..."
                                    placeholderTextColor={colors.textMuted}
                                />
                            </View>
                        ) : null}

                        <PersonalIconPicker
                            label="Icono de la cuenta / bolsillo"
                            options={ACCOUNT_ICON_CATALOG}
                            selectedIcon={accountIcon}
                            accentColor={accountColor}
                            onSelect={setAccountIcon}
                        />

                        <PersonalColorPicker
                            label="Color distintivo"
                            selectedColor={accountColor}
                            onSelect={setAccountColor}
                        />

                        <View style={pfStyles.fieldBlock}>
                            <Text style={pfStyles.inputLabel}>Notas (opcional)</Text>
                            <TextInput
                                style={pfStyles.input}
                                value={notes}
                                onChangeText={setNotes}
                                placeholder="Observación breve de la cuenta o bolsillo..."
                                placeholderTextColor={colors.textMuted}
                            />
                        </View>

                        {editingId && confirmDeleteAccount ? (
                            <View style={[pfStyles.errorBanner, pfStyles.sectionHeaderRow]}>
                                <Text style={[pfStyles.errorBannerText, { flex: 1 }]}>
                                    ¿Eliminar definitivamente “{name}”? Solo es posible si aún no
                                    tiene movimientos registrados.
                                </Text>
                                <View style={pfStyles.rowWrap}>
                                    <TouchableOpacity
                                        style={pfStyles.secondaryBtn}
                                        onPress={() => setConfirmDeleteAccount(false)}
                                    >
                                        <Text style={pfStyles.secondaryBtnText}>Cancelar</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[pfStyles.primaryBtn, { backgroundColor: colors.error }]}
                                        disabled={saving}
                                        onPress={() => void handleDeleteEditingAccount()}
                                    >
                                        <Text style={pfStyles.primaryBtnText}>Sí, eliminar</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ) : null}

                        <View style={[pfStyles.rowWrap, { justifyContent: 'space-between' }]}>
                            {editingId && !confirmDeleteAccount ? (
                                <TouchableOpacity
                                    style={pfStyles.dangerBtn}
                                    onPress={() => setConfirmDeleteAccount(true)}
                                >
                                    <Text style={pfStyles.dangerBtnText}>Eliminar cuenta</Text>
                                </TouchableOpacity>
                            ) : (
                                <View />
                            )}

                            <View style={pfStyles.rowWrap}>
                                <TouchableOpacity style={pfStyles.secondaryBtn} onPress={resetForm}>
                                    <Text style={pfStyles.secondaryBtnText}>Cancelar</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={pfStyles.primaryBtn}
                                    disabled={saving}
                                    onPress={() => void handleSave()}
                                >
                                    <Text style={pfStyles.primaryBtnText}>
                                        {saving
                                            ? 'Guardando...'
                                            : editingId
                                              ? 'Guardar Cambios'
                                              : '+ Crear'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                ) : null}
            </View>

            {/* Listado moderno estilo Imagen 4 (checkbox verde + saldo a la derecha + ⋮ + tap al extracto) */}
            {visibleItems.length === 0 ? (
                <View style={pfStyles.emptyBox}>
                    <Text style={pfStyles.emptyTitle}>No hay cuentas o bolsillos visibles</Text>
                    <Text style={pfStyles.emptyText}>
                        Toca “+ Añadir cuenta / bolsillo” para crear tu primera cuenta real (ej.
                        Bancolombia, Efectivo, Nequi o un Bolsillo de ahorros).
                    </Text>
                </View>
            ) : (
                <View style={{ gap: 10 }}>
                    {visibleItems.map((item) => {
                        const { account } = item;
                        const isActive = account.is_active;
                        const isPocket = account.account_group === 'pocket';
                        return (
                            <View
                                key={account.id}
                                style={[
                                    pfStyles.card,
                                    {
                                        paddingVertical: 13,
                                        paddingHorizontal: 14,
                                        backgroundColor: isActive ? colors.surface : '#EAE5DC',
                                        opacity: isActive ? 1 : 0.72,
                                    },
                                ]}
                            >
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: 10,
                                    }}
                                >
                                    {/* Checkbox activar/desactivar como Imagen 4 */}
                                    <TouchableOpacity
                                        onPress={() =>
                                            void onUpdateAccount(account.id, {
                                                is_active: !isActive,
                                            })
                                        }
                                        accessibilityLabel={
                                            isActive ? 'Desactivar cuenta' : 'Activar cuenta'
                                        }
                                        style={{
                                            width: 28,
                                            height: 28,
                                            borderRadius: 7,
                                            borderWidth: 2,
                                            borderColor: isActive ? colors.success : colors.textMuted,
                                            backgroundColor: isActive
                                                ? colors.successBg
                                                : 'transparent',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0,
                                        }}
                                    >
                                        {isActive ? (
                                            <Text
                                                style={{
                                                    fontSize: 16,
                                                    fontWeight: '700',
                                                    color: colors.success,
                                                }}
                                            >
                                                ✓
                                            </Text>
                                        ) : null}
                                    </TouchableOpacity>

                                    {/* Área tocable: abre Extracto / Trazabilidad Completa */}
                                    <TouchableOpacity
                                        activeOpacity={0.75}
                                        onPress={() => onOpenAccountLedger(account)}
                                        style={{
                                            flex: 1,
                                            minWidth: 0,
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            gap: 10,
                                        }}
                                    >
                                        <PersonalIconBadge
                                            icon={account.icon || (isPocket ? 'pocket' : 'bank')}
                                            color={account.color_hex || colors.champagneGold}
                                            size={38}
                                            iconSize={20}
                                            radius={11}
                                        />

                                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                                            <Text
                                                style={{
                                                    fontSize: 15,
                                                    fontWeight: '700',
                                                    color: colors.atelierBlack,
                                                    textDecorationLine: isActive
                                                        ? 'none'
                                                        : 'line-through',
                                                }}
                                                numberOfLines={1}
                                            >
                                                {account.name}
                                            </Text>
                                            <Text
                                                style={{
                                                    fontSize: 11.5,
                                                    color: colors.textSecondary,
                                                    textDecorationLine: isActive
                                                        ? 'none'
                                                        : 'line-through',
                                                }}
                                                numberOfLines={1}
                                            >
                                                {isPocket ? 'Bolsillo' : 'Cuenta'} ·{' '}
                                                {getAccountTypeDisplay(account)} · Inicial{' '}
                                                {formatPersonalCurrency(
                                                    account.initial_balance,
                                                    preferences.currency_code,
                                                )}
                                            </Text>
                                            <Text
                                                style={{
                                                    fontSize: 11,
                                                    color: colors.bronze,
                                                    fontWeight: '600',
                                                }}
                                            >
                                                Tocar para ver extracto ({item.movementCount} mov.) →
                                            </Text>
                                        </View>

                                        <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                                            <Text
                                                style={{
                                                    fontSize: isPhone ? 14 : 16,
                                                    fontWeight: '700',
                                                    color:
                                                        item.currentBalance >= 0
                                                            ? colors.success
                                                            : colors.error,
                                                    textDecorationLine: isActive
                                                        ? 'none'
                                                        : 'line-through',
                                                }}
                                                numberOfLines={1}
                                            >
                                                {formatPersonalCurrency(
                                                    item.currentBalance,
                                                    preferences.currency_code,
                                                )}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>

                                    {/* Botón 3 punticos verticales (⋮) */}
                                    <TouchableOpacity
                                        onPress={() => setMenuAccount(account)}
                                        accessibilityLabel={`Opciones de ${account.name}`}
                                        style={{
                                            width: 34,
                                            height: 40,
                                            borderRadius: 9,
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            backgroundColor: colors.surfaceSubtle,
                                            borderWidth: 1,
                                            borderColor: colors.border,
                                            flexShrink: 0,
                                        }}
                                    >
                                        <Text
                                            style={{
                                                fontSize: 18,
                                                fontWeight: '700',
                                                color: colors.atelierBlack,
                                            }}
                                        >
                                            ⋮
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        );
                    })}
                </View>
            )}

            <AccountActionMenuModal
                visible={Boolean(menuAccount)}
                account={menuAccount}
                accountIndex={menuAccountIndex}
                totalAccounts={accountBalances.length}
                onClose={() => setMenuAccount(null)}
                onSelectAction={handleMenuAction}
                onMoveStep={handleMoveAccountPosition}
            />
        </View>
    );
}

interface MoreSectionProps {
    categories: PersonalCategory[];
    contacts: PersonalContact[];
    templates: PersonalTemplate[];
    recurrences: PersonalRecurrence[];
    accounts: PersonalAccount[];
    movements: PersonalMovement[];
    preferences: PersonalFinancePreferences;
    onCreateCategory: (dto: SavePersonalCategoryDTO) => Promise<PersonalCategory>;
    onUpdateCategory: (id: string, dto: Partial<SavePersonalCategoryDTO>) => Promise<void>;
    onSeedSuggestedCategories: () => Promise<void>;
    onCreateContact: (dto: SavePersonalContactDTO) => Promise<void>;
    onUpdateContact: (id: string, dto: Partial<SavePersonalContactDTO>) => Promise<void>;
    onDeleteTemplate: (id: string) => Promise<void>;
    onUseTemplate: (tpl: PersonalTemplate) => void;
    onUpdateRecurrence: (id: string, dto: Partial<SavePersonalRecurrenceDTO>) => Promise<void>;
    onDeleteRecurrence: (id: string) => Promise<void>;
    onSyncRecurrencesNow: () => Promise<number>;
}

export function MoreSection({
    categories,
    contacts,
    templates,
    recurrences,
    accounts,
    movements,
    preferences,
    onCreateCategory,
    onUpdateCategory,
    onSeedSuggestedCategories,
    onCreateContact,
    onUpdateContact,
    onDeleteTemplate,
    onUseTemplate,
    onUpdateRecurrence,
    onDeleteRecurrence,
    onSyncRecurrencesNow,
}: MoreSectionProps) {
    const { isPhone } = usePersonalFinanceLayout();
    const [subTab, setSubTab] = useState<'categories' | 'contacts' | 'templates' | 'recurrences'>(
        'categories',
    );
    const [catKind, setCatKind] = useState<PersonalMovementKind>('expense');
    const [editingCatId, setEditingCatId] = useState<string | null>(null);
    const [catName, setCatName] = useState('');
    const [catIcon, setCatIcon] = useState('grocery');
    const [catColor, setCatColor] = useState('#A78350');

    const [contactRole, setContactRole] = useState<PersonalContactRole>('beneficiary');
    const [editingContactId, setEditingContactId] = useState<string | null>(null);
    const [contactName, setContactName] = useState('');

    // Edición de regla futura de repetición
    const [editingRecId, setEditingRecId] = useState<string | null>(null);
    const [recAmountText, setRecAmountText] = useState('');
    const [recFreq, setRecFreq] = useState<PersonalRecurrenceFrequency>('monthly');
    const [recEndDate, setRecEndDate] = useState('');

    const [statusMsg, setStatusMsg] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const accountsMap = useMemo(() => {
        const m = new Map<string, string>();
        for (const a of accounts) m.set(a.id, a.name);
        return m;
    }, [accounts]);

    const handleSaveCategory = async () => {
        if (!catName.trim()) {
            setErrorMsg('Escribe el nombre de la categoría.');
            return;
        }
        try {
            setErrorMsg(null);
            if (editingCatId) {
                await onUpdateCategory(editingCatId, {
                    name: catName.trim(),
                    icon: catIcon,
                    color_hex: catColor,
                });
                setStatusMsg('Categoría actualizada.');
            } else {
                await onCreateCategory({
                    kind: catKind,
                    name: catName.trim(),
                    icon: catIcon,
                    color_hex: catColor,
                });
                setStatusMsg('Categoría creada.');
            }
            setEditingCatId(null);
            setCatName('');
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'Error guardando categoría.');
        }
    };

    const handleSaveContact = async () => {
        if (!contactName.trim()) {
            setErrorMsg('Escribe el nombre del beneficiario o pagador.');
            return;
        }
        try {
            setErrorMsg(null);
            if (editingContactId) {
                await onUpdateContact(editingContactId, { name: contactName.trim() });
                setStatusMsg('Registro actualizado.');
            } else {
                await onCreateContact({ contact_role: contactRole, name: contactName.trim() });
                setStatusMsg('Contacto agregado.');
            }
            setEditingContactId(null);
            setContactName('');
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'Error guardando contacto.');
        }
    };

    const handleExportAllCsv = () => {
        const csv = buildPersonalMovementsCsv(movements, accounts, categories, preferences);
        const ok = downloadPersonalCsvWeb(
            csv,
            `m14_todos_movimientos_${getTodayIsoLocal()}.csv`,
        );
        setStatusMsg(
            ok
                ? `Exportados ${movements.length} movimientos históricos a CSV.`
                : 'Exportación CSV disponible en navegador web.',
        );
    };

    return (
        <View style={{ gap: 14 }}>
            <View style={pfStyles.card}>
                <View style={pfStyles.sectionHeaderRow}>
                    <View>
                        <Text style={pfStyles.sectionTitle}>Más Herramientas de M14</Text>
                        <Text style={pfStyles.sectionSubtitle}>
                            Categorías personales, beneficiarios/pagadores, plantillas, repeticiones y
                            exportación CSV.
                        </Text>
                    </View>
                    <TouchableOpacity
                        style={pfStyles.secondaryBtn}
                        onPress={handleExportAllCsv}
                        disabled={movements.length === 0}
                    >
                        <Text style={pfStyles.secondaryBtnText}>Exportar todo a CSV</Text>
                    </TouchableOpacity>
                </View>

                <ScrollView
                    horizontal={isPhone}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={
                        isPhone ? { flexDirection: 'row', gap: 8 } : pfStyles.rowWrap
                    }
                >
                    {[
                        { key: 'categories' as const, label: `Categorías (${categories.length})` },
                        {
                            key: 'contacts' as const,
                            label: `Beneficiarios & Pagadores (${contacts.length})`,
                        },
                        { key: 'templates' as const, label: `Plantillas (${templates.length})` },
                        {
                            key: 'recurrences' as const,
                            label: `Repeticiones (${recurrences.length})`,
                        },
                    ].map((tab) => (
                        <TouchableOpacity
                            key={tab.key}
                            style={[pfStyles.chip, subTab === tab.key && pfStyles.chipActive]}
                            onPress={() => {
                                setSubTab(tab.key);
                                setErrorMsg(null);
                                setStatusMsg(null);
                            }}
                        >
                            <Text
                                style={[
                                    pfStyles.chipText,
                                    subTab === tab.key && pfStyles.chipTextActive,
                                ]}
                            >
                                {tab.label}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>

                {errorMsg ? (
                    <View style={pfStyles.errorBanner}>
                        <Text style={pfStyles.errorBannerText}>{errorMsg}</Text>
                    </View>
                ) : null}
                {statusMsg ? (
                    <View style={pfStyles.successBanner}>
                        <Text style={pfStyles.successBannerText}>{statusMsg}</Text>
                    </View>
                ) : null}
            </View>

            {/* Sub-tab Categorías */}
            {subTab === 'categories' ? (
                <View style={pfStyles.card}>
                    <View style={pfStyles.sectionHeaderRow}>
                        <View style={pfStyles.rowWrap}>
                            <TouchableOpacity
                                style={[
                                    pfStyles.chip,
                                    catKind === 'expense' && pfStyles.chipActive,
                                ]}
                                onPress={() => {
                                    setCatKind('expense');
                                    setEditingCatId(null);
                                }}
                            >
                                <Text
                                    style={[
                                        pfStyles.chipText,
                                        catKind === 'expense' && pfStyles.chipTextActive,
                                    ]}
                                >
                                    Categorías de Gastos
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    pfStyles.chip,
                                    catKind === 'income' && pfStyles.chipActive,
                                ]}
                                onPress={() => {
                                    setCatKind('income');
                                    setEditingCatId(null);
                                }}
                            >
                                <Text
                                    style={[
                                        pfStyles.chipText,
                                        catKind === 'income' && pfStyles.chipTextActive,
                                    ]}
                                >
                                    Categorías de Ingresos
                                </Text>
                            </TouchableOpacity>
                        </View>
                        {categories.length === 0 ? (
                            <TouchableOpacity
                                style={pfStyles.goldBtn}
                                onPress={async () => {
                                    await onSeedSuggestedCategories();
                                    setStatusMsg('Categorías personales sugeridas creadas.');
                                }}
                            >
                                <Text style={pfStyles.goldBtnText}>Cargar sugerencias personales</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    <View style={pfStyles.cardSubtle}>
                        <View style={pfStyles.rowWrap}>
                            <TextInput
                                style={[pfStyles.input, { flex: 1, minWidth: 190 }]}
                                value={catName}
                                onChangeText={setCatName}
                                placeholder={
                                    catKind === 'expense'
                                        ? 'Ej: Supermercado, Transporte, Café'
                                        : 'Ej: Honorarios personales, Dividendos'
                                }
                                placeholderTextColor={colors.textMuted}
                            />
                            <TouchableOpacity style={pfStyles.primaryBtn} onPress={handleSaveCategory}>
                                <Text style={pfStyles.primaryBtnText}>
                                    {editingCatId ? 'Guardar' : '+ Crear Categoría'}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <PersonalIconPicker
                            label="Icono representativo (con descripción)"
                            options={CATEGORY_ICON_CATALOG}
                            selectedIcon={catIcon}
                            accentColor={catColor}
                            onSelect={setCatIcon}
                        />

                        <PersonalColorPicker
                            label="Color de categoría (24 tonos + selector libre)"
                            selectedColor={catColor}
                            onSelect={setCatColor}
                        />
                    </View>

                    {categories
                        .filter((c) => c.kind === catKind)
                        .map((cat) => (
                            <View
                                key={cat.id}
                                style={[
                                    pfStyles.sectionHeaderRow,
                                    {
                                        paddingVertical: 10,
                                        borderBottomWidth: 1,
                                        borderBottomColor: colors.border,
                                        opacity: cat.is_active ? 1 : 0.6,
                                    },
                                ]}
                            >
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                                    <PersonalIconBadge
                                        icon={cat.icon}
                                        color={cat.color_hex || colors.champagneGold}
                                        size={34}
                                        iconSize={18}
                                        radius={10}
                                    />
                                    <Text style={{ fontSize: 14, fontWeight: '600', color: colors.atelierBlack }}>
                                        {cat.name} {!cat.is_active ? '(Inactiva)' : ''}
                                    </Text>
                                </View>
                                <View style={pfStyles.rowWrap}>
                                    <TouchableOpacity
                                        style={pfStyles.secondaryBtn}
                                        onPress={() => {
                                            setEditingCatId(cat.id);
                                            setCatName(cat.name);
                                            setCatIcon(cat.icon);
                                            setCatColor(cat.color_hex);
                                        }}
                                    >
                                        <Text style={pfStyles.secondaryBtnText}>Editar</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={pfStyles.secondaryBtn}
                                        onPress={() =>
                                            onUpdateCategory(cat.id, { is_active: !cat.is_active })
                                        }
                                    >
                                        <Text style={pfStyles.secondaryBtnText}>
                                            {cat.is_active ? 'Desactivar' : 'Activar'}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ))}
                </View>
            ) : null}

            {/* Sub-tab Beneficiarios & Pagadores */}
            {subTab === 'contacts' ? (
                <View style={pfStyles.card}>
                    <View style={pfStyles.rowWrap}>
                        <TouchableOpacity
                            style={[
                                pfStyles.chip,
                                contactRole === 'beneficiary' && pfStyles.chipActive,
                            ]}
                            onPress={() => {
                                setContactRole('beneficiary');
                                setEditingContactId(null);
                            }}
                        >
                            <Text
                                style={[
                                    pfStyles.chipText,
                                    contactRole === 'beneficiary' && pfStyles.chipTextActive,
                                ]}
                            >
                                Beneficiarios (Gastos)
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                pfStyles.chip,
                                contactRole === 'payer' && pfStyles.chipActive,
                            ]}
                            onPress={() => {
                                setContactRole('payer');
                                setEditingContactId(null);
                            }}
                        >
                            <Text
                                style={[
                                    pfStyles.chipText,
                                    contactRole === 'payer' && pfStyles.chipTextActive,
                                ]}
                            >
                                Pagadores (Ingresos)
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <View style={pfStyles.rowWrap}>
                        <TextInput
                            style={[pfStyles.input, { flex: 1, minWidth: 200 }]}
                            value={contactName}
                            onChangeText={setContactName}
                            placeholder={
                                contactRole === 'beneficiary'
                                    ? 'Ej: Carulla, Clínica, Administración edificio'
                                    : 'Ej: By Katherine Carroll (Retiro), Cliente o Banco'
                            }
                            placeholderTextColor={colors.textMuted}
                        />
                        <TouchableOpacity style={pfStyles.primaryBtn} onPress={handleSaveContact}>
                            <Text style={pfStyles.primaryBtnText}>
                                {editingContactId ? 'Actualizar' : '+ Agregar'}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {contacts
                        .filter((c) => c.contact_role === contactRole)
                        .map((c) => (
                            <View
                                key={c.id}
                                style={[
                                    pfStyles.sectionHeaderRow,
                                    {
                                        paddingVertical: 10,
                                        borderBottomWidth: 1,
                                        borderBottomColor: colors.border,
                                        opacity: c.is_active ? 1 : 0.6,
                                    },
                                ]}
                            >
                                <Text style={{ fontSize: 14, fontWeight: '600', color: colors.atelierBlack }}>
                                    {c.name} {!c.is_active ? '(Inactivo)' : ''}
                                </Text>
                                <View style={pfStyles.rowWrap}>
                                    <TouchableOpacity
                                        style={pfStyles.secondaryBtn}
                                        onPress={() => {
                                            setEditingContactId(c.id);
                                            setContactName(c.name);
                                        }}
                                    >
                                        <Text style={pfStyles.secondaryBtnText}>Editar</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={pfStyles.secondaryBtn}
                                        onPress={() =>
                                            onUpdateContact(c.id, { is_active: !c.is_active })
                                        }
                                    >
                                        <Text style={pfStyles.secondaryBtnText}>
                                            {c.is_active ? 'Desactivar' : 'Activar'}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ))}
                </View>
            ) : null}

            {/* Sub-tab Plantillas */}
            {subTab === 'templates' ? (
                <View style={pfStyles.card}>
                    {templates.length === 0 ? (
                        <Text style={pfStyles.emptyText}>
                            Aún no tienes plantillas. Al registrar un gasto o ingreso marca “Guardar
                            como plantilla” para reutilizarlo en 1 clic.
                        </Text>
                    ) : (
                        templates.map((tpl) => (
                            <View
                                key={tpl.id}
                                style={[
                                    pfStyles.sectionHeaderRow,
                                    {
                                        paddingVertical: 10,
                                        borderBottomWidth: 1,
                                        borderBottomColor: colors.border,
                                    },
                                ]}
                            >
                                <View>
                                    <Text style={{ fontSize: 14, fontWeight: '700', color: colors.atelierBlack }}>
                                        ⚡ {tpl.template_name} (
                                        {tpl.kind === 'expense' ? 'Gasto' : 'Ingreso'})
                                    </Text>
                                    <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                                        {formatPersonalCurrency(tpl.amount, preferences.currency_code)}
                                        {tpl.contact_name ? ` · ${tpl.contact_name}` : ''}
                                        {tpl.notes ? ` · ${tpl.notes}` : ''}
                                    </Text>
                                </View>
                                <View style={pfStyles.rowWrap}>
                                    <TouchableOpacity
                                        style={pfStyles.goldBtn}
                                        onPress={() => onUseTemplate(tpl)}
                                    >
                                        <Text style={pfStyles.goldBtnText}>Registrar ahora</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={pfStyles.dangerBtn}
                                        onPress={() => onDeleteTemplate(tpl.id)}
                                    >
                                        <Text style={pfStyles.dangerBtnText}>Eliminar</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ))
                    )}
                </View>
            ) : null}

            {/* Sub-tab Repeticiones */}
            {subTab === 'recurrences' ? (
                <View style={pfStyles.card}>
                    <View style={pfStyles.sectionHeaderRow}>
                        <Text style={pfStyles.sectionSubtitle}>
                            Editar o cancelar una repetición solo afecta ocurrencias futuras; los
                            movimientos históricos ya registrados permanecen intactos.
                        </Text>
                        <TouchableOpacity
                            style={pfStyles.goldBtn}
                            onPress={async () => {
                                const count = await onSyncRecurrencesNow();
                                setStatusMsg(
                                    count > 0
                                        ? `Se generaron ${count} movimientos recurrentes vencidos.`
                                        : 'Todas las repeticiones están al día sin duplicados.',
                                );
                            }}
                        >
                            <Text style={pfStyles.goldBtnText}>↻ Verificar pendientes ahora</Text>
                        </TouchableOpacity>
                    </View>

                    {recurrences.length === 0 ? (
                        <Text style={pfStyles.emptyText}>
                            No tienes movimientos recurrentes configurados. Activa “Configurar
                            repetición” al crear un gasto o ingreso.
                        </Text>
                    ) : (
                        recurrences.map((rec) => {
                            const isEditing = editingRecId === rec.id;
                            return (
                                <View
                                    key={rec.id}
                                    style={{
                                        paddingVertical: 12,
                                        borderBottomWidth: 1,
                                        borderBottomColor: colors.border,
                                        gap: 8,
                                        opacity: rec.is_active ? 1 : 0.65,
                                    }}
                                >
                                    <View style={pfStyles.sectionHeaderRow}>
                                        <View>
                                            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.atelierBlack }}>
                                                ↻ {rec.title} ({rec.kind === 'expense' ? 'Gasto' : 'Ingreso'})
                                            </Text>
                                            <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                                                {formatPersonalCurrency(
                                                    rec.amount,
                                                    preferences.currency_code,
                                                )}{' '}
                                                · {FREQUENCY_LABELS[rec.frequency]} (cada{' '}
                                                {rec.interval_count}) · Cuenta:{' '}
                                                {accountsMap.get(rec.account_id) || 'Cuenta'} · Próxima:{' '}
                                                {formatPersonalDate(
                                                    rec.next_run_date,
                                                    preferences.date_format,
                                                )}
                                                {rec.is_active ? '' : ' · Pausada'}
                                            </Text>
                                        </View>
                                        <View style={pfStyles.rowWrap}>
                                            <TouchableOpacity
                                                style={pfStyles.secondaryBtn}
                                                onPress={() => {
                                                    if (isEditing) {
                                                        setEditingRecId(null);
                                                    } else {
                                                        setEditingRecId(rec.id);
                                                        setRecAmountText(String(rec.amount));
                                                        setRecFreq(rec.frequency);
                                                        setRecEndDate(rec.end_date || '');
                                                    }
                                                }}
                                            >
                                                <Text style={pfStyles.secondaryBtnText}>
                                                    {isEditing ? 'Cerrar' : 'Editar regla'}
                                                </Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={pfStyles.secondaryBtn}
                                                onPress={() =>
                                                    onUpdateRecurrence(rec.id, {
                                                        is_active: !rec.is_active,
                                                    })
                                                }
                                            >
                                                <Text style={pfStyles.secondaryBtnText}>
                                                    {rec.is_active ? 'Pausar' : 'Reanudar'}
                                                </Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={pfStyles.dangerBtn}
                                                onPress={() => onDeleteRecurrence(rec.id)}
                                            >
                                                <Text style={pfStyles.dangerBtnText}>Cancelar regla</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>

                                    {isEditing ? (
                                        <View style={pfStyles.cardSubtle}>
                                            <View style={pfStyles.rowWrap}>
                                                <View style={[pfStyles.fieldBlock, { minWidth: 150 }]}>
                                                    <Text style={pfStyles.inputLabel}>
                                                        Nuevo valor futuro
                                                    </Text>
                                                    <TextInput
                                                        style={pfStyles.input}
                                                        value={recAmountText}
                                                        onChangeText={setRecAmountText}
                                                        keyboardType="numeric"
                                                    />
                                                </View>
                                                <View style={[pfStyles.fieldBlock, { minWidth: 170 }]}>
                                                    <PersonalDateField
                                                        label="Fecha fin (opcional)"
                                                        value={recEndDate}
                                                        onChange={setRecEndDate}
                                                    />
                                                </View>
                                            </View>
                                            <View style={pfStyles.rowWrap}>
                                                {(
                                                    Object.keys(
                                                        FREQUENCY_LABELS,
                                                    ) as PersonalRecurrenceFrequency[]
                                                ).map((freq) => (
                                                    <TouchableOpacity
                                                        key={freq}
                                                        style={[
                                                            pfStyles.chip,
                                                            recFreq === freq && pfStyles.chipActive,
                                                        ]}
                                                        onPress={() => setRecFreq(freq)}
                                                    >
                                                        <Text
                                                            style={[
                                                                pfStyles.chipText,
                                                                recFreq === freq &&
                                                                    pfStyles.chipTextActive,
                                                            ]}
                                                        >
                                                            {FREQUENCY_LABELS[freq]}
                                                        </Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                            <View style={[pfStyles.rowWrap, { justifyContent: 'flex-end' }]}>
                                                <TouchableOpacity
                                                    style={pfStyles.primaryBtn}
                                                    onPress={async () => {
                                                        const num = Number(recAmountText);
                                                        if (!Number.isFinite(num) || num <= 0) return;
                                                        await onUpdateRecurrence(rec.id, {
                                                            amount: num,
                                                            frequency: recFreq,
                                                            end_date: recEndDate.trim() || null,
                                                        });
                                                        setEditingRecId(null);
                                                        setStatusMsg(
                                                            'Regla futura actualizada sin alterar histórico.',
                                                        );
                                                    }}
                                                >
                                                    <Text style={pfStyles.primaryBtnText}>
                                                        Guardar cambios futuros
                                                    </Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    ) : null}
                                </View>
                            );
                        })
                    )}
                </View>
            ) : null}
        </View>
    );
}
