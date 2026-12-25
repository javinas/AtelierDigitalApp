// ==============================================================================
// ATELIER DIGITAL — TRACKER GA4 SPA & GOOGLE CONSENT MODE V2 (M13)
// Archivo: src/services/webAnalyticsTracker.ts
// ==============================================================================
// Responsabilidades:
//   - Actuar SOLO en Web y SOLO cuando existe EXPO_PUBLIC_GA4_MEASUREMENT_ID válido.
//   - Google Consent Mode v2 con estado predeterminado `analytics_storage: 'denied'`.
//   - No cargar gtag.js ni enviar eventos antes del consentimiento explícito opt-in.
//   - Deduplicar page_view por navegación real SPA y registrar rutas virtuales.
//   - Medir tiempo real de interacción (pausa al ocultar pestaña) y scroll 25/50/75/90.
//   - Excluir tráfico interno únicamente para roles confirmados ('admin' | 'designer')
//     y bloquear rutas privadas/técnicas + cualquier dato personal (PII).
// ==============================================================================

import type { AnalyticsConsentState } from '../types/webAnalytics';
import {
    isInternalStaffRole,
    isTrackablePublicRoute,
    isValidGa4MeasurementId,
    normalizeRoutePath,
    resolvePublicPageTitle,
    sanitizeAnalyticsParams,
} from '../utils/webAnalyticsHelpers';

const CONSENT_STORAGE_KEY = 'atelier_analytics_consent_v1';
const GTAG_SCRIPT_ID = 'atelier-ga4-gtag-script';
const PAGE_VIEW_DEDUP_MS = 1200;

declare global {
    interface Window {
        dataLayer?: unknown[];
        gtag?: (...args: unknown[]) => void;
    }
}

type ConsentListener = (consent: AnalyticsConsentState) => void;

const consentListeners = new Set<ConsentListener>();

let memoryConsent: AnalyticsConsentState = null;
let gtagInitializedForId: string | null = null;
let currentRole: string | null | undefined = null;
let currentRoleLoaded = false;

let lastTrackedPath: string | null = null;
let lastTrackedTimestamp = 0;

let activeEngagementPath: string | null = null;
let activeEngagementVisibleStartedAt: number | null = null;
let activeEngagementAccumulatedMs = 0;

const firedScrollThresholdsByPath = new Map<string, Set<number>>();

function getBrowserWindow(): Window | null {
    const isReactNative =
        typeof navigator !== 'undefined' && navigator.product === 'ReactNative';
    if (
        isReactNative ||
        typeof window === 'undefined' ||
        typeof document === 'undefined' ||
        typeof document.createElement !== 'function'
    ) {
        return null;
    }
    return window;
}

export function getConfiguredGa4MeasurementId(): string | null {
    const raw = process.env.EXPO_PUBLIC_GA4_MEASUREMENT_ID;
    if (!raw || !isValidGa4MeasurementId(raw)) {
        return null;
    }
    return raw.trim();
}

export function getStoredAnalyticsConsent(): AnalyticsConsentState {
    const win = getBrowserWindow();
    if (!win) return memoryConsent;
    try {
        const stored = win.localStorage.getItem(CONSENT_STORAGE_KEY);
        if (stored === 'granted' || stored === 'denied') {
            memoryConsent = stored;
            return stored;
        }
    } catch {
        // Fallback silencioso a memoria si localStorage está bloqueado
    }
    return memoryConsent;
}

export function subscribeAnalyticsConsent(listener: ConsentListener): () => void {
    consentListeners.add(listener);
    return () => {
        consentListeners.delete(listener);
    };
}

function notifyConsentListeners(consent: AnalyticsConsentState): void {
    for (const listener of consentListeners) {
        try {
            listener(consent);
        } catch {
            // No interrumpir otros suscriptores
        }
    }
}

function ensureGtagQueue(win: Window): (...args: unknown[]) => void {
    win.dataLayer = win.dataLayer || [];
    if (typeof win.gtag !== 'function') {
        win.gtag = function gtagProxy() {
            // gtag.js exige objetos Arguments reales en dataLayer (ignora Arrays)
            win.dataLayer!.push(arguments);
        };
    }
    return win.gtag;
}

function applyDefaultConsentMode(win: Window): void {
    const gtag = ensureGtagQueue(win);
    gtag('consent', 'default', {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied',
        wait_for_update: 500,
    });
}

function ensureGtagScriptLoaded(measurementId: string): boolean {
    const win = getBrowserWindow();
    if (!win) return false;
    if (getStoredAnalyticsConsent() !== 'granted') return false;
    if (isInternalStaffRole(currentRole)) return false;

    const gtag = ensureGtagQueue(win);

    if (gtagInitializedForId !== measurementId) {
        applyDefaultConsentMode(win);
        gtag('consent', 'update', {
            ad_storage: 'denied',
            ad_user_data: 'denied',
            ad_personalization: 'denied',
            analytics_storage: 'granted',
        });
        gtag('js', new Date());
        gtag('config', measurementId, {
            send_page_view: false,
            anonymize_ip: true,
            allow_google_signals: false,
            allow_ad_personalization_signals: false,
        });
        gtagInitializedForId = measurementId;
    }

    if (!document.getElementById(GTAG_SCRIPT_ID)) {
        const script = document.createElement('script');
        script.id = GTAG_SCRIPT_ID;
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
        document.head.appendChild(script);
    }

    return true;
}

