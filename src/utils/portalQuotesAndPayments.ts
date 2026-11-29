// ==============================================================================
// ATELIER DIGITAL — UTILIDADES PURAS M09 P5: COTIZACIONES, PAGOS Y SALDOS (ACT-17)
// Archivo: src/utils/portalQuotesAndPayments.ts
// ==============================================================================
// Lógica 100 % pura, determinista y consultiva (cero escrituras, cero xlsx,
// cero importación de contratos sensibles M03/M07 y CERO recálculo contable):
// - Selección determinista de cotización principal (accepted > sent > expired)
//   y agrupación cronológica de cotizaciones históricas, excluyendo siempre
//   borradores (draft) y rechazadas (rejected).
// - Formateo monetario seguro para COP y USD.
// - Partición estricta de pagos por moneda: jamás suma monedas distintas sin
//   conversión autorizada ni recalcula saldos fuera de M07.
// - Presentación conceptual honesta de abonos previos a la cotización formal,
//   reembolsos, comprobantes booleanos y estados vacíos.
// ==============================================================================

import {
    PORTAL_PAYMENT_METHODS,
    PORTAL_PAYMENT_MOVEMENT_TYPES,
    PORTAL_QUOTE_PUBLIC_STATUSES,
    PortalCommercialQuoteView,
    PortalCreationFinancialStatement,
    PortalCreationQuotesSelection,
    PortalCurrencyPaymentBucket,
    PortalFinancialDisplayState,
    PortalFormattedPaymentItem,
    PortalPaymentMethod,
    PortalPaymentMovementType,
    PortalPaymentView,
    PortalQuotePublicStatus,
} from '../types/portal';
import { isValidPortalUuid } from './portalCreationProgress';

const QUOTE_STATUS_PRIORITY: Record<PortalQuotePublicStatus, number> = {
    accepted: 3,
    sent: 2,
    expired: 1,
};

const MOVEMENT_TYPE_LABELS: Record<PortalPaymentMovementType, string> = {
    advance: 'Anticipo Inicial',
    installment: 'Abono Parcial',
    final_payment: 'Pago Final / Liquidación',
    refund: 'Reembolso Registrado',
};

const PAYMENT_METHOD_LABELS: Record<PortalPaymentMethod, string> = {
    transfer: 'Transferencia Bancaria',
    wompi: 'Pasarela Wompi',
    bold: 'Datáfono Bold',
    cash: 'Efectivo en Atelier',
    card: 'Tarjeta Débito / Crédito',
    other: 'Otro Medio Acordado',
};

const DISPLAY_STATE_COPY: Record<
    PortalFinancialDisplayState,
    { badge: string; headline: string; note: string }
> = {
    empty_no_quote_no_payments: {
        badge: 'En Preparación',
        headline: 'Propuesta económica en preparación',
        note: 'Actualmente no existen cotizaciones emitidas ni pagos registrados para esta creación en tu espacio.',
    },
    payments_without_formal_quote: {
        badge: 'Abono Registrado',
        headline: 'Abono anticipado registrado · Cotización en consolidación',
        note: 'El atelier ha registrado tus abonos iniciales mientras consolida el documento formal de cotización. El saldo definitivo se reflejará una vez formalizada la propuesta.',
    },
    quote_sent_pending_decision: {
        badge: 'Propuesta Enviada',
        headline: 'Cotización formal emitida por el atelier',
        note: 'Revisa los valores acordados, vigencia y condiciones de confección. Los pagos se coordinan directamente con el atelier.',
    },
    quote_expired: {
        badge: 'Vigencia Vencida',
        headline: 'Cotización con fecha de vigencia cumplida',
        note: 'El plazo de validez de esta propuesta ha concluido. Contacta a tu diseñadora si deseas actualizarla.',
    },
    quote_accepted_unpaid: {
        badge: 'Pendiente de Anticipo',
        headline: 'Cotización aceptada · Pendiente de primer recaudo',
        note: 'Tu propuesta económica está aprobada. Aún no figuran abonos conciliados sobre este encargo.',
    },
    quote_accepted_partially_paid: {
        badge: 'Abono Parcial Recibido',
        headline: 'Encargo con abono parcial registrado',
        note: 'El saldo pendiente corresponde al registro contable oficial del Atelier By Katherine Carroll.',
    },
    quote_accepted_paid_in_full: {
        badge: 'Paz y Salvo (100 %)',
        headline: 'Encargo cubierto en su totalidad',
        note: 'Tu estado de cuenta registra cobertura completa según la cotización formal aprobada.',
    },
};

