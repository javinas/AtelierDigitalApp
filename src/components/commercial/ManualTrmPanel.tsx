// ==============================================================================
// ATELIER DIGITAL — MÓDULO 05: TRM AUTOMÁTICA EN VIVO & DIVISAS (M05)
// Archivo: src/components/commercial/ManualTrmPanel.tsx
// ==============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import {
    AtelierCurrencyRate,
    CurrencyRateBase,
    CurrencyRateTarget,
    LiveTrmSnapshot,
} from '../../types/commercial';
import {
    deactivateCurrencyRate,
    fetchActiveCurrencyRates,
    fetchCurrencyRateHistory,
    fetchLiveTrmRates,
    saveManualCurrencyRate,
} from '../../services/commercialService';
import { colors } from '../../theme/colors';
import { commercialStyles as styles } from './commercialStyles';
import {
    CURRENCY_PAIR_PRESETS,
    formatCurrencyRateValue,
    formatMaterialMoney,
    formatShortDateEs,
} from './materialLabels';

export interface ManualTrmPanelProps {
    initialLiveTrm?: LiveTrmSnapshot | null;
    onLiveTrmLoaded?: (snapshot: LiveTrmSnapshot | null) => void;
    onRatesChanged?: (activeRates: AtelierCurrencyRate[]) => void;
}

type ConverterCurrency = 'USD' | 'EUR' | 'COP';

const QUICK_CONVERTER_AMOUNTS: Record<ConverterCurrency, string[]> = {
    USD: ['10', '25', '50', '100', '250', '500'],
    EUR: ['10', '25', '50', '100', '250', '500'],
    COP: ['50000', '100000', '250000', '500000', '1000000'],
};

