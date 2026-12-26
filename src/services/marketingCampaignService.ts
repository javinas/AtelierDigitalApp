// ==============================================================================
// ATELIER DIGITAL — SERVICIO: MÓDULO M15 CAMPAÑAS, BOLETINES Y CONSENTIMIENTOS
// Archivo: src/services/marketingCampaignService.ts
// ==============================================================================

import { supabase } from '../supabase';
import {
    MarketingAudienceType,
    MarketingCampaign,
    MarketingCampaignRecipient,
    MarketingCampaignStatus,
    MarketingCampaignType,
    MarketingEmailConfig,
    MarketingEmailPreference,
    MarketingTransportProvider,
    UnifiedAudienceContact,
} from '../types/marketingCampaigns';

const DEFAULT_CONFIG: MarketingEmailConfig = {
    id: 'default',
    transport_provider: 'zimbra_smtp',
    zimbra_account_purpose: 'contact_support',
    from_name: 'By Katherine Carroll · Atelier',
    from_email: 'notificaciones@bykatherinecarroll.com',
    reply_to_email: 'notificaciones@bykatherinecarroll.com',
    batch_size: 20,
    delay_between_emails_ms: 600,
    daily_send_limit: 250,
    enforce_ley2300_hours: true,
    has_resend_api_key: false,
    has_brevo_api_key: false,
    has_webhook_secret: false,
};

