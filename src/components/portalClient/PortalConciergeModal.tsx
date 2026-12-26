// ==============================================================================
// ATELIER DIGITAL — MODAL CONCIERGE PERSONALIZADO (M09 2.0)
// Archivo: src/components/portalClient/PortalConciergeModal.tsx
// ==============================================================================

import React, { useState } from 'react';
import {
    Linking,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useAtelierSettings } from '../../context/AtelierSettingsContext';
import { typography } from '../../theme/typography';
import { PortalSalonIcon } from './PortalSalonIcons';

export interface PortalConciergeModalProps {
    visible: boolean;
    onClose: () => void;
    onOpenNotes?: () => void;
}

export function resolveAtelierWhatsAppUrl(
    whatsappNumber?: string | null,
    contactPhone?: string | null,
): string | null {
    const rawPhone = (whatsappNumber || contactPhone || '').trim();
    const digits = rawPhone.replace(/[^\d]/g, '');
    if (digits.length < 7) return null;
    const msg = encodeURIComponent(
        'Hola Atelier By Katherine Carroll, te escribo desde mi Salón Privado.',
    );
    return `https://wa.me/${digits}?text=${msg}`;
}

export function openExternalSafely(url: string) {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.open === 'function') {
        window.open(url, '_blank', 'noopener,noreferrer');
        return;
    }
    void Linking.openURL(url);
}

function normalizeInstagramUrl(handle?: string | null): string | null {
    const clean = (handle || '').trim().replace(/^@+/, '');
    if (!clean) return null;
    return `https://instagram.com/${encodeURIComponent(clean)}`;
}

