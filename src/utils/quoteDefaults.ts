// ==============================================================================
// ATELIER DIGITAL — HELPERS PUROS DE INTEGRACIÓN CONFIGURACIÓN -> M03 (ETAPA 2A)
// Archivo: src/utils/quoteDefaults.ts
// ==============================================================================
// Reglas canónicas:
// 1. Prellena nuevas cotizaciones desde AtelierSettings sin alterar históricos.
// 2. Respeta estrictamente activeProposal.currency, materials_cost y labor_cost.
// 3. Corrige el bug de anticipo 0%: jamás convierte 0 en 50%.
// 4. Resuelve el documento PDF A4 exclusivamente desde los datos persistidos de
//    la cotización (nunca desde parámetros comerciales vigentes de settings).
// ==============================================================================

import {
    CommercialCurrency,
    CommercialQuote,
    DesignProposal,
    QuoteCalculation,
} from '../types/commercial';
import { AtelierSettings } from '../types/settings';
import { DEFAULT_ATELIER_SETTINGS } from '../services/settingsService';
import { extractBogotaIsoDate } from './fittingDates';

export interface QuoteEditorInitialState {
    currency: CommercialCurrency;
    materialsSubtotal: string;
    laborSubtotal: string;
    discountPercentage: string;
    taxPercentage: string;
    suggestedAdvancePercentage: string;
    validDays: string;
    estimatedDeliveryDays: string;
    terms: string;
    paymentInstructions: string;
}

export interface ComputeQuoteCalculationInput {
    materialsSubtotal: number;
    laborSubtotal: number;
    discountPercentage: number;
    taxPercentage: number;
    suggestedAdvancePercentage: number;
    currency: CommercialCurrency;
}

export interface ResolvedPrintableQuoteSnapshot {
    currency: CommercialCurrency;
    estimatedDeliveryDays: number | null;
    paymentInstructions: string | null;
    termsAndConditions: string | null;
    advancePercentage: number;
    balancePercentage: number;
    advanceAmount: number;
    balanceAmount: number;
    hasAdvance: boolean;
}

export function roundAmountByCurrency(value: number, currency: CommercialCurrency): number {
    const safe = Number.isFinite(value) ? value : 0;
    return currency === 'USD' ? Math.round(safe * 100) / 100 : Math.round(safe);
}

/**
 * Parsea porcentajes [0, 100] soportando '.' y ',' sin convertir jamás 0 en 50.
 * Si el texto está vacío o no es finito, usa fallbackIfEmpty (por defecto 0).
 */
export function parseQuotePercent(
    raw: string | number | null | undefined,
    fallbackIfEmpty: number = 0,
): number {
    if (typeof raw === 'number') {
        if (!Number.isFinite(raw)) return Math.min(100, Math.max(0, fallbackIfEmpty));
        return Math.round(Math.min(100, Math.max(0, raw)) * 100) / 100;
    }
    const cleaned = String(raw ?? '')
        .trim()
        .replace(',', '.');
    if (cleaned === '' || cleaned === '.') {
        return Math.round(Math.min(100, Math.max(0, fallbackIfEmpty)) * 100) / 100;
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) {
        return Math.round(Math.min(100, Math.max(0, fallbackIfEmpty)) * 100) / 100;
    }
    return Math.round(Math.min(100, Math.max(0, parsed)) * 100) / 100;
}

/**
 * Parsea un monto numérico no negativo soportando '.' y ','.
 */
