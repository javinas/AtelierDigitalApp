// ==============================================================================
// ATELIER DIGITAL — M14 2.0: CALCULADORA TÁCTIL DE CIFRAS (ESTILO FÁCIL PRESUPUESTO)
// Archivo: src/components/personalFinance/PersonalAmountCalculatorModal.tsx
// ==============================================================================

import React, { useState } from 'react';
import {
    Modal,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import { PersonalCurrencyCode } from '../../types/personalFinance';
import {
    evaluateCalculatorExpression,
    formatPersonalCurrency,
} from '../../utils/personalFinanceEngine';
import { PersonalAtelierIcon } from './PersonalAtelierIcon';
import { pfStyles, usePersonalFinanceLayout } from './personalFinanceStyles';

interface CalculatorModalProps {
    visible: boolean;
    initialValue: string;
    currencyCode: PersonalCurrencyCode;
    title?: string;
    onCancel: () => void;
    onAccept: (formattedNumber: string) => void;
}

const KEY_ROWS: string[][] = [
    ['7', '8', '9', '÷'],
    ['4', '5', '6', '×'],
    ['1', '2', '3', '-'],
    ['0', '00', '.', '+'],
];

function CalculatorDialogBody({
    initialValue,
    currencyCode,
    title,
    onCancel,
    onAccept,
}: Omit<CalculatorModalProps, 'visible'>) {
    const { isPhone, realWidth, simulatedWidth } = usePersonalFinanceLayout();
    const cleanedInit = (initialValue || '').replace(/[^\d.]/g, '');
    const [expr, setExpr] = useState(() => (cleanedInit === '0' ? '' : cleanedInit));
    const [errorText, setErrorText] = useState<string | null>(null);

    const previewValue = evaluateCalculatorExpression(expr);

    const handleKeyPress = (key: string) => {
        setErrorText(null);
        if (key === 'C') {
            setExpr('');
            return;
        }
        if (key === '⌫') {
            setExpr((prev) => prev.slice(0, -1));
            return;
        }
        if (key === '=') {
            const res = evaluateCalculatorExpression(expr);
            if (res === null) {
                setErrorText('Operación incompleta o división por cero');
                return;
            }
            setExpr(String(res));
            return;
        }

        const isOp = key === '+' || key === '-' || key === '×' || key === '÷';
        setExpr((prev) => {
            if (!prev) {
                if (isOp && key !== '-') return '';
                if (key === '.') return '0.';
                if (key === '00') return '0';
                return key;
            }
            const last = prev[prev.length - 1];
            const lastIsOp = last === '+' || last === '-' || last === '×' || last === '÷';
            if (isOp && lastIsOp) {
                return prev.slice(0, -1) + key;
            }
            return prev + key;
        });
    };

    const handleConfirm = () => {
        if (!expr.trim()) {
            onAccept('0');
            return;
        }
        const evaluated = evaluateCalculatorExpression(expr);
        if (evaluated === null || evaluated < 0) {
            setErrorText('Ingresa una operación válida mayor o igual a 0');
            return;
        }
        const finalString =
            currencyCode === 'COP'
                ? String(Math.round(evaluated))
                : String(Math.round(evaluated * 100) / 100);
        onAccept(finalString);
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
                    { maxWidth: 420 },
                    isPhone && {
                        maxWidth: '100%',
                        borderBottomLeftRadius: 0,
                        borderBottomRightRadius: 0,
                        borderTopLeftRadius: 22,
                        borderTopRightRadius: 22,
                    },
                    simulatedWidth
                        ? {
                              maxWidth: Math.min(420, simulatedWidth, Math.max(320, realWidth - 20)),
                              alignSelf: 'center',
                          }
                        : undefined,
                ]}
            >
                {/* Barra superior Cancelar / Aceptar (como captura) */}
                <View
                    style={{
                        backgroundColor: colors.atelierBlack,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                        borderBottomWidth: 1,
                        borderBottomColor: '#362F28',
                    }}
                >
                    <TouchableOpacity
                        style={{
                            paddingHorizontal: 14,
                            paddingVertical: 8,
                            borderRadius: 9,
                            backgroundColor: '#2B241D',
                        }}
                        onPress={onCancel}
                    >
                        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.ivoryWarm }}>
                            Cancelar
                        </Text>
                    </TouchableOpacity>
                    <Text
                        style={{
                            fontSize: 13,
                            fontWeight: '700',
                            color: colors.champagneGold,
                        }}
                        numberOfLines={1}
                    >
                        {title || 'Calculadora Rápida'}
                    </Text>
                    <TouchableOpacity
                        style={{
                            paddingHorizontal: 16,
                            paddingVertical: 8,
                            borderRadius: 9,
                            backgroundColor: colors.champagneGold,
                        }}
                        onPress={handleConfirm}
                    >
                        <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                            Aceptar
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* Visor de cifra y operación */}
                <View
                    style={{
                        backgroundColor: '#1E1A16',
                        paddingHorizontal: 18,
                        paddingVertical: 16,
                        alignItems: 'flex-end',
                        gap: 4,
                    }}
                >
                    <Text
                        style={{
                            fontSize: 30,
                            fontWeight: '700',
                            color: colors.ivoryWarm,
                        }}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                    >
                        {expr || '0'}
                    </Text>
                    <Text style={{ fontSize: 13, color: colors.champagneGold, fontWeight: '600' }}>
                        {previewValue !== null
                            ? `= ${formatPersonalCurrency(previewValue, currencyCode)}`
                            : errorText || `Ingresa la cifra (${currencyCode})`}
                    </Text>
                </View>

                {/* Teclado numérico táctil amplio */}
                <View style={{ padding: 12, gap: 8, backgroundColor: colors.ivoryWarm }}>
                    {KEY_ROWS.map((row, rIdx) => (
                        <View key={rIdx} style={{ flexDirection: 'row', gap: 8 }}>
                            {row.map((key) => {
                                const isOperator =
                                    key === '÷' || key === '×' || key === '-' || key === '+';
                                return (
                                    <TouchableOpacity
                                        key={key}
                                        activeOpacity={0.75}
                                        onPress={() => handleKeyPress(key)}
                                        style={{
                                            flex: 1,
                                            minHeight: 54,
                                            borderRadius: 12,
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            backgroundColor: isOperator
                                                ? '#EFE5D6'
                                                : colors.surface,
                                            borderWidth: 1,
                                            borderColor: isOperator
                                                ? colors.champagneGold
                                                : colors.border,
                                        }}
                                    >
                                        <Text
                                            style={{
                                                fontSize: isOperator ? 22 : 20,
                                                fontWeight: '700',
                                                color: isOperator
                                                    ? colors.bronze
                                                    : colors.atelierBlack,
                                            }}
                                        >
                                            {key}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    ))}

                    {/* Última fila: Borrar, C, = */}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => handleKeyPress('⌫')}
                            style={{
                                flex: 1,
                                minHeight: 54,
                                borderRadius: 12,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: colors.surfaceSubtle,
                                borderWidth: 1,
                                borderColor: colors.border,
                            }}
                        >
                            <Text style={{ fontSize: 20, fontWeight: '700', color: colors.atelierBlack }}>
                                ⌫
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => handleKeyPress('C')}
                            style={{
                                flex: 1,
                                minHeight: 54,
                                borderRadius: 12,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: colors.errorBg,
                                borderWidth: 1,
                                borderColor: colors.errorBorder,
                            }}
                        >
                            <Text style={{ fontSize: 20, fontWeight: '700', color: colors.error }}>
                                C
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => handleKeyPress('=')}
                            style={{
                                flex: 1,
                                minHeight: 54,
                                borderRadius: 12,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: colors.atelierBlack,
                                borderWidth: 1,
                                borderColor: colors.atelierBlack,
                            }}
                        >
                            <Text style={{ fontSize: 22, fontWeight: '700', color: colors.ivoryWarm }}>
                                =
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </View>
    );
}

