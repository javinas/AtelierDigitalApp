// ==============================================================================
// ATELIER DIGITAL — SERVICIO DE DATOS: M11 TABLERO EJECUTIVO & INTEGRACIONES
// Archivo: src/services/executiveDashboardService.ts
// ==============================================================================
// Centraliza la inteligencia ejecutiva transversal de Atelier Digital a partir
// de fuentes reales (M01, M03, M05, M06, M07, M08, M09, M13, Comunicaciones y
// The Journal).
// - Cero datos simulados.
// - Aislamiento estricto: jamás consulta ni referencia M14 (Finanzas Personales).
// - No expone secretos ni PII en el tablero ni en exportaciones CSV.
// ==============================================================================

import { supabase } from '../supabase';
import {
    ExecutiveDashboardSnapshot,
    ExecutivePeriodPreset,
    ExecutiveRoleMode,
    IntegrationConnectorHealth,
    M11IntegrationHealthResponse,
} from '../types/executiveDashboard';
import {
    AppointmentSliceRow,
    buildActionableAlerts,
    buildExecutiveCsv,
    ClientSliceRow,
    CommercialProfileSliceRow,
    CommercialQuoteSliceRow,
    computeCreationsTrendPoints,
    computeCycleTimeAndRetention,
    computeExecutiveFunnel,
    computeFirstTimeFitAccuracy,
    computeStageDistribution,
    CreationSliceRow,
    EXECUTIVE_PERIOD_LABELS,
    extractQuoteTotalCop,
    FittingAdjustmentSliceRow,
    FittingSessionSliceRow,
    getPeriodStartIso,
    isWithinPeriod,
    MaterialStockSliceRow,
    pct,
} from '../utils/executiveDashboardEngine';
import { resolveAnalyticsDateRange } from '../utils/webAnalyticsHelpers';
import { AICopilotService } from './aiCopilotService';
import { fetchEmailAccounts, fetchEmailLogs } from './communicationsService';
import { fetchRegistrationReviews } from './registrationReviewService';
import { fetchWebAnalyticsReport } from './webAnalyticsService';
import { getConfiguredGa4MeasurementId } from './webAnalyticsTracker';

export {
    buildActionableAlerts,
    buildExecutiveCsv,
    computeCreationsTrendPoints,
    computeCycleTimeAndRetention,
    computeExecutiveFunnel,
    computeFirstTimeFitAccuracy,
    computeStageDistribution,
    EXECUTIVE_PERIOD_LABELS,
    getPeriodStartIso,
};

