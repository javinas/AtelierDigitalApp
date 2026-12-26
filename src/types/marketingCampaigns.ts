// ==============================================================================
// ATELIER DIGITAL — TIPOS: MÓDULO M15 CAMPAÑAS, BOLETINES Y EMAIL MARKETING
// Archivo: src/types/marketingCampaigns.ts
// ==============================================================================

export type MarketingTransportProvider = 'zimbra_smtp' | 'resend' | 'brevo';

export type MarketingAudienceType = 'client' | 'lead' | 'supplier' | 'subscriber';

export type MarketingPreferenceStatus =
    | 'subscribed'
    | 'unsubscribed'
    | 'bounced'
    | 'complained'
    | 'unconfirmed';

export type MarketingCampaignType =
    | 'event'
    | 'news'
    | 'press'
    | 'article'
    | 'interview'
    | 'promotion'
    | 'ecommerce'
    | 'seasonal';

export type MarketingCampaignStatus =
    | 'draft'
    | 'scheduled'
    | 'sending'
    | 'sent'
    | 'paused'
    | 'cancelled'
    | 'failed';

export type MarketingRecipientStatus =
    | 'pending'
    | 'sending'
    | 'smtp_accepted'
    | 'delivered'
    | 'bounced'
    | 'failed'
    | 'suppressed';

export interface MarketingEmailConfig {
    id: 'default';
    transport_provider: MarketingTransportProvider;
    zimbra_account_purpose: string;
    from_name: string;
    from_email: string;
    reply_to_email: string;
    batch_size: number;
    delay_between_emails_ms: number;
    daily_send_limit: number;
    enforce_ley2300_hours: boolean;
    has_resend_api_key: boolean;
    has_brevo_api_key: boolean;
    has_webhook_secret: boolean;
    updated_at?: string;
}

export interface MarketingEmailPreference {
    id: string;
    email: string;
    email_normalized: string;
    full_name: string | null;
    audience_type: MarketingAudienceType;
    source_record_id: string | null;
    status: MarketingPreferenceStatus;
    allow_events_news: boolean;
    allow_promotions: boolean;
    opt_in_at: string | null;
    opt_in_source: string | null;
    opt_in_evidence: string | null;
    legal_version: string;
    unsubscribed_at: string | null;
    unsubscribe_reason: string | null;
    unsubscribe_token: string;
    bounced_at: string | null;
    bounce_reason: string | null;
    created_at: string;
    updated_at: string;
}

export interface MarketingCampaign {
    id: string;
    title: string;
    subject: string;
    preheader: string | null;
    campaign_type: MarketingCampaignType;
    content_html: string;
    content_text: string;
    hero_image_url: string | null;
    cta_label: string | null;
    cta_url: string | null;
    journal_source_type: 'event' | 'post' | null;
    journal_source_id: string | null;
    target_segments: MarketingAudienceType[];
    target_recipient_emails?: string[] | null;
    require_promotions_opt_in: boolean;
    status: MarketingCampaignStatus;
    scheduled_at: string | null;
    started_at: string | null;
    completed_at: string | null;
    transport_used: string | null;
    last_error: string | null;
    total_recipients: number;
    sent_count: number;
    delivered_count: number;
    opened_count: number;
    clicked_count: number;
    bounced_count: number;
    unsubscribed_count: number;
    failed_count: number;
    created_by: string | null;
    created_at: string;
    updated_at: string;
}

export interface MarketingCampaignRecipient {
    id: string;
    campaign_id: string;
    email: string;
    email_normalized: string;
    full_name: string | null;
    audience_type: MarketingAudienceType;
    tracking_token: string;
    unsubscribe_token: string;
    provider_message_id: string | null;
    status: MarketingRecipientStatus;
    sent_at: string | null;
    delivered_at: string | null;
    opened_at: string | null;
    open_count: number;
    clicked_at: string | null;
    click_count: number;
    bounced_at: string | null;
    unsubscribed_at: string | null;
    error_message: string | null;
    created_at: string;
}

export interface UnifiedAudienceContact {
    email: string;
    emailNormalized: string;
    fullName: string;
    audienceType: MarketingAudienceType;
    sourceRecordId: string | null;
    sourceLabel: string;
    status: MarketingPreferenceStatus;
    allowEventsNews: boolean;
    allowPromotions: boolean;
    optInAt: string | null;
    optInSource: string | null;
    optInEvidence: string | null;
    unsubscribedAt: string | null;
    bouncedAt: string | null;
    unsubscribeToken: string | null;
}

export const CAMPAIGN_TYPE_LABELS: Record<
    MarketingCampaignType,
    { label: string; icon: string; isPromotional: boolean }
> = {
    event: { label: 'Evento / Pasarela', icon: '✦', isPromotional: false },
    news: { label: 'Noticia del Atelier', icon: '📰', isPromotional: false },
    press: { label: 'Prensa & Medios', icon: '🗞️', isPromotional: false },
    article: { label: 'Artículo / The Journal', icon: '✒️', isPromotional: false },
    interview: { label: 'Entrevista', icon: '🎙️', isPromotional: false },
    seasonal: { label: 'Saludo / Temporada', icon: '✨', isPromotional: false },
    promotion: { label: 'Promoción / Beneficio', icon: '🏷️', isPromotional: true },
    ecommerce: { label: 'E-commerce / Catálogo', icon: '🛍️', isPromotional: true },
};

export const CAMPAIGN_STATUS_META: Record<
    MarketingCampaignStatus,
    { label: string; bg: string; border: string; color: string }
> = {
    draft: { label: 'Borrador', bg: '#F4F1EC', border: '#DDD4C6', color: '#6E6359' },
    scheduled: { label: 'Programada', bg: '#EEF4FF', border: '#B8CEF5', color: '#1E4688' },
    sending: { label: 'Enviando lotes...', bg: '#FFF7E6', border: '#E8C47A', color: '#8A5B14' },
    sent: { label: 'Enviada', bg: '#EEF7F0', border: '#B9DEC2', color: '#215B32' },
    paused: { label: 'Pausada', bg: '#FDEEEE', border: '#F2B8B8', color: '#9C1C28' },
    cancelled: { label: 'Cancelada', bg: '#F1EFEA', border: '#D4CEC3', color: '#6E6459' },
    failed: { label: 'Con error', bg: '#FDEEEE', border: '#F2B8B8', color: '#9C1C28' },
};

export const AUDIENCE_TYPE_LABELS: Record<MarketingAudienceType, string> = {
    client: 'Clientas',
    lead: 'Futuras Clientas (Leads)',
    supplier: 'Proveedores',
    subscriber: 'Suscriptoras Web',
};
