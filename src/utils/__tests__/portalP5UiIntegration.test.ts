// ==============================================================================
// ATELIER DIGITAL — SUITE DE INTEGRACIÓN UI, SEGURIDAD Y RESPONSIVE M09 P5 (ACT-18)
// Archivo: src/utils/__tests__/portalP5UiIntegration.test.ts
// ==============================================================================
// Verifica de extremo a extremo (100 % local, cero conexiones remotas):
// 1. Orquestación fetchClientPortalDashboardData: lectura coordinada de pagos,
//    aislamiento estricto por creación (doble compuerta + deny-overrides),
//    degradación localizada de PGRST205 sin activar MODO DEMO global y
//    no-enmascaramiento de 42501.
// 2. Proyección de pestañas buildAvailablePortalSections con permisos granulares.
// 3. Los 20 escenarios funcionales de UI de CreationFinancialSection:
//    loading, error controlado, vista no disponible, sin cotizaciones, sin pagos,
//    pagos sin cotización formal, cotización vigente/vencida, parcialmente pagado,
//    paz y salvo (100 %), COP, USD, separación multimoneda, referencias largas,
//    indicador booleano de comprobante, historial colapsado/expandido y múltiples
//    creaciones sin mezcla.
// 4. Geometría responsive real en Chromium (375x812 móvil, 768x1024 tablet,
//    1280x800 escritorio) con overflowCount = 0 y cero recorte de textos/referencias.
// ==============================================================================

import { expect, test } from '@playwright/test';
import React from 'react';
import { CreationFinancialSection } from '../../components/portalClient/CreationFinancialSection';
import { resolvePortalResponsiveMetrics } from '../../hooks/usePortalResponsive';
import {
    fetchClientPortalDashboardData,
    getPortalServiceOperatingMode,
} from '../../services/portalService';
import {
    ClientPortalAccess,
    ClientPortalPermission,
    PortalCommercialQuoteView,
    PortalCreationView,
    PortalPaymentView,
} from '../../types/portal';
import { buildAvailablePortalSections } from '../portalCreationProgress';

const CLIENT_ID = 'aaaaaaaa-1111-4111-8111-111111111111';
const ACCESS_ID = 'bbbbbbbb-1111-4111-8111-111111111111';
const AUTH_USER_ID = 'cccccccc-1111-4111-8111-111111111111';

const CREATION_A = '11111111-1111-4111-8111-111111111111';
const CREATION_B = '22222222-2222-4222-8222-222222222222';
const CREATION_DENIED = '33333333-3333-4333-8333-333333333333';

interface ReactDomServerLike {
    renderToStaticMarkup: (element: React.ReactElement) => string;
}

function getReactDomServer(): ReactDomServerLike {
    const nodeProcess = (
        globalThis as unknown as {
            process?: {
                cwd: () => string;
                getBuiltinModule?: (moduleName: string) => unknown;
            };
        }
    ).process;
    if (!nodeProcess?.getBuiltinModule) {
        throw new Error('Node process.getBuiltinModule no disponible.');
    }
    const nodeModule = nodeProcess.getBuiltinModule('module') as {
        createRequire: (filename: string) => (id: string) => unknown;
    };
    const nodePath = nodeProcess.getBuiltinModule('path') as {
        join: (...parts: string[]) => string;
    };
    const req = nodeModule.createRequire(nodePath.join(nodeProcess.cwd(), 'package.json'));
    return req('react-dom/server') as ReactDomServerLike;
}

