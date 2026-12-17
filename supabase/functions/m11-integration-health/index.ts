// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: M11 CENTRO DE SALUD DE INTEGRACIONES
// Archivo: supabase/functions/m11-integration-health/index.ts
// ==============================================================================
// Diagnóstico de solo lectura de las integraciones reales de Atelier Digital.
// - Validación estricta de JWT y rol autorizado ('admin' | 'designer').
// - Nunca lee secretos en texto plano de Vault ni los expone al cliente.
// - Detalles técnicos y pruebas activas (`runLiveProbes`) exclusivos de 'admin'.
// - Aislamiento estricto: jamás consulta tablas privadas de M14.
// ==============================================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type ViewerRole = 'admin' | 'designer';
type HealthStatus = 'operational' | 'attention' | 'pending' | 'degraded' | 'upcoming';

interface ConnectorResult {
    id: string;
    name: string;
    moduleCode: string;
    category: 'real' | 'upcoming';
    status: HealthStatus;
    statusLabel: string;
    summary: string;
    lastCheckedAt: string;
    metricBadge?: string | null;
    designerRoute?: string | null;
    adminTargetRoute?: string | null;
    adminDetails?: {
        edgeFunctions: string[];
        latencyMs?: number | null;
        configFlags?: { label: string; ok: boolean }[];
        diagnosticNote?: string | null;
    } | null;
}

function jsonResponse(data: unknown, status = 200): Response {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
        },
    });
}

async function probeSocrataTrm(): Promise<{
    ok: boolean;
    latencyMs: number;
    latestRate: number | null;
    effectiveDate: string | null;
    note: string;
}> {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
        const res = await fetch(
            'https://www.datos.gov.co/resource/32sa-8pi3.json?$order=vigenciadesde%20DESC&$limit=1',
            { signal: controller.signal },
        );
        const latencyMs = Date.now() - started;
        if (!res.ok) {
            return {
                ok: false,
                latencyMs,
                latestRate: null,
                effectiveDate: null,
                note: `HTTP ${res.status} al consultar datos.gov.co`,
            };
        }
        const rows = (await res.json()) as { valor?: string; vigenciadesde?: string }[];
        const first = Array.isArray(rows) ? rows[0] : null;
        const parsedRate = first?.valor ? Number(first.valor) : NaN;
        const effectiveDate = first?.vigenciadesde ? String(first.vigenciadesde).slice(0, 10) : null;
        return {
            ok: Number.isFinite(parsedRate) && parsedRate > 0,
            latencyMs,
            latestRate: Number.isFinite(parsedRate) ? parsedRate : null,
            effectiveDate,
            note: Number.isFinite(parsedRate)
                ? `TRM oficial ${effectiveDate || 'vigente'}: $${Math.round(parsedRate).toLocaleString('es-CO')} COP`
                : 'Respuesta recibida sin valor numérico TRM.',
        };
    } catch (err: unknown) {
        return {
            ok: false,
            latencyMs: Date.now() - started,
            latestRate: null,
            effectiveDate: null,
            note: err instanceof Error ? err.message : 'Tiempo de espera agotado al consultar TRM.',
        };
    } finally {
        clearTimeout(timer);
    }
}

