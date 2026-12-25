// ==============================================================================
// ATELIER DIGITAL — PUENTE DE MEDICIÓN SPA CON EXPO ROUTER (M13)
// Archivo: src/components/analytics/WebAnalyticsBridge.tsx
// ==============================================================================

import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { usePathname } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import type { AnalyticsConsentState } from '../../types/webAnalytics';
import {
    flushPageEngagement,
    getStoredAnalyticsConsent,
    handleVisibilityEngagementChange,
    subscribeAnalyticsConsent,
    syncAnalyticsAuthContext,
    trackPageView,
    trackScrollDepth,
} from '../../services/webAnalyticsTracker';
import { isTrackablePublicRoute } from '../../utils/webAnalyticsHelpers';
import { CookieConsentBanner } from './CookieConsentBanner';

const SCROLL_THRESHOLDS: readonly (25 | 50 | 75 | 90)[] = [25, 50, 75, 90];

export function WebAnalyticsBridge() {
    const pathname = usePathname();
    const { role, loading } = useAuth();
    const [consent, setConsent] = useState<AnalyticsConsentState>(() =>
        getStoredAnalyticsConsent(),
    );

    useEffect(() => {
        return subscribeAnalyticsConsent((next) => setConsent(next));
    }, []);

    useEffect(() => {
        syncAnalyticsAuthContext({ role, loading });
    }, [role, loading]);

    useEffect(() => {
        if (Platform.OS !== 'web') return;
        if (loading) return;
        if (!isTrackablePublicRoute(pathname)) return;
        trackPageView(pathname);
    }, [pathname, role, loading, consent]);

    useEffect(() => {
        if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') {
            return;
        }
        if (loading || !isTrackablePublicRoute(pathname)) {
            return;
        }

        const onScroll = (event?: Event) => {
            const target = event?.target as HTMLElement | Document | null;
            let scrollTop = 0;
            let maxScrollable = 0;

            if (
                target &&
                target !== document &&
                typeof (target as HTMLElement).scrollTop === 'number' &&
                typeof (target as HTMLElement).scrollHeight === 'number' &&
                typeof (target as HTMLElement).clientHeight === 'number' &&
                (target as HTMLElement).scrollHeight - (target as HTMLElement).clientHeight > 100
            ) {
                const el = target as HTMLElement;
                scrollTop = el.scrollTop;
                maxScrollable = el.scrollHeight - el.clientHeight;
            } else {
                const docEl = document.documentElement;
                scrollTop = window.scrollY || docEl.scrollTop || 0;
                maxScrollable = (docEl.scrollHeight || 0) - window.innerHeight;
            }

            if (maxScrollable <= 100) return;
            const pct = Math.round((scrollTop / maxScrollable) * 100);
            for (const threshold of SCROLL_THRESHOLDS) {
                if (pct >= threshold) {
                    trackScrollDepth(threshold, pathname);
                }
            }
        };

        const onVisibilityChange = () => {
            handleVisibilityEngagementChange(document.visibilityState === 'hidden');
        };

        const onPageHide = () => {
            flushPageEngagement();
        };

        window.addEventListener('scroll', onScroll, { passive: true });
        document.addEventListener('scroll', onScroll, { passive: true, capture: true });
        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('pagehide', onPageHide);

        return () => {
            window.removeEventListener('scroll', onScroll);
            document.removeEventListener('scroll', onScroll, { capture: true });
            document.removeEventListener('visibilitychange', onVisibilityChange);
            window.removeEventListener('pagehide', onPageHide);
        };
    }, [pathname, loading, consent, role]);

    return (
        <CookieConsentBanner
            pathname={pathname}
            role={role}
            authLoading={loading}
        />
    );
}
