// ==============================================================================
// ATELIER DIGITAL — MOTOR PURO: M11 TABLERO EJECUTIVO & INTEGRACIONES
// Archivo: src/utils/executiveDashboardEngine.ts
// ==============================================================================
// Funciones puras deterministas (cero dependencias React/Supabase/DOM) para
// calcular KPIs transversales, embudo, distribución de taller, precisión de
// calce, retención VIP, alertas accionables y exportación CSV de M11.
// Completamente aislado de M14 (Finanzas Personales).
// ==============================================================================

import {
    AtelierStageMetric,
    ExecutiveAlertItem,
    ExecutiveDashboardSnapshot,
    ExecutiveFunnelStage,
    ExecutivePeriodPreset,
} from '../types/executiveDashboard';

export interface ClientSliceRow {
    id: string;
    status?: string | null;
    created_at?: string | null;
}

export interface CreationSliceRow {
    id: string;
    client_id?: string | null;
    name?: string | null;
    status: string;
    photo_url?: string | null;
    target_date?: string | null;
    created_at?: string | null;
    updated_at?: string | null;
}

export interface CommercialQuoteSliceRow {
    id: string;
    creation_id: string;
    status: string;
    currency?: string | null;
    total_price?: number | null;
    snapshot_data?: { total?: number | null } | null;
    calculation?: { total?: number | null } | null;
    created_at?: string | null;
    accepted_at?: string | null;
}

export interface CommercialProfileSliceRow {
    creation_id: string;
    payment_status?: string | null;
    delivery_status?: string | null;
    balance_pending_amount?: number | null;
    delivery_date_actual?: string | null;
}

export interface FittingSessionSliceRow {
    id: string;
    creation_id: string;
    session_number?: number | null;
    status: string;
    balance_assessment?: string | null;
    scheduled_at?: string | null;
    conducted_at?: string | null;
    created_at?: string | null;
}

export interface FittingAdjustmentSliceRow {
    id: string;
    fitting_session_id: string;
    status: string;
    severity?: string | null;
}

export interface MaterialStockSliceRow {
    id: string;
    name: string;
    current_stock?: number | null;
    min_purchase_unit?: number | null;
    unit?: string | null;
    is_active?: boolean | null;
}

export interface AppointmentSliceRow {
    id: string;
    title?: string | null;
    starts_at: string;
    status: string;
    appointment_type?: string | null;
}

export const EXECUTIVE_PERIOD_LABELS: Record<ExecutivePeriodPreset, string> = {
    '30d': '30 días',
    '90d': 'Trimestre',
    year: 'Año actual',
    all: 'Todo el historial',
};

