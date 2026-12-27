// ==============================================================================
// ATELIER DIGITAL — MODAL: NOTIFICAR CITA A CLIENTA (CORREO + .ICS / WHATSAPP)
// Archivo: src/components/agenda/ClientAppointmentNotifyModal.tsx
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Linking,
    Modal,
    Platform,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { sendAgendaReminderEmail } from '../../services/agendaService';
import { fetchClientById } from '../../services/clientService';
import { colors } from '../../theme/colors';
import type { UnifiedAgendaItem } from '../../types/agenda';
import {
    buildClientAppointmentMessage,
    buildClientGoogleCalendarUrl,
    buildWhatsAppAppointmentUrl,
} from './agendaFormatters';
import { APPOINTMENT_TYPE_LABELS, LOCATION_SPACE_LABELS } from './agendaLabels';
import { agendaStyles as styles } from './agendaStyles';
import { generateAppointmentDraftWithAi } from '../../services/atelierAiCopilotService';

export interface ClientAppointmentNotifyModalProps {
    visible: boolean;
    item: UnifiedAgendaItem | null;
    initialClientEmail?: string | null;
    initialClientPhone?: string | null;
    onClose: () => void;
}

export const ClientAppointmentNotifyModal: React.FC<ClientAppointmentNotifyModalProps> = ({
    visible,
    item,
    initialClientEmail,
    initialClientPhone,
    onClose,
}) => {
    if (!visible || !item) return null;
    return (
        <Modal visible transparent animationType="fade" onRequestClose={onClose}>
            <ClientAppointmentNotifyContent
                key={item.agenda_item_id}
                item={item}
                initialClientEmail={initialClientEmail}
                initialClientPhone={initialClientPhone}
                onClose={onClose}
            />
        </Modal>
    );
};

