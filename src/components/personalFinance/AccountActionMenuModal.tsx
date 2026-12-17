// ==============================================================================
// ATELIER DIGITAL — M14 2.0: MENÚ DE ACCIONES DE CUENTA (3 PUNTICOS VERTICALES ⋮)
// Archivo: src/components/personalFinance/AccountActionMenuModal.tsx
// ==============================================================================

import React, { useState } from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../../theme/colors';
import { PersonalAccount } from '../../types/personalFinance';
import { AtelierIconName, PersonalIconBadge } from './PersonalAtelierIcon';
import { getAccountTypeDisplay, pfStyles, usePersonalFinanceLayout } from './personalFinanceStyles';

export type AccountMenuActionType =
    | 'add_expense'
    | 'add_income'
    | 'edit_delete'
    | 'transfer_to'
    | 'transfer_from'
    | 'move_position';

interface AccountActionMenuModalProps {
    visible: boolean;
    account: PersonalAccount | null;
    accountIndex: number;
    totalAccounts: number;
    onClose: () => void;
    onSelectAction: (action: AccountMenuActionType, account: PersonalAccount) => void;
    onMoveStep: (accountId: string, direction: 'up' | 'down' | 'top' | 'bottom') => Promise<void>;
}

const MENU_OPTIONS: { key: AccountMenuActionType; label: string; hint: string; icon: AtelierIconName }[] = [
    {
        key: 'add_expense',
        label: 'Añadir Gastos',
        hint: 'Registrar un gasto cargando directo a esta cuenta/bolsillo',
        icon: 'expenses',
    },
    {
        key: 'add_income',
        label: 'Añadir Ingresos',
        hint: 'Registrar un ingreso abonando directo a esta cuenta/bolsillo',
        icon: 'income',
    },
    {
        key: 'edit_delete',
        label: 'Editar / Eliminar cuenta',
        hint: 'Cambiar nombre, icono, color, tipo, saldo inicial o eliminar',
        icon: 'edit',
    },
    {
        key: 'transfer_to',
        label: 'Traslado al',
        hint: 'Enviar saldo desde esta cuenta/bolsillo hacia otra',
        icon: 'transfer',
    },
    {
        key: 'transfer_from',
        label: 'Transferencia de',
        hint: 'Recibir saldo hacia esta cuenta/bolsillo desde otra',
        icon: 'transfer',
    },
    {
        key: 'move_position',
        label: 'Mueva la posición',
        hint: 'Cambiar el orden de visualización en tu lista',
        icon: 'more',
    },
];

