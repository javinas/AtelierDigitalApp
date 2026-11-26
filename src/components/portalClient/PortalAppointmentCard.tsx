// ==============================================================================
// ATELIER DIGITAL — TARJETA EDITORIAL DE CITA DEL PORTAL CLIENTA (M09 P3)
// Archivo: src/components/portalClient/PortalAppointmentCard.tsx
// ==============================================================================
// Presenta una cita autorizada de public.v_portal_appointments con:
// - Distinción de próxima cita vs historial.
// - Enlace contextual a la creación asociada únicamente cuando está autorizada.
// - Exportación de solo lectura a calendario personal (.ics, Google Calendar, Outlook)
//   en citas próximas vigentes, sin permitir modificar, confirmar ni cancelar.
// ==============================================================================

import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { PortalAppointmentView, PortalResponsiveMetrics } from '../../types/portal';
import {
    buildPortalGoogleCalendarUrl,
    buildPortalOutlookCalendarUrl,
    downloadPortalAppointmentIcs,
    openPortalExternalCalendarUrl,
} from '../../utils/portalCalendarExport';
import {
    canExportPortalAppointmentToCalendar,
    formatPortalLocationSpaceLabel,
} from '../../utils/portalFittingsAndAgenda';
import {
    formatAppointmentStatusLabel,
    formatAppointmentTypeLabel,
    formatBogotaScheduleRange,
} from '../../utils/portalFormatters';

export interface PortalAppointmentCardProps {
    appointment: PortalAppointmentView;
    responsive: PortalResponsiveMetrics;
    isNextHighlight?: boolean;
    isPastHistory?: boolean;
    creationName?: string | null;
    onPressCreation?: ((creationId: string) => void) | null;
}