const ClientAppointmentNotifyContent: React.FC<{
    item: UnifiedAgendaItem;
    initialClientEmail?: string | null;
    initialClientPhone?: string | null;
    onClose: () => void;
}> = ({ item, initialClientEmail, initialClientPhone, onClose }) => {
    const initialMsg = buildClientAppointmentMessage(item);
    const [subject, setSubject] = useState(initialMsg.subject);
    const [messageText, setMessageText] = useState(initialMsg.body);
    const [clientPhone, setClientPhone] = useState<string>(
        (initialClientPhone || item.client_phone || '').trim()
    );
    const [recipientEmail, setRecipientEmail] = useState<string>(
        (initialClientEmail || '').trim()
    );
    const [includeCalendarInvite, setIncludeCalendarInvite] = useState<boolean>(true);
    const [includeGoogleCalendarInWhatsApp, setIncludeGoogleCalendarInWhatsApp] =
        useState<boolean>(true);
    const [loadingContact, setLoadingContact] = useState<boolean>(Boolean(item.client_id));
    const [sendingEmail, setSendingEmail] = useState<boolean>(false);
    const [aiDraftBusy, setAiDraftBusy] = useState<'confirm' | 'reminder' | 'reschedule' | null>(null);
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
        null
    );

    useEffect(() => {
        if (!item.client_id) {
            return;
        }
        let active = true;
        fetchClientById(item.client_id)
            .then((res) => {
                if (!active || !res.data) return;
                if (res.data.phone) {
                    setClientPhone(res.data.phone);
                }
                if (res.data.email) {
                    setRecipientEmail((prev) => (prev.trim() ? prev : res.data!.email || ''));
                }
            })
            .finally(() => {
                if (active) setLoadingContact(false);
            });
        return () => {
            active = false;
        };
    }, [item.client_id]);

    const googleCalendarUrl = useMemo(() => buildClientGoogleCalendarUrl(item), [item]);

    const shareableMessageText = useMemo(() => {
        if (!includeGoogleCalendarInWhatsApp) return messageText;
        return `${messageText.trim()}\n\n📅 Agregar a Google Calendar:\n${googleCalendarUrl}`;
    }, [googleCalendarUrl, includeGoogleCalendarInWhatsApp, messageText]);

    const whatsappUrl = buildWhatsAppAppointmentUrl(clientPhone, shareableMessageText);

    const handleOpenWhatsApp = () => {
        if (!whatsappUrl) {
            setFeedback({
                type: 'error',
                text: 'Esta clienta no tiene teléfono válido registrado para WhatsApp.',
            });
            return;
        }
        setFeedback(null);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
        } else {
            void Linking.openURL(whatsappUrl);
        }
    };

    const handleSendEmail = async () => {
        const cleanEmail = recipientEmail.trim().toLowerCase();
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            setFeedback({
                type: 'error',
                text: 'Ingresa un correo electrónico válido para la clienta antes de enviar.',
            });
            return;
        }
        if (!subject.trim()) {
            setFeedback({
                type: 'error',
                text: 'El asunto del correo no puede estar vacío.',
            });
            return;
        }
        if (!messageText.trim()) {
            setFeedback({
                type: 'error',
                text: 'El mensaje para la clienta no puede estar vacío.',
            });
            return;
        }

        const typeLabel = APPOINTMENT_TYPE_LABELS[item.appointment_type] || 'Cita de Atelier';
        const spaceLabel =
            item.location_label_override ||
            LOCATION_SPACE_LABELS[item.location_space] ||
            'Atelier By Katherine Carroll';
        const locationDisplay =
            item.location_space === 'virtual'
                ? 'Videollamada · Atelier By Katherine Carroll'
                : `${spaceLabel} · Atelier By Katherine Carroll`;

        setSendingEmail(true);
        setFeedback(null);

        const res = await sendAgendaReminderEmail({
            recipient_email: cleanEmail,
            client_name: item.client_name || 'Estimada Clienta',
            subject: subject.trim(),
            message_body: messageText.trim(),
            appointment_title: item.title,
            appointment_type_label: typeLabel,
            creation_name: item.creation_name || null,
            bogota_date: item.bogota_date,
            bogota_start_time: item.bogota_start_time,
            bogota_end_time: item.bogota_end_time,
            location_display: locationDisplay,
            include_calendar_invite: includeCalendarInvite,
            agenda_item_id: item.agenda_item_id,
        });

        setSendingEmail(false);

        if (!res.success) {
            setFeedback({
                type: 'error',
                text: res.error || 'No fue posible enviar el recordatorio por correo.',
            });
            return;
        }

        setFeedback({
            type: 'success',
            text:
                res.message ||
                (includeCalendarInvite
                    ? `✓ Correo enviado a ${cleanEmail} con invitación de calendario (.ics).`
                    : `✓ Correo enviado a ${cleanEmail}.`),
        });
    };

    const handleCopy = async () => {
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
            try {
                await navigator.clipboard.writeText(shareableMessageText);
                setFeedback({
                    type: 'success',
                    text: '✓ Recordatorio copiado al portapapeles.',
                });
                return;
            } catch {
                // Fallback abajo
            }
        }
        setFeedback({
            type: 'error',
            text: 'Selecciona y copia el texto del mensaje arriba.',
        });
    };

    return (
        <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
                <View style={styles.modalHeader}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.eyebrow}>COMUNICACIÓN OPCIONAL CON CLIENTA</Text>
                        <Text style={styles.modalTitle}>Enviar Recordatorio de Cita</Text>
                    </View>
                    <TouchableOpacity onPress={onClose} style={styles.actionBtn} disabled={sendingEmail}>
                        <Text style={styles.actionBtnText}>✕ Cerrar</Text>
                    </TouchableOpacity>
                </View>

                <ScrollView contentContainerStyle={styles.modalBody}>
                    <View style={styles.cardNotesBox}>
                        <Text style={[styles.cardNotesText, { fontWeight: '700' }]}>
                            👤 {item.client_name || 'Clienta'}
                        </Text>
                        {loadingContact ? (
                            <ActivityIndicator
                                size="small"
                                color={colors.champagneGold}
                                style={{ alignSelf: 'flex-start', marginTop: 4 }}
                            />
                        ) : (
                            <Text style={styles.cardMetaText}>
                                Teléfono WhatsApp: {clientPhone || 'Sin registrar'} · Fecha:{' '}
                                {item.bogota_date} ({item.bogota_start_time} – {item.bogota_end_time} BOG)
                            </Text>
                        )}
                    </View>

                    <View>
                        <Text style={styles.fieldLabel}>Correo destinatario de la clienta</Text>
                        <TextInput
                            value={recipientEmail}
                            onChangeText={setRecipientEmail}
                            placeholder="clienta@correo.com"
                            autoCapitalize="none"
                            keyboardType="email-address"
                            style={styles.input}
                        />
                    </View>

                    <View>
                        <Text style={styles.fieldLabel}>Asunto (para Correo)</Text>
                        <TextInput
                            value={subject}
                            onChangeText={setSubject}
                            style={styles.input}
                        />
                    </View>

                    <View>
                        <Text style={styles.fieldLabel}>
                            Mensaje para la clienta (editable · sin notas internas)
                        </Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                            {(
                                [
                                    ['confirm', '✨ Redactar confirmación'],
                                    ['reminder', '✨ Recordatorio amable'],
                                    ['reschedule', '✨ Reprogramar'],
                                ] as const
                            ).map(([toneKey, toneLabel]) => (
                                <TouchableOpacity
                                    key={toneKey}
                                    style={{
                                        backgroundColor: '#171411',
                                        borderWidth: 1,
                                        borderColor: '#C8A870',
                                        borderRadius: 999,
                                        paddingHorizontal: 10,
                                        paddingVertical: 5,
                                        opacity: aiDraftBusy ? 0.6 : 1,
                                    }}
                                    disabled={aiDraftBusy !== null}
                                    onPress={async () => {
                                        setAiDraftBusy(toneKey);
                                        setFeedback(null);
                                        const res = await generateAppointmentDraftWithAi({
                                            tone: toneKey,
                                            details: {
                                                appointmentType:
                                                    APPOINTMENT_TYPE_LABELS[item.appointment_type] ||
                                                    item.appointment_type,
                                                date: item.bogota_date,
                                                time: `${item.bogota_start_time} - ${item.bogota_end_time} (hora Colombia)`,
                                                space:
                                                    LOCATION_SPACE_LABELS[item.location_space] ||
                                                    item.location_space,
                                                garmentDisplay:
                                                    item.creation_name || 'tu pieza en el Atelier',
                                            },
                                        });
                                        setAiDraftBusy(null);
                                        if (!res.ok || !res.data) {
                                            setFeedback({
                                                type: 'error',
                                                text: res.error || 'No se pudo generar el borrador con Gemini.',
                                            });
                                            return;
                                        }
                                        if (res.data.subject) setSubject(res.data.subject);
                                        if (res.data.body) setMessageText(res.data.body);
                                        setFeedback({
                                            type: 'success',
                                            text: '✦ Borrador generado con Gemini. Revísalo antes de enviar.',
                                        });
                                    }}
                                >
                                    <Text style={{ color: '#F3DFB6', fontSize: 11, fontWeight: '700' }}>
                                        {aiDraftBusy === toneKey ? 'Redactando...' : toneLabel}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TextInput
                            value={messageText}
                            onChangeText={setMessageText}
                            multiline
                            style={[styles.input, { minHeight: 150, textAlignVertical: 'top' }]}
                        />
                    </View>

                    <View style={{ gap: 8 }}>
                        <TouchableOpacity
                            onPress={() => setIncludeCalendarInvite((prev) => !prev)}
                            activeOpacity={0.85}
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 10,
                                padding: 10,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: includeCalendarInvite ? colors.champagneGold : colors.sand,
                                backgroundColor: includeCalendarInvite ? '#FBF7EF' : colors.ivoryWarm,
                            }}
                        >
                            <View
                                style={{
                                    width: 20,
                                    height: 20,
                                    borderRadius: 5,
                                    borderWidth: 1.5,
                                    borderColor: includeCalendarInvite ? colors.atelierBlack : colors.textSecondary,
                                    backgroundColor: includeCalendarInvite ? colors.atelierBlack : 'transparent',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                {includeCalendarInvite ? (
                                    <Text style={{ color: '#F8F2E9', fontSize: 12, fontWeight: '700' }}>✓</Text>
                                ) : null}
                            </View>
                            <Text style={[styles.cardMetaText, { flex: 1, color: colors.atelierBlack }]}>
                                Incluir invitación de calendario en el correo (.ics adjunto + botón Google Calendar)
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => setIncludeGoogleCalendarInWhatsApp((prev) => !prev)}
                            activeOpacity={0.85}
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 10,
                                padding: 10,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: includeGoogleCalendarInWhatsApp ? colors.champagneGold : colors.sand,
                                backgroundColor: includeGoogleCalendarInWhatsApp ? '#FBF7EF' : colors.ivoryWarm,
                            }}
                        >
                            <View
                                style={{
                                    width: 20,
                                    height: 20,
                                    borderRadius: 5,
                                    borderWidth: 1.5,
                                    borderColor: includeGoogleCalendarInWhatsApp
                                        ? colors.atelierBlack
                                        : colors.textSecondary,
                                    backgroundColor: includeGoogleCalendarInWhatsApp
                                        ? colors.atelierBlack
                                        : 'transparent',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                {includeGoogleCalendarInWhatsApp ? (
                                    <Text style={{ color: '#F8F2E9', fontSize: 12, fontWeight: '700' }}>✓</Text>
                                ) : null}
                            </View>
                            <Text style={[styles.cardMetaText, { flex: 1, color: colors.atelierBlack }]}>
                                Incluir enlace directo de Google Calendar al enviar por WhatsApp o copiar
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {feedback ? (
                        <View style={feedback.type === 'error' ? styles.bannerError : styles.bannerSuccess}>
                            <Text
                                style={[
                                    feedback.type === 'error'
                                        ? styles.bannerTextError
                                        : styles.bannerTextSuccess,
                                    { flex: 1 },
                                ]}
                            >
                                {feedback.text}
                            </Text>
                        </View>
                    ) : null}
                </ScrollView>

                <View style={[styles.modalFooter, styles.modalFooterButtons, { justifyContent: 'space-between' }]}>
                    <TouchableOpacity
                        onPress={() => void handleCopy()}
                        style={styles.actionBtn}
                        activeOpacity={0.85}
                        disabled={sendingEmail}
                    >
                        <Text style={styles.actionBtnText}>📋 Copiar texto</Text>
                    </TouchableOpacity>

                    <View style={styles.modalFooterButtons}>
                        <TouchableOpacity
                            onPress={() => void handleSendEmail()}
                            style={[
                                styles.primaryActionBtn,
                                sendingEmail && { opacity: 0.65 },
                            ]}
                            activeOpacity={0.85}
                            disabled={sendingEmail}
                        >
                            <Text style={styles.primaryActionBtnText}>
                                {sendingEmail ? 'Enviando correo...' : '✉ Enviar por Correo'}
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={handleOpenWhatsApp}
                            style={[
                                styles.primaryActionBtn,
                                { backgroundColor: '#256D43', borderColor: '#256D43' },
                                (!whatsappUrl || sendingEmail) && { opacity: 0.55 },
                            ]}
                            activeOpacity={0.88}
                            disabled={sendingEmail}
                        >
                            <Text style={styles.primaryActionBtnText}>💬 Enviar por WhatsApp</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </View>
    );
};
