// ==============================================================================
// ATELIER DIGITAL — MÓDULO 06: TARJETA EDITORIAL DE SESIÓN DE PRUEBA
// Archivo: src/components/fitting/FittingSessionCard.tsx
// ==============================================================================
// Representa una sesión física sobre cuerpo real, aplomo, altura de tacón,
// estado de calce (intermedio vs final_for_delivery) y versión de fila optimista.
// ==============================================================================

import React, { useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { FittingClientVisibility, FittingSession } from '../../types/fitting';
import { PORTAL_FITTING_CURATED_DISCLOSURE } from '../../utils/portalFittingsAndAgenda';
import {
    FITTING_BALANCE_ASSESSMENT_LABELS,
    FITTING_ROUND_LABELS,
    formatFittingDate,
    formatHeelHeight,
    getFittingSessionStatusColors,
} from './fittingLabels';
import { fittingStyles as styles } from './fittingStyles';

export interface FittingSessionCardProps {
    session: FittingSession;
    openAdjustmentsCount?: number;
    canDeliver?: boolean;
    canManagePortalVisibility?: boolean;
    isUpdatingPortalVisibility?: boolean;
    sendingDeliveryEmail?: boolean;
    onEdit?: (session: FittingSession) => void;
    onNotifyClient?: (session: FittingSession) => void;
    onApprove?: (session: FittingSession) => void;
    onAddAdjustment?: (session: FittingSession) => void;
    onDeliver?: (session: FittingSession) => void;
    onOpenDeliveryCertificate?: (session: FittingSession) => void;
    onSendDeliveryWhatsApp?: (session: FittingSession) => void;
    onSendDeliveryEmail?: (session: FittingSession) => void;
    onChangePortalVisibility?: (
        session: FittingSession,
        targetVisibility: FittingClientVisibility
    ) => void;
}

export const FittingSessionCard: React.FC<FittingSessionCardProps> = ({
    session,
    openAdjustmentsCount = 0,
    canDeliver = false,
    canManagePortalVisibility = false,
    isUpdatingPortalVisibility = false,
    sendingDeliveryEmail = false,
    onEdit,
    onNotifyClient,
    onApprove,
    onAddAdjustment,
    onDeliver,
    onOpenDeliveryCertificate,
    onSendDeliveryWhatsApp,
    onSendDeliveryEmail,
    onChangePortalVisibility,
}) => {
    const [pendingVisibilityConfirm, setPendingVisibilityConfirm] =
        useState<FittingClientVisibility | null>(null);

    const isDelivered = Boolean(session.delivery_confirmed_at);
    const isApproved = session.status === 'approved';
    const isCancelled = session.status === 'cancelled';
    const isSealed = isApproved || isCancelled || isDelivered;
    const isPortalPublished = session.client_visibility === 'summary_ready';

    const statusColors = getFittingSessionStatusColors(
        session.status,
        session.approval_scope,
        isDelivered
    );

    const roundLabel = FITTING_ROUND_LABELS[session.round_type] || session.round_type;
    const balanceLabel =
        FITTING_BALANCE_ASSESSMENT_LABELS[session.balance_assessment] || session.balance_assessment;

    return (
        <View style={styles.sectionCard}>
            {/* Cabecera de la sesión */}
            <View style={styles.sessionHeader}>
                <View style={{ flex: 1, minWidth: 200 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <View style={styles.roundBadge}>
                            <Text style={styles.roundBadgeText}>
                                {String(session.session_number).padStart(2, '0')} · {roundLabel}
                            </Text>
                        </View>
                        <View style={styles.versionBadge}>
                            <Text style={styles.versionBadgeText}>v{session.row_version}</Text>
                        </View>
                    </View>
                    <Text style={styles.titleEditorial}>{session.title}</Text>
                </View>

                {/* Badge de estado con distinción intermedia vs final */}
                <View
                    style={[
                        styles.badge,
                        {
                            backgroundColor: statusColors.background,
                            borderColor: statusColors.border,
                        },
                    ]}
                >
                    <Text style={[styles.badgeText, { color: statusColors.text }]}>
                        {statusColors.badgeLabel}
                    </Text>
                </View>
            </View>

            {/* Cuadrícula de metadatos técnicos de calce */}
            <View style={styles.metaGrid}>
                <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>Cita Programada</Text>
                    <Text style={styles.metaValue}>{formatFittingDate(session.scheduled_at)}</Text>
                </View>
                <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>Realizada en Atelier</Text>
                    <Text style={styles.metaValue}>
                        {session.conducted_at ? formatFittingDate(session.conducted_at) : 'Pendiente de prueba'}
                    </Text>
                </View>
                <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>Tacón Calzado</Text>
                    <Text style={styles.metaValue}>{formatHeelHeight(session.footwear_heel_cm)}</Text>
                </View>
                <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>Aplomo & Balance</Text>
                    <Text style={styles.metaValue}>{balanceLabel}</Text>
                </View>
            </View>

            {/* Lugar y estado de la prenda */}
            {(session.location_note || session.garment_state_note) && (
                <View style={{ marginBottom: 6 }}>
                    {session.location_note ? (
                        <Text style={styles.subtitleEditorial}>📍 {session.location_note}</Text>
                    ) : null}
                    {session.garment_state_note ? (
                        <Text style={styles.subtitleEditorial}>👗 {session.garment_state_note}</Text>
                    ) : null}
                </View>
            )}

            {/* Alerta de revisión CAD */}
            {session.requires_cad_revision && (
                <View
                    style={[
                        styles.badge,
                        {
                            backgroundColor: '#FAF5EE',
                            borderColor: '#A78350',
                            marginVertical: 4,
                        },
                    ]}
                >
                    <Text style={[styles.badgeText, { color: '#8A6A4A' }]}>
                        ⚡ Requiere revisión o recálculo paramétrico en CAD (M02)
                    </Text>
                </View>
            )}

            {/* Notas técnicas de calce */}
            {session.summary_notes && (
                <View style={styles.notesBlock}>
                    <Text style={styles.metaLabel}>Notas de Calce y Caída:</Text>
                    <Text style={styles.notesText}>{session.summary_notes}</Text>
                </View>
            )}

            {/* Percepción de la clienta */}
            {session.client_feedback_notes && (
                <View style={[styles.notesBlock, { borderLeftColor: '#8A6A4A' }]}>
                    <Text style={styles.metaLabel}>Percepción de la Clienta:</Text>
                    <Text style={styles.notesText}>{session.client_feedback_notes}</Text>
                </View>
            )}

            {/* Sellos inmutables de aprobación / entrega */}
            {isApproved && session.fit_approved_at && (
                <View style={{ marginTop: 6, paddingVertical: 4 }}>
                    <Text style={styles.traceabilityText}>
                        ✦ Calce aprobado el {formatFittingDate(session.fit_approved_at)} por{' '}
                        {session.fit_approved_by_name || 'Dirección de Taller'}
                        {session.fit_approval_notes ? ` · "${session.fit_approval_notes}"` : ''}
                    </Text>
                </View>
            )}

            {isDelivered && session.delivery_confirmed_at && (
                <View style={{ marginTop: 4, paddingVertical: 4 }}>
                    <Text style={[styles.traceabilityText, { color: '#8A6A4A', fontWeight: '600' }]}>
                        👑 Ceremonial de entrega confirmado el {formatFittingDate(session.delivery_confirmed_at)} por{' '}
                        {session.delivery_confirmed_by_name || 'Katherine Carroll'}
                        {session.delivery_notes ? ` · "${session.delivery_notes}"` : ''}
                    </Text>

                    {(onOpenDeliveryCertificate || onSendDeliveryWhatsApp || onSendDeliveryEmail) && (
                        <View
                            style={{
                                flexDirection: 'row',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                gap: 8,
                                marginTop: 10,
                            }}
                        >
                            {onOpenDeliveryCertificate && (
                                <TouchableOpacity
                                    style={{
                                        paddingHorizontal: 12,
                                        paddingVertical: 7,
                                        borderRadius: 6,
                                        borderWidth: 1,
                                        borderColor: '#C5A880',
                                        backgroundColor: '#161310',
                                    }}
                                    onPress={() => onOpenDeliveryCertificate(session)}
                                    activeOpacity={0.85}
                                >
                                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#F5E7CE' }}>
                                        📄 Acta de Entrega A4 / PDF
                                    </Text>
                                </TouchableOpacity>
                            )}
                            {onSendDeliveryWhatsApp && (
                                <TouchableOpacity
                                    style={{
                                        paddingHorizontal: 12,
                                        paddingVertical: 7,
                                        borderRadius: 6,
                                        borderWidth: 1,
                                        borderColor: '#BFE4CC',
                                        backgroundColor: '#F0FAF4',
                                    }}
                                    onPress={() => onSendDeliveryWhatsApp(session)}
                                    activeOpacity={0.85}
                                >
                                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#1F6A3B' }}>
                                        💬 WhatsApp
                                    </Text>
                                </TouchableOpacity>
                            )}
                            {onSendDeliveryEmail && (
                                <TouchableOpacity
                                    style={{
                                        paddingHorizontal: 12,
                                        paddingVertical: 7,
                                        borderRadius: 6,
                                        borderWidth: 1,
                                        borderColor: '#DFC9A4',
                                        backgroundColor: '#FCF8F0',
                                    }}
                                    onPress={() => onSendDeliveryEmail(session)}
                                    disabled={sendingDeliveryEmail}
                                    activeOpacity={0.85}
                                >
                                    {sendingDeliveryEmail ? (
                                        <ActivityIndicator size="small" color="#7D5E2A" />
                                    ) : (
                                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#6E4E1B' }}>
                                            ✉️ Correo
                                        </Text>
                                    )}
                                </TouchableOpacity>
                            )}
                        </View>
                    )}
                </View>
            )}

            {isCancelled && session.cancelled_at && (
                <View style={{ marginTop: 4, paddingVertical: 4 }}>
                    <Text style={[styles.traceabilityText, { color: '#9E3B3B' }]}>
                        Cita cancelada el {formatFittingDate(session.cancelled_at)} · Motivo:{' '}
                        {session.cancellation_reason || 'Sin motivo especificado'}
                    </Text>
                </View>
            )}

            {/* H-P3-01: Control curado exclusivo admin/designer para visibilidad en Portal (M09) */}
            {canManagePortalVisibility && !isCancelled && onChangePortalVisibility && (
                <View
                    style={{
                        marginTop: 10,
                        padding: 12,
                        backgroundColor: isPortalPublished ? '#F6F9F6' : '#FAF8F4',
                        borderWidth: 1,
                        borderColor: isPortalPublished ? '#C2DFCA' : '#E5DDD0',
                        borderRadius: 4,
                    }}
                >
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            marginBottom: 6,
                        }}
                    >
                        <Text style={[styles.metaLabel, { color: '#6E5A3E', marginBottom: 0 }]}>
                            Resumen visible en Portal (M09)
                        </Text>

                        <View
                            style={[
                                styles.badge,
                                {
                                    backgroundColor: isPortalPublished ? '#EBF5EE' : '#F3EFE8',
                                    borderColor: isPortalPublished ? '#A9D1B5' : '#D9CFC0',
                                },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.badgeText,
                                    { color: isPortalPublished ? '#2F6140' : '#7A6C5D' },
                                ]}
                            >
                                {isPortalPublished
                                    ? 'PUBLICADO EN PORTAL'
                                    : 'SOLO INTERNO TALLER'}
                            </Text>
                        </View>
                    </View>

                    <Text style={[styles.traceabilityText, { marginBottom: 4 }]}>
                        Información curada expuesta a la clienta (cuando el permiso fittings:view esté activo):{' '}
                        {PORTAL_FITTING_CURATED_DISCLOSURE.exposedSummary}
                    </Text>
                    <Text style={[styles.traceabilityText, { color: '#7A6C5D' }]}>
                        Protección M06: {PORTAL_FITTING_CURATED_DISCLOSURE.protectedSummary}
                    </Text>

                    {pendingVisibilityConfirm ? (
                        <View
                            style={{
                                marginTop: 10,
                                paddingTop: 10,
                                borderTopWidth: 1,
                                borderTopColor: '#E5DDD0',
                                gap: 8,
                            }}
                        >
                            <Text style={[styles.traceabilityText, { fontWeight: '600', color: '#3B3228' }]}>
                                {pendingVisibilityConfirm === 'summary_ready'
                                    ? '¿Confirmar publicación del resumen curado de esta prueba en el Portal (M09)?'
                                    : '¿Retirar este resumen del Portal (M09) y mantenerlo solo interno en taller?'}
                            </Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                <TouchableOpacity
                                    style={[
                                        styles.primaryBtn,
                                        isUpdatingPortalVisibility && styles.disabledBtn,
                                    ]}
                                    disabled={isUpdatingPortalVisibility}
                                    onPress={() => {
                                        const target = pendingVisibilityConfirm;
                                        setPendingVisibilityConfirm(null);
                                        onChangePortalVisibility(session, target);
                                    }}
                                    activeOpacity={0.8}
                                >
                                    {isUpdatingPortalVisibility ? (
                                        <ActivityIndicator size="small" color="#FFFFFF" />
                                    ) : (
                                        <Text style={styles.primaryBtnText}>
                                            {pendingVisibilityConfirm === 'summary_ready'
                                                ? 'Confirmar Publicación Curada'
                                                : 'Confirmar Retiro del Portal'}
                                        </Text>
                                    )}
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.secondaryBtn}
                                    disabled={isUpdatingPortalVisibility}
                                    onPress={() => setPendingVisibilityConfirm(null)}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.secondaryBtnText}>Cancelar</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : (
                        <View style={{ marginTop: 10, flexDirection: 'row', flexWrap: 'wrap' }}>
                            <TouchableOpacity
                                style={[
                                    styles.secondaryBtn,
                                    isUpdatingPortalVisibility && styles.disabledBtn,
                                ]}
                                disabled={isUpdatingPortalVisibility}
                                onPress={() =>
                                    setPendingVisibilityConfirm(
                                        isPortalPublished ? 'internal_only' : 'summary_ready'
                                    )
                                }
                                activeOpacity={0.8}
                            >
                                <Text style={styles.secondaryBtnText}>
                                    {isUpdatingPortalVisibility
                                        ? 'Actualizando visibilidad...'
                                        : isPortalPublished
                                          ? 'Ocultar en Portal (volver a interno)'
                                          : 'Publicar resumen en Portal (M09)'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
            )}

            {/* Acciones de la sesión */}
            <View style={styles.actionBtnRow}>
                {!isSealed && onEdit && (
                    <TouchableOpacity
                        style={styles.secondaryBtn}
                        onPress={() => onEdit(session)}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.secondaryBtnText}>Editar Cita</Text>
                    </TouchableOpacity>
                )}

                {!isSealed && !isDelivered && onNotifyClient && (
                    <TouchableOpacity
                        style={styles.secondaryBtn}
                        onPress={() => onNotifyClient(session)}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.secondaryBtnText}>✉ Recordar Cita</Text>
                    </TouchableOpacity>
                )}

                {!isSealed && onAddAdjustment && (
                    <TouchableOpacity
                        style={styles.secondaryBtn}
                        onPress={() => onAddAdjustment(session)}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.secondaryBtnText}>+ Anotar Ajuste</Text>
                    </TouchableOpacity>
                )}

                {!isSealed && onApprove && (
                    <TouchableOpacity
                        style={styles.primaryBtn}
                        onPress={() => onApprove(session)}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.primaryBtnText}>Dictaminar / Aprobar</Text>
                    </TouchableOpacity>
                )}

                {/* Confirmar entrega solo si está aprobada final y cumple condiciones */}
                {isApproved &&
                    session.approval_scope === 'final_for_delivery' &&
                    !isDelivered &&
                    onDeliver && (
                        <TouchableOpacity
                            style={[
                                styles.primaryBtn,
                                { backgroundColor: '#A78350' },
                                !canDeliver && styles.disabledBtn,
                            ]}
                            disabled={!canDeliver}
                            onPress={() => onDeliver(session)}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.primaryBtnText}>
                                {canDeliver
                                    ? '👑 Ceremonial de Entrega'
                                    : `Entrega bloqueada (${openAdjustmentsCount} ajuste(s) pendiente(s))`}
                            </Text>
                        </TouchableOpacity>
                    )}
            </View>
        </View>
    );
};

