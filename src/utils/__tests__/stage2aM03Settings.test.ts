// ==============================================================================
// ATELIER DIGITAL — PRUEBAS ETAPA 2A (C1): INTEGRACIÓN CONFIGURACIÓN -> M03
// Archivo: src/utils/__tests__/stage2aM03Settings.test.ts
// ==============================================================================
// Cubre de forma aislada (sin escrituras remotas ni mutación de datos reales):
// - S2A-T01: Prellenado de nueva cotización desde AtelierSettings sin propuesta
//            (moneda, anticipo, IVA, validez, entrega, términos e instrucciones).
// - S2A-T02: Precedencia estricta con activeProposal (currency, materials_cost,
//            labor_cost preservados frente a settings vigentes).
// - S2A-T03: Corrección del bug de anticipo 0% (jamás se convierte en 50%) y
//            soporte decimal con '.' y ',' en porcentajes y monedas COP/USD.
// - S2A-T04: createQuote() + normalizeQuoteRow() persisten y normalizan
//            estimated_delivery_days, payment_instructions y anticipo 0% sin
//            alterar cotizaciones históricas con columnas nulas.
// - S2A-T05: Inmutabilidad del PDF A4 (PrintableQuoteModal) y aislamiento M09:
//            el PDF usa exclusivamente los datos persistidos de la cotización y
//            nunca lee parámetros comerciales vigentes de settings.
// ==============================================================================

import { test, expect } from '@playwright/test';
import {
    buildQuoteInitialFormState,
    computeQuoteCalculation,
    computeValidUntilIsoDate,
    parseOptionalQuotePositiveInt,
    parseQuotePercent,
    resolvePrintableQuoteSnapshot,
} from '../quoteDefaults';
import {
    calculateQuote,
    createQuote,
    normalizeQuoteRow,
} from '../../services/commercialService';
import { DEFAULT_ATELIER_SETTINGS } from '../../services/settingsService';
import { AtelierSettings } from '../../types/settings';
import { CommercialQuote, DesignProposal } from '../../types/commercial';

function readWorkspaceFile(relativePath: string): string {
    const proc = (
        globalThis as unknown as {
            process?: {
                cwd: () => string;
                getBuiltinModule?: (name: string) => unknown;
            };
        }
    ).process;
    if (!proc?.getBuiltinModule) {
        throw new Error('Node process.getBuiltinModule no disponible en entorno de test.');
    }
    const fsMod = proc.getBuiltinModule('fs') as {
        readFileSync: (filePath: string, encoding: string) => string;
    };
    const pathMod = proc.getBuiltinModule('path') as {
        join: (...parts: string[]) => string;
    };
    return fsMod.readFileSync(pathMod.join(proc.cwd(), relativePath), 'utf8');
}

function buildCustomSettings(overrides: Partial<AtelierSettings> = {}): AtelierSettings {
    return {
        ...DEFAULT_ATELIER_SETTINGS,
        currency: 'USD',
        default_advance_pct: 40,
        default_tax_rate_pct: 19,
        default_quote_validity_days: 20,
        default_delivery_days: 45,
        default_quote_terms: '1. Anticipo del 40%.\n2. Entrega en 45 días.',
        default_payment_instructions: 'Bancolombia Ahorros 001-234567-89 · Titular Atelier BKC',
        ...overrides,
    };
}

function buildMockProposal(overrides: Partial<DesignProposal> = {}): DesignProposal {
    return {
        id: '11111111-1111-4111-8111-111111111111',
        creation_id: '22222222-2222-4222-8222-222222222222',
        proposal_number: 'PROP-2026-001',
        version: 2,
        title: 'Propuesta Gala Alta Costura',
        status: 'approved',
        currency: 'USD',
        snapshot: {
            currency: 'USD',
            materials_cost: 650,
            labor_cost: 1200,
            estimated_total: 1850,
            snapshot_date: '2026-12-01T10:00:00.000Z',
            materials: [],
            labor: [],
        },
        created_at: '2026-12-01T10:00:00.000Z',
        updated_at: '2026-12-01T10:00:00.000Z',
        ...overrides,
    };
}

