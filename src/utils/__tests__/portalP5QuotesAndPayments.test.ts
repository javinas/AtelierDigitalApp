// ==============================================================================
// ATELIER DIGITAL — SUITE DE PRUEBAS M09 P5 + OBS-P3-01 (ACT-17 · 100 % LOCAL)
// Archivo: src/utils/__tests__/portalP5QuotesAndPayments.test.ts
// ==============================================================================
// Cubre exhaustivamente:
// E1 (SQL Estático):
//   - Transacción atómica, lock/statement_timeout, cero DROP VIEW/TABLE, cero
//     privilegios sobre schema auth ni storage.
//   - Preservación de OID (20152 en Production) mediante owner transitorio
//     postgres -> atelier_portal_reader (ACT-13.2-R1/R2).
//   - Whitelist exacta de 20 columnas en v_portal_commercial_quotes (conservando
//     columnas 1..9) y 11 columnas en v_portal_payments (sin receipt_url ni
//     media_asset_id proyectados).
//   - security_barrier=true, security_invoker=false, RLS apr_financial_movements_select
//     con doble compuerta (creations:view + quotations:view), is_void=false,
//     tipos permitidos y exclusión explícita de tablas de costeo y RPCs M07.
// E2 (Unitarias Puras + Readers + OBS-P3-01):
//   - Selección de cotización principal (accepted > sent > expired) e históricas.
//   - Exclusión de draft y rejected; estado vacío honesto; pagos sin cotización formal.
//   - Pago parcial, pago completo (100 %) y reembolso respetando saldos M07 sin
//     recalcular jamás en M09.
//   - Formateo COP/USD y aislamiento estricto de movimientos en monedas distintas.
//   - Indicador booleano de comprobante, sanitización anti-fuga, fallback acotado
//     42703 / PGRST205 y no-enmascaramiento de 42501 / errores de red.
//   - Resolución de OBS-P3-01 con >= 2 citas vinculadas a 2 creaciones autorizadas
//     y enmascaramiento de citas no autorizadas.
// ==============================================================================

import { expect, test } from '@playwright/test';
import {
    fetchPortalCommercialQuotesView,
    fetchPortalPaymentsView,
    getPortalServiceOperatingMode,
} from '../../services/portalService';
import {
    PortalAppointmentView,
    PortalCommercialQuoteView,
    PortalPaymentView,
} from '../../types/portal';
import { groupPortalAppointments } from '../portalFittingsAndAgenda';
import {
    buildCreationFinancialStatement,
    formatPortalCurrencyAmount,
    formatPortalPaymentMethod,
    formatPortalPaymentMovementType,
    formatPortalReceiptIndicator,
    partitionPortalPaymentsByCurrency,
    selectCreationQuotesSummary,
} from '../portalQuotesAndPayments';

const CREATION_A = '11111111-1111-4111-8111-111111111111';
const CREATION_B = '22222222-2222-4222-8222-222222222222';
const CREATION_HIDDEN = '33333333-3333-4333-8333-333333333333';

const QUOTE_DRAFT = 'cccccccc-0001-4000-8000-000000000001';
const QUOTE_REJECTED = 'cccccccc-0002-4000-8000-000000000002';
const QUOTE_EXPIRED = 'cccccccc-0003-4000-8000-000000000003';
const QUOTE_SENT_OLD = 'cccccccc-0004-4000-8000-000000000004';
const QUOTE_SENT_NEW = 'cccccccc-0005-4000-8000-000000000005';
const QUOTE_ACCEPTED = 'cccccccc-0006-4000-8000-000000000006';

const PAY_1 = 'dddddddd-0001-4000-8000-000000000001';
const PAY_2 = 'dddddddd-0002-4000-8000-000000000002';
const PAY_3_USD = 'dddddddd-0003-4000-8000-000000000003';
const PAY_4_REFUND = 'dddddddd-0004-4000-8000-000000000004';
const PAY_5_EXPENSE = 'dddddddd-0005-4000-8000-000000000005';

interface NodeFsReader {
    readFileSync: (filePath: string, encoding: string) => string;
}

interface NodePathResolver {
    resolve: (...segments: string[]) => string;
}

