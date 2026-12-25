// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: WEBHOOKS REALES DE RESEND / BREVO (M15)
// Archivo: supabase/functions/marketing-email-webhook/index.ts
// ==============================================================================
// Recibe eventos reales de entrega, apertura, clic, rebote y spam desde
// Resend o Brevo (verificando ?secret=<webhook_secret> o header x-webhook-secret),
// actualiza métricas de campaña y auto-suprime correos rebotados o con queja.
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
}

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
    }

    const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

    const { data: secrets } = await supabase
        .from('marketing_email_secrets')
        .select('webhook_secret')
        .eq('id', 'default')
        .single();

    const expectedSecret = (secrets?.webhook_secret || '').trim();
    const url = new URL(req.url);
    const providedSecret = (
        url.searchParams.get('secret') ||
        req.headers.get('x-webhook-secret') ||
        ''
    ).trim();

    if (!expectedSecret) {
        return jsonResponse({ ok: false, error: 'Webhook secret not configured yet' }, 403);
    }
    if (providedSecret !== expectedSecret) {
        return jsonResponse({ ok: false, error: 'Unauthorized webhook secret' }, 401);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
        return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
    }

    // Normalizar formato Resend vs Brevo
    let provider = 'webhook';
    let rawEventType = '';
    let messageId = '';
    let email = '';
    let providerEventId = '';
    let targetUrl: string | null = null;

    if (typeof (body as any).type === 'string' && (body as any).data) {
        // Formato Resend
        provider = 'resend';
        rawEventType = String((body as any).type).toLowerCase();
        const d = (body as any).data;
        messageId = String(d.email_id || d.id || '');
        email = String(Array.isArray(d.to) ? d.to[0] : d.email || '').trim().toLowerCase();
        providerEventId = `resend:${rawEventType}:${messageId}:${(body as any).created_at || Date.now()}`;
        targetUrl = d.click?.link || null;
    } else if (typeof (body as any).event === 'string') {
        // Formato Brevo
        provider = 'brevo';
        rawEventType = String((body as any).event).toLowerCase();
        messageId = String((body as any)['message-id'] || (body as any).messageId || '');
        email = String((body as any).email || '').trim().toLowerCase();
        providerEventId = `brevo:${rawEventType}:${messageId}:${(body as any).ts_event || Date.now()}`;
        targetUrl = (body as any).link || null;
    }

    let normalizedEvent:
        | 'delivered'
        | 'opened'
        | 'clicked'
        | 'bounced'
        | 'complained'
        | 'unsubscribed'
        | null = null;

    if (rawEventType.includes('delivered')) normalizedEvent = 'delivered';
    else if (rawEventType.includes('open')) normalizedEvent = 'opened';
    else if (rawEventType.includes('click')) normalizedEvent = 'clicked';
    else if (rawEventType.includes('bounce')) normalizedEvent = 'bounced';
    else if (rawEventType.includes('complain') || rawEventType.includes('spam')) normalizedEvent = 'complained';
    else if (rawEventType.includes('unsub')) normalizedEvent = 'unsubscribed';

    if (!normalizedEvent || (!messageId && !email)) {
        return jsonResponse({ ok: true, ignored: true });
    }

    // Buscar el destinatario por provider_message_id o último envío al email
    let rec: any = null;
    if (messageId) {
        const { data } = await supabase
            .from('marketing_campaign_recipients')
            .select('*')
            .eq('provider_message_id', messageId)
            .maybeSingle();
        rec = data;
    }
    if (!rec && email) {
        const { data } = await supabase
            .from('marketing_campaign_recipients')
            .select('*')
            .eq('email_normalized', email)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
        rec = data;
    }

    const nowIso = new Date().toISOString();

    if (rec) {
        const recUpdate: Record<string, unknown> = {};
        if (normalizedEvent === 'delivered') {
            recUpdate.status = 'delivered';
            recUpdate.delivered_at = rec.delivered_at || nowIso;
        } else if (normalizedEvent === 'opened') {
            recUpdate.opened_at = rec.opened_at || nowIso;
            recUpdate.open_count = (rec.open_count || 0) + 1;
            if (rec.status === 'smtp_accepted') {
                recUpdate.status = 'delivered';
                recUpdate.delivered_at = rec.delivered_at || nowIso;
            }
        } else if (normalizedEvent === 'clicked') {
            recUpdate.clicked_at = rec.clicked_at || nowIso;
            recUpdate.click_count = (rec.click_count || 0) + 1;
            recUpdate.opened_at = rec.opened_at || nowIso;
            recUpdate.open_count = Math.max(1, rec.open_count || 0);
            if (rec.status === 'smtp_accepted') {
                recUpdate.status = 'delivered';
                recUpdate.delivered_at = rec.delivered_at || nowIso;
            }
        } else if (normalizedEvent === 'bounced') {
            recUpdate.status = 'bounced';
            recUpdate.bounced_at = nowIso;
        } else if (normalizedEvent === 'unsubscribed' || normalizedEvent === 'complained') {
            recUpdate.unsubscribed_at = nowIso;
        }

        if (Object.keys(recUpdate).length > 0) {
            await supabase
                .from('marketing_campaign_recipients')
                .update(recUpdate)
                .eq('id', rec.id);
        }

        await supabase
            .from('marketing_campaign_events')
            .upsert(
                {
                    campaign_id: rec.campaign_id,
                    recipient_id: rec.id,
                    email_normalized: rec.email_normalized,
                    event_type: normalizedEvent,
                    provider,
                    provider_event_id: providerEventId,
                    target_url: targetUrl,
                    metadata: body,
                },
                { onConflict: 'provider_event_id', ignoreDuplicates: true },
            );

        await supabase.rpc('recompute_marketing_campaign_stats', { p_campaign_id: rec.campaign_id });
    }

    // Auto-supresión anti-spam / rebotes / bajas en marketing_email_preferences
    const targetEmail = rec?.email_normalized || email;
    if (targetEmail && (normalizedEvent === 'bounced' || normalizedEvent === 'complained' || normalizedEvent === 'unsubscribed')) {
        const nextStatus =
            normalizedEvent === 'bounced'
                ? 'bounced'
                : normalizedEvent === 'complained'
                  ? 'complained'
                  : 'unsubscribed';
        await supabase
            .from('marketing_email_preferences')
            .update({
                status: nextStatus,
                allow_events_news: false,
                allow_promotions: false,
                bounced_at: normalizedEvent === 'bounced' ? nowIso : undefined,
                unsubscribed_at: normalizedEvent !== 'bounced' ? nowIso : undefined,
                bounce_reason: normalizedEvent === 'bounced' ? `${provider}:${rawEventType}` : undefined,
                updated_at: nowIso,
            })
            .eq('email_normalized', targetEmail);
    }

    return jsonResponse({ ok: true, event: normalizedEvent, matched: Boolean(rec) });
});
