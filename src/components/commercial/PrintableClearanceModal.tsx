// ==============================================================================
// ATELIER DIGITAL — COMPONENTE: CERTIFICADO DE PAZ Y SALVO (M07)
// Archivo: src/components/commercial/PrintableClearanceModal.tsx
// ==============================================================================
// Documento editorial A4 para impresión/PDF de la diseñadora y envío seguro
// a la clienta (WhatsApp / Correo) con datos exclusivamente de sus pagos.
// CERO exposición de egresos de taller, proveedores o margen de ganancia.
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    Image,
    Linking,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Creation } from '../../types/creation';
import {
    CommercialQuote,
    FinancialMovement,
    FinancialStateSummary,
} from '../../types/commercial';
import { useAtelierSettings } from '../../context/AtelierSettingsContext';
import {
    formatAtelierCurrency,
    formatAtelierDate,
    formatAtelierPublicLocation,
    formatQuoteHeaderTaxId,
} from '../../utils/atelierFormatters';
import {
    buildClearanceCertificateHtmlA4,
    printEditorialHtmlA4,
} from '../../utils/editorialPrintA4';

export interface PrintableClearanceModalProps {
    visible: boolean;
    creation: Creation;
    summary: FinancialStateSummary | null;
    activeQuote: CommercialQuote | null;
    movements: FinancialMovement[];
    onClose: () => void;
}

const MOVEMENT_TYPE_LABELS: Record<string, string> = {
    advance: 'Anticipo Inicial (50%)',
    installment: 'Abono Parcial',
    final_payment: 'Liquidación / Pago Final',
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
    transfer: 'Transferencia Bancaria',
    wompi: 'Pasarela Wompi',
    bold: 'Datáfono Bold',
    cash: 'Efectivo Atelier',
    card: 'Tarjeta Crédito/Débito',
    other: 'Otro Medio',
};

function sanitizePhoneForWhatsApp(phone?: string | null): string {
    if (!phone) return '';
    const digits = phone.replace(/[^\d]/g, '');
    if (!digits) return '';
    if (digits.length === 10 && digits.startsWith('3')) {
        return `57${digits}`;
    }
    return digits;
}