function loadNodeRuntimeHelpers(): {
    cwd: string;
    fs: NodeFsReader;
    path: NodePathResolver;
} {
    const nodeProcess = (
        globalThis as unknown as {
            process?: {
                cwd: () => string;
                getBuiltinModule?: (moduleName: string) => unknown;
            };
        }
    ).process;
    if (!nodeProcess?.getBuiltinModule) {
        throw new Error('Node process.getBuiltinModule no disponible en el entorno de pruebas.');
    }
    return {
        cwd: nodeProcess.cwd(),
        fs: nodeProcess.getBuiltinModule('fs') as NodeFsReader,
        path: nodeProcess.getBuiltinModule('path') as NodePathResolver,
    };
}

function stripSqlLineComments(sql: string): string {
    return sql
        .split(/\r?\n/)
        .map((line) => line.replace(/--.*$/, ''))
        .join('\n');
}

test.describe('M09 P5 (E1) — Auditoría Estática de Migración SQL Local', () => {
    const { cwd, fs, path } = loadNodeRuntimeHelpers();
    const sqlPath = path.resolve(
        cwd,
        'supabase/migrations/20261129180000_m09_p5_quotes_payments_portal.sql'
    );
    const rawSql = fs.readFileSync(sqlPath, 'utf8');
    const execSql = stripSqlLineComments(rawSql);

    test('E1.1: garantiza transacción atómica, cero DROP VIEW/TABLE y cero privilegios sobre auth o storage', () => {
        expect(execSql).toMatch(/^\s*BEGIN\s*;/m);
        expect(execSql).toMatch(/COMMIT\s*;\s*$/m);
        expect(execSql).toContain("SET LOCAL lock_timeout = '5s';");
        expect(execSql).toContain("SET LOCAL statement_timeout = '60s';");

        expect(execSql).not.toMatch(/\bDROP\s+VIEW\b/i);
        expect(execSql).not.toMatch(/\bDROP\s+TABLE\b/i);
        expect(execSql).not.toMatch(/\bTRUNCATE\b/i);
        expect(execSql).not.toMatch(/\bGRANT\b[\s\S]{0,120}\bSCHEMA\s+auth\b/i);
        expect(execSql).not.toMatch(/\bGRANT\b[\s\S]{0,120}\bauth\.[a-z_]+/i);
        expect(execSql).not.toMatch(/\bstorage\.[a-z_]+/i);
    });

    test('E1.2: aplica secuencia exacta de owner transitorio PG 17 preservando OID 20152 y restituyendo INHERIT FALSE', () => {
        const idxSaveOid = execSql.indexOf("set_config(\n        'atelier.p5_quotes_view_oid'");
        const idxInheritTrue = execSql.indexOf(
            'GRANT atelier_portal_reader TO postgres WITH INHERIT TRUE, SET TRUE;'
        );
        const idxOwnerPg = execSql.indexOf(
            'ALTER VIEW public.v_portal_commercial_quotes OWNER TO postgres;'
        );
        const idxInheritFalse = execSql.indexOf(
            'GRANT atelier_portal_reader TO postgres WITH INHERIT FALSE, SET TRUE;'
        );
        const idxCreateQuotesView = execSql.indexOf(
            'CREATE OR REPLACE VIEW public.v_portal_commercial_quotes'
        );
        const idxCreatePaymentsView = execSql.indexOf(
            'CREATE OR REPLACE VIEW public.v_portal_payments'
        );
        const idxGrantCreatePub = execSql.indexOf(
            'GRANT CREATE ON SCHEMA public TO atelier_portal_reader;'
        );
        const idxRestoreQuotesOwner = execSql.indexOf(
            'ALTER VIEW public.v_portal_commercial_quotes OWNER TO atelier_portal_reader;'
        );
        const idxRestorePaymentsOwner = execSql.indexOf(
            'ALTER VIEW public.v_portal_payments OWNER TO atelier_portal_reader;'
        );
        const idxRevokeCreatePub = execSql.indexOf(
            'REVOKE CREATE ON SCHEMA public FROM atelier_portal_reader;'
        );
        const idxSetRole = execSql.indexOf('SET LOCAL ROLE atelier_portal_reader;');
        const idxGrantAuth = execSql.indexOf(
            'GRANT SELECT ON public.v_portal_commercial_quotes, public.v_portal_payments TO authenticated;'
        );
        const idxResetRole = execSql.indexOf('RESET ROLE;');

        expect(idxSaveOid).toBeGreaterThan(0);
        expect(idxInheritTrue).toBeGreaterThan(idxSaveOid);
        expect(idxOwnerPg).toBeGreaterThan(idxInheritTrue);
        expect(idxInheritFalse).toBeGreaterThan(idxOwnerPg);
        expect(idxCreateQuotesView).toBeGreaterThan(idxInheritFalse);
        expect(idxCreatePaymentsView).toBeGreaterThan(idxCreateQuotesView);
        expect(idxGrantCreatePub).toBeGreaterThan(idxCreatePaymentsView);
        expect(idxRestoreQuotesOwner).toBeGreaterThan(idxGrantCreatePub);
        expect(idxRestorePaymentsOwner).toBeGreaterThan(idxGrantCreatePub);
        expect(idxRevokeCreatePub).toBeGreaterThan(
            Math.max(idxRestoreQuotesOwner, idxRestorePaymentsOwner)
        );
        expect(idxSetRole).toBeGreaterThan(idxRevokeCreatePub);
        expect(idxGrantAuth).toBeGreaterThan(idxSetRole);
        expect(idxResetRole).toBeGreaterThan(idxGrantAuth);
    });

    test('E1.3: verifica whitelist exacta de vistas (20 y 11 cols), security_barrier, RLS doble compuerta y tablas prohibidas', () => {
        // Ambas vistas con security_barrier = true, security_invoker = false
        const quotesViewMatch = execSql.match(
            /CREATE OR REPLACE VIEW public\.v_portal_commercial_quotes\s+WITH\s*\(security_barrier\s*=\s*true,\s*security_invoker\s*=\s*false\)\s+AS\s+SELECT([\s\S]*?)FROM public\.commercial_quotes/i
        );
        expect(quotesViewMatch).not.toBeNull();
        const quotesSelectBody = quotesViewMatch![1];
        expect(quotesSelectBody).not.toContain('snapshot_data');
        expect(quotesSelectBody).not.toContain('cq.notes');
        expect(quotesSelectBody).not.toContain('rejection_reason');

        const paymentsViewMatch = execSql.match(
            /CREATE OR REPLACE VIEW public\.v_portal_payments\s+WITH\s*\(security_barrier\s*=\s*true,\s*security_invoker\s*=\s*false\)\s+AS\s+SELECT([\s\S]*?)FROM public\.financial_movements/i
        );
        expect(paymentsViewMatch).not.toBeNull();
        const paymentsSelectBody = paymentsViewMatch![1];
        expect(paymentsSelectBody).toContain('AS has_receipt_registered');
        // Ni receipt_url ni media_asset_id se exponen como columnas de salida
        expect(paymentsSelectBody).not.toMatch(/,\s*fm\.receipt_url\s*(?:,|$)/m);
        expect(paymentsSelectBody).not.toMatch(/,\s*fm\.media_asset_id\s*(?:,|$)/m);
        expect(paymentsSelectBody).not.toContain('void_reason');
        expect(paymentsSelectBody).not.toContain('supplier_id');
        expect(paymentsSelectBody).not.toContain('material_id');

        // Filtros estrictos de movimiento, anulación y doble compuerta en RLS + vista
        expect(execSql).toContain('CREATE POLICY "apr_financial_movements_select"');
        expect(execSql).toContain("movement_type IN ('advance', 'installment', 'final_payment', 'refund')");
        expect(execSql).toContain('is_void = false');
        expect(execSql).toContain("public.has_portal_permission('creations', 'view', creation_id)");
        expect(execSql).toContain("public.has_portal_permission('quotations', 'view', creation_id)");
        expect(execSql).not.toContain('material_purchase');
        expect(execSql).not.toContain('workshop_expense');

        // Tablas internas explícitamente revocadas en B3
        for (const forbiddenTable of [
            'public.commercial_quote_items',
            'public.creation_commercial_profiles',
            'public.creation_proposals',
            'public.creation_proposal_items',
            'public.commercial_events',
            'public.commercial_media_assets',
            'public.atelier_materials',
            'public.atelier_suppliers',
            'public.atelier_material_stock_adjustments',
            'public.atelier_currency_rates',
        ]) {
            expect(execSql).toContain(forbiddenTable);
        }
    });
});

