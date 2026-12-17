// ==============================================================================
// ATELIER DIGITAL — M14 2.0: MODAL DE TRASLADO Y TRANSFERENCIA ENTRE CUENTAS
// Archivo: src/components/personalFinance/AccountTransferModal.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    Modal,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import {
    PersonalAccount,
    PersonalCurrencyCode,
    PersonalMovement,
    SavePersonalTransferDTO,
} from '../../types/personalFinance';
import {
    addDaysToIso,
    computeAccountBalances,
    getTodayIsoLocal,
} from '../../utils/personalFinanceEngine';
import { PersonalAmountField } from './PersonalAmountCalculatorModal';
import { AccountDropdownField } from './PersonalFinancePickers';
import {
    PersonalDateField,
    pfStyles,
    usePersonalFinanceLayout,
} from './personalFinanceStyles';

interface AccountTransferModalProps {
    visible: boolean;
    mode: 'transfer_to' | 'transfer_from' | 'edit_transfer';
    anchorAccountId: string;
    editingTransfer?: {
        transferGroupId: string;
        fromAccountId: string;
        toAccountId: string;
        amount: number;
        movementDate: string;
        notes: string | null;
    } | null;
    accounts: PersonalAccount[];
    movements: PersonalMovement[];
    currencyCode: PersonalCurrencyCode;
    onClose: () => void;
    onSaveTransfer: (
        dto: SavePersonalTransferDTO,
        editingTransferGroupId?: string | null,
    ) => Promise<void>;
}

