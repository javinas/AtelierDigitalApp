// ==============================================================================
// ATELIER DIGITAL — COTIZACIONES, PAGOS Y ESTADO DE CUENTA CONSULTIVO (M09 P5)
// Archivo: src/components/portalClient/CreationFinancialSection.tsx
// ==============================================================================
// Módulo editorial estrictamente consultivo (solo lectura) para una creación
// autorizada del Portal de Clientes:
// - Consume exclusivamente los contratos y utilidades puras de ACT-17
//   (buildCreationFinancialStatement, formatPortalCurrencyAmount).
// - Presenta cotización principal (accepted > sent > expired), valores curados,
//   vigencia, alcance, condiciones e historial diferenciando propuestas previas.
// - Presenta saldos autoritativos sincronizados por M07 sin recalcular jamás
//   en M09 ni convertir/sumar monedas distintas (COP vs USD).
// - Muestra movimientos cronológicos con indicador booleano curado de comprobante
//   (cero enlaces, rutas, URLs, descargas ni acceso a Storage).
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { usePortalPrivacy } from '../../context/PortalPrivacyContext';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import {
    buildPortalFinancialStatementHtmlA4,
    printEditorialHtmlA4,
} from '../../utils/editorialPrintA4';
import {
    PortalCommercialQuoteView,
    PortalCurrencyPaymentBucket,
    PortalFinancialDisplayState,
    PortalFormattedPaymentItem,
    PortalPaymentView,
    PortalResponsiveMetrics,
} from '../../types/portal';
import { PortalSectionErrorState } from '../../utils/portalFittingsAndAgenda';
import {
    formatBogotaDate,
    formatPaymentScheduleSummary,
    formatQuoteStatusLabel,
} from '../../utils/portalFormatters';
import {
    buildCreationFinancialStatement,
    formatPortalCurrencyAmount,
} from '../../utils/portalQuotesAndPayments';

export interface CreationFinancialSectionProps {
    creationId: string;
    quotes: readonly PortalCommercialQuoteView[];
    payments: readonly PortalPaymentView[];
    responsive: PortalResponsiveMetrics;
    isLoading?: boolean;
    quotesSectionError?: PortalSectionErrorState;
    paymentsSectionError?: PortalSectionErrorState;
    onRetry?: () => void;
    creationName?: string | null;
    commercialName?: string | null;
    onPressCreation?: (() => void) | null;
    showSectionTitle?: boolean;
    initialShowHistory?: boolean;
    privacyMasked?: boolean;
}

function getBannerTone(displayState: PortalFinancialDisplayState): {
    containerStyle: object;
    badgeStyle: object;
    badgeTextStyle: object;
} {
    switch (displayState) {
        case 'quote_accepted_paid_in_full':
            return {
                containerStyle: styles.stateBannerPaid,
                badgeStyle: styles.stateBadgePaid,
                badgeTextStyle: styles.stateBadgeTextPaid,
            };
        case 'quote_accepted_partially_paid':
        case 'quote_accepted_unpaid':
            return {
                containerStyle: styles.stateBannerAccepted,
                badgeStyle: styles.stateBadgeAccepted,
                badgeTextStyle: styles.stateBadgeTextAccepted,
            };
        case 'quote_expired':
            return {
                containerStyle: styles.stateBannerMuted,
                badgeStyle: styles.stateBadgeMuted,
                badgeTextStyle: styles.stateBadgeTextMuted,
            };
        case 'payments_without_formal_quote':
        case 'quote_sent_pending_decision':
        case 'empty_no_quote_no_payments':
        default:
            return {
                containerStyle: styles.stateBannerNeutral,
                badgeStyle: styles.stateBadgeNeutral,
                badgeTextStyle: styles.stateBadgeTextNeutral,
            };
    }
}

function getQuoteStatusBadgeStyles(status?: string | null): {
    pill: object;
    text: object;
} {
    const clean = String(status || '').trim().toLowerCase();
    if (clean === 'accepted') {
        return {
            pill: styles.quoteStatusPillAccepted,
            text: styles.quoteStatusTextAccepted,
        };
    }
    if (clean === 'expired') {
        return {
            pill: styles.quoteStatusPillExpired,
            text: styles.quoteStatusTextExpired,
        };
    }
    return {
        pill: styles.quoteStatusPillSent,
        text: styles.quoteStatusTextSent,
    };
}