export function isPublicPortalQuoteStatus(status?: string | null): status is PortalQuotePublicStatus {
    if (!status) return false;
    const clean = String(status).trim().toLowerCase();
    return (PORTAL_QUOTE_PUBLIC_STATUSES as readonly string[]).includes(clean);
}

export function isAllowedPortalPaymentType(
    movementType?: string | null
): movementType is PortalPaymentMovementType {
    if (!movementType) return false;
    const clean = String(movementType).trim().toLowerCase();
    return (PORTAL_PAYMENT_MOVEMENT_TYPES as readonly string[]).includes(clean);
}

export function normalizePortalPaymentMethod(method?: string | null): PortalPaymentMethod {
    if (!method) return 'other';
    const clean = String(method).trim().toLowerCase();
    if ((PORTAL_PAYMENT_METHODS as readonly string[]).includes(clean)) {
        return clean as PortalPaymentMethod;
    }
    return 'other';
}

export function normalizePortalCurrency(currency?: string | null): string {
    if (!currency) return 'COP';
    const clean = String(currency).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(clean)) return 'COP';
    return clean;
}

export function formatPortalCurrencyAmount(
    amount?: number | null,
    currency?: string | null
): string {
    if (typeof amount !== 'number' || !Number.isFinite(amount)) {
        return '—';
    }
    const curr = normalizePortalCurrency(currency);
    const signPrefix = amount < 0 ? '− ' : '';
    const absVal = Math.abs(amount);

    try {
        if (curr === 'USD') {
            const formatted = absVal.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
            });
            return `${signPrefix}$ ${formatted} USD`;
        }

        if (curr === 'COP') {
            const hasCents = Math.abs(absVal - Math.round(absVal)) > 0.004;
            const formatted = absVal.toLocaleString('es-CO', {
                minimumFractionDigits: hasCents ? 2 : 0,
                maximumFractionDigits: hasCents ? 2 : 0,
            });
            return `${signPrefix}$ ${formatted} COP`;
        }

        const formattedOther = absVal.toLocaleString('es-CO', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
        return `${signPrefix}$ ${formattedOther} ${curr}`;
    } catch {
        return `${signPrefix}$ ${absVal} ${curr}`;
    }
}

export function formatPortalPaymentMovementType(movementType?: string | null): string {
    if (!isAllowedPortalPaymentType(movementType)) {
        return 'Movimiento Registrado';
    }
    return MOVEMENT_TYPE_LABELS[movementType];
}

export function formatPortalPaymentMethod(method?: string | null): string {
    const normalized = normalizePortalPaymentMethod(method);
    return PAYMENT_METHOD_LABELS[normalized];
}

export function formatPortalReceiptIndicator(hasReceiptRegistered?: boolean | null): string {
    return hasReceiptRegistered
        ? 'Comprobante registrado en atelier'
        : 'Registro contable verificado';
}

function toTimestampOrZero(value?: string | null): number {
    if (!value) return 0;
    const trimmed = String(value).trim();
    if (!trimmed) return 0;
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
        ? `${trimmed}T12:00:00-05:00`
        : trimmed;
    const ms = new Date(normalized).getTime();
    return Number.isFinite(ms) ? ms : 0;
}

function compareQuotesChronologicalDesc(
    a: PortalCommercialQuoteView,
    b: PortalCommercialQuoteView
): number {
    const aPrimaryTs =
        toTimestampOrZero(a.approved_at) ||
        toTimestampOrZero(a.created_at) ||
        toTimestampOrZero(a.valid_until);
    const bPrimaryTs =
        toTimestampOrZero(b.approved_at) ||
        toTimestampOrZero(b.created_at) ||
        toTimestampOrZero(b.valid_until);

    if (bPrimaryTs !== aPrimaryTs) {
        return bPrimaryTs - aPrimaryTs;
    }

    const aValidTs = toTimestampOrZero(a.valid_until);
    const bValidTs = toTimestampOrZero(b.valid_until);
    if (bValidTs !== aValidTs) {
        return bValidTs - aValidTs;
    }

    return b.id.localeCompare(a.id);
}