async function buildFallbackIntegrations(params: {
    nowIso: string;
    roleMode: ExecutiveRoleMode;
    ga4Status: 'ready' | 'pending' | 'degraded';
    ga4Note: string;
    trmUsdCop: number | null;
    trmDate: string | null;
    activePortals: number;
    pendingRegistrations: number;
    pendingInteractions: number;
    publishedPosts: number;
}): Promise<IntegrationConnectorHealth[]> {
    const isAdmin = params.roleMode === 'admin';
    const hasGa4Frontend = Boolean(getConfiguredGa4MeasurementId());
    const copilotStatus = AICopilotService.getStatus();

    let smtpCountLabel = 'Verificado en Comunicaciones';
    let smtpStatus: IntegrationConnectorHealth['status'] = 'operational';
    let smtpStatusLabel = 'Operativo';
    let agendaSmtpOk = true;
    let smtpDiagNote = 'Consulta detallada disponible en el panel SMTP de Administración.';

    if (isAdmin) {
        try {
            const [accRes, logsRes] = await Promise.all([
                fetchEmailAccounts(),
                fetchEmailLogs({ limit: 40 }),
            ]);
            const activeAccs = accRes.accounts.filter((a) => a.is_active);
            const agendaAcc = accRes.accounts.find((a) => a.purpose === 'agenda_reminders');
            agendaSmtpOk = Boolean(agendaAcc?.is_active);
            const failed = logsRes.logs.filter(
                (l) => l.status === 'failed' || l.status === 'bounced',
            ).length;
            smtpCountLabel = `${activeAccs.length}/5 activos`;
            smtpStatus = activeAccs.length > 0 ? (failed > 5 ? 'attention' : 'operational') : 'pending';
            smtpStatusLabel =
                smtpStatus === 'operational'
                    ? 'Operativo'
                    : smtpStatus === 'attention'
                    ? 'Con alertas'
                    : 'Pendiente';
            smtpDiagNote = `${logsRes.logs.length} envíos recientes consultados (${failed} fallidos/rebotados).`;
        } catch {
            smtpDiagNote = 'No se pudo consultar admin-email-config en este intento.';
        }
    }

    return [
        {
            id: 'ga4_m13',
            name: 'Google Analytics 4',
            moduleCode: 'M13',
            category: 'real',
            status:
                params.ga4Status === 'ready'
                    ? 'operational'
                    : params.ga4Status === 'pending'
                    ? 'pending'
                    : 'attention',
            statusLabel:
                params.ga4Status === 'ready'
                    ? 'Operativo'
                    : params.ga4Status === 'pending'
                    ? 'Pendiente config.'
                    : 'Atención',
            summary: params.ga4Note,
            lastCheckedAt: params.nowIso,
            metricBadge: hasGa4Frontend ? 'GTM / GA4 Activo' : 'Data API v1beta',
            designerRoute: '/(designer)/analytics',
            adminTargetRoute: '/(admin)/analytics-admin',
            adminDetails: isAdmin
                ? {
                      edgeFunctions: ['web-analytics-ga4'],
                      configFlags: [
                          { label: 'Measurement ID web configurado', ok: hasGa4Frontend },
                          { label: 'Respuesta Data API en servidor', ok: params.ga4Status === 'ready' },
                      ],
                      diagnosticNote: params.ga4Note,
                  }
                : null,
        },
        {
            id: 'smtp_zimbra',
            name: 'SMTP Zimbra + Vault',
            moduleCode: 'COMMS',
            category: 'real',
            status: smtpStatus,
            statusLabel: smtpStatusLabel,
            summary: 'Despacho corporativo multi-propósito cifrado en Supabase Vault.',
            lastCheckedAt: params.nowIso,
            metricBadge: smtpCountLabel,
            designerRoute: null,
            adminTargetRoute: '/(admin)/communications',
            adminDetails: isAdmin
                ? {
                      edgeFunctions: [
                          'admin-email-config',
                          'send-commercial-quote-email',
                          'send-delivery-certificate-email',
                          'send-agenda-reminder-email',
                      ],
                      diagnosticNote: smtpDiagNote,
                  }
                : null,
        },
        {
            id: 'trm_live_m05',
            name: 'TRM Colombia & BCE',
            moduleCode: 'M05',
            category: 'real',
            status: params.trmUsdCop ? 'operational' : 'attention',
            statusLabel: params.trmUsdCop ? 'Operativo' : 'Bajo demanda',
            summary: params.trmUsdCop
                ? `Tasa oficial vigente ${params.trmDate || ''} consultada bajo demanda sin inflar BD.`
                : 'Conectado a fetch-live-trm (Superfinanciera / BCE).',
            lastCheckedAt: params.nowIso,
            metricBadge: params.trmUsdCop
                ? `$${Math.round(params.trmUsdCop).toLocaleString('es-CO')} COP`
                : 'fetch-live-trm',
            designerRoute: '/(designer)/materials',
            adminTargetRoute: null,
            adminDetails: isAdmin
                ? {
                      edgeFunctions: ['fetch-live-trm'],
                      diagnosticNote: 'Consulta bajo demanda con TTL en memoria.',
                  }
                : null,
        },
        {
            id: 'ai_copilot_m02',
            name: 'Copiloto IA Patronaje',
            moduleCode: 'M02',
            category: 'real',
            status: copilotStatus.isConfigured ? 'operational' : 'attention',
            statusLabel: 'Operativo',
            summary: copilotStatus.description,
            lastCheckedAt: params.nowIso,
            metricBadge: 'Gemini + CAD',
            designerRoute: '/(designer)/patterns',
            adminTargetRoute: '/(admin)/patterns',
            adminDetails: isAdmin
                ? {
                      edgeFunctions: ['pattern-design-copilot'],
                      diagnosticNote: copilotStatus.modelName,
                  }
                : null,
        },
        {
            id: 'portal_zero_trust_m09',
            name: 'Portal Zero-Trust',
            moduleCode: 'M09',
            category: 'real',
            status: 'operational',
            statusLabel: params.pendingRegistrations > 0 ? `${params.pendingRegistrations} en espera` : 'Operativo',
            summary: `${params.activePortals} portales activos · ${params.pendingRegistrations} registros landing · ${params.pendingInteractions} interacciones.`,
            lastCheckedAt: params.nowIso,
            metricBadge: `${params.activePortals} portales`,
            designerRoute: '/(designer)/client-portal',
            adminTargetRoute: '/(admin)/clients',
            adminDetails: isAdmin
                ? {
                      edgeFunctions: [
                          'manage-client-registration',
                          'notify-new-client-registration',
                          'accept-portal-invitation',
                          'portal-media-signer',
                      ],
                      diagnosticNote: 'Vistas seguras v_portal_* y firmado efímero de Storage activos.',
                  }
                : null,
        },
        {
            id: 'agenda_ics_m08',
            name: 'Agenda .ICS & WhatsApp',
            moduleCode: 'M08',
            category: 'real',
            status: agendaSmtpOk ? 'operational' : 'attention',
            statusLabel: agendaSmtpOk ? 'Operativo' : 'Solo .ICS/WA',
            summary: 'Recordatorios de citas con adjunto .ics (RFC 5545), enlace Google Calendar y WhatsApp.',
            lastCheckedAt: params.nowIso,
            metricBadge: agendaSmtpOk ? '.ICS + SMTP + WA' : '.ICS + WA',
            designerRoute: '/(designer)/agenda',
            adminTargetRoute: '/(admin)/communications',
            adminDetails: isAdmin
                ? {
                      edgeFunctions: ['send-agenda-reminder-email'],
                      diagnosticNote: 'Disponible tanto en Agenda M08 como en Pruebas M06.',
                  }
                : null,
        },
        {
            id: 'editorial_journal',
            name: 'The Journal & Runway 7',
            moduleCode: 'M12',
            category: 'real',
            status: 'operational',
            statusLabel: 'Operativo',
            summary: `${params.publishedPosts} artículo(s) editoriales publicados en la web pública.`,
            lastCheckedAt: params.nowIso,
            metricBadge: `${params.publishedPosts} publicadas`,
            designerRoute: '/(designer)/journal-studio',
            adminTargetRoute: '/(admin)/journal-admin',
            adminDetails: isAdmin
                ? {
                      edgeFunctions: ['editorial-source-sync'],
                      diagnosticNote: 'Sincronización editorial conectada a editorial_posts.',
                  }
                : null,
        },
        {
            id: 'oauth_calendars_mf_m08_02',
            name: 'Google / Outlook OAuth',
            moduleCode: 'MF-M08',
            category: 'upcoming',
            status: 'upcoming',
            statusLabel: 'Próxima fase',
            summary: 'Sincronización bidireccional automática OAuth 2.0 (planificada para Fase 2).',
            lastCheckedAt: params.nowIso,
            metricBadge: 'Opcional',
            designerRoute: '/(designer)/agenda',
            adminTargetRoute: null,
            adminDetails: null,
        },
        {
            id: 'payment_gateway_future',
            name: 'Pasarela de Pagos',
            moduleCode: 'M07+',
            category: 'upcoming',
            status: 'upcoming',
            statusLabel: 'Próxima fase',
            summary: 'Conciliación automática vía webhooks (Wompi / Bold / Stripe) hacia M07.',
            lastCheckedAt: params.nowIso,
            metricBadge: 'Opcional',
            designerRoute: '/(designer)/finances',
            adminTargetRoute: '/(admin)/finances-admin',
            adminDetails: null,
        },
        {
            id: 'whatsapp_business_api',
            name: 'WhatsApp Business API',
            moduleCode: 'M08+',
            category: 'upcoming',
            status: 'upcoming',
            statusLabel: 'Próxima fase',
            summary: 'Mensajería automática sin intervención mediante Meta Cloud API.',
            lastCheckedAt: params.nowIso,
            metricBadge: 'Opcional',
            designerRoute: '/(designer)/agenda',
            adminTargetRoute: null,
            adminDetails: null,
        },
    ];
}

