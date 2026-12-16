// ==============================================================================
// ATELIER DIGITAL — MÓDULO 06: ACTA OFICIAL A4 DE CEREMONIAL DE ENTREGA
// Archivo: src/components/fitting/PrintableDeliveryCertificateModal.tsx
// ==============================================================================

import React, { useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Creation } from '../../types/creation';
import { FittingSession } from '../../types/fitting';
import { useAtelierSettings } from '../../context/AtelierSettingsContext';
import {
    formatAtelierDate,
    formatAtelierPublicLocation,
    formatQuoteHeaderTaxId,
} from '../../utils/atelierFormatters';
import { FITTING_ROUND_LABELS } from './fittingLabels';
import {
    buildDeliveryCertificateHtmlA4,
    printEditorialHtmlA4,
} from '../../utils/editorialPrintA4';

export interface PrintableDeliveryCertificateModalProps {
    visible: boolean;
    creation: Creation;
    session: FittingSession | null;
    sendingEmail?: boolean;
    onSendWhatsApp?: (session: FittingSession) => void;
    onSendEmail?: (session: FittingSession) => void;
    onClose: () => void;
}

const DEFAULT_DELIVERY_LABELS: Record<string, string> = {
    calce_general: 'Calce & postura anatómica impecable comprobada en prueba final.',
    ruedo_bastilla: 'Bastilla y largo de ruedo nivelados con el calzado de ocasión.',
    cremallera_botones: 'Cierres, corchetes, botonadura y ojales verificados en postura.',
    limpieza_planchado: 'Planchado sastre de alta costura y limpieza textil completada.',
    empaque_perchas: 'Empaque de autor, percha de madera y porta-trajes de protección.',
    accesorios_entregados: 'Accesorios de autor incluidos (velo, cinturón, estuche o lazo).',
    client_satisfaction_confirmed: 'Satisfacción y conformidad expresa confirmada por la clienta.',
};

export const PrintableDeliveryCertificateModal: React.FC<
    PrintableDeliveryCertificateModalProps