/**
 * Selecciona determinísticamente la cotización principal de una creación y agrupa
 * las anteriores sin duplicados, excluyendo siempre borradores ('draft'),
 * rechazadas ('rejected') o registros malformados.
 * Prioridad de selección principal: accepted > sent > expired, desempatando por
 * fecha más reciente e ID descendente.
 */
export function selectCreationQuotesSummary(
    quotes: readonly PortalCommercialQuoteView[],
    options?: { filterCreationId?: string | null }
): PortalCreationQuotesSelection {
    const emptyResult: PortalCreationQuotesSelection = {
        primaryQuote: null,
        historicalQuotes: [],
        activeAcceptedQuote: null,
        quoteLifecycleState: 'none',
        totalPublicQuotesCount: 0,
    };

    if (!Array.isArray(quotes) || quotes.length === 0) {
        return emptyResult;
    }

    let targetCreationLower: string | null = null;
    if (options?.filterCreationId !== undefined && options.filterCreationId !== null) {
        const cleanFilter = String(options.filterCreationId).trim();
        if (!isValidPortalUuid(cleanFilter)) {
            return emptyResult;
        }
        targetCreationLower = cleanFilter.toLowerCase();
    }

    const seenIds = new Set<string>();
    const validPublicQuotes: PortalCommercialQuoteView[] = [];

    for (const raw of quotes) {
        if (!raw || typeof raw !== 'object') continue;
        const cleanId = String(raw.id || '').trim();
        if (!isValidPortalUuid(cleanId)) continue;

        const idLower = cleanId.toLowerCase();
        if (seenIds.has(idLower)) continue;

        const statusLower = String(raw.status || '').trim().toLowerCase();
        if (!isPublicPortalQuoteStatus(statusLower)) {
            // Excluye estrictamente 'draft', 'rejected', 'cancelled' y desconocidos
            continue;
        }

        if (typeof raw.total_amount !== 'number' || !Number.isFinite(raw.total_amount) || raw.total_amount < 0) {
            continue;
        }

        const rawCreationId = raw.creation_id != null ? String(raw.creation_id).trim() : '';
        const cleanCreationId = isValidPortalUuid(rawCreationId) ? rawCreationId : null;

        if (targetCreationLower !== null) {
            if (!cleanCreationId || cleanCreationId.toLowerCase() !== targetCreationLower) {
                continue;
            }
        }

        seenIds.add(idLower);
        validPublicQuotes.push({
            ...raw,
            id: cleanId,
            creation_id: cleanCreationId,
            currency: normalizePortalCurrency(raw.currency),
            status: statusLower,
        });
    }

    if (validPublicQuotes.length === 0) {
        return emptyResult;
    }

    const ranked = [...validPublicQuotes].sort((a, b) => {
        const statusA = a.status as PortalQuotePublicStatus;
        const statusB = b.status as PortalQuotePublicStatus;
        const prioDiff = QUOTE_STATUS_PRIORITY[statusB] - QUOTE_STATUS_PRIORITY[statusA];
        if (prioDiff !== 0) return prioDiff;
        return compareQuotesChronologicalDesc(a, b);
    });

    const primaryQuote = ranked[0];
    const historicalQuotes = ranked.slice(1).sort(compareQuotesChronologicalDesc);
    const activeAcceptedQuote =
        ranked.find((q) => q.status === 'accepted') ?? null;

    return {
        primaryQuote,
        historicalQuotes,
        activeAcceptedQuote,
        quoteLifecycleState: primaryQuote.status as PortalQuotePublicStatus,
        totalPublicQuotesCount: ranked.length,
    };
}