function makeMockDashboardDbClient(config: {
    access: ClientPortalAccess;
    permissions: ClientPortalPermission[];
    creations: PortalCreationView[];
    quotes: PortalCommercialQuoteView[];
    paymentsResult: { data: unknown[] | null; error: { code: string; message: string } | null };
}) {
    const makeOrderedQuery = (res: { data: unknown; error: unknown }) => {
        const chain: Record<string, unknown> = {
            eq: () => chain,
            in: () => chain,
            is: () => chain,
            order: () => chain,
            maybeSingle: async () => res,
            single: async () => res,
            then: (onFulfilled: (val: unknown) => unknown) =>
                Promise.resolve(res).then(onFulfilled),
        };
        return chain;
    };

    return {
        auth: {
            getUser: async () => ({
                data: { user: { id: AUTH_USER_ID, email: 'clienta@atelier.test' } },
                error: null,
            }),
        },
        from: (table: string) => ({
            select: () => {
                if (table === 'client_portal_access') {
                    return makeOrderedQuery({ data: config.access, error: null });
                }
                if (table === 'client_portal_permissions') {
                    return makeOrderedQuery({ data: config.permissions, error: null });
                }
                if (table === 'v_portal_client_profile') {
                    return makeOrderedQuery({
                        data: {
                            id: CLIENT_ID,
                            full_name: 'Clienta Verificación P5',
                            email: 'clienta@atelier.test',
                            phone: null,
                            city: 'Bogotá',
                            style_preferences: null,
                            photo_url: null,
                            status: 'active',
                        },
                        error: null,
                    });
                }
                if (table === 'v_portal_creations') {
                    return makeOrderedQuery({ data: config.creations, error: null });
                }
                if (table === 'v_portal_commercial_quotes') {
                    return makeOrderedQuery({ data: config.quotes, error: null });
                }
                if (table === 'v_portal_payments') {
                    return makeOrderedQuery(config.paymentsResult);
                }
                return makeOrderedQuery({ data: [], error: null });
            },
        }),
    };
}

const BASE_ACCESS: ClientPortalAccess = {
    id: ACCESS_ID,
    client_id: CLIENT_ID,
    auth_user_id: AUTH_USER_ID,
    status: 'active',
    created_by: AUTH_USER_ID,
    updated_by: null,
    created_at: '2026-11-20T10:00:00Z',
    updated_at: '2026-11-20T10:00:00Z',
};

const PERMISSIONS_DOUBLE_GATE: ClientPortalPermission[] = [
    // Global quotations:view = true
    {
        id: 'p-glob-quotes',
        portal_access_id: ACCESS_ID,
        creation_id: null,
        resource: 'quotations',
        action: 'view',
        is_granted: true,
        granted_by: AUTH_USER_ID,
        granted_at: '2026-11-20T10:00:00Z',
        updated_at: '2026-11-20T10:00:00Z',
    },
    // CREATION_A: creations:view = true (hereda quotations:view = true)
    {
        id: 'p-cr-a',
        portal_access_id: ACCESS_ID,
        creation_id: CREATION_A,
        resource: 'creations',
        action: 'view',
        is_granted: true,
        granted_by: AUTH_USER_ID,
        granted_at: '2026-11-20T10:00:00Z',
        updated_at: '2026-11-20T10:00:00Z',
    },
    // CREATION_B: creations:view = true + quotations:view = true explícito
    {
        id: 'p-cr-b',
        portal_access_id: ACCESS_ID,
        creation_id: CREATION_B,
        resource: 'creations',
        action: 'view',
        is_granted: true,
        granted_by: AUTH_USER_ID,
        granted_at: '2026-11-20T10:00:00Z',
        updated_at: '2026-11-20T10:00:00Z',
    },
    {
        id: 'p-qt-b',
        portal_access_id: ACCESS_ID,
        creation_id: CREATION_B,
        resource: 'quotations',
        action: 'view',
        is_granted: true,
        granted_by: AUTH_USER_ID,
        granted_at: '2026-11-20T10:00:00Z',
        updated_at: '2026-11-20T10:00:00Z',
    },
    // CREATION_DENIED: creations:view = true pero quotations:view = false (deny-overrides)
    {
        id: 'p-cr-denied',
        portal_access_id: ACCESS_ID,
        creation_id: CREATION_DENIED,
        resource: 'creations',
        action: 'view',
        is_granted: true,
        granted_by: AUTH_USER_ID,
        granted_at: '2026-11-20T10:00:00Z',
        updated_at: '2026-11-20T10:00:00Z',
    },
    {
        id: 'p-qt-denied',
        portal_access_id: ACCESS_ID,
        creation_id: CREATION_DENIED,
        resource: 'quotations',
        action: 'view',
        is_granted: false,
        granted_by: AUTH_USER_ID,
        granted_at: '2026-11-20T10:00:00Z',
        updated_at: '2026-11-20T10:00:00Z',
    },
];