export function parseQuoteNonNegativeAmount(raw: string | number | null | undefined): number {
    if (typeof raw === 'number') {
        return Number.isFinite(raw) && raw > 0 ? raw : 0;
    }
    const cleaned = String(raw ?? '')
        .trim()
        .replace(',', '.');
    if (!cleaned || cleaned === '.') return 0;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Parsea un entero positivo obligatorio (p. ej. validez en días), con rango acotado.
 */
export function parseQuotePositiveInt(
    raw: string | number | null | undefined,
    fallback: number,
    min: number = 1,
    max: number = 365,
): number {
    const num =
        typeof raw === 'number'
            ? raw
            : Number.parseInt(String(raw ?? '').trim(), 10);
    if (!Number.isFinite(num) || num < min) {
        return Math.min(max, Math.max(min, Math.round(fallback)));
    }
    return Math.min(max, Math.round(num));
}

/**
 * Parsea un entero positivo opcional (p. ej. plazo estimado de entrega).
 * Retorna null si viene vacío o inválido (para permitir omitirlo conscientemente).
 */
export function parseOptionalQuotePositiveInt(
    raw: string | number | null | undefined,
    min: number = 1,
    max: number = 365,
): number | null {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === 'string' && raw.trim() === '') return null;
    const num =
        typeof raw === 'number'
            ? raw
            : Number.parseInt(String(raw).trim(), 10);
    if (!Number.isFinite(num) || num < min) return null;
    return Math.min(max, Math.round(num));
}

/**
 * Construye el estado inicial de una NUEVA cotización combinando:
 * - Propuesta origen (prioridad estricta sobre currency, materials_cost y labor_cost).
 * - Parámetros comerciales vigentes de AtelierSettings (todos editables antes de emitir).
 */
export function buildQuoteInitialFormState(
    settings?: Partial<AtelierSettings> | null,
    activeProposal?: DesignProposal | null,
): QuoteEditorInitialState {
    const base = {
        ...DEFAULT_ATELIER_SETTINGS,
        ...(settings || {}),
    };

    const settingsCurrency: CommercialCurrency = base.currency === 'USD' ? 'USD' : 'COP';
    const proposalCurrency = activeProposal?.currency || activeProposal?.snapshot?.currency || null;
    const resolvedCurrency: CommercialCurrency = activeProposal
        ? proposalCurrency === 'USD' || proposalCurrency === 'COP'
            ? proposalCurrency
            : settingsCurrency
        : settingsCurrency;

    const materialsSubtotal = activeProposal
        ? String(activeProposal.snapshot?.materials_cost ?? 0)
        : '0';
    const laborSubtotal = activeProposal
        ? String(activeProposal.snapshot?.labor_cost ?? 0)
        : '850000';

    const advancePct = parseQuotePercent(
        base.default_advance_pct,
        DEFAULT_ATELIER_SETTINGS.default_advance_pct,
    );
    const taxPct = parseQuotePercent(
        base.default_tax_rate_pct,
        DEFAULT_ATELIER_SETTINGS.default_tax_rate_pct,
    );
    const validDays = parseQuotePositiveInt(
        base.default_quote_validity_days,
        DEFAULT_ATELIER_SETTINGS.default_quote_validity_days,
    );
    const deliveryDays = parseQuotePositiveInt(
        base.default_delivery_days,
        DEFAULT_ATELIER_SETTINGS.default_delivery_days,
    );

    const terms =
        typeof base.default_quote_terms === 'string'
            ? base.default_quote_terms
            : DEFAULT_ATELIER_SETTINGS.default_quote_terms;
    const paymentInstructions =
        typeof base.default_payment_instructions === 'string'
            ? base.default_payment_instructions
            : '';

    return {
        currency: resolvedCurrency,
        materialsSubtotal,
        laborSubtotal,
        discountPercentage: '0',
        taxPercentage: String(taxPct),
        suggestedAdvancePercentage: String(advancePct),
        validDays: String(validDays),
        estimatedDeliveryDays: String(deliveryDays),
        terms,
        paymentInstructions,
    };
}

/**
 * Calcula los totales de la cotización respetando 0% de anticipo sin coerción a 50%.
 */