function formatPaymentItem(payment: PortalPaymentView): PortalFormattedPaymentItem {
    const currency = normalizePortalCurrency(payment.currency);
    const movementType = payment.movement_type;
    const isRefund = movementType === 'refund';
    const paymentMethod = normalizePortalPaymentMethod(payment.payment_method);
    const hasReceipt = Boolean(payment.has_receipt_registered);
    const signedDisplayAmount = isRefund ? -Math.abs(payment.amount) : Math.abs(payment.amount);

    return {
        id: payment.id,
        creationId: payment.creation_id,
        quoteId: payment.quote_id,
        movementType,
        movementTypeLabel: formatPortalPaymentMovementType(movementType),
        isRefund,
        amount: Math.abs(payment.amount),
        currency,
        formattedAmount: formatPortalCurrencyAmount(signedDisplayAmount, currency),
        paymentMethod,
        paymentMethodLabel: formatPortalPaymentMethod(paymentMethod),
        referenceNumber:
            payment.reference_number && String(payment.reference_number).trim()
                ? String(payment.reference_number).trim()
                : null,
        movementDate: String(payment.movement_date || '').trim(),
        hasReceiptRegistered: hasReceipt,
        receiptStatusLabel: formatPortalReceiptIndicator(hasReceipt),
        createdAt: String(payment.created_at || '').trim(),
    };
}

/**
 * Particiona pagos válidos por moneda sin sumar jamás importes de monedas distintas
 * ni fabricar conversiones cambiarias. Excluye defensivamente movimientos fuera de
 * la lista blanca ('advance', 'installment', 'final_payment', 'refund') o montos <= 0.
 */
export function partitionPortalPaymentsByCurrency(
    payments: readonly PortalPaymentView[],
    options?: {
        filterCreationId?: string | null;
        primaryCurrency?: string | null;
    }
): {
    contractCurrencyBucket: PortalCurrencyPaymentBucket | null;
    alternateCurrencyBuckets: PortalCurrencyPaymentBucket[];
    allCurrencyBuckets: PortalCurrencyPaymentBucket[];
    totalValidMovementsCount: number;
    hasRefundMovements: boolean;
} {
    const empty = {
        contractCurrencyBucket: null,
        alternateCurrencyBuckets: [],
        allCurrencyBuckets: [],
        totalValidMovementsCount: 0,
        hasRefundMovements: false,
    };

    if (!Array.isArray(payments) || payments.length === 0) {
        return empty;
    }

    let targetCreationLower: string | null = null;
    if (options?.filterCreationId !== undefined && options.filterCreationId !== null) {
        const cleanFilter = String(options.filterCreationId).trim();
        if (!isValidPortalUuid(cleanFilter)) {
            return empty;
        }
        targetCreationLower = cleanFilter.toLowerCase();
    }

    const seenIds = new Set<string>();
    const validItems: PortalFormattedPaymentItem[] = [];

    for (const raw of payments) {
        if (!raw || typeof raw !== 'object') continue;
        // Defensa extra: si por error llegara un objeto con is_void === true, descartarlo fail-closed
        if ((raw as Record<string, unknown>).is_void === true) continue;

        const cleanId = String(raw.id || '').trim();
        const cleanCreationId = String(raw.creation_id || '').trim();
        if (!isValidPortalUuid(cleanId) || !isValidPortalUuid(cleanCreationId)) continue;

        if (targetCreationLower !== null && cleanCreationId.toLowerCase() !== targetCreationLower) {
            continue;
        }

        const idLower = cleanId.toLowerCase();
        if (seenIds.has(idLower)) continue;

        const typeLower = String(raw.movement_type || '').trim().toLowerCase();
        if (!isAllowedPortalPaymentType(typeLower)) {
            continue;
        }

        if (typeof raw.amount !== 'number' || !Number.isFinite(raw.amount) || raw.amount <= 0) {
            continue;
        }

        const rawQuoteId = raw.quote_id != null ? String(raw.quote_id).trim() : '';
        const cleanQuoteId = isValidPortalUuid(rawQuoteId) ? rawQuoteId : null;

        const movDate = String(raw.movement_date || '').trim();
        if (!movDate || toTimestampOrZero(movDate) === 0) continue;

        seenIds.add(idLower);
        validItems.push(
            formatPaymentItem({
                id: cleanId,
                creation_id: cleanCreationId,
                quote_id: cleanQuoteId,
                movement_type: typeLower,
                amount: raw.amount,
                currency: normalizePortalCurrency(raw.currency),
                payment_method: normalizePortalPaymentMethod(raw.payment_method),
                reference_number: raw.reference_number ?? null,
                movement_date: movDate,
                has_receipt_registered: Boolean(raw.has_receipt_registered),
                created_at: String(raw.created_at || ''),
            })
        );
    }

    if (validItems.length === 0) {
        return empty;
    }

    validItems.sort((a, b) => {
        const dateDiff = toTimestampOrZero(b.movementDate) - toTimestampOrZero(a.movementDate);
        if (dateDiff !== 0) return dateDiff;
        const createdDiff = toTimestampOrZero(b.createdAt) - toTimestampOrZero(a.createdAt);
        if (createdDiff !== 0) return createdDiff;
        return b.id.localeCompare(a.id);
    });

    const bucketMap = new Map<string, PortalFormattedPaymentItem[]>();
    for (const item of validItems) {
        const list = bucketMap.get(item.currency) || [];
        list.push(item);
        bucketMap.set(item.currency, list);
    }

    const primaryCurrencyNorm = options?.primaryCurrency
        ? normalizePortalCurrency(options.primaryCurrency)
        : null;

    const allCurrencyBuckets: PortalCurrencyPaymentBucket[] = Array.from(bucketMap.entries())
        .sort(([currA], [currB]) => {
            if (primaryCurrencyNorm) {
                if (currA === primaryCurrencyNorm && currB !== primaryCurrencyNorm) return -1;
                if (currB === primaryCurrencyNorm && currA !== primaryCurrencyNorm) return 1;
            }
            return currA.localeCompare(currB);
        })
        .map(([currency, items]) => ({
            currency,
            items,
            paymentsCount: items.filter((i) => !i.isRefund).length,
            refundsCount: items.filter((i) => i.isRefund).length,
        }));

    const contractCurrencyBucket = primaryCurrencyNorm
        ? allCurrencyBuckets.find((b) => b.currency === primaryCurrencyNorm) ?? null
        : null;

    const alternateCurrencyBuckets = primaryCurrencyNorm
        ? allCurrencyBuckets.filter((b) => b.currency !== primaryCurrencyNorm)
        : allCurrencyBuckets;

    return {
        contractCurrencyBucket,
        alternateCurrencyBuckets,
        allCurrencyBuckets,
        totalValidMovementsCount: validItems.length,
        hasRefundMovements: validItems.some((i) => i.isRefund),
    };
}

