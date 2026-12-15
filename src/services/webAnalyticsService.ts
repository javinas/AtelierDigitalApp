// ==============================================================================
// ATELIER DIGITAL — SERVICIO CLIENTE M13: ANALÍTICA WEB (GA4 DATA API)
// Archivo: src/services/webAnalyticsService.ts
// ==============================================================================
// Consulta exclusivamente la Edge Function autenticada `web-analytics-ga4`.
// Nunca expone secretos en el frontend ni inventa estadísticas simuladas.
// ==============================================================================

import { supabase } from '../supabase';
import type {
    AnalyticsDateRange,
    WebAnalyticsReportResponse,
} from '../types/webAnalytics';
import { getConfiguredGa4MeasurementId } from './webAnalyticsTracker';

export const GA4_DATA_SOURCE_NAME = 'Google Analytics 4 (Data API v1beta)';

function buildPendingRequirements(hasFrontendId: boolean, extraItems: string[] = []): string[] {
    const items = [...extraItems];
    if (!hasFrontendId) {
        items.push('EXPO_PUBLIC_GA4_MEASUREMENT_ID (Measurement ID G-XXXXXXXXXX en entorno web / Vercel)');
    }
    items.push('GA4_PROPERTY_ID (ID numérico de propiedad GA4 en Supabase Secrets)');
    items.push(
        'GA4_SERVICE_ACCOUNT_JSON o GA4_SERVICE_ACCOUNT_EMAIL + GA4_SERVICE_ACCOUNT_PRIVATE_KEY (Secrets en Supabase)',
    );
    return items;
}

async function extractEdgeFunctionErrorMessage(error: unknown): Promise<string | null> {
    if (!error || typeof error !== 'object') return null;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
        try {
            const cloned = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
            const parsed = (await cloned.json()) as { message?: string; error?: string };
            const serverMsg = (parsed?.message || parsed?.error || '').trim();
            if (serverMsg) return serverMsg;
        } catch {
            // Intentar leer como texto si no es JSON
        }
        try {
            const clonedText = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
            const txt = (await clonedText.text()).trim();
            if (txt) return txt.slice(0, 260);
        } catch {
            // Continuar con error.message
        }
    }
    const msg = (error as { message?: string }).message;
    return msg ? msg.trim() : null;
}

export async function fetchWebAnalyticsReport(params: {
    range: AnalyticsDateRange;
    viewerRole: 'admin' | 'designer' | null;
}): Promise<WebAnalyticsReportResponse> {
    const { range, viewerRole } = params;
    const hasFrontendMeasurementId = Boolean(getConfiguredGa4MeasurementId());
    const nowIso = new Date().toISOString();

    try {
        const { data, error } = await supabase.functions.invoke('web-analytics-ga4', {
            body: {
                preset: range.preset,
                label: range.label,
                startDate: range.startDate,
                endDate: range.endDate,
                previousStartDate: range.previousStartDate,
                previousEndDate: range.previousEndDate,
            },
        });

        if (error) {
            const statusCode = (error as { context?: { status?: number } })?.context?.status;
            const rawMessage = error.message || '';
            const detailedMessage = await extractEdgeFunctionErrorMessage(error);
            const isNotDeployedOrUnavailable =
                statusCode === 404 ||
                /failed to send a request to the edge function|not found/i.test(rawMessage);

            if (isNotDeployedOrUnavailable) {
                return {
                    status: 'pending_configuration',
                    dataSource: GA4_DATA_SOURCE_NAME,
                    updatedAt: nowIso,
                    range,
                    viewerRole,
                    configStatus: {
                        hasPropertyId: false,
                        hasServiceAccount: false,
                        hasFrontendMeasurementId,
                        edgeFunctionDeployed: false,
                        missingRequirements: buildPendingRequirements(hasFrontendMeasurementId, [
                            'Despliegue de la Edge Function `web-analytics-ga4` en Supabase (pendiente de autorización)',
                        ]),
                    },
                    message:
                        'Pendiente de configuración: la función backend `web-analytics-ga4` y las credenciales de Google Analytics 4 aún no están habilitadas en este entorno.',
                };
            }

            if (statusCode === 401 || statusCode === 403) {
                return {
                    status: 'error',
                    dataSource: GA4_DATA_SOURCE_NAME,
                    updatedAt: nowIso,
                    range,
                    viewerRole,
                    configStatus: {
                        hasPropertyId: false,
                        hasServiceAccount: false,
                        hasFrontendMeasurementId,
                        edgeFunctionDeployed: true,
                        missingRequirements: [],
                    },
                    message: 'Acceso restringido: se requiere sesión autenticada con rol Diseñadora o Administrador.',
                };
            }

            return {
                status: 'error',
                dataSource: GA4_DATA_SOURCE_NAME,
                updatedAt: nowIso,
                range,
                viewerRole,
                configStatus: {
                    hasPropertyId: false,
                    hasServiceAccount: false,
                    hasFrontendMeasurementId,
                    edgeFunctionDeployed: true,
                    missingRequirements: [],
                },
                message:
                    detailedMessage ||
                    rawMessage ||
                    'No fue posible consultar Google Analytics 4.',
            };
        }

        if (!data || typeof data !== 'object') {
            return {
                status: 'error',
                dataSource: GA4_DATA_SOURCE_NAME,
                updatedAt: nowIso,
                range,
                viewerRole,
                configStatus: {
                    hasPropertyId: false,
                    hasServiceAccount: false,
                    hasFrontendMeasurementId,
                    edgeFunctionDeployed: true,
                    missingRequirements: [],
                },
                message: 'Respuesta vacía desde el servicio de analítica web.',
            };
        }

        const payload = data as WebAnalyticsReportResponse;
        const missingList = [...(payload.configStatus?.missingRequirements || [])];
        if (!hasFrontendMeasurementId) {
            missingList.unshift(
                'EXPO_PUBLIC_GA4_MEASUREMENT_ID (Measurement ID G-XXXXXXXXXX en entorno web / Vercel)',
            );
        }

        return {
            ...payload,
            range: payload.range || range,
            dataSource: payload.dataSource || GA4_DATA_SOURCE_NAME,
            updatedAt: payload.updatedAt || nowIso,
            viewerRole: payload.viewerRole ?? viewerRole,
            configStatus: {
                hasPropertyId: Boolean(payload.configStatus?.hasPropertyId),
                hasServiceAccount: Boolean(payload.configStatus?.hasServiceAccount),
                hasFrontendMeasurementId,
                edgeFunctionDeployed: Boolean(payload.configStatus?.edgeFunctionDeployed ?? true),
                missingRequirements: missingList,
            },
        };
    } catch (err: any) {
        return {
            status: 'pending_configuration',
            dataSource: GA4_DATA_SOURCE_NAME,
            updatedAt: nowIso,
            range,
            viewerRole,
            configStatus: {
                hasPropertyId: false,
                hasServiceAccount: false,
                hasFrontendMeasurementId,
                edgeFunctionDeployed: false,
                missingRequirements: buildPendingRequirements(hasFrontendMeasurementId, [
                    'Despliegue de la Edge Function `web-analytics-ga4` en Supabase (pendiente de autorización)',
                ]),
            },
            message:
                err?.message ||
                'Pendiente de configuración: autoriza la integración con Google Analytics 4 para visualizar estadísticas reales.',
        };
    }
}