export function setAnalyticsConsent(consent: Exclude<AnalyticsConsentState, null>): void {
    memoryConsent = consent;
    const win = getBrowserWindow();
    if (win) {
        try {
            win.localStorage.setItem(CONSENT_STORAGE_KEY, consent);
        } catch {
            // Silencioso en modos privados estrictos
        }
        if (consent === 'denied') {
            if (typeof win.gtag === 'function') {
                win.gtag('consent', 'update', {
                    ad_storage: 'denied',
                    ad_user_data: 'denied',
                    ad_personalization: 'denied',
                    analytics_storage: 'denied',
                });
            }
            activeEngagementVisibleStartedAt = null;
            activeEngagementAccumulatedMs = 0;
        } else if (consent === 'granted') {
            const measurementId = getConfiguredGa4MeasurementId();
            if (measurementId && !isInternalStaffRole(currentRole)) {
                ensureGtagScriptLoaded(measurementId);
            }
        }
    }
    notifyConsentListeners(consent);
}

export function syncAnalyticsAuthContext(params: { role?: string | null; loading: boolean }): void {
    currentRole = params.role;
    currentRoleLoaded = !params.loading;

    if (isInternalStaffRole(params.role)) {
        // Excluir sesiones internas confirmadas de Diseñadora y Admin
        activeEngagementVisibleStartedAt = null;
        activeEngagementAccumulatedMs = 0;
    }
}

export function canEmitPublicAnalytics(rawPath?: string | null): boolean {
    if (!getBrowserWindow()) return false;
    if (!getConfiguredGa4MeasurementId()) return false;
    if (getStoredAnalyticsConsent() !== 'granted') return false;
    if (!currentRoleLoaded) return false;
    if (isInternalStaffRole(currentRole)) return false;
    const targetPath = rawPath ?? getCurrentWindowPathname();
    return isTrackablePublicRoute(targetPath);
}

function getCurrentWindowPathname(): string {
    const win = getBrowserWindow();
    return win ? normalizeRoutePath(win.location.pathname) : '/';
}

function dispatchGtagEvent(
    eventName: string,
    rawParams?: Record<string, string | number | boolean | null | undefined>,
    overridePath?: string,
): boolean {
    const path = normalizeRoutePath(overridePath ?? getCurrentWindowPathname());
    if (!canEmitPublicAnalytics(path)) return false;

    const measurementId = getConfiguredGa4MeasurementId();
    const win = getBrowserWindow();
    if (!measurementId || !win) return false;
    if (!ensureGtagScriptLoaded(measurementId) || typeof win.gtag !== 'function') {
        return false;
    }

    const safeParams = sanitizeAnalyticsParams({
        page_path: path,
        page_title: resolvePublicPageTitle(path),
        ...rawParams,
    });

    win.gtag('event', eventName, safeParams);
    return true;
}

export function shouldSkipDuplicatePageView(
    rawPath: string,
    nowMs: number = Date.now(),
): boolean {
    const path = normalizeRoutePath(rawPath);
    if (lastTrackedPath === path && nowMs - lastTrackedTimestamp < PAGE_VIEW_DEDUP_MS) {
        return true;
    }
    if (lastTrackedPath === path) {
        return true;
    }
    return false;
}

export function flushPageEngagement(nowMs: number = Date.now()): void {
    if (!activeEngagementPath) return;

    if (activeEngagementVisibleStartedAt !== null) {
        activeEngagementAccumulatedMs += Math.max(0, nowMs - activeEngagementVisibleStartedAt);
        activeEngagementVisibleStartedAt = null;
    }

    const elapsedMs = Math.round(activeEngagementAccumulatedMs);
    const trackedPath = activeEngagementPath;
    activeEngagementAccumulatedMs = 0;

    // Evitar ruido de saltos instantáneos o pestañas sin tiempo real visible
    if (elapsedMs >= 1000 && canEmitPublicAnalytics(trackedPath)) {
        dispatchGtagEvent(
            'atelier_page_engagement',
            {
                engagement_time_msec: Math.min(elapsedMs, 30 * 60 * 1000),
                page_path: trackedPath,
            },
            trackedPath,
        );
    }
}

export function handleVisibilityEngagementChange(isHidden: boolean, nowMs: number = Date.now()): void {
    if (!activeEngagementPath) return;
    if (isHidden) {
        if (activeEngagementVisibleStartedAt !== null) {
            activeEngagementAccumulatedMs += Math.max(0, nowMs - activeEngagementVisibleStartedAt);
            activeEngagementVisibleStartedAt = null;
        }
        flushPageEngagement(nowMs);
    } else if (canEmitPublicAnalytics(activeEngagementPath)) {
        activeEngagementVisibleStartedAt = nowMs;
    }
}