const MOCK_CREATIONS: PortalCreationView[] = [
    {
        id: CREATION_A,
        name: 'Vestido Nupcial Aurora',
        description: 'Seda natural marfil',
        creation_type: 'bridal',
        status: 'production',
        occasion: 'Boda Religiosa',
        garment_type: 'Vestido',
        target_date: '2027-02-15',
        created_at: '2026-11-01T10:00:00Z',
        can_view_sketches: false,
        can_approve_sketches: false,
        can_view_fabrics: false,
        can_view_fittings: false,
        can_view_budget: true,
        can_send_observations: false,
    },
    {
        id: CREATION_B,
        name: 'Conjunto Sastre Ónix',
        description: 'Lana fría italiana',
        creation_type: 'corporate',
        status: 'approved',
        occasion: 'Gala Diplomática',
        garment_type: 'Sastre',
        target_date: '2027-03-10',
        created_at: '2026-11-05T10:00:00Z',
        can_view_sketches: false,
        can_approve_sketches: false,
        can_view_fabrics: false,
        can_view_fittings: false,
        can_view_budget: true,
        can_send_observations: false,
    },
    {
        id: CREATION_DENIED,
        name: 'Capa Reservada Taller',
        description: null,
        creation_type: 'bespoke',
        status: 'draft',
        occasion: null,
        garment_type: null,
        target_date: null,
        created_at: '2026-11-10T10:00:00Z',
        can_view_sketches: false,
        can_approve_sketches: false,
        can_view_fabrics: false,
        can_view_fittings: false,
        can_view_budget: true, // aunque una fila corrupta trajera true, la intersección debe forzar false
        can_send_observations: false,
    },
];