function createIsolatedQuoteDbMock() {
    const insertedQuotes: Record<string, unknown>[] = [];
    const insertedItems: Record<string, unknown>[] = [];

    const dbClient = {
        from(table: string) {
            if (table === 'commercial_quotes') {
                return {
                    insert(payload: Record<string, unknown>) {
                        insertedQuotes.push(payload);
                        const savedRow = {
                            id: '33333333-3333-4333-8333-333333333333',
                            created_at: '2026-12-05T15:00:00.000Z',
                            updated_at: '2026-12-05T15:00:00.000Z',
                            ...payload,
                        };
                        return {
                            select() {
                                return {
                                    async single() {
                                        return { data: savedRow, error: null };
                                    },
                                };
                            },
                        };
                    },
                    delete() {
                        return {
                            eq: async () => ({ error: null }),
                        };
                    },
                };
            }
            if (table === 'commercial_quote_items') {
                return {
                    async insert(rows: Record<string, unknown>[]) {
                        insertedItems.push(...rows);
                        return { error: null };
                    },
                };
            }
            if (table === 'creation_proposals') {
                return {
                    select() {
                        return {
                            eq() {
                                return {
                                    async maybeSingle() {
                                        return { data: null, error: null };
                                    },
                                };
                            },
                        };
                    },
                };
            }
            throw new Error(`Tabla inesperada en mock Stage 2A: ${table}`);
        },
    };

    return { dbClient, insertedQuotes, insertedItems };
}