export async function loadMarketingWorkspace(): Promise<{
    config: MarketingEmailConfig;
    campaigns: MarketingCampaign[];
    audience: UnifiedAudienceContact[];
    error: string | null;
}> {
    try {
        const [cfgRes, campRes, prefRes, clientsRes, inquiriesRes, suppliersRes] = await Promise.all([
            supabase.from('marketing_email_config').select('*').eq('id', 'default').maybeSingle(),
            supabase.from('marketing_campaigns').select('*').order('created_at', { ascending: false }),
            supabase.from('marketing_email_preferences').select('*').order('updated_at', { ascending: false }),
            supabase
                .from('clients')
                .select('id, full_name, email, marketing_email_opt_in, marketing_opt_in_at, marketing_opt_in_source, marketing_opt_in_evidence, marketing_unsubscribed_at')
                .not('email', 'is', null),
            supabase
                .from('contact_inquiries')
                .select('id, full_name, email, marketing_email_opt_in, marketing_opt_in_at, created_at')
                .not('email', 'is', null)
                .order('created_at', { ascending: false })
                .limit(300),
            supabase
                .from('atelier_suppliers')
                .select('id, name, contact_email, marketing_email_opt_in, marketing_opt_in_at, marketing_opt_in_source, marketing_opt_in_evidence, marketing_unsubscribed_at'),
        ]);

        const config: MarketingEmailConfig = (cfgRes.data as MarketingEmailConfig) || DEFAULT_CONFIG;
        const campaigns: MarketingCampaign[] = (campRes.data || []) as MarketingCampaign[];
        const prefs: MarketingEmailPreference[] = (prefRes.data || []) as MarketingEmailPreference[];

        const prefByEmail = new Map<string, MarketingEmailPreference>();
        for (const p of prefs) {
            prefByEmail.set(p.email_normalized, p);
        }

        const unifiedMap = new Map<string, UnifiedAudienceContact>();

        const mergeContact = (item: {
            email: string;
            fullName: string;
            audienceType: MarketingAudienceType;
            sourceRecordId: string | null;
            sourceLabel: string;
            rowOptIn?: boolean | null;
            rowOptInAt?: string | null;
            rowOptInSource?: string | null;
            rowOptInEvidence?: string | null;
            rowUnsubAt?: string | null;
        }) => {
            const cleanEmail = (item.email || '').trim();
            const norm = cleanEmail.toLowerCase();
            if (!norm || !norm.includes('@')) return;

            const existingPref = prefByEmail.get(norm);
            const already = unifiedMap.get(norm);

            // Prioridad de audiencia: client > supplier > lead > subscriber
            const priority: Record<MarketingAudienceType, number> = {
                client: 4,
                supplier: 3,
                lead: 2,
                subscriber: 1,
            };
            if (already && priority[already.audienceType] > priority[item.audienceType]) {
                return;
            }

            if (existingPref) {
                unifiedMap.set(norm, {
                    email: existingPref.email || cleanEmail,
                    emailNormalized: norm,
                    fullName: item.fullName || existingPref.full_name || cleanEmail,
                    audienceType: item.audienceType,
                    sourceRecordId: item.sourceRecordId || existingPref.source_record_id,
                    sourceLabel: item.sourceLabel,
                    status: existingPref.status,
                    allowEventsNews: existingPref.allow_events_news,
                    allowPromotions: existingPref.allow_promotions,
                    optInAt: existingPref.opt_in_at,
                    optInSource: existingPref.opt_in_source,
                    optInEvidence: existingPref.opt_in_evidence,
                    unsubscribedAt: existingPref.unsubscribed_at,
                    bouncedAt: existingPref.bounced_at,
                    unsubscribeToken: existingPref.unsubscribe_token,
                });
            } else {
                const isOpted = Boolean(item.rowOptIn) && !item.rowUnsubAt;
                unifiedMap.set(norm, {
                    email: cleanEmail,
                    emailNormalized: norm,
                    fullName: item.fullName || cleanEmail,
                    audienceType: item.audienceType,
                    sourceRecordId: item.sourceRecordId,
                    sourceLabel: item.sourceLabel,
                    status: item.rowUnsubAt ? 'unsubscribed' : isOpted ? 'subscribed' : 'unconfirmed',
                    allowEventsNews: isOpted,
                    allowPromotions: isOpted,
                    optInAt: item.rowOptInAt || null,
                    optInSource: item.rowOptInSource || null,
                    optInEvidence: item.rowOptInEvidence || null,
                    unsubscribedAt: item.rowUnsubAt || null,
                    bouncedAt: null,
                    unsubscribeToken: null,
                });
            }
        };

        // 1. Clientas (M01)
        for (const c of (clientsRes.data || []) as any[]) {
            if (!c.email || /^\s*\[(E2E|PILOTO|TEST)/i.test(c.full_name || '')) continue;
            mergeContact({
                email: c.email,
                fullName: c.full_name || c.email,
                audienceType: 'client',
                sourceRecordId: c.id,
                sourceLabel: 'Clienta M01',
                rowOptIn: c.marketing_email_opt_in,
                rowOptInAt: c.marketing_opt_in_at,
                rowOptInSource: c.marketing_opt_in_source,
                rowOptInEvidence: c.marketing_opt_in_evidence,
                rowUnsubAt: c.marketing_unsubscribed_at,
            });
        }

        // 2. Proveedores (M05)
        for (const s of (suppliersRes.data || []) as any[]) {
            const supEmail = s.contact_email || s.email;
            if (!supEmail) continue;
            mergeContact({
                email: supEmail,
                fullName: s.name || supEmail,
                audienceType: 'supplier',
                sourceRecordId: s.id,
                sourceLabel: 'Proveedor M05',
                rowOptIn: s.marketing_email_opt_in,
                rowOptInAt: s.marketing_opt_in_at,
                rowOptInSource: s.marketing_opt_in_source,
                rowOptInEvidence: s.marketing_opt_in_evidence,
                rowUnsubAt: s.marketing_unsubscribed_at,
            });
        }

        // 3. Futuras Clientas / Leads (/contacto)
        for (const inq of (inquiriesRes.data || []) as any[]) {
            if (!inq.email) continue;
            mergeContact({
                email: inq.email,
                fullName: inq.full_name || inq.email,
                audienceType: 'lead',
                sourceRecordId: inq.id,
                sourceLabel: 'Consulta Web /contacto',
                rowOptIn: inq.marketing_email_opt_in,
                rowOptInAt: inq.marketing_opt_in_at,
                rowOptInSource: inq.marketing_email_opt_in ? 'contact_form' : null,
            });
        }

        // 4. Preferencias existentes adicionales (registros / suscriptores)
        for (const p of prefs) {
            if (!unifiedMap.has(p.email_normalized)) {
                unifiedMap.set(p.email_normalized, {
                    email: p.email,
                    emailNormalized: p.email_normalized,
                    fullName: p.full_name || p.email,
                    audienceType: p.audience_type,
                    sourceRecordId: p.source_record_id,
                    sourceLabel: p.opt_in_source || 'Registro / Preferencias',
                    status: p.status,
                    allowEventsNews: p.allow_events_news,
                    allowPromotions: p.allow_promotions,
                    optInAt: p.opt_in_at,
                    optInSource: p.opt_in_source,
                    optInEvidence: p.opt_in_evidence,
                    unsubscribedAt: p.unsubscribed_at,
                    bouncedAt: p.bounced_at,
                    unsubscribeToken: p.unsubscribe_token,
                });
            }
        }

        const audience = Array.from(unifiedMap.values()).sort((a, b) => {
            if (a.status === 'subscribed' && b.status !== 'subscribed') return -1;
            if (a.status !== 'subscribed' && b.status === 'subscribed') return 1;
            return a.fullName.localeCompare(b.fullName);
        });

        return { config, campaigns, audience, error: null };
    } catch (err: any) {
        return {
            config: DEFAULT_CONFIG,
            campaigns: [],
            audience: [],
            error: err?.message || 'Error cargando módulo de campañas.',
        };
    }
}

export async function upsertContactMarketingConsent(params: {
    email: string;
    fullName: string;
    audienceType: MarketingAudienceType;
    sourceRecordId?: string | null;
    allowEventsNews: boolean;
    allowPromotions: boolean;
    optInSource: string;
    optInEvidence?: string | null;
}): Promise<{ ok: boolean; error: string | null }> {
    const cleanEmail = (params.email || '').trim();
    const norm = cleanEmail.toLowerCase();
    if (!norm || !norm.includes('@')) {
        return { ok: false, error: 'Correo electrónico inválido.' };
    }
    const nowIso = new Date().toISOString();
    const isSub = params.allowEventsNews || params.allowPromotions;

    const { error } = await supabase.from('marketing_email_preferences').upsert(
        {
            email: cleanEmail,
            email_normalized: norm,
            full_name: params.fullName.trim() || cleanEmail,
            audience_type: params.audienceType,
            source_record_id: params.sourceRecordId || null,
            status: isSub ? 'subscribed' : 'unsubscribed',
            allow_events_news: params.allowEventsNews,
            allow_promotions: params.allowPromotions,
            opt_in_at: isSub ? nowIso : null,
            opt_in_source: params.optInSource,
            opt_in_evidence: params.optInEvidence?.trim() || null,
            unsubscribed_at: isSub ? null : nowIso,
            updated_at: nowIso,
        },
        { onConflict: 'email_normalized' },
    );

    if (error) {
        return { ok: false, error: error.message };
    }

    // Espejar en tabla origen si corresponde
    if (params.audienceType === 'client' && params.sourceRecordId) {
        await supabase
            .from('clients')
            .update({
                marketing_email_opt_in: isSub,
                marketing_opt_in_at: isSub ? nowIso : null,
                marketing_opt_in_source: params.optInSource,
                marketing_opt_in_evidence: params.optInEvidence?.trim() || null,
                marketing_unsubscribed_at: isSub ? null : nowIso,
            })
            .eq('id', params.sourceRecordId);
    } else if (params.audienceType === 'supplier' && params.sourceRecordId) {
        await supabase
            .from('atelier_suppliers')
            .update({
                marketing_email_opt_in: isSub,
                marketing_opt_in_at: isSub ? nowIso : null,
                marketing_opt_in_source: params.optInSource,
                marketing_opt_in_evidence: params.optInEvidence?.trim() || null,
                marketing_unsubscribed_at: isSub ? null : nowIso,
            })
            .eq('id', params.sourceRecordId);
    }

    return { ok: true, error: null };
}

export async function saveMarketingCampaign(payload: {
    id?: string;
    title: string;
    subject: string;
    preheader?: string | null;
    campaign_type: MarketingCampaignType;
    content_text: string;
    hero_image_url?: string | null;
    cta_label?: string | null;
    cta_url?: string | null;
    journal_source_type?: 'event' | 'post' | null;
    journal_source_id?: string | null;
    target_segments: MarketingAudienceType[];
    target_recipient_emails?: string[] | null;
    require_promotions_opt_in: boolean;
    status?: MarketingCampaignStatus;
    scheduled_at?: string | null;
}): Promise<{ data: MarketingCampaign | null; error: string | null }> {
    const nowIso = new Date().toISOString();
    const row: Record<string, unknown> = {
        title: payload.title.trim(),
        subject: payload.subject.trim(),
        preheader: payload.preheader?.trim() || null,
        campaign_type: payload.campaign_type,
        content_text: payload.content_text.trim(),
        content_html: '',
        hero_image_url: payload.hero_image_url?.trim() || null,
        cta_label: payload.cta_label?.trim() || null,
        cta_url: payload.cta_url?.trim() || null,
        journal_source_type: payload.journal_source_type || null,
        journal_source_id: payload.journal_source_id || null,
        target_segments:
            payload.target_segments.length > 0 ? payload.target_segments : ['client'],
        target_recipient_emails:
            Array.isArray(payload.target_recipient_emails) &&
            payload.target_recipient_emails.length > 0
                ? Array.from(
                      new Set(
                          payload.target_recipient_emails
                              .map((e) => e.trim().toLowerCase())
                              .filter(Boolean),
                      ),
                  )
                : null,
        require_promotions_opt_in: payload.require_promotions_opt_in,
        status: payload.status || 'draft',
        scheduled_at: payload.scheduled_at || null,
        updated_at: nowIso,
    };

    if (payload.id) {
        const { data, error } = await supabase
            .from('marketing_campaigns')
            .update(row)
            .eq('id', payload.id)
            .select()
            .single();
        if (error) return { data: null, error: error.message };
        return { data: data as MarketingCampaign, error: null };
    }

    const { data: userData } = await supabase.auth.getUser();
    if (userData?.user?.id) {
        row.created_by = userData.user.id;
    }

    const { data, error } = await supabase
        .from('marketing_campaigns')
        .insert(row)
        .select()
        .single();
    if (error) return { data: null, error: error.message };
    return { data: data as MarketingCampaign, error: null };
}

export async function deleteMarketingCampaign(id: string): Promise<{ ok: boolean; error: string | null }> {
    const { error } = await supabase.from('marketing_campaigns').delete().eq('id', id);
    return { ok: !error, error: error?.message || null };
}

export async function fetchCampaignRecipients(
    campaignId: string,
): Promise<MarketingCampaignRecipient[]> {
    const { data } = await supabase
        .from('marketing_campaign_recipients')
        .select('*')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: true });
    return (data || []) as MarketingCampaignRecipient[];
}