function ActionMenuBody({
    account,
    accountIndex,
    totalAccounts,
    onClose,
    onSelectAction,
    onMoveStep,
}: Omit<AccountActionMenuModalProps, 'visible'> & { account: PersonalAccount }) {
    const { isPhone, realWidth, simulatedWidth } = usePersonalFinanceLayout();
    const [selectedKey, setSelectedKey] = useState<AccountMenuActionType>('add_expense');
    const [movingMode, setMovingMode] = useState(false);
    const [busyMove, setBusyMove] = useState(false);

    const handleAccept = () => {
        if (selectedKey === 'move_position') {
            setMovingMode(true);
            return;
        }
        onSelectAction(selectedKey, account);
    };

    const runMove = async (dir: 'up' | 'down' | 'top' | 'bottom') => {
        try {
            setBusyMove(true);
            await onMoveStep(account.id, dir);
        } finally {
            setBusyMove(false);
        }
    };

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
                    { maxWidth: 460 },
                    isPhone && {
                        maxWidth: '100%',
                        borderBottomLeftRadius: 0,
                        borderBottomRightRadius: 0,
                        borderTopLeftRadius: 20,
                        borderTopRightRadius: 20,
                    },
                    simulatedWidth
                        ? {
                              maxWidth: Math.min(460, simulatedWidth, Math.max(320, realWidth - 20)),
                              alignSelf: 'center',
                          }
                        : undefined,
                ]}
            >
                <View style={pfStyles.modalHeader}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <PersonalIconBadge
                            icon={account.icon || 'bank'}
                            color={account.color_hex || colors.champagneGold}
                            size={36}
                            iconSize={19}
                            radius={10}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={pfStyles.modalTitle} numberOfLines={1}>
                                {account.name}
                            </Text>
                            <Text style={pfStyles.modalSubtitle} numberOfLines={1}>
                                {account.account_group === 'pocket' ? 'Bolsillo' : 'Cuenta'} ·{' '}
                                {getAccountTypeDisplay(account)}
                            </Text>
                        </View>
                    </View>
                    <TouchableOpacity onPress={onClose} style={pfStyles.modalCloseBtn}>
                        <Text style={pfStyles.modalCloseText}>✕</Text>
                    </TouchableOpacity>
                </View>

                {movingMode ? (
                    <View style={{ padding: 18, gap: 12 }}>
                        <Text style={pfStyles.sectionTitle}>Mueva la posición</Text>
                        <Text style={pfStyles.sectionSubtitle}>
                            Posición actual: #{accountIndex + 1} de {totalAccounts}. Elige dónde
                            colocar “{account.name}”:
                        </Text>

                        <View style={{ gap: 8 }}>
                            <TouchableOpacity
                                style={[pfStyles.secondaryBtn, { minHeight: 44 }]}
                                disabled={busyMove || accountIndex === 0}
                                onPress={() => void runMove('up')}
                            >
                                <Text style={pfStyles.secondaryBtnText}>↑ Subir una posición</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[pfStyles.secondaryBtn, { minHeight: 44 }]}
                                disabled={busyMove || accountIndex >= totalAccounts - 1}
                                onPress={() => void runMove('down')}
                            >
                                <Text style={pfStyles.secondaryBtnText}>↓ Bajar una posición</Text>
                            </TouchableOpacity>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                                <TouchableOpacity
                                    style={[pfStyles.secondaryBtn, { flex: 1, minHeight: 42 }]}
                                    disabled={busyMove || accountIndex === 0}
                                    onPress={() => void runMove('top')}
                                >
                                    <Text style={pfStyles.secondaryBtnText}>⤒ Al principio</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[pfStyles.secondaryBtn, { flex: 1, minHeight: 42 }]}
                                    disabled={busyMove || accountIndex >= totalAccounts - 1}
                                    onPress={() => void runMove('bottom')}
                                >
                                    <Text style={pfStyles.secondaryBtnText}>⤓ Al final</Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View style={{ paddingTop: 6 }}>
                            <TouchableOpacity style={pfStyles.primaryBtn} onPress={onClose}>
                                <Text style={pfStyles.primaryBtnText}>Listo</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : (
                    <>
                        <View style={{ backgroundColor: colors.surface }}>
                            {MENU_OPTIONS.map((opt) => {
                                const isSel = selectedKey === opt.key;
                                return (
                                    <TouchableOpacity
                                        key={opt.key}
                                        activeOpacity={0.8}
                                        onPress={() => setSelectedKey(opt.key)}
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 12,
                                            paddingHorizontal: 18,
                                            paddingVertical: 14,
                                            borderBottomWidth: 1,
                                            borderBottomColor: colors.border,
                                            backgroundColor: isSel ? '#FAF2E4' : colors.surface,
                                        }}
                                    >
                                        <View
                                            style={{
                                                flex: 1,
                                                minWidth: 0,
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                gap: 12,
                                            }}
                                        >
                                            <PersonalIconBadge
                                                icon={opt.icon}
                                                color={isSel ? colors.champagneGold : colors.bronze}
                                                size={30}
                                                iconSize={16}
                                                radius={9}
                                            />
                                            <View style={{ flex: 1, minWidth: 0 }}>
                                                <Text
                                                    style={{
                                                        fontSize: 15,
                                                        fontWeight: isSel ? '700' : '600',
                                                        color: colors.atelierBlack,
                                                    }}
                                                >
                                                    {opt.label}
                                                </Text>
                                                <Text
                                                    style={{
                                                        fontSize: 11.5,
                                                        color: colors.textSecondary,
                                                    }}
                                                    numberOfLines={1}
                                                >
                                                    {opt.hint}
                                                </Text>
                                            </View>
                                        </View>

                                        {/* Radio indicador como captura */}
                                        <View
                                            style={{
                                                width: 22,
                                                height: 22,
                                                borderRadius: 999,
                                                borderWidth: 2,
                                                borderColor: isSel
                                                    ? colors.champagneGold
                                                    : colors.textMuted,
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                            }}
                                        >
                                            {isSel ? (
                                                <View
                                                    style={{
                                                        width: 11,
                                                        height: 11,
                                                        borderRadius: 999,
                                                        backgroundColor: colors.champagneGold,
                                                    }}
                                                />
                                            ) : null}
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={pfStyles.modalFooter}>
                            <TouchableOpacity
                                style={[pfStyles.secondaryBtn, { flex: 1, minHeight: 44 }]}
                                onPress={onClose}
                            >
                                <Text style={pfStyles.secondaryBtnText}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[pfStyles.primaryBtn, { flex: 1, minHeight: 44 }]}
                                onPress={handleAccept}
                            >
                                <Text style={pfStyles.primaryBtnText}>Aceptar</Text>
                            </TouchableOpacity>
                        </View>
                    </>
                )}
            </View>
        </View>
    );
}

export function AccountActionMenuModal(props: AccountActionMenuModalProps) {
    if (!props.visible || !props.account) return null;
    return (
        <Modal visible transparent animationType="fade" onRequestClose={props.onClose}>
            <ActionMenuBody
                key={props.account.id}
                account={props.account}
                accountIndex={props.accountIndex}
                totalAccounts={props.totalAccounts}
                onClose={props.onClose}
                onSelectAction={props.onSelectAction}
                onMoveStep={props.onMoveStep}
            />
        </Modal>
    );
}