export function getPeriodStartIso(
    period: ExecutivePeriodPreset,
    referenceNow: Date = new Date(),
): string | null {
    if (period === 'all') return null;
    if (period === 'year') {
        return new Date(referenceNow.getFullYear(), 0, 1, 0, 0, 0, 0).toISOString();
    }
    const days = period === '30d' ? 30 : 90;
    return new Date(referenceNow.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

export function isWithinPeriod(isoDate: string | null | undefined, startIso: string | null): boolean {
    if (!startIso) return true;
    if (!isoDate) return false;
    return isoDate >= startIso;
}

export function extractQuoteTotalCop(q: CommercialQuoteSliceRow): number | null {
    const raw =
        q.snapshot_data?.total ??
        q.calculation?.total ??
        q.total_price ??
        null;
    const val = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(val) || val <= 0) return null;
    if (q.currency && q.currency !== 'COP') return null;
    return val;
}

export function pct(part: number, total: number): number {
    if (total <= 0) return 0;
    return Math.round((part / total) * 1000) / 10;
}

function stepConversion(current: number | null, prev: number | null): number | null {
    if (current === null || prev === null || prev <= 0) return null;
    return Math.round((current / prev) * 1000) / 10;
}

export function computeCreationsTrendPoints(
    creations: CreationSliceRow[],
    referenceNow: Date = new Date(),
): number[] {
    const buckets = [0, 0, 0, 0, 0, 0];
    const nowMs = referenceNow.getTime();
    const bucketMs = 30 * 24 * 60 * 60 * 1000;
    for (const c of creations) {
        if (!c.created_at || c.status === 'cancelled') continue;
        const createdMs = Date.parse(c.created_at);
        if (!Number.isFinite(createdMs) || createdMs > nowMs) continue;
        const diffBuckets = Math.floor((nowMs - createdMs) / bucketMs);
        if (diffBuckets >= 0 && diffBuckets < 6) {
            const idx = 5 - diffBuckets;
            buckets[idx] += 1;
        }
    }
    return buckets;
}

export function computeExecutiveFunnel(params: {
    ga4Visitors: number | null;
    landingRequestsCount: number | null;
    clientsCount: number;
    creationsCount: number;
    deliveriesCount: number;
}): ExecutiveFunnelStage[] {
    const {
        ga4Visitors,
        landingRequestsCount,
        clientsCount,
        creationsCount,
        deliveriesCount,
    } = params;

    return [
        {
            key: 'web_visitors',
            label: 'Visitas Web',
            shortLabel: 'Visitas Web',
            moduleCode: 'M13',
            count: ga4Visitors,
            conversionFromPrevPct: null,
            note:
                ga4Visitors === null
                    ? 'Sin lectura GA4 activa o pendiente'
                    : 'Visitantes únicos públicos (M13)',
            designerRoute: '/(designer)/analytics',
            adminRoute: '/(admin)/analytics-admin',
        },
        {
            key: 'landing_requests',
            label: 'Solicitudes Landing',
            shortLabel: 'Solicitudes M09',
            moduleCode: 'M09',
            count: landingRequestsCount,
            conversionFromPrevPct: stepConversion(landingRequestsCount, ga4Visitors),
            note: 'Registros desde bykatherinecarroll.com',
            designerRoute: '/(designer)/client-portal',
            adminRoute: '/(admin)/clients',
        },
        {
            key: 'clients',
            label: 'Clientas Registradas',
            shortLabel: 'Clientas M01',
            moduleCode: 'M01',
            count: clientsCount,
            conversionFromPrevPct: stepConversion(clientsCount, landingRequestsCount),
            note: 'Expedientes activos en el período',
            designerRoute: '/(designer)/clients',
            adminRoute: '/(admin)/clients',
        },
        {
            key: 'creations',
            label: 'Creaciones Iniciadas',
            shortLabel: 'Creaciones M03',
            moduleCode: 'M03',
            count: creationsCount,
            conversionFromPrevPct: stepConversion(creationsCount, clientsCount),
            note: 'Piezas de autor en diseño, corte o prueba',
            designerRoute: '/(designer)/creations',
            adminRoute: '/(admin)/finances-admin',
        },
        {
            key: 'deliveries',
            label: 'Entregas Realizadas',
            shortLabel: 'Entregas M06',
            moduleCode: 'M06',
            count: deliveriesCount,
            conversionFromPrevPct: stepConversion(deliveriesCount, creationsCount),
            note: 'Piezas entregadas con ceremonial M06',
            designerRoute: '/(designer)/fittings',
            adminRoute: '/(admin)/finances-admin',
        },
    ];
}

export function computeStageDistribution(creations: CreationSliceRow[]): {
    metrics: AtelierStageMetric[];
    totalTracked: number;
} {
    const activeSet = creations.filter((c) => c.status !== 'cancelled');
    const totalTracked = activeSet.length;

    const definitions: {
        key: string;
        label: string;
        statuses: string[];
        accentColor: string;
    }[] = [
        {
            key: 'design',
            label: 'Diseño & Patronaje',
            statuses: ['draft', 'active'],
            accentColor: '#DFBD83',
        },
        {
            key: 'production',
            label: 'Corte & Confección',
            statuses: ['production'],
            accentColor: '#A78350',
        },
        {
            key: 'fitting',
            label: 'Pruebas de Calce',
            statuses: ['fitting'],
            accentColor: '#7D5A68',
        },
        {
            key: 'approved',
            label: 'Listas para Entrega',
            statuses: ['approved'],
            accentColor: '#8A6A4A',
        },
        {
            key: 'completed',
            label: 'Entregadas',
            statuses: ['completed'],
            accentColor: '#5B7562',
        },
    ];

    const metrics: AtelierStageMetric[] = definitions.map((def) => {
        const count = activeSet.filter((c) => def.statuses.includes(c.status)).length;
        return {
            key: def.key,
            label: def.label,
            count,
            percentage: pct(count, totalTracked),
            accentColor: def.accentColor,
        };
    });

    return { metrics, totalTracked };
}

export function computeFirstTimeFitAccuracy(
    sessions: FittingSessionSliceRow[],
    adjustments: FittingAdjustmentSliceRow[],
): { accuracyPct: number | null; evaluatedCount: number } {
    const evaluated = sessions.filter((s) => s.status !== 'cancelled' && s.status !== 'scheduled');
    if (evaluated.length === 0) {
        return { accuracyPct: null, evaluatedCount: 0 };
    }

    const firstRound = evaluated.filter((s) => s.session_number === 1);
    const sample = firstRound.length > 0 ? firstRound : evaluated;

    const criticalAdjustmentSessionIds = new Set(
        adjustments
            .filter((a) => a.severity === 'critical' && a.status !== 'cancelled')
            .map((a) => a.fitting_session_id),
    );

    const accurateCount = sample.filter((s) => {
        if (s.balance_assessment === 'structural_revision') return false;
        if (criticalAdjustmentSessionIds.has(s.id)) return false;
        return (
            s.status === 'approved' ||
            s.balance_assessment === 'balanced' ||
            s.balance_assessment === 'minor_tweaks'
        );
    }).length;

    return {
        accuracyPct: pct(accurateCount, sample.length),
        evaluatedCount: sample.length,
    };
}

export function computeCycleTimeAndRetention(params: {
    creations: CreationSliceRow[];
    commercialProfiles: CommercialProfileSliceRow[];
    clients: ClientSliceRow[];
}): {
    avgCycleDays: number | null;
    vipRetentionPct: number | null;
    vipRepeatClientsCount: number;
} {
    const profileByCreation = new Map(
        params.commercialProfiles.map((p) => [p.creation_id, p]),
    );

    const cycleDurations: number[] = [];
    const creationsByClient = new Map<string, number>();

    for (const c of params.creations) {
        if (c.status !== 'cancelled' && c.client_id) {
            creationsByClient.set(c.client_id, (creationsByClient.get(c.client_id) ?? 0) + 1);
        }

        const prof = profileByCreation.get(c.id);
        const isDelivered = c.status === 'completed' || prof?.delivery_status === 'delivered';
        if (!isDelivered || !c.created_at) continue;

        const endIso = prof?.delivery_date_actual || c.updated_at;
        if (!endIso) continue;

        const startMs = Date.parse(c.created_at);
        const endMs = Date.parse(endIso);
        if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
            const days = Math.max(1, Math.round((endMs - startMs) / (24 * 60 * 60 * 1000)));
            cycleDurations.push(days);
        }
    }

    const avgCycleDays =
        cycleDurations.length > 0
            ? Math.round(cycleDurations.reduce((acc, d) => acc + d, 0) / cycleDurations.length)
            : null;

    const totalClientsWithOrders = creationsByClient.size;
    const vipRepeatClientsCount = Array.from(creationsByClient.values()).filter((n) => n >= 2).length;
    const vipRetentionPct =
        totalClientsWithOrders > 0 ? pct(vipRepeatClientsCount, totalClientsWithOrders) : null;

    return { avgCycleDays, vipRetentionPct, vipRepeatClientsCount };
}

