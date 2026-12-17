// ==============================================================================
// ATELIER DIGITAL — TIPOS: M11 DASHBOARD EJECUTIVO & CENTRO DE INTEGRACIONES
// Archivo: src/types/executiveDashboard.ts
// ==============================================================================
// Contratos tipados para el Tablero Ejecutivo Transversal y el Hub de Salud
// de Integraciones. Completamente aislado de M14 (Finanzas Personales).
// ==============================================================================

export type ExecutivePeriodPreset = '30d' | '90d' | 'year' | 'all';

export type ExecutiveRoleMode = 'designer' | 'admin';

export type ExecutiveViewportMode = 'auto' | 'mobile' | 'tablet' | 'laptop' | 'desktop';

export type IntegrationHealthStatus =
    | 'operational'
    | 'attention'
    | 'pending'
    | 'degraded'
    | 'upcoming';

export interface ExecutiveHeroKpis {
    activeCreationsCount: number;
    creationsTrendPoints: number[];
    quoteConversionRate: number | null;
    quoteConversionDeltaPct: number | null;
    acceptedQuotesCount: number;
    evaluatedQuotesCount: number;
    firstTimeFitAccuracyPct: number | null;
    evaluatedFittingsCount: number;
    healthyIntegrationsCount: number;
    totalRealIntegrationsCount: number;
    averageTicketCop: number | null;
    deliveryCompliancePct: number | null;
}

export interface ExecutiveFunnelStage {
    key: 'web_visitors' | 'landing_requests' | 'clients' | 'creations' | 'deliveries';
    label: string;
    shortLabel: string;
    moduleCode: string;
    count: number | null;
    conversionFromPrevPct: number | null;
    note: string;
    designerRoute: string;
    adminRoute: string | null;
}

export interface AtelierStageMetric {
    key: string;
    label: string;
    count: number;
    percentage: number;
    accentColor: string;
}

export type ExecutiveAlertSeverity = 'high' | 'medium' | 'info';

export interface ExecutiveAlertItem {
    id: string;
    severity: ExecutiveAlertSeverity;
    moduleCode: string;
    title: string;
    description: string;
    count: number;
    ctaLabel: string;
    designerRoute: string;
    adminRoute: string | null;
}

export interface IntegrationConfigFlag {
    label: string;
    ok: boolean;
}

export interface IntegrationAdminDetails {
    edgeFunctions: string[];
    latencyMs?: number | null;
    configFlags?: IntegrationConfigFlag[];
    diagnosticNote?: string | null;
}

export interface IntegrationConnectorHealth {
    id: string;
    name: string;
    moduleCode: string;
    category: 'real' | 'upcoming';
    status: IntegrationHealthStatus;
    statusLabel: string;
    summary: string;
    lastCheckedAt: string;
    metricBadge?: string | null;
    designerRoute?: string | null;
    adminTargetRoute?: string | null;
    adminDetails?: IntegrationAdminDetails | null;
}

export interface M11IntegrationHealthResponse {
    success: boolean;
    checkedAt: string;
    viewerRole: ExecutiveRoleMode;
    probesExecuted: boolean;
    connectors: IntegrationConnectorHealth[];
    warnings: string[];
}

export interface ExecutiveDashboardSnapshot {
    generatedAt: string;
    period: ExecutivePeriodPreset;
    roleMode: ExecutiveRoleMode;
    hero: ExecutiveHeroKpis;
    funnel: ExecutiveFunnelStage[];
    stageFlow: AtelierStageMetric[];
    totalTrackedWorkshopPieces: number;
    avgCycleDays: number | null;
    vipRetentionPct: number | null;
    vipRepeatClientsCount: number;
    totalClientsInPeriod: number;
    alerts: ExecutiveAlertItem[];
    integrations: IntegrationConnectorHealth[];
    warnings: string[];
    healthBackendMode: 'edge_function' | 'local_fallback';
}
