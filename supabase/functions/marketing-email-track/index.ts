// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: TRACKING (APERTURAS, CLICS Y BAJA 1-CLIC)
// Archivo: supabase/functions/marketing-email-track/index.ts
// ==============================================================================
// Público (--no-verify-jwt) con tokens criptográficos únicos por destinatario:
//   - GET ?action=open&t=<tracking_token>      -> registra apertura y devuelve GIF 1x1
//   - GET ?action=click&t=<tracking_token>&u=  -> registra clic y redirige 302 (HTTPS seguro)
//   - GET ?action=pref_info&t=<unsub_token>    -> lee estado actual para /baja-comunicaciones
//   - POST ?action=unsubscribe                 -> RFC 8058 One-Click POST o baja web granular
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

// GIF transparente 1x1 (43 bytes)
const TRANSPARENT_GIF = Uint8Array.from([
    71, 73, 70, 56, 57, 97, 1, 0, 1, 0, 128, 0, 0, 0, 0, 0, 255, 255, 255, 33, 249,
    4, 1, 0, 0, 0, 0, 44, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 68, 1, 0, 59,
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

function isSafeHttpsRedirect(rawUrl: string): boolean {
    try {
        const u = new URL(rawUrl);
        if (u.protocol !== 'https:') return false;
        const h = u.hostname.toLowerCase();
        if (h === 'localhost' || h.startsWith('127.') || h.startsWith('10.') || h.startsWith('192.168.')) {
            return false;
        }
        return true;
    } catch {
        return false;
    }
}

function maskEmail(email: string): string {
    const parts = email.split('@');
    if (parts.length !== 2) return '***';
    const user = parts[0];
    const maskedUser = user.length <= 2 ? `${user[0] || '*'}*` : `${user.slice(0, 2)}***${user.slice(-1)}`;
    return `${maskedUser}@${parts[1]}`;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: CORS_HEADERS });
    }

    const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

    const url = new URL(req.url);
    const action = (url.searchParams.get('action') || '').trim().toLowerCase();
    const tokenParam = (url.searchParams.get('t') || '').trim();

    // 1. PÍXEL DE APERTURA
    if (action === 'open') {
        if (tokenParam && tokenParam !== 'demo') {
            try {
                const { data: rec } = await supabase
                    .from('marketing_campaign_recipients')
                    .select('id, campaign_id, email_normalized, opened_at, open_count')
                    .eq('tracking_token', tokenParam)
                    .single();
                if (rec) {
                    const nowIso = new Date().toISOString();
                    await supabase
                        .from('marketing_campaign_recipients')
                        .update({
                            opened_at: rec.opened_at || nowIso,
                            open_count: (rec.open_count || 0) + 1,
                        })
                        .eq('id', rec.id);
                    await supabase.from('marketing_campaign_events').insert({
                        campaign_id: rec.campaign_id,
                        recipient_id: rec.id,
                        email_normalized: rec.email_normalized,
                        event_type: 'opened',
                        provider: 'atelier_pixel',
                    });
                    await supabase.rpc('recompute_marketing_campaign_stats', {
                        p_campaign_id: rec.campaign_id,
                    });
                }
            } catch {
                // nunca fallar la entrega del píxel
            }
        }
        return new Response(TRANSPARENT_GIF, {
            status: 200,
            headers: {
                'Content-Type': 'image/gif',
                'Cache-Control': 'no-store, no-cache, must-revalidate',
            },
        });
    }

    // 2. CLIC RASTREADO + REDIRECCIÓN SEGURA
    if (action === 'click') {
        const targetRaw = (url.searchParams.get('u') || '').trim();
        const fallbackUrl = 'https://www.bykatherinecarroll.com';
        const safeTarget = isSafeHttpsRedirect(targetRaw) ? targetRaw : fallbackUrl;

        if (tokenParam && tokenParam !== 'demo') {
            try {
                const { data: rec } = await supabase
                    .from('marketing_campaign_recipients')
                    .select('id, campaign_id, email_normalized, clicked_at, click_count, opened_at, open_count')
                    .eq('tracking_token', tokenParam)
                    .single();
                if (rec) {
                    const nowIso = new Date().toISOString();
                    await supabase
                        .from('marketing_campaign_recipients')
                        .update({
                            opened_at: rec.opened_at || nowIso,
                            open_count: Math.max(1, rec.open_count || 0),
                            clicked_at: rec.clicked_at || nowIso,
                            click_count: (rec.click_count || 0) + 1,
                        })
                        .eq('id', rec.id);
                    await supabase.from('marketing_campaign_events').insert({
                        campaign_id: rec.campaign_id,
                        recipient_id: rec.id,
                        email_normalized: rec.email_normalized,
                        event_type: 'clicked',
                        provider: 'atelier_redirect',
                        target_url: safeTarget,
                    });
                    await supabase.rpc('recompute_marketing_campaign_stats', {
                        p_campaign_id: rec.campaign_id,
                    });
                }
            } catch {
                // continuar redirección
            }
        }

        return new Response(null, {
            status: 302,
            headers: {
                Location: safeTarget,
                'Cache-Control': 'no-store',
            },
        });
    }

    // 3. CONSULTA DE PREFERENCIAS PARA /baja-comunicaciones
    if (action === 'pref_info') {
        if (!tokenParam || tokenParam === 'demo') {
            return jsonResponse({
                ok: true,
                demo: true,
                maskedEmail: 'clienta@bykatherinecarroll.com',
                status: 'subscribed',
                allow_events_news: true,
                allow_promotions: true,
            });
        }
        const { data: pref } = await supabase
            .from('marketing_email_preferences')
            .select('email, status, allow_events_news, allow_promotions, unsubscribed_at')
            .eq('unsubscribe_token', tokenParam)
            .single();
        if (!pref) {
            return jsonResponse({ ok: false, error: 'Enlace de preferencias no válido o expirado.' }, 404);
        }
        return jsonResponse({
            ok: true,
            maskedEmail: maskEmail(pref.email),
            status: pref.status,
            allow_events_news: pref.allow_events_news,
            allow_promotions: pref.allow_promotions,
            unsubscribed_at: pref.unsubscribed_at,
        });
    }

    // 4. BAJA EN 1 CLIC (RFC 8058 POST de Gmail/Yahoo o desde /baja-comunicaciones)
    if (action === 'unsubscribe' && req.method === 'POST') {
        let token = tokenParam;
        let scope: 'all' | 'promotions' | 'resubscribe' = 'all';
        let reason = 'Solicitud directa de baja (1 clic)';

        const ct = (req.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('application/json')) {
            const body = await req.json().catch(() => ({}));
            if (body?.token) token = String(body.token).trim();
            if (body?.scope === 'promotions' || body?.scope === 'resubscribe' || body?.scope === 'all') {
                scope = body.scope;
            }
            if (typeof body?.reason === 'string' && body.reason.trim()) {
                reason = body.reason.trim().slice(0, 200);
            }
        }

        if (!token || token === 'demo') {
            return jsonResponse({ ok: true, demo: true, scope, message: 'Vista previa de baja verificada.' });
        }

        const { data: pref } = await supabase
            .from('marketing_email_preferences')
            .select('*')
            .eq('unsubscribe_token', token)
            .single();

        if (!pref) {
            return jsonResponse({ ok: false, error: 'Token de baja no encontrado.' }, 404);
        }

        const nowIso = new Date().toISOString();
        if (scope === 'promotions') {
            await supabase
                .from('marketing_email_preferences')
                .update({
                    allow_promotions: false,
                    updated_at: nowIso,
                })
                .eq('id', pref.id);
        } else if (scope === 'resubscribe') {
            await supabase
                .from('marketing_email_preferences')
                .update({
                    status: 'subscribed',
                    allow_events_news: true,
                    allow_promotions: true,
                    opt_in_at: nowIso,
                    opt_in_source: 'baja_page_reactivation',
                    unsubscribed_at: null,
                    updated_at: nowIso,
                })
                .eq('id', pref.id);
        } else {
            await supabase
                .from('marketing_email_preferences')
                .update({
                    status: 'unsubscribed',
                    allow_events_news: false,
                    allow_promotions: false,
                    unsubscribed_at: nowIso,
                    unsubscribe_reason: reason,
                    updated_at: nowIso,
                })
                .eq('id', pref.id);

            // Propagar revocación a clients y atelier_suppliers por email normalizado
            await Promise.all([
                supabase
                    .from('clients')
                    .update({
                        marketing_email_opt_in: false,
                        marketing_unsubscribed_at: nowIso,
                    })
                    .ilike('email', pref.email_normalized),
                supabase
                    .from('atelier_suppliers')
                    .update({
                        marketing_email_opt_in: false,
                        marketing_unsubscribed_at: nowIso,
                    })
                    .ilike('email', pref.email_normalized),
            ]);

            // Marcar último destinatario de campaña para analítica
            const { data: latestRec } = await supabase
                .from('marketing_campaign_recipients')
                .select('id, campaign_id')
                .eq('unsubscribe_token', token)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (latestRec) {
                await supabase
                    .from('marketing_campaign_recipients')
                    .update({ unsubscribed_at: nowIso })
                    .eq('id', latestRec.id);
                await supabase.from('marketing_campaign_events').insert({
                    campaign_id: latestRec.campaign_id,
                    recipient_id: latestRec.id,
                    email_normalized: pref.email_normalized,
                    event_type: 'unsubscribed',
                    provider: 'one_click_opt_out',
                    metadata: { reason },
                });
                await supabase.rpc('recompute_marketing_campaign_stats', {
                    p_campaign_id: latestRec.campaign_id,
                });
            }
        }

        return jsonResponse({
            ok: true,
            scope,
            status: scope === 'all' ? 'unsubscribed' : scope === 'resubscribe' ? 'subscribed' : pref.status,
            message:
                scope === 'all'
                    ? 'Tu baja fue procesada de inmediato conforme a la Ley 1581 de 2012 y Ley 2300 de 2023.'
                    : scope === 'promotions'
                      ? 'Se desactivaron las promociones; solo recibirás noticias o eventos si lo mantuviste activo.'
                      : 'Tus preferencias de comunicaciones fueron reactivadas.',
        });
    }

    return jsonResponse({ ok: false, error: 'Solicitud no válida.' }, 400);
});
