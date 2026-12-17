// ==============================================================================
// ATELIER DIGITAL — M14 2.0: SELECTORES VISUALES (ICONOS, COLORES Y CUENTAS)
// Archivo: src/components/personalFinance/PersonalFinancePickers.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import { Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../../theme/colors';
import {
    PersonalAccount,
    PersonalCurrencyCode,
} from '../../types/personalFinance';
import { formatPersonalCurrency } from '../../utils/personalFinanceEngine';
import { PersonalAtelierIcon, PersonalIconBadge, resolveAtelierIconName } from './PersonalAtelierIcon';
import {
    getAccountTypeDisplay,
    LabeledIconOption,
    PERSONAL_COLOR_OPTIONS,
    pfStyles,
    usePersonalFinanceLayout,
} from './personalFinanceStyles';

interface PersonalIconPickerProps {
    label?: string;
    options: LabeledIconOption[];
    selectedIcon: string;
    accentColor?: string;
    onSelect: (icon: string) => void;
}

export function PersonalIconPicker({
    label = 'Icono representativo (con descripción)',
    options,
    selectedIcon,
    accentColor = colors.champagneGold,
    onSelect,
}: PersonalIconPickerProps) {
    const { isPhone } = usePersonalFinanceLayout();

    return (
        <View style={pfStyles.fieldBlock}>
            <Text style={pfStyles.inputLabel}>{label}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                {options.map((opt) => {
                    const resolvedSelected = resolveAtelierIconName(selectedIcon);
                    const isSelected = resolvedSelected === opt.icon || selectedIcon === opt.icon;
                    const badgeColor = isSelected
                        ? accentColor
                        : opt.defaultColor || colors.bronze;
                    return (
                        <TouchableOpacity
                            key={`${opt.icon}-${opt.label}`}
                            activeOpacity={0.82}
                            onPress={() => onSelect(opt.icon)}
                            style={{
                                width: isPhone ? '31.5%' : 104,
                                paddingVertical: 8,
                                paddingHorizontal: 6,
                                borderRadius: 12,
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 5,
                                backgroundColor: isSelected ? '#FAF2E4' : colors.surface,
                                borderWidth: isSelected ? 2 : 1,
                                borderColor: isSelected ? accentColor : colors.border,
                            }}
                        >
                            <PersonalIconBadge
                                icon={opt.icon}
                                color={badgeColor}
                                size={36}
                                iconSize={19}
                                radius={10}
                            />
                            <Text
                                numberOfLines={1}
                                style={{
                                    fontSize: 10.5,
                                    fontWeight: isSelected ? '700' : '600',
                                    color: colors.atelierBlack,
                                    textAlign: 'center',
                                }}
                            >
                                {opt.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );
}

interface PersonalColorPickerProps {
    label?: string;
    selectedColor: string;
    onSelect: (hex: string) => void;
}

export function PersonalColorPicker({
    label = 'Gama Cromática (24 tonos + selector libre)',
    selectedColor,
    onSelect,
}: PersonalColorPickerProps) {
    return (
        <View style={pfStyles.fieldBlock}>
            <View style={pfStyles.sectionHeaderRow}>
                <Text style={pfStyles.inputLabel}>{label}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View
                        style={{
                            width: 14,
                            height: 14,
                            borderRadius: 999,
                            backgroundColor: selectedColor,
                            borderWidth: 1,
                            borderColor: colors.border,
                        }}
                    />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: colors.atelierBlack }}>
                        {selectedColor.toUpperCase()}
                    </Text>
                </View>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                {PERSONAL_COLOR_OPTIONS.map((hex) => {
                    const isSelected = selectedColor.toUpperCase() === hex.toUpperCase();
                    return (
                        <TouchableOpacity
                            key={hex}
                            activeOpacity={0.8}
                            onPress={() => onSelect(hex)}
                            style={{
                                width: 30,
                                height: 30,
                                borderRadius: 999,
                                backgroundColor: hex,
                                borderWidth: isSelected ? 3 : 1,
                                borderColor: isSelected ? colors.atelierBlack : colors.border,
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            {isSelected ? (
                                <PersonalAtelierIcon icon="check" color="#FFFFFF" size={14} />
                            ) : null}
                        </TouchableOpacity>
                    );
                })}

                {Platform.OS === 'web' ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 999,
                            backgroundColor: colors.surface,
                            borderWidth: 1,
                            borderColor: colors.champagneGold,
                        }}
                    >
                        {React.createElement('input', {
                            type: 'color',
                            value: /^#[0-9A-Fa-f]{6}$/.test(selectedColor)
                                ? selectedColor
                                : '#A78350',
                            onChange: (e: { target?: { value?: string } }) => {
                                const v = e?.target?.value;
                                if (v) onSelect(v.toUpperCase());
                            },
                            style: {
                                width: 22,
                                height: 22,
                                border: 'none',
                                backgroundColor: 'transparent',
                                cursor: 'pointer',
                                padding: 0,
                            },
                        })}
                        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.atelierBlack }}>
                            Otro tono
                        </Text>
                    </View>
                ) : null}
            </View>
        </View>
    );
}