export const PortalAppointmentCard: React.FC<PortalAppointmentCardProps> = ({
    appointment,
    responsive,
    isNextHighlight = false,
    isPastHistory = false,
    creationName = null,
    onPressCreation = null,
}) => {
    const [calendarNotice, setCalendarNotice] = useState<string | null>(null);

    const canExportCalendar = !isPastHistory && canExportPortalAppointmentToCalendar(appointment);
    const hasAuthorizedCreation = Boolean(appointment.creation_id && creationName);
    const locationLabel = formatPortalLocationSpaceLabel(appointment.location_space);

    const handleDownloadIcs = async () => {
        setCalendarNotice(null);
        const res = await downloadPortalAppointmentIcs(appointment, { creationName });
        if (res.ok) {
            setCalendarNotice('Archivo .ics preparado para tu calendario.');
        } else if (res.reason) {
            setCalendarNotice(res.reason);
        }
    };

    const handleOpenGoogle = async () => {
        setCalendarNotice(null);
        const url = buildPortalGoogleCalendarUrl(appointment, { creationName });
        const res = await openPortalExternalCalendarUrl(url);
        if (!res.ok && res.reason) {
            setCalendarNotice(res.reason);
        }
    };

    const handleOpenOutlook = async () => {
        setCalendarNotice(null);
        const url = buildPortalOutlookCalendarUrl(appointment, { creationName });
        const res = await openPortalExternalCalendarUrl(url);
        if (!res.ok && res.reason) {
            setCalendarNotice(res.reason);
        }
    };

    return (
        <View
            style={[
                styles.card,
                { padding: responsive.cardPadding },
                isNextHighlight && styles.cardNextHighlight,
                isPastHistory && styles.cardPastHistory,
            ]}
        >
            {isNextHighlight && (
                <View style={styles.nextBanner}>
                    <Text style={styles.nextBannerText}>✦ PRÓXIMA CITA EN AGENDA</Text>
                </View>
            )}

            <View style={[styles.headerRow, responsive.isMobile && styles.headerRowMobile]}>
                <View style={styles.titleWrap}>
                    <Text style={styles.typeEyebrow}>
                        {formatAppointmentTypeLabel(appointment.appointment_type)}
                    </Text>
                    <Text style={styles.titleText}>Encuentro Privado en Atelier</Text>
                </View>

                <View
                    style={[
                        styles.statusBadge,
                        appointment.status === 'confirmed' && styles.statusBadgeConfirmed,
                        isPastHistory && styles.statusBadgePast,
                    ]}
                >
                    <Text
                        style={[
                            styles.statusBadgeText,
                            appointment.status === 'confirmed' && styles.statusBadgeTextConfirmed,
                            isPastHistory && styles.statusBadgeTextPast,
                        ]}
                    >
                        {formatAppointmentStatusLabel(appointment.status)}
                    </Text>
                </View>
            </View>

            <View style={styles.detailsGrid}>
                <View style={[styles.detailItem, responsive.isMobile && styles.detailItemMobile]}>
                    <Text style={styles.detailLabel}>Fecha y Horario</Text>
                    <Text style={styles.detailValue}>
                        {formatBogotaScheduleRange(appointment.starts_at, appointment.ends_at)}
                    </Text>
                </View>

                <View style={[styles.detailItem, responsive.isMobile && styles.detailItemMobile]}>
                    <Text style={styles.detailLabel}>Espacio del Atelier</Text>
                    <Text style={styles.detailValue}>{locationLabel}</Text>
                </View>
            </View>

            {hasAuthorizedCreation && appointment.creation_id && (
                <View style={styles.creationLinkRow}>
                    <View style={styles.creationLinkInfo}>
                        <Text style={styles.creationLinkLabel}>Pieza vinculada:</Text>
                        <Text style={styles.creationLinkName} numberOfLines={2}>
                            {creationName}
                        </Text>
                    </View>

                    {onPressCreation && (
                        <TouchableOpacity
                            style={styles.creationLinkBtn}
                            onPress={() => onPressCreation(appointment.creation_id!)}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                            accessibilityLabel={`Ver detalle de ${creationName}`}
                        >
                            <Text style={styles.creationLinkBtnText}>Ver prenda →</Text>
                        </TouchableOpacity>
                    )}
                </View>
            )}

            {appointment.preparation_notes ? (
                <View style={styles.notesBox}>
                    <Text style={styles.notesLabel}>Recomendación de Preparación</Text>
                    <Text style={styles.notesText}>{appointment.preparation_notes}</Text>
                </View>
            ) : null}

            {canExportCalendar && (
                <View style={styles.calendarSection}>
                    <Text style={styles.calendarLabel}>
                        GUARDAR EN MI CALENDARIO PERSONAL (SOLO LECTURA)
                    </Text>
                    <View
                        style={[
                            styles.calendarBtnRow,
                            responsive.isMobile && styles.calendarBtnRowMobile,
                        ]}
                    >
                        <TouchableOpacity
                            style={[
                                styles.calendarBtnPrimary,
                                responsive.isMobile && styles.calendarBtnMobileFull,
                            ]}
                            onPress={() => void handleDownloadIcs()}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                        >
                            <Text style={styles.calendarBtnPrimaryText}>Descargar .ics</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                styles.calendarBtnSecondary,
                                responsive.isMobile && styles.calendarBtnMobileFull,
                            ]}
                            onPress={() => void handleOpenGoogle()}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                        >
                            <Text style={styles.calendarBtnSecondaryText}>Google Calendar</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                styles.calendarBtnSecondary,
                                responsive.isMobile && styles.calendarBtnMobileFull,
                            ]}
                            onPress={() => void handleOpenOutlook()}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                        >
                            <Text style={styles.calendarBtnSecondaryText}>Outlook</Text>
                        </TouchableOpacity>
                    </View>

                    {calendarNotice && <Text style={styles.calendarNotice}>{calendarNotice}</Text>}
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 4,
        marginBottom: 12,
    },
    cardNextHighlight: {
        borderColor: colors.accent,
        backgroundColor: '#FCFBF8',
    },
    cardPastHistory: {
        backgroundColor: '#FAF9F6',
        borderColor: '#E8E3DC',
    },
    nextBanner: {
        alignSelf: 'flex-start',
        backgroundColor: '#F6EFE4',
        borderWidth: 1,
        borderColor: '#E2D0B5',
        borderRadius: 2,
        paddingHorizontal: 10,
        paddingVertical: 4,
        marginBottom: 10,
    },
    nextBannerText: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: colors.accent,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 10,
        marginBottom: 12,
    },
    headerRowMobile: {
        flexWrap: 'wrap',
    },
    titleWrap: {
        flex: 1,
        minWidth: 180,
    },
    typeEyebrow: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.3,
        color: colors.accent,
        marginBottom: 4,
    },
    titleText: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    statusBadge: {
        backgroundColor: '#F5EFE6',
        borderWidth: 1,
        borderColor: '#E2D4C0',
        borderRadius: 2,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },
    statusBadgeConfirmed: {
        backgroundColor: '#EEF5F0',
        borderColor: '#C5DEC9',
    },
    statusBadgePast: {
        backgroundColor: '#F3F1ED',
        borderColor: '#DDD8D0',
    },
    statusBadgeText: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1,
        color: colors.accent,
    },
    statusBadgeTextConfirmed: {
        color: '#2F6140',
    },
    statusBadgeTextPast: {
        color: colors.textMuted,
    },
    detailsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 14,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#EFECE6',
    },
    detailItem: {
        flex: 1,
        minWidth: 190,
    },
    detailItemMobile: {
        minWidth: '100%',
    },
    detailLabel: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '600',
        letterSpacing: 0.9,
        textTransform: 'uppercase',
        color: colors.textMuted,
        marginBottom: 3,
    },
    detailValue: {
        fontFamily: typography.sans,
        fontSize: 13,
        color: colors.textPrimary,
        lineHeight: 19,
    },
    creationLinkRow: {
        marginTop: 12,
        paddingVertical: 9,
        paddingHorizontal: 12,
        backgroundColor: '#F9F6F0',
        borderWidth: 1,
        borderColor: '#E9DFD0',
        borderRadius: 3,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    creationLinkInfo: {
        flex: 1,
        minWidth: 160,
    },
    creationLinkLabel: {
        fontFamily: typography.sans,
        fontSize: 10,
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        color: colors.textMuted,
    },
    creationLinkName: {
        fontFamily: typography.serif,
        fontSize: 14,
        fontWeight: '600',
        color: colors.textPrimary,
        marginTop: 2,
    },
    creationLinkBtn: {
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderWidth: 1,
        borderColor: colors.accent,
        borderRadius: 2,
        backgroundColor: colors.surface,
    },
    creationLinkBtnText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        color: colors.accent,
        letterSpacing: 0.5,
    },
    notesBox: {
        marginTop: 12,
        padding: 12,
        backgroundColor: '#FAF7F2',
        borderLeftWidth: 2,
        borderLeftColor: colors.accent,
    },
    notesLabel: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
        textTransform: 'uppercase',
        color: colors.accent,
        marginBottom: 4,
    },
    notesText: {
        fontFamily: typography.sans,
        fontSize: 13,
        lineHeight: 19,
        color: colors.textPrimary,
    },
    calendarSection: {
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#EFECE6',
    },
    calendarLabel: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1,
        color: colors.textMuted,
        marginBottom: 8,
    },
    calendarBtnRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    calendarBtnRowMobile: {
        flexDirection: 'column',
    },
    calendarBtnMobileFull: {
        width: '100%',
        alignItems: 'center',
    },
    calendarBtnPrimary: {
        paddingVertical: 8,
        paddingHorizontal: 13,
        backgroundColor: colors.textPrimary,
        borderRadius: 2,
        justifyContent: 'center',
    },
    calendarBtnPrimaryText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 0.5,
        color: colors.surface,
    },
    calendarBtnSecondary: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 2,
        justifyContent: 'center',
    },
    calendarBtnSecondaryText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 0.4,
        color: colors.textPrimary,
    },
    calendarNotice: {
        marginTop: 8,
        fontFamily: typography.sans,
        fontSize: 11,
        color: colors.accent,
    },
});