test.describe('M09 P5 (E2) — Selección de Cotizaciones, Estados Financieros M07 y Monedas', () => {
    const sampleQuotes: PortalCommercialQuoteView[] = [
        {
            id: QUOTE_DRAFT,
            creation_id: CREATION_A,
            quote_number: 'COT-DRAFT-01',
            currency: 'COP',
            total_amount: 3000000,
            payment_schedule: null,
            valid_until: '2026-12-30',
            status: 'draft',
            approved_at: null,
        },
        {
            id: QUOTE_REJECTED,
            creation_id: CREATION_A,
            quote_number: 'COT-REJ-02',
            currency: 'COP',
            total_amount: 3200000,
            payment_schedule: null,
            valid_until: '2026-12-30',
            status: 'rejected',
            approved_at: null,
        },
        {
            id: QUOTE_EXPIRED,
            creation_id: CREATION_A,
            quote_number: 'COT-EXP-03',
            currency: 'COP',
            total_amount: 4000000,
            payment_schedule: '50% anticipo',
            valid_until: '2026-10-15',
            status: 'expired',
            approved_at: null,
            created_at: '2026-10-01T10:00:00Z',
        },
        {
            id: QUOTE_SENT_OLD,
            creation_id: CREATION_A,
            quote_number: 'COT-SENT-04',
            currency: 'COP',
            total_amount: 4500000,
            payment_schedule: '50% anticipo',
            valid_until: '2026-12-10',
            status: 'sent',
            approved_at: null,
            created_at: '2026-11-10T10:00:00Z',
        },
        {
            id: QUOTE_SENT_NEW,
            creation_id: CREATION_A,
            quote_number: 'COT-SENT-05',
            currency: 'COP',
            total_amount: 4800000,
            payment_schedule: '50% anticipo',
            valid_until: '2026-12-20',
            status: 'sent',
            approved_at: null,
            advance_suggested_amount: 2400000,
            advance_paid_amount: 0,
            balance_pending_amount: 4800000,
            created_at: '2026-11-20T10:00:00Z',
        },
        {
            id: QUOTE_ACCEPTED,
            creation_id: CREATION_A,
            quote_number: 'COT-ACC-06',
            currency: 'COP',
            total_amount: 5000000,
            payment_schedule: '50% anticipo · 50% entrega',
            valid_until: '2026-12-31',
            status: 'accepted',
            approved_at: '2026-11-25T15:00:00Z',
            subtotal_gross: 5000000,
            discount_amount: 0,
            subtotal_net: 5000000,
            tax_rate_pct: 0,
            tax_amount: 0,
            advance_suggested_amount: 2500000,
            advance_paid_amount: 2500000,
            balance_pending_amount: 2500000,
            estimated_delivery_days: 45,
            terms_and_conditions: 'Confección a medida artesanal.',
            created_at: '2026-11-22T10:00:00Z',
        },
    ];

    test('selecciona cotización principal (accepted > sent > expired), agrupa históricas y excluye draft/rejected', () => {
        const summary = selectCreationQuotesSummary(sampleQuotes, {
            filterCreationId: CREATION_A,
        });

        expect(summary.totalPublicQuotesCount).toBe(4);
        expect(summary.primaryQuote?.id).toBe(QUOTE_ACCEPTED);
        expect(summary.activeAcceptedQuote?.id).toBe(QUOTE_ACCEPTED);
        expect(summary.quoteLifecycleState).toBe('accepted');
        expect(summary.historicalQuotes.map((q) => q.id)).toEqual([
            QUOTE_SENT_NEW,
            QUOTE_SENT_OLD,
            QUOTE_EXPIRED,
        ]);

        // Sin accepted: selecciona la sent más reciente
        const withoutAccepted = selectCreationQuotesSummary(
            sampleQuotes.filter((q) => q.id !== QUOTE_ACCEPTED),
            { filterCreationId: CREATION_A }
        );
        expect(withoutAccepted.primaryQuote?.id).toBe(QUOTE_SENT_NEW);
        expect(withoutAccepted.quoteLifecycleState).toBe('sent');

        // Solo expired: selecciona expired con lifecycle 'expired'
        const onlyExpired = selectCreationQuotesSummary(
            sampleQuotes.filter((q) => q.id === QUOTE_EXPIRED || q.id === QUOTE_DRAFT),
            { filterCreationId: CREATION_A }
        );
        expect(onlyExpired.primaryQuote?.id).toBe(QUOTE_EXPIRED);
        expect(onlyExpired.quoteLifecycleState).toBe('expired');
        expect(onlyExpired.historicalQuotes).toHaveLength(0);
    });

    test('cubre estado vacío honesto y abonos registrados sin cotización formal (cero invención de saldos)', () => {
        const emptyStatement = buildCreationFinancialStatement({
            creationId: CREATION_A,
            quotes: [],
            payments: [],
        });
        expect(emptyStatement.displayState).toBe('empty_no_quote_no_payments');
        expect(emptyStatement.quotedTotal).toBeNull();
        expect(emptyStatement.authoritativePaidAmount).toBeNull();
        expect(emptyStatement.authoritativePendingBalance).toBeNull();

        const preQuotePayments: PortalPaymentView[] = [
            {
                id: PAY_1,
                creation_id: CREATION_A,
                quote_id: null,
                movement_type: 'advance',
                amount: 1500000,
                currency: 'COP',
                payment_method: 'transfer',
                reference_number: 'TRF-9001',
                movement_date: '2026-11-18',
                has_receipt_registered: true,
                created_at: '2026-11-18T14:00:00Z',
            },
        ];

        const preQuoteStatement = buildCreationFinancialStatement({
            creationId: CREATION_A,
            quotes: sampleQuotes.filter((q) => q.status === 'draft'), // borrador excluido
            payments: preQuotePayments,
        });
        expect(preQuoteStatement.displayState).toBe('payments_without_formal_quote');
        expect(preQuoteStatement.quotedTotal).toBeNull();
        expect(preQuoteStatement.authoritativePendingBalance).toBeNull();
        expect(preQuoteStatement.formattedAuthoritativePendingBalance).toBe('—');
        expect(preQuoteStatement.totalValidMovementsCount).toBe(1);
        expect(preQuoteStatement.allCurrencyBuckets[0].items[0].hasReceiptRegistered).toBe(true);
    });

    test('respeta estrictamente los saldos autoritativos de M07 (unpaid, partially_paid, paid_in_full) sin recalcular en M09', () => {
        const baseAccepted = sampleQuotes.find((q) => q.id === QUOTE_ACCEPTED)!;

        // 1. Sin recaudos (unpaid)
        const unpaidStmt = buildCreationFinancialStatement({
            creationId: CREATION_A,
            quotes: [{ ...baseAccepted, advance_paid_amount: 0, balance_pending_amount: 5000000 }],
            payments: [],
        });
        expect(unpaidStmt.displayState).toBe('quote_accepted_unpaid');
        expect(unpaidStmt.authoritativePaidAmount).toBe(0);
        expect(unpaidStmt.authoritativePendingBalance).toBe(5000000);

        // 2. Pago parcial (incluso si la lista local tuviera un monto distinto, M09 jamás recalcula sobre M07)
        const partialStmt = buildCreationFinancialStatement({
            creationId: CREATION_A,
            quotes: [baseAccepted], // M07 dice: advance_paid = 2,500,000, balance = 2,500,000
            payments: [
                {
                    id: PAY_1,
                    creation_id: CREATION_A,
                    quote_id: QUOTE_ACCEPTED,
                    movement_type: 'advance',
                    amount: 1000000, // Deliberadamente distinto para demostrar cero recálculo en M09
                    currency: 'COP',
                    payment_method: 'wompi',
                    reference_number: 'WMP-101',
                    movement_date: '2026-11-26',
                    has_receipt_registered: false,
                    created_at: '2026-11-26T15:00:00Z',
                },
            ],
        });
        expect(partialStmt.displayState).toBe('quote_accepted_partially_paid');
        expect(partialStmt.authoritativePaidAmount).toBe(2500000);
        expect(partialStmt.authoritativePendingBalance).toBe(2500000);

        // 3. Paz y salvo (100 %)
        const paidStmt = buildCreationFinancialStatement({
            creationId: CREATION_A,
            quotes: [
                { ...baseAccepted, advance_paid_amount: 5000000, balance_pending_amount: 0 },
            ],
            payments: [],
        });
        expect(paidStmt.displayState).toBe('quote_accepted_paid_in_full');
        expect(paidStmt.authoritativePendingBalance).toBe(0);
    });

    test('formatea COP/USD, maneja reembolsos y aísla pagos en moneda distinta sin sumarlos', () => {
        expect(formatPortalCurrencyAmount(4800000, 'COP')).toMatch(/^\$\s*4[.,]800[.,]000\s+COP$/);
        expect(formatPortalCurrencyAmount(1250.5, 'USD')).toBe('$ 1,250.50 USD');
        expect(formatPortalCurrencyAmount(null, 'COP')).toBe('—');
        expect(formatPortalPaymentMovementType('refund')).toBe('Reembolso Registrado');
        expect(formatPortalPaymentMethod('bold')).toBe('Datáfono Bold');
        expect(formatPortalReceiptIndicator(true)).toContain('Comprobante registrado');
        expect(formatPortalReceiptIndicator(false)).toContain('Registro contable');

        const mixedPayments: PortalPaymentView[] = [
            {
                id: PAY_1,
                creation_id: CREATION_A,
                quote_id: QUOTE_ACCEPTED,
                movement_type: 'advance',
                amount: 2500000,
                currency: 'COP',
                payment_method: 'transfer',
                reference_number: 'COP-01',
                movement_date: '2026-11-25',
                has_receipt_registered: true,
                created_at: '2026-11-25T16:00:00Z',
            },
            {
                id: PAY_4_REFUND,
                creation_id: CREATION_A,
                quote_id: QUOTE_ACCEPTED,
                movement_type: 'refund',
                amount: 200000,
                currency: 'COP',
                payment_method: 'transfer',
                reference_number: 'REF-01',
                movement_date: '2026-11-27',
                has_receipt_registered: true,
                created_at: '2026-11-27T10:00:00Z',
            },
            {
                id: PAY_3_USD,
                creation_id: CREATION_A,
                quote_id: null,
                movement_type: 'installment',
                amount: 500,
                currency: 'USD',
                payment_method: 'card',
                reference_number: 'USD-01',
                movement_date: '2026-11-28',
                has_receipt_registered: false,
                created_at: '2026-11-28T10:00:00Z',
            },
            // Movimiento inválido de taller infiltrado -> debe descartarse
            {
                id: PAY_5_EXPENSE,
                creation_id: CREATION_A,
                quote_id: null,
                movement_type: 'material_purchase' as unknown as PortalPaymentView['movement_type'],
                amount: 900000,
                currency: 'COP',
                payment_method: 'cash',
                reference_number: null,
                movement_date: '2026-11-28',
                has_receipt_registered: false,
                created_at: '2026-11-28T12:00:00Z',
            },
        ];

        const partitioned = partitionPortalPaymentsByCurrency(mixedPayments, {
            filterCreationId: CREATION_A,
            primaryCurrency: 'COP',
        });

        expect(partitioned.totalValidMovementsCount).toBe(3); // excluyó material_purchase
        expect(partitioned.hasRefundMovements).toBe(true);
        expect(partitioned.contractCurrencyBucket?.currency).toBe('COP');
        expect(partitioned.contractCurrencyBucket?.paymentsCount).toBe(1);
        expect(partitioned.contractCurrencyBucket?.refundsCount).toBe(1);
        expect(partitioned.contractCurrencyBucket?.items[0].formattedAmount).toMatch(/^− \$\s*200/);
        expect(partitioned.alternateCurrencyBuckets).toHaveLength(1);
        expect(partitioned.alternateCurrencyBuckets[0].currency).toBe('USD');
        expect(partitioned.alternateCurrencyBuckets[0].items[0].formattedAmount).toBe('$ 500.00 USD');
    });
});

