// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: MOTOR DE CAMPAÑAS Y BOLETINES (M15)
// Archivo: supabase/functions/marketing-campaigns-engine/index.ts
// ==============================================================================
// Transporte parametrizable:
//   - zimbra_smtp (activo por defecto con notificaciones@bykatherinecarroll.com)
//   - resend (API Key en marketing_email_secrets)
//   - brevo (API Key en marketing_email_secrets)
// Cumplimiento legal & anti-spam:
//   - Ley 1581/2012 (opt-in estricto verificado en marketing_email_preferences)
//   - Ley 2300/2023 (ventana horaria Colombia L-V 7am-7pm, Sáb 8am-3pm, sin dom/festivos)
//   - Throttling en lotes + pausa entre envíos + límite diario + RFC 8058 One-Click Unsubscribe
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@10.6.1';
import {
    ResolvedEmailAccount,
    validateAccountForSmtp,
} from '../_shared/emailDispatcher.ts';

async function resolveZimbraAccountFromVault(
    supabaseAdmin: any,
    purpose: string,
): Promise<ResolvedEmailAccount | null> {
    const { data, error } = await supabaseAdmin.rpc('_atelier_email_resolve_account', {
        p_purpose: purpose,
    });
    if (error) {
        console.error('[marketing-campaigns-engine] Error resolviendo cuenta SMTP:', error.message);
        return null;
    }
    const row = Array.isArray(data) ? data[0] : data;
    return row ? (row as ResolvedEmailAccount) : null;
}

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const COLOMBIA_HOLIDAYS = new Set([
    '2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03',
    '2026-05-01', '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29',
    '2026-07-20', '2026-08-07', '2026-08-17', '2026-10-12', '2026-11-02',
    '2026-11-16', '2026-12-08', '2026-12-25',
    '2027-01-01', '2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26',
    '2027-05-01', '2027-05-10', '2027-05-31', '2027-06-07', '2027-07-05',
    '2027-07-20', '2027-08-07', '2027-08-16', '2027-10-18', '2027-11-01',
    '2027-11-15', '2027-12-08', '2027-12-25',
]);

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
        },
    });
}