export function trackPageView(rawPath: string, nowMs: number = Date.now()): boolean {
    const path = normalizeRoutePath(rawPath);
    if (!isTrackablePublicRoute(path)) {
        return false;
    }

    if (activeEngagementPath && activeEngagementPath !== path) {
        flushPageEngagement(nowMs);
    }

    if (shouldSkipDuplicatePageView(path, nowMs)) {
        return false;
    }

    if (!canEmitPublicAnalytics(path)) {
        return false;
    }

    const win = getBrowserWindow();
    const sent = dispatchGtagEvent(
        'page_view',
        {
            page_location: win ? `${win.location.origin}${path}` : undefined,
            page_path: path,
            page_title: resolvePublicPageTitle(path),
        },
        path,
    );

    if (sent) {
        lastTrackedPath = path;
        lastTrackedTimestamp = nowMs;
        activeEngagementPath = path;
        activeEngagementAccumulatedMs = 0;
        activeEngagementVisibleStartedAt =
            typeof document !== 'undefined' && document.visibilityState === 'hidden' ? null : nowMs;
    }

    return sent;
}

export function trackScrollDepth(thresholdPct: 25 | 50 | 75 | 90, rawPath?: string): boolean {
    const path = normalizeRoutePath(rawPath ?? getCurrentWindowPathname());
    if (!canEmitPublicAnalytics(path)) return false;

    let set = firedScrollThresholdsByPath.get(path);
    if (!set) {
        set = new Set<number>();
        firedScrollThresholdsByPath.set(path, set);
    }
    if (set.has(thresholdPct)) return false;

    const sent = dispatchGtagEvent(
        'scroll',
        {
            percent_scrolled: thresholdPct,
        },
        path,
    );
    if (sent) {
        set.add(thresholdPct);
    }
    return sent;
}

export function trackWhatsappClick(locationLabel: string): boolean {
    return dispatchGtagEvent('whatsapp_click', { cta_location: locationLabel });
}

export function trackContactClick(locationLabel: string, serviceCategory?: string): boolean {
    return dispatchGtagEvent('contact_click', {
        cta_location: locationLabel,
        service_category: serviceCategory,
    });
}

export function trackEmailClick(locationLabel: string): boolean {
    return dispatchGtagEvent('email_click', { cta_location: locationLabel });
}

export function trackPhoneClick(locationLabel: string): boolean {
    return dispatchGtagEvent('phone_click', { cta_location: locationLabel });
}

export function trackSocialMediaClick(network: string, locationLabel: string): boolean {
    return dispatchGtagEvent('social_media_click', {
        social_network: network,
        cta_location: locationLabel,
    });
}

export function trackContactFormSubmit(serviceCategory: string): boolean {
    return dispatchGtagEvent('contact_form_submit', {
        service_category: serviceCategory,
    });
}

export function trackCollectionView(collectionId: string, collectionTitle?: string): boolean {
    return dispatchGtagEvent('collection_view', {
        collection_id: collectionId,
        collection_name: collectionTitle,
    });
}

export function trackJournalArticleView(articleSlug: string): boolean {
    return dispatchGtagEvent('journal_article_view', {
        article_slug: articleSlug,
    });
}

export function trackRunway7ContentView(eventSlug: string): boolean {
    return dispatchGtagEvent('runway7_content_view', {
        event_slug: eventSlug,
    });
}

export function trackGalleryInteraction(contextSlug: string, imageIndex: number): boolean {
    return dispatchGtagEvent('gallery_interaction', {
        content_slug: contextSlug,
        image_index: imageIndex,
    });
}

export function trackImageInteraction(contextSlug: string, imageKind: string): boolean {
    return dispatchGtagEvent('image_interaction', {
        content_slug: contextSlug,
        image_kind: imageKind,
    });
}

export function trackLegadoView(pieceTitleOrSlug: string): boolean {
    return dispatchGtagEvent('legado_view', {
        content_slug: pieceTitleOrSlug,
    });
}

export function trackSeasonalGreetingInteraction(action: string): boolean {
    return dispatchGtagEvent('seasonal_greeting_interaction', {
        interaction_action: action,
    });
}

/**
 * Utilidad solo para tests unitarios en memoria para reiniciar estado entre casos.
 */
export function __resetWebAnalyticsTrackerForTests(): void {
    memoryConsent = null;
    gtagInitializedForId = null;
    currentRole = null;
    currentRoleLoaded = false;
    lastTrackedPath = null;
    lastTrackedTimestamp = 0;
    activeEngagementPath = null;
    activeEngagementVisibleStartedAt = null;
    activeEngagementAccumulatedMs = 0;
    firedScrollThresholdsByPath.clear();
}