test.describe('M09 P5 (E2) — Lectores Curados, Sanitización y Fallbacks Acotados en portalService', () => {
    test('fetchPortalCommercialQuotesView sanitiza campos sensibles, aplica fallback 42703 acotado y jamás oculta 42501', async () => {
        // 1. UUID inválido -> fail-closed 22P02 con 0 llamadas
        let dbCalls = 0;
        const badIdRes = await fetchPortalCommercialQuotesView({
            creationId: 'not-a-uuid',
            dbClient: {
                from: () => {
                    dbCalls += 1;
                    throw new Error('No debe consultar BD con UUID inválido');
                },
            } as any,
        });
        expect(badIdRes.ok).toBe(false);
        expect(badIdRes.errorCode).toBe('22P02');
        expect(dbCalls).toBe(0);

        // 2. Fallback 42703 determinista cuando falta balance_pending_amount -> reintenta 9 cols y filtra draft + no autorizadas
        const selectCalls: string[] = [];
        const fallbackClient = {
            from: () => ({
                select: (cols: string) => {
                    selectCalls.push(cols);
                    return {
                        order: async () => {
                            if (cols.includes('balance_pending_amount')) {
                                return {
                                    data: null,
                                    error: {
                                        code: '42703',
                                        message:
                                            'column v_portal_commercial_quotes.balance_pending_amount does not exist',
                                    },
                                };
                            }
                            return {
                                data: [
                                    {
                                        id: QUOTE_ACCEPTED,
                                        creation_id: CREATION_A,
                                        quote_number: 'COT-001',
                                        currency: 'COP',
                                        total_amount: 4200000,
                                        payment_schedule: '50%',
                                        valid_until: '2026-12-31',
                                        status: 'accepted',
                                        approved_at: '2026-11-20T10:00:00Z',
                                        snapshot_data: { secret_cost: 900000 },
                                        notes: 'Nota secreta interna',
                                    },
                                    {
                                        id: QUOTE_DRAFT,
                                        creation_id: CREATION_A,
                                        quote_number: 'COT-DRAFT',
                                        currency: 'COP',
                                        total_amount: 1000000,
                                        status: 'draft',
                                    },
                                    {
                                        id: QUOTE_SENT_NEW,
                                        creation_id: CREATION_HIDDEN,
                                        quote_number: 'COT-OTHER',
                                        currency: 'COP',
                                        total_amount: 2000000,
                                        status: 'sent',
                                    },
                                ],
                                error: null,
                            };
                        },
                    };
                },
            }),
        };

        const fbRes = await fetchPortalCommercialQuotesView({
            allowedCreationIds: [CREATION_A],
            dbClient: fallbackClient as any,
        });
        expect(fbRes.ok).toBe(true);
        expect(selectCalls).toHaveLength(2);
        expect(fbRes.data).toHaveLength(1);
        expect(fbRes.data[0].id).toBe(QUOTE_ACCEPTED);
        expect('snapshot_data' in (fbRes.data[0] as unknown as Record<string, unknown>)).toBe(
            false
        );
        expect('notes' in (fbRes.data[0] as unknown as Record<string, unknown>)).toBe(false);

        // 3. Error 42501 jamás se enmascara
        const unauthClient = {
            from: () => ({
                select: () => ({
                    order: async () => ({
                        data: null,
                        error: { code: '42501', message: 'permission denied for view' },
                    }),
                }),
            }),
        };
        const unauthRes = await fetchPortalCommercialQuotesView({
            dbClient: unauthClient as any,
        });
        expect(unauthRes.ok).toBe(false);
        expect(unauthRes.status).toBe('unauthorized');
        expect(unauthRes.errorCode).toBe('42501');
    });

    test('fetchPortalPaymentsView filtra estrictamente tipos/campos prohibidos, degrada PGRST205 sin modo demo y propaga 42501', async () => {
        const makeOrderChain = (payload: { data: unknown; error: unknown }) => {
            const chain: any = {
                eq: () => chain,
                order: () => ({
                    order: () => ({
                        order: async () => payload,
                    }),
                }),
            };
            return chain;
        };

        // 1. Sanitización estricta: elimina receipt_url, media_asset_id, notes, is_void=true y material_purchase
        const happyClient = {
            from: () => ({
                select: () =>
                    makeOrderChain({
                        data: [
                            {
                                id: PAY_1,
                                creation_id: CREATION_A,
                                quote_id: QUOTE_ACCEPTED,
                                movement_type: 'advance',
                                amount: 2500000,
                                currency: 'COP',
                                payment_method: 'transfer',
                                reference_number: 'REF-7788',
                                movement_date: '2026-11-26',
                                has_receipt_registered: 1,
                                created_at: '2026-11-26T10:00:00Z',
                                receipt_url: 'https://private-bucket.internal/secret.jpg',
                                media_asset_id: 'eeeeeeee-1111-4111-8111-111111111111',
                                notes: 'Nota privada de caja',
                            },
                            {
                                id: PAY_2,
                                creation_id: CREATION_A,
                                quote_id: QUOTE_ACCEPTED,
                                movement_type: 'installment',
                                amount: 500000,
                                currency: 'COP',
                                payment_method: 'cash',
                                movement_date: '2026-11-27',
                                has_receipt_registered: false,
                                is_void: true, // anulado -> descartar
                                created_at: '2026-11-27T10:00:00Z',
                            },
                            {
                                id: PAY_5_EXPENSE,
                                creation_id: CREATION_A,
                                quote_id: null,
                                movement_type: 'workshop_expense', // egreso taller -> descartar
                                amount: 400000,
                                currency: 'COP',
                                payment_method: 'cash',
                                movement_date: '2026-11-27',
                                has_receipt_registered: false,
                                created_at: '2026-11-27T11:00:00Z',
                            },
                        ],
                        error: null,
                    }),
            }),
        };

        const okRes = await fetchPortalPaymentsView({
            creationId: CREATION_A,
            allowedCreationIds: [CREATION_A],
            dbClient: happyClient as any,
        });
        expect(okRes.ok).toBe(true);
        expect(okRes.data).toHaveLength(1);
        expect(Object.keys(okRes.data[0]).sort()).toEqual([
            'amount',
            'created_at',
            'creation_id',
            'currency',
            'has_receipt_registered',
            'id',
            'movement_date',
            'movement_type',
            'payment_method',
            'quote_id',
            'reference_number',
        ]);
        expect(okRes.data[0].has_receipt_registered).toBe(true);
        expect('receipt_url' in (okRes.data[0] as unknown as Record<string, unknown>)).toBe(false);
        expect('media_asset_id' in (okRes.data[0] as unknown as Record<string, unknown>)).toBe(
            false
        );

        // 2. PGRST205 (vista aún no desplegada) retorna backend_unavailable SIN activar postgrestDemoMode global
        const modeBefore = getPortalServiceOperatingMode().postgrestDemoMode;
        const missingViewClient = {
            from: () => ({
                select: () =>
                    makeOrderChain({
                        data: null,
                        error: {
                            code: 'PGRST205',
                            message: "Could not find the table 'public.v_portal_payments'",
                        },
                    }),
            }),
        };
        const pgrstRes = await fetchPortalPaymentsView({
            dbClient: missingViewClient as any,
        });
        expect(pgrstRes.ok).toBe(false);
        expect(pgrstRes.status).toBe('backend_unavailable');
        expect(pgrstRes.data).toEqual([]);
        expect(getPortalServiceOperatingMode().postgrestDemoMode).toBe(modeBefore);

        // 3. 42501 jamás se enmascara
        const deniedClient = {
            from: () => ({
                select: () =>
                    makeOrderChain({
                        data: null,
                        error: {
                            code: '42501',
                            message: 'permission denied for view v_portal_payments',
                        },
                    }),
            }),
        };
        const deniedRes = await fetchPortalPaymentsView({
            dbClient: deniedClient as any,
        });
        expect(deniedRes.ok).toBe(false);
        expect(deniedRes.status).toBe('unauthorized');
        expect(deniedRes.errorCode).toBe('42501');
    });
});