interface AccountDropdownFieldProps {
    label: string;
    accounts: PersonalAccount[];
    balancesMap: Map<string, number>;
    selectedAccountId: string;
    currencyCode: PersonalCurrencyCode;
    placeholder?: string;
    onSelect: (accountId: string) => void;
}

export function AccountDropdownField({
    label,
    accounts,
    balancesMap,
    selectedAccountId,
    currencyCode,
    placeholder = 'Selecciona una cuenta o bolsillo de la lista...',
    onSelect,
}: AccountDropdownFieldProps) {
    const [open, setOpen] = useState(false);

    const selectedAccount = useMemo(
        () => accounts.find((a) => a.id === selectedAccountId) || null,
        [accounts, selectedAccountId],
    );

    const selectedBalance = selectedAccount
        ? balancesMap.get(selectedAccount.id) ?? selectedAccount.initial_balance
        : 0;

    return (
        <View style={pfStyles.fieldBlock}>
            <Text style={pfStyles.inputLabel}>{label}</Text>

            <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setOpen((prev) => !prev)}
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    backgroundColor: colors.surface,
                    borderWidth: 1.5,
                    borderColor: open ? colors.champagneGold : colors.border,
                    borderRadius: 11,
                    paddingHorizontal: 12,
                    paddingVertical: 11,
                }}
            >
                {selectedAccount ? (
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
                            icon={selectedAccount.icon || 'bank'}
                            color={selectedAccount.color_hex || colors.champagneGold}
                            size={34}
                            iconSize={18}
                            radius={10}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Text
                                style={{
                                    fontSize: 14,
                                    fontWeight: '700',
                                    color: colors.atelierBlack,
                                }}
                                numberOfLines={1}
                            >
                                {selectedAccount.name}
                            </Text>
                            <Text style={{ fontSize: 11, color: colors.textSecondary }} numberOfLines={1}>
                                {selectedAccount.account_group === 'pocket' ? 'Bolsillo' : 'Cuenta'} ·{' '}
                                {getAccountTypeDisplay(selectedAccount)} · Saldo:{' '}
                                {formatPersonalCurrency(selectedBalance, currencyCode)}
                            </Text>
                        </View>
                    </View>
                ) : (
                    <Text style={{ flex: 1, fontSize: 13, color: colors.textMuted }}>
                        {placeholder}
                    </Text>
                )}

                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.champagneGold }}>
                    {open ? '▲' : '▼'}
                </Text>
            </TouchableOpacity>

            {open ? (
                <View
                    style={{
                        borderRadius: 12,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.champagneGold,
                        maxHeight: 230,
                        overflow: 'hidden',
                    }}
                >
                    <ScrollView nestedScrollEnabled>
                        {accounts.length === 0 ? (
                            <View style={{ padding: 12 }}>
                                <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                                    No hay cuentas o bolsillos disponibles para elegir.
                                </Text>
                            </View>
                        ) : (
                            accounts.map((acc) => {
                                const bal = balancesMap.get(acc.id) ?? acc.initial_balance;
                                const isSel = acc.id === selectedAccountId;
                                const isPocket = acc.account_group === 'pocket';
                                return (
                                    <TouchableOpacity
                                        key={acc.id}
                                        onPress={() => {
                                            onSelect(acc.id);
                                            setOpen(false);
                                        }}
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 10,
                                            paddingHorizontal: 12,
                                            paddingVertical: 10,
                                            backgroundColor: isSel ? '#FAF2E4' : colors.surface,
                                            borderBottomWidth: 1,
                                            borderBottomColor: colors.border,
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
                                                icon={acc.icon || 'bank'}
                                                color={acc.color_hex || colors.champagneGold}
                                                size={32}
                                                iconSize={17}
                                                radius={9}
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
                                                    {acc.name}
                                                </Text>
                                                <Text
                                                    style={{
                                                        fontSize: 11,
                                                        color: colors.textSecondary,
                                                    }}
                                                    numberOfLines={1}
                                                >
                                                    {isPocket ? 'Bolsillo' : 'Cuenta'} ·{' '}
                                                    {getAccountTypeDisplay(acc)}
                                                </Text>
                                            </View>
                                        </View>
                                        <Text
                                            style={{
                                                flexShrink: 0,
                                                fontSize: 13,
                                                fontWeight: '700',
                                                color: bal >= 0 ? colors.success : colors.error,
                                            }}
                                        >
                                            {formatPersonalCurrency(bal, currencyCode)}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })
                        )}
                    </ScrollView>
                </View>
            ) : null}
        </View>
    );
}