export async function saveMarketingTransportConfig(payload: {
    transport_provider: MarketingTransportProvider;
    zimbra_account_purpose: string;
    from_name: string;
    from_email: string;
    reply_to_email: string;
    batch_size: number;
    delay_between_emails_ms: number;
    daily_send_limit: number;
    enforce_ley2300_hours: boolean;
    resend_api_key?: string;
    brevo_api_key?: string;
    webhook_secret?: string;
}): Promise<{ ok: boolean; config?: MarketingEmailConfig; error?: string }> {
    const { data, error } = await supabase.functions.invoke('marketing-campaigns-engine', {
        body: { action: 'save_config', ...payload },
    });
    if (error || !data?.ok) {
        return { ok: false, error: data?.error || error?.message || 'No se pudo guardar la configuración.' };
    }
    return { ok: true, config: data.config as MarketingEmailConfig };
}

export async function generateCampaignAiDraft(
    prompt: string,
    campaignType: MarketingCampaignType,
): Promise<{
    ok: boolean;
    draft?: {
        subject: string;
        preheader: string;
        title: string;
        content_text: string;
        cta_label: string;
    };
    provider?: string;
    error?: string;
}> {
    const { data, error } = await supabase.functions.invoke('marketing-campaigns-engine', {
        body: { action: 'ai_draft', prompt, campaign_type: campaignType },
    });
    if (error || !data?.ok) {
        return { ok: false, error: data?.error || error?.message || 'No se pudo generar el borrador IA.' };
    }
    return { ok: true, draft: data.draft, provider: data.provider };
}