export const PrintableClearanceModal: React.FC<PrintableClearanceModalProps> = ({
    visible,
    creation,
    summary,
    activeQuote,
    movements,
    onClose,
}) => {
    const { settings, publicSettings, logoUrl } = useAtelierSettings();
    const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
    const [inlineNotice, setInlineNotice] = useState<string | null>(null);

    const effectiveLogoUrl = logoUrl && logoUrl !== failedLogoUrl ? logoUrl : null;
    const currency = summary?.contract_currency || activeQuote?.currency || 'COP';
    const clientName = creation.client?.full_name || 'Clienta Titular';
    const clientEmail = creation.client?.email || '';
    const clientPhone = creation.client?.phone || '';

    // Filtrar estrictamente ingresos vigentes de la clienta (cero gastos internos)
    const clientPayments = useMemo(
        () =>
            movements.filter(
                (m) =>
                    !m.is_void &&
                    ['advance', 'installment', 'final_payment'].includes(m.movement_type)
            ),
        [movements]
    );

    const clearanceDate = useMemo(() => {
        if (clientPayments.length > 0) {
            return clientPayments[0].movement_date;
        }
        return new Date().toISOString().slice(0, 10);
    }, [clientPayments]);

    const formatMoney = (amount: number) =>
        formatAtelierCurrency(amount, currency, publicSettings, { includeCode: true });

    const quotedTotal = Number(summary?.quoted_total ?? activeQuote?.calculation?.total ?? 0);
    const totalPaid = Number(summary?.total_income ?? 0);
    const pendingBalance = Math.max(0, Number(summary?.balance_pending ?? 0));

    const locationLabel = formatAtelierPublicLocation(
        publicSettings.city,
        publicSettings.country
    );
    const brandMetaLine = locationLabel
        ? `Alta Costura · Sastrería Bespoke · ${locationLabel}`
        : 'Alta Costura · Sastrería Bespoke · Barranquilla, Colombia';
    const taxIdLine = formatQuoteHeaderTaxId(settings?.tax_id);

    const buildClientSafeSummaryText = () => {
        const lines = [
            `BY KATHERINE CARROLL — CERTIFICADO DE PAZ Y SALVO`,
            ``,
            `Estimada ${clientName},`,
            `Confirmamos que tu encargo "${creation.name}" se encuentra a PAZ Y SALVO (100% cubierto).`,
            ``,
            activeQuote?.quote_number ? `• Cotización: ${activeQuote.quote_number}` : null,
            `• Fecha de liquidación: ${formatAtelierDate(clearanceDate)}`,
            `• Total acordado: ${formatMoney(quotedTotal)}`,
            `• Total abonado: ${formatMoney(totalPaid)}`,
            `• Saldo pendiente: ${formatMoney(pendingBalance)}`,
            ``,
            `Detalle de abonos registrados:`,
            ...clientPayments.map((p) => {
                const label = MOVEMENT_TYPE_LABELS[p.movement_type] || 'Pago';
                const method = PAYMENT_METHOD_LABELS[p.payment_method] || p.payment_method;
                const ref = p.reference_number ? ` · Ref: ${p.reference_number}` : '';
                return `- ${p.movement_date} | ${label} (${method}${ref}): ${formatMoney(Number(p.amount))}`;
            }),
            ``,
            `Gracias por confiar tu pieza a nuestro atelier.`,
            `By Katherine Carroll`,
        ].filter((item): item is string => item !== null);
        return lines.join('\n');
    };

    const handlePrint = () => {
        if (Platform.OS !== 'web') {
            setInlineNotice('La impresión directa A4 está disponible desde la vista Web.');
            return;
        }
        const html = buildClearanceCertificateHtmlA4({
            logoUrl: effectiveLogoUrl,
            commercialName: publicSettings.commercial_name || 'By Katherine Carroll',
            brandMetaLine,
            taxIdLine,
            clientName,
            clientEmail: clientEmail || null,
            creationName: creation.name,
            quoteNumber: activeQuote?.quote_number || null,
            clearanceDateFormatted: formatAtelierDate(clearanceDate),
            currency,
            quotedTotalFormatted: formatMoney(quotedTotal),
            totalPaidFormatted: formatMoney(totalPaid),
            pendingBalanceFormatted: formatMoney(pendingBalance),
            payments: clientPayments.map((p) => {
                const label = MOVEMENT_TYPE_LABELS[p.movement_type] || 'Pago';
                const method = PAYMENT_METHOD_LABELS[p.payment_method] || p.payment_method;
                const ref = p.reference_number ? ` · Ref: ${p.reference_number}` : '';
                return {
                    date: p.movement_date,
                    concept: label,
                    methodAndRef: `${method}${ref}`,
                    amountFormatted: formatMoney(Number(p.amount)),
                };
            }),
        });
        printEditorialHtmlA4(html, `Paz y Salvo - ${creation.name}`);
    };

    const handleShareWhatsApp = async () => {
        setInlineNotice(null);
        const text = buildClientSafeSummaryText();
        const waPhone = sanitizePhoneForWhatsApp(clientPhone);
        const url = waPhone
            ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
            : `https://wa.me/?text=${encodeURIComponent(text)}`;
        try {
            await Linking.openURL(url);
        } catch {
            setInlineNotice('No fue posible abrir WhatsApp. Puedes copiar el resumen y enviarlo manualmente.');
        }
    };

    const handleShareEmail = async () => {
        setInlineNotice(null);
        const subject = `Paz y Salvo — ${creation.name} | By Katherine Carroll`;
        const body = buildClientSafeSummaryText();
        const mailtoUrl = `mailto:${encodeURIComponent(clientEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        try {
            await Linking.openURL(mailtoUrl);
        } catch {
            setInlineNotice('No fue posible abrir tu cliente de correo. Puedes copiar el resumen o guardar el PDF.');
        }
    };

    const handleCopyText = async () => {
        setInlineNotice(null);
        const text = buildClientSafeSummaryText();
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            try {
                await navigator.clipboard.writeText(text);
                setInlineNotice('Resumen de Paz y Salvo copiado al portapapeles (sin datos internos de taller).');
                return;
            } catch {
                // fallback abajo
            }
        }
        setInlineNotice('Usa "Imprimir / PDF" o los botones de WhatsApp / Correo para compartir el certificado.');
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={s.overlay}>
                <View style={s.windowContainer}>
                    {/* Barra de herramientas */}
                    <View style={s.toolbar}>
                        <View style={{ flex: 1, minWidth: 200 }}>
                            <Text style={s.toolbarTitle}>Certificado de Paz y Salvo</Text>
                            <Text style={s.toolbarSub}>
                                Solo información de la clienta · Cero costos internos o margen
                            </Text>
                        </View>
                        <View style={s.toolbarActions}>
                            <TouchableOpacity style={s.actionBtnWhatsApp} onPress={handleShareWhatsApp}>
                                <Text style={s.actionBtnLightText}>WhatsApp</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={s.actionBtnEmail} onPress={handleShareEmail}>
                                <Text style={s.actionBtnLightText}>Correo</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={s.actionBtnCopy} onPress={handleCopyText}>
                                <Text style={s.actionBtnCopyText}>Copiar texto</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={s.actionBtnPrint} onPress={handlePrint}>
                                <Text style={s.actionBtnPrintText}>Imprimir / PDF</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={s.actionBtnClose} onPress={onClose}>
                                <Text style={s.actionBtnCloseText}>Cerrar</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {inlineNotice && (
                        <View style={s.noticeBar}>
                            <Text style={s.noticeText}>{inlineNotice}</Text>
                        </View>
                    )}

                    {/* Hoja Editorial A4 */}
                    <ScrollView style={s.scrollArea} contentContainerStyle={s.scrollContent}>
                        <View style={s.paperSheet}>
                            <View style={s.brandHeader}>
                                <View style={{ flex: 1 }}>
                                    {effectiveLogoUrl && (
                                        <Image
                                            source={{ uri: effectiveLogoUrl }}
                                            style={s.brandLogo}
                                            resizeMode="contain"
                                            onError={() => setFailedLogoUrl(effectiveLogoUrl)}
                                        />
                                    )}
                                    <Text style={s.brandName}>BY KATHERINE CARROLL</Text>
                                    <Text style={s.brandMeta}>{brandMetaLine}</Text>
                                    {taxIdLine && <Text style={s.brandMeta}>{taxIdLine}</Text>}
                                </View>
                                <View style={s.clearanceBadge}>
                                    <Text style={s.clearanceBadgeTitle}>PAZ Y SALVO</Text>
                                    <Text style={s.clearanceBadgeSub}>100% CUBIERTO</Text>
                                </View>
                            </View>

                            <View style={s.dividerGold} />

                            <Text style={s.docTitle}>CONSTANCIA DE PAZ Y SALVO FINANCIERO</Text>
                            <Text style={s.docSubtitle}>
                                El Atelier By Katherine Carroll certifica que el encargo descrito a continuación
                                ha sido cubierto en su totalidad conforme a la cotización formal aprobada.
                            </Text>

                            <View style={s.infoGrid}>
                                <View style={s.infoCell}>
                                    <Text style={s.infoLabel}>CLIENTA TITULAR</Text>
                                    <Text style={s.infoValue}>{clientName}</Text>
                                    {clientEmail ? <Text style={s.infoSub}>{clientEmail}</Text> : null}
                                </View>
                                <View style={s.infoCell}>
                                    <Text style={s.infoLabel}>CREACIÓN / PIEZA</Text>
                                    <Text style={s.infoValue}>{creation.name}</Text>
                                    {activeQuote?.quote_number ? (
                                        <Text style={s.infoSub}>Cotización: {activeQuote.quote_number}</Text>
                                    ) : null}
                                </View>
                                <View style={s.infoCell}>
                                    <Text style={s.infoLabel}>FECHA DE LIQUIDACIÓN</Text>
                                    <Text style={s.infoValue}>{formatAtelierDate(clearanceDate)}</Text>
                                    <Text style={s.infoSub}>Moneda: {currency}</Text>
                                </View>
                            </View>

                            <View style={s.kpiRow}>
                                <View style={s.kpiBox}>
                                    <Text style={s.kpiLabel}>TOTAL ACORDADO</Text>
                                    <Text style={s.kpiValue}>{formatMoney(quotedTotal)}</Text>
                                </View>
                                <View style={s.kpiBox}>
                                    <Text style={s.kpiLabel}>TOTAL ABONADO</Text>
                                    <Text style={[s.kpiValue, { color: '#3D6346' }]}>
                                        {formatMoney(totalPaid)}
                                    </Text>
                                </View>
                                <View style={[s.kpiBox, s.kpiBoxCleared]}>
                                    <Text style={s.kpiLabel}>SALDO PENDIENTE</Text>
                                    <Text style={[s.kpiValue, { color: '#3D6346' }]}>
                                        {formatMoney(pendingBalance)}
                                    </Text>
                                </View>
                            </View>

                            <Text style={s.sectionTitle}>HISTORIAL DE PAGOS RECIBIDOS</Text>
                            <View style={s.table}>
                                <View style={s.tableHead}>
                                    <Text style={[s.th, { flex: 0.9 }]}>FECHA</Text>
                                    <Text style={[s.th, { flex: 1.4 }]}>CONCEPTO</Text>
                                    <Text style={[s.th, { flex: 1.4 }]}>MEDIO / REFERENCIA</Text>
                                    <Text style={[s.th, { flex: 1, textAlign: 'right' }]}>MONTO</Text>
                                </View>
                                {clientPayments.length === 0 ? (
                                    <View style={s.tableRow}>
                                        <Text style={s.tdEmpty}>Sin abonos registrados.</Text>
                                    </View>
                                ) : (
                                    clientPayments.map((p) => (
                                        <View key={p.id} style={s.tableRow}>
                                            <Text style={[s.td, { flex: 0.9 }]}>{p.movement_date}</Text>
                                            <Text style={[s.td, { flex: 1.4, fontWeight: '600' }]}>
                                                {MOVEMENT_TYPE_LABELS[p.movement_type] || 'Pago'}
                                            </Text>
                                            <Text style={[s.td, { flex: 1.4 }]}>
                                                {PAYMENT_METHOD_LABELS[p.payment_method] || p.payment_method}
                                                {p.reference_number ? ` · Ref: ${p.reference_number}` : ''}
                                            </Text>
                                            <Text style={[s.td, { flex: 1, textAlign: 'right', fontWeight: '700' }]}>
                                                {formatMoney(Number(p.amount))}
                                            </Text>
                                        </View>
                                    ))
                                )}
                            </View>

                            <View style={s.footerSign}>
                                <View style={s.signLine} />
                                <Text style={s.signName}>By Katherine Carroll</Text>
                                <Text style={s.signRole}>Dirección de Atelier · Alta Costura</Text>
                            </View>
                        </View>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
};

const s = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.72)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    windowContainer: {
        width: '100%',
        maxWidth: 880,
        maxHeight: '92%',
        backgroundColor: '#1E1A16',
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(197, 168, 128, 0.3)',
    },
    toolbar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        paddingHorizontal: 18,
        paddingVertical: 14,
        backgroundColor: '#171411',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(197, 168, 128, 0.25)',
    },
    toolbarTitle: { color: '#FAF8F4', fontSize: 15, fontWeight: '700', fontFamily: 'serif' },
    toolbarSub: { color: '#C5B8A8', fontSize: 11, marginTop: 2 },
    toolbarActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
    actionBtnWhatsApp: {
        backgroundColor: '#256D46',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 6,
    },
    actionBtnEmail: {
        backgroundColor: '#3B5978',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 6,
    },
    actionBtnCopy: {
        backgroundColor: '#2A241E',
        borderWidth: 1,
        borderColor: '#C5A880',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 6,
    },
    actionBtnCopyText: { color: '#E8DAC6', fontSize: 12, fontWeight: '600' },
    actionBtnPrint: {
        backgroundColor: '#C5A880',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 6,
    },
    actionBtnPrintText: { color: '#171411', fontSize: 12, fontWeight: '700' },
    actionBtnLightText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
    actionBtnClose: {
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
    },
    actionBtnCloseText: { color: '#D9CFC1', fontSize: 12 },
    noticeBar: {
        backgroundColor: '#F1F7F2',
        paddingHorizontal: 18,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#C8DEC9',
    },
    noticeText: { color: '#2F5237', fontSize: 12, fontWeight: '600' },
    scrollArea: { backgroundColor: '#2C2620' },
    scrollContent: { padding: 20, alignItems: 'center' },
    paperSheet: {
        width: '100%',
        maxWidth: 760,
        backgroundColor: '#FFFFFF',
        borderRadius: 4,
        padding: 32,
        borderWidth: 1,
        borderColor: '#E5DDD0',
    },
    brandHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
    },
    brandLogo: { width: 120, height: 40, marginBottom: 6 },
    brandName: {
        fontFamily: 'serif',
        fontSize: 20,
        fontWeight: '700',
        color: '#171411',
        letterSpacing: 1.5,
    },
    brandMeta: { fontSize: 11, color: '#6E6359', marginTop: 2 },
    clearanceBadge: {
        backgroundColor: '#F1F7F2',
        borderWidth: 1,
        borderColor: '#3D6346',
        borderRadius: 6,
        paddingHorizontal: 14,
        paddingVertical: 8,
        alignItems: 'center',
    },
    clearanceBadgeTitle: { fontSize: 12, fontWeight: '700', color: '#3D6346', letterSpacing: 1 },
    clearanceBadgeSub: { fontSize: 10, fontWeight: '600', color: '#3D6346', marginTop: 2 },
    dividerGold: { height: 1.5, backgroundColor: '#C5A880', marginVertical: 18 },
    docTitle: {
        fontFamily: 'serif',
        fontSize: 16,
        fontWeight: '700',
        color: '#171411',
        letterSpacing: 0.6,
    },
    docSubtitle: { fontSize: 12, color: '#5A5047', marginTop: 6, lineHeight: 18 },
    infoGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginTop: 18,
        padding: 14,
        backgroundColor: '#FAF8F4',
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#EBE4D8',
    },
    infoCell: { flex: 1, minWidth: 180 },
    infoLabel: { fontSize: 9, fontWeight: '700', color: '#8A7E72', letterSpacing: 0.8 },
    infoValue: { fontSize: 13, fontWeight: '700', color: '#171411', marginTop: 3 },
    infoSub: { fontSize: 11, color: '#6E6359', marginTop: 2 },
    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
    kpiBox: {
        flex: 1,
        minWidth: 160,
        padding: 12,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#EBE4D8',
        backgroundColor: '#FAF8F4',
    },
    kpiBoxCleared: { backgroundColor: '#F1F7F2', borderColor: '#B9D6BE' },
    kpiLabel: { fontSize: 9, fontWeight: '700', color: '#8A7E72', letterSpacing: 0.8 },
    kpiValue: { fontFamily: 'serif', fontSize: 16, fontWeight: '700', color: '#171411', marginTop: 4 },
    sectionTitle: {
        fontSize: 11,
        fontWeight: '700',
        color: '#6E6359',
        letterSpacing: 0.8,
        marginTop: 22,
        marginBottom: 8,
    },
    table: { borderWidth: 1, borderColor: '#EBE4D8', borderRadius: 6, overflow: 'hidden' },
    tableHead: {
        flexDirection: 'row',
        backgroundColor: '#FAF8F4',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#EBE4D8',
    },
    th: { fontSize: 10, fontWeight: '700', color: '#6E6359' },
    tableRow: {
        flexDirection: 'row',
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderBottomWidth: 1,
        borderBottomColor: '#F3EFE8',
        alignItems: 'center',
    },
    td: { fontSize: 11, color: '#2B241E' },
    tdEmpty: { fontSize: 11, color: '#8A7E72', fontStyle: 'italic' },
    footerSign: { marginTop: 32, alignItems: 'center' },
    signLine: { width: 200, height: 1, backgroundColor: '#B8ADA0', marginBottom: 8 },
    signName: { fontFamily: 'serif', fontSize: 13, fontWeight: '700', color: '#171411' },
    signRole: { fontSize: 10, color: '#8A7E72', marginTop: 2 },
});