function escapeHtml(raw: string): string {
    return (raw || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function isWithinLey2300Window(date = new Date()): { allowed: boolean; reason: string | null } {
    const bogota = new Date(date.getTime() - 5 * 60 * 60 * 1000);
    const y = bogota.getUTCFullYear();
    const m = String(bogota.getUTCMonth() + 1).padStart(2, '0');
    const d = String(bogota.getUTCDate()).padStart(2, '0');
    const dateIso = `${y}-${m}-${d}`;
    const dow = bogota.getUTCDay();
    const mins = bogota.getUTCHours() * 60 + bogota.getUTCMinutes();

    if (COLOMBIA_HOLIDAYS.has(dateIso)) {
        return {
            allowed: false,
            reason: `Fecha ${dateIso} es festivo nacional en Colombia (Ley 2300/2023 restringe envíos publicitarios en festivos).`,
        };
    }
    if (dow === 0) {
        return {
            allowed: false,
            reason: 'Domingos restringidos por Ley 2300 de 2023 para envíos publicitarios.',
        };
    }
    if (dow === 6) {
        if (mins >= 8 * 60 && mins < 15 * 60) return { allowed: true, reason: null };
        return {
            allowed: false,
            reason: 'Sábados permitidos solo de 8:00 a.m. a 3:00 p.m. hora Colombia (Ley 2300/2023).',
        };
    }
    if (mins >= 7 * 60 && mins < 19 * 60) return { allowed: true, reason: null };
    return {
        allowed: false,
        reason: 'Lunes a viernes permitidos solo de 7:00 a.m. a 7:00 p.m. hora Colombia (Ley 2300/2023).',
    };
}

function appendUtm(rawUrl: string, campaignId: string, campaignType: string): string {
    try {
        const u = new URL(rawUrl);
        if (u.protocol !== 'https:') return rawUrl;
        if (!u.searchParams.has('utm_source')) u.searchParams.set('utm_source', 'email_atelier');
        if (!u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', 'campaign');
        if (!u.searchParams.has('utm_campaign')) {
            u.searchParams.set('utm_campaign', `${campaignType}_${campaignId.slice(0, 10)}`);
        }
        return u.toString();
    } catch {
        return rawUrl;
    }
}

function renderAtelierEmailHtml(params: {
    subject: string;
    preheader?: string | null;
    recipientName?: string | null;
    title: string;
    bodyText: string;
    heroImageUrl?: string | null;
    ctaLabel?: string | null;
    trackedCtaUrl?: string | null;
    openPixelUrl?: string | null;
    unsubscribeUrl: string;
    isTest?: boolean;
}): { html: string; text: string } {
    const firstName = (params.recipientName || '').trim().split(/\s+/)[0];
    const greeting = firstName ? `Estimada(o) ${escapeHtml(firstName)},` : 'Estimada(o),';
    const paragraphsHtml = (params.bodyText || '')
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map(
            (p) =>
                `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.68;color:#3A322A;font-family:Georgia,'Times New Roman',serif;">${escapeHtml(
                    p,
                ).replace(/\n/g, '<br/>')}</p>`,
        )
        .join('');

    const heroBlock =
        params.heroImageUrl && params.heroImageUrl.startsWith('https://')
            ? `<div style="padding:18px 24px 0 24px;text-align:center;background-color:#FBF8F3;">
                 <img src="${escapeHtml(params.heroImageUrl)}" alt="${escapeHtml(params.title)}" style="max-width:100%;max-height:420px;width:auto;height:auto;border-radius:8px;border:1px solid #E2D4BC;display:block;margin:0 auto;" />
               </div>`
            : '';

    const ctaBlock =
        params.ctaLabel && params.trackedCtaUrl
            ? `<div style="margin:24px 0 12px 0;text-align:center;">
                 <a href="${escapeHtml(params.trackedCtaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#171411;color:#F5E7CE;border:1px solid #C8A870;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;font-weight:700;letter-spacing:1.2px;padding:13px 26px;border-radius:6px;text-transform:uppercase;">${escapeHtml(
                     params.ctaLabel,
                 )}</a>
               </div>`
            : '';

    const pixelHtml = params.openPixelUrl
        ? `<img src="${escapeHtml(params.openPixelUrl)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px;opacity:0;" />`
        : '';

    const testNotice = params.isTest
        ? `<div style="background:#FFF4D6;color:#7A520B;font-family:Arial,sans-serif;font-size:12px;font-weight:700;padding:8px 16px;text-align:center;border-bottom:1px solid #E5C77B;">CORREO DE PRUEBA · VISTA PREVIA DEL ATELIER</div>`
        : '';

    const preheaderHtml = params.preheader
        ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(params.preheader)}</div>`
        : '';

    const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(params.subject)}</title></head>
<body style="margin:0;padding:0;background-color:#F2ECE2;">
${preheaderHtml}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F2ECE2;padding:20px 10px;">
  <tr><td align="center">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background-color:#FBF8F3;border-radius:12px;overflow:hidden;border:1px solid #DFD0B8;">
      <tr><td>${testNotice}</td></tr>
      <tr>
        <td style="background-color:#171411;padding:24px 28px;text-align:center;border-bottom:2px solid #C8A870;">
          <div style="font-family:Arial,sans-serif;font-size:10px;letter-spacing:2.4px;color:#C8A870;font-weight:700;text-transform:uppercase;margin-bottom:6px;">✦ ATELIER DE ALTA COSTURA · BARRANQUILLA ✦</div>
          <div style="font-family:Georgia,'Times New Roman',serif;font-size:24px;color:#FAF6EE;letter-spacing:1.2px;">BY KATHERINE CARROLL</div>
        </td>
      </tr>
      <tr><td>${heroBlock}</td></tr>
      <tr>
        <td style="padding:28px 30px 20px 30px;">
          <h1 style="margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.32;color:#171411;">${escapeHtml(params.title)}</h1>
          <div style="width:46px;height:2px;background-color:#C8A870;margin:0 0 18px 0;"></div>
          <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#171411;font-family:Georgia,'Times New Roman',serif;font-weight:600;">${greeting}</p>
          ${paragraphsHtml}
          ${ctaBlock}
        </td>
      </tr>
      <tr>
        <td style="background-color:#F3ECE0;padding:20px 26px;border-top:1px solid #E2D4BC;font-family:Arial,sans-serif;font-size:11.5px;line-height:1.6;color:#6E6359;text-align:center;">
          <strong style="color:#171411;">By Katherine Carroll · Atelier Digital</strong> · Barranquilla, Colombia<br/>
          Recibes este correo porque autorizaste expresamente comunicaciones editoriales o comerciales de nuestra casa (Ley 1581 de 2012 y Ley 2300 de 2023).<br/>
          <a href="https://www.bykatherinecarroll.com/politica-privacidad" style="color:#8D6A35;text-decoration:underline;">Política de Privacidad</a>
          &nbsp;·&nbsp;
          <a href="${escapeHtml(params.unsubscribeUrl)}" style="color:#8D6A35;font-weight:700;text-decoration:underline;">Cancelar suscripción o ajustar preferencias en 1 clic</a>
        </td>
      </tr>
    </table>
    ${pixelHtml}
  </td></tr>
</table>
</body>
</html>`;

    const text = [
        'BY KATHERINE CARROLL · ATELIER DE ALTA COSTURA',
        params.title,
        '',
        firstName ? `Estimada(o) ${firstName},` : 'Estimada(o),',
        '',
        params.bodyText || '',
        params.trackedCtaUrl ? `\n${params.ctaLabel || 'Ver más'}: ${params.trackedCtaUrl}` : '',
        '',
        '---',
        'Recibes este correo porque autorizaste comunicaciones de By Katherine Carroll (Ley 1581/2012 y Ley 2300/2023).',
        `Cancelar suscripción en 1 clic: ${params.unsubscribeUrl}`,
    ]
        .filter((line) => line !== undefined)
        .join('\n');

    return { html, text };
}

async function sendSingleEmail(params: {
    supabaseAdmin: any;
    config: any;
    secrets: any;
    toEmail: string;
    subject: string;
    html: string;
    text: string;
    unsubscribeUrl: string;
    oneClickPostUrl: string;
    campaignId: string;
    cachedZimbraAccount?: any;
}): Promise<{ ok: boolean; status: 'smtp_accepted' | 'delivered' | 'failed'; messageId?: string; error?: string }> {
    const fromHeader = `${params.config.from_name || 'By Katherine Carroll · Atelier'} <${params.config.from_email || 'notificaciones@bykatherinecarroll.com'}>`;
    const replyTo = params.config.reply_to_email || params.config.from_email || 'notificaciones@bykatherinecarroll.com';
    const headers: Record<string, string> = {
        'List-Unsubscribe': `<${params.oneClickPostUrl}>, <${params.unsubscribeUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    };

    const provider = params.config.transport_provider || 'zimbra_smtp';

    if (provider === 'resend') {
        const apiKey = (params.secrets?.resend_api_key || '').trim();
        if (!apiKey) {
            return { ok: false, status: 'failed', error: 'Falta configurar RESEND API Key en Configuración de Campañas.' };
        }
        try {
            const res = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    from: fromHeader,
                    to: [params.toEmail],
                    reply_to: replyTo,
                    subject: params.subject,
                    html: params.html,
                    text: params.text,
                    headers,
                    tags: [{ name: 'campaign_id', value: params.campaignId }],
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                return { ok: false, status: 'failed', error: data?.message || `Resend HTTP ${res.status}` };
            }
            return { ok: true, status: 'smtp_accepted', messageId: data?.id || undefined };
        } catch (err: any) {
            return { ok: false, status: 'failed', error: err?.message || 'Error conectando con Resend.' };
        }
    }

    if (provider === 'brevo') {
        const apiKey = (params.secrets?.brevo_api_key || '').trim();
        if (!apiKey) {
            return { ok: false, status: 'failed', error: 'Falta configurar BREVO API Key en Configuración de Campañas.' };
        }
        try {
            const res = await fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                headers: {
                    'api-key': apiKey,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    sender: {
                        name: params.config.from_name || 'By Katherine Carroll · Atelier',
                        email: params.config.from_email || 'notificaciones@bykatherinecarroll.com',
                    },
                    to: [{ email: params.toEmail }],
                    replyTo: { email: replyTo },
                    subject: params.subject,
                    htmlContent: params.html,
                    textContent: params.text,
                    headers,
                    tags: [params.campaignId],
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                return { ok: false, status: 'failed', error: data?.message || `Brevo HTTP ${res.status}` };
            }
            return { ok: true, status: 'smtp_accepted', messageId: data?.messageId || undefined };
        } catch (err: any) {
            return { ok: false, status: 'failed', error: err?.message || 'Error conectando con Brevo.' };
        }
    }

    // Default: Zimbra SMTP usando credenciales de Vault de atelier_email_accounts
    const purpose = params.config.zimbra_account_purpose || 'contact_support';
    const account: ResolvedEmailAccount | null =
        params.cachedZimbraAccount ||
        (await resolveZimbraAccountFromVault(params.supabaseAdmin, purpose));
    const validated = validateAccountForSmtp(account, { requireActive: true });
    if (!validated.ok) {
        return {
            ok: false,
            status: 'failed',
            error: `Cuenta SMTP Zimbra (${purpose}): ${validated.error}`,
        };
    }

    const transporter = nodemailer.createTransport(validated.config as any);
    try {
        const info = await transporter.sendMail({
            from: fromHeader,
            to: params.toEmail,
            replyTo,
            subject: params.subject,
            html: params.html,
            text: params.text,
            headers,
        });
        return { ok: true, status: 'smtp_accepted', messageId: info?.messageId || undefined };
    } catch (err: any) {
        return { ok: false, status: 'failed', error: err?.message || 'Error enviando por Zimbra SMTP.' };
    } finally {
        try {
            transporter.close();
        } catch {
            // ignorar cierre
        }
    }
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: CORS_HEADERS });
    }
    if (req.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Método no permitido.' }, 405);
    }

    const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
    if (!supabaseUrl || !serviceRoleKey) {
        return jsonResponse({ ok: false, error: 'Configuración de Supabase incompleta.' }, 500);
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false },
    });

    const payload = await req.json().catch(() => ({}));
    const action = String(payload?.action || '').trim();

    // Verificar autenticación admin/designer (salvo invocación cron con x-cron-secret si se configura)
    const authHeader = req.headers.get('authorization') || '';
    const cronHeader = req.headers.get('x-cron-secret') || '';
    const expectedCronSecret = (Deno.env.get('MARKETING_CRON_SECRET') || '').trim();
    const isAuthorizedCron =
        action === 'process_scheduled' &&
        Boolean(expectedCronSecret) &&
        cronHeader === expectedCronSecret;

    let callerUserId: string | null = null;

    if (!isAuthorizedCron) {
        const userClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
            global: { headers: { Authorization: authHeader } },
            auth: { persistSession: false },
        });
        const { data: userData } = await userClient.auth.getUser();
        if (!userData?.user?.id) {
            return jsonResponse({ ok: false, error: 'Sesión no autenticada.' }, 401);
        }
        callerUserId = userData.user.id;
        const { data: prof } = await supabaseAdmin
            .from('profiles')
            .select('role')
            .eq('id', callerUserId)
            .single();
        if (!prof || !['admin', 'designer'].includes(String(prof.role || '').toLowerCase())) {
            return jsonResponse({ ok: false, error: 'Permisos insuficientes (solo Admin o Diseñadora).' }, 403);
        }
    }

    const [{ data: configRow }, { data: secretsRow }] = await Promise.all([
        supabaseAdmin.from('marketing_email_config').select('*').eq('id', 'default').single(),
        supabaseAdmin.from('marketing_email_secrets').select('*').eq('id', 'default').single(),
    ]);

    const config = configRow || {
        transport_provider: 'zimbra_smtp',
        zimbra_account_purpose: 'contact_support',
        from_name: 'By Katherine Carroll · Atelier',
        from_email: 'notificaciones@bykatherinecarroll.com',
        reply_to_email: 'notificaciones@bykatherinecarroll.com',
        batch_size: 20,
        delay_between_emails_ms: 600,
        daily_send_limit: 250,
        enforce_ley2300_hours: true,
    };
    const secrets = secretsRow || {};

    const trackBaseUrl = `${supabaseUrl}/functions/v1/marketing-email-track`;
    const publicSiteBase = 'https://www.bykatherinecarroll.com';

    // --------------------------------------------------------------------------
    // 1. GUARDAR CONFIGURACIÓN DE TRANSPORTE Y SECRETOS WRITE-ONLY
    // --------------------------------------------------------------------------
    if (action === 'save_config') {
        const nextProvider = ['zimbra_smtp', 'resend', 'brevo'].includes(payload.transport_provider)
            ? payload.transport_provider
            : config.transport_provider;
        const batchSize = Math.min(100, Math.max(5, Number(payload.batch_size) || 20));
        const delayMs = Math.min(5000, Math.max(100, Number(payload.delay_between_emails_ms) || 600));
        const dailyLimit = Math.min(5000, Math.max(20, Number(payload.daily_send_limit) || 250));

        const secretUpdates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        let hasResend = Boolean(config.has_resend_api_key);
        let hasBrevo = Boolean(config.has_brevo_api_key);
        let hasWebhook = Boolean(config.has_webhook_secret);

        if (typeof payload.resend_api_key === 'string' && payload.resend_api_key.trim().length > 0) {
            secretUpdates.resend_api_key = payload.resend_api_key.trim();
            hasResend = true;
        } else if (payload.clear_resend_api_key === true) {
            secretUpdates.resend_api_key = null;
            hasResend = false;
        }
        if (typeof payload.brevo_api_key === 'string' && payload.brevo_api_key.trim().length > 0) {
            secretUpdates.brevo_api_key = payload.brevo_api_key.trim();
            hasBrevo = true;
        } else if (payload.clear_brevo_api_key === true) {
            secretUpdates.brevo_api_key = null;
            hasBrevo = false;
        }
        if (typeof payload.webhook_secret === 'string' && payload.webhook_secret.trim().length > 0) {
            secretUpdates.webhook_secret = payload.webhook_secret.trim();
            hasWebhook = true;
        }

        await supabaseAdmin
            .from('marketing_email_secrets')
            .upsert({ id: 'default', ...secretUpdates }, { onConflict: 'id' });

        const { data: savedCfg, error: cfgErr } = await supabaseAdmin
            .from('marketing_email_config')
            .upsert(
                {
                    id: 'default',
                    transport_provider: nextProvider,
                    zimbra_account_purpose:
                        String(payload.zimbra_account_purpose || config.zimbra_account_purpose || 'contact_support').trim(),
                    from_name: String(payload.from_name || config.from_name || 'By Katherine Carroll · Atelier').trim(),
                    from_email: String(payload.from_email || config.from_email || 'notificaciones@bykatherinecarroll.com').trim(),
                    reply_to_email: String(payload.reply_to_email || config.reply_to_email || 'notificaciones@bykatherinecarroll.com').trim(),
                    batch_size: batchSize,
                    delay_between_emails_ms: delayMs,
                    daily_send_limit: dailyLimit,
                    enforce_ley2300_hours:
                        typeof payload.enforce_ley2300_hours === 'boolean'
                            ? payload.enforce_ley2300_hours
                            : Boolean(config.enforce_ley2300_hours),
                    has_resend_api_key: hasResend,
                    has_brevo_api_key: hasBrevo,
                    has_webhook_secret: hasWebhook,
                    updated_by: callerUserId,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'id' },
            )
            .select()
            .single();

        if (cfgErr) {
            return jsonResponse({ ok: false, error: cfgErr.message }, 400);
        }
        return jsonResponse({ ok: true, config: savedCfg });
    }

    // --------------------------------------------------------------------------
    // 2. REDACCIÓN ASISTIDA CON IA (GEMINI 2.5 FLASH)
    // --------------------------------------------------------------------------
    if (action === 'ai_draft') {
        const promptText = String(payload.prompt || '').trim();
        const campaignType = String(payload.campaign_type || 'news');
        const geminiKey = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();

        if (!geminiKey) {
            return jsonResponse({
                ok: true,
                draft: {
                    subject: `✦ Novedades del Atelier · ${promptText.slice(0, 60) || 'By Katherine Carroll'}`,
                    preheader: 'Descubre los últimos momentos y piezas exclusivas de nuestra casa de alta costura.',
                    title: promptText.slice(0, 90) || 'Novedades desde nuestro Atelier en Barranquilla',
                    content_text: `${promptText || 'Te compartimos las últimas noticias, eventos y piezas de nuestra casa de diseño.'}\n\nCada creación nace con dedicación artesanal y atención personalizada desde nuestro atelier.\n\nTe invitamos a conocer todos los detalles en nuestra página oficial.`,
                    cta_label: 'Explorar en bykatherinecarroll.com',
                },
                provider: 'Heurística Atelier Local',
            });
        }

        const attemptLogs: string[] = [];
        try {
            let discovered: string[] = [];
            try {
                const listRes = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey)}`
                );
                if (listRes.ok) {
                    const listJson = (await listRes.json()) as {
                        models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
                    };
                    for (const m of listJson.models || []) {
                        const name = (m.name || '').replace(/^models\//, '').trim();
                        const l = name.toLowerCase();
                        if (
                            !name ||
                            !l.includes('gemini') ||
                            l.includes('embedding') ||
                            l.includes('tts') ||
                            l.includes('imagen') ||
                            l.includes('image-generation') ||
                            l.includes('-image') ||
                            l.includes('aqa')
                        ) {
                            continue;
                        }
                        if ((m.supportedGenerationMethods || []).includes('generateContent')) {
                            discovered.push(name);
                        }
                    }
                }
            } catch {
                discovered = [];
            }

            const preferred = [
                'gemini-flash-latest',
                'gemini-flash-lite-latest',
                'gemini-2.0-flash',
                'gemini-2.5-flash',
                'gemini-2.5-flash-lite',
            ];
            const discSet = new Set(discovered);
            const models = Array.from(
                new Set([
                    ...preferred.filter((m) => discSet.size === 0 || discSet.has(m)),
                    ...discovered,
                ])
            ).slice(0, 5);
            const deadline = Date.now() + 45_000;

            const systemText = `Eres directora editorial de la casa de diseño de autor "By Katherine Carroll" (Barranquilla, Colombia; Runway 7 NYFW; Made in Colombia).
Redacta una propuesta de correo electrónico elegante, cálido, conciso y persuasivo en español, sin palabras de spam (evita "¡GRATIS!", "COMPRA YA", mayúsculas gritadas o exceso de signos).
Devuelve EXCLUSIVAMENTE JSON válido con estas claves exactas:
{
  "subject": string (máx 75 caracteres),
  "preheader": string (máx 110 caracteres),
  "title": string (título editorial principal del correo),
  "content_text": string (2 a 3 párrafos refinados separados por doble salto de línea),
  "cta_label": string (llamado a la acción elegante de 2 a 5 palabras)
}`;

            for (const model of models) {
                const remainingMs = deadline - Date.now();
                if (remainingMs < 5_000) {
                    attemptLogs.push('budget_exhausted');
                    break;
                }
                const timeoutMs = Math.min(24_000, remainingMs);
                const useFastNoThink = model.includes('flash') || model.includes('latest');

                const invokeModel = async (disableThinking: boolean) => {
                    const controller = new AbortController();
                    const timer = setTimeout(() => controller.abort(), timeoutMs);
                    try {
                        const generationConfig: Record<string, unknown> = {
                            responseMimeType: 'application/json',
                            temperature: 0.4,
                        };
                        if (disableThinking) {
                            generationConfig.thinkingConfig = { thinkingBudget: 0 };
                        }
                        return await fetch(
                            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
                            {
                                method: 'POST',
                                signal: controller.signal,
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    system_instruction: { parts: [{ text: systemText }] },
                                    contents: [
                                        {
                                            role: 'user',
                                            parts: [
                                                {
                                                    text: `Tipo de campaña: ${campaignType}\nIndicaciones de la diseñadora: ${promptText}`,
                                                },
                                            ],
                                        },
                                    ],
                                    generationConfig,
                                }),
                            },
                        );
                    } finally {
                        clearTimeout(timer);
                    }
                };

                try {
                    let res = await invokeModel(useFastNoThink);
                    if (res.status === 400 && useFastNoThink) {
                        res = await invokeModel(false);
                    }
                    if (!res.ok) {
                        attemptLogs.push(`${model}:${res.status}`);
                        continue;
                    }
                    const gJson = await res.json();
                    const raw = gJson?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || '';
                    const clean = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
                    const parsed = JSON.parse(clean);
                    return jsonResponse({ ok: true, draft: parsed, provider: model });
                } catch (err: any) {
                    attemptLogs.push(`${model}:${err?.name === 'AbortError' ? 'timeout' : 'net'}`);
                }
            }
        } catch {
            // Cae al respaldo limpio
        }

        return jsonResponse({
            ok: true,
            draft: {
                subject: `✦ By Katherine Carroll · ${promptText.slice(0, 55) || 'Edición Especial'}`,
                preheader: 'Un mensaje exclusivo desde nuestro Atelier de Diseño de Autor en el Caribe.',
                title: promptText.slice(0, 90) || 'Desde nuestro Atelier de Diseño de Autor',
                content_text: `${promptText}\n\nDescubre más detalles y novedades exclusivas en www.bykatherinecarroll.com.`,
                cta_label: 'Descubrir más',
            },
            provider: `Respaldo Atelier (${attemptLogs.join(' · ') || 'sin respuesta'})`,
        });
    }

    // --------------------------------------------------------------------------
    // 3. ENVIAR CORREO DE PRUEBA (SIN TOCAR MÉTRICAS DE CAMPAÑA)
    // --------------------------------------------------------------------------
    if (action === 'send_test') {
        const testEmail = String(payload.test_email || '').trim().toLowerCase();
        if (!testEmail || !testEmail.includes('@')) {
            return jsonResponse({ ok: false, error: 'Indica un correo de prueba válido.' }, 400);
        }
        const campaign = payload.campaign || {};
        const ctaUrl = campaign.cta_url
            ? appendUtm(String(campaign.cta_url), 'preview', String(campaign.campaign_type || 'news'))
            : null;
        const { html, text } = renderAtelierEmailHtml({
            subject: `[PRUEBA] ${campaign.subject || 'Sin asunto'}`,
            preheader: campaign.preheader,
            recipientName: 'Katherine / Equipo Atelier',
            title: campaign.title || campaign.subject || 'Vista Previa',
            bodyText: campaign.content_text || '',
            heroImageUrl: campaign.hero_image_url,
            ctaLabel: campaign.cta_label,
            trackedCtaUrl: ctaUrl,
            openPixelUrl: null,
            unsubscribeUrl: `${publicSiteBase}/baja-comunicaciones?demo=1`,
            isTest: true,
        });

        const sendRes = await sendSingleEmail({
            supabaseAdmin,
            config,
            secrets,
            toEmail: testEmail,
            subject: `[PRUEBA] ${campaign.subject || 'Sin asunto'}`,
            html,
            text,
            unsubscribeUrl: `${publicSiteBase}/baja-comunicaciones?demo=1`,
            oneClickPostUrl: `${trackBaseUrl}?action=unsubscribe&t=demo`,
            campaignId: 'test',
        });

        if (!sendRes.ok) {
            return jsonResponse({ ok: false, error: sendRes.error || 'Falló el envío de prueba.' }, 502);
        }
        return jsonResponse({
            ok: true,
            provider: config.transport_provider,
            messageId: sendRes.messageId || null,
            message: `Correo de prueba enviado a ${testEmail} vía ${config.transport_provider}.`,
        });
    }

    // --------------------------------------------------------------------------
    // 4. PREPARAR DESTINATARIOS LEGALES + DESPACHAR LOTE ANTI-SPAM (O PROGRAMAR)
    // --------------------------------------------------------------------------
    const dispatchOneBatch = async (campaignId: string, forceIgnoreLey2300 = false) => {
        const { data: camp, error: cErr } = await supabaseAdmin
            .from('marketing_campaigns')
            .select('*')
            .eq('id', campaignId)
            .single();
        if (cErr || !camp) {
            return { ok: false, error: 'Campaña no encontrada.' };
        }

        if (config.enforce_ley2300_hours && !forceIgnoreLey2300) {
            const win = isWithinLey2300Window(new Date());
            if (!win.allowed) {
                return {
                    ok: false,
                    code: 'ley2300_outside_window',
                    error: win.reason || 'Fuera de horario comercial permitido (Ley 2300 de 2023).',
                };
            }
        }

        // Revisar límite diario anti-spam
        const startOfDayIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { count: sentLast24h } = await supabaseAdmin
            .from('marketing_campaign_recipients')
            .select('id', { count: 'exact', head: true })
            .in('status', ['smtp_accepted', 'delivered'])
            .gte('sent_at', startOfDayIso);

        const remainingDaily = Math.max(0, (config.daily_send_limit || 250) - (sentLast24h || 0));
        if (remainingDaily <= 0) {
            return {
                ok: false,
                code: 'daily_limit_reached',
                error: `Se alcanzó el límite anti-spam de ${config.daily_send_limit} correos en las últimas 24 h. Continuará automáticamente mañana.`,
            };
        }

        // Si aún no tiene destinatarios congelados, capturar SOLO los elegibles legalmente
        const { count: existingRecCount } = await supabaseAdmin
            .from('marketing_campaign_recipients')
            .select('id', { count: 'exact', head: true })
            .eq('campaign_id', campaignId);

        if (!existingRecCount || existingRecCount === 0) {
            const segments = Array.isArray(camp.target_segments) && camp.target_segments.length > 0
                ? camp.target_segments
                : ['client'];
            const manualEmails = Array.isArray(camp.target_recipient_emails)
                ? camp.target_recipient_emails
                      .map((e: unknown) => String(e || '').trim().toLowerCase())
                      .filter(Boolean)
                : [];

            let prefQuery = supabaseAdmin
                .from('marketing_email_preferences')
                .select('*')
                .eq('status', 'subscribed');

            if (manualEmails.length > 0) {
                // Modo selección individual: despachar EXCLUSIVAMENTE a los correos elegidos
                // verificando que continúen con status='subscribed' (doble candado Ley 1581).
                prefQuery = prefQuery.in('email_normalized', manualEmails);
            } else {
                prefQuery = prefQuery.in('audience_type', segments);
            }

            if (camp.require_promotions_opt_in) {
                prefQuery = prefQuery.eq('allow_promotions', true);
            } else {
                prefQuery = prefQuery.or('allow_events_news.eq.true,allow_promotions.eq.true');
            }

            const { data: eligiblePrefs } = await prefQuery;
            const rowsToInsert = (eligiblePrefs || []).map((p: any) => ({
                campaign_id: campaignId,
                email: p.email,
                email_normalized: p.email_normalized,
                full_name: p.full_name || null,
                audience_type: p.audience_type,
                unsubscribe_token: p.unsubscribe_token,
                status: 'pending',
            }));

            if (rowsToInsert.length === 0) {
                return {
                    ok: false,
                    error:
                        manualEmails.length > 0
                            ? 'Ninguno de los destinatarios seleccionados conserva autorización Opt-In activa.'
                            : 'No hay contactos con autorización comercial activa (Opt-In) en los segmentos elegidos.',
                };
            }

            await supabaseAdmin
                .from('marketing_campaign_recipients')
                .upsert(rowsToInsert, { onConflict: 'campaign_id,email_normalized', ignoreDuplicates: true });
        }

        const batchLimit = Math.min(config.batch_size || 20, remainingDaily);
        const { data: pendingBatch } = await supabaseAdmin
            .from('marketing_campaign_recipients')
            .select('*')
            .eq('campaign_id', campaignId)
            .eq('status', 'pending')
            .order('created_at', { ascending: true })
            .limit(batchLimit);

        if (!pendingBatch || pendingBatch.length === 0) {
            await supabaseAdmin.rpc('recompute_marketing_campaign_stats', { p_campaign_id: campaignId });
            await supabaseAdmin
                .from('marketing_campaigns')
                .update({
                    status: 'sent',
                    completed_at: camp.completed_at || new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                })
                .eq('id', campaignId);
            return { ok: true, batchSent: 0, remaining: 0, status: 'sent' };
        }

        await supabaseAdmin
            .from('marketing_campaigns')
            .update({
                status: 'sending',
                started_at: camp.started_at || new Date().toISOString(),
                transport_used: config.transport_provider,
                last_error: null,
                updated_at: new Date().toISOString(),
            })
            .eq('id', campaignId);

        let cachedZimbra: ResolvedEmailAccount | null = null;
        if (config.transport_provider === 'zimbra_smtp') {
            cachedZimbra = await resolveZimbraAccountFromVault(
                supabaseAdmin,
                config.zimbra_account_purpose || 'contact_support',
            );
        }

        let batchSent = 0;
        let batchFailed = 0;

        for (let i = 0; i < pendingBatch.length; i += 1) {
            const rec = pendingBatch[i];
            const unsubscribeUrl = `${publicSiteBase}/baja-comunicaciones?t=${encodeURIComponent(rec.unsubscribe_token)}`;
            const oneClickPostUrl = `${trackBaseUrl}?action=unsubscribe&t=${encodeURIComponent(rec.unsubscribe_token)}`;
            const openPixelUrl = `${trackBaseUrl}?action=open&t=${encodeURIComponent(rec.tracking_token)}`;

            let trackedCtaUrl: string | null = null;
            if (camp.cta_url && String(camp.cta_url).startsWith('https://')) {
                const withUtm = appendUtm(String(camp.cta_url), camp.id, camp.campaign_type);
                trackedCtaUrl = `${trackBaseUrl}?action=click&t=${encodeURIComponent(rec.tracking_token)}&u=${encodeURIComponent(withUtm)}`;
            }

            const { html, text } = renderAtelierEmailHtml({
                subject: camp.subject,
                preheader: camp.preheader,
                recipientName: rec.full_name,
                title: camp.title,
                bodyText: camp.content_text,
                heroImageUrl: camp.hero_image_url,
                ctaLabel: camp.cta_label,
                trackedCtaUrl,
                openPixelUrl,
                unsubscribeUrl,
            });

            const res = await sendSingleEmail({
                supabaseAdmin,
                config,
                secrets,
                toEmail: rec.email,
                subject: camp.subject,
                html,
                text,
                unsubscribeUrl,
                oneClickPostUrl,
                campaignId: camp.id,
                cachedZimbraAccount: cachedZimbra,
            });

            const nowIso = new Date().toISOString();
            if (res.ok) {
                batchSent += 1;
                await supabaseAdmin
                    .from('marketing_campaign_recipients')
                    .update({
                        status: res.status,
                        provider_message_id: res.messageId || null,
                        sent_at: nowIso,
                        error_message: null,
                    })
                    .eq('id', rec.id);

                await supabaseAdmin.from('marketing_campaign_events').insert({
                    campaign_id: camp.id,
                    recipient_id: rec.id,
                    email_normalized: rec.email_normalized,
                    event_type: 'smtp_accepted',
                    provider: config.transport_provider,
                    metadata: { message_id: res.messageId || null },
                });
            } else {
                batchFailed += 1;
                await supabaseAdmin
                    .from('marketing_campaign_recipients')
                    .update({
                        status: 'failed',
                        error_message: res.error || 'Error de envío',
                    })
                    .eq('id', rec.id);

                await supabaseAdmin.from('marketing_campaign_events').insert({
                    campaign_id: camp.id,
                    recipient_id: rec.id,
                    email_normalized: rec.email_normalized,
                    event_type: 'failed',
                    provider: config.transport_provider,
                    metadata: { error: res.error || 'unknown' },
                });
            }

            // Pausa anti-spam entre correos del lote
            if (i < pendingBatch.length - 1 && (config.delay_between_emails_ms || 0) > 0) {
                await new Promise((r) => setTimeout(r, Math.min(2000, config.delay_between_emails_ms || 400)));
            }
        }

        const { count: stillPending } = await supabaseAdmin
            .from('marketing_campaign_recipients')
            .select('id', { count: 'exact', head: true })
            .eq('campaign_id', campaignId)
            .eq('status', 'pending');

        const nextStatus = (stillPending || 0) > 0 ? 'sending' : batchSent === 0 && batchFailed > 0 ? 'failed' : 'sent';
        await supabaseAdmin
            .from('marketing_campaigns')
            .update({
                status: nextStatus,
                completed_at: nextStatus === 'sent' ? new Date().toISOString() : null,
                updated_at: new Date().toISOString(),
            })
            .eq('id', campaignId);

        await supabaseAdmin.rpc('recompute_marketing_campaign_stats', { p_campaign_id: campaignId });

        return {
            ok: true,
            batchSent,
            batchFailed,
            remaining: stillPending || 0,
            status: nextStatus,
            provider: config.transport_provider,
        };
    };

    if (action === 'dispatch_now' || action === 'process_batch') {
        const campaignId = String(payload.campaign_id || '').trim();
        if (!campaignId) return jsonResponse({ ok: false, error: 'Falta campaign_id.' }, 400);
        const result = await dispatchOneBatch(campaignId, Boolean(payload.override_ley2300_warning));
        return jsonResponse(result, result.ok ? 200 : 400);
    }

    if (action === 'process_scheduled') {
        const nowIso = new Date().toISOString();
        const { data: dueCampaigns } = await supabaseAdmin
            .from('marketing_campaigns')
            .select('id, status, scheduled_at')
            .or(`status.eq.sending,and(status.eq.scheduled,scheduled_at.lte.${nowIso})`)
            .order('created_at', { ascending: true })
            .limit(5);

        const summary = [];
        for (const c of dueCampaigns || []) {
            const res = await dispatchOneBatch(c.id, false);
            summary.push({ campaign_id: c.id, ...res });
        }
        return jsonResponse({ ok: true, processed: summary.length, results: summary });
    }

    return jsonResponse({ ok: false, error: 'Acción no reconocida.' }, 400);
});
