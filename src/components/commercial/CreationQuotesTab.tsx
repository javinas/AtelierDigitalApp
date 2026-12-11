// ==============================================================================
// ATELIER DIGITAL — COMPONENTE: PESTAÑA DE COTIZACIONES DE LA CREACIÓN
// Archivo: src/components/commercial/CreationQuotesTab.tsx
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Linking,
    Platform,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Creation } from '../../types/creation';
import {
    AtelierCurrencyRate,
    CommercialProject,
    CommercialQuote,
    DesignProposal,
    QuoteStatus,
} from '../../types/commercial';
import {
    createProjectFromQuote,
    fetchQuotesByCreation,
    getActiveCurrencyRate,
    recordCommercialEvent,
    sendCommercialQuoteEmail,
    updateQuote,
} from '../../services/commercialService';
import { useAtelierSettings } from '../../context/AtelierSettingsContext';
import {
    DEFAULT_QUOTE_WHATSAPP_TEMPLATE,
    QuoteDisplayMode,
} from '../../services/settingsService';
import { QuoteEditorModal } from './QuoteEditorModal';
import { PrintableQuoteModal } from './PrintableQuoteModal';
import { commercialStyles as styles } from './commercialStyles';
import { formatCurrencyRateValue, formatShortDateEs } from './materialLabels';

export interface CreationQuotesTabProps {
    creation: Creation;
    activeProposal?: DesignProposal | null;
    onProjectCreated?: (project: CommercialProject) => void;
}

const STATUS_MAP: Record<QuoteStatus, { label: string; bg: string; color: string; border: string }> = {
    draft: { label: 'Borrador', bg: '#F5F3EF', color: '#766B62', border: '#E6D9C8' },
    sent: { label: 'Enviada', bg: '#FFF8E7', color: '#B37D14', border: '#F2D48E' },
    accepted: { label: 'Aceptada', bg: '#F1F7F2', color: '#3D6346', border: '#C2DFCA' },
    rejected: { label: 'Rechazada', bg: '#FAF2F2', color: '#9E3B3B', border: '#E8C5C5' },
    expired: { label: 'Vencida', bg: '#EFEFEF', color: '#888888', border: '#CCCCCC' },
};