/**
 * Construye el estado financiero consultivo de una creación sin recalcular jamás
 * saldos fuera de M07:
 * - Toma advance_paid_amount y balance_pending_amount exclusivamente de los campos
 *   autoritativos de M07 proyectados en la cotización principal.
 * - Si existen pagos previos a la emisión de una cotización formal, presenta el
 *   estado conceptual 'payments_without_formal_quote' con saldos en null (sin
 *   inventar $0 ni cifras negativas).
 * - Si existen movimientos en una moneda distinta a la contractual, los aísla en
 *   alternateCurrencyBuckets sin mezclarlos ni convertirlos.
 */
export function buildCreationFinancialStatement(params: {
    creationId: string;
    quotes: readonly PortalCommercialQuoteView[];
    payments: readonly PortalPaymentView[];
}): PortalCreationFinancialStatement {
    const rawCreationId = String(params.creationId || '').trim();
    if (!isValidPortalUuid(rawCreationId)) {
        const emptyCopy = DISPLAY_STATE_COPY.empty_no_quote_no_payments;
        return {
            creationId: '',
            displayState: 'empty_no_quote_no_payments',
            statusBadgeLabel: emptyCopy.badge,
            editorialHeadline: emptyCopy.headline,
            editorialNote: emptyCopy.note,
            quotesSelection: {
                primaryQuote: null,
                historicalQuotes: [],
                activeAcceptedQuote: null,
                quoteLifecycleState: 'none',
                totalPublicQuotesCount: 0,
            },
            contractCurrency: null,
            quotedTotal: null,
            formattedQuotedTotal: '—',
            suggestedAdvanceAmount: null,
            formattedSuggestedAdvance: '—',
            authoritativePaidAmount: null,
            formattedAuthoritativePaid: '—',
            authoritativePendingBalance: null,
            formattedAuthoritativePendingBalance: '—',
            hasAuthoritativeM07Balance: false,
            contractCurrencyBucket: null,
            alternateCurrencyBuckets: [],
            allCurrencyBuckets: [],
            hasAlternateCurrencyPayments: false,
            hasRefundMovements: false,
            totalValidMovementsCount: 0,
        };
    }

    const quotesSelection = selectCreationQuotesSummary(params.quotes, {
        filterCreationId: rawCreationId,
    });
    const primaryQuote = quotesSelection.primaryQuote;
    const contractCurrency = primaryQuote ? normalizePortalCurrency(primaryQuote.currency) : null;

    const partitioned = partitionPortalPaymentsByCurrency(params.payments, {
        filterCreationId: rawCreationId,
        primaryCurrency: contractCurrency,
    });

    const quotedTotal =
        primaryQuote && typeof primaryQuote.total_amount === 'number' && Number.isFinite(primaryQuote.total_amount)
            ? primaryQuote.total_amount
            : null;

    const suggestedAdvanceAmount =
        primaryQuote &&
        typeof primaryQuote.advance_suggested_amount === 'number' &&
        Number.isFinite(primaryQuote.advance_suggested_amount)
            ? primaryQuote.advance_suggested_amount
            : null;

    // Regla estricta ACT-17 Decisión #7: jamás recalcular saldos en M09; usar solo valores autoritativos de M07
    const authoritativePaidAmount =
        primaryQuote &&
        typeof primaryQuote.advance_paid_amount === 'number' &&
        Number.isFinite(primaryQuote.advance_paid_amount)
            ? primaryQuote.advance_paid_amount
            : null;

    const authoritativePendingBalance =
        primaryQuote &&
        typeof primaryQuote.balance_pending_amount === 'number' &&
        Number.isFinite(primaryQuote.balance_pending_amount)
            ? primaryQuote.balance_pending_amount
            : null;

    const hasAuthoritativeM07Balance =
        authoritativePaidAmount !== null && authoritativePendingBalance !== null;

    let displayState: PortalFinancialDisplayState = 'empty_no_quote_no_payments';

    if (!primaryQuote) {
        displayState =
            partitioned.totalValidMovementsCount > 0
                ? 'payments_without_formal_quote'
                : 'empty_no_quote_no_payments';
    } else if (primaryQuote.status === 'expired') {
        displayState = 'quote_expired';
    } else if (primaryQuote.status === 'sent') {
        displayState = 'quote_sent_pending_decision';
    } else if (primaryQuote.status === 'accepted') {
        if (hasAuthoritativeM07Balance) {
            if (
                quotedTotal !== null &&
                quotedTotal > 0 &&
                authoritativePendingBalance <= 0 &&
                authoritativePaidAmount >= quotedTotal
            ) {
                displayState = 'quote_accepted_paid_in_full';
            } else if (authoritativePaidAmount > 0) {
                displayState = 'quote_accepted_partially_paid';
            } else {
                displayState = 'quote_accepted_unpaid';
            }
        } else {
            const hasContractPayments =
                (partitioned.contractCurrencyBucket?.paymentsCount ?? 0) > 0;
            displayState = hasContractPayments
                ? 'quote_accepted_partially_paid'
                : 'quote_accepted_unpaid';
        }
    }

    const copy = DISPLAY_STATE_COPY[displayState];

    return {
        creationId: rawCreationId,
        displayState,
        statusBadgeLabel: copy.badge,
        editorialHeadline: copy.headline,
        editorialNote: copy.note,
        quotesSelection,
        contractCurrency,
        quotedTotal,
        formattedQuotedTotal: formatPortalCurrencyAmount(quotedTotal, contractCurrency),
        suggestedAdvanceAmount,
        formattedSuggestedAdvance: formatPortalCurrencyAmount(
            suggestedAdvanceAmount,
            contractCurrency
        ),
        authoritativePaidAmount,
        formattedAuthoritativePaid: formatPortalCurrencyAmount(
            authoritativePaidAmount,
            contractCurrency
        ),
        authoritativePendingBalance,
        formattedAuthoritativePendingBalance: formatPortalCurrencyAmount(
            authoritativePendingBalance,
            contractCurrency
        ),
        hasAuthoritativeM07Balance,
        contractCurrencyBucket: partitioned.contractCurrencyBucket,
        alternateCurrencyBuckets: partitioned.alternateCurrencyBuckets,
        allCurrencyBuckets: partitioned.allCurrencyBuckets,
        hasAlternateCurrencyPayments: partitioned.alternateCurrencyBuckets.length > 0,
        hasRefundMovements: partitioned.hasRefundMovements,
        totalValidMovementsCount: partitioned.totalValidMovementsCount,
    };
}
