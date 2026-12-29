import React, { useState } from 'react';
import {
    KeyboardTypeOptions,
    NativeSyntheticEvent,
    Platform,
    ReturnKeyTypeOptions,
    StyleSheet,
    Text,
    TextInput,
    TextInputKeyPressEventData,
    TextInputProps,
    TouchableOpacity,
    View,
} from 'react-native';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';

interface FormInputProps {
    label: string;
    placeholder?: string;
    value: string;
    onChangeText: (text: string) => void;
    secureTextEntry?: boolean;
    enablePasswordToggle?: boolean;
    passwordShowLabel?: string;
    passwordHideLabel?: string;
    keyboardType?: KeyboardTypeOptions;
    autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
    autoComplete?: TextInputProps['autoComplete'];
    textContentType?: TextInputProps['textContentType'];
    returnKeyType?: ReturnKeyTypeOptions;
    blurOnSubmit?: boolean;
    onSubmitEditing?: () => void;
    onKeyPress?: (e: NativeSyntheticEvent<TextInputKeyPressEventData>) => void;
    inputRef?: React.RefObject<TextInput | null>;
    editable?: boolean;
    rightAccessory?: React.ReactNode;
    error?: string | null;
    multiline?: boolean;
    numberOfLines?: number;
}

export function FormInput({
    label,
    placeholder,
    value,
    onChangeText,
    secureTextEntry = false,
    enablePasswordToggle = false,
    passwordShowLabel = 'Mostrar',
    passwordHideLabel = 'Ocultar',
    keyboardType = 'default',
    autoCapitalize = 'none',
    autoComplete,
    textContentType,
    returnKeyType,
    blurOnSubmit,
    onSubmitEditing,
    onKeyPress,
    inputRef,
    editable = true,
    rightAccessory,
    error,
    multiline = false,
    numberOfLines,
}: FormInputProps) {
    const [isFocused, setIsFocused] = useState(false);
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);

    const canTogglePassword = secureTextEntry && enablePasswordToggle && !multiline;
    const effectiveSecure = secureTextEntry && !isPasswordVisible;

    return (
        <View style={styles.container}>
            <View style={styles.labelRow}>
                <Text style={styles.label}>{label}</Text>
                {rightAccessory}
            </View>

            <View
                style={[
                    styles.inputWrapper,
                    multiline && styles.inputWrapperMultiline,
                    isFocused && styles.inputFocused,
                    Boolean(error) && styles.inputError,
                    !editable && styles.inputDisabled,
                ]}
            >
                <TextInput
                    ref={inputRef}
                    style={[
                        styles.input,
                        multiline && styles.inputMultiline,
                        canTogglePassword && styles.inputWithToggle,
                        !editable && styles.inputTextDisabled,
                    ]}
                    placeholder={placeholder}
                    placeholderTextColor={colors.textMuted}
                    value={value}
                    onChangeText={onChangeText}
                    secureTextEntry={effectiveSecure}
                    keyboardType={keyboardType}
                    autoCapitalize={autoCapitalize}
                    autoComplete={autoComplete}
                    textContentType={textContentType}
                    returnKeyType={returnKeyType}
                    blurOnSubmit={blurOnSubmit}
                    onSubmitEditing={onSubmitEditing}
                    onKeyPress={onKeyPress}
                    editable={editable}
                    multiline={multiline}
                    numberOfLines={numberOfLines}
                    textAlignVertical={multiline ? 'top' : 'center'}
                    accessibilityLabel={label}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                />

                {canTogglePassword ? (
                    <TouchableOpacity
                        style={styles.toggleBtn}
                        onPress={() => setIsPasswordVisible((prev) => !prev)}
                        disabled={!editable}
                        activeOpacity={0.75}
                        accessibilityRole="button"
                        accessibilityLabel={
                            isPasswordVisible ? passwordHideLabel : passwordShowLabel
                        }
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                        <Text style={styles.toggleBtnText}>
                            {isPasswordVisible ? passwordHideLabel : passwordShowLabel}
                        </Text>
                    </TouchableOpacity>
                ) : null}
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginBottom: 18,
        width: '100%',
    },
    labelRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
    },
    label: {
        color: colors.atelierBlack,
        fontSize: 11.5,
        fontWeight: '700',
        letterSpacing: 0.9,
        textTransform: 'uppercase',
        fontFamily: typography.sans,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 10,
        minHeight: 48,
        overflow: 'hidden',
    },
    inputWrapperMultiline: {
        minHeight: 86,
        alignItems: 'flex-start',
    },
    input: {
        flex: 1,
        paddingHorizontal: 15,
        paddingVertical: 12,
        fontSize: 14.5,
        color: colors.atelierBlack,
        fontFamily: typography.sans,
        ...Platform.select({
            web: {
                outlineStyle: 'none',
            } as any,
        }),
    },
    inputWithToggle: {
        paddingRight: 8,
    },
    inputMultiline: {
        minHeight: 84,
        paddingTop: 12,
        paddingBottom: 12,
    },
    inputFocused: {
        borderColor: colors.champagneGold,
        backgroundColor: '#FFFFFF',
        borderWidth: 1.5,
    },
    inputError: {
        borderColor: colors.error,
        backgroundColor: colors.errorBg,
    },
    inputDisabled: {
        backgroundColor: colors.surfaceSubtle,
    },
    inputTextDisabled: {
        color: colors.textMuted,
    },
    toggleBtn: {
        minHeight: 44,
        paddingHorizontal: 14,
        justifyContent: 'center',
        alignItems: 'center',
    },
    toggleBtnText: {
        color: colors.champagneGold,
        fontSize: 11.5,
        fontWeight: '700',
        letterSpacing: 0.5,
        fontFamily: typography.sans,
    },
    errorText: {
        color: colors.error,
        fontSize: 12,
        marginTop: 6,
        fontFamily: typography.sans,
    },
});
