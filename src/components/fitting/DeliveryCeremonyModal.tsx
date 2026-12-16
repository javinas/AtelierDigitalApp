// ==============================================================================
// ATELIER DIGITAL — MÓDULO 06: MODAL DE CEREMONIAL DE ENTREGA FINAL
// Archivo: src/components/fitting/DeliveryCeremonyModal.tsx
// ==============================================================================
// Confirma la entrega solemne de la prenda de alta costura, checklist de satisfacción,
// fecha efectiva local, soporte de acta firmada y sellado inmutable en M03/M06.
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    Platform,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
    FittingDeliveryChecklist,
    FittingSession,
    M06_ERROR_NAMES,
} from '../../types/fitting';
import {
    confirmCreationDelivery,
    generateFittingIdempotencyKey,
    getLocalIsoDate,
} from '../../services/fittingService';
import { useAtelierSettings } from '../../context/AtelierSettingsContext';
import {
    buildInitialDeliveryChecklistState,
    getActiveDeliveryChecklistItems,
} from '../../utils/stage2bConfig';
import { fittingStyles as styles } from './fittingStyles';

export interface DeliveryCeremonyModalProps {
    visible: boolean;
    session: FittingSession;
    creationName?: string;
    clientName?: string;
    pendingBalanceInfo?: string | null;
    isFinanciallyCleared?: boolean;
    balancePendingAmount?: number | null;
    currency?: string | null;
    onClose: () => void;
    onDelivered: (updatedSession: FittingSession) => void;
}

