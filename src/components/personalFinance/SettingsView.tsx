// ==============================================================================
// ATELIER DIGITAL — M14: CONFIGURACIÓN BÁSICA DE FINANZAS PERSONALES
// Archivo: src/components/personalFinance/SettingsView.tsx
// ==============================================================================

import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import {
    PersonalCurrencyCode,
    PersonalDateFormat,
    PersonalFinancePreferences,
    PersonalFirstDayOfWeek,
    UpsertPersonalPreferencesDTO,
} from '../../types/personalFinance';
import { pfStyles, usePersonalFinanceLayout } from './personalFinanceStyles';

interface SettingsViewProps {
    preferences: PersonalFinancePreferences;
    onSavePreferences: (dto: UpsertPersonalPreferencesDTO) => Promise<void>;
}

export function SettingsView({ preferences, onSavePreferences }: SettingsViewProps) {
    const { isPhone } = usePersonalFinanceLayout();
    const [currency, setCurrency] = useState<PersonalCurrencyCode>(preferences.currency_code);
    const [dateFormat, setDateFormat] = useState<PersonalDateFormat>(preferences.date_format);
    const [firstDay, setFirstDay] = useState<PersonalFirstDayOfWeek>(
        preferences.first_day_of_week,
    );
    const [showInactive, setShowInactive] = useState<boolean>(
        preferences.show_inactive_accounts,
    );
    const [saving, setSaving] = useState(false);
    const [savedMsg, setSavedMsg] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const handleSave = async () => {
        try {
            setSaving(true);
            setErrorMsg(null);
            await onSavePreferences({
                currency_code: currency,
                date_format: dateFormat,
                first_day_of_week: firstDay,
                show_inactive_accounts: showInactive,
            });
            setSavedMsg('Preferencias personales actualizadas.');
        } catch (err: unknown) {
            setErrorMsg(
                err instanceof Error ? err.message : 'No se pudieron guardar las preferencias.',
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <View style={pfStyles.card}>
            <View>
                <Text style={pfStyles.sectionTitle}>Configuración de Finanzas Personales</Text>
                <Text style={pfStyles.sectionSubtitle}>
                    Preferencias exclusivas de tu espacio M14 (no alteran la configuración comercial
                    del Atelier).
                </Text>
            </View>

            {errorMsg ? (
                <View style={pfStyles.errorBanner}>
                    <Text style={pfStyles.errorBannerText}>{errorMsg}</Text>
                </View>
            ) : null}
            {savedMsg ? (
                <View style={pfStyles.successBanner}>
                    <Text style={pfStyles.successBannerText}>{savedMsg}</Text>
                </View>
            ) : null}

            {/* Moneda */}
            <View style={pfStyles.cardSubtle}>
                <Text style={pfStyles.inputLabel}>Moneda de visualización</Text>
                <View style={pfStyles.rowWrap}>
                    {(
                        [
                            { code: 'COP', label: 'COP · Peso Colombiano ($)' },
                            { code: 'USD', label: 'USD · Dólar (US$)' },
                            { code: 'EUR', label: 'EUR · Euro (€)' },
                        ] as const
                    ).map((opt) => (
                        <TouchableOpacity
                            key={opt.code}
                            style={[pfStyles.chip, currency === opt.code && pfStyles.chipActive]}
                            onPress={() => setCurrency(opt.code)}
                        >
                            <Text
                                style={[
                                    pfStyles.chipText,
                                    currency === opt.code && pfStyles.chipTextActive,
                                ]}
                            >
                                {opt.label}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>

            {/* Formato de fecha */}
            <View style={pfStyles.cardSubtle}>
                <Text style={pfStyles.inputLabel}>Formato de fecha</Text>
                <View style={pfStyles.rowWrap}>
                    {(
                        [
                            { fmt: 'DD/MM/YYYY', label: 'DD/MM/YYYY (16/12/2026)' },
                            { fmt: 'YYYY-MM-DD', label: 'YYYY-MM-DD (2026-12-16)' },
                            { fmt: 'MM/DD/YYYY', label: 'MM/DD/YYYY (12/16/2026)' },
                        ] as const
                    ).map((opt) => (
                        <TouchableOpacity
                            key={opt.fmt}
                            style={[pfStyles.chip, dateFormat === opt.fmt && pfStyles.chipActive]}
                            onPress={() => setDateFormat(opt.fmt)}
                        >
                            <Text
                                style={[
                                    pfStyles.chipText,
                                    dateFormat === opt.fmt && pfStyles.chipTextActive,
                                ]}
                            >
                                {opt.label}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>

            {/* Primer día de la semana */}
            <View style={pfStyles.cardSubtle}>
                <Text style={pfStyles.inputLabel}>Primer día de la semana en Calendario</Text>
                <View style={pfStyles.rowWrap}>
                    <TouchableOpacity
                        style={[pfStyles.chip, firstDay === 1 && pfStyles.chipActive]}
                        onPress={() => setFirstDay(1)}
                    >
                        <Text style={[pfStyles.chipText, firstDay === 1 && pfStyles.chipTextActive]}>
                            Lunes
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[pfStyles.chip, firstDay === 0 && pfStyles.chipActive]}
                        onPress={() => setFirstDay(0)}
                    >
                        <Text style={[pfStyles.chipText, firstDay === 0 && pfStyles.chipTextActive]}>
                            Domingo
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Mostrar cuentas inactivas por defecto */}
            <View style={pfStyles.cardSubtle}>
                <Text style={pfStyles.inputLabel}>Cuentas inactivas</Text>
                <View style={pfStyles.rowWrap}>
                    <TouchableOpacity
                        style={[pfStyles.chip, showInactive && pfStyles.chipActive]}
                        onPress={() => setShowInactive((p) => !p)}
                    >
                        <Text
                            style={[
                                pfStyles.chipText,
                                showInactive && pfStyles.chipTextActive,
                            ]}
                        >
                            {showInactive
                                ? '✓ Mostrar cuentas inactivas en listados'
                                : 'Ocultar cuentas inactivas por defecto'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            <View style={{ alignItems: isPhone ? 'stretch' : 'flex-end' }}>
                <TouchableOpacity
                    style={[pfStyles.primaryBtn, isPhone && { width: '100%', minHeight: 46 }]}
                    disabled={saving}
                    onPress={handleSave}
                >
                    <Text style={pfStyles.primaryBtnText}>
                        {saving ? 'Guardando...' : 'Guardar Configuración'}
                    </Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}
