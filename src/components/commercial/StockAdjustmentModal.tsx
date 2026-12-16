// ==============================================================================
// ATELIER DIGITAL — MÓDULO 05: MODAL DE AJUSTES MANUALES Y BITÁCORA APPEND-ONLY
// Archivo: src/components/commercial/StockAdjustmentModal.tsx
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import {
    AtelierSupplier,
    MaterialItem,
    MaterialStockAdjustment,
    StockAdjustmentType,
} from '../../types/commercial';
import {
    createCommercialAssetSignedUrl,
    fetchStockAdjustmentsByMaterial,
    recordStockAdjustment,
} from '../../services/commercialService';
import { colors } from '../../theme/colors';
import { commercialStyles as styles } from './commercialStyles';
import {
    STOCK_ADJUSTMENT_TYPE_LABELS,
    STOCK_ADJUSTMENT_TYPE_OPTIONS,
    isValidHexColor,
} from './materialLabels';
import {
    STOCK_QUICK_QUANTITIES,
    STOCK_REASON_PRESETS,
    suggestStockReference,
} from './materialPresets';

export interface StockAdjustmentModalProps {
    visible: boolean;
    material: MaterialItem | null;
    suppliers: AtelierSupplier[];
    onClose: () => void;
    onAdjusted: (adjustment: MaterialStockAdjustment) => void;
}

export const StockAdjustmentModal: React.FC<StockAdjustmentModalProps> = (props) => {
    if (!props.visible || !props.material) return null;
    return (
        <Modal
            visible={props.visible}
            transparent
            animationType="fade"
            onRequestClose={props.onClose}
        >
            <StockAdjustmentModalInner
                key={props.material.id}
                material={props.material}
                suppliers={props.suppliers}
                onClose={props.onClose}
                onAdjusted={props.onAdjusted}
            />
        </Modal>
    );
};

interface StockAdjustmentModalInnerProps {
    material: MaterialItem;
    suppliers: AtelierSupplier[];
    onClose: () => void;
    onAdjusted: (adjustment: MaterialStockAdjustment) => void;
}

const TYPE_VISUAL_META: Record<
    StockAdjustmentType,
    { icon: string; badgeBg: string; badgeText: string; border: string }
> = {
    purchase_entry: {
        icon: '+ Compra',
        badgeBg: '#EBF5EE',
        badgeText: '#255C37',
        border: '#255C37',
    },
    manual_in: {
        icon: '+ Ingreso',
        badgeBg: '#FAF3E6',
        badgeText: '#8A6A4A',
        border: '#A78350',
    },
    manual_out: {
        icon: '− Salida',
        badgeBg: '#FCEEEE',
        badgeText: '#8E2A2A',
        border: '#A83838',
    },
    manual_count: {
        icon: '⚖ Arqueo',
        badgeBg: '#EDF3FA',
        badgeText: '#2A4E7A',
        border: '#2A4E7A',
    },
    initial_load: {
        icon: '✦ Inicial',
        badgeBg: '#EFECE6',
        badgeText: '#171411',
        border: '#171411',
    },
};