function TransferModalInner({
    mode,
    anchorAccountId,
    editingTransfer,
    accounts,
    movements,
    currencyCode,
    onClose,
    onSaveTransfer,
}: Omit<AccountTransferModalProps, 'visible'>) {
    const { isPhone, realWidth, simulatedWidth } = usePersonalFinanceLayout();
    const todayIso = getTodayIsoLocal();
    const yesterdayIso = addDaysToIso(todayIso, -1);

    const activeAccounts = useMemo(
        () =>
            accounts.filter(
                (a) =>
                    a.is_active ||
                    a.id === anchorAccountId ||
                    a.id === editingTransfer?.fromAccountId ||
                    a.id === editingTransfer?.toAccountId,
            ),
        [accounts, anchorAccountId, editingTransfer],
    );

    const balancesMap = useMemo(() => {
        const { items } = computeAccountBalances(accounts, movements);
        const m = new Map<string, number>();
        for (const it of items) m.set(it.account.id, it.currentBalance);
        return m;
    }, [accounts, movements]);

    const otherCandidates = useMemo(
        () => activeAccounts.filter((a) => a.id !== anchorAccountId),
        [activeAccounts, anchorAccountId],
    );

    const [fromAccountId, setFromAccountId] = useState<string>(() => {
        if (editingTransfer) return editingTransfer.fromAccountId;
        if (mode === 'transfer_to') return anchorAccountId;
        return otherCandidates[0]?.id || '';
    });

    const [toAccountId, setToAccountId] = useState<string>(() => {
        if (editingTransfer) return editingTransfer.toAccountId;
        if (mode === 'transfer_from') return anchorAccountId;
        return otherCandidates[0]?.id || '';
    });

    const [amountText, setAmountText] = useState(() =>
        editingTransfer ? String(editingTransfer.amount) : '',
    );
    const [movementDate, setMovementDate] = useState(() =>
        editingTransfer ? editingTransfer.movementDate : todayIso,
    );
    const [notes, setNotes] = useState(() => editingTransfer?.notes || '');
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const handleSubmit = async () => {
        const val = Number(amountText.replace(/,/g, '.').trim());
        if (!Number.isFinite(val) || val <= 0) {
            setErrorMsg('Ingresa un valor numérico mayor que cero.');
            return;
        }
        if (!fromAccountId || !toAccountId) {
            setErrorMsg('Selecciona tanto la cuenta/bolsillo origen como el destino.');
            return;
        }
        if (fromAccountId === toAccountId) {
            setErrorMsg('El origen y el destino deben ser cuentas o bolsillos distintos.');
            return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(movementDate.trim())) {
            setErrorMsg('Selecciona una fecha válida.');
            return;
        }

        try {
            setSaving(true);
            setErrorMsg(null);
            await onSaveTransfer(
                {
                    from_account_id: fromAccountId,
                    to_account_id: toAccountId,
                    amount: val,
                    movement_date: movementDate.trim(),
                    notes: notes.trim() || null,
                },
                editingTransfer?.transferGroupId || null,
            );
            onClose();
        } catch (err: unknown) {
            setErrorMsg(
                err instanceof Error ? err.message : 'No se pudo registrar el traslado.',
            );
        } finally {
            setSaving(false);
        }
    };

    const modalTitle =
        mode === 'edit_transfer'
            ? 'Editar Traslado entre Cuentas'
            : mode === 'transfer_to'
              ? 'Traslado al (Cuenta o Bolsillo)'
              : 'Transferencia de (Otra Cuenta o Bolsillo)';

    return (
        <View
            style={[
                pfStyles.modalBackdrop,
                isPhone && { justifyContent: 'flex-end', padding: 0 },
            ]}
        >
            <View
                style={[
                    pfStyles.modalCard,
                    isPhone && {
                        maxWidth: '100%',
                        maxHeight: '95%',
                        borderBottomLeftRadius: 0,
                        borderBottomRightRadius: 0,
                        borderTopLeftRadius: 20,
                        borderTopRightRadius: 20,
                    },
                    simulatedWidth
                        ? {
                              maxWidth: Math.min(simulatedWidth, Math.max(320, realWidth - 20)),
                              alignSelf: 'center',
                          }
                        : undefined,
                ]}
            >
                <View style={pfStyles.modalHeader}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={pfStyles.modalTitle}>{modalTitle}</Text>
                        <Text style={pfStyles.modalSubtitle}>
                            Mueve dinero entre tus cuentas y bolsillos sin alterar tus gastos ni
                            ingresos reales.
                        </Text>
                    </View>
                    <TouchableOpacity onPress={onClose} style={pfStyles.modalCloseBtn}>
                        <Text style={pfStyles.modalCloseText}>✕</Text>
                    </TouchableOpacity>
                </View>

                <ScrollView contentContainerStyle={pfStyles.modalBody}>
                    {errorMsg ? (
                        <View style={pfStyles.errorBanner}>
                            <Text style={pfStyles.errorBannerText}>{errorMsg}</Text>
                        </View>
                    ) : null}

                    {otherCandidates.length === 0 && !editingTransfer ? (
                        <View style={pfStyles.infoBanner}>
                            <Text style={pfStyles.infoBannerTitle}>
                                Necesitas al menos 2 cuentas o bolsillos activos
                            </Text>
                            <Text style={pfStyles.infoBannerText}>
                                Crea otra cuenta o bolsillo primero para poder realizar traslados
                                entre ellos.
                            </Text>
                        </View>
                    ) : null}

                    <AccountDropdownField
                        label="Desde (Cuenta / Bolsillo Origen) *"
                        accounts={
                            mode === 'transfer_to'
                                ? activeAccounts
                                : activeAccounts.filter((a) => a.id !== toAccountId)
                        }
                        balancesMap={balancesMap}
                        selectedAccountId={fromAccountId}
                        currencyCode={currencyCode}
                        onSelect={setFromAccountId}
                    />

                    <AccountDropdownField
                        label="Hacia (Cuenta / Bolsillo Destino) *"
                        accounts={
                            mode === 'transfer_from'
                                ? activeAccounts
                                : activeAccounts.filter((a) => a.id !== fromAccountId)
                        }
                        balancesMap={balancesMap}
                        selectedAccountId={toAccountId}
                        currencyCode={currencyCode}
                        onSelect={setToAccountId}
                    />

                    <PersonalAmountField
                        label={`Valor del traslado (${currencyCode}) *`}
                        value={amountText}
                        onChangeText={setAmountText}
                        currencyCode={currencyCode}
                        large
                    />

                    <View style={pfStyles.fieldBlock}>
                        <PersonalDateField
                            label="Fecha *"
                            value={movementDate}
                            onChange={setMovementDate}
                        />
                        <View style={pfStyles.rowWrap}>
                            <TouchableOpacity
                                style={[
                                    pfStyles.chip,
                                    movementDate === todayIso && pfStyles.chipActive,
                                ]}
                                onPress={() => setMovementDate(todayIso)}
                            >
                                <Text
                                    style={[
                                        pfStyles.chipText,
                                        movementDate === todayIso && pfStyles.chipTextActive,
                                    ]}
                                >
                                    Hoy
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    pfStyles.chip,
                                    movementDate === yesterdayIso && pfStyles.chipActive,
                                ]}
                                onPress={() => setMovementDate(yesterdayIso)}
                            >
                                <Text
                                    style={[
                                        pfStyles.chipText,
                                        movementDate === yesterdayIso && pfStyles.chipTextActive,
                                    ]}
                                >
                                    Ayer
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View style={pfStyles.fieldBlock}>
                        <Text style={pfStyles.inputLabel}>Concepto / Nota (opcional)</Text>
                        <TextInput
                            style={pfStyles.input}
                            value={notes}
                            onChangeText={setNotes}
                            placeholder="Ej: abono, ahorro pasajes, retiro efectivo..."
                            placeholderTextColor={colors.textMuted}
                        />
                    </View>
                </ScrollView>

                <View style={pfStyles.modalFooter}>
                    <TouchableOpacity
                        style={[pfStyles.secondaryBtn, isPhone && { flex: 1, minHeight: 44 }]}
                        onPress={onClose}
                    >
                        <Text style={pfStyles.secondaryBtnText}>Cancelar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[pfStyles.goldBtn, isPhone && { flex: 1.4, minHeight: 44 }]}
                        disabled={saving || (otherCandidates.length === 0 && !editingTransfer)}
                        onPress={handleSubmit}
                    >
                        <Text style={pfStyles.goldBtnText}>
                            {saving
                                ? 'Guardando...'
                                : editingTransfer
                                  ? 'Actualizar Traslado'
                                  : '⇄ Ejecutar Traslado'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
}

export function AccountTransferModal(props: AccountTransferModalProps) {
    if (!props.visible) return null;
    return (
        <Modal visible transparent animationType="fade" onRequestClose={props.onClose}>
            <TransferModalInner
                key={`${props.mode}-${props.anchorAccountId}-${props.editingTransfer?.transferGroupId || 'new'}`}
                {...props}
            />
        </Modal>
    );
}