> = ({
    visible,
    creation,
    session,
    sendingEmail = false,
    onSendWhatsApp,
    onSendEmail,
    onClose,
}) => {
    const { settings, publicSettings, logoUrl } = useAtelierSettings();
    const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
    const effectiveLogoUrl = logoUrl && logoUrl !== failedLogoUrl ? logoUrl : null;

    if (!session || !session.delivery_confirmed_at) return null;

    const locationLabel = formatAtelierPublicLocation(
        publicSettings.city,
        publicSettings.country
    );
    const brandMetaLine = locationLabel
        ? `Alta Costura · Sastrería Bespoke · ${locationLabel}`
        : 'Alta Costura · Sastrería Bespoke · Barranquilla, Colombia';
    const taxIdLine = formatQuoteHeaderTaxId(settings?.tax_id);

    const templateMap: Record<string, string> = { ...DEFAULT_DELIVERY_LABELS };
    if (Array.isArray(settings?.delivery_checklist_template)) {
        settings.delivery_checklist_template.forEach((item) => {
            if (item?.key && item?.label) {
                templateMap[item.key] = item.label;
            }
        });
    }

    const checklistObj = (session.delivery_checklist || {}) as Record<string, unknown>;
    const verifiedItems = Object.entries(checklistObj)
        .filter(([k, v]) => v === true && k !== 'notes')
        .map(([k]) => ({
            key: k,
            label: templateMap[k] || k,
        }));

    const roundLabel = FITTING_ROUND_LABELS[session.round_type] || session.round_type;
    const clientName = creation.client?.full_name || 'Clienta Titular';
    const deliveredDate = formatAtelierDate(session.delivery_confirmed_at, publicSettings);
    const authorizedBy =
        session.delivery_confirmed_by_name ||
        publicSettings.creative_director_name ||
        'Katherine Carroll';

    const handlePrint = () => {
        if (Platform.OS !== 'web') return;
        const html = buildDeliveryCertificateHtmlA4({
            logoUrl: effectiveLogoUrl,
            commercialName: publicSettings.commercial_name,
            brandMetaLine,
            taxIdLine,
            deliveredDate,
            roundLabel,
            clientName,
            clientContact:
                creation.client?.email || creation.client?.phone || 'Encargo Privado de Atelier',
            creationName: creation.name,
            authorizedBy,
            directorTitle:
                publicSettings.creative_director_title || 'Directora Creativa · Diseñadora',
            verifiedItems,
            deliveryNotes: session.delivery_notes,
        });
        printEditorialHtmlA4(html, `Acta Entrega - ${creation.name}`);
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={certStyles.overlay}>
                <View style={certStyles.windowContainer}>
                    {/* Barra de herramientas superior */}
                    <View style={certStyles.toolbar}>
                        <View>
                            <Text style={certStyles.toolbarTitle}>
                                Acta Oficial de Entrega Ceremonial
                            </Text>
                            <Text style={certStyles.toolbarSub}>
                                Formato editorial A4 · {creation.name} · Inmutable
                            </Text>
                        </View>
                        <View style={certStyles.toolbarActions}>
                            {onSendWhatsApp && (
                                <TouchableOpacity
                                    style={certStyles.waBtn}
                                    onPress={() => onSendWhatsApp(session)}
                                    activeOpacity={0.85}
                                >
                                    <Text style={certStyles.waBtnText}>💬 WhatsApp</Text>
                                </TouchableOpacity>
                            )}
                            {onSendEmail && (
                                <TouchableOpacity
                                    style={certStyles.emailBtn}
                                    onPress={() => onSendEmail(session)}
                                    disabled={sendingEmail}
                                    activeOpacity={0.85}
                                >
                                    {sendingEmail ? (
                                        <ActivityIndicator size="small" color="#F5E7CE" />
                                    ) : (
                                        <Text style={certStyles.emailBtnText}>✉️ Correo</Text>
                                    )}
                                </TouchableOpacity>
                            )}
                            <TouchableOpacity
                                style={certStyles.printBtn}
                                onPress={handlePrint}
                                activeOpacity={0.85}
                            >
                                <Text style={certStyles.printBtnText}>🖨 Imprimir / PDF</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={certStyles.closeBtn}
                                onPress={onClose}
                                activeOpacity={0.85}
                            >
                                <Text style={certStyles.closeBtnText}>✕ Cerrar</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Hoja A4 Editorial */}
                    <ScrollView contentContainerStyle={certStyles.sheetScroll}>
                        <View style={certStyles.a4Sheet}>
                            <View style={certStyles.header}>
                                <View style={{ flex: 1 }}>
                                    {effectiveLogoUrl ? (
                                        <Image
                                            source={{ uri: effectiveLogoUrl }}
                                            onError={() => {
                                                if (logoUrl) setFailedLogoUrl(logoUrl);
                                            }}
                                            style={certStyles.brandLogo}
                                            resizeMode="contain"
                                        />
                                    ) : null}
                                    <Text style={certStyles.brandTitle}>ATELIER DE AUTOR</Text>
                                    <Text style={certStyles.brandSubTitle}>
                                        {publicSettings.commercial_name.toUpperCase()}
                                    </Text>
                                    <Text style={certStyles.brandMeta}>{brandMetaLine}</Text>
                                    {taxIdLine ? (
                                        <Text style={certStyles.brandNit}>{taxIdLine}</Text>
                                    ) : null}
                                </View>
                                <View style={certStyles.codeBox}>
                                    <Text style={certStyles.codeLabel}>ACTA CEREMONIAL</Text>
                                    <Text style={certStyles.codeValue}>ENTREGA FINAL</Text>
                                    <Text style={certStyles.dateText}>Fecha: {deliveredDate}</Text>
                                    <Text style={certStyles.dateText}>Ronda: {roundLabel}</Text>
                                </View>
                            </View>

                            <View style={certStyles.goldDivider} />

                            <View style={certStyles.infoGrid}>
                                <View style={certStyles.infoCol}>
                                    <Text style={certStyles.infoColTitle}>CLIENTA / TITULAR</Text>
                                    <Text style={certStyles.infoClientName}>{clientName}</Text>
                                    <Text style={certStyles.infoDetailText}>
                                        {creation.client?.email || creation.client?.phone || 'Encargo Privado de Atelier'}
                                    </Text>
                                </View>
                                <View style={certStyles.infoCol}>
                                    <Text style={certStyles.infoColTitle}>PIEZA ENTREGADA</Text>
                                    <Text style={certStyles.infoCreationName}>{creation.name}</Text>
                                    <Text style={certStyles.infoDetailText}>
                                        Autorizado por: {authorizedBy}
                                    </Text>
                                </View>
                            </View>

                            {/* Checklist Verificado */}
                            <View style={certStyles.tableContainer}>
                                <View style={certStyles.tableHeader}>
                                    <Text style={certStyles.thText}>
                                        PUNTOS DE VERIFICACIÓN DE ENTREGA Y CALCE CONFORME
                                    </Text>
                                </View>
                                {verifiedItems.length > 0 ? (
                                    verifiedItems.map((item) => (
                                        <View key={item.key} style={certStyles.checkRow}>
                                            <Text style={certStyles.checkMark}>✓</Text>
                                            <Text style={certStyles.checkLabel}>{item.label}</Text>
                                        </View>
                                    ))
                                ) : (
                                    <View style={certStyles.checkRow}>
                                        <Text style={certStyles.checkMark}>✓</Text>
                                        <Text style={certStyles.checkLabel}>
                                            Prenda verificada en calce, acabados y empaque, entregada a entera satisfacción.
                                        </Text>
                                    </View>
                                )}
                            </View>

                            {session.delivery_notes ? (
                                <View style={certStyles.notesBox}>
                                    <Text style={certStyles.notesTitle}>
                                        OBSERVACIONES DEL CEREMONIAL DE ENTREGA
                                    </Text>
                                    <Text style={certStyles.notesContent}>
                                        {session.delivery_notes}
                                    </Text>
                                </View>
                            ) : null}

                            <View style={certStyles.sealBox}>
                                <Text style={certStyles.sealTitle}>
                                    👑 SELLO INMUTABLE DE ENTREGA A SATISFACCIÓN
                                </Text>
                                <Text style={certStyles.sealSub}>
                                    Con la firma de esta acta se certifica que la clienta ha probado y recibido su prenda conforme en terminaciones, silueta y aplomo.
                                </Text>
                            </View>

                            {/* Firmas */}
                            <View style={certStyles.signaturesRow}>
                                <View style={certStyles.signatureCol}>
                                    <View style={certStyles.signatureLine} />
                                    <Text style={certStyles.signatureName}>{authorizedBy}</Text>
                                    <Text style={certStyles.signatureRole}>
                                        {publicSettings.creative_director_title ||
                                            'Directora Creativa · Diseñadora'}
                                    </Text>
                                </View>
                                <View style={certStyles.signatureCol}>
                                    <View style={certStyles.signatureLine} />
                                    <Text style={certStyles.signatureName}>{clientName}</Text>
                                    <Text style={certStyles.signatureRole}>
                                        Recibido a Entera Satisfacción
                                    </Text>
                                </View>
                            </View>

                            <Text style={certStyles.footerNote}>
                                {publicSettings.commercial_name} · Acta oficial generada mediante Atelier Digital App
                            </Text>
                        </View>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
};

const certStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(18, 15, 12, 0.85)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    windowContainer: {
        width: '100%',
        maxWidth: 880,
        maxHeight: '94%',
        backgroundColor: '#F3EEE6',
        borderRadius: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#C5A880',
    },
    toolbar: {
        backgroundColor: '#161310',
        paddingHorizontal: 18,
        paddingVertical: 14,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(197, 168, 128, 0.35)',
    },
    toolbarTitle: {
        color: '#FAF6F0',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'serif',
    },
    toolbarSub: {
        color: '#C5A880',
        fontSize: 11,
        marginTop: 2,
    },
    toolbarActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    waBtn: {
        backgroundColor: '#1F6A3B',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 6,
    },
    waBtnText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '700',
    },
    emailBtn: {
        backgroundColor: '#2A241E',
        borderWidth: 1,
        borderColor: '#C5A880',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 6,
    },
    emailBtnText: {
        color: '#F5E7CE',
        fontSize: 12,
        fontWeight: '700',
    },
    printBtn: {
        backgroundColor: '#C5A880',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 6,
    },
    printBtnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
    },
    closeBtn: {
        backgroundColor: '#2B251F',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 6,
    },
    closeBtnText: {
        color: '#FAF6F0',
        fontSize: 12,
        fontWeight: '600',
    },
    sheetScroll: {
        padding: 20,
        alignItems: 'center',
    },
    a4Sheet: {
        width: '100%',
        maxWidth: 740,
        backgroundColor: '#FFFFFF',
        padding: 36,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: '#E6D9C8',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 16,
    },
    brandLogo: {
        width: 110,
        height: 44,
        marginBottom: 8,
    },
    brandTitle: {
        fontFamily: 'serif',
        fontSize: 22,
        fontWeight: '700',
        color: '#171411',
        letterSpacing: 1.5,
    },
    brandSubTitle: {
        fontSize: 11,
        fontWeight: '700',
        color: '#A78350',
        letterSpacing: 1.2,
        marginTop: 2,
    },
    brandMeta: {
        fontSize: 11,
        color: '#766B62',
        marginTop: 4,
    },
    brandNit: {
        fontSize: 10,
        color: '#8A7E72',
        marginTop: 2,
    },
    codeBox: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 8,
        padding: 12,
        alignItems: 'flex-end',
        minWidth: 190,
    },
    codeLabel: {
        fontSize: 9,
        fontWeight: '700',
        color: '#8A6A4A',
        letterSpacing: 1,
    },
    codeValue: {
        fontFamily: 'serif',
        fontSize: 17,
        fontWeight: '700',
        color: '#171411',
        marginTop: 2,
        marginBottom: 4,
    },
    dateText: {
        fontSize: 11,
        color: '#5C5248',
        marginTop: 1,
    },
    goldDivider: {
        height: 2,
        backgroundColor: '#C5A880',
        marginVertical: 20,
    },
    infoGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 14,
        marginBottom: 20,
    },
    infoCol: {
        flex: 1,
        minWidth: 230,
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#ECE4D8',
        borderRadius: 8,
        padding: 12,
    },
    infoColTitle: {
        fontSize: 10,
        fontWeight: '700',
        color: '#8A6A4A',
        letterSpacing: 0.8,
        marginBottom: 4,
    },
    infoClientName: {
        fontFamily: 'serif',
        fontSize: 15,
        fontWeight: '700',
        color: '#171411',
    },
    infoCreationName: {
        fontFamily: 'serif',
        fontSize: 15,
        fontWeight: '700',
        color: '#171411',
    },
    infoDetailText: {
        fontSize: 11,
        color: '#6E6256',
        marginTop: 3,
    },
    tableContainer: {
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 8,
        overflow: 'hidden',
        marginBottom: 18,
    },
    tableHeader: {
        backgroundColor: '#FAF7F2',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#E6D9C8',
    },
    thText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#6E5A3E',
        letterSpacing: 0.8,
    },
    checkRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F3EDE3',
    },
    checkMark: {
        fontSize: 13,
        fontWeight: '700',
        color: '#2E6F40',
    },
    checkLabel: {
        flex: 1,
        fontSize: 12,
        color: '#2D2620',
        lineHeight: 18,
    },
    notesBox: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 8,
        padding: 12,
        marginBottom: 16,
    },
    notesTitle: {
        fontSize: 10,
        fontWeight: '700',
        color: '#8A6A4A',
        letterSpacing: 0.8,
        marginBottom: 4,
    },
    notesContent: {
        fontSize: 12,
        color: '#4A4036',
        lineHeight: 18,
    },
    sealBox: {
        backgroundColor: '#161310',
        borderRadius: 8,
        padding: 14,
        marginBottom: 28,
        borderWidth: 1,
        borderColor: '#C5A880',
    },
    sealTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#E5C99B',
        letterSpacing: 0.5,
        marginBottom: 4,
    },
    sealSub: {
        fontSize: 11,
        color: '#D9CFC1',
        lineHeight: 16,
    },
    signaturesRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 32,
        marginTop: 12,
        marginBottom: 22,
    },
    signatureCol: {
        flex: 1,
        alignItems: 'center',
    },
    signatureLine: {
        width: '100%',
        height: 1,
        backgroundColor: '#171411',
        marginBottom: 6,
    },
    signatureName: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
    },
    signatureRole: {
        fontSize: 10,
        color: '#766B62',
        marginTop: 2,
    },
    footerNote: {
        textAlign: 'center',
        fontSize: 10,
        color: '#9A8E80',
        borderTopWidth: 1,
        borderTopColor: '#EFECE6',
        paddingTop: 12,
    },
});