export function PersonalAmountCalculatorModal({
    visible,
    initialValue,
    currencyCode,
    title,
    onCancel,
    onAccept,
}: CalculatorModalProps) {
    if (!visible) return null;
    return (
        <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
            <CalculatorDialogBody
                key={initialValue || 'calc-empty'}
                initialValue={initialValue}
                currencyCode={currencyCode}
                title={title}
                onCancel={onCancel}
                onAccept={onAccept}
            />
        </Modal>
    );
}

interface PersonalAmountFieldProps {
    label: string;
    value: string;
    onChangeText: (val: string) => void;
    currencyCode: PersonalCurrencyCode;
    placeholder?: string;
    large?: boolean;
}

export function PersonalAmountField({
    label,
    value,
    onChangeText,
    currencyCode,
    placeholder,
    large = false,
}: PersonalAmountFieldProps) {
    const [calcOpen, setCalcOpen] = useState(false);

    return (
        <View style={pfStyles.fieldBlock}>
            <Text style={pfStyles.inputLabel}>{label}</Text>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <TextInput
                    style={[
                        pfStyles.input,
                        { flex: 1, minWidth: 0 },
                        large && { fontSize: 18, fontWeight: '700' },
                    ]}
                    value={value}
                    onChangeText={onChangeText}
                    keyboardType="numeric"
                    placeholder={placeholder || (currencyCode === 'COP' ? 'Ej: 150000' : 'Ej: 45.00')}
                    placeholderTextColor={colors.textMuted}
                />
                <TouchableOpacity
                    onPress={() => setCalcOpen(true)}
                    activeOpacity={0.8}
                    style={{
                        minHeight: 44,
                        paddingHorizontal: 13,
                        borderRadius: 10,
                        backgroundColor: colors.atelierBlack,
                        borderWidth: 1,
                        borderColor: colors.champagneGold,
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexDirection: 'row',
                        gap: 5,
                    }}
                >
                    <PersonalAtelierIcon icon="calculator" color={colors.champagneGold} size={17} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.champagneGold }}>
                        Calc
                    </Text>
                </TouchableOpacity>
            </View>

            <PersonalAmountCalculatorModal
                visible={calcOpen}
                initialValue={value}
                currencyCode={currencyCode}
                title={label.replace('*', '').trim()}
                onCancel={() => setCalcOpen(false)}
                onAccept={(nextVal) => {
                    onChangeText(nextVal);
                    setCalcOpen(false);
                }}
            />
        </View>
    );
}