export async function fetchExecutiveDashboardSnapshot(params: {
    period: ExecutivePeriodPreset;
    roleMode: ExecutiveRoleMode;
    runLiveProbes?: boolean;
}): Promise<ExecutiveDashboardSnapshot> {
    const now = new Date();
    const nowIso = now.toISOString();
    const plus3DaysIso = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const startIso = getPeriodStartIso(params.period, now);
    const warnings: string[] = [];

    const ga4Range = resolveAnalyticsDateRange(
        params.period === '90d' || params.period === 'year' ? '90d' : '30d',
        undefined,
        undefined,
        now,
    );

    const [
        clientsSettled,
        creationsSettled,
        quotesSettled,
        profilesSettled,
        fittingsSettled,
        adjustmentsSettled,
        materialsSettled,
        appointmentsSettled,
        portalPendingSettled,
        portalActiveSettled,
        editorialPostsSettled,
        registrationsSettled,
        ga4Settled,
        trmSettled,
        healthFnSettled,
    ] = await Promise.allSettled([
        supabase.from('clients').select('id, status, created_at'),
        supabase
            .from('creations')
            .select('id, client_id, name, status, target_date, created_at, updated_at'),
        supabase
            .from('commercial_quotes')
            .select('id, creation_id, status, currency, total_price, snapshot_data, created_at, accepted_at'),
        supabase
            .from('creation_commercial_profiles')
            .select('creation_id, payment_status, delivery_status, balance_pending_amount, delivery_date_actual'),
        supabase
            .from('atelier_fitting_sessions')
            .select('id, creation_id, session_number, status, balance_assessment, scheduled_at, conducted_at, created_at'),
        supabase
            .from('atelier_fitting_adjustments')
            .select('id, fitting_session_id, status, severity'),
        supabase
            .from('atelier_materials')
            .select('id, name, current_stock, min_purchase_unit, unit, is_active')
            .eq('is_active', true),
        supabase
            .from('atelier_appointments')
            .select('id, title, starts_at, status, appointment_type')
            .gte('starts_at', nowIso)
            .lte('starts_at', plus3DaysIso)
            .neq('status', 'cancelled'),
        supabase
            .from('client_portal_interactions')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'pending_review'),
        supabase
            .from('client_portal_access')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'active'),
        supabase
            .from('editorial_posts')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'published'),
        fetchRegistrationReviews(),
        fetchWebAnalyticsReport({ range: ga4Range, viewerRole: params.roleMode }),
        supabase.functions.invoke('fetch-live-trm', { body: {} }),
        supabase.functions.invoke<M11IntegrationHealthResponse>('m11-integration-health', {
            body: { runLiveProbes: params.roleMode === 'admin' && Boolean(params.runLiveProbes) },
        }),
    ]);

    const clients: ClientSliceRow[] =
        clientsSettled.status === 'fulfilled' && !clientsSettled.value.error
            ? ((clientsSettled.value.data as ClientSliceRow[]) || [])
            : [];
    if (clientsSettled.status === 'rejected' || (clientsSettled.status === 'fulfilled' && clientsSettled.value.error)) {
        warnings.push('No se pudo cargar el resumen de clientas M01.');
    }

    const creations: CreationSliceRow[] =
        creationsSettled.status === 'fulfilled' && !creationsSettled.value.error
            ? ((creationsSettled.value.data as CreationSliceRow[]) || [])
            : [];
    if (
        creationsSettled.status === 'rejected' ||
        (creationsSettled.status === 'fulfilled' && creationsSettled.value.error)
    ) {
        warnings.push('No se pudo cargar el catálogo de creaciones M03.');
    }

    const quotes: CommercialQuoteSliceRow[] =
        quotesSettled.status === 'fulfilled' && !quotesSettled.value.error
            ? ((quotesSettled.value.data as CommercialQuoteSliceRow[]) || [])
            : [];

    const commercialProfiles: CommercialProfileSliceRow[] =
        profilesSettled.status === 'fulfilled' && !profilesSettled.value.error
            ? ((profilesSettled.value.data as CommercialProfileSliceRow[]) || [])
            : [];

    const fittings: FittingSessionSliceRow[] =
        fittingsSettled.status === 'fulfilled' && !fittingsSettled.value.error
            ? ((fittingsSettled.value.data as FittingSessionSliceRow[]) || [])
            : [];

    const adjustments: FittingAdjustmentSliceRow[] =
        adjustmentsSettled.status === 'fulfilled' && !adjustmentsSettled.value.error
            ? ((adjustmentsSettled.value.data as FittingAdjustmentSliceRow[]) || [])
            : [];

    const materials: MaterialStockSliceRow[] =
        materialsSettled.status === 'fulfilled' && !materialsSettled.value.error
            ? ((materialsSettled.value.data as MaterialStockSliceRow[]) || [])
            : [];

    const upcomingAppointments: AppointmentSliceRow[] =
        appointmentsSettled.status === 'fulfilled' && !appointmentsSettled.value.error
            ? ((appointmentsSettled.value.data as AppointmentSliceRow[]) || [])
            : [];

    const pendingPortalInteractionsCount =
        portalPendingSettled.status === 'fulfilled' &&
        !portalPendingSettled.value.error &&
        typeof portalPendingSettled.value.count === 'number'
            ? portalPendingSettled.value.count
            : 0;

    const activePortalsCount =
        portalActiveSettled.status === 'fulfilled' &&
        !portalActiveSettled.value.error &&
        typeof portalActiveSettled.value.count === 'number'
            ? portalActiveSettled.value.count
            : 0;

    const publishedPostsCount =
        editorialPostsSettled.status === 'fulfilled' &&
        !editorialPostsSettled.value.error &&
        typeof editorialPostsSettled.value.count === 'number'
            ? editorialPostsSettled.value.count
            : 0;

    let pendingRegistrationsCount = 0;
    let totalLandingRequestsInPeriod: number | null = null;
    if (registrationsSettled.status === 'fulfilled' && registrationsSettled.value.success) {
        pendingRegistrationsCount = registrationsSettled.value.counts.pending;
        totalLandingRequestsInPeriod = registrationsSettled.value.items.filter((it) =>
            isWithinPeriod(it.created_at, startIso),
        ).length;
    }

    let ga4Visitors: number | null = null;
    let ga4HealthStatus: 'ready' | 'pending' | 'degraded' = 'pending';
    let ga4Note = 'GA4 Data API v1beta pendiente de respuesta en el servidor.';
    if (ga4Settled.status === 'fulfilled') {
        const rep = ga4Settled.value;
        if (rep.status === 'ok' && rep.summary) {
            ga4Visitors = rep.summary.visitors;
            ga4HealthStatus = 'ready';
            ga4Note = `${rep.summary.visitors} visitantes públicos en ${rep.range.label}.`;
        } else if (rep.status === 'pending_configuration') {
            ga4HealthStatus = 'pending';
            ga4Note = rep.message || 'Propiedad GA4 pendiente de configuración.';
        } else {
            ga4HealthStatus = 'degraded';
            ga4Note = rep.message || 'No fue posible consultar GA4 en este momento.';
        }
    }

    let trmUsdCop: number | null = null;
    let trmDate: string | null = null;
    if (trmSettled.status === 'fulfilled' && !trmSettled.value.error && trmSettled.value.data) {
        const payload = trmSettled.value.data as {
            rates?: { usd_cop?: number | null };
            effective_date?: string | null;
        };
        trmUsdCop = typeof payload.rates?.usd_cop === 'number' ? payload.rates.usd_cop : null;
        trmDate = payload.effective_date ?? null;
    }

    const clientsInPeriod = clients.filter((c) => isWithinPeriod(c.created_at, startIso));
    const creationsInPeriod = creations.filter((c) => isWithinPeriod(c.created_at, startIso));
    const activeCreations = creations.filter(
        (c) => c.status !== 'completed' && c.status !== 'cancelled',
    );
    const quotesInPeriod = quotes.filter((q) => isWithinPeriod(q.created_at, startIso));
    const fittingsInPeriod = fittings.filter((f) => isWithinPeriod(f.created_at, startIso));

    const evaluatedQuotes = quotesInPeriod.filter((q) =>
        ['sent', 'accepted', 'rejected', 'expired'].includes(q.status),
    );
    const acceptedQuotes = evaluatedQuotes.filter((q) => q.status === 'accepted');
    const quoteConversionRate =
        evaluatedQuotes.length > 0 ? pct(acceptedQuotes.length, evaluatedQuotes.length) : null;

    const ticketSource = acceptedQuotes.length > 0 ? acceptedQuotes : evaluatedQuotes;
    const copTotals = ticketSource
        .map(extractQuoteTotalCop)
        .filter((v): v is number => v !== null);
    const averageTicketCop =
        copTotals.length > 0
            ? Math.round(copTotals.reduce((acc, v) => acc + v, 0) / copTotals.length)
            : null;

    const fitStats = computeFirstTimeFitAccuracy(
        fittingsInPeriod.length > 0 ? fittingsInPeriod : fittings,
        adjustments,
    );

    const { metrics: stageFlow, totalTracked: totalTrackedWorkshopPieces } =
        computeStageDistribution(
            params.period === 'all'
                ? creations
                : creations.filter(
                      (c) =>
                          c.status !== 'completed' ||
                          isWithinPeriod(c.updated_at || c.created_at, startIso),
                  ),
        );

    const profileMap = new Map(commercialProfiles.map((p) => [p.creation_id, p]));
    const deliveriesInPeriod = creations.filter((c) => {
        const prof = profileMap.get(c.id);
        const isDelivered = c.status === 'completed' || prof?.delivery_status === 'delivered';
        if (!isDelivered) return false;
        return isWithinPeriod(prof?.delivery_date_actual || c.updated_at || c.created_at, startIso);
    }).length;

    const creationsNonCancelledInPeriod = creationsInPeriod.filter(
        (c) => c.status !== 'cancelled',
    ).length;

    const funnel = computeExecutiveFunnel({
        ga4Visitors,
        landingRequestsCount: totalLandingRequestsInPeriod,
        clientsCount: clientsInPeriod.length,
        creationsCount: creationsNonCancelledInPeriod,
        deliveriesCount: deliveriesInPeriod,
    });

    const cycleAndRetention = computeCycleTimeAndRetention({
        creations,
        commercialProfiles,
        clients,
    });

    const closedOrReadyCount = creations.filter(
        (c) => c.status === 'completed' || c.status === 'approved',
    ).length;
    const completedTotalCount = creations.filter((c) => c.status === 'completed').length;
    const deliveryCompliancePct =
        closedOrReadyCount > 0 ? pct(completedTotalCount, closedOrReadyCount) : null;

    const criticalMaterialsCount = materials.filter((m) => {
        const stock = Number(m.current_stock ?? 0);
        const threshold = Math.max(Number(m.min_purchase_unit ?? 1), 1.5);
        return m.is_active !== false && stock <= threshold;
    }).length;

    const deliveriesPendingClosureCount = creations.filter((c) => {
        if (c.status === 'cancelled') return false;
        const prof = profileMap.get(c.id);
        const readyWithoutDelivery = c.status === 'approved' && prof?.delivery_status !== 'delivered';
        const balanceOpen =
            Number(prof?.balance_pending_amount ?? 0) > 0 && prof?.delivery_status === 'ready';
        return readyWithoutDelivery || balanceOpen;
    }).length;

    const alerts = buildActionableAlerts({
        upcomingAppointmentsCount: upcomingAppointments.length,
        pendingRegistrationsCount,
        pendingPortalInteractionsCount,
        criticalMaterialsCount,
        deliveriesWithBalanceOrPendingCount: deliveriesPendingClosureCount,
    });

    let integrations: IntegrationConnectorHealth[] = [];
    let healthBackendMode: 'edge_function' | 'local_fallback' = 'edge_function';

    const edgeHealthOk =
        healthFnSettled.status === 'fulfilled' &&
        !healthFnSettled.value.error &&
        healthFnSettled.value.data?.success &&
        Array.isArray(healthFnSettled.value.data.connectors);

    if (edgeHealthOk) {
        const edgePayload = healthFnSettled.value.data as M11IntegrationHealthResponse;
        integrations = edgePayload.connectors.map((c) =>
            params.roleMode === 'admin' ? c : { ...c, adminDetails: null },
        );
        if (edgePayload.warnings?.length) {
            warnings.push(...edgePayload.warnings);
        }
    } else {
        healthBackendMode = 'local_fallback';
        integrations = await buildFallbackIntegrations({
            nowIso,
            roleMode: params.roleMode,
            ga4Status: ga4HealthStatus,
            ga4Note,
            trmUsdCop,
            trmDate,
            activePortals: activePortalsCount,
            pendingRegistrations: pendingRegistrationsCount,
            pendingInteractions: pendingPortalInteractionsCount,
            publishedPosts: publishedPostsCount,
        });
    }

    const realConnectors = integrations.filter((c) => c.category === 'real');
    const healthyIntegrationsCount = realConnectors.filter((c) => c.status === 'operational').length;

    return {
        generatedAt: nowIso,
        period: params.period,
        roleMode: params.roleMode,
        hero: {
            activeCreationsCount: activeCreations.length,
            creationsTrendPoints: computeCreationsTrendPoints(creations, now),
            quoteConversionRate,
            quoteConversionDeltaPct: null,
            acceptedQuotesCount: acceptedQuotes.length,
            evaluatedQuotesCount: evaluatedQuotes.length,
            firstTimeFitAccuracyPct: fitStats.accuracyPct,
            evaluatedFittingsCount: fitStats.evaluatedCount,
            healthyIntegrationsCount,
            totalRealIntegrationsCount: realConnectors.length,
            averageTicketCop,
            deliveryCompliancePct,
        },
        funnel,
        stageFlow,
        totalTrackedWorkshopPieces,
        avgCycleDays: cycleAndRetention.avgCycleDays,
        vipRetentionPct: cycleAndRetention.vipRetentionPct,
        vipRepeatClientsCount: cycleAndRetention.vipRepeatClientsCount,
        totalClientsInPeriod: clientsInPeriod.length,
        alerts,
        integrations,
        warnings,
        healthBackendMode,
    };
}