export const DeliveryCeremonyModal: React.FC<DeliveryCeremonyModalProps> = ({
    visible,
    session,
    creationName = 'Pieza de Alta Costura',
    clientName = 'Clienta de Atelier',
    pendingBalanceInfo,
    isFinanciallyCleared,
    balancePendingAmount,
    currency = 'COP',
    onClose,
    onDelivered,
}) => {
    const { settings } = useAtelierSettings();
    const activeChecklistItems = useMemo(
        () => getActiveDeliveryChecklistItems(settings?.delivery_checklist_template),
        [settings?.delivery_checklist_template],
    );

    const [localDate, setLocalDate] = useState(getLocalIsoDate());
    const [deliveryNotes, setDeliveryNotes] = useState('');
    const [actaFileUri, setActaFileUri] = useState<string | null>(null);
    const [actaFileName, setActaFileName] = useState<string | null>(null);

    // Checklist interactivo ceremonial (plantilla activa desde Configuración + compuerta fija obligatoria)
    const checklistTemplateSignature = visible
        ? `${session.id}|${activeChecklistItems.map((item) => item.key).join(',')}`
        : 'closed';
    const [lastChecklistSignature, setLastChecklistSignature] = useState<string>(
        checklistTemplateSignature,
    );
    const [checklist, setChecklist] = useState<FittingDeliveryChecklist>(() =>
        buildInitialDeliveryChecklistState(activeChecklistItems),
    );

    if (visible && lastChecklistSignature !== checklistTemplateSignature) {
        setLastChecklistSignature(checklistTemplateSignature);
        setChecklist(buildInitialDeliveryChecklistState(activeChecklistItems));
    } else if (!visible && lastChecklistSignature !== 'closed') {
        setLastChecklistSignature('closed');
    }

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [isConcurrencyConflict, setIsConcurrencyConflict] = useState(false);

    const toggleChecklistItem = (key: string) => {
        setChecklist((prev) => ({
            ...prev,
            [key]: !prev[key],
        }));
    };

    const handlePickActa = async () => {
        setErrorMessage(null);
        try {
            const permRes = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!permRes.granted) {
                setErrorMessage('Permiso denegado para adjuntar acta de entrega.');
                return;
            }

            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                quality: 0.85,
            });

            if (result.canceled || !result.assets || result.assets.length === 0) {
                return;
            }

            const picked = result.assets[0];
            setActaFileUri(picked.uri);
            setActaFileName(picked.fileName || `acta_entrega_${Date.now()}.jpg`);
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Error al seleccionar documento de acta.';
            setErrorMessage(msg);
        }
    };

    const handleConfirmDelivery = async () => {
        if (!checklist.client_satisfaction_confirmed) {
            setErrorMessage('Se requiere constancia de satisfacción confirmada por la clienta para proceder con el ceremonial.');
            return;
        }

        setIsSubmitting(true);
        setErrorMessage(null);
        setIsConcurrencyConflict(false);

        try {
            const deliveryChecklistPayload: FittingDeliveryChecklist = {
                client_satisfaction_confirmed: Boolean(checklist.client_satisfaction_confirmed),
            };
            for (const item of activeChecklistItems) {
                deliveryChecklistPayload[item.key] = Boolean(checklist[item.key]);
            }

            const res = await confirmCreationDelivery({
                sessionId: session.id,
                expectedRowVersion: session.row_version,
                idempotencyKey: generateFittingIdempotencyKey('delivery'),
                deliveryNotes: deliveryNotes.trim() || null,
                deliveryChecklist: deliveryChecklistPayload,
                localDate: localDate.trim() || getLocalIsoDate(),
                creationId: session.creation_id,
                actaFileUri,
            });

            setIsSubmitting(false);

            if (res.error) {
                if (res.error.code === M06_ERROR_NAMES.CONCURRENCY_CONFLICT) {
                    setIsConcurrencyConflict(true);
                }
                setErrorMessage(res.error.message);
                return;
            }

            if (res.data?.session) {
                onDelivered(res.data.session);
                onClose();
            }
        } catch (err: unknown) {
            setIsSubmitting(false);
            const msg = err instanceof Error ? err.message : 'Error inesperado al confirmar entrega.';
            setErrorMessage(msg);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.modalBackdrop}>
                <View style={[styles.modalContainer, { maxWidth: 580 }]}>
                    {/* Header */}
                    <View style={styles.modalHeader}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                            <Text style={[styles.modalTitle, { color: '#E6C999' }]}>
                                👑 Ceremonial de Entrega Final
                            </Text>
                            <Text style={[styles.subtitleEditorial, { color: '#C9BEB0' }]}>
                                {creationName} · {clientName}
                            </Text>
                        </View>
                        <TouchableOpacity style={styles.modalCloseBtn} onPress={onClose}>
                            <Text style={styles.modalCloseText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Body */}
                    <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
                        {/* Banner de error o conflicto optimista */}
                        {errorMessage && (
                            <View
                                style={[
                                    styles.feedbackBanner,
                                    isConcurrencyConflict ? styles.concurrencyBanner : styles.errorBanner,
                                ]}
                            >
                                <Text style={isConcurrencyConflict ? styles.concurrencyText : styles.errorText}>
                                    {isConcurrencyConflict ? '⚠️ ' : '❌ '}
                                    {errorMessage}
                                </Text>
                                <TouchableOpacity
                                    style={styles.bannerDismissBtn}
                                    onPress={() => setErrorMessage(null)}
                                >
                                    <Text style={styles.bannerDismissText}>✕</Text>
                                </TouchableOpacity>
                            </View>
                        )}

                        {/* Estado Financiero Informativo M07 (Paz y Salvo vs Saldo Pendiente) */}
                        {isFinanciallyCleared ? (
                            <View style={[styles.notesBlock, { backgroundColor: '#F4F8F4', borderLeftColor: '#4A7C59' }]}>
                                <Text style={[styles.metaLabel, { color: '#2E5A39', fontWeight: '700' }]}>
                                    ✦ Paz y Salvo Financiero Confirmado (M07):
                                </Text>
                                <Text style={[styles.notesText, { color: '#2E5A39' }]}>
                                    Esta creación de alta costura se encuentra 100% saldada en el Atelier.
                                </Text>
                            </View>
                        ) : (pendingBalanceInfo || (balancePendingAmount !== undefined && balancePendingAmount !== null && balancePendingAmount > 0)) ? (
                            <View style={[styles.notesBlock, { backgroundColor: '#FFF9ED', borderLeftColor: '#A78350' }]}>
                                <Text style={[styles.metaLabel, { color: '#8A6A4A', fontWeight: '700' }]}>
                                    Nota Financiera de Atelier (M07 — Informativo):
                                </Text>
                                <Text style={styles.notesText}>
                                    {pendingBalanceInfo ||
                                        `Esta creación registra un saldo pendiente de ${currency === 'USD' ? '$' + Number(balancePendingAmount).toLocaleString() + ' USD' : '$' + Number(balancePendingAmount).toLocaleString() + ' COP'}. La clienta puede cancelar en el momento de la entrega o Katherine Carroll puede autorizar crédito comercial.`}
                                </Text>
                                <Text style={[styles.formHelpText, { color: '#8A6A4A', marginTop: 4 }]}>
                                    * Aviso no bloqueante: la entrega física puede concretarse libremente según la autonomía y criterio de la diseñadora.
                                </Text>
                            </View>
                        ) : null}

                        {/* Fecha de Entrega Local Efectiva */}
                        <View style={styles.formGroup}>
                            <Text style={styles.formLabel}>Fecha de Entrega Efectiva *</Text>
                            <View style={[styles.chipGroup, { marginBottom: 6 }]}>
                                {[
                                    { label: 'Hoy', delta: 0 },
                                    { label: 'Ayer', delta: -1 },
                                ].map((opt) => {
                                    const todayIso = getLocalIsoDate();
                                    const [y, m, d] = todayIso.split('-').map(Number);
                                    const shifted = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + opt.delta, 12, 0, 0));
                                    const val = `${shifted.getUTCFullYear()}-${String(
                                        shifted.getUTCMonth() + 1
                                    ).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(
                                        2,
                                        '0'
                                    )}`;
                                    const active = localDate === val;
                                    return (
                                        <TouchableOpacity
                                            key={opt.label}
                                            style={[styles.chipItem, active && styles.chipItemActive]}
                                            onPress={() => setLocalDate(val)}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                                {opt.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                            {Platform.OS === 'web' ? (
                                React.createElement('input', {
                                    type: 'date',
                                    value: localDate,
                                    onChange: (e: { target: { value: string } }) =>
                                        setLocalDate(e.target.value),
                                    style: {
                                        backgroundColor: '#FFFFFF',
                                        border: '1px solid #E6D9C8',
                                        borderRadius: 6,
                                        padding: '9px 12px',
                                        fontSize: 14,
                                        color: '#171411',
                                        width: '100%',
                                        boxSizing: 'border-box',
                                        fontFamily: 'inherit',
                                    },
                                })
                            ) : (
                                <TextInput
                                    style={styles.textInput}
                                    value={localDate}
                                    onChangeText={setLocalDate}
                                    placeholder="YYYY-MM-DD"
                                    placeholderTextColor="#968A7E"
                                />
                            )}
                            <Text style={styles.formHelpText}>
                                Fecha local del atelier que quedará registrada de forma inmutable en el expediente.
                            </Text>
                        </View>

                        {/* Checklist Ceremonial */}
                        <View style={styles.formGroup}>
                            <Text style={styles.formLabel}>Lista de Verificación de Entrega:</Text>

                            {activeChecklistItems.map((item) => {
                                const isChecked = Boolean(checklist[item.key]);
                                return (
                                    <TouchableOpacity
                                        key={item.key}
                                        style={styles.checklistRow}
                                        onPress={() => toggleChecklistItem(item.key)}
                                        activeOpacity={0.8}
                                    >
                                        <View
                                            style={[
                                                styles.checkbox,
                                                isChecked && styles.checkboxChecked,
                                            ]}
                                        >
                                            {isChecked && (
                                                <Text style={styles.checkboxCheckText}>✓</Text>
                                            )}
                                        </View>
                                        <Text style={styles.checklistLabel}>{item.label}</Text>
                                    </TouchableOpacity>
                                );
                            })}

                            <TouchableOpacity
                                style={[styles.checklistRow, { borderBottomWidth: 0, marginTop: 4 }]}
                                onPress={() => toggleChecklistItem('client_satisfaction_confirmed')}
                                activeOpacity={0.8}
                            >
                                <View
                                    style={[
                                        styles.checkbox,
                                        checklist.client_satisfaction_confirmed && {
                                            backgroundColor: '#A78350',
                                            borderColor: '#A78350',
                                        },
                                    ]}
                                >
                                    {checklist.client_satisfaction_confirmed && (
                                        <Text style={styles.checkboxCheckText}>✓</Text>
                                    )}
                                </View>
                                <Text style={[styles.checklistLabel, { fontWeight: '700', color: '#8A6A4A' }]}>
                                    Plena satisfacción y conformidad expresa de la clienta (Obligatorio).
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {/* Adjuntar soporte o acta de entrega */}
                        <View style={styles.formGroup}>
                            <Text style={styles.formLabel}>Soporte / Acta de Entrega Firmada (Opcional)</Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                <TouchableOpacity
                                    style={[styles.secondaryBtn, { flex: 1 }]}
                                    onPress={handlePickActa}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.secondaryBtnText}>
                                        {actaFileName ? `📄 ${actaFileName}` : '📷 Adjuntar Foto / Documento de Acta'}
                                    </Text>
                                </TouchableOpacity>
                                {actaFileUri && (
                                    <TouchableOpacity
                                        style={styles.dangerBtn}
                                        onPress={() => {
                                            setActaFileUri(null);
                                            setActaFileName(null);
                                        }}
                                    >
                                        <Text style={styles.dangerBtnText}>✕</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>

                        {/* Observaciones solemnes de entrega */}
                        <View style={styles.formGroup}>
                            <Text style={styles.formLabel}>Notas y Observaciones de Entrega</Text>
                            <TextInput
                                style={[styles.textInput, styles.textArea]}
                                value={deliveryNotes}
                                onChangeText={setDeliveryNotes}
                                placeholder="Agradecimientos, recomendaciones de conservación o notas especiales..."
                                placeholderTextColor="#968A7E"
                                multiline
                                numberOfLines={3}
                            />
                        </View>

                        {/* Advertencia de irreversibilidad */}
                        <View style={[styles.notesBlock, { backgroundColor: '#FAF5EE' }]}>
                            <Text style={[styles.metaLabel, { color: '#8A6A4A' }]}>✦ Efectos en el Atelier:</Text>
                            <Text style={styles.notesText}>
                                Al confirmar la entrega, la creación pasará a estado completado/entregada, esta sesión se sellará de forma definitiva y se emitirá el evento comercial de cierre.
                            </Text>
                        </View>
                    </ScrollView>

                    {/* Footer */}
                    <View style={styles.modalFooter}>
                        <TouchableOpacity style={styles.secondaryBtn} onPress={onClose} disabled={isSubmitting}>
                            <Text style={styles.secondaryBtnText}>Cancelar</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                styles.primaryBtn,
                                { backgroundColor: '#A78350' },
                                isSubmitting && styles.disabledBtn,
                            ]}
                            onPress={handleConfirmDelivery}
                            disabled={isSubmitting}
                            activeOpacity={0.8}
                        >
                            {isSubmitting ? (
                                <ActivityIndicator size="small" color="#F8F2E9" />
                            ) : (
                                <Text style={styles.primaryBtnText}>👑 Confirmar Entrega Solemne</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

