// ==============================================================================
// ATELIER DIGITAL — SEGUIMIENTO CURADO DE PRUEBAS Y FITTINGS (M09 P3)
// Archivo: src/components/portalClient/CreationFittingTracker.tsx
// ==============================================================================
// Módulo editorial de seguimiento de sesiones de prueba M06 -> M09 sobre
// public.v_portal_fitting_sessions:
// - Cabecera de hito actual (próxima prueba programada con calzado de referencia,
//   ronda intermedia aprobada, calce final aprobado o prenda entregada).
// - Historial cronológico de rondas curadas (ronda, tipo, fecha, sala, altura de
//   tacón, estado general de prenda, alcance de aprobación y fecha de entrega).
// - Cero exposición de notas técnicas, ajustes milimétricos ni personal interno.
// ==============================================================================

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { PortalFittingSessionView, PortalResponsiveMetrics } from '../../types/portal';
import {
    classifyPortalSectionError,
    deriveCreationFittingMilestone,
    formatPortalApprovalScopeSummary,
    formatPortalHeelHeight,
    PortalSectionErrorState,
} from '../../utils/portalFittingsAndAgenda';
import {
    formatBogotaDate,
    formatBogotaScheduleRange,
    formatFittingRoundLabel,
    formatFittingStatusLabel,
} from '../../utils/portalFormatters';

export interface CreationFittingTrackerProps {
    sessions: PortalFittingSessionView[];
    responsive: PortalResponsiveMetrics;
    sectionError?: PortalSectionErrorState;
    onRetry?: () => void;
    creationName?: string | null;
    onPressCreation?: (() => void) | null;
    showSectionTitle?: boolean;
}