export async function sendCampaignTestEmail(
    testEmail: string,
    campaign: {
        title: string;
        subject: string;
        preheader?: string;
        campaign_type: MarketingCampaignType;
        content_text: string;
        hero_image_url?: string;
        cta_label?: string;
        cta_url?: string;
    },
): Promise<{ ok: boolean; message?: string; error?: string }> {
    const { data, error } = await supabase.functions.invoke('marketing-campaigns-engine', {
        body: { action: 'send_test', test_email: testEmail, campaign },
    });
    if (error || !data?.ok) {
        return { ok: false, error: data?.error || error?.message || 'No se pudo enviar el correo de prueba.' };
    }
    return { ok: true, message: data.message };
}

export async function dispatchCampaignBatch(
    campaignId: string,
    overrideLey2300Warning = false,
): Promise<{
    ok: boolean;
    batchSent?: number;
    batchFailed?: number;
    remaining?: number;
    status?: string;
    code?: string;
    error?: string;
}> {
    const { data, error } = await supabase.functions.invoke('marketing-campaigns-engine', {
        body: {
            action: 'dispatch_now',
            campaign_id: campaignId,
            override_ley2300_warning: overrideLey2300Warning,
        },
    });
    if (error) {
        return { ok: false, error: error.message };
    }
    return data || { ok: false, error: 'Respuesta vacía del motor de campañas.' };
}

