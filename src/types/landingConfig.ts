// ==============================================================================
// ATELIER DIGITAL — TIPOS DE CONFIGURACIÓN PARAMETRIZABLE DE LANDING (A–F)
// Archivo: src/types/landingConfig.ts
// ==============================================================================
// Centraliza todos los parámetros configurables y activables/desactivables de
// las secciones editoriales de la portada pública (Propuestas A–F) para que
// Katherine Carroll o Administración puedan gestionarlos sin modificar código.
// ==============================================================================

export type LandingLanguage = 'es' | 'en';

export interface LandingSectionsVisibility {
    showAuthorAtelier: boolean;
    showBespokeJourney: boolean;
    showMaterialCraft: boolean;
    showPortalPreview: boolean;
    showAtelierVoices: boolean;
    showFaqSection: boolean;
    showConciergeFab: boolean;
    showBrandArchive: boolean;
}

export type BrandArchivePublicFilterMode = 'mode_a' | 'mode_b';

export interface LandingBrandArchiveConfig {
    filter_mode: BrandArchivePublicFilterMode;
    landing_limit: number;
    legado_page_size: number;
    sort_dir: 'desc' | 'asc';
    include_videos: boolean;
    show_period_filters: boolean;
    show_search_bar: boolean;
    show_year: boolean;
    show_collection: boolean;
    show_category: boolean;
    show_palette: boolean;
    show_description: boolean;
    show_inquiry_cta: boolean;
    overline_es: string;
    overline_en: string;
    title_es: string;
    title_en: string;
    subtitle_es: string;
    subtitle_en: string;
    cta_explore_es: string;
    cta_explore_en: string;
    modal_inquiry_cta_es: string;
    modal_inquiry_cta_en: string;
    empty_note_es: string;
    empty_note_en: string;
    legado_seo_title_es: string;
    legado_seo_title_en: string;
}

export interface LandingFactParam {
    id: string;
    value_es: string;
    value_en: string;
    label_es: string;
    label_en: string;
    visible: boolean;
}

export interface LandingAuthorAtelierConfig {
    syncIdentityFromAtelierSettings: boolean;
    overline_es: string;
    overline_en: string;
    headline_es: string;
    headline_en: string;
    paragraph1_es: string;
    paragraph1_en: string;
    paragraph2_es: string;
    paragraph2_en: string;
    portrait_image_path: string;
    portrait_badge_es: string;
    portrait_badge_en: string;
    portrait_name_fallback: string;
    portrait_role_es: string;
    portrait_role_en: string;
    workspace_image_path: string;
    workspace_badge_es: string;
    workspace_badge_en: string;
    workspace_title_es: string;
    workspace_title_en: string;
    workspace_ai_note_es: string;
    workspace_ai_note_en: string;
    workspace_is_ai_assisted: boolean;
    primary_cta_es: string;
    primary_cta_en: string;
    secondary_cta_es: string;
    secondary_cta_en: string;
    runway_profile_url: string;
    runway_profile_label_es: string;
    runway_profile_label_en: string;
    facts: LandingFactParam[];
}

export interface LandingActParam {
    id: string;
    code_es: string;
    code_en: string;
    badge_es: string;
    badge_en: string;
    title_es: string;
    title_en: string;
    desc_es: string;
    desc_en: string;
    tags_es: string[];
    tags_en: string[];
    progress_pct: number;
    visible: boolean;
}

export interface LandingModalityParam {
    id: string;
    eyebrow_es: string;
    eyebrow_en: string;
    title_es: string;
    title_en: string;
    desc_es: string;
    desc_en: string;
    visible: boolean;
}

export interface LandingBespokeJourneyConfig {
    overline_es: string;
    overline_en: string;
    title_es: string;
    title_en: string;
    subtitle_es: string;
    subtitle_en: string;
    exclusivity_note_es: string;
    exclusivity_note_en: string;
    primary_cta_es: string;
    primary_cta_en: string;
    secondary_cta_es: string;
    secondary_cta_en: string;
    acts: LandingActParam[];
    modalities: LandingModalityParam[];
}

export interface LandingCraftItemParam {
    id: string;
    code: string;
    category_es: string;
    category_en: string;
    title_es: string;
    title_en: string;
    detail_es: string;
    detail_en: string;
    badge_es: string;
    badge_en: string;
    image_path: string;
    is_ai_assisted_photo: boolean;
    visible: boolean;
}

export interface LandingMaterialCraftConfig {
    overline_es: string;
    overline_en: string;
    title_es: string;
    title_en: string;
    subtitle_es: string;
    subtitle_en: string;
    cta_es: string;
    cta_en: string;
    items: LandingCraftItemParam[];
}

export interface LandingPortalBenefitParam {
    id: string;
    code: string;
    title_es: string;
    title_en: string;
    desc_es: string;
    desc_en: string;
    visible: boolean;
}

export interface LandingPortalPreviewConfig {
    overline_es: string;
    overline_en: string;
    title_es: string;
    title_en: string;
    subtitle_es: string;
    subtitle_en: string;
    hero_image_path: string;
    hero_badge_es: string;
    hero_badge_en: string;
    hero_ai_note_es: string;
    hero_ai_note_en: string;
    hero_is_ai_assisted: boolean;
    privacy_note_es: string;
    privacy_note_en: string;
    cta_register_es: string;
    cta_register_en: string;
    cta_login_es: string;
    cta_login_en: string;
    cta_client_portal_es: string;
    cta_client_portal_en: string;
    benefits: LandingPortalBenefitParam[];
}

export interface LandingVoiceParam {
    id: string;
    code: string;
    quote_es: string;
    quote_en: string;
    author_es: string;
    author_en: string;
    occasion_es: string;
    occasion_en: string;
    visible: boolean;
}

export interface LandingAtelierVoicesConfig {
    overline_es: string;
    overline_en: string;
    title_es: string;
    title_en: string;
    subtitle_es: string;
    subtitle_en: string;
    press_strip_es: string;
    press_strip_en: string;
    items: LandingVoiceParam[];
}

export interface LandingFaqParam {
    id: string;
    question_es: string;
    question_en: string;
    answer_es: string;
    answer_en: string;
    visible: boolean;
}

export interface LandingFaqConfig {
    overline_es: string;
    overline_en: string;
    title_es: string;
    title_en: string;
    subtitle_es: string;
    subtitle_en: string;
    cta_es: string;
    cta_en: string;
    items: LandingFaqParam[];
}

export interface LandingConciergeConfig {
    fab_label_es: string;
    fab_label_en: string;
    banner_whatsapp_cta_es: string;
    banner_whatsapp_cta_en: string;
    whatsapp_prefill_es: string;
    whatsapp_prefill_en: string;
}

export interface LandingShowcaseConfig {
    version: number;
    sections: LandingSectionsVisibility;
    authorAtelier: LandingAuthorAtelierConfig;
    bespokeJourney: LandingBespokeJourneyConfig;
    materialCraft: LandingMaterialCraftConfig;
    portalPreview: LandingPortalPreviewConfig;
    atelierVoices: LandingAtelierVoicesConfig;
    faqSection: LandingFaqConfig;
    concierge: LandingConciergeConfig;
    brandArchive: LandingBrandArchiveConfig;
}