export const CreationQuotesTab: React.FC<CreationQuotesTabProps> = ({
    creation,
    activeProposal,
    onProjectCreated,
}) => {
    const { settings } = useAtelierSettings();
    const [quotes, setQuotes] = useState<CommercialQuote[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [selectedQuoteForPrint, setSelectedQuoteForPrint] = useState<CommercialQuote | null>(null);
    const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
    const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
    const [emailSendingId, setEmailSendingId] = useState<string | null>(null);
    const [displayModeByQuote, setDisplayModeByQuote] = useState<Record<string, QuoteDisplayMode>>({});
    const [manualTrmUsdCop, setManualTrmUsdCop] = useState<AtelierCurrencyRate | null>(null);

    const whatsappEnabled = settings?.quote_whatsapp_enabled ?? true;
    const emailEnabled = settings?.quote_email_enabled ?? true;
    const defaultDisplayMode: QuoteDisplayMode = settings?.quote_display_mode_default ?? 'detailed';

    const getQuoteDisplayMode = (quoteId: string): QuoteDisplayMode =>
        displayModeByQuote[quoteId] ?? defaultDisplayMode;

    const setQuoteDisplayMode = (quoteId: string, mode: QuoteDisplayMode) => {
        setDisplayModeByQuote((prev) => ({ ...prev, [quoteId]: mode }));
    };
    const [feedbackNotice, setFeedbackNotice] = useState<{
        tone: 'error' | 'warning' | 'success';
        text: string;
    } | null>(null);

    const loadQuotes = async () => {
        setLoading(true);
        const [quotesRes, trmRes] = await Promise.all([
            fetchQuotesByCreation(creation.id),
            getActiveCurrencyRate('USD', 'COP'),
        ]);
        setQuotes(quotesRes.data);
        setManualTrmUsdCop(trmRes.data);
        setLoading(false);
    };

    useEffect(() => {
        if (!creation.id) return;
        let active = true;
        Promise.all([
            fetchQuotesByCreation(creation.id),
            getActiveCurrencyRate('USD', 'COP'),
        ]).then(([quotesRes, trmRes]) => {
            if (!active) return;
            setQuotes(quotesRes.data);
            setManualTrmUsdCop(trmRes.data);
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [creation.id]);

    const handleChangeStatus = async (quoteId: string, newStatus: QuoteStatus) => {
        setFeedbackNotice(null);
        setActionLoadingId(quoteId);
        const { data, error } = await updateQuote(quoteId, { status: newStatus });
        setActionLoadingId(null);

        if (error) {
            setFeedbackNotice({ tone: 'error', text: error });
        } else if (data) {
            setQuotes((prev) => prev.map((q) => (q.id === quoteId ? data : q)));
            setFeedbackNotice({
                tone: 'success',
                text: `Estado de cotización actualizado a ${STATUS_MAP[newStatus].label}.`,
            });
        }
    };

    const handleConvertToProject = async (quote: CommercialQuote) => {
        setFeedbackNotice(null);
        setActionLoadingId(quote.id);
        const { data, error } = await createProjectFromQuote(creation.id, quote.id, {
            priority: 'normal',
        });
        setActionLoadingId(null);

        if (error) {
            setFeedbackNotice({ tone: 'warning', text: error });
        } else if (data) {
            setFeedbackNotice({
                tone: 'success',
                text: `Proyecto ${data.project_code || data.project_number} creado e iniciado en taller.`,
            });
            loadQuotes();
            if (onProjectCreated) {
                onProjectCreated(data);
            }
        }
    };

    const formatQuotePrice = (amount: number, curr?: string) => {
        if (curr === 'USD') {
            return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
        }
        return `$${Math.round(amount).toLocaleString('es-CO')} COP`;
    };

    const handleSendWhatsApp = async (quote: CommercialQuote) => {
        setFeedbackNotice(null);
        const rawPhone = (creation.client?.phone || '').replace(/[^0-9]/g, '');
        if (!rawPhone || rawPhone.length < 7) {
            setFeedbackNotice({
                tone: 'warning',
                text: 'La clienta no tiene teléfono WhatsApp registrado en su ficha. Edita su ficha para agregarlo.',
            });
            return;
        }

        const mode = getQuoteDisplayMode(quote.id);
        const isResend = quote.status === 'sent' || quote.status === 'accepted';
        const template =
            (settings?.quote_whatsapp_template || '').trim() || DEFAULT_QUOTE_WHATSAPP_TEMPLATE;
        const vars: Record<string, string> = {
            clienta: creation.client?.full_name || quote.client_name_snapshot || 'Clienta',
            cotizacion: quote.quote_number,
            prenda: creation.name || 'Encargo de Alta Costura',
            total: formatQuotePrice(quote.calculation.total || 0, quote.currency),
            anticipo: formatQuotePrice(quote.calculation.suggested_advance_amount || 0, quote.currency),
            vigencia: new Date(quote.valid_until).toLocaleDateString('es-CO'),
            portal_url: 'https://www.bykatherinecarroll.com/login',
            atelier: settings?.commercial_name || 'By Katherine Carroll · Atelier Digital',
        };
        let message = template;
        Object.entries(vars).forEach(([k, v]) => {
            message = message.split(`{${k}}`).join(v);
        });

        const materialNames = (quote.proposal_snapshot?.materials || [])
            .map((m) => `• ${m.material_name || m.name}`)
            .filter(Boolean);
        if (mode === 'consolidated') {
            message +=
                '\n\n*Incluye:*\n' +
                '1. Telas Principales, Forros y Avíos' +
                (materialNames.length > 0 ? `\n${materialNames.join('\n')}` : '') +
                '\n2. Modelado Anatómico, Patronaje CAD, Fitting y Confección Artesanal.';
        }

        const waUrl = `https://wa.me/${rawPhone}?text=${encodeURIComponent(message)}`;
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.open(waUrl, '_blank', 'noopener,noreferrer');
        } else {
            await Linking.openURL(waUrl);
        }

        if (quote.status === 'draft') {
            const { data } = await updateQuote(quote.id, { status: 'sent' });
            if (data) {
                setQuotes((prev) => prev.map((q) => (q.id === quote.id ? data : q)));
            }
        }
        await recordCommercialEvent({
            creation_id: creation.id,
            quote_id: quote.id,
            event_type: 'quote',
            title: isResend
                ? `Cotización ${quote.quote_number} reenviada por WhatsApp`
                : `Cotización ${quote.quote_number} compartida por WhatsApp`,
            description: `Formato: ${mode === 'consolidated' ? 'Valor único' : 'Detallado'} · Destino: +${rawPhone}.`,
        });

        setFeedbackNotice({
            tone: 'success',
            text: `WhatsApp abierto (${mode === 'consolidated' ? 'Valor único' : 'Con detalle'}) con ${quote.quote_number} para ${vars.clienta}.`,
        });
    };

    const handleSendEmail = async (quote: CommercialQuote) => {
        setFeedbackNotice(null);
        const clientEmail = (creation.client?.email || '').trim();
        if (!clientEmail) {
            setFeedbackNotice({
                tone: 'warning',
                text: 'La clienta no tiene correo electrónico registrado en su ficha.',
            });
            return;
        }

        const mode = getQuoteDisplayMode(quote.id);
        setEmailSendingId(quote.id);
        const res = await sendCommercialQuoteEmail(quote.id, clientEmail, mode);
        setEmailSendingId(null);

        if (!res.success) {
            setFeedbackNotice({
                tone: 'warning',
                text: res.error || 'No fue posible enviar la cotización por correo.',
            });
            return;
        }

        if (res.quoteStatus && res.quoteStatus !== quote.status) {
            setQuotes((prev) =>
                prev.map((q) => (q.id === quote.id ? { ...q, status: res.quoteStatus! } : q))
            );
        }
        setFeedbackNotice({
            tone: 'success',
            text:
                res.message ||
                `Cotización ${quote.quote_number} enviada por correo (${mode === 'consolidated' ? 'Valor único' : 'Con detalle'}) a ${clientEmail}.`,
        });
    };

    return (
        <View style={styles.sectionCard}>
            {/* Cabecera de la sección */}
            <View style={styles.sectionCardHeader}>
                <View style={{ flex: 1, minWidth: 220 }}>
                    <Text style={styles.sectionCardTitleGold}>COTIZACIONES COMERCIALES FORMALES</Text>
                    <Text style={styles.sectionCardSubtitle}>
                        Ofertas económicas vinculantes · Documento A4 · Anticipo sugerido del 50%
                    </Text>
                    {activeProposal && (
                        <Text style={{ fontSize: 11, color: '#8A6A4A', fontWeight: '600', marginTop: 3 }}>
                            Propuesta conectada: {activeProposal.proposal_number} (v{activeProposal.version} · {activeProposal.status === 'approved' ? 'Aprobada' : 'En borrador'} · {activeProposal.currency || activeProposal.snapshot?.currency || 'COP'})
                        </Text>
                    )}
                    <Text style={{ fontSize: 11, color: '#766B62', marginTop: 3 }}>
                        {manualTrmUsdCop
                            ? `TRM manual ref. USD→COP: ${formatCurrencyRateValue(manualTrmUsdCop.rate_value, 'COP')} (${formatShortDateEs(manualTrmUsdCop.effective_date)}) · Moneda fija sin conversión automática ni descuento de inventario`
                            : 'TRM manual USD→COP: sin configurar · Moneda fija sin conversión automática ni descuento de inventario'}
                    </Text>
                </View>

                <TouchableOpacity
                    style={styles.primaryGoldBtn}
                    onPress={() => {
                        setFeedbackNotice(null);
                        setIsEditorOpen(true);
                    }}
                    activeOpacity={0.85}
                >
                    <Text style={styles.primaryGoldBtnText}>+ Nueva Cotización A4</Text>
                </TouchableOpacity>
            </View>

            {feedbackNotice ? (
                <View
                    style={{
                        backgroundColor:
                            feedbackNotice.tone === 'error'
                                ? '#FAF2F2'
                                : feedbackNotice.tone === 'warning'
                                  ? '#FFF8E7'
                                  : '#F1F7F2',
                        borderWidth: 1,
                        borderColor:
                            feedbackNotice.tone === 'error'
                                ? '#E8C5C5'
                                : feedbackNotice.tone === 'warning'
                                  ? '#F2D48E'
                                  : '#C2DFCA',
                        borderRadius: 8,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        marginBottom: 12,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                    }}
                >
                    <Text
                        style={{
                            fontSize: 12,
                            fontWeight: '600',
                            flex: 1,
                            color:
                                feedbackNotice.tone === 'error'
                                    ? '#9E3B3B'
                                    : feedbackNotice.tone === 'warning'
                                      ? '#8A5C12'
                                      : '#3D6346',
                        }}
                    >
                        {feedbackNotice.text}
                    </Text>
                    <TouchableOpacity
                        onPress={() => setFeedbackNotice(null)}
                        accessibilityLabel="Cerrar mensaje de cotización"
                    >
                        <Text
                            style={{
                                fontWeight: '700',
                                fontSize: 13,
                                color:
                                    feedbackNotice.tone === 'error'
                                        ? '#9E3B3B'
                                        : feedbackNotice.tone === 'warning'
                                          ? '#8A5C12'
                                          : '#3D6346',
                            }}
                        >
                            ✕
                        </Text>
                    </TouchableOpacity>
                </View>
            ) : null}

            {/* Contenido de la sección */}
            {loading ? (
                <View style={{ padding: 30, alignItems: 'center' }}>
                    <ActivityIndicator size="small" color="#C5A880" />
                    <Text style={{ marginTop: 10, color: '#8A7E72', fontSize: 13 }}>
                        Cargando historial de cotizaciones...
                    </Text>
                </View>
            ) : quotes.length === 0 ? (
                <View style={styles.emptyStateBox}>
                    <Text style={styles.emptyStateTitle}>Sin cotizaciones comerciales emitidas</Text>
                    <Text style={styles.emptyStateText}>
                        Aún no se ha estructurado una oferta formal para esta Creación. Puede emitir un presupuesto vinculante con desglose de materiales, mano de obra y términos de entrega.
                    </Text>
                    <TouchableOpacity
                        style={styles.primaryGoldBtn}
                        onPress={() => setIsEditorOpen(true)}
                    >
                        <Text style={styles.primaryGoldBtnText}>Emitir Primera Cotización Formal</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <View>
                    {quotes.map((quote) => {
                        const statusConfig = STATUS_MAP[quote.status] || STATUS_MAP.draft;
                        const isProcessing = actionLoadingId === quote.id;

                        return (
                            <View key={quote.id} style={styles.materialCard}>
                                <View style={styles.materialCardHeader}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                        <Text style={{ fontFamily: 'serif', fontSize: 16, fontWeight: '700', color: '#171411' }}>
                                            {quote.quote_number}
                                        </Text>
                                        <View style={{ backgroundColor: '#EFECE6', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                                            <Text style={{ fontSize: 10, fontWeight: '700', color: '#4A4036' }}>
                                                {quote.currency || 'COP'}
                                            </Text>
                                        </View>
                                        <View
                                            style={[
                                                styles.materialCategoryBadge,
                                                {
                                                    backgroundColor: statusConfig.bg,
                                                    borderColor: statusConfig.border,
                                                },
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.materialCategoryBadgeText,
                                                    { color: statusConfig.color },
                                                ]}
                                            >
                                                {statusConfig.label.toUpperCase()}
                                            </Text>
                                        </View>
                                    </View>

                                    <Text style={styles.materialPriceText}>
                                        {formatQuotePrice(quote.calculation.total || 0, quote.currency)}
                                    </Text>
                                </View>

                                <Text style={styles.materialMetaText}>
                                    Emitida: {new Date(quote.created_at).toLocaleDateString('es-CO')} · Vence:{' '}
                                    {new Date(quote.valid_until).toLocaleDateString('es-CO')}
                                    {quote.estimated_delivery_days
                                        ? ` · Entrega est.: ${quote.estimated_delivery_days} días`
                                        : ''}
                                    {' · Destinataria: '}
                                    {quote.client_name_snapshot}
                                </Text>

                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 6, backgroundColor: '#FAF8F5', padding: 8, borderRadius: 6 }}>
                                    <Text style={{ fontSize: 12, color: '#766B62' }}>
                                        Telas: {formatQuotePrice(quote.calculation.materials_subtotal || 0, quote.currency)} · Confección: {formatQuotePrice(quote.calculation.labor_subtotal || 0, quote.currency)}
                                    </Text>
                                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#8A6A4A' }}>
                                        Anticipo {quote.calculation.suggested_advance_percentage}%: {formatQuotePrice(quote.calculation.suggested_advance_amount || 0, quote.currency)}
                                    </Text>
                                </View>

                                {/* Barra de acciones y modalidad de visualización/envío */}
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                        gap: 8,
                                        marginTop: 8,
                                    }}
                                >
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            backgroundColor: '#F4EFE7',
                                            borderRadius: 6,
                                            padding: 3,
                                            borderWidth: 1,
                                            borderColor: '#E4D8C6',
                                        }}
                                    >
                                        <TouchableOpacity
                                            onPress={() => setQuoteDisplayMode(quote.id, 'detailed')}
                                            style={{
                                                paddingHorizontal: 9,
                                                paddingVertical: 5,
                                                borderRadius: 4,
                                                backgroundColor:
                                                    getQuoteDisplayMode(quote.id) === 'detailed'
                                                        ? '#161310'
                                                        : 'transparent',
                                            }}
                                        >
                                            <Text
                                                style={{
                                                    fontSize: 11,
                                                    fontWeight: '700',
                                                    color:
                                                        getQuoteDisplayMode(quote.id) === 'detailed'
                                                            ? '#F5E7CE'
                                                            : '#6B6056',
                                                }}
                                            >
                                                Con detalle
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={() => setQuoteDisplayMode(quote.id, 'consolidated')}
                                            style={{
                                                paddingHorizontal: 9,
                                                paddingVertical: 5,
                                                borderRadius: 4,
                                                backgroundColor:
                                                    getQuoteDisplayMode(quote.id) === 'consolidated'
                                                        ? '#161310'
                                                        : 'transparent',
                                            }}
                                        >
                                            <Text
                                                style={{
                                                    fontSize: 11,
                                                    fontWeight: '700',
                                                    color:
                                                        getQuoteDisplayMode(quote.id) === 'consolidated'
                                                            ? '#F5E7CE'
                                                            : '#6B6056',
                                                }}
                                            >
                                                Valor único
                                            </Text>
                                        </TouchableOpacity>
                                    </View>

                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            justifyContent: 'flex-start',
                                            alignItems: 'center',
                                            flexWrap: 'wrap',
                                            gap: 8,
                                            maxWidth: '100%',
                                            flexShrink: 1,
                                        }}
                                    >
                                        <TouchableOpacity
                                            style={styles.secondaryOutlineBtn}
                                            onPress={() => setSelectedQuoteForPrint(quote)}
                                        >
                                            <Text style={styles.secondaryOutlineBtnText}>📄 Ver / Imprimir A4</Text>
                                        </TouchableOpacity>

                                        {whatsappEnabled && quote.status !== 'rejected' && quote.status !== 'expired' && (
                                            <TouchableOpacity
                                                style={{
                                                    paddingHorizontal: 12,
                                                    paddingVertical: 8,
                                                    borderRadius: 6,
                                                    borderWidth: 1,
                                                    borderColor: '#BFE4CC',
                                                    backgroundColor: '#F0FAF4',
                                                }}
                                                onPress={() => handleSendWhatsApp(quote)}
                                                disabled={isProcessing || emailSendingId === quote.id}
                                                activeOpacity={0.85}
                                            >
                                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#1F6A3B' }}>
                                                    {quote.status === 'sent' || quote.status === 'accepted'
                                                        ? '↻ Reenviar WhatsApp'
                                                        : '💬 WhatsApp'}
                                                </Text>
                                            </TouchableOpacity>
                                        )}

                                        {emailEnabled && quote.status !== 'rejected' && quote.status !== 'expired' && (
                                            <TouchableOpacity
                                                style={{
                                                    paddingHorizontal: 12,
                                                    paddingVertical: 8,
                                                    borderRadius: 6,
                                                    borderWidth: 1,
                                                    borderColor: '#DFC9A4',
                                                    backgroundColor: '#FCF8F0',
                                                }}
                                                onPress={() => handleSendEmail(quote)}
                                                disabled={isProcessing || emailSendingId === quote.id}
                                                activeOpacity={0.85}
                                            >
                                                {emailSendingId === quote.id ? (
                                                    <ActivityIndicator size="small" color="#7D5E2A" />
                                                ) : (
                                                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#6E4E1B' }}>
                                                        {quote.status === 'sent' || quote.status === 'accepted'
                                                            ? '↻ Reenviar Correo'
                                                            : '✉️ Correo'}
                                                    </Text>
                                                )}
                                            </TouchableOpacity>
                                        )}

                                    {quote.status === 'draft' && (
                                        <TouchableOpacity
                                            style={styles.secondaryOutlineBtn}
                                            onPress={() => handleChangeStatus(quote.id, 'sent')}
                                            disabled={isProcessing}
                                        >
                                            <Text style={styles.secondaryOutlineBtnText}>Marcar Enviada</Text>
                                        </TouchableOpacity>
                                    )}

                                    {quote.status === 'sent' && (
                                        <TouchableOpacity
                                            style={styles.primaryGoldBtn}
                                            onPress={() => handleChangeStatus(quote.id, 'accepted')}
                                            disabled={isProcessing}
                                        >
                                            <Text style={styles.primaryGoldBtnText}>✓ Marcar Aceptada</Text>
                                        </TouchableOpacity>
                                    )}

                                    {quote.status === 'accepted' && (
                                        <TouchableOpacity
                                            style={styles.primaryGoldBtn}
                                            onPress={() => handleConvertToProject(quote)}
                                            disabled={isProcessing}
                                        >
                                            {isProcessing ? (
                                                <ActivityIndicator size="small" color="#171411" />
                                            ) : (
                                                <Text style={styles.primaryGoldBtnText}>✂ Iniciar Proyecto de Taller</Text>
                                            )}
                                        </TouchableOpacity>
                                    )}
                                    </View>
                                </View>
                            </View>
                        );
                    })}
                </View>
            )}

            {/* Modal Editor */}
            <QuoteEditorModal
                visible={isEditorOpen}
                creation={creation}
                activeProposal={activeProposal}
                onClose={() => setIsEditorOpen(false)}
                onQuoteCreated={(newQ) => {
                    setQuotes((prev) => [newQ, ...prev]);
                    setSelectedQuoteForPrint(newQ);
                }}
            />

            {/* Modal Imprimible A4 */}
            <PrintableQuoteModal
                visible={Boolean(selectedQuoteForPrint)}
                quote={selectedQuoteForPrint}
                initialDisplayMode={
                    selectedQuoteForPrint ? getQuoteDisplayMode(selectedQuoteForPrint.id) : defaultDisplayMode
                }
                onDisplayModeChange={(mode) => {
                    if (selectedQuoteForPrint) {
                        setQuoteDisplayMode(selectedQuoteForPrint.id, mode);
                    }
                }}
                onClose={() => setSelectedQuoteForPrint(null)}
            />
        </View>
    );
};