export const CreationFittingTracker: React.FC<CreationFittingTrackerProps> = ({
    sessions,
    responsive,
    sectionError = 'none',
    onRetry,
    creationName = null,
    onPressCreation = null,
    showSectionTitle = true,
}) => {
    const milestone = deriveCreationFittingMilestone(sessions);

    return (
        <View style={[styles.containerCard, { padding: responsive.cardPadding }]}>
            {(showSectionTitle || creationName) && (
                <View style={styles.topHeaderRow}>
                    <View style={styles.topHeaderTextWrap}>
                        <Text style={styles.sectionEyebrow}>
                            {creationName
                                ? `SEGUIMIENTO DE PRUEBAS · ${creationName.toUpperCase()}`
                                : 'SEGUIMIENTO DE PRUEBAS DE CALCE'}
                        </Text>
                        {milestone.totalSessions > 0 && (
                            <Text style={styles.roundsCounterText}>
                                {milestone.totalSessions}{' '}
                                {milestone.totalSessions === 1
                                    ? 'sesión publicada'
                                    : 'sesiones publicadas'}
                                {milestone.completedRoundsCount > 0
                                    ? ` · ${milestone.completedRoundsCount} ${
                                          milestone.completedRoundsCount === 1
                                              ? 'realizada'
                                              : 'realizadas'
                                      }`
                                    : ''}
                            </Text>
                        )}
                    </View>

                    {onPressCreation && (
                        <TouchableOpacity
                            style={styles.openCreationBtn}
                            onPress={onPressCreation}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                        >
                            <Text style={styles.openCreationBtnText}>Ficha de la prenda →</Text>
                        </TouchableOpacity>
                    )}
                </View>
            )}

            {sectionError === 'view_unavailable' ? (
                <View style={styles.stateBox}>
                    <Text style={styles.stateTitle}>Seguimiento en actualización</Text>
                    <Text style={styles.stateBody}>
                        El resumen detallado de sesiones de calce se encuentra temporalmente en mantenimiento. Tus datos permanecen resguardados.
                    </Text>
                </View>
            ) : sectionError === 'recoverable_error' ? (
                <View style={styles.stateBox}>
                    <Text style={styles.stateTitle}>Interrupción temporal de lectura</Text>
                    <Text style={styles.stateBody}>
                        No fue posible consultar tus sesiones de prueba en este instante.
                    </Text>
                    {onRetry && (
                        <TouchableOpacity
                            style={styles.retryBtn}
                            onPress={onRetry}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                        >
                            <Text style={styles.retryBtnText}>Reintentar consulta</Text>
                        </TouchableOpacity>
                    )}
                </View>
            ) : milestone.orderedSessions.length === 0 ? (
                <View style={styles.emptyBox}>
                    <Text style={styles.emptyTitle}>Sin sesiones de prueba publicadas</Text>
                    <Text style={styles.emptyBody}>
                        Aún no hay resúmenes de pruebas habilitados en tu espacio para esta creación. Cuando tu diseñadora publique un avance de calce, aparecerá aquí.
                    </Text>
                </View>
            ) : (
                <>
                    {/* Cabecera de Hito Actual */}
                    <View
                        style={[
                            styles.milestoneBanner,
                            milestone.kind === 'delivered' && styles.milestoneBannerDelivered,
                            milestone.kind === 'final_approved' && styles.milestoneBannerApproved,
                        ]}
                    >
                        <View style={styles.milestoneBadgeRow}>
                            <View style={styles.milestoneBadge}>
                                <Text style={styles.milestoneBadgeText}>
                                    ✦ {milestone.badgeLabel}
                                </Text>
                            </View>
                            {milestone.deliveredSession?.delivery_confirmed_at && (
                                <Text style={styles.milestoneDateStamp}>
                                    Entregada el{' '}
                                    {formatBogotaDate(
                                        milestone.deliveredSession.delivery_confirmed_at
                                    )}
                                </Text>
                            )}
                        </View>

                        <Text style={styles.milestoneHeadline}>{milestone.headline}</Text>
                        <Text style={styles.milestoneSubtitle}>{milestone.subtitle}</Text>

                        {/* Destacado de próxima prueba programada */}
                        {milestone.nextScheduledSession && (
                            <View style={styles.nextFittingHighlight}>
                                <View style={styles.nextFittingMetaItem}>
                                    <Text style={styles.metaLabel}>Cita de Prueba</Text>
                                    <Text style={styles.metaValue}>
                                        {milestone.nextScheduledSession.scheduled_at
                                            ? formatBogotaScheduleRange(
                                                  milestone.nextScheduledSession.scheduled_at,
                                                  null
                                              )
                                            : 'Horario por confirmar con el atelier'}
                                    </Text>
                                </View>
                                {milestone.nextScheduledSession.location_note ? (
                                    <View style={styles.nextFittingMetaItem}>
                                        <Text style={styles.metaLabel}>Ubicación</Text>
                                        <Text style={styles.metaValue}>
                                            {milestone.nextScheduledSession.location_note}
                                        </Text>
                                    </View>
                                ) : null}
                                {formatPortalHeelHeight(
                                    milestone.nextScheduledSession.footwear_heel_cm
                                ) ? (
                                    <View style={styles.nextFittingMetaItem}>
                                        <Text style={styles.metaLabel}>Calzado Requerido</Text>
                                        <Text style={styles.metaValueAccent}>
                                            {formatPortalHeelHeight(
                                                milestone.nextScheduledSession.footwear_heel_cm
                                            )}
                                        </Text>
                                    </View>
                                ) : null}
                            </View>
                        )}
                    </View>

                    {/* Línea de Tiempo Cronológica de Rondas */}
                    <View style={styles.timelineList}>
                        {milestone.orderedSessions.map((session) => {
                            const roundLabel = formatFittingRoundLabel(session.round_type);
                            const customTitle =
                                session.title && session.title.trim() !== roundLabel
                                    ? session.title.trim()
                                    : null;
                            const heelLabel = formatPortalHeelHeight(session.footwear_heel_cm);
                            const isDelivered = Boolean(session.delivery_confirmed_at);
                            const approvalSummary = formatPortalApprovalScopeSummary(
                                session.approval_scope,
                                isDelivered
                            );

                            return (
                                <View key={session.id} style={styles.roundCard}>
                                    <View
                                        style={[
                                            styles.roundHeaderRow,
                                            responsive.isMobile && styles.roundHeaderRowMobile,
                                        ]}
                                    >
                                        <View style={styles.roundTitleCol}>
                                            <Text style={styles.roundNumberEyebrow}>
                                                RONDA #{session.session_number} ·{' '}
                                                {roundLabel.toUpperCase()}
                                            </Text>
                                            <Text style={styles.roundTitleText}>
                                                {customTitle || roundLabel}
                                            </Text>
                                        </View>

                                        <View
                                            style={[
                                                styles.roundStatusPill,
                                                isDelivered && styles.roundStatusPillDelivered,
                                                session.status === 'approved' &&
                                                    styles.roundStatusPillApproved,
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.roundStatusPillText,
                                                    (isDelivered ||
                                                        session.status === 'approved') &&
                                                        styles.roundStatusPillTextApproved,
                                                ]}
                                            >
                                                {isDelivered
                                                    ? 'PRENDA ENTREGADA'
                                                    : formatFittingStatusLabel(session.status)}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.roundMetaGrid}>
                                        <View
                                            style={[
                                                styles.roundMetaItem,
                                                responsive.isMobile && styles.roundMetaItemMobile,
                                            ]}
                                        >
                                            <Text style={styles.metaLabel}>
                                                {session.conducted_at
                                                    ? 'Sesión Realizada'
                                                    : 'Fecha Programada'}
                                            </Text>
                                            <Text style={styles.metaValue}>
                                                {session.conducted_at
                                                    ? formatBogotaDate(session.conducted_at)
                                                    : session.scheduled_at
                                                      ? formatBogotaScheduleRange(
                                                            session.scheduled_at,
                                                            null
                                                        )
                                                      : 'Por confirmar en atelier'}
                                            </Text>
                                        </View>

                                        {session.location_note ? (
                                            <View
                                                style={[
                                                    styles.roundMetaItem,
                                                    responsive.isMobile &&
                                                        styles.roundMetaItemMobile,
                                                ]}
                                            >
                                                <Text style={styles.metaLabel}>Sala</Text>
                                                <Text style={styles.metaValue}>
                                                    {session.location_note}
                                                </Text>
                                            </View>
                                        ) : null}

                                        {heelLabel ? (
                                            <View
                                                style={[
                                                    styles.roundMetaItem,
                                                    responsive.isMobile &&
                                                        styles.roundMetaItemMobile,
                                                ]}
                                            >
                                                <Text style={styles.metaLabel}>
                                                    Altura de Tacón
                                                </Text>
                                                <Text style={styles.metaValue}>{heelLabel}</Text>
                                            </View>
                                        ) : null}
                                    </View>

                                    {session.garment_state_note ? (
                                        <View style={styles.garmentStateBox}>
                                            <Text style={styles.garmentStateLabel}>
                                                Estado de la Prenda en Prueba
                                            </Text>
                                            <Text style={styles.garmentStateText}>
                                                {session.garment_state_note}
                                            </Text>
                                        </View>
                                    ) : null}

                                    {(approvalSummary ||
                                        session.fit_approved_at ||
                                        session.delivery_confirmed_at) && (
                                        <View style={styles.stampStrip}>
                                            {approvalSummary ? (
                                                <Text style={styles.stampPrimaryText}>
                                                    ✦ {approvalSummary}
                                                </Text>
                                            ) : null}
                                            {session.fit_approved_at ? (
                                                <Text style={styles.stampSecondaryText}>
                                                    Calce validado el{' '}
                                                    {formatBogotaDate(session.fit_approved_at)}
                                                </Text>
                                            ) : null}
                                            {session.delivery_confirmed_at ? (
                                                <Text style={styles.stampSecondaryText}>
                                                    Entrega confirmada el{' '}
                                                    {formatBogotaDate(
                                                        session.delivery_confirmed_at
                                                    )}
                                                </Text>
                                            ) : null}
                                        </View>
                                    )}
                                </View>
                            );
                        })}
                    </View>
                </>
            )}
        </View>
    );
};