test.describe('M09 P5 (ACT-18) — Orquestación Dashboard, Permisos y Degradación Aditiva', () => {
    test('aísla cotizaciones y pagos por creación autorizada (deny-overrides) y excluye borradores', async () => {
        const dbClient = makeMockDashboardDbClient({
            access: BASE_ACCESS,
            permissions: PERMISSIONS_DOUBLE_GATE,
            creations: MOCK_CREATIONS,
            quotes: [
                {
                    id: '10000000-0000-4000-8000-000000000001',
                    creation_id: CREATION_A,
                    quote_number: 'COT-2026-101',
                    currency: 'COP',
                    total_amount: 12800000,
                    payment_schedule: '50% anticipo, 50% entrega',
                    valid_until: '2026-12-30',
                    status: 'accepted',
                    approved_at: '2026-11-20T15:00:00Z',
                    advance_paid_amount: 6400000,
                    balance_pending_amount: 6400000,
                },
                {
                    id: '10000000-0000-4000-8000-000000000002',
                    creation_id: CREATION_DENIED,
                    quote_number: 'COT-DENEGADA-999',
                    currency: 'COP',
                    total_amount: 9000000,
                    payment_schedule: null,
                    valid_until: null,
                    status: 'accepted',
                    approved_at: null,
                },
            ],
            paymentsResult: {
                data: [
                    {
                        id: '20000000-0000-4000-8000-000000000001',
                        creation_id: CREATION_A,
                        quote_id: '10000000-0000-4000-8000-000000000001',
                        movement_type: 'advance',
                        amount: 6400000,
                        currency: 'COP',
                        payment_method: 'transfer',
                        reference_number: 'REF-A-001',
                        movement_date: '2026-11-21',
                        has_receipt_registered: true,
                        created_at: '2026-11-21T14:00:00Z',
                    },
                    {
                        id: '20000000-0000-4000-8000-000000000002',
                        creation_id: CREATION_DENIED,
                        quote_id: null,
                        movement_type: 'advance',
                        amount: 3000000,
                        currency: 'COP',
                        payment_method: 'cash',
                        reference_number: 'REF-DENIED',
                        movement_date: '2026-11-21',
                        has_receipt_registered: false,
                        created_at: '2026-11-21T15:00:00Z',
                    },
                ],
                error: null,
            },
        });

        const res = await fetchClientPortalDashboardData(
            { authUserId: AUTH_USER_ID, userEmail: 'clienta@atelier.test' },
            { dbClient: dbClient as unknown as Parameters<typeof fetchClientPortalDashboardData>[1] extends { dbClient?: infer C } ? C : never }
        );

        expect(res.status).toBe('ok');
        expect(res.isDemoMode).toBe(false);
        expect(res.commercialQuotes).toHaveLength(1);
        expect(res.commercialQuotes[0].quote_number).toBe('COT-2026-101');
        expect(res.payments).toHaveLength(1);
        expect(res.payments?.[0].reference_number).toBe('REF-A-001');

        const deniedCreation = res.creations.find((c) => c.id === CREATION_DENIED);
        expect(deniedCreation?.can_view_budget).toBe(false);
    });

    test('degrada PGRST205 de v_portal_payments en viewErrors.payments sin activar MODO DEMO global y jamás oculta 42501', async () => {
        const modeBefore = getPortalServiceOperatingMode().postgrestDemoMode;

        const missingPaymentsViewClient = makeMockDashboardDbClient({
            access: BASE_ACCESS,
            permissions: PERMISSIONS_DOUBLE_GATE,
            creations: MOCK_CREATIONS.slice(0, 1),
            quotes: [],
            paymentsResult: {
                data: null,
                error: {
                    code: 'PGRST205',
                    message: "Could not find the table 'public.v_portal_payments'",
                },
            },
        });

        const degraded = await fetchClientPortalDashboardData(
            { authUserId: AUTH_USER_ID, userEmail: 'clienta@atelier.test' },
            { dbClient: missingPaymentsViewClient as never }
        );

        expect(degraded.status).toBe('ok');
        expect(degraded.isDemoMode).toBe(false);
        expect(degraded.viewErrors.payments).toEqual({
            status: 'backend_unavailable',
            code: 'PGRST205',
        });
        expect(getPortalServiceOperatingMode().postgrestDemoMode).toBe(modeBefore);

        const unauthorizedPaymentsClient = makeMockDashboardDbClient({
            access: BASE_ACCESS,
            permissions: PERMISSIONS_DOUBLE_GATE,
            creations: MOCK_CREATIONS.slice(0, 1),
            quotes: [],
            paymentsResult: {
                data: null,
                error: {
                    code: '42501',
                    message: 'permission denied for view v_portal_payments',
                },
            },
        });

        const denied = await fetchClientPortalDashboardData(
            { authUserId: AUTH_USER_ID, userEmail: 'clienta@atelier.test' },
            { dbClient: unauthorizedPaymentsClient as never }
        );

        expect(denied.status).toBe('unauthorized');
        expect(denied.isDemoMode).toBe(false);
        expect(denied.errorCode).toBe('42501');

        // También verificar buildAvailablePortalSections cuando global quotations:view es false pero existe permiso por creación
        const navItems = buildAvailablePortalSections({
            projection: {
                isAccessActive: true,
                globalModules: {
                    measurementsView: false,
                    appointmentsView: false,
                    quotationsView: false,
                    sketchesApprove: false,
                    messagingObserve: false,
                },
                creationModules: {
                    hasAnyVisibleCreation: true,
                    visibleCreationIds: [CREATION_A],
                    hasAnyVisibleFittings: false,
                    fittingsCreationIds: [],
                },
                hasAnyAuthorizedModule: true,
                byCreationId: {},
            },
            creationsCount: 1,
            measurementsCount: 0,
            quotesCount: 0,
            appointmentsCount: 0,
            fittingsCount: 0,
            hasAnyVisibleQuotations: true,
            paymentsCount: 0,
        });
        expect(navItems.some((item) => item.key === 'quotations')).toBe(true);
    });
});