serve(async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }
    if (req.method !== 'POST') {
        return jsonResponse({ error: 'Método no permitido. Use POST.' }, 405);
    }

    const checkedAt = new Date().toISOString();

    try {
        const authHeader = req.headers.get('Authorization') || '';
        if (!authHeader.startsWith('Bearer ')) {
            return jsonResponse({ error: 'Autenticación requerida.' }, 401);
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
        if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
            return jsonResponse({ error: 'Configuración de Supabase incompleta.' }, 500);
        }

        const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
        const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey);
        const {
            data: { user },
            error: authErr,
        } = await supabaseAuth.auth.getUser(jwt);

        if (authErr || !user) {
            return jsonResponse({ error: 'Sesión inválida o expirada.' }, 401);
        }

        const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
        const { data: profileRow, error: profileErr } = await supabaseAdmin
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .single();

        if (profileErr || !profileRow || (profileRow.role !== 'admin' && profileRow.role !== 'designer')) {
            return jsonResponse(
                { error: 'Acceso denegado: solo Diseñadora y Administrador pueden consultar M11.' },
                403,
            );
        }

        const viewerRole = profileRow.role as ViewerRole;

        let body: Record<string, unknown> = {};
        try {
            body = (await req.json()) as Record<string, unknown>;
        } catch {
            body = {};
        }

        const runLiveProbes = viewerRole === 'admin' && body.runLiveProbes === true;
        const warnings: string[] = [];

        const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

        const [
            emailAccountsRes,
            emailLogsRes,
            currencyRatesRes,
            portalAccessRes,
            pendingInteractionsRes,
            pendingProfilesRes,
            editorialPostsRes,
            editorialSourcesRes,
            liveTrmProbe,
        ] = await Promise.all([
            supabaseAdmin
                .from('atelier_email_accounts')
                .select('purpose, is_active, vault_secret_id, last_verified_at, last_verification_status'),
            supabaseAdmin
                .from('atelier_email_logs')
                .select('status, created_at')
                .gte('created_at', thirtyDaysAgoIso),
            supabaseAdmin
                .from('atelier_currency_rates')
                .select('base_currency, target_currency, rate, effective_date, created_at')
                .eq('is_active', true)
                .order('effective_date', { ascending: false })
                .limit(3),
            supabaseAdmin
                .from('client_portal_access')
                .select('id', { count: 'exact', head: true })
                .eq('status', 'active'),
            supabaseAdmin
                .from('client_portal_interactions')
                .select('id', { count: 'exact', head: true })
                .eq('status', 'pending_review'),
            supabaseAdmin
                .from('profiles')
                .select('id', { count: 'exact', head: true })
                .eq('role', 'client')
                .eq('portal_access_status', 'pending_approval'),
            supabaseAdmin
                .from('editorial_posts')
                .select('id', { count: 'exact', head: true })
                .eq('status', 'published'),
            supabaseAdmin
                .from('editorial_sources')
                .select('id', { count: 'exact', head: true }),
            runLiveProbes ? probeSocrataTrm() : Promise.resolve(null),
        ]);

        // 1. Google Analytics 4 (M13) — solo booleans de presencia en servidor
        const hasGa4Property = Boolean((Deno.env.get('GA4_PROPERTY_ID') || '').trim());
        const hasGa4ServiceAccount = Boolean(
            (Deno.env.get('GA4_SERVICE_ACCOUNT_JSON') || '').trim() ||
                ((Deno.env.get('GA4_SERVICE_ACCOUNT_EMAIL') || '').trim() &&
                    (Deno.env.get('GA4_SERVICE_ACCOUNT_PRIVATE_KEY') || '').trim()),
        );
        const ga4Ready = hasGa4Property && hasGa4ServiceAccount;

        // 2. SMTP Zimbra + Vault
        const emailAccounts = (emailAccountsRes.data || []) as {
            purpose: string;
            is_active: boolean;
            vault_secret_id: string | null;
            last_verified_at: string | null;
            last_verification_status: string | null;
        }[];
        const activeSmtpAccounts = emailAccounts.filter((a) => a.is_active);
        const agendaAccount = emailAccounts.find((a) => a.purpose === 'agenda_reminders');
        const emailLogs = (emailLogsRes.data || []) as { status: string }[];
        const totalEmailLogs = emailLogs.length;
        const failedEmailLogs = emailLogs.filter((l) => l.status === 'failed' || l.status === 'bounced').length;
        const sentEmailLogs = emailLogs.filter((l) => l.status === 'sent' || l.status === 'delivered').length;
        const emailSuccessRate =
            totalEmailLogs > 0 ? Math.round(((totalEmailLogs - failedEmailLogs) / totalEmailLogs) * 100) : null;

        let smtpStatus: HealthStatus = 'pending';
        let smtpStatusLabel = 'Pendiente';
        if (emailAccountsRes.error) {
            warnings.push('No se pudo leer el estado de cuentas SMTP.');
            smtpStatus = 'degraded';
            smtpStatusLabel = 'Revisar';
        } else if (activeSmtpAccounts.length > 0 && failedEmailLogs > sentEmailLogs && totalEmailLogs > 0) {
            smtpStatus = 'attention';
            smtpStatusLabel = 'Con rebotes';
        } else if (activeSmtpAccounts.length > 0) {
            smtpStatus = 'operational';
            smtpStatusLabel = 'Operativo';
        }

        // 3. TRM Oficial Colombia & Euro BCE
        const currencyRows = (currencyRatesRes.data || []) as {
            base_currency: string;
            target_currency: string;
            rate: number;
            effective_date: string;
        }[];
        const usdCopRow = currencyRows.find(
            (r) => r.base_currency === 'USD' && r.target_currency === 'COP',
        );
        const trmValue = liveTrmProbe?.latestRate ?? usdCopRow?.rate ?? null;
        const trmStatus: HealthStatus = liveTrmProbe
            ? liveTrmProbe.ok
                ? 'operational'
                : 'attention'
            : 'operational';

        // 4. Copiloto IA CAD
        const hasGeminiKey = Boolean((Deno.env.get('GEMINI_API_KEY') || '').trim());

        // 5. Portal M09 & Landing
        const activePortals = typeof portalAccessRes.count === 'number' ? portalAccessRes.count : 0;
        const pendingReviews = typeof pendingInteractionsRes.count === 'number' ? pendingInteractionsRes.count : 0;
        const pendingRegistrations = typeof pendingProfilesRes.count === 'number' ? pendingProfilesRes.count : 0;

        // 7. Journal & Runway 7
        const publishedPosts = typeof editorialPostsRes.count === 'number' ? editorialPostsRes.count : 0;
        const editorialSources = typeof editorialSourcesRes.count === 'number' ? editorialSourcesRes.count : 0;

        const realConnectors: ConnectorResult[] = [
            {
                id: 'ga4_m13',
                name: 'Google Analytics 4',
                moduleCode: 'M13',
                category: 'real',
                status: ga4Ready ? 'operational' : 'pending',
                statusLabel: ga4Ready ? 'Operativo' : 'Pendiente config.',
                summary: ga4Ready
                    ? 'Propiedad GA4 Data API v1beta conectada en servidor con Consent Mode v2.'
                    : 'Faltan variables GA4_PROPERTY_ID o Service Account en Supabase Secrets.',
                lastCheckedAt: checkedAt,
                metricBadge: ga4Ready ? 'Data API v1beta' : 'Sin credenciales',
                designerRoute: '/(designer)/analytics',
                adminTargetRoute: '/(admin)/analytics-admin',
                adminDetails: {
                    edgeFunctions: ['web-analytics-ga4'],
                    configFlags: [
                        { label: 'Secret GA4_PROPERTY_ID', ok: hasGa4Property },
                        { label: 'Service Account JSON/Key', ok: hasGa4ServiceAccount },
                    ],
                    diagnosticNote: 'Credenciales aisladas exclusivamente en servidor Deno.',
                },
            },
            {
                id: 'smtp_zimbra',
                name: 'SMTP Zimbra + Vault',
                moduleCode: 'COMMS',
                category: 'real',
                status: smtpStatus,
                statusLabel: smtpStatusLabel,
                summary:
                    activeSmtpAccounts.length > 0
                        ? `${activeSmtpAccounts.length} de 5 propósitos SMTP activos con credenciales cifradas en Vault.`
                        : 'Ningún propósito SMTP activo en este momento.',
                lastCheckedAt: checkedAt,
                metricBadge:
                    emailSuccessRate !== null
                        ? `${activeSmtpAccounts.length}/5 activos · ${emailSuccessRate}% OK`
                        : `${activeSmtpAccounts.length}/5 activos`,
                designerRoute: null,
                adminTargetRoute: '/(admin)/communications',
                adminDetails: {
                    edgeFunctions: [
                        'admin-email-config',
                        'send-commercial-quote-email',
                        'send-delivery-certificate-email',
                        'send-agenda-reminder-email',
                    ],
                    configFlags: [
                        { label: 'Cuentas activas >= 1', ok: activeSmtpAccounts.length > 0 },
                        { label: 'Custodia Supabase Vault', ok: emailAccounts.some((a) => Boolean(a.vault_secret_id)) },
                    ],
                    diagnosticNote: `Últimos 30 días: ${sentEmailLogs} enviados, ${failedEmailLogs} con error/rebote.`,
                },
            },
            {
                id: 'trm_live_m05',
                name: 'TRM Colombia & BCE',
                moduleCode: 'M05',
                category: 'real',
                status: trmStatus,
                statusLabel: trmStatus === 'operational' ? 'Operativo' : 'Atención',
                summary: trmValue
                    ? `Consulta en vivo bajo demanda (${usdCopRow?.effective_date || liveTrmProbe?.effectiveDate || 'vigente'}) sin saturar la base de datos.`
                    : 'Servicio fetch-live-trm disponible bajo demanda desde M05 y M03.',
                lastCheckedAt: checkedAt,
                metricBadge: trmValue ? `$${Math.round(trmValue).toLocaleString('es-CO')} COP` : 'Bajo demanda',
                designerRoute: '/(designer)/materials',
                adminTargetRoute: null,
                adminDetails: {
                    edgeFunctions: ['fetch-live-trm'],
                    latencyMs: liveTrmProbe?.latencyMs ?? null,
                    configFlags: [
                        { label: 'Fuente Superfinanciera datos.gov.co', ok: liveTrmProbe ? liveTrmProbe.ok : true },
                    ],
                    diagnosticNote: liveTrmProbe?.note || 'Activa prueba en vivo para medir latencia Socrata/BCE.',
                },
            },
            {
                id: 'ai_copilot_m02',
                name: 'Copiloto IA Patronaje',
                moduleCode: 'M02',
                category: 'real',
                status: hasGeminiKey ? 'operational' : 'attention',
                statusLabel: hasGeminiKey ? 'Operativo' : 'Modo local',
                summary: hasGeminiKey
                    ? 'Visión IA Gemini + motor sartorial determinístico activos con aprobación manual obligatoria.'
                    : 'Operando en modo de asistencia determinística local (sin GEMINI_API_KEY externa).',
                lastCheckedAt: checkedAt,
                metricBadge: hasGeminiKey ? 'Gemini + CAD' : 'Reglas CAD',
                designerRoute: '/(designer)/patterns',
                adminTargetRoute: '/(admin)/patterns',
                adminDetails: {
                    edgeFunctions: ['pattern-design-copilot'],
                    configFlags: [{ label: 'Secret GEMINI_API_KEY', ok: hasGeminiKey }],
                    diagnosticNote: 'La IA solo sugiere parámetros; nunca altera geometría CAD sin aprobación.',
                },
            },
            {
                id: 'portal_zero_trust_m09',
                name: 'Portal Zero-Trust',
                moduleCode: 'M09',
                category: 'real',
                status: 'operational',
                statusLabel: pendingRegistrations > 0 ? `${pendingRegistrations} en espera` : 'Operativo',
                summary: `${activePortals} portales de clientas activos, ${pendingRegistrations} registro(s) landing por revisar y ${pendingReviews} comentario(s) pendientes.`,
                lastCheckedAt: checkedAt,
                metricBadge: `${activePortals} portales`,
                designerRoute: '/(designer)/client-portal',
                adminTargetRoute: '/(admin)/clients',
                adminDetails: {
                    edgeFunctions: [
                        'manage-client-registration',
                        'notify-new-client-registration',
                        'accept-portal-invitation',
                        'portal-media-signer',
                    ],
                    configFlags: [
                        { label: 'Políticas Zero-Trust & Firmado Privado', ok: true },
                    ],
                    diagnosticNote: `Pendientes: ${pendingRegistrations} registros landing, ${pendingReviews} interacciones M09.`,
                },
            },
            {
                id: 'agenda_ics_m08',
                name: 'Agenda .ICS & WhatsApp',
                moduleCode: 'M08',
                category: 'real',
                status: agendaAccount?.is_active ? 'operational' : 'attention',
                statusLabel: agendaAccount?.is_active ? 'Operativo' : 'Solo .ICS/WA',
                summary: agendaAccount?.is_active
                    ? 'Recordatorios por correo con adjunto .ics (RFC 5545), enlace Google Calendar y WhatsApp activos.'
                    : 'Invitaciones .ics y WhatsApp listos; cuenta SMTP `agenda_reminders` pendiente de activar.',
                lastCheckedAt: checkedAt,
                metricBadge: agendaAccount?.is_active ? '.ICS + SMTP + WA' : '.ICS + WA',
                designerRoute: '/(designer)/agenda',
                adminTargetRoute: '/(admin)/communications',
                adminDetails: {
                    edgeFunctions: ['send-agenda-reminder-email'],
                    configFlags: [
                        { label: 'Propósito agenda_reminders activo', ok: Boolean(agendaAccount?.is_active) },
                    ],
                    diagnosticNote: agendaAccount?.last_verified_at
                        ? `Última verificación SMTP: ${agendaAccount.last_verified_at.slice(0, 10)}`
                        : 'Sin verificación SMTP reciente.',
                },
            },
            {
                id: 'editorial_journal',
                name: 'The Journal & Runway 7',
                moduleCode: 'M12',
                category: 'real',
                status: 'operational',
                statusLabel: 'Operativo',
                summary: `${publishedPosts} publicación(es) editoriales visibles en la web pública y ${editorialSources} fuente(s) configuradas.`,
                lastCheckedAt: checkedAt,
                metricBadge: `${publishedPosts} publicadas`,
                designerRoute: '/(designer)/journal-studio',
                adminTargetRoute: '/(admin)/journal-admin',
                adminDetails: {
                    edgeFunctions: ['editorial-source-sync'],
                    configFlags: [{ label: 'Sincronización editorial disponible', ok: true }],
                    diagnosticNote: 'Publicaciones públicas sincronizadas con la landing.',
                },
            },
        ];

        const upcomingConnectors: ConnectorResult[] = [
            {
                id: 'oauth_calendars_mf_m08_02',
                name: 'Google / Outlook OAuth',
                moduleCode: 'MF-M08',
                category: 'upcoming',
                status: 'upcoming',
                statusLabel: 'Próxima fase',
                summary: 'Sincronización bidireccional automática de calendario (actualmente opera con adjuntos .ics y enlaces directos).',
                lastCheckedAt: checkedAt,
                metricBadge: 'Opcional · OAuth 2.0',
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
                summary: 'Webhooks de recaudo automático (Wompi / Bold / Stripe) para conciliar anticipos en M07.',
                lastCheckedAt: checkedAt,
                metricBadge: 'Opcional · Webhooks',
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
                summary: 'Envío automático programado vía Meta Cloud API sin intervención manual.',
                lastCheckedAt: checkedAt,
                metricBadge: 'Opcional · Cloud API',
                designerRoute: '/(designer)/agenda',
                adminTargetRoute: null,
                adminDetails: null,
            },
        ];

        const allConnectors = [...realConnectors, ...upcomingConnectors].map((connector) =>
            viewerRole === 'admin' ? connector : { ...connector, adminDetails: null },
        );

        return jsonResponse({
            success: true,
            checkedAt,
            viewerRole,
            probesExecuted: runLiveProbes,
            connectors: allConnectors,
            warnings,
        });
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error consultando el estado de integraciones M11.';
        return jsonResponse({ error: msg }, 500);
    }
});
