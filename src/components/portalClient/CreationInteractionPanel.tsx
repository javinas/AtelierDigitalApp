// ==============================================================================
// ATELIER DIGITAL — COMPONENTE M09 P4: APROBACIONES Y OBSERVACIONES DE CLIENTA
// Archivo: src/components/portalClient/CreationInteractionPanel.tsx
// ==============================================================================
// Muestra únicamente las acciones autorizadas por Zero Trust:
//   - Visto bueno de bocetos / telas / cotización (cuando canApproveSketches === true
//     y la sección correspondiente es visible).
//   - Observaciones directas al atelier (cuando canSendObservations === true).
//   - Historial auditado con estado de revisión y nota de respuesta de la diseñadora.
// ==============================================================================

import React, { useState } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { resolvePortalResponsiveMetrics } from '../../hooks/usePortalResponsive';
import {
    formatPortalInteractionTopicLabel,
    formatPortalInteractionTypeLabel,
    PORTAL_INTERACTION_MAX_CHARS,
    submitPortalClientInteraction,
} from '../../services/portalInteractionsService';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import {
    PortalCreationInteractionView,
    PortalInteractionTopic,
    PortalInteractionType,
} from '../../types/portal';
import { formatBogotaDate, formatBogotaTime } from '../../utils/portalFormatters';

type PortalResponsiveMetrics = ReturnType<typeof resolvePortalResponsiveMetrics>;

export interface CreationInteractionPanelProps {
    creationId: string;
    canApproveSketches: boolean;
    canSendObservations: boolean;
    canViewSketches: boolean;
    canViewFabrics: boolean;
    canViewBudget: boolean;
    interactions: PortalCreationInteractionView[];
    isLoading: boolean;
    sectionUnavailable: boolean;
    responsive: PortalResponsiveMetrics;
    onSubmitted: () => Promise<void> | void;
}

const OBSERVATION_TOPICS: readonly { id: PortalInteractionTopic; label: string }[] = [
    { id: 'general', label: 'General' },
    { id: 'sketches', label: 'Bocetos' },
    { id: 'fabrics', label: 'Telas' },
    { id: 'fittings', label: 'Pruebas' },
    { id: 'quotations', label: 'Cotización' },
];