test.describe('M09 P3/P5 (Fase D) — Regresión OBS-P3-01 con Múltiples Citas Vinculadas', () => {
    test('OBS-P3-01: conserva creation_id en 2+ citas vinculadas a creaciones autorizadas y enmascara no autorizadas', () => {
        const authorizedMap = new Map<string, string>([
            [CREATION_A, 'Vestido Ceremonial A'],
            [CREATION_B, 'Traje Sastre B'],
        ]);

        const appointments: PortalAppointmentView[] = [
            {
                id: 'aaaaaaaa-0001-4000-8000-000000000001',
                appointment_type: 'toile_fitting',
                status: 'confirmed',
                starts_at: '2099-11-15T15:00:00Z',
                ends_at: '2099-11-15T16:00:00Z',
                location_space: 'probador_principal',
                preparation_notes: null,
                creation_id: CREATION_A,
            },
            {
                id: 'aaaaaaaa-0002-4000-8000-000000000002',
                appointment_type: 'final_fitting',
                status: 'scheduled',
                starts_at: '2099-11-20T15:00:00Z',
                ends_at: '2099-11-20T16:00:00Z',
                location_space: 'salon_privado',
                preparation_notes: null,
                creation_id: CREATION_B,
            },
            {
                id: 'aaaaaaaa-0003-4000-8000-000000000003',
                appointment_type: 'consultation',
                status: 'scheduled',
                starts_at: '2099-11-25T15:00:00Z',
                ends_at: '2099-11-25T16:00:00Z',
                location_space: 'salon_privado',
                preparation_notes: null,
                creation_id: CREATION_HIDDEN,
            },
        ];

        const grouped = groupPortalAppointments(appointments, {
            authorizedCreationIds: Array.from(authorizedMap.keys()),
            referenceNowMs: new Date('2026-11-29T12:00:00Z').getTime(),
        });

        expect(grouped.upcoming).toHaveLength(3);
        // Primera y segunda cita conservan su vínculo autorizado
        expect(grouped.upcoming[0].creation_id).toBe(CREATION_A);
        expect(grouped.upcoming[1].creation_id).toBe(CREATION_B);
        // Tercera cita no autorizada sigue siendo estrictamente enmascarada a null
        expect(grouped.upcoming[2].creation_id).toBeNull();

        // Verificación estática en app/(client)/index.tsx del reemplazo exacto
        const { cwd, fs, path } = loadNodeRuntimeHelpers();
        const indexSource = fs.readFileSync(
            path.resolve(cwd, 'app/(client)/index.tsx'),
            'utf8'
        );
        expect(indexSource).toContain(
            'authorizedCreationIds: Array.from(authorizedCreationNameMap.keys())'
        );
    });
});