export function buildActionableAlerts(params: {
    upcomingAppointmentsCount: number;
    pendingRegistrationsCount: number;
    pendingPortalInteractionsCount: number;
    criticalMaterialsCount: number;
    deliveriesWithBalanceOrPendingCount: number;
    pendingHabeasDataCount?: number;
    overdueScheduledCampaignsCount?: number;
    marketingBouncedOrComplainedCount?: number;
    archivePendingCurationsCount?: number;
    designMoodboardsPendingCount?: number;
}): ExecutiveAlertItem[] {
    const alerts: ExecutiveAlertItem[] = [];

    if ((params.pendingHabeasDataCount ?? 0) > 0) {
        const count = params.pendingHabeasDataCount ?? 0;
        alerts.push({
            id: 'alert_m10_habeas_data',
            severity: 'high',
            moduleCode: 'M10',
            title: 'Solicitudes de Habeas Data pendientes (Ley 1581)',
            description: `${count} solicitud(es) de protección de datos sin cerrar. Recuerda los plazos legales de 10 y 15 días hábiles.`,
            count,
            ctaLabel: 'Atender',
            designerRoute: '/(designer)/settings',
            adminRoute: '/(admin)/communications',
        });
    }

    if (params.pendingRegistrationsCount > 0) {
        alerts.push({
            id: 'alert_landing_registrations',
            severity: 'high',
            moduleCode: 'M09',
            title: 'Solicitudes desde la landing pendientes',
            description: `${params.pendingRegistrationsCount} registro(s) esperan aprobación para acceder al Portal privado.`,
            count: params.pendingRegistrationsCount,
            ctaLabel: 'Ir',
            designerRoute: '/(designer)/client-portal',
            adminRoute: '/(admin)/clients',
        });
    }

    if (params.deliveriesWithBalanceOrPendingCount > 0) {
        alerts.push({
            id: 'alert_deliveries_closure',
            severity: 'high',
            moduleCode: 'M06',
            title: 'Entregas o paz y salvo por cerrar',
            description: `${params.deliveriesWithBalanceOrPendingCount} creación(es) en etapa final o con saldo pendiente.`,
            count: params.deliveriesWithBalanceOrPendingCount,
            ctaLabel: 'Ir',
            designerRoute: '/(designer)/fittings',
            adminRoute: '/(admin)/finances-admin',
        });
    }

    if ((params.overdueScheduledCampaignsCount ?? 0) > 0) {
        const count = params.overdueScheduledCampaignsCount ?? 0;
        alerts.push({
            id: 'alert_m15_scheduled_campaigns',
            severity: 'medium',
            moduleCode: 'M15',
            title: 'Campañas programadas listas para despacho',
            description: `${count} boletín(es) en M15 alcanzaron su fecha programada y esperan procesamiento de lote.`,
            count,
            ctaLabel: 'Ir',
            designerRoute: '/(designer)/campaigns',
            adminRoute: '/(admin)/campaigns',
        });
    }

    if ((params.marketingBouncedOrComplainedCount ?? 0) > 0) {
        const count = params.marketingBouncedOrComplainedCount ?? 0;
        alerts.push({
            id: 'alert_m15_bounces_suppressed',
            severity: 'medium',
            moduleCode: 'M15',
            title: 'Correos rebotados o quejas suprimidas en M15',
            description: `${count} dirección(es) suprimida(s) automáticamente para proteger la reputación anti-spam del dominio.`,
            count,
            ctaLabel: 'Revisar',
            designerRoute: '/(designer)/campaigns',
            adminRoute: '/(admin)/campaigns',
        });
    }

    if (params.upcomingAppointmentsCount > 0) {
        alerts.push({
            id: 'alert_upcoming_appointments',
            severity: 'medium',
            moduleCode: 'M08',
            title: 'Citas en los próximos 3 días',
            description: `${params.upcomingAppointmentsCount} compromiso(s) programado(s) en la Agenda Unificada.`,
            count: params.upcomingAppointmentsCount,
            ctaLabel: 'Ir',
            designerRoute: '/(designer)/agenda',
            adminRoute: null,
        });
    }

    if (params.pendingPortalInteractionsCount > 0) {
        alerts.push({
            id: 'alert_portal_interactions',
            severity: 'medium',
            moduleCode: 'M09',
            title: 'Comentarios o aprobaciones de clientas',
            description: `${params.pendingPortalInteractionsCount} interacción(es) de portal sin revisar.`,
            count: params.pendingPortalInteractionsCount,
            ctaLabel: 'Ir',
            designerRoute: '/(designer)/client-portal',
            adminRoute: '/(admin)/clients',
        });
    }

    if ((params.designMoodboardsPendingCount ?? 0) > 0) {
        const count = params.designMoodboardsPendingCount ?? 0;
        alerts.push({
            id: 'alert_m04_design_pending',
            severity: 'info',
            moduleCode: 'M04',
            title: 'Creaciones activas sin boceto o moodboard aprobado',
            description: `${count} creación(es) en diseño inicial aún no registran fotografía/boceto ni moodboard aprobado.`,
            count,
            ctaLabel: 'Ir',
            designerRoute: '/(designer)/creations',
            adminRoute: null,
        });
    }

    if ((params.archivePendingCurationsCount ?? 0) > 0) {
        const count = params.archivePendingCurationsCount ?? 0;
        alerts.push({
            id: 'alert_legado_curation',
            severity: 'info',
            moduleCode: 'LEGADO',
            title: 'Piezas de Legado en revisión o corrección',
            description: `${count} pieza(s) del Archivo Histórico requieren validación para publicarse en /legado.`,
            count,
            ctaLabel: 'Curar',
            designerRoute: '/(designer)/brand-archive',
            adminRoute: '/legado',
        });
    }

    if (params.criticalMaterialsCount > 0) {
        alerts.push({
            id: 'alert_critical_materials',
            severity: 'info',
            moduleCode: 'M05',
            title: 'Materiales textiles con stock crítico',
            description: `${params.criticalMaterialsCount} insumo(s) activos iguales o por debajo de su mínimo sugerido.`,
            count: params.criticalMaterialsCount,
            ctaLabel: 'Ir',
            designerRoute: '/(designer)/materials',
            adminRoute: null,
        });
    }

    return alerts;
}