function getBogotaIsoDate(offsetDays = 0): string {
    const bogotaMs = Date.now() - 5 * 3600 * 1000 + offsetDays * 86_400_000;
    const d = new Date(bogotaMs);
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export const ManualTrmPanel: React.FC<ManualTrmPanelProps> = ({
    initialLiveTrm = null,
    onLiveTrmLoaded,
    onRatesChanged,
}) => {
    const { width } = useWindowDimensions();
    const isCompact = width < 760;

    // TRM Oficial Automática en Vivo (Bajo Demanda)
    const [queryDate, setQueryDate] = useState<string>(() => getBogotaIsoDate(0));
    const [liveTrm, setLiveTrm] = useState<LiveTrmSnapshot | null>(initialLiveTrm);
    const [liveLoading, setLiveLoading] = useState<boolean>(!initialLiveTrm);
    const [liveError, setLiveError] = useState<string | null>(null);

    // Conversor rápido de taller (informativo)
    const [convCurrency, setConvCurrency] = useState<ConverterCurrency>('USD');
    const [convAmountInput, setConvAmountInput] = useState<string>('100');

    // Sección opcional secundaria (BD atelier_currency_rates)
    const [showManualSection, setShowManualSection] = useState<boolean>(false);
    const [activeRates, setActiveRates] = useState<AtelierCurrencyRate[]>([]);
    const [historyRates, setHistoryRates] = useState<AtelierCurrencyRate[]>([]);
    const [loadingManual, setLoadingManual] = useState<boolean>(true);
    const [loadManualError, setLoadManualError] = useState<string | null>(null);

    const [baseCurrency, setBaseCurrency] = useState<CurrencyRateBase>('USD');
    const [targetCurrency, setTargetCurrency] = useState<CurrencyRateTarget>('COP');
    const [rateValueInput, setRateValueInput] = useState('');
    const [effectiveDateInput, setEffectiveDateInput] = useState(() => getBogotaIsoDate(0));
    const [sourceNoteInput, setSourceNoteInput] = useState('');
    const [saving, setSaving] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [actionSuccess, setActionSuccess] = useState<string | null>(null);
    const [deactivatingId, setDeactivatingId] = useState<string | null>(null);

    const queryLiveTrm = useCallback(
        async (targetDate: string, forceRefresh = false) => {
            setLiveLoading(true);
            setLiveError(null);
            const res = await fetchLiveTrmRates(targetDate, forceRefresh);
            setLiveLoading(false);
            if (res.error || !res.data) {
                setLiveError(
                    res.error || 'No fue posible consultar la TRM oficial en este momento.'
                );
                return;
            }
            setLiveTrm(res.data);
            onLiveTrmLoaded?.(res.data);
        },
        [onLiveTrmLoaded]
    );

    const loadAllManualRates = useCallback(async () => {
        const [activeRes, historyRes] = await Promise.all([
            fetchActiveCurrencyRates(),
            fetchCurrencyRateHistory(undefined, 30),
        ]);
        setActiveRates(activeRes.data);
        setHistoryRates(historyRes.data);
        setLoadManualError(activeRes.error || historyRes.error);
        setLoadingManual(false);
        onRatesChanged?.(activeRes.data);
    }, [onRatesChanged]);

    useEffect(() => {
        let active = true;
        if (!initialLiveTrm) {
            fetchLiveTrmRates(getBogotaIsoDate(0), false).then((res) => {
                if (!active) return;
                setLiveLoading(false);
                if (res.error || !res.data) {
                    setLiveError(
                        res.error || 'No fue posible consultar la TRM oficial automáticamente.'
                    );
                } else {
                    setLiveTrm(res.data);
                    onLiveTrmLoaded?.(res.data);
                }
            });
        }

        Promise.all([
            fetchActiveCurrencyRates(),
            fetchCurrencyRateHistory(undefined, 30),
        ]).then(([activeRes, historyRes]) => {
            if (!active) return;
            setActiveRates(activeRes.data);
            setHistoryRates(historyRes.data);
            setLoadManualError(activeRes.error || historyRes.error);
            setLoadingManual(false);
            onRatesChanged?.(activeRes.data);
        });

        return () => {
            active = false;
        };
    }, [initialLiveTrm, onLiveTrmLoaded, onRatesChanged]);

    const handleSelectQuickDate = (offsetDays: number) => {
        const nextDate = getBogotaIsoDate(offsetDays);
        setQueryDate(nextDate);
        void queryLiveTrm(nextDate, false);
    };

    const handleSaveManualRate = async () => {
        setActionError(null);
        setActionSuccess(null);
        const parsed = Number(rateValueInput.trim().replace(/,/g, '.'));
        if (!Number.isFinite(parsed) || parsed <= 0) {
            setActionError('Ingrese un valor numérico positivo mayor a 0 para la tasa.');
            return;
        }

        setSaving(true);
        const res = await saveManualCurrencyRate({
            base_currency: baseCurrency,
            target_currency: targetCurrency,
            rate_value: parsed,
            effective_date: effectiveDateInput.trim() || getBogotaIsoDate(0),
            source_note: sourceNoteInput.trim() || null,
            is_active: true,
        });
        setSaving(false);

        if (res.error || !res.data) {
            setActionError(res.error || 'No fue posible guardar la tasa fija.');
            return;
        }

        setRateValueInput('');
        setSourceNoteInput('');
        setActionSuccess('Tasa fija guardada en el historial opcional del atelier.');
        await loadAllManualRates();
    };

    const handleDeactivate = async (id: string) => {
        setActionError(null);
        setActionSuccess(null);
        setDeactivatingId(id);
        const res = await deactivateCurrencyRate(id);
        setDeactivatingId(null);
        if (res.error) {
            setActionError(res.error);
            return;
        }
        await loadAllManualRates();
    };

    const handleCopyLiveToForm = () => {
        if (!liveTrm?.rates.usd_cop) return;
        setBaseCurrency('USD');
        setTargetCurrency('COP');
        setRateValueInput(String(liveTrm.rates.usd_cop));
        setEffectiveDateInput(liveTrm.effective_date || queryDate);
        setSourceNoteInput(liveTrm.trm_source);
        setShowManualSection(true);
    };

    const parsedConvAmount = convAmountInput.trim()
        ? Number(convAmountInput.trim().replace(/,/g, '.'))
        : 0;
    const safeAmount = Number.isFinite(parsedConvAmount) && parsedConvAmount >= 0 ? parsedConvAmount : 0;

    const usdCopRate = liveTrm?.rates.usd_cop ?? null;
    const eurUsdRate = liveTrm?.rates.eur_usd ?? null;
    const eurCopRate = liveTrm?.rates.eur_cop ?? null;

    let convUsd: number | null = null;
    let convEur: number | null = null;
    let convCop: number | null = null;

    if (convCurrency === 'USD') {
        convUsd = safeAmount;
        convCop = usdCopRate ? safeAmount * usdCopRate : null;
        convEur = eurUsdRate ? safeAmount / eurUsdRate : null;
    } else if (convCurrency === 'EUR') {
        convEur = safeAmount;
        convUsd = eurUsdRate ? safeAmount * eurUsdRate : null;
        convCop = eurCopRate ? safeAmount * eurCopRate : null;
    } else {
        convCop = safeAmount;
        convUsd = usdCopRate ? safeAmount / usdCopRate : null;
        convEur = eurCopRate ? safeAmount / eurCopRate : null;
    }

    const todayIso = getBogotaIsoDate(0);
    const yesterdayIso = getBogotaIsoDate(-1);
    const sevenDaysIso = getBogotaIsoDate(-7);

    return (
        <View style={{ gap: 16 }}>
            {/* Banner informativo de arquitectura eficiente sin llenar BD */}
            <View style={local.policyBanner}>
                <Text style={local.policyEyebrow}>
                    ✦ CONSULTA AUTOMÁTICA BAJO DEMANDA · CERO LLENADO DE BASE DE DATOS
                </Text>
                <Text style={local.policyBody}>
                    La TRM oficial de Colombia (Superintendencia Financiera vía datos.gov.co) y el Euro (Banco Central Europeo vía Frankfurter) se consultan en vivo únicamente para el día que necesites, sin llenar tu base de datos ni reconvertir propuestas o cotizaciones ya emitidas.
                </Text>
            </View>

            {/* Bloque principal: TRM Oficial & Divisas en Vivo */}
            <View style={local.obsidianPanel}>
                <View
                    style={{
                        flexDirection: isCompact ? 'column' : 'row',
                        justifyContent: 'space-between',
                        alignItems: isCompact ? 'flex-start' : 'center',
                        gap: 12,
                        marginBottom: 14,
                    }}
                >
                    <View style={{ flex: 1 }}>
                        <Text style={local.panelEyebrow}>
                            TRM OFICIAL & DIVISAS EN VIVO
                        </Text>
                        <Text style={local.panelTitle}>
                            Cotización Cambiaria del Día o Histórica
                        </Text>
                        <Text style={local.panelSub}>
                            {liveTrm
                                ? `Vigencia oficial: ${formatShortDateEs(liveTrm.valid_from || liveTrm.effective_date)}${
                                      liveTrm.valid_until && liveTrm.valid_until !== liveTrm.valid_from
                                          ? ` al ${formatShortDateEs(liveTrm.valid_until)}`
                                          : ''
                                  } · ${liveTrm.trm_source}`
                                : 'Selecciona hoy o una fecha específica para consultar en vivo.'}
                        </Text>
                    </View>

                    {/* Selector de fecha bajo demanda */}
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: 8,
                        }}
                    >
                        <TouchableOpacity
                            style={[
                                local.dateQuickBtn,
                                queryDate === todayIso && local.dateQuickBtnActive,
                            ]}
                            onPress={() => handleSelectQuickDate(0)}
                        >
                            <Text
                                style={[
                                    local.dateQuickText,
                                    queryDate === todayIso && local.dateQuickTextActive,
                                ]}
                            >
                                Hoy
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                local.dateQuickBtn,
                                queryDate === yesterdayIso && local.dateQuickBtnActive,
                            ]}
                            onPress={() => handleSelectQuickDate(-1)}
                        >
                            <Text
                                style={[
                                    local.dateQuickText,
                                    queryDate === yesterdayIso && local.dateQuickTextActive,
                                ]}
                            >
                                Ayer
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                local.dateQuickBtn,
                                queryDate === sevenDaysIso && local.dateQuickBtnActive,
                            ]}
                            onPress={() => handleSelectQuickDate(-7)}
                        >
                            <Text
                                style={[
                                    local.dateQuickText,
                                    queryDate === sevenDaysIso && local.dateQuickTextActive,
                                ]}
                            >
                                Hace 7d
                            </Text>
                        </TouchableOpacity>

                        {Platform.OS === 'web' ? (
                            React.createElement('input', {
                                type: 'date',
                                value: queryDate,
                                max: todayIso,
                                onChange: (e: { target: { value: string } }) => {
                                    const val = e.target.value;
                                    if (val) {
                                        setQueryDate(val);
                                        void queryLiveTrm(val, false);
                                    }
                                },
                                style: {
                                    backgroundColor: '#241F1A',
                                    color: '#F8F2E9',
                                    border: '1px solid rgba(197, 168, 128, 0.5)',
                                    borderRadius: 8,
                                    padding: '6px 10px',
                                    fontSize: 12,
                                    colorScheme: 'dark',
                                },
                            })
                        ) : (
                            <TextInput
                                style={local.nativeDateInput}
                                value={queryDate}
                                onChangeText={setQueryDate}
                                placeholder="YYYY-MM-DD"
                                placeholderTextColor="#8A7E72"
                            />
                        )}

                        <TouchableOpacity
                            style={local.refreshGoldBtn}
                            onPress={() => queryLiveTrm(queryDate, true)}
                            disabled={liveLoading}
                        >
                            {liveLoading ? (
                                <ActivityIndicator size="small" color="#171411" />
                            ) : (
                                <Text style={local.refreshGoldBtnText}>↻ Consultar</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>

                {liveError ? (
                    <View style={local.liveErrorBox}>
                        <Text style={{ color: '#FAD2D2', fontSize: 12 }}>{liveError}</Text>
                    </View>
                ) : null}

                {/* 3 Tarjetas de Tasas en Vivo */}
                <View style={{ flexDirection: isCompact ? 'column' : 'row', gap: 12 }}>
                    <View style={local.rateCardPrimary}>
                        <Text style={local.rateCardEyebrow}>DÓLAR OFICIAL COLOMBIA · USD → COP</Text>
                        <Text style={local.rateCardValue}>
                            {usdCopRate ? formatCurrencyRateValue(usdCopRate, 'COP') : '—'}
                        </Text>
                        <Text style={local.rateCardMeta}>
                            {liveTrm?.rates.cop_usd
                                ? `Inverso: 1.000 COP ≈ $${(liveTrm.rates.cop_usd * 1000).toFixed(4)} USD`
                                : 'Superintendencia Financiera de Colombia'}
                        </Text>
                    </View>

                    <View style={local.rateCardSecondary}>
                        <Text style={local.rateCardEyebrow}>EURO EN PESOS · EUR → COP</Text>
                        <Text style={local.rateCardValue}>
                            {eurCopRate ? formatCurrencyRateValue(eurCopRate, 'COP') : '—'}
                        </Text>
                        <Text style={local.rateCardMeta}>
                            Cruce oficial BCE × TRM Colombia
                        </Text>
                    </View>

                    <View style={local.rateCardSecondary}>
                        <Text style={local.rateCardEyebrow}>EURO / DÓLAR · EUR → USD</Text>
                        <Text style={local.rateCardValue}>
                            {eurUsdRate ? formatCurrencyRateValue(eurUsdRate, 'USD') : '—'}
                        </Text>
                        <Text style={local.rateCardMeta}>
                            {liveTrm?.ecb_source
                                ? `${liveTrm.ecb_source} (${formatShortDateEs(liveTrm.ecb_date)})`
                                : 'Referencia BCE'}
                        </Text>
                    </View>
                </View>
            </View>

            {/* Conversor Rápido de Taller (solo lectura informativa) */}
            <View style={styles.sectionCard}>
                <View style={styles.sectionCardHeader}>
                    <View>
                        <Text style={styles.sectionCardTitle}>
                            Conversor Rápido de Taller (Informativo)
                        </Text>
                        <Text style={styles.sectionCardSubtitle}>
                            Calcula equivalencias al instante para compras de telas importadas sin guardar registros en la base de datos.
                        </Text>
                    </View>
                </View>

                <View style={{ flexDirection: isCompact ? 'column' : 'row', gap: 14, alignItems: isCompact ? 'stretch' : 'flex-end' }}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.formLabel}>Moneda de Origen</Text>
                        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                            {(['USD', 'EUR', 'COP'] as ConverterCurrency[]).map((cur) => {
                                const active = convCurrency === cur;
                                return (
                                    <TouchableOpacity
                                        key={cur}
                                        style={[styles.chipBtn, active && styles.chipBtnActive]}
                                        onPress={() => {
                                            setConvCurrency(cur);
                                            setConvAmountInput(cur === 'COP' ? '250000' : '100');
                                        }}
                                    >
                                        <Text
                                            style={[
                                                styles.chipBtnText,
                                                active && styles.chipBtnTextActive,
                                            ]}
                                        >
                                            {cur}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <Text style={styles.formLabel}>Monto a Convertir ({convCurrency})</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                            {QUICK_CONVERTER_AMOUNTS[convCurrency].map((amt) => (
                                <TouchableOpacity
                                    key={amt}
                                    style={[
                                        local.quickAmtChip,
                                        convAmountInput.trim() === amt && local.quickAmtChipActive,
                                    ]}
                                    onPress={() => setConvAmountInput(amt)}
                                >
                                    <Text
                                        style={[
                                            local.quickAmtText,
                                            convAmountInput.trim() === amt && local.quickAmtTextActive,
                                        ]}
                                    >
                                        {Number(amt).toLocaleString('es-CO')}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TextInput
                            style={[styles.formInput, { marginBottom: 0 }]}
                            keyboardType="numeric"
                            value={convAmountInput}
                            onChangeText={setConvAmountInput}
                            placeholder="100"
                            placeholderTextColor={colors.textMuted}
                        />
                    </View>

                    <View style={{ flex: 1.3, flexDirection: isCompact ? 'column' : 'row', gap: 10 }}>
                        <View style={local.convResultBox}>
                            <Text style={local.convResultLabel}>EQUIVALENTE COP</Text>
                            <Text style={local.convResultValue}>
                                {convCop !== null ? formatMaterialMoney(convCop, 'COP') : '—'}
                            </Text>
                        </View>
                        <View style={local.convResultBox}>
                            <Text style={local.convResultLabel}>EQUIVALENTE USD</Text>
                            <Text style={local.convResultValue}>
                                {convUsd !== null ? formatMaterialMoney(convUsd, 'USD') : '—'}
                            </Text>
                        </View>
                        <View style={local.convResultBox}>
                            <Text style={local.convResultLabel}>EQUIVALENTE EUR</Text>
                            <Text style={local.convResultValue}>
                                {convEur !== null ? formatMaterialMoney(convEur, 'EUR') : '—'}
                            </Text>
                        </View>
                    </View>
                </View>
            </View>

            {/* Sección secundaria colapsable opcional (para fijar tasa manual solo si Katherine lo requiere) */}
            <View style={styles.sectionCard}>
                <TouchableOpacity
                    style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                    }}
                    onPress={() => setShowManualSection((prev) => !prev)}
                >
                    <View style={{ flex: 1 }}>
                        <Text style={styles.sectionCardTitle}>
                            {showManualSection ? '▾' : '▸'} Tasas Fijas Personalizadas en Historial (Opcional)
                        </Text>
                        <Text style={styles.sectionCardSubtitle}>
                            Solo si deseas guardar una tasa pactada de mesa de cambio en la base de datos ({activeRates.length} activa · {historyRates.length} históricas).
                        </Text>
                    </View>
                    <View style={styles.secondaryOutlineBtn}>
                        <Text style={styles.secondaryOutlineBtnText}>
                            {showManualSection ? 'Ocultar' : 'Desplegar'}
                        </Text>
                    </View>
                </TouchableOpacity>

                {showManualSection ? (
                    <View style={{ marginTop: 16, gap: 14 }}>
                        {loadManualError ? (
                            <View style={local.manualErrorBox}>
                                <Text style={{ color: colors.error, fontSize: 12 }}>{loadManualError}</Text>
                            </View>
                        ) : null}

                        {actionError ? (
                            <View style={local.manualErrorBox}>
                                <Text style={{ color: colors.error, fontSize: 12 }}>{actionError}</Text>
                            </View>
                        ) : null}

                        {actionSuccess ? (
                            <View style={local.manualSuccessBox}>
                                <Text style={{ color: '#255C37', fontSize: 12 }}>{actionSuccess}</Text>
                            </View>
                        ) : null}

                        {/* Tasas guardadas activas */}
                        {loadingManual ? (
                            <ActivityIndicator size="small" color={colors.champagneGold} />
                        ) : activeRates.length > 0 ? (
                            <View style={{ gap: 8 }}>
                                <Text style={styles.formLabel}>Tasas Fijas Activas en BD</Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                                    {activeRates.map((rate) => (
                                        <View key={rate.id} style={local.savedRateChip}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={{ fontSize: 10, fontWeight: '700', color: colors.bronze }}>
                                                    {rate.base_currency} → {rate.target_currency}
                                                </Text>
                                                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.atelierBlack }}>
                                                    {formatCurrencyRateValue(rate.rate_value, rate.target_currency)}
                                                </Text>
                                                <Text style={{ fontSize: 10, color: colors.textMuted }}>
                                                    {formatShortDateEs(rate.effective_date)}
                                                    {rate.source_note ? ` · ${rate.source_note}` : ''}
                                                </Text>
                                            </View>
                                            <TouchableOpacity
                                                style={styles.secondaryOutlineBtn}
                                                disabled={deactivatingId === rate.id}
                                                onPress={() => handleDeactivate(rate.id)}
                                            >
                                                <Text style={styles.secondaryOutlineBtnText}>
                                                    {deactivatingId === rate.id ? '...' : 'Desactivar'}
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                </View>
                            </View>
                        ) : null}

                        {/* Formulario opcional */}
                        <View style={{ backgroundColor: '#FAF8F5', padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#EAE1D5' }}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                                <Text style={styles.formLabel}>Fijar Tasa Manual en Base de Datos</Text>
                                {usdCopRate ? (
                                    <TouchableOpacity
                                        style={local.copyLiveBtn}
                                        onPress={handleCopyLiveToForm}
                                    >
                                        <Text style={local.copyLiveBtnText}>
                                            ⚡ Usar TRM oficial (${usdCopRate.toLocaleString('es-CO')})
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>

                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                                {CURRENCY_PAIR_PRESETS.map((preset) => {
                                    const active =
                                        baseCurrency === preset.base &&
                                        targetCurrency === preset.target;
                                    return (
                                        <TouchableOpacity
                                            key={preset.shortLabel}
                                            style={[styles.chipBtn, active && styles.chipBtnActive]}
                                            onPress={() => {
                                                setBaseCurrency(preset.base);
                                                setTargetCurrency(preset.target);
                                            }}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipBtnText,
                                                    active && styles.chipBtnTextActive,
                                                ]}
                                            >
                                                {preset.shortLabel}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                <View style={[styles.formGroup, styles.formCol]}>
                                    <Text style={styles.formLabel}>
                                        Valor Tasa ({baseCurrency} → {targetCurrency}) *
                                    </Text>
                                    <TextInput
                                        style={styles.formInput}
                                        placeholder="Ej: 4240.50"
                                        placeholderTextColor={colors.textMuted}
                                        keyboardType="numeric"
                                        value={rateValueInput}
                                        onChangeText={setRateValueInput}
                                    />
                                </View>
                                <View style={[styles.formGroup, styles.formCol]}>
                                    <Text style={styles.formLabel}>Fecha Efectiva</Text>
                                    <TextInput
                                        style={styles.formInput}
                                        placeholder="YYYY-MM-DD"
                                        placeholderTextColor={colors.textMuted}
                                        value={effectiveDateInput}
                                        onChangeText={setEffectiveDateInput}
                                    />
                                </View>
                                <View style={[styles.formGroup, { flex: 1.3 }]}>
                                    <Text style={styles.formLabel}>Nota / Fuente</Text>
                                    <TextInput
                                        style={styles.formInput}
                                        placeholder="Ej: Mesa de cambio / Tasa pactada"
                                        placeholderTextColor={colors.textMuted}
                                        value={sourceNoteInput}
                                        onChangeText={setSourceNoteInput}
                                    />
                                </View>
                            </View>

                            <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
                                <TouchableOpacity
                                    style={styles.primaryGoldBtn}
                                    onPress={handleSaveManualRate}
                                    disabled={saving}
                                >
                                    {saving ? (
                                        <ActivityIndicator size="small" color={colors.atelierBlack} />
                                    ) : (
                                        <Text style={styles.primaryGoldBtnText}>
                                            Guardar Tasa Fija Opcional
                                        </Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </View>

                        {historyRates.length > 0 ? (
                            <View style={{ gap: 6 }}>
                                <Text style={styles.formLabel}>
                                    Historial Guardado ({historyRates.length})
                                </Text>
                                {historyRates.slice(0, 10).map((item) => (
                                    <View key={item.id} style={styles.tableDataRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.tableDataText}>
                                                {item.base_currency} → {item.target_currency} ·{' '}
                                                {formatCurrencyRateValue(item.rate_value, item.target_currency)}
                                            </Text>
                                            <Text style={styles.tableDataSubText}>
                                                Vigencia: {formatShortDateEs(item.effective_date)}
                                                {item.source_note ? ` · ${item.source_note}` : ''}
                                            </Text>
                                        </View>
                                        <View
                                            style={{
                                                paddingHorizontal: 9,
                                                paddingVertical: 3,
                                                borderRadius: 999,
                                                backgroundColor: item.is_active ? '#EDF6F0' : '#F4F1EB',
                                            }}
                                        >
                                            <Text
                                                style={{
                                                    fontSize: 10,
                                                    fontWeight: '700',
                                                    color: item.is_active ? '#3B6E4C' : '#8A7E72',
                                                }}
                                            >
                                                {item.is_active ? 'ACTIVA' : 'INACTIVA'}
                                            </Text>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        ) : null}
                    </View>
                ) : null}
            </View>
        </View>
    );
};

const local = StyleSheet.create({
    policyBanner: {
        backgroundColor: '#FAF5EC',
        borderWidth: 1,
        borderColor: '#E5D3B3',
        borderRadius: 12,
        padding: 14,
    },
    policyEyebrow: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.bronze,
        letterSpacing: 0.7,
    },
    policyBody: {
        fontSize: 12,
        color: '#4A3E31',
        marginTop: 4,
        lineHeight: 18,
    },
    obsidianPanel: {
        backgroundColor: '#171411',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.45)',
    },
    panelEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: '#C5A880',
        marginBottom: 4,
    },
    panelTitle: {
        fontFamily: 'serif',
        fontSize: 20,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    panelSub: {
        fontSize: 12,
        color: '#C9BEB0',
        marginTop: 3,
    },
    dateQuickBtn: {
        backgroundColor: 'rgba(248, 242, 233, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(197, 168, 128, 0.35)',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 7,
    },
    dateQuickBtnActive: {
        backgroundColor: '#C5A880',
        borderColor: '#C5A880',
    },
    dateQuickText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    dateQuickTextActive: {
        color: '#171411',
    },
    nativeDateInput: {
        backgroundColor: '#241F1A',
        color: '#F8F2E9',
        borderWidth: 1,
        borderColor: 'rgba(197, 168, 128, 0.5)',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        fontSize: 12,
        minWidth: 112,
    },
    refreshGoldBtn: {
        backgroundColor: '#C5A880',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 7,
        minWidth: 96,
        alignItems: 'center',
        justifyContent: 'center',
    },
    refreshGoldBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
    },
    liveErrorBox: {
        backgroundColor: 'rgba(180, 50, 50, 0.25)',
        borderWidth: 1,
        borderColor: 'rgba(245, 160, 160, 0.45)',
        borderRadius: 8,
        padding: 10,
        marginBottom: 12,
    },
    rateCardPrimary: {
        flex: 1.2,
        backgroundColor: 'rgba(197, 168, 128, 0.14)',
        borderWidth: 1,
        borderColor: '#C5A880',
        borderRadius: 12,
        padding: 14,
    },
    rateCardSecondary: {
        flex: 1,
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.12)',
        borderRadius: 12,
        padding: 14,
    },
    rateCardEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        color: '#C5A880',
        letterSpacing: 0.7,
    },
    rateCardValue: {
        fontFamily: 'serif',
        fontSize: 22,
        fontWeight: '700',
        color: '#F8F2E9',
        marginTop: 4,
    },
    rateCardMeta: {
        fontSize: 11,
        color: '#C9BEB0',
        marginTop: 4,
    },
    quickAmtChip: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },
    quickAmtChipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    quickAmtText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#5C5248',
    },
    quickAmtTextActive: {
        color: '#F8F2E9',
    },
    convResultBox: {
        flex: 1,
        backgroundColor: '#F8F2E9',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 10,
        padding: 12,
        justifyContent: 'center',
    },
    convResultLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: colors.bronze,
        letterSpacing: 0.6,
    },
    convResultValue: {
        fontFamily: 'serif',
        fontSize: 16,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginTop: 4,
    },
    manualErrorBox: {
        backgroundColor: colors.errorBg,
        borderWidth: 1,
        borderColor: colors.errorBorder,
        padding: 10,
        borderRadius: 8,
    },
    manualSuccessBox: {
        backgroundColor: '#F1F7F2',
        borderWidth: 1,
        borderColor: '#C2DFCA',
        padding: 10,
        borderRadius: 8,
    },
    savedRateChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 10,
        padding: 10,
        minWidth: 250,
    },
    copyLiveBtn: {
        backgroundColor: '#FAF3E6',
        borderWidth: 1,
        borderColor: '#D6B987',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    copyLiveBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#7B5B2D',
    },
});