export function computeQuoteCalculation(input: ComputeQuoteCalculationInput): QuoteCalculation {
    const currency: CommercialCurrency = input.currency === 'USD' ? 'USD' : 'COP';
    const matVal = Number.isFinite(input.materialsSubtotal) && input.materialsSubtotal > 0
        ? input.materialsSubtotal
        : 0;
    const labVal = Number.isFinite(input.laborSubtotal) && input.laborSubtotal > 0
        ? input.laborSubtotal
        : 0;
    const subtotal = roundAmountByCurrency(matVal + labVal, currency);

    const discPct = parseQuotePercent(input.discountPercentage, 0);
    const discountAmount = roundAmountByCurrency((subtotal * discPct) / 100, currency);
    const subtotalAfterDiscount = roundAmountByCurrency(subtotal - discountAmount, currency);

    const taxPct = parseQuotePercent(input.taxPercentage, 0);
    const taxAmount = roundAmountByCurrency((subtotalAfterDiscount * taxPct) / 100, currency);

    const total = roundAmountByCurrency(subtotalAfterDiscount + taxAmount, currency);

    // Regla crítica Etapa 2A: 0% es un anticipo válido; jamás convertir 0 en 50%.
    const advPct = parseQuotePercent(input.suggestedAdvancePercentage, 0);
    const suggestedAdvanceAmount = roundAmountByCurrency((total * advPct) / 100, currency);

    return {
        materials_subtotal: matVal,
        labor_subtotal: labVal,
        subtotal,
        discount_percentage: discPct,
        discount_amount: discountAmount,
        tax_percentage: taxPct,
        tax_amount: taxAmount,
        total,
        suggested_advance_percentage: advPct,
        suggested_advance_amount: suggestedAdvanceAmount,
    };
}

/**
 * Calcula la fecha YYYY-MM-DD de vigencia en zona horaria de Bogotá (sin desvío UTC).
 */
export function computeValidUntilIsoDate(
    validDays: number,
    referenceDate: Date = new Date(),
): string {
    const safeDays = parseQuotePositiveInt(validDays, DEFAULT_ATELIER_SETTINGS.default_quote_validity_days);
    const bogotaToday = extractBogotaIsoDate(referenceDate.toISOString());
    const [y, m, d] = bogotaToday
        ? bogotaToday.split('-').map((part) => Number.parseInt(part, 10))
        : [referenceDate.getUTCFullYear(), referenceDate.getUTCMonth() + 1, referenceDate.getUTCDate()];
    const targetUtc = new Date(Date.UTC(y, m - 1, d + safeDays));
    const yy = targetUtc.getUTCFullYear();
    const mm = String(targetUtc.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(targetUtc.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
}

/**
 * Resuelve exclusivamente desde la cotización persistida todos los campos
 * comerciales mostrados en el documento A4 (jamás lee settings.default_*).
 */
export function resolvePrintableQuoteSnapshot(
    quote: CommercialQuote,
): ResolvedPrintableQuoteSnapshot {
    const currency: CommercialCurrency = quote.currency === 'USD' ? 'USD' : 'COP';
    const calc = quote.calculation;
    const total = Number.isFinite(calc?.total) ? calc.total : 0;
    const advancePercentage = parseQuotePercent(calc?.suggested_advance_percentage, 0);
    const balancePercentage = Math.round(Math.max(0, 100 - advancePercentage) * 100) / 100;
    const advanceAmount =
        advancePercentage === 0
            ? 0
            : roundAmountByCurrency(
                  Number.isFinite(calc?.suggested_advance_amount)
                      ? calc.suggested_advance_amount
                      : (total * advancePercentage) / 100,
                  currency,
              );
    const balanceAmount = roundAmountByCurrency(Math.max(0, total - advanceAmount), currency);

    const estimatedDeliveryDays = parseOptionalQuotePositiveInt(quote.estimated_delivery_days);
    const paymentInstructions =
        typeof quote.payment_instructions === 'string' && quote.payment_instructions.trim().length > 0
            ? quote.payment_instructions.trim()
            : null;
    const termsAndConditions =
        typeof quote.terms_and_conditions === 'string' && quote.terms_and_conditions.trim().length > 0
            ? quote.terms_and_conditions.trim()
            : null;

    return {
        currency,
        estimatedDeliveryDays,
        paymentInstructions,
        termsAndConditions,
        advancePercentage,
        balancePercentage,
        advanceAmount,
        balanceAmount,
        hasAdvance: advancePercentage > 0,
    };
}