export function buildExecutiveCsv(snapshot: ExecutiveDashboardSnapshot): string {
    const escapeCell = (val: unknown) => {
        const raw = val === null || val === undefined ? '' : String(val);
        const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
        return `"${safe.replace(/"/g, '""')}"`;
    };

    const lines: string[] = [
        ['BY KATHERINE CARROLL · ATELIER DIGITAL', 'M11 REPORTE EJECUTIVO TRANSVERSAL'].map(escapeCell).join(','),
        ['Generado', snapshot.generatedAt].map(escapeCell).join(','),
        ['Período', EXECUTIVE_PERIOD_LABELS[snapshot.period]].map(escapeCell).join(','),
        ['Rol de consulta', snapshot.roleMode].map(escapeCell).join(','),
        '',
        ['SECCIÓN', 'INDICADOR / CONECTOR', 'MÓDULO', 'VALOR / ESTADO', 'DETALLE'].map(escapeCell).join(','),
        ['Hero KPI', 'Creaciones Activas', 'M03', snapshot.hero.activeCreationsCount, 'Piezas no canceladas'].map(escapeCell).join(','),
        [
            'Hero KPI',
            'Conversión de Cotizaciones',
            'M03',
            snapshot.hero.quoteConversionRate !== null ? `${snapshot.hero.quoteConversionRate}%` : 'Sin datos',
            `${snapshot.hero.acceptedQuotesCount}/${snapshot.hero.evaluatedQuotesCount} evaluadas`,
        ].map(escapeCell).join(','),
        [
            'Hero KPI',
            'Precisión de Calce 1ª Prueba',
            'M06',
            snapshot.hero.firstTimeFitAccuracyPct !== null ? `${snapshot.hero.firstTimeFitAccuracyPct}%` : 'Sin datos',
            `${snapshot.hero.evaluatedFittingsCount} pruebas evaluadas`,
        ].map(escapeCell).join(','),
        [
            'Hero KPI',
            'Integraciones Activas',
            'M11',
            `${snapshot.hero.healthyIntegrationsCount}/${snapshot.hero.totalRealIntegrationsCount}`,
            'Conectores operativos reales',
        ].map(escapeCell).join(','),
        [
            'Operación',
            'Tiempo Promedio de Ciclo',
            'M03/M06',
            snapshot.avgCycleDays !== null ? `${snapshot.avgCycleDays} días` : 'Sin datos',
            'Desde creación hasta entrega',
        ].map(escapeCell).join(','),
        [
            'Operación',
            'Retención VIP (2+ piezas)',
            'M01/M03',
            snapshot.vipRetentionPct !== null ? `${snapshot.vipRetentionPct}%` : 'Sin datos',
            `${snapshot.vipRepeatClientsCount} clientas recurrentes`,
        ].map(escapeCell).join(','),
    ];

    for (const stage of snapshot.funnel) {
        lines.push(
            [
                'Embudo',
                stage.label,
                stage.moduleCode,
                stage.count !== null ? stage.count : 'N/D',
                stage.conversionFromPrevPct !== null ? `Paso: ${stage.conversionFromPrevPct}%` : stage.note,
            ]
                .map(escapeCell)
                .join(','),
        );
    }

    for (const st of snapshot.stageFlow) {
        lines.push(
            ['Taller', st.label, 'M03', `${st.count} (${st.percentage}%)`, 'Distribución actual']
                .map(escapeCell)
                .join(','),
        );
    }

    for (const al of snapshot.alerts) {
        lines.push(
            ['Alerta', al.title, al.moduleCode, al.count, al.description].map(escapeCell).join(','),
        );
    }

    for (const conn of snapshot.integrations) {
        lines.push(
            [
                conn.category === 'real' ? 'Integración Real' : 'Roadmap',
                conn.name,
                conn.moduleCode,
                conn.statusLabel,
                conn.summary,
            ]
                .map(escapeCell)
                .join(','),
        );
    }

    return `\uFEFF${lines.join('\r\n')}`;
}