export const CreationInteractionPanel: React.FC<CreationInteractionPanelProps> = ({
    creationId,
    canApproveSketches,
    canSendObservations,
    canViewSketches,
    canViewFabrics,
    canViewBudget,
    interactions,
    isLoading,
    sectionUnavailable,
    responsive,
    onSubmitted,
}) => {
    const [selectedTopic, setSelectedTopic] = useState<PortalInteractionTopic>('general');
    const [message, setMessage] = useState<string>('');
    const [submitting, setSubmitting] = useState<boolean>(false);
    const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

    // Zero Trust: si ninguno de los dos permisos P4 está activo y no hay historial previo, no renderizar nada
    const hasAnyAction = canApproveSketches || canSendObservations;
    if (!hasAnyAction && interactions.length === 0) {
        return null;
    }

    const approvalButtons: {
        type: PortalInteractionType;
        topic: PortalInteractionTopic;
        label: string;
        defaultMessage: string;
    }[] = [];

    if (canApproveSketches) {
        if (canViewSketches) {
            approvalButtons.push({
                type: 'sketch_approval',
                topic: 'sketches',
                label: '✓ Dar visto bueno a Bocetos',
                defaultMessage:
                    'Confirmo mi visto bueno al concepto y bocetos presentados para esta creación.',
            });
        }
        if (canViewFabrics) {
            approvalButtons.push({
                type: 'fabric_approval',
                topic: 'fabrics',
                label: '✓ Confirmar Selección Textil',
                defaultMessage:
                    'Confirmo mi visto bueno a la selección de telas y materiales propuestos.',
            });
        }
        if (canViewBudget) {
            approvalButtons.push({
                type: 'quotation_approval',
                topic: 'quotations',
                label: '✓ Confirmar Cotización',
                defaultMessage:
                    'Confirmo conformidad con la cotización formal presentada para continuar con el atelier.',
            });
        }
    }

    const handleSendApproval = async (
        type: PortalInteractionType,
        topic: PortalInteractionTopic,
        defaultMessage: string,
    ) => {
        setFeedback(null);
        setSubmitting(true);
        const textToSend = message.trim().length >= 3 ? message.trim() : defaultMessage;
        const res = await submitPortalClientInteraction({
            creationId,
            interactionType: type,
            topic,
            message: textToSend,
        });
        setSubmitting(false);

        if (!res.ok) {
            setFeedback({
                text: res.error || 'No se pudo registrar tu visto bueno.',
                isError: true,
            });
            return;
        }

        setMessage('');
        setFeedback({
            text: 'Tu visto bueno formal quedó registrado y enviado a Katherine Carroll para revisión.',
            isError: false,
        });
        await onSubmitted();
    };

    const handleSendObservation = async () => {
        setFeedback(null);
        const trimmed = message.trim();
        if (trimmed.length < 3) {
            setFeedback({
                text: 'Escribe tu observación o comentario (mínimo 3 caracteres).',
                isError: true,
            });
            return;
        }

        setSubmitting(true);
        const res = await submitPortalClientInteraction({
            creationId,
            interactionType: 'client_observation',
            topic: selectedTopic,
            message: trimmed,
        });
        setSubmitting(false);

        if (!res.ok) {
            setFeedback({
                text: res.error || 'No se pudo enviar tu observación.',
                isError: true,
            });
            return;
        }

        setMessage('');
        setFeedback({
            text: 'Tu observación fue enviada de forma segura al equipo del atelier.',
            isError: false,
        });
        await onSubmitted();
    };

    return (
        <View style={[styles.card, { padding: responsive.cardPadding }]}>
            <View style={styles.headerBlock}>
                <Text style={styles.eyebrow}>INTERACCIÓN Y VISTO BUENO CON EL ATELIER</Text>
                <Text style={styles.title}>Aprobaciones y Observaciones</Text>
                <Text style={styles.subtitle}>
                    Cada confirmación u observación queda registrada en la bitácora oficial de tu prenda para revisión directa de Katherine Carroll.
                </Text>
            </View>

            {sectionUnavailable ? (
                <View style={styles.infoBox}>
                    <Text style={styles.infoBoxText}>
                        El registro interactivo de aprobaciones y observaciones se activará en cuanto se sincronice la actualización del servidor.
                    </Text>
                </View>
            ) : null}

            {feedback ? (
                <View
                    style={[
                        styles.feedbackBanner,
                        feedback.isError ? styles.feedbackError : styles.feedbackSuccess,
                    ]}
                >
                    <Text
                        style={[
                            styles.feedbackText,
                            feedback.isError ? styles.feedbackErrorText : styles.feedbackSuccessText,
                        ]}
                    >
                        {feedback.isError ? '⚠ ' : '✦ '}
                        {feedback.text}
                    </Text>
                </View>
            ) : null}

            {hasAnyAction && !sectionUnavailable ? (
                <View style={styles.composerBox}>
                    {canSendObservations ? (
                        <View style={styles.topicsWrap}>
                            <Text style={styles.fieldLabel}>TEMA DE TU COMENTARIO</Text>
                            <View style={styles.topicsRow}>
                                {OBSERVATION_TOPICS.map((t) => {
                                    const active = selectedTopic === t.id;
                                    return (
                                        <TouchableOpacity
                                            key={t.id}
                                            style={[styles.topicChip, active && styles.topicChipActive]}
                                            onPress={() => setSelectedTopic(t.id)}
                                            disabled={submitting}
                                            activeOpacity={0.8}
                                        >
                                            <Text
                                                style={[
                                                    styles.topicChipText,
                                                    active && styles.topicChipTextActive,
                                                ]}
                                            >
                                                {t.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    ) : null}

                    <View style={styles.inputGroup}>
                        <Text style={styles.fieldLabel}>
                            {canSendObservations
                                ? 'ESCRIBE UNA OBSERVACIÓN O NOTA DE CONFIRMACIÓN'
                                : 'NOTA OPCIONAL PARA ACOMPAÑAR TU VISTO BUENO'}
                        </Text>
                        <TextInput
                            style={styles.textArea}
                            placeholder="Ej: Me encanta la caída del escote y el tono marfil, podemos avanzar con esta propuesta..."
                            placeholderTextColor={colors.textMuted}
                            multiline
                            numberOfLines={3}
                            maxLength={PORTAL_INTERACTION_MAX_CHARS}
                            value={message}
                            onChangeText={setMessage}
                            editable={!submitting}
                        />
                        <Text style={styles.charHint}>
                            {message.length}/{PORTAL_INTERACTION_MAX_CHARS} caracteres
                        </Text>
                    </View>

                    <View style={styles.actionsRow}>
                        {canSendObservations ? (
                            <TouchableOpacity
                                style={[
                                    styles.primaryBtn,
                                    (submitting || message.trim().length < 3) && styles.btnDisabled,
                                ]}
                                onPress={handleSendObservation}
                                disabled={submitting || message.trim().length < 3}
                                activeOpacity={0.85}
                            >
                                {submitting ? (
                                    <ActivityIndicator size="small" color={colors.ivoryWarm} />
                                ) : (
                                    <Text style={styles.primaryBtnText}>Enviar Observación</Text>
                                )}
                            </TouchableOpacity>
                        ) : null}

                        {approvalButtons.map((btn) => (
                            <TouchableOpacity
                                key={btn.type}
                                style={[styles.approvalBtn, submitting && styles.btnDisabled]}
                                onPress={() =>
                                    handleSendApproval(btn.type, btn.topic, btn.defaultMessage)
                                }
                                disabled={submitting}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.approvalBtnText}>{btn.label}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
            ) : null}

            {/* Historial auditado de interacciones de esta prenda */}
            <View style={styles.historyBlock}>
                <Text style={styles.fieldLabel}>HISTORIAL REGISTRADO ({interactions.length})</Text>
                {isLoading ? (
                    <View style={styles.loadingRow}>
                        <ActivityIndicator size="small" color={colors.champagneGold} />
                        <Text style={styles.mutedText}>Consultando registros...</Text>
                    </View>
                ) : interactions.length === 0 ? (
                    <Text style={styles.mutedText}>
                        Aún no has registrado aprobaciones ni observaciones en esta prenda.
                    </Text>
                ) : (
                    <View style={styles.historyList}>
                        {interactions.map((item) => {
                            const isApproval = item.interaction_type !== 'client_observation';
                            const isAck = item.status === 'acknowledged';
                            return (
                                <View key={item.id} style={styles.historyItem}>
                                    <View style={styles.historyTopRow}>
                                        <View
                                            style={[
                                                styles.typeBadge,
                                                isApproval
                                                    ? styles.typeBadgeApproval
                                                    : styles.typeBadgeObservation,
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.typeBadgeText,
                                                    isApproval
                                                        ? styles.typeBadgeTextApproval
                                                        : styles.typeBadgeTextObservation,
                                                ]}
                                            >
                                                {formatPortalInteractionTypeLabel(item.interaction_type)}
                                            </Text>
                                        </View>
                                        <View
                                            style={[
                                                styles.statusPill,
                                                isAck ? styles.statusPillAck : styles.statusPillPending,
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.statusPillText,
                                                    isAck
                                                        ? styles.statusPillTextAck
                                                        : styles.statusPillTextPending,
                                                ]}
                                            >
                                                {isAck ? '✓ Revisado por Atelier' : 'Pendiente de revisión'}
                                            </Text>
                                        </View>
                                    </View>

                                    <Text style={styles.historyMeta}>
                                        {formatPortalInteractionTopicLabel(item.topic)} ·{' '}
                                        {formatBogotaDate(item.created_at)}
                                        {formatBogotaTime(item.created_at)
                                            ? ` · ${formatBogotaTime(item.created_at)}`
                                            : ''}
                                    </Text>
                                    <Text style={styles.historyMessage}>{item.message}</Text>

                                    {item.designer_note ? (
                                        <View style={styles.designerReplyBox}>
                                            <Text style={styles.designerReplyLabel}>
                                                RESPUESTA DEL ATELIER
                                            </Text>
                                            <Text style={styles.designerReplyText}>
                                                {item.designer_note}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                            );
                        })}
                    </View>
                )}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: colors.surface,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.sand,
        marginBottom: 20,
        gap: 14,
    },
    headerBlock: {
        borderBottomWidth: 1,
        borderBottomColor: colors.sand,
        paddingBottom: 12,
        gap: 4,
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: colors.champagneGold,
    },
    title: {
        fontFamily: typography.serif,
        fontSize: 20,
        color: colors.atelierBlack,
    },
    subtitle: {
        fontSize: 13,
        lineHeight: 18,
        color: colors.textSecondary,
    },
    infoBox: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 12,
    },
    infoBoxText: {
        fontSize: 12,
        color: colors.textSecondary,
        lineHeight: 18,
    },
    feedbackBanner: {
        borderRadius: 6,
        borderWidth: 1,
        padding: 12,
    },
    feedbackSuccess: {
        backgroundColor: colors.successBg,
        borderColor: colors.successBorder,
    },
    feedbackError: {
        backgroundColor: colors.errorBg,
        borderColor: colors.errorBorder,
    },
    feedbackText: {
        fontSize: 13,
        lineHeight: 18,
    },
    feedbackSuccessText: {
        color: colors.success,
    },
    feedbackErrorText: {
        color: colors.error,
    },
    composerBox: {
        backgroundColor: '#FCFBF8',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 14,
        gap: 12,
    },
    topicsWrap: {
        gap: 6,
    },
    topicsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    topicChip: {
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
        backgroundColor: colors.surface,
    },
    topicChipActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.atelierBlack,
    },
    topicChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    topicChipTextActive: {
        color: colors.ivoryWarm,
    },
    inputGroup: {
        gap: 6,
    },
    fieldLabel: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1,
        color: colors.textMuted,
    },
    textArea: {
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        backgroundColor: colors.surface,
        padding: 12,
        minHeight: 82,
        textAlignVertical: 'top',
        fontSize: 13,
        color: colors.atelierBlack,
    },
    charHint: {
        fontSize: 11,
        color: colors.textMuted,
        textAlign: 'right',
    },
    actionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    primaryBtn: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 4,
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    primaryBtnText: {
        color: colors.ivoryWarm,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.4,
    },
    approvalBtn: {
        backgroundColor: '#F5EFE2',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 4,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    approvalBtnText: {
        color: colors.atelierBlack,
        fontSize: 12,
        fontWeight: '700',
    },
    btnDisabled: {
        opacity: 0.5,
    },
    historyBlock: {
        gap: 10,
    },
    loadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    mutedText: {
        fontSize: 12,
        color: colors.textSecondary,
    },
    historyList: {
        gap: 10,
    },
    historyItem: {
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 12,
        backgroundColor: '#FAF8F4',
        gap: 6,
    },
    historyTopRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
    },
    typeBadge: {
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    typeBadgeApproval: {
        backgroundColor: colors.successBg,
    },
    typeBadgeObservation: {
        backgroundColor: '#EFE8DB',
    },
    typeBadgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    typeBadgeTextApproval: {
        color: colors.success,
    },
    typeBadgeTextObservation: {
        color: colors.bronze,
    },
    statusPill: {
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 3,
    },
    statusPillAck: {
        backgroundColor: colors.successBg,
    },
    statusPillPending: {
        backgroundColor: '#FFF7E4',
    },
    statusPillText: {
        fontSize: 10,
        fontWeight: '700',
    },
    statusPillTextAck: {
        color: colors.success,
    },
    statusPillTextPending: {
        color: '#9A6C14',
    },
    historyMeta: {
        fontSize: 11,
        color: colors.textMuted,
    },
    historyMessage: {
        fontSize: 13,
        lineHeight: 19,
        color: colors.atelierBlack,
    },
    designerReplyBox: {
        marginTop: 4,
        backgroundColor: colors.surface,
        borderLeftWidth: 3,
        borderLeftColor: colors.champagneGold,
        padding: 10,
        borderRadius: 4,
        gap: 2,
    },
    designerReplyLabel: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: colors.champagneGold,
    },
    designerReplyText: {
        fontSize: 12,
        lineHeight: 18,
        color: colors.atelierBlack,
    },
});