const StockAdjustmentModalInner: React.FC<StockAdjustmentModalInnerProps> = ({
    material,
    suppliers,
    onClose,
    onAdjusted,
}) => {
    const { width, height } = useWindowDimensions();
    const isCompact = width < 680;
    const modalHeight = Math.min(height * 0.92, 860);

    const [history, setHistory] = useState<MaterialStockAdjustment[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(true);
    const [historyError, setHistoryError] = useState<string | null>(null);

    const [liveStock, setLiveStock] = useState<number>(Number(material.current_stock ?? 0));
    const [adjustmentType, setAdjustmentType] = useState<StockAdjustmentType>('purchase_entry');
    const [quantityInput, setQuantityInput] = useState('');
    const [supplierId, setSupplierId] = useState<string | null>(material.supplier_id || null);
    const [referenceCode, setReferenceCode] = useState('');
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);
    const [thumbUrl, setThumbUrl] = useState<string | null>(material.photo_url || null);

    useEffect(() => {
        let active = true;
        fetchStockAdjustmentsByMaterial(material.id, 40).then((res) => {
            if (!active) return;
            setHistory(res.data);
            setHistoryError(res.error);
            setLoadingHistory(false);
        });

        if (material.storage_path) {
            createCommercialAssetSignedUrl(material.storage_path).then((res) => {
                if (active && res.data) {
                    setThumbUrl(res.data);
                }
            });
        }

        return () => {
            active = false;
        };
    }, [material.id, material.storage_path]);

    const parsedInput = quantityInput.trim()
        ? Number(quantityInput.trim().replace(/,/g, '.'))
        : Number.NaN;

    const previewDelta =
        Number.isFinite(parsedInput) && parsedInput >= 0
            ? adjustmentType === 'manual_count'
                ? Number((parsedInput - liveStock).toFixed(2))
                : adjustmentType === 'manual_out'
                  ? Number((-parsedInput).toFixed(2))
                  : Number(parsedInput.toFixed(2))
            : null;

    const previewNewStock =
        previewDelta !== null ? Number((liveStock + previewDelta).toFixed(2)) : null;

    const selectedTypeConfig = STOCK_ADJUSTMENT_TYPE_OPTIONS.find(
        (opt) => opt.id === adjustmentType
    );

    const handleRecordAdjustment = async () => {
        setFormError(null);
        setSuccessMsg(null);

        if (!Number.isFinite(parsedInput) || parsedInput < 0) {
            setFormError(
                adjustmentType === 'manual_count'
                    ? 'Ingrese un conteo físico válido mayor o igual a 0.'
                    : 'Ingrese una cantidad numérica válida mayor a 0.'
            );
            return;
        }

        if (adjustmentType !== 'manual_count' && parsedInput <= 0) {
            setFormError('La cantidad del movimiento debe ser mayor a 0.');
            return;
        }

        if (previewNewStock !== null && previewNewStock < 0) {
            setFormError('El stock resultante no puede ser menor a 0.');
            return;
        }

        setSaving(true);
        const res = await recordStockAdjustment({
            material_id: material.id,
            adjustment_type: adjustmentType,
            ...(adjustmentType === 'manual_count'
                ? { target_new_stock: Number(parsedInput.toFixed(2)) }
                : { quantity_delta: previewDelta ?? 0 }),
            supplier_id: supplierId,
            reference_code: referenceCode.trim() || null,
            notes: notes.trim() || null,
            update_material_stock: true,
        });
        setSaving(false);

        if (res.error || !res.data) {
            setFormError(res.error || 'No fue posible registrar el ajuste en bitácora.');
            return;
        }

        const nextStock = Number(res.data.new_stock ?? liveStock);
        setLiveStock(nextStock);
        setHistory((prev) => [res.data!, ...prev]);
        setQuantityInput('');
        setReferenceCode('');
        setNotes('');
        setSuccessMsg(
            `Movimiento guardado. Nuevo stock verificado: ${nextStock} ${material.unit}.`
        );
        onAdjusted(res.data);
    };

    const activeSuppliers = suppliers.filter((s) => s.is_active || s.id === supplierId);
    const hasHex = isValidHexColor(material.color_code);
    const reasonPresets = STOCK_REASON_PRESETS[adjustmentType] || [];

    return (
        <View style={styles.modalOverlay}>
            <View
                style={[
                    local.modalShell,
                    { maxWidth: 860, height: modalHeight, maxHeight: '92%' },
                ]}
            >
                {/* Cabecera Obsidian con miniatura del material */}
                <View style={local.obsidianHeader}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, paddingRight: 12 }}>
                        <View
                            style={[
                                local.materialThumb,
                                !thumbUrl && hasHex && { backgroundColor: material.color_code! },
                            ]}
                        >
                            {thumbUrl ? (
                                <Image
                                    source={{ uri: thumbUrl }}
                                    style={{ width: '100%', height: '100%' }}
                                    resizeMode="cover"
                                />
                            ) : (
                                <Text style={{ color: '#C5A880', fontSize: 18 }}>✦</Text>
                            )}
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={local.eyebrowGold}>
                                ✦ BITÁCORA APPEND-ONLY · KARDEX INMUTABLE
                            </Text>
                            <Text style={local.headerTitle} numberOfLines={1}>
                                {material.name}
                            </Text>
                            <Text style={local.headerSubtitle}>
                                {material.sku_code ? `SKU ${material.sku_code} · ` : ''}
                                Unidad: {material.unit}
                                {material.color_name ? ` · Color ${material.color_name}` : ''}
                            </Text>
                        </View>
                    </View>
                    <TouchableOpacity onPress={onClose} style={local.closeBtnDark} activeOpacity={0.7}>
                        <Text style={{ color: '#F8F2E9', fontSize: 14, fontWeight: '700' }}>✕</Text>
                    </TouchableOpacity>
                </View>

                <ScrollView
                    style={{ flex: 1 }}
                    showsVerticalScrollIndicator={true}
                    contentContainerStyle={{ padding: isCompact ? 14 : 20, gap: 16 }}
                >
                    {/* Simulador Visual en Vivo (Stock Actual -> Movimiento -> Nuevo Stock) */}
                    <View style={local.simulatorCard}>
                        <View style={{ flexDirection: isCompact ? 'column' : 'row', gap: 10, alignItems: 'stretch' }}>
                            <View style={local.simBox}>
                                <Text style={local.simLabel}>STOCK ACTUAL</Text>
                                <Text style={local.simValue}>
                                    {liveStock} {material.unit}
                                </Text>
                                <Text style={local.simSub}>Verificado en bodega</Text>
                            </View>

                            <View
                                style={[
                                    local.simBox,
                                    previewDelta !== null && {
                                        borderColor:
                                            previewDelta > 0
                                                ? '#C2DFCA'
                                                : previewDelta < 0
                                                  ? '#E7B9B9'
                                                  : '#D6B987',
                                        backgroundColor:
                                            previewDelta > 0
                                                ? '#F1F7F2'
                                                : previewDelta < 0
                                                  ? '#FDF2F2'
                                                  : '#FAF8F5',
                                    },
                                ]}
                            >
                                <Text style={local.simLabel}>MOVIMIENTO</Text>
                                <Text
                                    style={[
                                        local.simValue,
                                        previewDelta !== null && {
                                            color:
                                                previewDelta > 0
                                                    ? colors.success
                                                    : previewDelta < 0
                                                      ? colors.error
                                                      : colors.atelierBlack,
                                        },
                                    ]}
                                >
                                    {previewDelta === null
                                        ? '—'
                                        : previewDelta >= 0
                                          ? `+${previewDelta} ${material.unit}`
                                          : `${previewDelta} ${material.unit}`}
                                </Text>
                                <Text style={local.simSub}>
                                    {STOCK_ADJUSTMENT_TYPE_LABELS[adjustmentType]}
                                </Text>
                            </View>

                            <View
                                style={[
                                    local.simBox,
                                    {
                                        backgroundColor:
                                            previewNewStock !== null && previewNewStock < 0
                                                ? colors.errorBg
                                                : '#171411',
                                        borderColor:
                                            previewNewStock !== null && previewNewStock < 0
                                                ? colors.errorBorder
                                                : '#C5A880',
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        local.simLabel,
                                        {
                                            color:
                                                previewNewStock !== null && previewNewStock < 0
                                                    ? colors.error
                                                    : '#C5A880',
                                        },
                                    ]}
                                >
                                    NUEVO STOCK RESULTANTE
                                </Text>
                                <Text
                                    style={[
                                        local.simValue,
                                        {
                                            color:
                                                previewNewStock !== null && previewNewStock < 0
                                                    ? colors.error
                                                    : '#F8F2E9',
                                        },
                                    ]}
                                >
                                    {previewNewStock === null
                                        ? `${liveStock} ${material.unit}`
                                        : `${previewNewStock} ${material.unit}`}
                                </Text>
                                <Text
                                    style={[
                                        local.simSub,
                                        {
                                            color:
                                                previewNewStock !== null && previewNewStock < 0
                                                    ? colors.error
                                                    : '#D6CBB8',
                                        },
                                    ]}
                                >
                                    {previewNewStock !== null && previewNewStock < 0
                                        ? '⚠ No puede quedar negativo'
                                        : 'Bitácora inmutable (sin borrado)'}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {/* Formulario de ajuste manual asistido */}
                    <View style={local.formCard}>
                        <Text style={local.sectionTitle}>Registrar Movimiento en 1 Clic</Text>

                        {formError ? (
                            <View style={local.errorBanner}>
                                <Text style={{ color: colors.error, fontSize: 12, fontWeight: '600' }}>
                                    ⚠ {formError}
                                </Text>
                            </View>
                        ) : null}

                        {successMsg ? (
                            <View style={local.successBanner}>
                                <Text style={{ color: '#255C37', fontSize: 12, fontWeight: '600' }}>
                                    ✓ {successMsg}
                                </Text>
                            </View>
                        ) : null}

                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                            {STOCK_ADJUSTMENT_TYPE_OPTIONS.map((opt) => {
                                const active = adjustmentType === opt.id;
                                return (
                                    <TouchableOpacity
                                        key={opt.id}
                                        style={[styles.chipBtn, active && styles.chipBtnActive]}
                                        onPress={() => {
                                            setAdjustmentType(opt.id);
                                            setFormError(null);
                                        }}
                                    >
                                        <Text
                                            style={[
                                                styles.chipBtnText,
                                                active && styles.chipBtnTextActive,
                                            ]}
                                        >
                                            {opt.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {selectedTypeConfig ? (
                            <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 12 }}>
                                {selectedTypeConfig.helper}
                            </Text>
                        ) : null}

                        {/* Cantidades rápidas en 1 clic */}
                        <View style={styles.formGroup}>
                            <Text style={styles.formLabel}>
                                {adjustmentType === 'manual_count'
                                    ? `Nuevo Conteo Total (${material.unit}) *`
                                    : `Cantidad Rápida (${material.unit}) *`}
                            </Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                {STOCK_QUICK_QUANTITIES.map((q) => {
                                    const active = quantityInput.trim() === q;
                                    const prefix =
                                        adjustmentType === 'manual_out'
                                            ? '−'
                                            : adjustmentType === 'manual_count'
                                              ? '='
                                              : '+';
                                    return (
                                        <TouchableOpacity
                                            key={q}
                                            style={[local.presetChip, active && local.presetChipActive]}
                                            onPress={() => setQuantityInput(q)}
                                        >
                                            <Text
                                                style={[
                                                    local.presetChipText,
                                                    active && local.presetChipTextActive,
                                                ]}
                                            >
                                                {prefix}
                                                {q} {material.unit}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                            <View style={[styles.formGroup, styles.formCol]}>
                                <Text style={styles.formLabel}>
                                    {adjustmentType === 'manual_count'
                                        ? `Conteo Físico (${material.unit}) *`
                                        : `Cantidad Exacta (${material.unit}) *`}
                                </Text>
                                <TextInput
                                    style={styles.formInput}
                                    placeholder={
                                        adjustmentType === 'manual_count'
                                            ? String(liveStock)
                                            : 'Ej: 5.0'
                                    }
                                    placeholderTextColor={colors.textMuted}
                                    keyboardType="numeric"
                                    value={quantityInput}
                                    onChangeText={setQuantityInput}
                                />
                            </View>
                            <View style={[styles.formGroup, styles.formCol]}>
                                <View style={local.labelWithActionRow}>
                                    <Text style={[styles.formLabel, { marginBottom: 0 }]}>
                                        Referencia / Orden
                                    </Text>
                                    <TouchableOpacity
                                        style={local.suggestBtn}
                                        onPress={() =>
                                            setReferenceCode(suggestStockReference(adjustmentType))
                                        }
                                    >
                                        <Text style={local.suggestBtnText}>⚡ Sugerir ref.</Text>
                                    </TouchableOpacity>
                                </View>
                                <TextInput
                                    style={styles.formInput}
                                    placeholder="Ej: OC-2026-041"
                                    placeholderTextColor={colors.textMuted}
                                    value={referenceCode}
                                    onChangeText={setReferenceCode}
                                />
                            </View>
                        </View>

                        {activeSuppliers.length > 0 ? (
                            <View style={styles.formGroup}>
                                <Text style={styles.formLabel}>Proveedor Asociado (Opcional)</Text>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={{ gap: 6, paddingBottom: 4 }}
                                >
                                    <TouchableOpacity
                                        style={[styles.chipBtn, !supplierId && styles.chipBtnActive]}
                                        onPress={() => setSupplierId(null)}
                                    >
                                        <Text
                                            style={[
                                                styles.chipBtnText,
                                                !supplierId && styles.chipBtnTextActive,
                                            ]}
                                        >
                                            Ninguno
                                        </Text>
                                    </TouchableOpacity>
                                    {activeSuppliers.map((sup) => (
                                        <TouchableOpacity
                                            key={sup.id}
                                            style={[
                                                styles.chipBtn,
                                                supplierId === sup.id && styles.chipBtnActive,
                                            ]}
                                            onPress={() => setSupplierId(sup.id)}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipBtnText,
                                                    supplierId === sup.id && styles.chipBtnTextActive,
                                                ]}
                                            >
                                                {sup.name}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>
                        ) : null}

                        <View style={styles.formGroup}>
                            <Text style={styles.formLabel}>Motivo / Observaciones (1 Clic)</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                {reasonPresets.map((reason) => {
                                    const active = notes.trim() === reason;
                                    return (
                                        <TouchableOpacity
                                            key={reason}
                                            style={[local.presetChip, active && local.presetChipActive]}
                                            onPress={() => setNotes(reason)}
                                        >
                                            <Text
                                                style={[
                                                    local.presetChipText,
                                                    active && local.presetChipTextActive,
                                                ]}
                                            >
                                                {reason}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                            <TextInput
                                style={styles.formInput}
                                placeholder="Motivo del ingreso, salida o verificación física..."
                                placeholderTextColor={colors.textMuted}
                                value={notes}
                                onChangeText={setNotes}
                            />
                        </View>

                        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
                            <TouchableOpacity
                                style={[styles.primaryGoldBtn, saving && { opacity: 0.65 }]}
                                onPress={handleRecordAdjustment}
                                disabled={saving}
                            >
                                {saving ? (
                                    <ActivityIndicator size="small" color={colors.atelierBlack} />
                                ) : (
                                    <Text style={styles.primaryGoldBtnText}>
                                        ✓ Registrar en Bitácora Inmutable
                                    </Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Timeline Visual Append-Only */}
                    <View>
                        <Text style={[local.sectionTitle, { marginBottom: 10 }]}>
                            Timeline Cronológico Append-Only ({history.length})
                        </Text>

                        {historyError ? (
                            <View style={local.errorBanner}>
                                <Text style={{ color: colors.error, fontSize: 12 }}>{historyError}</Text>
                            </View>
                        ) : null}

                        {loadingHistory ? (
                            <View style={{ padding: 24, alignItems: 'center' }}>
                                <ActivityIndicator size="small" color={colors.champagneGold} />
                            </View>
                        ) : history.length === 0 ? (
                            <View style={styles.emptyStateBox}>
                                <Text style={styles.emptyStateTitle}>Sin movimientos registrados</Text>
                                <Text style={styles.emptyStateText}>
                                    Cada ingreso, salida o arqueo manual quedará registrado aquí de forma cronológica e inmutable.
                                </Text>
                            </View>
                        ) : (
                            <View style={{ gap: 8 }}>
                                {history.map((item) => {
                                    const isPositive = item.quantity_delta >= 0;
                                    const meta = TYPE_VISUAL_META[item.adjustment_type];
                                    return (
                                        <View
                                            key={item.id}
                                            style={[
                                                local.timelineCard,
                                                { borderLeftColor: meta.border },
                                            ]}
                                        >
                                            <View
                                                style={{
                                                    flexDirection: 'row',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    gap: 8,
                                                    marginBottom: 6,
                                                }}
                                            >
                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                    <View
                                                        style={{
                                                            backgroundColor: meta.badgeBg,
                                                            paddingHorizontal: 8,
                                                            paddingVertical: 3,
                                                            borderRadius: 999,
                                                        }}
                                                    >
                                                        <Text
                                                            style={{
                                                                fontSize: 10,
                                                                fontWeight: '700',
                                                                color: meta.badgeText,
                                                            }}
                                                        >
                                                            {meta.icon}
                                                        </Text>
                                                    </View>
                                                    <Text
                                                        style={{
                                                            fontSize: 12,
                                                            fontWeight: '700',
                                                            color: colors.atelierBlack,
                                                        }}
                                                    >
                                                        {STOCK_ADJUSTMENT_TYPE_LABELS[item.adjustment_type]}
                                                    </Text>
                                                </View>

                                                <Text
                                                    style={{
                                                        fontSize: 15,
                                                        fontWeight: '800',
                                                        color: isPositive ? colors.success : colors.error,
                                                    }}
                                                >
                                                    {isPositive ? `+${item.quantity_delta}` : item.quantity_delta}{' '}
                                                    {item.unit_snapshot || material.unit}
                                                </Text>
                                            </View>

                                            <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                                                Existencia: {item.previous_stock ?? '—'} →{' '}
                                                <Text style={{ fontWeight: '700', color: colors.atelierBlack }}>
                                                    {item.new_stock ?? '—'} {item.unit_snapshot || material.unit}
                                                </Text>
                                                {item.reference_code ? ` · Ref: ${item.reference_code}` : ''}
                                            </Text>
                                            {item.notes ? (
                                                <Text style={{ fontSize: 11, color: '#4A3E31', marginTop: 4 }}>
                                                    {item.notes}
                                                </Text>
                                            ) : null}
                                            <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 4 }}>
                                                {new Date(item.created_at).toLocaleString('es-CO')}
                                            </Text>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </View>
                </ScrollView>
            </View>
        </View>
    );
};

const local = StyleSheet.create({
    modalShell: {
        width: '100%',
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.sand,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.28,
        shadowRadius: 24,
        elevation: 10,
    },
    obsidianHeader: {
        backgroundColor: '#171411',
        paddingHorizontal: 20,
        paddingVertical: 15,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(167, 131, 80, 0.35)',
    },
    materialThumb: {
        width: 48,
        height: 48,
        borderRadius: 10,
        backgroundColor: '#2A231C',
        borderWidth: 1,
        borderColor: '#C5A880',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    eyebrowGold: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: '#C5A880',
        marginBottom: 3,
    },
    headerTitle: {
        fontFamily: 'serif',
        fontSize: 18,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    headerSubtitle: {
        fontSize: 11,
        color: '#C9BEB0',
        marginTop: 2,
    },
    closeBtnDark: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: 'rgba(248, 242, 233, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(197, 168, 128, 0.45)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    simulatorCard: {
        backgroundColor: '#F8F2E9',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 12,
    },
    simBox: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 12,
    },
    simLabel: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.7,
        color: colors.bronze,
    },
    simValue: {
        fontFamily: 'serif',
        fontSize: 20,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginTop: 3,
    },
    simSub: {
        fontSize: 11,
        color: colors.textSecondary,
        marginTop: 2,
    },
    formCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#EBE4D8',
        padding: 14,
    },
    sectionTitle: {
        fontFamily: 'serif',
        fontSize: 15,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginBottom: 10,
    },
    errorBanner: {
        backgroundColor: colors.errorBg,
        borderWidth: 1,
        borderColor: colors.errorBorder,
        padding: 10,
        borderRadius: 8,
        marginBottom: 12,
    },
    successBanner: {
        backgroundColor: '#F1F7F2',
        borderWidth: 1,
        borderColor: '#C2DFCA',
        padding: 10,
        borderRadius: 8,
        marginBottom: 12,
    },
    labelWithActionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6,
        gap: 6,
    },
    suggestBtn: {
        backgroundColor: '#FAF3E6',
        borderWidth: 1,
        borderColor: '#D6B987',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    suggestBtnText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#7B5B2D',
    },
    presetChip: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    presetChipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    presetChipText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#5C5248',
    },
    presetChipTextActive: {
        color: '#F8F2E9',
    },
    timelineCard: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#EAE1D5',
        borderLeftWidth: 4,
        borderRadius: 10,
        padding: 12,
    },
});