export const PortalConciergeModal: React.FC<PortalConciergeModalProps> = ({
    visible,
    onClose,
    onOpenNotes,
}) => {
    const { publicSettings } = useAtelierSettings();
    const [copiedEmail, setCopiedEmail] = useState(false);

    const handleClose = () => {
        setCopiedEmail(false);
        onClose();
    };

    const waUrl = resolveAtelierWhatsAppUrl(
        publicSettings.whatsapp_number,
        publicSettings.contact_phone,
    );
    const displayPhone = (publicSettings.whatsapp_number || publicSettings.contact_phone || '').trim();
    const email = (publicSettings.contact_email || 'notificaciones@bykatherinecarroll.com').trim();
    const igHandle = (publicSettings.instagram_handle || '').trim();
    const igUrl = normalizeInstagramUrl(igHandle);
    const directorName = (publicSettings.creative_director_name || 'Katherine Carroll').trim();
    const cityCountry = [publicSettings.city, publicSettings.country].filter(Boolean).join(', ');

    const handleCopyEmail = async () => {
        try {
            if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                await navigator.clipboard.writeText(email);
                setCopiedEmail(true);
            } else {
                void Linking.openURL(`mailto:${email}?subject=Consulta%20Sal%C3%B3n%20Privado`);
            }
        } catch {
            void Linking.openURL(`mailto:${email}?subject=Consulta%20Sal%C3%B3n%20Privado`);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
            <View style={styles.backdrop}>
                <Pressable style={styles.backdropDismissArea} onPress={handleClose} />

                <View style={styles.modalShell}>
                    <ScrollView showsVerticalScrollIndicator={false}>
                        <View style={styles.headerBlock}>
                            <View style={styles.headerTopRow}>
                                <View style={styles.eyebrowPill}>
                                    <PortalSalonIcon
                                        name="concierge"
                                        size={13}
                                        color="#DFBD83"
                                        fillAccent="transparent"
                                    />
                                    <Text style={styles.eyebrowText}>CONCIERGE PRIVADO</Text>
                                </View>
                                <TouchableOpacity
                                    style={styles.closeBtn}
                                    onPress={handleClose}
                                    activeOpacity={0.8}
                                    accessibilityLabel="Cerrar ventana de Concierge"
                                >
                                    <Text style={styles.closeBtnText}>✕</Text>
                                </TouchableOpacity>
                            </View>

                            <Text style={styles.modalTitle}>
                                Atención Preferencial · {directorName}
                            </Text>
                            <Text style={styles.modalSubtitle}>
                                Coordina citas de prueba, resuelve dudas sobre telas o solicita atención directa con nuestro equipo{cityCountry ? ` en ${cityCountry}` : ''}.
                            </Text>
                        </View>

                        <View style={styles.bodyBlock}>
                            {waUrl ? (
                                <TouchableOpacity
                                    style={styles.whatsappCard}
                                    onPress={() => openExternalSafely(waUrl)}
                                    activeOpacity={0.86}
                                >
                                    <View style={styles.channelLeft}>
                                        <View style={styles.waIconBox}>
                                            <PortalSalonIcon
                                                name="whatsapp"
                                                size={18}
                                                color="#171411"
                                                fillAccent="transparent"
                                            />
                                        </View>
                                        <View style={styles.channelTextCol}>
                                            <Text style={styles.waTitle}>Escribir por WhatsApp Atelier</Text>
                                            <Text style={styles.waSub}>
                                                {displayPhone ? `Línea directa ${displayPhone}` : 'Respuesta prioritaria del taller'}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={styles.waArrow}>Abrir ↗</Text>
                                </TouchableOpacity>
                            ) : null}

                            <View style={styles.infoCard}>
                                <View style={styles.infoRow}>
                                    <View style={styles.goldIconBox}>
                                        <PortalSalonIcon
                                            name="mail"
                                            size={16}
                                            color="#8A6A4A"
                                            fillAccent="transparent"
                                        />
                                    </View>
                                    <View style={styles.channelTextCol}>
                                        <Text style={styles.infoLabel}>CORREO DIRECTO DEL ATELIER</Text>
                                        <Text style={styles.infoValue} selectable>
                                            {email}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.cardActionsRow}>
                                    <TouchableOpacity
                                        style={styles.secondaryActionBtn}
                                        onPress={() =>
                                            void Linking.openURL(
                                                `mailto:${email}?subject=Consulta%20Sal%C3%B3n%20Privado`,
                                            )
                                        }
                                        activeOpacity={0.82}
                                    >
                                        <Text style={styles.secondaryActionText}>Abrir Correo</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[
                                            styles.primaryOutlineBtn,
                                            copiedEmail && styles.copiedBtn,
                                        ]}
                                        onPress={() => void handleCopyEmail()}
                                        activeOpacity={0.82}
                                    >
                                        <Text
                                            style={[
                                                styles.primaryOutlineText,
                                                copiedEmail && styles.copiedBtnText,
                                            ]}
                                        >
                                            {copiedEmail ? '✓ Correo Copiado' : 'Copiar Correo'}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {igUrl ? (
                                <TouchableOpacity
                                    style={styles.infoCard}
                                    onPress={() => openExternalSafely(igUrl)}
                                    activeOpacity={0.84}
                                >
                                    <View style={styles.channelRowSpread}>
                                        <View style={styles.infoRow}>
                                            <View style={styles.goldIconBox}>
                                                <PortalSalonIcon
                                                    name="spark"
                                                    size={16}
                                                    color="#8A6A4A"
                                                    fillAccent="transparent"
                                                />
                                            </View>
                                            <View style={styles.channelTextCol}>
                                                <Text style={styles.infoLabel}>INSTAGRAM ATELIER</Text>
                                                <Text style={styles.infoValue}>
                                                    @{igHandle.replace(/^@+/, '')}
                                                </Text>
                                            </View>
                                        </View>
                                        <Text style={styles.inlineLink}>Visitar ↗</Text>
                                    </View>
                                </TouchableOpacity>
                            ) : null}

                            {onOpenNotes ? (
                                <TouchableOpacity
                                    style={styles.notesShortcutBtn}
                                    onPress={() => {
                                        handleClose();
                                        onOpenNotes();
                                    }}
                                    activeOpacity={0.85}
                                >
                                    <PortalSalonIcon
                                        name="message"
                                        size={15}
                                        color="#171411"
                                        fillAccent="transparent"
                                    />
                                    <Text style={styles.notesShortcutText}>
                                        Enviar observación dentro de mi pieza →
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.72)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 18,
    },
    backdropDismissArea: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
    },
    modalShell: {
        width: '100%',
        maxWidth: 480,
        maxHeight: '90%',
        backgroundColor: '#F8F2E9',
        borderRadius: 20,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.45)',
    },
    headerBlock: {
        backgroundColor: '#171411',
        padding: 20,
        gap: 8,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(223, 189, 131, 0.28)',
    },
    headerTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    eyebrowPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(223, 189, 131, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.36)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    eyebrowText: {
        color: '#DFBD83',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.1,
        fontFamily: typography.sans,
    },
    closeBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: 'rgba(248, 242, 233, 0.1)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeBtnText: {
        color: '#F8F2E9',
        fontSize: 14,
        fontWeight: '600',
    },
    modalTitle: {
        color: '#F8F2E9',
        fontFamily: typography.serif,
        fontSize: 21,
        fontWeight: '700',
        marginTop: 2,
    },
    modalSubtitle: {
        color: '#C9BFB3',
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: typography.sans,
    },
    bodyBlock: {
        padding: 18,
        gap: 12,
    },
    whatsappCard: {
        backgroundColor: '#DFBD83',
        borderRadius: 14,
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    channelLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    waIconBox: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: 'rgba(23, 20, 17, 0.12)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    channelTextCol: {
        flex: 1,
        gap: 2,
    },
    waTitle: {
        color: '#171411',
        fontSize: 13.5,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    waSub: {
        color: '#3F342A',
        fontSize: 11.5,
        fontFamily: typography.sans,
    },
    waArrow: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    infoCard: {
        backgroundColor: '#FBF7F1',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        gap: 12,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    channelRowSpread: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    goldIconBox: {
        width: 36,
        height: 36,
        borderRadius: 11,
        backgroundColor: '#EFE4D3',
        alignItems: 'center',
        justifyContent: 'center',
    },
    infoLabel: {
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: '#8A6A4A',
        fontFamily: typography.sans,
    },
    infoValue: {
        fontSize: 13.5,
        fontWeight: '600',
        color: '#171411',
        fontFamily: typography.sans,
    },
    cardActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    secondaryActionBtn: {
        flex: 1,
        minWidth: 120,
        backgroundColor: '#171411',
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        alignItems: 'center',
    },
    secondaryActionText: {
        color: '#DFBD83',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    primaryOutlineBtn: {
        flex: 1,
        minWidth: 120,
        backgroundColor: '#EFE4D3',
        borderWidth: 1,
        borderColor: '#D6C3A9',
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        alignItems: 'center',
    },
    primaryOutlineText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    copiedBtn: {
        backgroundColor: '#E8F5E9',
        borderColor: '#5B7562',
    },
    copiedBtnText: {
        color: '#2E5939',
    },
    inlineLink: {
        color: '#8A6A4A',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    notesShortcutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 12,
        backgroundColor: '#EFE4D3',
        borderWidth: 1,
        borderColor: '#D2B483',
    },
    notesShortcutText: {
        color: '#171411',
        fontSize: 12.5,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
});