export async function processDueScheduledCampaigns(): Promise<{
    ok: boolean;
    processed?: number;
    error?: string;
}> {
    const { data, error } = await supabase.functions.invoke('marketing-campaigns-engine', {
        body: { action: 'process_scheduled' },
    });
    if (error) return { ok: false, error: error.message };
    return data || { ok: false };
}

/**
 * Preferencias de correo para la clienta autenticada dentro de su Salón Privado VIP.
 */
export async function loadMyPortalEmailPreferences(
    email: string,
): Promise<{ allowEventsNews: boolean; allowPromotions: boolean; status: string }> {
    const norm = (email || '').trim().toLowerCase();
    if (!norm) return { allowEventsNews: false, allowPromotions: false, status: 'unconfirmed' };
    const { data } = await supabase
        .from('marketing_email_preferences')
        .select('allow_events_news, allow_promotions, status')
        .eq('email_normalized', norm)
        .maybeSingle();
    if (!data) return { allowEventsNews: false, allowPromotions: false, status: 'unconfirmed' };
    return {
        allowEventsNews: Boolean(data.allow_events_news),
        allowPromotions: Boolean(data.allow_promotions),
        status: String(data.status || 'unconfirmed'),
    };
}

export async function updateMyPortalEmailPreferences(params: {
    email: string;
    fullName: string;
    allowEventsNews: boolean;
    allowPromotions: boolean;
}): Promise<{ ok: boolean; error: string | null }> {
    const clean = (params.email || '').trim();
    const norm = clean.toLowerCase();
    if (!norm) return { ok: false, error: 'Sin correo registrado.' };
    const nowIso = new Date().toISOString();
    const active = params.allowEventsNews || params.allowPromotions;

    const { error } = await supabase.from('marketing_email_preferences').upsert(
        {
            email: clean,
            email_normalized: norm,
            full_name: params.fullName || clean,
            audience_type: 'client',
            status: active ? 'subscribed' : 'unsubscribed',
            allow_events_news: params.allowEventsNews,
            allow_promotions: params.allowPromotions,
            opt_in_at: active ? nowIso : null,
            opt_in_source: 'portal_vip_self_service',
            opt_in_evidence: active
                ? 'Activado voluntariamente por la clienta desde Salón Privado VIP'
                : 'Revocado voluntariamente por la clienta desde Salón Privado VIP',
            unsubscribed_at: active ? null : nowIso,
            updated_at: nowIso,
        },
        { onConflict: 'email_normalized' },
    );
    return { ok: !error, error: error?.message || null };
}