export const CreationFinancialSection: React.FC<CreationFinancialSectionProps> = ({
    creationId,
    quotes,
    payments,
    responsive,
    isLoading = false,
    quotesSectionError = 'none',
    paymentsSectionError = 'none',
    onRetry,
    creationName = null,
    commercialName = null,
    onPressCreation = null,
    showSectionTitle = true,
    initialShowHistory = false,
    privacyMasked,
}) => {
    const [showQuoteHistory, setShowQuoteHistory] = useState<boolean>(initialShowHistory);
    const { privacyMode } = usePortalPrivacy();
    const effectiveMasked = privacyMasked !== undefined ? privacyMasked : privacyMode;
    const maskAmount = (formatted: string) => (effectiveMasked ? '••••••' : formatted);

    const statement = useMemo(
        () =>
            buildCreationFinancialStatement({
                creationId,
                quotes,
                payments,
            }),
        [creationId, payments, quotes]
    );

    const primaryQuote = statement.quotesSelection.primaryQuote;
    const historicalQuotes = statement.quotesSelection.historicalQuotes;
    const tone = getBannerTone(statement.displayState);

    const orderedBuckets: PortalCurrencyPaymentBucket[] = useMemo(() => {
        if (!primaryQuote) {
            return statement.allCurrencyBuckets;
        }
        const buckets: PortalCurrencyPaymentBucket[] = [];
        if (statement.contractCurrencyBucket) {
            buckets.push(statement.contractCurrencyBucket);
        }
        for (const alt of statement.alternateCurrencyBuckets) {
            buckets.push(alt);
        }
        return buckets;
    }, [
        primaryQuote,
        statement.allCurrencyBuckets,
        statement.alternateCurrencyBuckets,
        statement.contractCurrencyBucket,
    ]);

    const showMultiCurrencyIsolationNotice =
        statement.hasAlternateCurrencyPayments ||
        (!primaryQuote && statement.allCurrencyBuckets.length > 1);

    const hasCommercialBreakdown = useMemo(() => {
        if (!primaryQuote) return false;
        const hasDiscount =
            typeof primaryQuote.discount_amount === 'number' && primaryQuote.discount_amount > 0;
        const hasTax = typeof primaryQuote.tax_amount === 'number' && primaryQuote.tax_amount > 0;
        const hasSubtotal =
            typeof primaryQuote.subtotal_gross === 'number' &&
            Number.isFinite(primaryQuote.subtotal_gross) &&
            (hasDiscount || hasTax);
        return hasSubtotal || hasDiscount || hasTax;
    }, [primaryQuote]);

    const scheduleSummary = useMemo(
        () => (primaryQuote ? formatPaymentScheduleSummary(primaryQuote.payment_schedule) : null),
        [primaryQuote]
    );

    const termsText = useMemo(() => {
        const raw = primaryQuote?.terms_and_conditions;
        if (typeof raw !== 'string') return null;
        const trimmed = raw.trim();
        return trimmed.length > 0 ? trimmed : null;
    }, [primaryQuote?.terms_and_conditions]);

    const deliveryDaysText = useMemo(() => {
        const days = primaryQuote?.estimated_delivery_days;
        if (typeof days !== 'number' || !Number.isFinite(days) || days <= 0) {
            return null;
        }
        return `${days} ${days === 1 ? 'día estimado de confección' : 'días estimados de confección'}`;
    }, [primaryQuote?.estimated_delivery_days]);

    const renderPaymentItem = (item: PortalFormattedPaymentItem) => (
        <View key={item.id} style={styles.paymentItemCard}>
            <View
                style={[
                    styles.paymentHeaderRow,
                    responsive.isMobile && styles.paymentHeaderRowMobile,
                ]}
            >
                <View style={styles.paymentTitleWrap}>
                    <View style={styles.paymentTypeRow}>
                        <View
                            style={[
                                styles.movementTypePill,
                                item.isRefund && styles.movementTypePillRefund,
                            ]}
                        >
                            <Text
                                style={[
                                    styles.movementTypePillText,
                                    item.isRefund && styles.movementTypePillTextRefund,
                                ]}
                            >
                                {item.movementTypeLabel.toUpperCase()}
                            </Text>
                        </View>
                        <Text style={styles.paymentDateText}>
                            {formatBogotaDate(item.movementDate)}
                        </Text>
                    </View>
                </View>

                <Text
                    style={[
                        styles.paymentAmountText,
                        item.isRefund && styles.paymentAmountTextRefund,
                    ]}
                >
                    {effectiveMasked
                        ? '••••••'
                        : item.isRefund && !item.formattedAmount.startsWith('−')
                        ? `− ${item.formattedAmount}`
                        : item.formattedAmount}
                </Text>
            </View>

            <View style={styles.paymentMetaGrid}>
                <View
                    style={[
                        styles.paymentMetaItem,
                        responsive.isMobile && styles.metaItemFullMobile,
                    ]}
                >
                    <Text style={styles.metaLabel}>Medio de pago</Text>
                    <Text style={styles.metaValue}>{item.paymentMethodLabel}</Text>
                </View>

                <View
                    style={[
                        styles.paymentMetaItem,
                        responsive.isMobile && styles.metaItemFullMobile,
                    ]}
                >
                    <Text style={styles.metaLabel}>Moneda</Text>
                    <Text style={styles.metaValue}>{item.currency}</Text>
                </View>

                {item.referenceNumber ? (
                    <View
                        style={[
                            styles.paymentMetaItem,
                            responsive.isMobile && styles.metaItemFullMobile,
                        ]}
                    >
                        <Text style={styles.metaLabel}>Referencia</Text>
                        <Text style={styles.metaValueSelectable} selectable>
                            {item.referenceNumber}
                        </Text>
                    </View>
                ) : null}
            </View>

            {item.hasReceiptRegistered && (
                <View style={styles.receiptIndicatorStrip}>
                    <Text style={styles.receiptIndicatorText}>
                        ✦ {item.receiptStatusLabel}
                    </Text>
                </View>
            )}
        </View>
    );

    const renderPaymentBucket = (
        bucket: PortalCurrencyPaymentBucket,
        isAlternateCurrency: boolean
    ) => (
        <View
            key={bucket.currency}
            style={[
                styles.currencyBucketBox,
                isAlternateCurrency && styles.currencyBucketBoxAlternate,
            ]}
        >
            <View
                style={[
                    styles.currencyBucketHeader,
                    responsive.isMobile && styles.rowWrapMobile,
                ]}
            >
                <Text style={styles.currencyBucketTitle}>
                    MOVIMIENTOS REGISTRADOS EN {bucket.currency}
                </Text>
                <Text style={styles.currencyBucketCount}>
                    {bucket.paymentsCount}{' '}
                    {bucket.paymentsCount === 1 ? 'abono' : 'abonos'}
                    {bucket.refundsCount > 0
                        ? ` · ${bucket.refundsCount} ${
                              bucket.refundsCount === 1 ? 'reembolso' : 'reembolsos'
                          }`
                        : ''}
                </Text>
            </View>

            {isAlternateCurrency && (
                <Text style={styles.alternateCurrencyNote}>
                    Movimientos registrados en {bucket.currency}, presentados de forma
                    independiente respecto a la moneda contractual ({statement.contractCurrency})
                    sin conversión ni suma entre divisas.
                </Text>
            )}

            <View style={styles.paymentItemsList}>
                {bucket.items.map((item) => renderPaymentItem(item))}
            </View>
        </View>
    );

    return (
        <View style={[styles.containerCard, { padding: responsive.cardPadding }]}>
            {(showSectionTitle || creationName) && (
                <View
                    style={[
                        styles.topHeaderRow,
                        responsive.isMobile && styles.rowWrapMobile,
                    ]}
                >
                    <View style={styles.topHeaderTextWrap}>
                        <Text style={styles.sectionEyebrow}>
                            {creationName
                                ? `COTIZACIÓN & ESTADO DE CUENTA · ${creationName.toUpperCase()}`
                                : 'COTIZACIÓN FORMAL & ESTADO DE CUENTA'}
                        </Text>
                        {!isLoading &&
                            quotesSectionError === 'none' &&
                            (statement.quotesSelection.totalPublicQuotesCount > 0 ||
                                statement.totalValidMovementsCount > 0) && (
                                <Text style={styles.counterSubtext}>
                                    {statement.quotesSelection.totalPublicQuotesCount}{' '}
                                    {statement.quotesSelection.totalPublicQuotesCount === 1
                                        ? 'propuesta formal'
                                        : 'propuestas formales'}
                                    {statement.totalValidMovementsCount > 0
                                        ? ` · ${statement.totalValidMovementsCount} ${
                                              statement.totalValidMovementsCount === 1
                                                  ? 'movimiento registrado'
                                                  : 'movimientos registrados'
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

            {isLoading ? (
                <View style={styles.loadingBox}>
                    <ActivityIndicator size="small" color={colors.accent} />
                    <Text style={styles.loadingText}>
                        Consultando cotización y estado de cuenta protegido...
                    </Text>
                </View>
            ) : quotesSectionError === 'view_unavailable' ? (
                <View style={styles.stateBox}>
                    <Text style={styles.stateTitle}>Información comercial en actualización</Text>
                    <Text style={styles.stateBody}>
                        La consulta detallada de propuestas económicas se encuentra temporalmente en
                        mantenimiento. Tus acuerdos y registros contables permanecen resguardados.
                    </Text>
                </View>
            ) : quotesSectionError === 'recoverable_error' ||
              quotesSectionError === 'unauthorized' ? (
                <View style={styles.stateBox}>
                    <Text style={styles.stateTitle}>Interrupción temporal de lectura</Text>
                    <Text style={styles.stateBody}>
                        No fue posible consultar la cotización de esta creación en este instante.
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
            ) : (
                <>
                    {/* Caso vacío completo (sin cotizaciones y sin pagos válidos) */}
                    {statement.displayState === 'empty_no_quote_no_payments' ? (
                        <View style={styles.emptyBox}>
                            <View style={[styles.stateBadgeBase, styles.stateBadgeNeutral]}>
                                <Text style={[styles.stateBadgeTextBase, styles.stateBadgeTextNeutral]}>
                                    ✦ {statement.statusBadgeLabel}
                                </Text>
                            </View>
                            <Text style={styles.emptyTitle}>{statement.editorialHeadline}</Text>
                            <Text style={styles.emptyBody}>{statement.editorialNote}</Text>
                        </View>
                    ) : (
                        /* Banner de Estado Financiero Consultivo */
                        <View style={[styles.stateBannerBase, tone.containerStyle]}>
                            <View
                                style={[
                                    styles.bannerBadgeRow,
                                    responsive.isMobile && styles.rowWrapMobile,
                                ]}
                            >
                                <View style={[styles.stateBadgeBase, tone.badgeStyle]}>
                                    <Text style={[styles.stateBadgeTextBase, tone.badgeTextStyle]}>
                                        ✦ {statement.statusBadgeLabel}
                                    </Text>
                                </View>
                                {primaryQuote?.approved_at && (
                                    <Text style={styles.bannerDateStamp}>
                                        Aprobada el {formatBogotaDate(primaryQuote.approved_at)}
                                    </Text>
                                )}
                            </View>
                            <Text style={styles.bannerHeadline}>{statement.editorialHeadline}</Text>
                            <Text style={styles.bannerNote}>{statement.editorialNote}</Text>
                        </View>
                    )}

                    {/* BLOQUE A: COTIZACIÓN PRINCIPAL + SALDOS AUTORITATIVOS M07 */}
                    {primaryQuote && (
                        <View style={styles.primaryQuoteCard}>
                            <View
                                style={[
                                    styles.quoteHeaderRow,
                                    responsive.isMobile && styles.rowWrapMobile,
                                ]}
                            >
                                <View style={styles.quoteTitleWrap}>
                                    <Text style={styles.quoteEyebrow}>
                                        {primaryQuote.status === 'accepted'
                                            ? 'COTIZACIÓN PRINCIPAL APROBADA'
                                            : primaryQuote.status === 'sent'
                                              ? 'PROPUESTA ECONÓMICA VIGENTE'
                                              : 'PROPUESTA CON VIGENCIA VENCIDA'}
                                    </Text>
                                    <Text style={styles.quoteNumberTitle}>
                                        {primaryQuote.quote_number || 'Propuesta Formal de Atelier'}
                                    </Text>
                                </View>

                                <View style={styles.quotePillsWrap}>
                                    {statement.contractCurrency && (
                                        <View style={styles.currencyTagPill}>
                                            <Text style={styles.currencyTagText}>
                                                {statement.contractCurrency}
                                            </Text>
                                        </View>
                                    )}
                                    <View
                                        style={[
                                            styles.quoteStatusPillBase,
                                            getQuoteStatusBadgeStyles(primaryQuote.status).pill,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.quoteStatusTextBase,
                                                getQuoteStatusBadgeStyles(primaryQuote.status).text,
                                            ]}
                                        >
                                            {formatQuoteStatusLabel(primaryQuote.status)}
                                        </Text>
                                    </View>
                                </View>
                            </View>

                            {/* KPIs Financieros Curados (exclusivamente datos M07; cero recálculo en M09) */}
                            <View style={styles.kpiGrid}>
                                <View
                                    style={[
                                        styles.kpiCard,
                                        responsive.isMobile && styles.metaItemFullMobile,
                                    ]}
                                >
                                    <Text style={styles.kpiLabel}>
                                        {primaryQuote.status === 'accepted'
                                            ? 'Valor Total Acordado'
                                            : 'Valor Total Cotizado'}
                                    </Text>
                                    <Text style={styles.kpiValuePrimary}>
                                        {maskAmount(statement.formattedQuotedTotal)}
                                    </Text>
                                </View>

                                {statement.hasAuthoritativeM07Balance && (
                                    <>
                                        <View
                                            style={[
                                                styles.kpiCard,
                                                responsive.isMobile && styles.metaItemFullMobile,
                                            ]}
                                        >
                                            <Text style={styles.kpiLabel}>Abonos Registrados</Text>
                                            <Text style={styles.kpiValuePaid}>
                                                {maskAmount(statement.formattedAuthoritativePaid)}
                                            </Text>
                                        </View>

                                        <View
                                            style={[
                                                styles.kpiCard,
                                                statement.displayState ===
                                                'quote_accepted_paid_in_full'
                                                    ? styles.kpiCardPaidFull
                                                    : styles.kpiCardBalance,
                                                responsive.isMobile && styles.metaItemFullMobile,
                                            ]}
                                        >
                                            <Text style={styles.kpiLabel}>Saldo Pendiente</Text>
                                            <Text
                                                style={[
                                                    styles.kpiValueBalance,
                                                    statement.displayState ===
                                                        'quote_accepted_paid_in_full' &&
                                                        styles.kpiValuePaid,
                                                ]}
                                            >
                                                {maskAmount(
                                                    statement.formattedAuthoritativePendingBalance,
                                                )}
                                            </Text>
                                        </View>
                                    </>
                                )}

                                {statement.suggestedAdvanceAmount !== null &&
                                    statement.suggestedAdvanceAmount > 0 &&
                                    statement.displayState !== 'quote_accepted_paid_in_full' && (
                                        <View
                                            style={[
                                                styles.kpiCard,
                                                responsive.isMobile && styles.metaItemFullMobile,
                                            ]}
                                        >
                                            <Text style={styles.kpiLabel}>Anticipo Requerido</Text>
                                            <Text style={styles.kpiValueSecondary}>
                                                {maskAmount(statement.formattedSuggestedAdvance)}
                                            </Text>
                                        </View>
                                    )}
                            </View>

                            {/* Desglose Comercial Curado (solo cuando existen subtotales, descuentos o impuestos) */}
                            {hasCommercialBreakdown && (
                                <View style={styles.breakdownBox}>
                                    <Text style={styles.subsectionLabel}>
                                        DESGLOSE DE VALORES ({statement.contractCurrency})
                                    </Text>

                                    {typeof primaryQuote.subtotal_gross === 'number' &&
                                        Number.isFinite(primaryQuote.subtotal_gross) && (
                                            <View style={styles.breakdownRow}>
                                                <Text style={styles.breakdownItemLabel}>
                                                    Subtotal base
                                                </Text>
                                                <Text style={styles.breakdownItemValue}>
                                                    {maskAmount(
                                                        formatPortalCurrencyAmount(
                                                            primaryQuote.subtotal_gross,
                                                            statement.contractCurrency,
                                                        ),
                                                    )}
                                                </Text>
                                            </View>
                                        )}

                                    {typeof primaryQuote.discount_amount === 'number' &&
                                        primaryQuote.discount_amount > 0 && (
                                            <View style={styles.breakdownRow}>
                                                <Text style={styles.breakdownItemLabel}>
                                                    Descuento especial aplicado
                                                </Text>
                                                <Text style={styles.breakdownItemDiscount}>
                                                    {effectiveMasked
                                                        ? '••••••'
                                                        : `− ${formatPortalCurrencyAmount(
                                                              primaryQuote.discount_amount,
                                                              statement.contractCurrency,
                                                          )}`}
                                                </Text>
                                            </View>
                                        )}

                                    {typeof primaryQuote.discount_amount === 'number' &&
                                        primaryQuote.discount_amount > 0 &&
                                        typeof primaryQuote.subtotal_net === 'number' &&
                                        Number.isFinite(primaryQuote.subtotal_net) && (
                                            <View style={styles.breakdownRow}>
                                                <Text style={styles.breakdownItemLabel}>
                                                    Subtotal neto
                                                </Text>
                                                <Text style={styles.breakdownItemValue}>
                                                    {maskAmount(
                                                        formatPortalCurrencyAmount(
                                                            primaryQuote.subtotal_net,
                                                            statement.contractCurrency,
                                                        ),
                                                    )}
                                                </Text>
                                            </View>
                                        )}

                                    {typeof primaryQuote.tax_amount === 'number' &&
                                        primaryQuote.tax_amount > 0 && (
                                            <View style={styles.breakdownRow}>
                                                <Text style={styles.breakdownItemLabel}>
                                                    Impuestos
                                                    {typeof primaryQuote.tax_rate_pct ===
                                                        'number' && primaryQuote.tax_rate_pct > 0
                                                        ? ` (${primaryQuote.tax_rate_pct}%)`
                                                        : ''}
                                                </Text>
                                                <Text style={styles.breakdownItemValue}>
                                                    {maskAmount(
                                                        formatPortalCurrencyAmount(
                                                            primaryQuote.tax_amount,
                                                            statement.contractCurrency,
                                                        ),
                                                    )}
                                                </Text>
                                            </View>
                                        )}
                                </View>
                            )}

                            {/* Metadatos de Fechas y Tiempo Estimado */}
                            {(primaryQuote.created_at ||
                                primaryQuote.valid_until ||
                                primaryQuote.approved_at ||
                                deliveryDaysText) && (
                                <View style={styles.quoteMetaGrid}>
                                    {primaryQuote.created_at && (
                                        <View
                                            style={[
                                                styles.quoteMetaItem,
                                                responsive.isMobile && styles.metaItemFullMobile,
                                            ]}
                                        >
                                            <Text style={styles.metaLabel}>Fecha de emisión</Text>
                                            <Text style={styles.metaValue}>
                                                {formatBogotaDate(primaryQuote.created_at)}
                                            </Text>
                                        </View>
                                    )}

                                    {primaryQuote.valid_until && (
                                        <View
                                            style={[
                                                styles.quoteMetaItem,
                                                responsive.isMobile && styles.metaItemFullMobile,
                                            ]}
                                        >
                                            <Text style={styles.metaLabel}>Vigencia</Text>
                                            <Text style={styles.metaValue}>
                                                {formatBogotaDate(primaryQuote.valid_until)}
                                            </Text>
                                        </View>
                                    )}

                                    {primaryQuote.approved_at && (
                                        <View
                                            style={[
                                                styles.quoteMetaItem,
                                                responsive.isMobile && styles.metaItemFullMobile,
                                            ]}
                                        >
                                            <Text style={styles.metaLabel}>
                                                Fecha de aceptación
                                            </Text>
                                            <Text style={styles.metaValue}>
                                                {formatBogotaDate(primaryQuote.approved_at)}
                                            </Text>
                                        </View>
                                    )}

                                    {deliveryDaysText && (
                                        <View
                                            style={[
                                                styles.quoteMetaItem,
                                                responsive.isMobile && styles.metaItemFullMobile,
                                            ]}
                                        >
                                            <Text style={styles.metaLabel}>Alcance temporal</Text>
                                            <Text style={styles.metaValue}>{deliveryDaysText}</Text>
                                        </View>
                                    )}
                                </View>
                            )}

                            {/* Condiciones de Pago y Alcance Comercial */}
                            {(scheduleSummary || termsText) && (
                                <View style={styles.termsContainer}>
                                    {scheduleSummary && (
                                        <View style={styles.termsBlock}>
                                            <Text style={styles.termsLabel}>
                                                CONDICIONES E INSTRUCCIONES DE PAGO
                                            </Text>
                                            <Text style={styles.termsBody}>{scheduleSummary}</Text>
                                        </View>
                                    )}

                                    {termsText && (
                                        <View style={styles.termsBlock}>
                                            <Text style={styles.termsLabel}>
                                                ALCANCE Y CONDICIONES DE CONFECCIÓN
                                            </Text>
                                            <Text style={styles.termsBody}>{termsText}</Text>
                                        </View>
                                    )}
                                </View>
                            )}
                        </View>
                    )}

                    {/* BLOQUE B: HISTORIAL DE COTIZACIONES PREVIAS (diferenciado visualmente) */}
                    {historicalQuotes.length > 0 && (
                        <View style={styles.historyContainer}>
                            <TouchableOpacity
                                style={styles.historyToggleBtn}
                                onPress={() => setShowQuoteHistory((prev) => !prev)}
                                activeOpacity={0.8}
                                accessibilityRole="button"
                            >
                                <Text style={styles.historyToggleText}>
                                    {showQuoteHistory
                                        ? 'Ocultar historial de propuestas anteriores'
                                        : `Ver historial de propuestas anteriores (${historicalQuotes.length})`}
                                </Text>
                                <Text style={styles.historyToggleChevron}>
                                    {showQuoteHistory ? '▲' : '▼'}
                                </Text>
                            </TouchableOpacity>

                            {showQuoteHistory && (
                                <View style={styles.historyList}>
                                    {historicalQuotes.map((histQuote) => (
                                        <View key={histQuote.id} style={styles.historyCard}>
                                            <View
                                                style={[
                                                    styles.historyHeaderRow,
                                                    responsive.isMobile && styles.rowWrapMobile,
                                                ]}
                                            >
                                                <View style={styles.quoteTitleWrap}>
                                                    <Text style={styles.historyTagText}>
                                                        REGISTRO HISTÓRICO
                                                    </Text>
                                                    <Text style={styles.historyQuoteNumber}>
                                                        {histQuote.quote_number ||
                                                            'Propuesta Anterior'}
                                                    </Text>
                                                </View>
                                                <View
                                                    style={[
                                                        styles.quoteStatusPillBase,
                                                        styles.quoteStatusPillExpired,
                                                    ]}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.quoteStatusTextBase,
                                                            styles.quoteStatusTextExpired,
                                                        ]}
                                                    >
                                                        {formatQuoteStatusLabel(histQuote.status)}
                                                    </Text>
                                                </View>
                                            </View>

                                            <Text style={styles.historyAmountText}>
                                                {maskAmount(
                                                    formatPortalCurrencyAmount(
                                                        histQuote.total_amount,
                                                        histQuote.currency,
                                                    ),
                                                )}
                                            </Text>

                                            <View style={styles.historyDatesRow}>
                                                {histQuote.created_at && (
                                                    <Text style={styles.historyMetaText}>
                                                        Emitida:{' '}
                                                        {formatBogotaDate(histQuote.created_at)}
                                                    </Text>
                                                )}
                                                {histQuote.approved_at && (
                                                    <Text style={styles.historyMetaText}>
                                                        Aprobada:{' '}
                                                        {formatBogotaDate(histQuote.approved_at)}
                                                    </Text>
                                                )}
                                                {histQuote.valid_until && (
                                                    <Text style={styles.historyMetaText}>
                                                        Vigencia:{' '}
                                                        {formatBogotaDate(histQuote.valid_until)}
                                                    </Text>
                                                )}
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            )}
                        </View>
                    )}

                    {/* BLOQUE C: HISTORIAL CONSULTIVO DE PAGOS Y MOVIMIENTOS */}
                    {(primaryQuote !== null ||
                        statement.totalValidMovementsCount > 0 ||
                        paymentsSectionError !== 'none') && (
                        <View style={styles.paymentsSectionWrap}>
                            <Text style={styles.subsectionLabel}>
                                HISTORIAL DE PAGOS Y MOVIMIENTOS
                            </Text>

                            {paymentsSectionError === 'view_unavailable' ? (
                                <View style={styles.stateBox}>
                                    <Text style={styles.stateTitle}>
                                        Detalle de movimientos en actualización
                                    </Text>
                                    <Text style={styles.stateBody}>
                                        El listado individual de abonos se encuentra temporalmente
                                        en mantenimiento. Tus registros contables en el atelier
                                        permanecen intactos.
                                    </Text>
                                </View>
                            ) : paymentsSectionError === 'recoverable_error' ||
                              paymentsSectionError === 'unauthorized' ? (
                                <View style={styles.stateBox}>
                                    <Text style={styles.stateTitle}>
                                        No fue posible consultar el detalle de pagos
                                    </Text>
                                    <Text style={styles.stateBody}>
                                        Ocurrió una interrupción temporal al leer los movimientos de
                                        esta creación.
                                    </Text>
                                    {onRetry && (
                                        <TouchableOpacity
                                            style={styles.retryBtn}
                                            onPress={onRetry}
                                            activeOpacity={0.8}
                                            accessibilityRole="button"
                                        >
                                            <Text style={styles.retryBtnText}>
                                                Reintentar consulta
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            ) : statement.totalValidMovementsCount === 0 ? (
                                <View style={styles.noPaymentsBox}>
                                    <Text style={styles.noPaymentsTitle}>
                                        Sin pagos registrados
                                    </Text>
                                    <Text style={styles.noPaymentsBody}>
                                        Aún no figuran abonos ni movimientos conciliados para esta
                                        creación en tu dossier.
                                    </Text>
                                </View>
                            ) : (
                                <>
                                    {showMultiCurrencyIsolationNotice && (
                                        <View style={styles.multiCurrencyBanner}>
                                            <Text style={styles.multiCurrencyBannerText}>
                                                ✦ Presentación multimoneda diferenciada: los valores
                                                en COP y USD se muestran en secciones independientes
                                                sin aplicar conversión cambiaria ni sumas cruzadas.
                                            </Text>
                                        </View>
                                    )}

                                    <View style={styles.bucketsList}>
                                        {orderedBuckets.map((bucket) =>
                                            renderPaymentBucket(
                                                bucket,
                                                Boolean(
                                                    primaryQuote &&
                                                        statement.contractCurrency &&
                                                        bucket.currency !==
                                                            statement.contractCurrency
                                                )
                                            )
                                        )}
                                    </View>
                                </>
                            )}
                        </View>
                    )}

                    <View style={styles.footnoteActionRow}>
                        <Text style={[styles.consultativeFootnote, { flex: 1 }]}>
                            Información comercial y estado de cuenta estrictamente consultivos,
                            sincronizados con administración del Atelier By Katherine Carroll.
                        </Text>

                        {Platform.OS === 'web' &&
                        (primaryQuote !== null || statement.totalValidMovementsCount > 0) &&
                        !effectiveMasked ? (
                            <TouchableOpacity
                                style={styles.printA4Btn}
                                activeOpacity={0.85}
                                onPress={() => {
                                    const allRows = orderedBuckets.flatMap((b) =>
                                        b.items.map((it) => ({
                                            dateFormatted: formatBogotaDate(it.movementDate),
                                            typeLabel: it.movementTypeLabel,
                                            methodLabel: it.paymentMethodLabel,
                                            reference: it.referenceNumber || '',
                                            amountFormatted: it.formattedAmount,
                                        })),
                                    );
                                    const html = buildPortalFinancialStatementHtmlA4({
                                        commercialName:
                                            commercialName ||
                                            'By Katherine Carroll',
                                        creationName:
                                            creationName || 'Creación de Alta Costura',
                                        quoteNumber: primaryQuote?.quote_number ?? null,
                                        quoteStatusLabel: statement.statusBadgeLabel,
                                        currencyLabel: statement.contractCurrency || 'COP',
                                        quotedTotalFormatted: statement.formattedQuotedTotal,
                                        paidTotalFormatted: statement.formattedAuthoritativePaid,
                                        pendingBalanceFormatted:
                                            statement.formattedAuthoritativePendingBalance,
                                        validUntilFormatted: primaryQuote?.valid_until
                                            ? formatBogotaDate(primaryQuote.valid_until)
                                            : null,
                                        scheduleSummary,
                                        termsText,
                                        paymentRows: allRows,
                                    });
                                    printEditorialHtmlA4(
                                        html,
                                        `Estado de Cuenta · ${creationName || 'Atelier'}`,
                                    );
                                }}
                            >
                                <Text style={styles.printA4BtnText}>
                                    Imprimir / Guardar PDF A4
                                </Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                </>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    containerCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 4,
        marginBottom: 16,
    },
    topHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 10,
        marginBottom: 14,
    },
    rowWrapMobile: {
        flexWrap: 'wrap',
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
        textTransform: 'uppercase',
    },
    counterSubtext: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 3,
    },
    openCreationBtn: {
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderWidth: 1,
        borderColor: '#DFD3C0',
        borderRadius: 3,
        backgroundColor: '#FAF7F1',
    },
    openCreationBtnText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '700',
        color: colors.accent,
        letterSpacing: 0.4,
    },
    loadingBox: {
        paddingVertical: 20,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        backgroundColor: '#FAF8F4',
        borderRadius: 3,
        borderWidth: 1,
        borderColor: '#EBE5DB',
    },
    loadingText: {
        fontFamily: typography.sans,
        fontSize: 13,
        color: colors.textMuted,
        textAlign: 'center',
    },
    stateBox: {
        padding: 14,
        backgroundColor: '#FAF8F4',
        borderWidth: 1,
        borderColor: '#E8E1D5',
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
        color: colors.textSecondary,
    },
    retryBtn: {
        marginTop: 10,
        alignSelf: 'flex-start',
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 3,
        borderWidth: 1,
        borderColor: colors.accent,
        backgroundColor: '#FFFFFF',
    },
    retryBtnText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.6,
        color: colors.accent,
        textTransform: 'uppercase',
    },
    emptyBox: {
        padding: 16,
        backgroundColor: '#FAF8F4',
        borderWidth: 1,
        borderColor: '#EBE6DE',
        borderRadius: 3,
    },
    emptyTitle: {
        fontFamily: typography.serif,
        fontSize: 16,
        fontWeight: '600',
        color: colors.textPrimary,
        marginTop: 8,
        marginBottom: 4,
    },
    emptyBody: {
        fontFamily: typography.sans,
        fontSize: 13,
        lineHeight: 19,
        color: colors.textSecondary,
    },
    stateBannerBase: {
        padding: 14,
        borderRadius: 3,
        borderWidth: 1,
        marginBottom: 14,
    },
    stateBannerPaid: {
        backgroundColor: '#F3F8F4',
        borderColor: '#C5DEC9',
    },
    stateBannerAccepted: {
        backgroundColor: '#FAF5EC',
        borderColor: '#E3D3B8',
    },
    stateBannerNeutral: {
        backgroundColor: '#FAF8F4',
        borderColor: '#E7E0D3',
    },
    stateBannerMuted: {
        backgroundColor: '#F6F5F2',
        borderColor: '#E0DDD7',
    },
    bannerBadgeRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    stateBadgeBase: {
        alignSelf: 'flex-start',
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 2,
        borderWidth: 1,
    },
    stateBadgePaid: {
        backgroundColor: '#E6F2E9',
        borderColor: '#B5D6BC',
    },
    stateBadgeAccepted: {
        backgroundColor: '#F5EBDC',
        borderColor: '#DEC8A4',
    },
    stateBadgeNeutral: {
        backgroundColor: '#F2EDE4',
        borderColor: '#DFD5C5',
    },
    stateBadgeMuted: {
        backgroundColor: '#ECEAE5',
        borderColor: '#D6D2CA',
    },
    stateBadgeTextBase: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
        textTransform: 'uppercase',
    },
    stateBadgeTextPaid: {
        color: '#2B5E3B',
    },
    stateBadgeTextAccepted: {
        color: colors.accent,
    },
    stateBadgeTextNeutral: {
        color: '#755E3D',
    },
    stateBadgeTextMuted: {
        color: colors.textMuted,
    },
    bannerDateStamp: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: colors.textMuted,
    },
    bannerHeadline: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    bannerNote: {
        fontFamily: typography.sans,
        fontSize: 13,
        lineHeight: 19,
        color: colors.textSecondary,
    },
    primaryQuoteCard: {
        padding: 14,
        backgroundColor: '#FCFBF9',
        borderWidth: 1,
        borderColor: '#EAE4DA',
        borderRadius: 3,
        marginBottom: 14,
    },
    quoteHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 10,
        marginBottom: 12,
    },
    quoteTitleWrap: {
        flex: 1,
        minWidth: 160,
    },
    quoteEyebrow: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.0,
        color: colors.textMuted,
        marginBottom: 2,
    },
    quoteNumberTitle: {
        fontFamily: typography.serif,
        fontSize: 16,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    quotePillsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 6,
    },
    currencyTagPill: {
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 2,
        backgroundColor: '#F3EFE8',
        borderWidth: 1,
        borderColor: '#DED6C8',
    },
    currencyTagText: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: colors.textPrimary,
    },
    quoteStatusPillBase: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 2,
        borderWidth: 1,
    },
    quoteStatusPillAccepted: {
        backgroundColor: '#EEF5F0',
        borderColor: '#C4DEC9',
    },
    quoteStatusPillSent: {
        backgroundColor: '#F8EFE0',
        borderColor: '#DFCFAF',
    },
    quoteStatusPillExpired: {
        backgroundColor: '#F1EFEA',
        borderColor: '#D8D4CC',
    },
    quoteStatusTextBase: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
    },
    quoteStatusTextAccepted: {
        color: '#2F6140',
    },
    quoteStatusTextSent: {
        color: colors.accent,
    },
    quoteStatusTextExpired: {
        color: colors.textMuted,
    },
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 12,
    },
    kpiCard: {
        flex: 1,
        minWidth: 155,
        padding: 11,
        borderRadius: 3,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#EAE4DA',
    },
    kpiCardBalance: {
        backgroundColor: '#FAF5EC',
        borderColor: '#E2D1B3',
    },
    kpiCardPaidFull: {
        backgroundColor: '#F2F7F3',
        borderColor: '#C4DEC9',
    },
    metaItemFullMobile: {
        minWidth: '100%',
    },
    kpiLabel: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '600',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        color: colors.textMuted,
        marginBottom: 4,
    },
    kpiValuePrimary: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    kpiValuePaid: {
        fontFamily: typography.serif,
        fontSize: 16,
        fontWeight: '600',
        color: '#2B5E3B',
    },
    kpiValueBalance: {
        fontFamily: typography.serif,
        fontSize: 16,
        fontWeight: '600',
        color: colors.accent,
    },
    kpiValueSecondary: {
        fontFamily: typography.serif,
        fontSize: 15,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    breakdownBox: {
        paddingTop: 10,
        paddingBottom: 6,
        borderTopWidth: 1,
        borderTopColor: '#EFEAE1',
        marginBottom: 10,
        gap: 6,
    },
    subsectionLabel: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.1,
        textTransform: 'uppercase',
        color: colors.textMuted,
        marginBottom: 6,
    },
    breakdownRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    breakdownItemLabel: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: colors.textSecondary,
        flexShrink: 1,
    },
    breakdownItemValue: {
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    breakdownItemDiscount: {
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '600',
        color: '#2B5E3B',
    },
    quoteMetaGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#EFEAE1',
    },
    quoteMetaItem: {
        flex: 1,
        minWidth: 145,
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
        lineHeight: 18,
        color: colors.textPrimary,
    },
    metaValueSelectable: {
        fontFamily: typography.sans,
        fontSize: 13,
        lineHeight: 18,
        fontWeight: '600',
        color: colors.textPrimary,
        flexShrink: 1,
    },
    termsContainer: {
        marginTop: 12,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#EFEAE1',
        gap: 10,
    },
    termsBlock: {
        padding: 10,
        backgroundColor: '#F8F5EF',
        borderLeftWidth: 2,
        borderLeftColor: colors.accent,
    },
    termsLabel: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: colors.accent,
        marginBottom: 3,
    },
    termsBody: {
        fontFamily: typography.sans,
        fontSize: 12,
        lineHeight: 18,
        color: colors.textPrimary,
    },
    historyContainer: {
        marginBottom: 14,
    },
    historyToggleBtn: {
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 3,
        backgroundColor: '#FAF8F4',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    historyToggleText: {
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '600',
        color: colors.textPrimary,
        flexShrink: 1,
    },
    historyToggleChevron: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: colors.accent,
    },
    historyList: {
        marginTop: 8,
        gap: 8,
    },
    historyCard: {
        padding: 12,
        backgroundColor: '#F8F7F4',
        borderWidth: 1,
        borderColor: '#E5E0D6',
        borderRadius: 3,
    },
    historyHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 8,
        marginBottom: 6,
    },
    historyTagText: {
        fontFamily: typography.sans,
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.0,
        color: colors.textMuted,
        marginBottom: 2,
    },
    historyQuoteNumber: {
        fontFamily: typography.serif,
        fontSize: 14,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    historyAmountText: {
        fontFamily: typography.serif,
        fontSize: 15,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 6,
    },
    historyDatesRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    historyMetaText: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: colors.textMuted,
    },
    paymentsSectionWrap: {
        marginTop: 2,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#ECE7DD',
    },
    noPaymentsBox: {
        padding: 13,
        backgroundColor: '#FAF8F4',
        borderWidth: 1,
        borderColor: '#EAE4DA',
        borderRadius: 3,
    },
    noPaymentsTitle: {
        fontFamily: typography.serif,
        fontSize: 14,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 3,
    },
    noPaymentsBody: {
        fontFamily: typography.sans,
        fontSize: 12,
        lineHeight: 18,
        color: colors.textSecondary,
    },
    multiCurrencyBanner: {
        padding: 10,
        marginBottom: 10,
        backgroundColor: '#F7F3EA',
        borderWidth: 1,
        borderColor: '#E0D3BC',
        borderRadius: 3,
    },
    multiCurrencyBannerText: {
        fontFamily: typography.sans,
        fontSize: 12,
        lineHeight: 18,
        color: '#6A5332',
    },
    bucketsList: {
        gap: 12,
    },
    currencyBucketBox: {
        padding: 12,
        backgroundColor: '#FCFBF9',
        borderWidth: 1,
        borderColor: '#EAE4DA',
        borderRadius: 3,
    },
    currencyBucketBoxAlternate: {
        backgroundColor: '#F9F6F0',
        borderColor: '#DFD2BC',
    },
    currencyBucketHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    currencyBucketTitle: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.0,
        color: colors.accent,
    },
    currencyBucketCount: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: colors.textMuted,
    },
    alternateCurrencyNote: {
        fontFamily: typography.sans,
        fontSize: 12,
        lineHeight: 18,
        color: colors.textSecondary,
        marginBottom: 10,
    },
    paymentItemsList: {
        gap: 9,
    },
    paymentItemCard: {
        padding: 12,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#EBE6DE',
        borderRadius: 3,
    },
    paymentHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 10,
        marginBottom: 10,
    },
    paymentHeaderRowMobile: {
        flexDirection: 'column',
        gap: 6,
    },
    paymentTitleWrap: {
        flex: 1,
    },
    paymentTypeRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    movementTypePill: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 2,
        backgroundColor: '#F4EFE7',
        borderWidth: 1,
        borderColor: '#E0D4C2',
    },
    movementTypePillRefund: {
        backgroundColor: '#FBF1EC',
        borderColor: '#E7C8B9',
    },
    movementTypePillText: {
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: colors.accent,
    },
    movementTypePillTextRefund: {
        color: '#8D4225',
    },
    paymentDateText: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: colors.textMuted,
    },
    paymentAmountText: {
        fontFamily: typography.serif,
        fontSize: 16,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    paymentAmountTextRefund: {
        color: '#8D4225',
    },
    paymentMetaGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    paymentMetaItem: {
        flex: 1,
        minWidth: 140,
    },
    receiptIndicatorStrip: {
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#F0ECE4',
    },
    receiptIndicatorText: {
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        color: '#2F6140',
    },
    consultativeFootnote: {
        marginTop: 12,
        fontFamily: typography.sans,
        fontSize: 11,
        lineHeight: 16,
        color: colors.textMuted,
        fontStyle: 'italic',
    },
    footnoteActionRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        marginTop: 12,
    },
    printA4Btn: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#DFBD83',
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    printA4BtnText: {
        color: '#DFBD83',
        fontSize: 11,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
});