export { classifyPortalSectionError };

const styles = StyleSheet.create({
    containerCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 4,
        marginBottom: 16,
    },
    topHeaderRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        marginBottom: 14,
    },
    topHeaderTextWrap: {
        flex: 1,
        minWidth: 180,
    },
    sectionEyebrow: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: colors.accent,
    },
    roundsCounterText: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 3,
    },
    openCreationBtn: {
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 2,
        backgroundColor: '#FAF8F4',
    },
    openCreationBtnText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    stateBox: {
        padding: 14,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E8DFD2',
        borderRadius: 3,
    },
    stateTitle: {
        fontFamily: typography.serif,
        fontSize: 15,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    stateBody: {
        fontFamily: typography.sans,
        fontSize: 13,
        lineHeight: 19,
        color: colors.textMuted,
    },
    retryBtn: {
        marginTop: 10,
        alignSelf: 'flex-start',
        paddingVertical: 7,
        paddingHorizontal: 12,
        backgroundColor: colors.textPrimary,
        borderRadius: 2,
    },
    retryBtnText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        color: colors.surface,
    },
    emptyBox: {
        paddingVertical: 8,
    },
    emptyTitle: {
        fontFamily: typography.serif,
        fontSize: 15,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    emptyBody: {
        fontFamily: typography.sans,
        fontSize: 13,
        lineHeight: 19,
        color: colors.textMuted,
    },
    milestoneBanner: {
        padding: 14,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E5DAC8',
        borderRadius: 3,
        marginBottom: 14,
    },
    milestoneBannerApproved: {
        backgroundColor: '#F3F8F4',
        borderColor: '#C5DEC9',
    },
    milestoneBannerDelivered: {
        backgroundColor: '#FBF6EC',
        borderColor: colors.accent,
    },
    milestoneBadgeRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    milestoneBadge: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: '#DFD2BC',
        borderRadius: 2,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    milestoneBadgeText: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: colors.accent,
    },
    milestoneDateStamp: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        color: colors.accent,
    },
    milestoneHeadline: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    milestoneSubtitle: {
        fontFamily: typography.sans,
        fontSize: 13,
        lineHeight: 19,
        color: colors.textMuted,
    },
    nextFittingHighlight: {
        marginTop: 12,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#E8DFD0',
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    nextFittingMetaItem: {
        minWidth: 150,
        flex: 1,
    },
    timelineList: {
        gap: 10,
    },
    roundCard: {
        padding: 13,
        backgroundColor: '#FCFBF9',
        borderWidth: 1,
        borderColor: '#EBE6DE',
        borderRadius: 3,
    },
    roundHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 8,
        marginBottom: 10,
    },
    roundHeaderRowMobile: {
        flexWrap: 'wrap',
    },
    roundTitleCol: {
        flex: 1,
        minWidth: 170,
    },
    roundNumberEyebrow: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: colors.textMuted,
        marginBottom: 2,
    },
    roundTitleText: {
        fontFamily: typography.serif,
        fontSize: 15,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    roundStatusPill: {
        backgroundColor: '#F4EFE7',
        borderWidth: 1,
        borderColor: '#E0D4C2',
        borderRadius: 2,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    roundStatusPillApproved: {
        backgroundColor: '#EEF5F0',
        borderColor: '#C4DEC9',
    },
    roundStatusPillDelivered: {
        backgroundColor: '#F8EFE0',
        borderColor: colors.accent,
    },
    roundStatusPillText: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: colors.accent,
    },
    roundStatusPillTextApproved: {
        color: '#2F6140',
    },
    roundMetaGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    roundMetaItem: {
        minWidth: 150,
        flex: 1,
    },
    roundMetaItemMobile: {
        minWidth: '100%',
    },
    metaLabel: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '600',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        color: colors.textMuted,
        marginBottom: 2,
    },
    metaValue: {
        fontFamily: typography.sans,
        fontSize: 13,
        color: colors.textPrimary,
        lineHeight: 18,
    },
    metaValueAccent: {
        fontFamily: typography.sans,
        fontSize: 13,
        fontWeight: '600',
        color: colors.accent,
        lineHeight: 18,
    },
    garmentStateBox: {
        marginTop: 10,
        padding: 10,
        backgroundColor: '#F8F5EF',
        borderLeftWidth: 2,
        borderLeftColor: colors.accent,
    },
    garmentStateLabel: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        color: colors.accent,
        marginBottom: 3,
    },
    garmentStateText: {
        fontFamily: typography.sans,
        fontSize: 12,
        lineHeight: 18,
        color: colors.textPrimary,
    },
    stampStrip: {
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#EFEBE3',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
    },
    stampPrimaryText: {
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '700',
        color: colors.accent,
    },
    stampSecondaryText: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: colors.textMuted,
    },
});