test.describe('Etapa 2A (C1) — Integración Centro de Configuración -> M03 y PDF A4', () => {
    test('S2A-T01: Prellena nueva cotización desde AtelierSettings sin propuesta activa', () => {
        const settings = buildCustomSettings();
        const initial = buildQuoteInitialFormState(settings, null);

        expect(initial.currency).toBe('USD');
        expect(initial.materialsSubtotal).toBe('0');
        expect(initial.laborSubtotal).toBe('850000');
        expect(initial.discountPercentage).toBe('0');
        expect(initial.taxPercentage).toBe('19');
        expect(initial.suggestedAdvancePercentage).toBe('40');
        expect(initial.validDays).toBe('20');
        expect(initial.estimatedDeliveryDays).toBe('45');
        expect(initial.terms).toBe('1. Anticipo del 40%.\n2. Entrega en 45 días.');
        expect(initial.paymentInstructions).toBe(
            'Bancolombia Ahorros 001-234567-89 · Titular Atelier BKC',
        );

        // Validez en fecha Bogotá sin desvío UTC en horas nocturnas (2026-12-05T02:30:00Z = 2026-12-04 Bogotá)
        const bogotaEveningRef = new Date('2026-12-05T02:30:00.000Z');
        expect(computeValidUntilIsoDate(20, bogotaEveningRef)).toBe('2026-12-24');
    });

    test('S2A-T02: Respeta estrictamente activeProposal.currency, materials_cost y labor_cost sobre settings', () => {
        // Settings en COP, propuesta aprobada en USD con costos definidos
        const copSettings = buildCustomSettings({
            currency: 'COP',
            default_advance_pct: 35,
            default_tax_rate_pct: 0,
            default_quote_validity_days: 10,
            default_delivery_days: 25,
        });
        const usdProposal = buildMockProposal({
            currency: 'USD',
            snapshot: {
                currency: 'USD',
                materials_cost: 420.5,
                labor_cost: 980.25,
                estimated_total: 1400.75,
                snapshot_date: '2026-12-01T10:00:00.000Z',
                materials: [],
                labor: [],
            },
        });

        const initial = buildQuoteInitialFormState(copSettings, usdProposal);

        // Moneda y costos provienen de la propuesta origen (no de settings)
        expect(initial.currency).toBe('USD');
        expect(initial.materialsSubtotal).toBe('420.5');
        expect(initial.laborSubtotal).toBe('980.25');

        // Condiciones comerciales provienen de settings (editables por cotización)
        expect(initial.suggestedAdvancePercentage).toBe('35');
        expect(initial.taxPercentage).toBe('0');
        expect(initial.validDays).toBe('10');
        expect(initial.estimatedDeliveryDays).toBe('25');
    });

    test('S2A-T03: Corrige bug de anticipo 0% (nunca convierte 0 en 50%) y soporta decimales', () => {
        // 1) Configuración con 0% de anticipo
        const zeroAdvanceSettings = buildCustomSettings({
            currency: 'COP',
            default_advance_pct: 0,
            default_tax_rate_pct: 19.5,
        });
        const initial = buildQuoteInitialFormState(zeroAdvanceSettings, null);
        expect(initial.suggestedAdvancePercentage).toBe('0');
        expect(initial.taxPercentage).toBe('19.5');

        // 2) parseQuotePercent con '0', 0, '', '19,5'
        expect(parseQuotePercent('0', 50)).toBe(0);
        expect(parseQuotePercent(0, 50)).toBe(0);
        expect(parseQuotePercent('', 0)).toBe(0);
        expect(parseQuotePercent('19,5', 0)).toBe(19.5);

        // 3) computeQuoteCalculation con 0% anticipo
        const calcZero = computeQuoteCalculation({
            materialsSubtotal: 1000000,
            laborSubtotal: 1000000,
            discountPercentage: 0,
            taxPercentage: 0,
            suggestedAdvancePercentage: 0,
            currency: 'COP',
        });
        expect(calcZero.total).toBe(2000000);
        expect(calcZero.suggested_advance_percentage).toBe(0);
        expect(calcZero.suggested_advance_amount).toBe(0);

        // 4) calculateQuote (commercialService) con 0% anticipo explícito
        const svcZero = calculateQuote(500, 1500, 10, 19, 0, 'USD');
        expect(svcZero.subtotal).toBe(2000);
        expect(svcZero.discount_amount).toBe(200);
        expect(svcZero.tax_amount).toBe(342);
        expect(svcZero.total).toBe(2142);
        expect(svcZero.suggested_advance_percentage).toBe(0);
        expect(svcZero.suggested_advance_amount).toBe(0);

        // 5) parseOptionalQuotePositiveInt permite omitir plazo vacío
        expect(parseOptionalQuotePositiveInt('')).toBeNull();
        expect(parseOptionalQuotePositiveInt('0')).toBeNull();
        expect(parseOptionalQuotePositiveInt('30')).toBe(30);
    });

    test('S2A-T04: createQuote() persiste estimated_delivery_days, payment_instructions y anticipo 0% sin alterar históricos', async () => {
        const mock = createIsolatedQuoteDbMock();
        const calc = computeQuoteCalculation({
            materialsSubtotal: 400000,
            laborSubtotal: 1600000,
            discountPercentage: 0,
            taxPercentage: 0,
            suggestedAdvancePercentage: 0,
            currency: 'COP',
        });

        const { data, error } = await createQuote(
            {
                creation_id: '22222222-2222-4222-8222-222222222222',
                proposal_id: null,
                currency: 'COP',
                calculation: calc,
                proposal_snapshot: null,
                client_name_snapshot: 'Clienta Prueba Aislada',
                client_id_snapshot: null,
                creation_name_snapshot: 'Vestido Prueba S2A',
                valid_until: '2026-12-25',
                estimated_delivery_days: 42,
                terms_and_conditions: 'Términos específicos de esta cotización.',
                payment_instructions: 'Transferencia cuenta empresarial #9988',
                notes: 'Nota interna',
            },
            { dbClient: mock.dbClient },
        );

        expect(error).toBeNull();
        expect(data).not.toBeNull();
        expect(mock.insertedQuotes.length).toBe(1);

        const inserted = mock.insertedQuotes[0];
        expect(inserted.estimated_delivery_days).toBe(42);
        expect(inserted.payment_instructions).toBe('Transferencia cuenta empresarial #9988');
        expect(inserted.advance_suggested_amount).toBe(0);

        const snap = inserted.snapshot_data as Record<string, unknown>;
        expect(snap.suggested_advance_percentage).toBe(0);
        expect(snap.suggested_advance_amount).toBe(0);
        expect(snap.estimated_delivery_days).toBe(42);
        expect(snap.payment_instructions).toBe('Transferencia cuenta empresarial #9988');

        // Normalización de respuesta creada
        expect(data!.estimated_delivery_days).toBe(42);
        expect(data!.payment_instructions).toBe('Transferencia cuenta empresarial #9988');
        expect(data!.calculation.suggested_advance_percentage).toBe(0);
        expect(data!.calculation.suggested_advance_amount).toBe(0);

        // Cotización histórica sin estimated_delivery_days ni payment_instructions y con anticipo 0% sin snapshot
        const historicalRow = normalizeQuoteRow({
            id: '44444444-4444-4444-8444-444444444444',
            creation_id: '22222222-2222-4222-8222-222222222222',
            quote_number: 'COT-2025-0009',
            status: 'accepted',
            currency: 'COP',
            subtotal_gross: 1500000,
            discount_amount: 0,
            tax_rate_pct: 0,
            tax_amount: 0,
            total_price: 1500000,
            advance_suggested_amount: 0,
            client_name_snapshot: 'Clienta Histórica',
            creation_name_snapshot: 'Prenda Histórica',
            valid_until: '2025-11-30',
            estimated_delivery_days: null,
            payment_instructions: null,
            terms_and_conditions: 'Términos históricos 2025.',
            created_at: '2025-11-15T10:00:00.000Z',
            updated_at: '2025-11-15T10:00:00.000Z',
        });

        expect(historicalRow.estimated_delivery_days).toBeNull();
        expect(historicalRow.payment_instructions).toBeNull();
        expect(historicalRow.terms_and_conditions).toBe('Términos históricos 2025.');
        expect(historicalRow.calculation.suggested_advance_percentage).toBe(0);
        expect(historicalRow.calculation.suggested_advance_amount).toBe(0);
    });

    test('S2A-T05: PDF A4 usa exclusivamente datos persistidos de la cotización (nunca settings.default_*)', () => {
        // 1) Cotización histórica con campos nulos: resolvePrintableQuoteSnapshot no inyecta defaults vigentes
        const historicalQuote: CommercialQuote = {
            id: '55555555-5555-4555-8555-555555555555',
            creation_id: '22222222-2222-4222-8222-222222222222',
            quote_number: 'COT-2025-0001',
            status: 'sent',
            currency: 'USD',
            calculation: {
                materials_subtotal: 300,
                labor_subtotal: 700,
                subtotal: 1000,
                discount_percentage: 0,
                discount_amount: 0,
                tax_percentage: 0,
                tax_amount: 0,
                total: 1000,
                suggested_advance_percentage: 0,
                suggested_advance_amount: 0,
            },
            client_name_snapshot: 'Clienta Histórica USD',
            creation_name_snapshot: 'Vestido Histórico',
            valid_until: '2025-12-31',
            estimated_delivery_days: null,
            payment_instructions: null,
            terms_and_conditions: 'Cláusulas congeladas 2025.',
            created_at: '2025-12-01T10:00:00.000Z',
            updated_at: '2025-12-01T10:00:00.000Z',
        };

        const resolvedHist = resolvePrintableQuoteSnapshot(historicalQuote);
        expect(resolvedHist.currency).toBe('USD');
        expect(resolvedHist.estimatedDeliveryDays).toBeNull();
        expect(resolvedHist.paymentInstructions).toBeNull();
        expect(resolvedHist.termsAndConditions).toBe('Cláusulas congeladas 2025.');
        expect(resolvedHist.hasAdvance).toBe(false);
        expect(resolvedHist.advancePercentage).toBe(0);
        expect(resolvedHist.advanceAmount).toBe(0);
        expect(resolvedHist.balancePercentage).toBe(100);
        expect(resolvedHist.balanceAmount).toBe(1000);

        // 2) Cotización nueva con plazo e instrucciones congeladas
        const newQuote: CommercialQuote = {
            ...historicalQuote,
            id: '66666666-6666-4666-8666-666666666666',
            quote_number: 'COT-2026-0042',
            currency: 'COP',
            calculation: {
                ...historicalQuote.calculation,
                total: 2000000,
                suggested_advance_percentage: 30,
                suggested_advance_amount: 600000,
            },
            estimated_delivery_days: 35,
            payment_instructions: 'Cuenta Ahorros Bancolombia #1234',
        };
        const resolvedNew = resolvePrintableQuoteSnapshot(newQuote);
        expect(resolvedNew.estimatedDeliveryDays).toBe(35);
        expect(resolvedNew.paymentInstructions).toBe('Cuenta Ahorros Bancolombia #1234');
        expect(resolvedNew.hasAdvance).toBe(true);
        expect(resolvedNew.advancePercentage).toBe(30);
        expect(resolvedNew.balancePercentage).toBe(70);
        expect(resolvedNew.advanceAmount).toBe(600000);
        expect(resolvedNew.balanceAmount).toBe(1400000);

        // 3) Auditoría estática de PrintableQuoteModal.tsx y QuoteEditorModal.tsx
        const pdfSource = readWorkspaceFile('src/components/commercial/PrintableQuoteModal.tsx');
        expect(pdfSource).toContain('resolvePrintableQuoteSnapshot(quote)');
        expect(pdfSource).toContain('persisted.estimatedDeliveryDays');
        expect(pdfSource).toContain('persisted.paymentInstructions');
        expect(pdfSource).not.toContain('default_delivery_days');
        expect(pdfSource).not.toContain('default_payment_instructions');
        expect(pdfSource).not.toContain('default_quote_terms');
        expect(pdfSource).not.toContain('default_advance_pct');
        expect(pdfSource).not.toContain('default_tax_rate_pct');
        expect(pdfSource).not.toContain('default_quote_validity_days');

        const editorSource = readWorkspaceFile('src/components/commercial/QuoteEditorModal.tsx');
        expect(editorSource).toContain('useAtelierSettings');
        expect(editorSource).toContain('buildQuoteInitialFormState');
        expect(editorSource).toContain('estimated_delivery_days');
        expect(editorSource).toContain('payment_instructions');
        expect(editorSource).not.toContain('parseFloat(suggestedAdvancePercentage) || 50');

        const quotesTabSource = readWorkspaceFile('src/components/commercial/CreationQuotesTab.tsx');
        expect(quotesTabSource).not.toContain('Anticipo 50%:');
        expect(quotesTabSource).toContain('quote.calculation.suggested_advance_percentage');
    });
});