test.describe('M09 P5 (ACT-18) — Renderizado Funcional UI y Geometría Responsive en Chromium', () => {
    const { renderToStaticMarkup } = getReactDomServer();
    const mobileMetrics = resolvePortalResponsiveMetrics(375, 812);
    const tabletMetrics = resolvePortalResponsiveMetrics(768, 1024);
    const desktopMetrics = resolvePortalResponsiveMetrics(1280, 800);

    test('cubre loading, errores controlados, información no disponible, estados vacíos, sin pagos y pagos sin cotización', () => {
        // 1. Loading
        const loadingHtml = renderToStaticMarkup(
            React.createElement(CreationFinancialSection, {
                creationId: CREATION_A,
                quotes: [],
                payments: [],
                responsive: mobileMetrics,
                isLoading: true,
            })
        );
        expect(loadingHtml).toContain('Consultando cotización y estado de cuenta protegido');

        // 2. Error controlado en cotizaciones
        const quotesErrHtml = renderToStaticMarkup(
            React.createElement(CreationFinancialSection, {
                creationId: CREATION_A,
                quotes: [],
                payments: [],
                responsive: mobileMetrics,
                quotesSectionError: 'recoverable_error',
                onRetry: () => undefined,
            })
        );
        expect(quotesErrHtml).toContain('Interrupción temporal de lectura');
        expect(quotesErrHtml).toContain('Reintentar consulta');

        // 3. Vista no disponible en cotizaciones
        const quotesUnavailHtml = renderToStaticMarkup(
            React.createElement(CreationFinancialSection, {
                creationId: CREATION_A,
                quotes: [],
                payments: [],
                responsive: mobileMetrics,
                quotesSectionError: 'view_unavailable',
            })
        );
        expect(quotesUnavailHtml).toContain('Información comercial en actualización');

        // 4. Sin cotizaciones ni pagos
        const emptyHtml = renderToStaticMarkup(
            React.createElement(CreationFinancialSection, {
                creationId: CREATION_A,
                quotes: [],
                payments: [],
                responsive: mobileMetrics,
            })
        );
        expect(emptyHtml).toContain('En Preparación');
        expect(emptyHtml).toContain('Propuesta económica en preparación');

        // 5. Pagos sin cotización formal (cero saldo $0 inventado)
        const preQuotePaymentHtml = renderToStaticMarkup(
            React.createElement(CreationFinancialSection, {
                creationId: CREATION_A,
                quotes: [],
                payments: [
                    {
                        id: '30000000-0000-4000-8000-000000000001',
                        creation_id: CREATION_A,
                        quote_id: null,
                        movement_type: 'advance',
                        amount: 2500000,
                        currency: 'COP',
                        payment_method: 'transfer',
                        reference_number: 'ABONO-INICIAL-8841',
                        movement_date: '2026-11-22',
                        has_receipt_registered: true,
                        created_at: '2026-11-22T12:00:00Z',
                    },
                ],
                responsive: mobileMetrics,
            })
        );
        expect(preQuotePaymentHtml).toContain('Abono Registrado');
        expect(preQuotePaymentHtml).toContain('Cotización en consolidación');
        expect(preQuotePaymentHtml).toContain('ABONO-INICIAL-8841');
        expect(preQuotePaymentHtml).toContain('Comprobante registrado en atelier');
        expect(preQuotePaymentHtml).not.toContain('Saldo Pendiente');

        // 6. Cotización enviada sin pagos + vista de pagos en actualización (PGRST205)
        const sentNoPaymentsHtml = renderToStaticMarkup(
            React.createElement(CreationFinancialSection, {
                creationId: CREATION_A,
                quotes: [
                    {
                        id: '40000000-0000-4000-8000-000000000001',
                        creation_id: CREATION_A,
                        quote_number: 'COT-USD-01',
                        currency: 'USD',
                        total_amount: 3450,
                        payment_schedule: '60% anticipo internacional, 40% previo a despacho',
                        valid_until: '2026-12-20',
                        status: 'sent',
                        approved_at: null,
                        estimated_delivery_days: 45,
                        terms_and_conditions: 'Incluye tres sesiones de calce personalizadas.',
                        created_at: '2026-11-25T10:00:00Z',
                    },
                ],
                payments: [],
                responsive: desktopMetrics,
            })
        );
        expect(sentNoPaymentsHtml).toContain('COT-USD-01');
        expect(sentNoPaymentsHtml).toContain('$ 3,450.00 USD');
        expect(sentNoPaymentsHtml).toContain('VIGENTE');
        expect(sentNoPaymentsHtml).toContain('45 días estimados de confección');
        expect(sentNoPaymentsHtml).toContain('Sin pagos registrados');

        const paymentsUnavailableHtml = renderToStaticMarkup(
            React.createElement(CreationFinancialSection, {
                creationId: CREATION_A,
                quotes: [
                    {
                        id: '40000000-0000-4000-8000-000000000001',
                        creation_id: CREATION_A,
                        quote_number: 'COT-USD-01',
                        currency: 'USD',
                        total_amount: 3450,
                        payment_schedule: null,
                        valid_until: null,
                        status: 'sent',
                        approved_at: null,
                    },
                ],
                payments: [],
                paymentsSectionError: 'view_unavailable',
                responsive: desktopMetrics,
            })
        );
        expect(paymentsUnavailableHtml).toContain('Detalle de movimientos en actualización');
    });

    test('verifica Paz y Salvo 100%, parcialmente pagado, multimoneda COP/USD, historial y geometría 375/768/1280 sin overflow', async ({
        page,
    }) => {
        const complexQuotes: PortalCommercialQuoteView[] = [
            {
                id: '50000000-0000-4000-8000-000000000001',
                creation_id: CREATION_A,
                quote_number: 'COT-2026-HIST-01',
                currency: 'COP',
                total_amount: 11500000,
                payment_schedule: null,
                valid_until: '2026-10-15',
                status: 'expired',
                approved_at: null,
                created_at: '2026-10-01T10:00:00Z',
            },
            {
                id: '50000000-0000-4000-8000-000000000002',
                creation_id: CREATION_A,
                quote_number: 'COT-2026-OFICIAL-02',
                currency: 'COP',
                total_amount: 12800000,
                subtotal_gross: 13500000,
                discount_amount: 700000,
                subtotal_net: 12800000,
                tax_rate_pct: 0,
                tax_amount: 0,
                advance_suggested_amount: 6400000,
                advance_paid_amount: 7800000,
                balance_pending_amount: 5000000,
                estimated_delivery_days: 60,
                payment_schedule: '50% anticipo inicial, 30% segunda prueba, 20% entrega',
                terms_and_conditions:
                    'Confección artesanal sobre medidas anatómicas certificadas de la clienta.',
                valid_until: '2027-01-31',
                status: 'accepted',
                approved_at: '2026-11-18T16:30:00Z',
                created_at: '2026-11-15T10:00:00Z',
            },
        ];

        const complexPayments: PortalPaymentView[] = [
            {
                id: '60000000-0000-4000-8000-000000000001',
                creation_id: CREATION_A,
                quote_id: '50000000-0000-4000-8000-000000000002',
                movement_type: 'advance',
                amount: 8000000,
                currency: 'COP',
                payment_method: 'transfer',
                reference_number: 'REF-BANCOLOMBIA-20261119-998877665544-VERIFICADO',
                movement_date: '2026-11-19',
                has_receipt_registered: true,
                created_at: '2026-11-19T14:00:00Z',
            },
            {
                id: '60000000-0000-4000-8000-000000000002',
                creation_id: CREATION_A,
                quote_id: '50000000-0000-4000-8000-000000000002',
                movement_type: 'refund',
                amount: 200000,
                currency: 'COP',
                payment_method: 'transfer',
                reference_number: 'AJUSTE-REEMBOLSO-002',
                movement_date: '2026-11-22',
                has_receipt_registered: false,
                created_at: '2026-11-22T11:00:00Z',
            },
            {
                id: '60000000-0000-4000-8000-000000000003',
                creation_id: CREATION_A,
                quote_id: null,
                movement_type: 'installment',
                amount: 450,
                currency: 'USD',
                payment_method: 'card',
                reference_number: 'INTL-USD-774411',
                movement_date: '2026-11-25',
                has_receipt_registered: true,
                created_at: '2026-11-25T16:00:00Z',
            },
        ];

        // También verificar estado Paz y Salvo 100 % en Creación B independiente
        const paidInFullQuotesB: PortalCommercialQuoteView[] = [
            {
                id: '70000000-0000-4000-8000-000000000001',
                creation_id: CREATION_B,
                quote_number: 'COT-2026-SASTRE-B',
                currency: 'COP',
                total_amount: 4200000,
                advance_paid_amount: 4200000,
                balance_pending_amount: 0,
                payment_schedule: 'Pago único acordado',
                valid_until: '2026-12-31',
                status: 'accepted',
                approved_at: '2026-11-10T10:00:00Z',
            },
        ];

        const paidInFullHtml = renderToStaticMarkup(
            React.createElement(CreationFinancialSection, {
                creationId: CREATION_B,
                creationName: 'Conjunto Sastre Ónix',
                quotes: paidInFullQuotesB,
                payments: [
                    {
                        id: '80000000-0000-4000-8000-000000000001',
                        creation_id: CREATION_B,
                        quote_id: '70000000-0000-4000-8000-000000000001',
                        movement_type: 'final_payment',
                        amount: 4200000,
                        currency: 'COP',
                        payment_method: 'wompi',
                        reference_number: 'WOMPI-100-OK',
                        movement_date: '2026-11-11',
                        has_receipt_registered: true,
                        created_at: '2026-11-11T10:00:00Z',
                    },
                ],
                responsive: mobileMetrics,
            })
        );
        expect(paidInFullHtml).toContain('Paz y Salvo (100 %)');
        expect(paidInFullHtml).toContain('$ 0 COP');
        expect(paidInFullHtml).not.toContain('COT-2026-OFICIAL-02');

        const viewports = [
            { label: 'mobile', width: 375, height: 812, metrics: mobileMetrics },
            { label: 'tablet', width: 768, height: 1024, metrics: tabletMetrics },
            { label: 'desktop', width: 1280, height: 800, metrics: desktopMetrics },
        ];

        for (const vp of viewports) {
            await page.setViewportSize({ width: vp.width, height: vp.height });

            const cardA = renderToStaticMarkup(
                React.createElement(CreationFinancialSection, {
                    creationId: CREATION_A,
                    creationName: 'Vestido Nupcial Aurora',
                    quotes: complexQuotes,
                    payments: complexPayments,
                    responsive: vp.metrics,
                    initialShowHistory: true,
                    onPressCreation: () => undefined,
                })
            );

            const fullPageHtml = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; overflow-x: hidden; background: #F7F4EE; }
  .shell { max-width: ${vp.metrics.contentMaxWidth}px; padding: 16px ${vp.metrics.horizontalPadding}px; box-sizing: border-box; margin: 0 auto; }
</style>
</head>
<body>
  <div class="shell">${cardA}${paidInFullHtml}</div>
</body>
</html>`;

            await page.setContent(fullPageHtml, { waitUntil: 'domcontentloaded' });

            const audit = await page.evaluate((viewportWidth) => {
                const docOverflow =
                    document.documentElement.scrollWidth > viewportWidth ||
                    document.body.scrollWidth > viewportWidth;
                let overflowCount = 0;
                const allNodes = Array.from(document.querySelectorAll('body *'));
                for (const el of allNodes) {
                    const rect = el.getBoundingClientRect();
                    if (rect.right > viewportWidth + 1 || rect.left < -1) {
                        overflowCount += 1;
                    }
                }
                return {
                    docOverflow,
                    overflowCount,
                    text: document.body.innerText,
                };
            }, vp.width);

            expect(audit.docOverflow, `Overflow documental en ${vp.label}`).toBe(false);
            expect(audit.overflowCount, `Elementos desbordados en ${vp.label}`).toBe(0);
            expect(audit.text).toContain('COT-2026-OFICIAL-02');
            expect(audit.text).toContain('$ 12.800.000 COP');
            expect(audit.text).toContain('$ 7.800.000 COP');
            expect(audit.text).toContain('$ 5.000.000 COP');
            expect(audit.text).toContain('COT-2026-HIST-01');
            expect(audit.text).toContain('REGISTRO HISTÓRICO');
            expect(audit.text).toContain('MOVIMIENTOS REGISTRADOS EN COP');
            expect(audit.text).toContain('MOVIMIENTOS REGISTRADOS EN USD');
            expect(audit.text).toContain('$ 450.00 USD');
            expect(audit.text).toContain('REF-BANCOLOMBIA-20261119-998877665544-VERIFICADO');
            expect(audit.text).not.toContain('commercial-assets');
            expect(audit.text).not.toContain('https://');
        }
    });
});
