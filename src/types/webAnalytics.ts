// ==============================================================================
// ATELIER DIGITAL — TIPOS CANÓNICOS: M13 ANALÍTICA WEB Y MARKETING
// Archivo: src/types/webAnalytics.ts
// ==============================================================================
// Contratos compartidos entre el tracker SPA (GA4), la Edge Function segura
// `web-analytics-ga4` y el dashboard M13 en Diseñadora y Administrador.
// ==============================================================================

export type AnalyticsPeriodPreset =
    | '7d'
    | '30d'
    | '90d'
    | 'this_month'
    | 'last_month'
    | 'custom';

export type AnalyticsConsentState = 'granted' | 'denied' | null;

export interface AnalyticsDateRange {
    preset: AnalyticsPeriodPreset;
    label: string;
    startDate: string; // YYYY-MM-DD
    endDate: string; // YYYY-MM-DD
    previousStartDate: string; // YYYY-MM-DD
    previousEndDate: string; // YYYY-MM-DD
}

export interface AnalyticsKpiSummary {
    visitors: number;
    previousVisitors: number;
    visitorsChangePct: number | null;
    sessions: number;
    previousSessions: number;
    sessionsChangePct: number | null;
    pageViews: number;
    previousPageViews: number;
    pageViewsChangePct: number | null;
    avgEngagementSeconds: number;
    previousAvgEngagementSeconds: number;
    avgEngagementChangePct: number | null;
    pagesPerSession?: number;
    engagementRatePct?: number | null;
}

export interface AnalyticsTimeSeriesPoint {
    date: string; // YYYY-MM-DD
    label: string;
    pageViews: number;
    previousPageViews: number;
    visitors: number;
    previousVisitors: number;
}

export interface AnalyticsTopPageRow {
    path: string;
    title: string;
    pageViews: number;
    visitors: number;
    avgEngagementSeconds: number;
}

export type TrafficSourceBucketName =
    | 'Google'
    | 'Instagram'
    | 'Facebook'
    | 'WhatsApp'
    | 'Email / Campañas M15'
    | 'Tráfico directo'
    | 'Otras referencias';

export interface AnalyticsTrafficSourceRow {
    sourceBucket: TrafficSourceBucketName;
    sessions: number;
    visitors: number;
    sharePct: number;
}

export interface AnalyticsScrollDepthRow {
    thresholdPct: 25 | 50 | 75 | 90;
    events: number;
    shareOfPageViewsPct: number;
}

export interface AnalyticsInteractionRow {
    eventName: string;
    label: string;
    count: number;
}

export interface AnalyticsLandingPageRow {
    path: string;
    title: string;
    sessions: number;
    visitors: number;
}

export interface AnalyticsContactClicks {
    whatsapp: number;
    email: number;
    phone: number;
    social: number;
    contactFormSubmit: number;
}

export interface AnalyticsBehaviorSection {
    scrollDepth: AnalyticsScrollDepthRow[];
    relevantInteractions: AnalyticsInteractionRow[];
    landingPages: AnalyticsLandingPageRow[];
    contactClicks: AnalyticsContactClicks;
}

export type DeviceCategoryKey = 'mobile' | 'desktop' | 'tablet';

export interface AnalyticsDeviceRow {
    category: DeviceCategoryKey;
    label: string;
    visitors: number;
    sessions: number;
    sharePct: number;
}

export interface AnalyticsGeoRow {
    country: string;
    city: string;
    visitors: number;
    sessions: number;
    sharePct: number;
}

export interface AnalyticsLanguageRow {
    language: string;
    label: string;
    visitors: number;
    sessions: number;
    sharePct: number;
}

export interface AnalyticsUtmCampaignRow {
    source: string;
    medium: string;
    campaign: string;
    sessions: number;
    visitors: number;
    engagementRatePct: number | null;
}

export interface AnalyticsConfigStatus {
    hasPropertyId: boolean;
    hasServiceAccount: boolean;
    hasFrontendMeasurementId: boolean;
    edgeFunctionDeployed: boolean;
    missingRequirements: string[];
}

export type AnalyticsReportStatus = 'ok' | 'pending_configuration' | 'error';

export interface WebAnalyticsReportResponse {
    status: AnalyticsReportStatus;
    dataSource: string;
    updatedAt: string;
    range: AnalyticsDateRange;
    viewerRole: 'admin' | 'designer' | null;
    configStatus: AnalyticsConfigStatus;
    message?: string;
    summary?: AnalyticsKpiSummary;
    trafficSeries?: AnalyticsTimeSeriesPoint[];
    topPages?: AnalyticsTopPageRow[];
    trafficSources?: AnalyticsTrafficSourceRow[];
    behavior?: AnalyticsBehaviorSection;
    devices?: AnalyticsDeviceRow[];
    geoLocations?: AnalyticsGeoRow[];
    languages?: AnalyticsLanguageRow[];
    utmCampaigns?: AnalyticsUtmCampaignRow[];
}
